-- Rubric: initial schema. Tables for profiles, jobs, applications and clicks, with RLS.

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  name           text not null default '',
  headline       text not null default '',
  country        text not null default '',
  categories     text[] not null default '{}',
  skills         text[] not null default '{}',
  hours_per_week int not null default 20,
  min_rate       int not null default 0,
  is_admin       boolean not null default false,
  created_at     timestamptz not null default now()
);

-- Reads the caller's admin flag without going through profiles' own RLS (avoids policy recursion).
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

alter table public.profiles enable row level security;

create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "profiles: insert own" on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- RLS limits a user to their own row, but on its own it would still let them set is_admin = true.
-- Column grants close that: is_admin can only be changed with the service role or the SQL editor.
revoke insert, update on public.profiles from anon, authenticated;
grant insert (id, name, headline, country, categories, skills, hours_per_week, min_rate) on public.profiles to authenticated;
grant update (name, headline, country, categories, skills, hours_per_week, min_rate) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- jobs  (mirrors the Job type in src/data/types.ts)
-- ---------------------------------------------------------------------------
create table public.jobs (
  id             text primary key,
  platform_id    text not null check (platform_id in ('mercor', 'micro1', 'outlier', 'alignerr', 'dataannotation')),
  title          text not null,
  category       text not null check (category in ('Coding', 'STEM', 'Writing', 'Languages', 'Medicine', 'Law & Finance', 'Generalist')),
  pay_min        int not null default 0,
  pay_max        int not null default 0,
  pay_type       text not null default 'hourly' check (pay_type in ('hourly', 'per-task')),
  hours_per_week text not null default '',
  locations      text not null default '',
  skills         text[] not null default '{}',
  summary        text not null default '',
  requirements   text[] not null default '{}',
  source_url     text not null default '',
  referral_url   text not null default '',
  posted_at      date not null default current_date,
  featured       boolean not null default false,
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index jobs_active_posted_idx on public.jobs (active, posted_at desc);

alter table public.jobs enable row level security;

create policy "jobs: anyone reads active" on public.jobs
  for select to anon, authenticated using (active or public.is_admin());
create policy "jobs: admin inserts" on public.jobs
  for insert to authenticated with check (public.is_admin());
create policy "jobs: admin updates" on public.jobs
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "jobs: admin deletes" on public.jobs
  for delete to authenticated using (public.is_admin());

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger jobs_touch before update on public.jobs
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- applications  (one row per user per job)
-- ---------------------------------------------------------------------------
create table public.applications (
  user_id    uuid not null references auth.users (id) on delete cascade,
  job_id     text not null references public.jobs (id) on delete cascade,
  status     text not null check (status in ('saved', 'applied', 'assessment', 'onboarding', 'working', 'rejected')),
  note       text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, job_id)
);

alter table public.applications enable row level security;

create policy "applications: read own" on public.applications
  for select to authenticated using (user_id = auth.uid());
create policy "applications: insert own" on public.applications
  for insert to authenticated with check (user_id = auth.uid());
create policy "applications: update own" on public.applications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "applications: delete own" on public.applications
  for delete to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- clicks  (outbound Apply clicks)
-- ---------------------------------------------------------------------------
create table public.clicks (
  id          uuid primary key default gen_random_uuid(),
  job_id      text not null references public.jobs (id) on delete cascade,
  platform_id text not null,
  user_id     uuid references auth.users (id) on delete set null,
  referred    boolean not null default false,
  source      text not null default 'direct',
  created_at  timestamptz not null default now()
);

create index clicks_created_idx on public.clicks (created_at desc);
create index clicks_platform_created_idx on public.clicks (platform_id, created_at desc);

alter table public.clicks enable row level security;

-- Only admins can read. There are no insert, update or delete policies, so anon and authenticated
-- can't write. Rows are inserted by the `go` edge function using the service role (which bypasses RLS).
create policy "clicks: admin reads" on public.clicks
  for select to authenticated using (public.is_admin());
