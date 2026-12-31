-- Separate manager review from the Principal's final decision.
alter table public.bookings
  drop constraint if exists bookings_status_check;

alter table public.bookings
  add constraint bookings_status_check
  check (status in ('pending', 'awaiting_principal', 'approved', 'declined', 'rescheduled', 'cancelled'));

alter table public.booking_events
  drop constraint if exists booking_events_action_check;

alter table public.booking_events
  add constraint booking_events_action_check
  check (action in ('submitted', 'forwarded', 'approved', 'declined', 'rescheduled', 'resubmitted', 'cancelled'));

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
    or (
      new.status in ('approved', 'pending', 'awaiting_principal')
      and old.status is distinct from new.status
    )
  );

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

  v_prev_date := v_booking.event_date;
  v_prev_start := v_booking.start_time;
  v_prev_end := v_booking.end_time;

  if p_action = 'forward' then
    if v_role <> 'manager' then
      raise exception 'Only the Manager can forward booking requests to the Principal.';
    end if;
    if v_booking.status <> 'pending' then
      raise exception 'Only requests awaiting Manager review can be forwarded.';
    end if;

    update public.bookings
    set status = 'awaiting_principal',
        manager_note = coalesce(trim(p_note), ''),
        decided_by = v_uid,
        decided_at = now()
    where id = p_booking_id
    returning * into v_booking;

    insert into public.booking_events (booking_id, actor_id, action, note, metadata)
    values (
      v_booking.id, v_uid, 'forwarded',
      coalesce(nullif(trim(p_note), ''), 'Booking forwarded to the Principal by the Manager.'),
      jsonb_build_object('event_date', v_booking.event_date, 'start_time', v_booking.start_time, 'end_time', v_booking.end_time)
    );

  elsif p_action = 'approve' then
    if v_role <> 'principal' then
      raise exception 'Only the Principal can approve a forwarded booking request.';
    end if;
    if v_booking.status <> 'awaiting_principal' then
      raise exception 'Only requests forwarded by the Manager can be approved.';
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
      coalesce(nullif(trim(p_note), ''), 'Booking accepted by the Principal.'),
      jsonb_build_object('event_date', v_booking.event_date, 'start_time', v_booking.start_time, 'end_time', v_booking.end_time)
    );

  elsif p_action = 'decline' then
    if coalesce(trim(p_note), '') = '' then
      raise exception 'A reason is required when declining a booking.';
    end if;
    if (v_role = 'manager' and v_booking.status not in ('pending', 'approved'))
       or (v_role = 'principal' and v_booking.status not in ('awaiting_principal', 'approved')) then
      raise exception 'This booking is not available for decline by your role.';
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
    if (v_role = 'manager' and v_booking.status not in ('pending', 'approved'))
       or (v_role = 'principal' and v_booking.status not in ('awaiting_principal', 'approved')) then
      raise exception 'This booking is not available for a date change by your role.';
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
      'awaiting_principal', count(*) filter (where status = 'awaiting_principal'),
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
      'awaiting_principal', count(*) filter (where status = 'awaiting_principal'),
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
    'total', 0, 'pending', 0, 'awaiting_principal', 0, 'rescheduled', 0,
    'approved', 0, 'declined', 0, 'cancelled', 0
  ));
end;
$$;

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

  if v_booking.status not in ('pending', 'awaiting_principal', 'rescheduled') then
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

create or replace function public.get_hall_calendar_slots(
  p_hall_id uuid,
  p_from_date date,
  p_to_date date
)
returns table (
  event_date date,
  start_time time,
  end_time time,
  status text
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.event_date, b.start_time, b.end_time, b.status
  from public.bookings as b
  where b.hall_id = p_hall_id
    and b.event_date between p_from_date and p_to_date
    and b.status in ('approved', 'pending', 'awaiting_principal')
    and p_to_date >= p_from_date
    and p_to_date - p_from_date <= 42
  order by b.event_date, b.start_time;
$$;
