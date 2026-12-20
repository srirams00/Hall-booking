-- SJC Hall Management System — Seed Data
-- Run after 001_initial_schema.sql

-- 12 Halls migrated from the legacy Hall-booking prototype
insert into public.halls (name, capacity, has_ac, description, amenities, image_key, is_active)
values
  ('Jubilee Building', 500, true, 'Grand hall ideal for large college events, conferences, and celebrations with modern infrastructure.', array['Projector', 'Sound System', 'AC', 'Wheelchair Access'], 'jubilee', true),
  ('ComAV Auditorium', 150, true, 'Intimate auditorium suitable for seminars, workshops, and academic talks with strong acoustics.', array['Projector', 'Sound System', 'AC', 'Stage'], 'comAV', true),
  ('Lawley Hall', 1000, false, 'Spacious open-air venue ideal for cultural events, festivals, and large student gatherings.', array['Sound System', 'Stage', 'Open-Air'], 'lawley', true),
  ('Board Room', 60, true, 'Executive meeting space with conference facilities for formal department and council meetings.', array['WiFi', 'Projector', 'Sound System', 'AC', 'Conference Table'], 'board_room', true),
  ('Sail Auditorium', 300, true, 'Modern venue suitable for symposiums, workshops, exhibitions, and formal college programs.', array['Projector', 'Sound System', 'AC', 'Display Boards'], 'sail', true),
  ('Toulouse Arena', 2000, false, 'Large outdoor arena designed for mega events, concerts, and college-wide assemblies.', array['Sound System', 'Stage', 'Open-Air', 'Seating'], 'toulouse', true),
  ('Balam', 200, true, 'Well-equipped hall suited for department programs, guest lectures, and club activities.', array['Projector', 'Sound System', 'AC', 'Display Boards'], 'sail', true),
  ('Marian Hall', 300, true, 'Modern hall suitable for academic seminars, orientations, and inter-department events.', array['Projector', 'Sound System', 'AC', 'Display Boards'], 'marian', true),
  ('MCA AV', 180, true, 'Audio-visual hall fitted for technical talks, presentations, and coding workshops.', array['Projector', 'Sound System', 'AC', 'Display Boards'], 'MCA', true),
  ('Sequirera', 250, true, 'Multi-purpose hall for department events, association meetings, and seminars.', array['Projector', 'Sound System', 'AC', 'Display Boards'], 'sail', true),
  ('TV.AV Hall', 200, true, 'Media-ready audio-visual hall ideal for screenings, workshops, and presentations.', array['Projector', 'Sound System', 'AC', 'Display Boards'], 'TV', true),
  ('KPJ Hall', 250, true, 'Clean, accessible hall suitable for conferences, exhibitions, and academic sessions.', array['Projector', 'Sound System', 'AC', 'Display Boards'], 'sail', true)
on conflict (name) do nothing;

-- Placeholder departments (replace with official SJC department list as needed)
insert into public.departments (code, name)
values
  ('CS', 'Computer Science'),
  ('IT', 'Information Technology'),
  ('MCA', 'Master of Computer Applications'),
  ('COM', 'Commerce'),
  ('MAT', 'Mathematics'),
  ('PHY', 'Physics'),
  ('CHE', 'Chemistry'),
  ('ENG', 'English'),
  ('TAM', 'Tamil'),
  ('ECO', 'Economics')
on conflict (code) do nothing;

-- To create login accounts:
-- 1. Create users in Supabase Auth (Dashboard -> Authentication -> Users -> Add User)
--    Convention for Department ID login: use <code>@sjc-hall.local (e.g., cs@sjc-hall.local)
--    Manager: manager@sjc-hall.local
--    Principal: principal@sjc-hall.local
-- 2. Then link each auth user in public.profiles:
--
-- insert into public.profiles (id, role, display_name, department_id, email)
-- values
--   ('<MANAGER_AUTH_UUID>', 'manager', 'Hall Manager', null, 'manager@sjc-hall.local'),
--   ('<PRINCIPAL_AUTH_UUID>', 'principal', 'Fr. Principal', null, 'principal@sjc-hall.local'),
--   ('<CS_AUTH_UUID>', 'department', 'Department of Computer Science', (select id from public.departments where code = 'CS'), 'cs@sjc-hall.local');
