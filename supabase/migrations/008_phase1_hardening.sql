-- Phase 1 Hardening:
-- 1. cancel_booking RPC with FOR UPDATE lock + atomic 'cancelled' audit log; drop loose UPDATE policy
-- 2. Revoke default PUBLIC/anon EXECUTE on SECURITY DEFINER internal/mutating functions
-- 3. Server-side BEFORE INSERT/UPDATE validation (active hall, capacity, time range, IST past-date guard)
-- 4. Database-backed booking creation idempotency key
-- 5. Server-side role-scoped booking count aggregate RPC (avoids 200-row UI truncation)

-- ---------------------------------------------------------------------------
-- 1. Idempotency key column + partial unique index
-- ---------------------------------------------------------------------------
alter table public.bookings
  add column if not exists idempotency_key uuid;

create unique index if not exists idx_bookings_idempotency_key
  on public.bookings (idempotency_key)
  where idempotency_key is not null;

-- ---------------------------------------------------------------------------
-- 2. Server-side booking validation trigger (IST authoritative timezone)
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
begin
  v_today_ist := (now() at time zone 'Asia/Kolkata')::date;

  -- Check hall existence, active flag, and capacity on insert or when hall/audience changes
  if tg_op = 'INSERT'
     or new.hall_id is distinct from old.hall_id
     or new.expected_audience is distinct from old.expected_audience then
    select h.capacity, h.is_active
      into v_hall_capacity, v_hall_active
    from public.halls h
    where h.id = new.hall_id;

    if not found then
      raise exception 'Selected hall does not exist.';
    end if;

    if (tg_op = 'INSERT' or new.hall_id is distinct from old.hall_id) and not v_hall_active then
      raise exception 'This hall is currently inactive and cannot be booked.';
    end if;

    if new.expected_audience is null or new.expected_audience < 1 then
      raise exception 'Expected audience must be at least 1.';
    end if;

    if new.expected_audience > v_hall_capacity then
      raise exception 'Expected audience (%) exceeds hall capacity (%).', new.expected_audience, v_hall_capacity;
    end if;
  end if;

  -- Enforce time range + IST past-date guard on new bookings and scheduling edits
  -- Does not block cancelling or declining historical records.
  v_schedule_changed := (
    tg_op = 'INSERT'
    or new.event_date is distinct from old.event_date
    or new.start_time is distinct from old.start_time
    or new.end_time is distinct from old.end_time
  );

  if v_schedule_changed and new.status not in ('cancelled', 'declined') then
    if new.start_time >= new.end_time then
      raise exception 'End time must be after start time.';
    end if;

    if new.event_date < v_today_ist then
      raise exception 'Cannot schedule or create a booking for a past date (IST: %).', v_today_ist;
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
-- 3. Secure cancel_booking RPC (replaces direct client UPDATE policy)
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

  if v_role is distinct from 'department' or v_dept_id is null then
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

-- Remove direct department UPDATE policy so cancellation must go through cancel_booking()
drop policy if exists bookings_department_cancel on public.bookings;

-- ---------------------------------------------------------------------------
-- 4. Server-side role-scoped booking count aggregate RPC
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
  if v_role in ('manager', 'principal') then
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

-- ---------------------------------------------------------------------------
-- 5. Least-privilege EXECUTE grants on SECURITY DEFINER functions
-- ---------------------------------------------------------------------------
revoke execute on function public.decide_booking(uuid, text, text, date, time, time) from public, anon;
grant execute on function public.decide_booking(uuid, text, text, date, time, time) to authenticated;

revoke execute on function public.resubmit_booking(uuid, date, time, time, text, integer, text) from public, anon;
grant execute on function public.resubmit_booking(uuid, date, time, time, text, integer, text) to authenticated;

revoke execute on function public.cancel_booking(uuid, text) from public, anon;
grant execute on function public.cancel_booking(uuid, text) to authenticated;

revoke execute on function public.get_booking_counts() from public, anon;
grant execute on function public.get_booking_counts() to authenticated;

revoke execute on function public.current_user_role() from public, anon;
grant execute on function public.current_user_role() to authenticated;

revoke execute on function public.current_user_department_id() from public, anon;
grant execute on function public.current_user_department_id() to authenticated;

revoke execute on function public.log_booking_submitted() from public, anon;
revoke execute on function public.validate_booking_write() from public, anon;

-- Intentionally public non-PII slot readers remain executable by anon + authenticated
grant execute on function public.get_approved_slots(uuid, date) to anon, authenticated;
grant execute on function public.get_hall_calendar_slots(uuid, date, date) to anon, authenticated;
