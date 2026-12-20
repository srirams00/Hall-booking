-- SJC Hall Management System — Demo Users Seed
-- Creates: manager, principal, and 2 demo departments (CS, IT)
-- Run in Supabase SQL Editor for project hgtudllszmunuhfoxqqg
-- AFTER running 001_initial_schema.sql and seed.sql.
--
-- WARNING: Demo passwords only! Change them before any production use.
--
-- Login credentials created by this script:
--   Role        | Login ID  | Email                    | Password
--   ------------|-----------|--------------------------|---------------
--   manager     | manager   | manager@sjc-hall.local   | Manager@123
--   principal   | principal | principal@sjc-hall.local | Principal@123
--   department  | CS        | cs@sjc-hall.local        | CsDept@123
--   department  | IT        | it@sjc-hall.local        | ItDept@123

create extension if not exists pgcrypto;

do $$
declare
  v_user record;
  v_user_id uuid;
  v_dept_id uuid;
begin
  for v_user in
    select * from (values
      ('manager@sjc-hall.local',   'Manager@123',   'manager',    'Hall Manager',                     null, '9000000001'),
      ('principal@sjc-hall.local', 'Principal@123', 'principal',  'Fr. Principal',                    null, '9000000002'),
      ('cs@sjc-hall.local',        'CsDept@123',    'department', 'Department of Computer Science',   'CS', '9000000010'),
      ('it@sjc-hall.local',        'ItDept@123',    'department', 'Department of Information Tech',   'IT', '9000000011')
    ) as t(email, password, role, display_name, dept_code, phone)
  loop
    select id into v_user_id
    from auth.users
    where lower(email) = lower(v_user.email);

    if v_user_id is null then
      v_user_id := gen_random_uuid();

      insert into auth.users (
        instance_id,
        id,
        aud,
        role,
        email,
        encrypted_password,
        email_confirmed_at,
        confirmation_token,
        recovery_token,
        email_change_token_new,
        email_change,
        raw_app_meta_data,
        raw_user_meta_data,
        created_at,
        updated_at
      ) values (
        '00000000-0000-0000-0000-000000000000',
        v_user_id,
        'authenticated',
        'authenticated',
        v_user.email,
        crypt(v_user.password, gen_salt('bf')),
        now(),
        '',
        '',
        '',
        '',
        jsonb_build_object('provider', 'email', 'providers', array['email']),
        jsonb_build_object('display_name', v_user.display_name),
        now(),
        now()
      );

      insert into auth.identities (
        id,
        user_id,
        identity_data,
        provider,
        provider_id,
        last_sign_in_at,
        created_at,
        updated_at
      ) values (
        gen_random_uuid(),
        v_user_id,
        jsonb_build_object('sub', v_user_id::text, 'email', v_user.email, 'email_verified', true),
        'email',
        v_user_id::text,
        now(),
        now(),
        now()
      );
    end if;

    v_dept_id := null;
    if v_user.dept_code is not null then
      select id into v_dept_id
      from public.departments
      where code = v_user.dept_code;
    end if;

    insert into public.profiles (id, role, display_name, department_id, email, phone)
    values (v_user_id, v_user.role, v_user.display_name, v_dept_id, v_user.email, v_user.phone)
    on conflict (id) do update
      set role = excluded.role,
          display_name = excluded.display_name,
          department_id = excluded.department_id,
          email = excluded.email,
          phone = excluded.phone;
  end loop;
end $$;

-- Verify created accounts
select p.role, d.code as dept_code, p.display_name, p.email
from public.profiles p
left join public.departments d on d.id = p.department_id
order by p.role, d.code nulls first;
