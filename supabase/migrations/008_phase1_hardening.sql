-- Phase 1 Hardening (Pre-Deployment Revision):
-- 1. Idempotency key column + partial unique index
-- 2. Strengthened validate_booking_write() trigger (active hall, capacity, time range, IST past-date on insert/schedule edit/transition to approved or pending)
-- 3. NULL-role safe decide_booking() & resubmit_booking() RPCs
-- 4. Secure cancel_booking() RPC with FOR UPDATE lock + atomic 'cancelled' audit log; drop loose UPDATE policy
-- 5. Separate halls_anon_read (no helper function) from halls_authenticated_read so anonymous browsing stays intact
-- 6. Role-scoped get_booking_counts() and get_hall_utilization() aggregate RPCs (unaffected by pagination)
-- 7. Least-privilege EXECUTE grants (revoke PUBLIC/anon on internal & mutating SECURITY DEFINER functions)

-- ---------------------------------------------------------------------------
-- 1. Idempotency key column + partial unique index
-- ---------------------------------------------------------------------------
alter table public.bookings
  add column if not exists idempotency_key uuid;

create unique index if not exists idx_bookings_idempotency_key
  on public.bookings (idempotency_key)
  where idempotency_key is not null;

-- ---------------------------------------------------------------------------
-- 2. Separate public anon hall read from authenticated role-aware read
-- ---------------------------------------------------------------------------
drop policy if exists halls_public_read on public.halls;
drop policy if exists halls_anon_read on public.halls;
drop policy if exists halls_authenticated_read on public.halls;

create policy halls_anon_read on public.halls
  for select to anon
  using (is_active = true);

create policy halls_authenticated_read on public.halls
  for select to authenticated
  using (
    is_active = true
    or public.current_user_role() in ('manager', 'principal')
  );

-- ---------------------------------------------------------------------------
-- 3. Server-side booking validation trigger (IST authoritative timezone)
-- ---------------------------------------------------------------------------
create or replace function public.validate_booking_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hall_capacity integer;
  v_hall_active boolean;
  v_today_ist date;
  v_schedule_changed boolean;
  v_entering_active_status boolean;
begin
  v_today_ist := (now() at time zone 'Asia/Kolkata')::date;

  v_schedule_changed := (
    tg_op = 'INSERT'
    or new.event_date is distinct from old.event_date
    or new.start_time is distinct from old.start_time
    or new.end_time is distinct from old.end_time
  );

  v_entering_active_status := (
    tg_op = 'INSERT'
    or (new.status in ('approved', 'pending') and old.status is distinct from new.status)
  );

  -- Check hall existence, active flag, and capacity on insert, hall/audience change, or transition into approved/pending
  if tg_op = 'INSERT'
     or new.hall_id is distinct from old.hall_id
     or new.expected_audience is distinct from old.expected_audience
     or v_entering_active_status then
    select h.capacity, h.is_active
      into v_hall_capacity, v_hall_active
    from public.halls h
    where h.id = new.hall_id;

    if not found then
      raise exception 'Selected hall does not exist.';
    end if;

    if new.status not in ('cancelled', 'declined') and not v_hall_active then
      raise exception 'This hall is currently inactive and cannot be booked or approved.';
    end if;

    if new.expected_audience is null or new.expected_audience < 1 then
      raise exception 'Expected audience must be at least 1.';
    end if;

    if new.status not in ('cancelled', 'declined') and new.expected_audience > v_hall_capacity then
      raise exception 'Expected audience (%) exceeds hall capacity (%).', new.expected_audience, v_hall_capacity;
    end if;
  end if;

  -- Enforce time range + IST past-date guard on new bookings, schedule edits, and transitions to approved/pending.
  -- Allows cancelling or declining historical records without blocking.
  if (v_schedule_changed or v_entering_active_status) and new.status not in ('cancelled', 'declined') then
    if new.start_time >= new.end_time then
      raise exception 'End time must be after start time.';
    end if;

    if new.event_date < v_today_ist then
      raise exception 'Cannot schedule, resubmit, or approve a booking for a past date (IST: %).', v_today_ist;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_bookings_validate_write on public.bookings;
create trigger trg_bookings_validate_write
  before insert or update on public.bookings
  for each row execute function public.validate_booking_write();

