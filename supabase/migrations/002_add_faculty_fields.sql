-- Add faculty tracking fields to bookings
alter table public.bookings
  add column if not exists faculty_id text not null default '',
  add column if not exists contact_email text not null default '';
