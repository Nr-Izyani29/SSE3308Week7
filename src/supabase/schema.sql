-- =====================================================================
-- Student Task Web App: Supabase database setup
-- Run in Supabase -> SQL Editor (for a fresh project).
-- Replace "student-task-web-app" if your Firebase project ID is different.
-- =====================================================================

-- 1. Tasks table
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,                                   -- Firebase UID of the owner
  title text not null check (char_length(trim(title)) between 1 and 100),
  completed boolean not null default false,
  priority text not null default 'medium'
    check (priority in ('low', 'medium', 'high')),
  due_date date,                                           -- optional
  created_at timestamptz not null default now()
);

-- 2. Turn on Row Level Security
alter table public.tasks enable row level security;

-- 3. Table privileges
--    Browser roles may only READ. Only the Edge Function (service_role) may write.
grant select on public.tasks to anon, authenticated;
grant select, insert, update, delete on public.tasks to service_role;

-- 4. RLS policy: a user can only read their own tasks,
--    and only with a login token from OUR Firebase project
create policy "Read own tasks" on public.tasks
  for select to anon, authenticated
  using (
    auth.jwt()->>'iss' = 'https://securetoken.google.com/student-task-web-app'
    and auth.jwt()->>'aud' = 'student-task-web-app'
    and auth.jwt()->>'sub' = user_id
  );

-- No insert/update/delete policies: direct writes from the browser are blocked.

-- 5. Real-time updates for the dashboard
alter publication supabase_realtime add table public.tasks;