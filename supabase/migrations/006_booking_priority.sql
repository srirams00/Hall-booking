-- Add optional high-priority request fields to bookings
alter table public.bookings
  add column if not exists is_priority boolean not null default false,
  add column if not exists priority_reason text not null default '';
