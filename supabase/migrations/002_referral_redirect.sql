-- Server-side referral redirect (edge function `go`).
-- 1. Hide jobs.referral_url from the public API. RLS works on rows, so leaving the column out of the
--    client's select isn't enough: anyone with the anon key could ask for it. Column grants enforce it.
-- 2. Store a salted IP hash on clicks so the function can rate-limit per IP.

-- Public flag so pages can still show "this is a referral link" without seeing the link.
alter table public.jobs
  add column has_referral boolean generated always as (referral_url <> '') stored;

revoke select on public.jobs from anon, authenticated;
grant select (
  id, platform_id, title, category, pay_min, pay_max, pay_type, hours_per_week, locations, skills,
  summary, requirements, source_url, posted_at, featured, active, has_referral, created_at, updated_at
) on public.jobs to anon, authenticated;

-- Admins still write referral_url with plain insert/update (column INSERT/UPDATE grants are unchanged)
-- and read it through this function.
create or replace function public.admin_jobs()
returns setof public.jobs
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return query select * from public.jobs order by posted_at desc;
end;
$$;

revoke all on function public.admin_jobs() from public, anon;
grant execute on function public.admin_jobs() to authenticated;

-- Rate limiting: the function counts recent clicks per salted IP hash (raw IPs are never stored).
alter table public.clicks add column ip_hash text;
create index clicks_ip_recent_idx on public.clicks (ip_hash, created_at desc) where ip_hash is not null;
