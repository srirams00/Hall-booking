-- SJC Hall Management System — Initial Schema
-- Run in Supabase SQL Editor or via Supabase MCP apply_migration

-- Enable btree_gist for exclusion constraint preventing overlapping approved bookings
create extension if not exists btree_gist;

-- 1. Departments
create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  created_at timestamptz not null default now()
);

-- 2. Profiles (linked 1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('department', 'manager', 'principal')),
  display_name text not null,
  department_id uuid references public.departments(id) on delete set null,
  email text,
  phone text,
  created_at timestamptz not null default now()
);

-- 3. Halls
create table if not exists public.halls (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  capacity integer not null check (capacity > 0),
  has_ac boolean not null default false,
  description text not null default '',
  amenities text[] not null default '{}',
  image_key text not null default 'sail',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 4. Booking code sequence
create sequence if not exists public.booking_code_seq start 1;

-- 5. Bookings
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  booking_code text not null unique default ('BK-' || lpad(nextval('public.booking_code_seq')::text, 6, '0')),
  hall_id uuid not null references public.halls(id) on delete restrict,
  department_id uuid not null references public.departments(id) on delete restrict,
  created_by uuid not null references public.profiles(id) on delete restrict,
  event_date date not null,
  start_time time not null,
  end_time time not null,
  event_title text not null,
  expected_audience integer not null check (expected_audience > 0),
  contact_name text not null,
  contact_phone text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'rescheduled', 'cancelled')),
  manager_note text not null default '',
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_valid_time_range check (start_time < end_time)
);

-- Prevent double-booking the same hall on overlapping date/time ranges for approved bookings
alter table public.bookings
  drop constraint if exists no_overlapping_approved_bookings;

alter table public.bookings
  add constraint no_overlapping_approved_bookings
  exclude using gist (
    hall_id with =,
    event_date with =,
    tsrange(event_date + start_time, event_date + end_time, '[)') with &&
  )
  where (status = 'approved');

-- Helpful indexes
create index if not exists idx_bookings_hall_date on public.bookings(hall_id, event_date);
create index if not exists idx_bookings_department on public.bookings(department_id);
create index if not exists idx_bookings_status on public.bookings(status);

-- 6. Booking Events (audit trail)
create table if not exists public.booking_events (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null check (action in ('submitted', 'approved', 'declined', 'rescheduled', 'cancelled')),
  note text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_booking_events_booking_id on public.booking_events(booking_id);

-- Updated-at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_bookings_updated_at on public.bookings;
create trigger trg_bookings_updated_at
  before update on public.bookings
  for each row execute function public.set_updated_at();

-- Helper functions for RLS (SECURITY DEFINER avoids recursive RLS reads on profiles)
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.current_user_department_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select department_id from public.profiles where id = auth.uid();
$$;

-- Safe public view of approved slots (no personal phone/email exposed)
create or replace function public.get_approved_slots(p_hall_id uuid, p_from_date date default current_date)
returns table (
  event_date date,
  start_time time,
  end_time time,
  event_title text
)
language sql
stable
security definer
set search_path = public
as $$
  select b.event_date, b.start_time, b.end_time, b.event_title
  from public.bookings b
  where b.hall_id = p_hall_id
    and b.status = 'approved'
    and b.event_date >= p_from_date
  order by b.event_date, b.start_time;
$$;

grant execute on function public.get_approved_slots(uuid, date) to anon, authenticated;

-- Atomic booking submission trigger logs 'submitted' event
create or replace function public.log_booking_submitted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.booking_events (booking_id, actor_id, action, note, metadata)
  values (
    new.id,
    new.created_by,
    'submitted',
    'Request submitted by department.',
    jsonb_build_object(
      'event_date', new.event_date,
      'start_time', new.start_time,
      'end_time', new.end_time
    )
  );
  return new;
end;
$$;

drop trigger if exists trg_bookings_log_submitted on public.bookings;
create trigger trg_bookings_log_submitted
  after insert on public.bookings
  for each row execute function public.log_booking_submitted();

-- Atomic Manager decision RPC: approve | decline | reschedule
create or replace function public.decide_booking(
  p_booking_id uuid,
  p_action text,
  p_note text default '',
  p_new_date date default null,
  p_new_start_time time default null,
  p_new_end_time time default null
)
returns public.bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_booking public.bookings;
  v_prev_date date;
  v_prev_start time;
  v_prev_end time;
begin
  v_role := public.current_user_role();
  if v_role is distinct from 'manager' then
    raise exception 'Only the Manager can decide booking requests.';
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if not found then
    raise exception 'Booking request not found.';
  end if;

  if v_booking.status not in ('pending', 'approved', 'rescheduled') then
    raise exception 'Cannot modify a booking with status %.', v_booking.status;
  end if;

  v_prev_date := v_booking.event_date;
  v_prev_start := v_booking.start_time;
  v_prev_end := v_booking.end_time;

  if p_action = 'approve' then
    if v_booking.status <> 'pending' then
      raise exception 'Only pending bookings can be approved.';
    end if;

    update public.bookings
    set status = 'approved',
        manager_note = coalesce(trim(p_note), ''),
        decided_by = auth.uid(),
        decided_at = now()
    where id = p_booking_id
    returning * into v_booking;

    insert into public.booking_events (booking_id, actor_id, action, note, metadata)
    values (
      v_booking.id, auth.uid(), 'approved',
      coalesce(nullif(trim(p_note), ''), 'Booking accepted by Manager.'),
      jsonb_build_object('event_date', v_booking.event_date, 'start_time', v_booking.start_time, 'end_time', v_booking.end_time)
    );

  elsif p_action = 'decline' then
    if coalesce(trim(p_note), '') = '' then
      raise exception 'A reason is required when declining a booking.';
    end if;

    update public.bookings
    set status = 'declined',
        manager_note = trim(p_note),
        decided_by = auth.uid(),
        decided_at = now()
    where id = p_booking_id
    returning * into v_booking;

    insert into public.booking_events (booking_id, actor_id, action, note, metadata)
    values (
      v_booking.id, auth.uid(), 'declined', trim(p_note),
      jsonb_build_object('event_date', v_booking.event_date, 'start_time', v_booking.start_time, 'end_time', v_booking.end_time)
    );

  elsif p_action = 'reschedule' then
    if p_new_date is null or p_new_start_time is null or p_new_end_time is null then
      raise exception 'New date, start time, and end time are required to reschedule.';
    end if;
    if p_new_start_time >= p_new_end_time then
      raise exception 'End time must be after start time.';
    end if;

    -- Approve directly on the new slot; exclusion constraint guards against conflicts
    update public.bookings
    set event_date = p_new_date,
        start_time = p_new_start_time,
        end_time = p_new_end_time,
        status = 'approved',
        manager_note = coalesce(nullif(trim(p_note), ''), 'Rescheduled and approved by Manager.'),
        decided_by = auth.uid(),
        decided_at = now()
    where id = p_booking_id
    returning * into v_booking;

    insert into public.booking_events (booking_id, actor_id, action, note, metadata)
    values (
      v_booking.id, auth.uid(), 'rescheduled',
      coalesce(nullif(trim(p_note), ''), 'Rescheduled and approved by Manager.'),
      jsonb_build_object(
        'previous_date', v_prev_date,
        'previous_start_time', v_prev_start,
        'previous_end_time', v_prev_end,
        'new_date', p_new_date,
        'new_start_time', p_new_start_time,
        'new_end_time', p_new_end_time
      )
    );
  else
    raise exception 'Unknown action: %', p_action;
  end if;

  return v_booking;
exception
  when exclusion_violation then
    raise exception 'Slot conflict: this hall is already booked during that date and time.';
end;
$$;

grant execute on function public.decide_booking(uuid, text, text, date, time, time) to authenticated;

-- Enable Row Level Security
alter table public.departments enable row level security;
alter table public.profiles enable row level security;
alter table public.halls enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_events enable row level security;

-- Departments policies
drop policy if exists departments_read_all on public.departments;
create policy departments_read_all on public.departments
  for select to authenticated using (true);

drop policy if exists departments_manager_write on public.departments;
create policy departments_manager_write on public.departments
  for all to authenticated
  using (public.current_user_role() = 'manager')
  with check (public.current_user_role() = 'manager');

-- Profiles policies
drop policy if exists profiles_read_self_or_admin on public.profiles;
create policy profiles_read_self_or_admin on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.current_user_role() in ('manager', 'principal'));

