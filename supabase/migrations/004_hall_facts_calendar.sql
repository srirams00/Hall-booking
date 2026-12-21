-- Per-hall informational copy shown during booking.
alter table public.halls
  add column if not exists did_you_know text not null default '';

-- Share only availability dates, times, and statuses; never expose booking or
-- department identity details through the public calendar endpoint.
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
    and b.status in ('approved', 'pending')
    and p_to_date >= p_from_date
    and p_to_date - p_from_date <= 42
  order by b.event_date, b.start_time;
$$;

revoke all on function public.get_hall_calendar_slots(uuid, date, date) from public;
grant execute on function public.get_hall_calendar_slots(uuid, date, date) to anon, authenticated;