-- ---------------------------------------------------------------------------
-- 4. NULL-role safe decide_booking() RPC
-- ---------------------------------------------------------------------------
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
  v_uid uuid;
  v_role text;
  v_actor_label text;
  v_booking public.bookings;
  v_prev_date date;
  v_prev_start time;
  v_prev_end time;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  v_role := public.current_user_role();
  if v_role is null or v_role not in ('manager', 'principal') then
    raise exception 'Only the Manager or Principal can decide booking requests.';
  end if;
  v_actor_label := case when v_role = 'principal' then 'Principal' else 'Manager' end;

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
        decided_by = v_uid,
        decided_at = now()
    where id = p_booking_id
    returning * into v_booking;

    insert into public.booking_events (booking_id, actor_id, action, note, metadata)
    values (
      v_booking.id, v_uid, 'approved',
      coalesce(nullif(trim(p_note), ''), 'Booking accepted by ' || v_actor_label || '.'),
      jsonb_build_object('event_date', v_booking.event_date, 'start_time', v_booking.start_time, 'end_time', v_booking.end_time)
    );

  elsif p_action = 'decline' then
    if coalesce(trim(p_note), '') = '' then
      raise exception 'A reason is required when declining a booking.';
    end if;

    update public.bookings
    set status = 'declined',
        manager_note = trim(p_note),
        decided_by = v_uid,
        decided_at = now()
    where id = p_booking_id
    returning * into v_booking;

    insert into public.booking_events (booking_id, actor_id, action, note, metadata)
    values (
      v_booking.id, v_uid, 'declined', trim(p_note),
      jsonb_build_object('event_date', v_booking.event_date, 'start_time', v_booking.start_time, 'end_time', v_booking.end_time)
    );

  elsif p_action = 'reschedule' then
    if p_new_date is null or p_new_start_time is null or p_new_end_time is null then
      raise exception 'New date, start time, and end time are required to request a date change.';
    end if;
    if p_new_start_time >= p_new_end_time then
      raise exception 'End time must be after start time.';
    end if;

    update public.bookings
    set event_date = p_new_date,
        start_time = p_new_start_time,
        end_time = p_new_end_time,
        status = 'rescheduled',
        manager_note = coalesce(nullif(trim(p_note), ''), v_actor_label || ' requested a date/time change. Please review and resubmit.'),
        decided_by = v_uid,
        decided_at = now()
    where id = p_booking_id
    returning * into v_booking;

    insert into public.booking_events (booking_id, actor_id, action, note, metadata)
    values (
      v_booking.id, v_uid, 'rescheduled',
      coalesce(nullif(trim(p_note), ''), v_actor_label || ' requested a date/time change. Please review and resubmit.'),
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

-- ---------------------------------------------------------------------------
-- 5. NULL-role safe resubmit_booking() RPC
-- ---------------------------------------------------------------------------
create or replace function public.resubmit_booking(
  p_booking_id uuid,
  p_event_date date,
  p_start_time time,
  p_end_time time,
  p_event_title text,
  p_expected_audience integer,
  p_note text default ''
)
returns public.bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_dept_id uuid;
  v_booking public.bookings;
  v_prev_date date;
  v_prev_start time;
  v_prev_end time;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  v_role := public.current_user_role();
  v_dept_id := public.current_user_department_id();

  if v_role is null or v_role is distinct from 'department' or v_dept_id is null then
    raise exception 'Only departments can resubmit a rescheduled booking.';
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
    and department_id = v_dept_id
  for update;

  if not found then
    raise exception 'Booking request not found.';
  end if;

  if v_booking.status <> 'rescheduled' then
    raise exception 'Only rescheduled bookings can be edited and resubmitted.';
  end if;

  if p_event_date is null or p_start_time is null or p_end_time is null then
    raise exception 'Date, start time, and end time are required.';
  end if;
  if p_start_time >= p_end_time then
    raise exception 'End time must be after start time.';
  end if;
  if coalesce(trim(p_event_title), '') = '' then
    raise exception 'Event title is required.';
  end if;
  if p_expected_audience is null or p_expected_audience < 1 then
    raise exception 'Expected audience must be a positive whole number.';
  end if;

  v_prev_date := v_booking.event_date;
  v_prev_start := v_booking.start_time;
  v_prev_end := v_booking.end_time;

  update public.bookings
  set event_date = p_event_date,
      start_time = p_start_time,
      end_time = p_end_time,
      event_title = trim(p_event_title),
      expected_audience = p_expected_audience,
      status = 'pending',
      manager_note = '',
      decided_by = null,
      decided_at = null
  where id = p_booking_id
  returning * into v_booking;

  insert into public.booking_events (booking_id, actor_id, action, note, metadata)
  values (
    v_booking.id,
    v_uid,
    'resubmitted',
    coalesce(nullif(trim(p_note), ''), 'Department reviewed and resubmitted for approval.'),
    jsonb_build_object(
      'previous_date', v_prev_date,
      'previous_start_time', v_prev_start,
      'previous_end_time', v_prev_end,
      'new_date', p_event_date,
      'new_start_time', p_start_time,
      'new_end_time', p_end_time
    )
  );

  return v_booking;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Secure cancel_booking() RPC (replaces direct client UPDATE policy)
-- ---------------------------------------------------------------------------
create or replace function public.cancel_booking(
  p_booking_id uuid,
  p_note text default ''
)
returns public.bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_dept_id uuid;
  v_booking public.bookings;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  v_role := public.current_user_role();
  v_dept_id := public.current_user_department_id();

  if v_role is null or v_role is distinct from 'department' or v_dept_id is null then
    raise exception 'Only department accounts can cancel their own bookings.';
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
    and department_id = v_dept_id
  for update;

  if not found then
    raise exception 'Booking request not found or access denied.';
  end if;

  if v_booking.status not in ('pending', 'rescheduled') then
    raise exception 'Cannot cancel a booking with status %.', v_booking.status;
  end if;

  update public.bookings
  set status = 'cancelled',
      updated_at = now()
  where id = p_booking_id
  returning * into v_booking;

  insert into public.booking_events (booking_id, actor_id, action, note, metadata)
  values (
    v_booking.id,
    v_uid,
    'cancelled',
    coalesce(nullif(trim(p_note), ''), 'Booking cancelled by department.'),
    jsonb_build_object(
      'event_date', v_booking.event_date,
      'start_time', v_booking.start_time,
      'end_time', v_booking.end_time
    )
  );

  return v_booking;
end;
$$;

drop policy if exists bookings_department_cancel on public.bookings;

-- ---------------------------------------------------------------------------
-- 7. Role-scoped aggregate RPCs (counts & hall utilization unaffected by pagination)
-- ---------------------------------------------------------------------------
create or replace function public.get_booking_counts()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role text;
  v_dept_id uuid;
  v_result jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  v_role := public.current_user_role();
  if v_role is null then
    raise exception 'Unauthorized.';
  elsif v_role in ('manager', 'principal') then
    select jsonb_build_object(
      'total', count(*),
      'pending', count(*) filter (where status = 'pending'),
      'rescheduled', count(*) filter (where status = 'rescheduled'),
      'approved', count(*) filter (where status = 'approved'),
      'declined', count(*) filter (where status = 'declined'),
      'cancelled', count(*) filter (where status = 'cancelled')
    ) into v_result
    from public.bookings;
  elsif v_role = 'department' then
    v_dept_id := public.current_user_department_id();
    if v_dept_id is null then
      raise exception 'No department assigned to this account.';
    end if;
    select jsonb_build_object(
      'total', count(*),
      'pending', count(*) filter (where status = 'pending'),
      'rescheduled', count(*) filter (where status = 'rescheduled'),
      'approved', count(*) filter (where status = 'approved'),
      'declined', count(*) filter (where status = 'declined'),
      'cancelled', count(*) filter (where status = 'cancelled')
    ) into v_result
    from public.bookings
    where department_id = v_dept_id;
  else
    raise exception 'Unauthorized.';
  end if;

  return coalesce(v_result, jsonb_build_object(
    'total', 0, 'pending', 0, 'rescheduled', 0, 'approved', 0, 'declined', 0, 'cancelled', 0
  ));
end;
$$;

create or replace function public.get_hall_utilization()
returns table (
  hall_name text,
  booking_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  v_role := public.current_user_role();
  if v_role is null or v_role not in ('manager', 'principal') then
    raise exception 'Only Manager or Principal can view hall utilization.';
  end if;

  return query
  select h.name as hall_name, count(b.id) as booking_count
  from public.bookings b
  join public.halls h on h.id = b.hall_id
  where b.status = 'approved'
  group by h.name
  order by booking_count desc, h.name asc;
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Least-privilege EXECUTE grants on SECURITY DEFINER functions
-- ---------------------------------------------------------------------------
revoke execute on function public.decide_booking(uuid, text, text, date, time, time) from public, anon;
grant execute on function public.decide_booking(uuid, text, text, date, time, time) to authenticated;

revoke execute on function public.resubmit_booking(uuid, date, time, time, text, integer, text) from public, anon;
grant execute on function public.resubmit_booking(uuid, date, time, time, text, integer, text) to authenticated;

revoke execute on function public.cancel_booking(uuid, text) from public, anon;
grant execute on function public.cancel_booking(uuid, text) to authenticated;

revoke execute on function public.get_booking_counts() from public, anon;
grant execute on function public.get_booking_counts() to authenticated;

revoke execute on function public.get_hall_utilization() from public, anon;
grant execute on function public.get_hall_utilization() to authenticated;

revoke execute on function public.current_user_role() from public, anon;
grant execute on function public.current_user_role() to authenticated;

revoke execute on function public.current_user_department_id() from public, anon;
grant execute on function public.current_user_department_id() to authenticated;

revoke execute on function public.log_booking_submitted() from public, anon;
revoke execute on function public.validate_booking_write() from public, anon;

-- Intentionally public non-PII slot readers remain executable by anon + authenticated
grant execute on function public.get_approved_slots(uuid, date) to anon, authenticated;
grant execute on function public.get_hall_calendar_slots(uuid, date, date) to anon, authenticated;
