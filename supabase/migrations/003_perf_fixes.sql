-- Performance fixes from the Supabase advisors.
-- 1. Wrap auth.uid() in a subselect so RLS evaluates it once per query, not once per row.
-- 2. Index foreign keys that had no covering index.

alter policy "profiles: read own" on public.profiles using (id = (select auth.uid()));
alter policy "profiles: insert own" on public.profiles with check (id = (select auth.uid()));
alter policy "profiles: update own" on public.profiles using (id = (select auth.uid())) with check (id = (select auth.uid()));

alter policy "applications: read own" on public.applications using (user_id = (select auth.uid()));
alter policy "applications: insert own" on public.applications with check (user_id = (select auth.uid()));
alter policy "applications: update own" on public.applications using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
alter policy "applications: delete own" on public.applications using (user_id = (select auth.uid()));

create index applications_job_idx on public.applications (job_id);
create index clicks_job_idx on public.clicks (job_id);
create index clicks_user_idx on public.clicks (user_id) where user_id is not null;
