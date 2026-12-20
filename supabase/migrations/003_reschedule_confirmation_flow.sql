-- Two-way date change (reschedule) confirmation workflow
-- Manager requests change (status = 'rescheduled')
-- -> Department edits/confirms & resubmits (status = 'pending')
-- -> Manager re-approves (status = 'approved')

-- 1. Allow 'resubmitted' in booking_events.action
alter table public.booking_events
  drop constraint if exists booking_events_action_check;

alter table public.booking_events
  add constraint booking_events_action_check
  check (action in ('submitted', 'approved', 'declined', 'rescheduled', 'resubmitted', 'cancelled'));

-- 2. Allow departments to cancel rescheduled bookings as well as pending ones
drop policy if exists bookings_department_cancel on public.bookings;
create policy bookings_department_cancel on public.bookings
  for update to authenticated
  using (
    public.current_user_role() = 'department'
    and department_id = public.current_user_department_id()
    and status in ('pending', 'rescheduled')
  )
  with check (
    public.current_user_role() = 'department'
    and department_id = public.current_user_department_id()
    and status = 'cancelled'
  );

-- 3. Update decide_booking so 'reschedule' sends request back to department (status = 'rescheduled')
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
        manager_note = coalesce(nullif(trim(p_note), ''), 'Manager requested a date/time change. Please review and resubmit.'),
        decided_by = auth.uid(),
        decided_at = now()
    where id = p_booking_id
    returning * into v_booking;

    insert into public.booking_events (booking_id, actor_id, action, note, metadata)
    values (
      v_booking.id, auth.uid(), 'rescheduled',
      coalesce(nullif(trim(p_note), ''), 'Manager requested a date/time change. Please review and resubmit.'),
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

-- 4. Atomic department resubmission RPC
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
  v_role text;
  v_dept_id uuid;
  v_booking public.bookings;
  v_prev_date date;
  v_prev_start time;
  v_prev_end time;
begin
  v_role := public.current_user_role();
  v_dept_id := public.current_user_department_id();

  if v_role is distinct from 'department' then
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
    auth.uid(),
    'resubmitted',
    coalesce(nullif(trim(p_note), ''), 'Department reviewed and resubmitted for Manager re-approval.'),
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

grant execute on function public.resubmit_booking(uuid, date, time, time, text, integer, text) to authenticated;
