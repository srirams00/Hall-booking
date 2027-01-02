-- Fix Supabase Security Advisor warnings without affecting active RPCs or triggers.

-- 1. Pin search_path on set_updated_at() (0011_function_search_path_mutable).
-- now() is in pg_catalog, which is always searched.
alter function public.set_updated_at() set search_path = '';

-- 2. Revoke direct API/RPC execute access on trigger-only SECURITY DEFINER functions
-- (0029_authenticated_security_definer_function_executable).
-- Triggers still fire normally on INSERT/UPDATE.
revoke execute on function public.log_booking_submitted() from public, anon, authenticated;
revoke execute on function public.validate_booking_write() from public, anon, authenticated;
