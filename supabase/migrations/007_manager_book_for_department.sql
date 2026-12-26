-- Allow Hall Manager to create bookings on behalf of any department (as pending or approved)
-- Keep existing department insert rules and the overlap exclusion constraint intact.

drop policy if exists bookings_department_insert on public.bookings;
drop policy if exists bookings_insert on public.bookings;

create policy bookings_insert on public.bookings
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and (
      (
        public.current_user_role() = 'department'
        and department_id = public.current_user_department_id()
        and status = 'pending'
      )
      or (
        public.current_user_role() = 'manager'
        and status in ('pending', 'approved')
      )
    )
  );

-- Record clear audit note when the Manager books on behalf of a department
create or replace function public.log_booking_submitted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_action text;
  v_note text;
begin
  v_role := public.current_user_role();
  if v_role = 'manager' and new.status = 'approved' then
    v_action := 'approved';
    v_note := 'Booked and approved by Manager on behalf of department.';
  elsif v_role = 'manager' then
    v_action := 'submitted';
    v_note := 'Booking requested by Manager on behalf of department.';
  else
    v_action := 'submitted';
    v_note := 'Request submitted by department.';
  end if;

  insert into public.booking_events (booking_id, actor_id, action, note, metadata)
  values (
    new.id,
    new.created_by,
    v_action,
    v_note,
    jsonb_build_object(
      'event_date', new.event_date,
      'start_time', new.start_time,
      'end_time', new.end_time
    )
  );
  return new;
end;
$$;