drop policy if exists profiles_manager_update on public.profiles;
create policy profiles_manager_update on public.profiles
  for update to authenticated
  using (public.current_user_role() = 'manager')
  with check (public.current_user_role() = 'manager');

-- Halls policies (public read of active halls; manager CRUD)
drop policy if exists halls_public_read on public.halls;
create policy halls_public_read on public.halls
  for select to anon, authenticated
  using (is_active = true or public.current_user_role() in ('manager', 'principal'));

drop policy if exists halls_manager_insert on public.halls;
create policy halls_manager_insert on public.halls
  for insert to authenticated
  with check (public.current_user_role() = 'manager');

drop policy if exists halls_manager_update on public.halls;
create policy halls_manager_update on public.halls
  for update to authenticated
  using (public.current_user_role() = 'manager')
  with check (public.current_user_role() = 'manager');

drop policy if exists halls_manager_delete on public.halls;
create policy halls_manager_delete on public.halls
  for delete to authenticated
  using (public.current_user_role() = 'manager');

-- Bookings policies
drop policy if exists bookings_read on public.bookings;
create policy bookings_read on public.bookings
  for select to authenticated
  using (
    public.current_user_role() in ('manager', 'principal')
    or department_id = public.current_user_department_id()
  );

drop policy if exists bookings_department_insert on public.bookings;
create policy bookings_department_insert on public.bookings
  for insert to authenticated
  with check (
    public.current_user_role() = 'department'
    and created_by = auth.uid()
    and department_id = public.current_user_department_id()
    and status = 'pending'
  );

drop policy if exists bookings_department_cancel on public.bookings;
create policy bookings_department_cancel on public.bookings
  for update to authenticated
  using (
    public.current_user_role() = 'department'
    and department_id = public.current_user_department_id()
    and status = 'pending'
  )
  with check (
    public.current_user_role() = 'department'
    and department_id = public.current_user_department_id()
    and status = 'cancelled'
  );

-- Booking events policies (audit trail)
drop policy if exists booking_events_read on public.booking_events;
create policy booking_events_read on public.booking_events
  for select to authenticated
  using (
    public.current_user_role() in ('manager', 'principal')
    or exists (
      select 1 from public.bookings b
      where b.id = booking_events.booking_id
        and b.department_id = public.current_user_department_id()
    )
  );
