// Row shapes in Postgres (snake_case) and conversions to and from the app types (camelCase).
import type { Application, ApplicationStatus, ClickEvent, Job, JobCategory, PayType, PlatformId, UserProfile } from '../data/types';

export interface JobRow {
  id: string;
  platform_id: PlatformId;
  title: string;
  category: JobCategory;
  pay_min: number;
  pay_max: number;
  pay_type: PayType;
  hours_per_week: string;
  locations: string;
  skills: string[];
  summary: string;
  requirements: string[];
  source_url: string;
  referral_url?: string;
  /** Generated column (referral_url <> ''). Read-only. */
  has_referral?: boolean;
  posted_at: string;
  featured: boolean;
  active: boolean;
}

export interface ProfileRow {
  id: string;
  name: string;
  headline: string;
  country: string;
  categories: string[];
  skills: string[];
  hours_per_week: number;
  min_rate: number;
  is_admin: boolean;
}

export interface ApplicationRow {
  user_id: string;
  job_id: string;
  status: ApplicationStatus;
  note: string;
  updated_at: string;
}

export interface ClickRow {
  id: string;
  job_id: string;
  platform_id: PlatformId;
  user_id: string | null;
  referred: boolean;
  source: string;
  created_at: string;
}

/** Everything the public may read. referral_url is not granted to anon/authenticated. */
export const PUBLIC_JOB_COLUMNS =
  'id, platform_id, title, category, pay_min, pay_max, pay_type, hours_per_week, locations, skills, summary, requirements, source_url, posted_at, featured, active, has_referral';

export const jobFromRow = (r: JobRow): Job => ({
  id: r.id,
  platformId: r.platform_id,
  title: r.title,
  category: r.category,
  payMin: r.pay_min,
  payMax: r.pay_max,
  payType: r.pay_type,
  hoursPerWeek: r.hours_per_week,
  locations: r.locations,
  skills: r.skills ?? [],
  summary: r.summary,
  requirements: r.requirements ?? [],
  sourceUrl: r.source_url,
  referralUrl: r.referral_url ?? '',
  hasReferral: r.has_referral ?? Boolean(r.referral_url),
  postedAt: r.posted_at,
  featured: r.featured,
  active: r.active,
});

export const jobToRow = (j: Job): JobRow => ({
  id: j.id,
  platform_id: j.platformId,
  title: j.title,
  category: j.category,
  pay_min: j.payMin,
  pay_max: j.payMax,
  pay_type: j.payType,
  hours_per_week: j.hoursPerWeek,
  locations: j.locations,
  skills: j.skills,
  summary: j.summary,
  requirements: j.requirements,
  source_url: j.sourceUrl,
  referral_url: j.referralUrl.trim(),
  posted_at: j.postedAt,
  featured: Boolean(j.featured),
  active: j.active,
});

export const profileFromRow = (r: ProfileRow, email: string): UserProfile => ({
  id: r.id,
  name: r.name,
  email,
  headline: r.headline,
  country: r.country,
  categories: (r.categories ?? []) as JobCategory[],
  skills: r.skills ?? [],
  hoursPerWeek: r.hours_per_week,
  minRate: r.min_rate,
});

/** Only the columns a user may write (is_admin, id and email are excluded). */
export function profilePatchToRow(p: Partial<UserProfile>) {
  const row: Partial<Omit<ProfileRow, 'id' | 'is_admin'>> = {};
  if (p.name !== undefined) row.name = p.name;
  if (p.headline !== undefined) row.headline = p.headline;
  if (p.country !== undefined) row.country = p.country;
  if (p.categories !== undefined) row.categories = p.categories;
  if (p.skills !== undefined) row.skills = p.skills;
  if (p.hoursPerWeek !== undefined) row.hours_per_week = Number.isFinite(p.hoursPerWeek) ? Math.round(p.hoursPerWeek) : 0;
  if (p.minRate !== undefined) row.min_rate = Number.isFinite(p.minRate) ? Math.round(p.minRate) : 0;
  return row;
}

export const appFromRow = (r: ApplicationRow): Application => ({
  jobId: r.job_id,
  status: r.status,
  note: r.note,
  updatedAt: r.updated_at,
});

export const clickFromRow = (r: ClickRow): ClickEvent => ({
  id: r.id,
  jobId: r.job_id,
  platformId: r.platform_id,
  at: r.created_at,
  referred: r.referred,
  userId: r.user_id,
  source: r.source,
});
