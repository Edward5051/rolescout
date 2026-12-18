import type { ApplicationStatus, Job, UserProfile } from '../data/types';

export function formatPay(job: Job) {
  const unit = job.payType === 'hourly' ? '/hr' : '/task';
  return job.payMin === job.payMax ? `$${job.payMin}${unit}` : `$${job.payMin}–${job.payMax}${unit}`;
}

export function daysAgo(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (d <= 0) return 'Today';
  if (d === 1) return 'Yesterday';
  return `${d} days ago`;
}

const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}+#]+/u).filter(Boolean);

/** True when every word of the shorter skill appears in the longer one. */
function sameSkill(a: string, b: string) {
  const [short, long] = [words(a), words(b)].sort((x, y) => x.length - y.length);
  return short.length > 0 && short.every((w) => long.includes(w));
}

/** Simple 0–100 fit score from the profile. Shown as "match" on cards when signed in. */
export function matchScore(job: Job, p: UserProfile | null): number | null {
  if (!p || (p.categories.length === 0 && p.skills.length === 0)) return null;
  let score = 30;
  if (p.categories.includes(job.category)) score += 35;
  const hits = job.skills.filter((s) => p.skills.some((m) => sameSkill(s, m))).length;
  score += Math.min(25, hits * 12);
  if (p.minRate && job.payMax >= p.minRate) score += 10;
  return Math.min(100, score);
}

/** The URL a visitor is actually sent to: the referral link if set, otherwise the plain listing.
 *  Only the client-side /go fallback uses this. Non-admins never have referralUrl, so they get sourceUrl. */
export function outboundUrl(job: Job) {
  return job.referralUrl.trim() || job.sourceUrl;
}

export function isReferred(job: Job) {
  return Boolean(job.referralUrl.trim()) || Boolean(job.hasReferral);
}

/** Base URL of the `go` edge function. When unset (local dev), Apply links use the client-side /go page. */
export const GO_URL = (import.meta.env.VITE_GO_URL ?? '').replace(/\/+$/, '');

/** Where an Apply button points: the server-side redirect, or the /go fallback when VITE_GO_URL isn't set. */
export function applyHref(job: Job, from: string) {
  const q = `?from=${encodeURIComponent(from)}`;
  return GO_URL ? `${GO_URL}/${encodeURIComponent(job.id)}${q}` : `/go/${encodeURIComponent(job.id)}${q}`;
}

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  saved: 'Saved',
  applied: 'Applied',
  assessment: 'Assessment',
  onboarding: 'Onboarding',
  working: 'Working',
  rejected: 'Not selected',
};

export const PIPELINE: ApplicationStatus[] = ['saved', 'applied', 'assessment', 'onboarding', 'working', 'rejected'];

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
