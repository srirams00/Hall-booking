-- Resolve Supabase Performance Advisor WARN and INFO items with no behavior change.

-- 1. Covering indexes for foreign keys (0001_unindexed_foreign_keys, INFO).
create index if not exists idx_booking_events_actor_id on public.booking_events (actor_id);
create index if not exists idx_bookings_created_by on public.bookings (created_by);
create index if not exists idx_bookings_decided_by on public.bookings (decided_by);
create index if not exists idx_profiles_department_id on public.profiles (department_id);

-- 2. Evaluate auth.uid() once per query instead of per row (0003_auth_rls_initplan, WARN).
drop policy if exists profiles_read_self_or_admin on public.profiles;
create policy profiles_read_self_or_admin on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or public.current_user_role() in ('manager', 'principal')
  );

drop policy if exists bookings_insert on public.bookings;
create policy bookings_insert on public.bookings
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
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

-- 3. Remove duplicate permissive SELECT policy on departments (0006_multiple_permissive_policies, WARN).
-- departments_read_all already allows SELECT for all authenticated users, including managers.
drop policy if exists departments_manager_write on public.departments;

drop policy if exists departments_manager_insert on public.departments;
create policy departments_manager_insert on public.departments
  for insert to authenticated
  with check (public.current_user_role() = 'manager');

drop policy if exists departments_manager_update on public.departments;
create policy departments_manager_update on public.departments
  for update to authenticated
  using (public.current_user_role() = 'manager')
  with check (public.current_user_role() = 'manager');

drop policy if exists departments_manager_delete on public.departments;
create policy departments_manager_delete on public.departments
  for delete to authenticated
  using (public.current_user_role() = 'manager');
