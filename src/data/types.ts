export type PlatformId = 'brightpath' | 'kestrel' | 'tasklane' | 'quorum' | 'inkwell';

export interface Platform {
  id: PlatformId;
  name: string;
  url: string;
  blurb: string;
  /** How the platform's referral program attributes and pays. Shown on the platform page and in admin. */
  referralModel: string;
  /** Rules we must respect when sending people there. Shown in admin as a reminder. */
  referralRules: string[];
  /** Brand colour for the small platform badge (not their logo). */
  color: string;
}

export type JobCategory =
  | 'Coding'
  | 'STEM'
  | 'Writing'
  | 'Languages'
  | 'Medicine'
  | 'Law & Finance'
  | 'Generalist';

export type PayType = 'hourly' | 'per-task';

export interface Job {
  id: string;
  platformId: PlatformId;
  title: string;
  category: JobCategory;
  payMin: number;
  payMax: number;
  payType: PayType;
  hoursPerWeek: string;
  locations: string; // e.g. "Worldwide" or "US, UK, CA"
  skills: string[];
  summary: string;
  requirements: string[];
  /** The original listing on the platform (without referral params). */
  sourceUrl: string;
  /**
   * Fred's personal referral link for this listing, pasted from the platform's referral
   * dashboard. Empty means we link to sourceUrl without a referral.
   */
  referralUrl: string;
  /**
   * Whether a referral link is set. Public visitors only get this flag, because referral_url is
   * readable only by admins (see supabase/migrations/002).
   */
  hasReferral?: boolean;
  postedAt: string; // ISO date
  featured?: boolean;
  active: boolean;
}

export type ApplicationStatus = 'saved' | 'applied' | 'assessment' | 'onboarding' | 'working' | 'rejected';

export interface Application {
  jobId: string;
  status: ApplicationStatus;
  updatedAt: string;
  note: string;
}

export interface ClickEvent {
  id: string;
  jobId: string;
  platformId: PlatformId;
  at: string;
  /** Whether the outbound link carried a referral. */
  referred: boolean;
  /** Supabase auth user id, when the click came from a signed-in visitor. */
  userId: string | null;
  source: string; // page the click came from
}

export interface UserProfile {
  /** Supabase auth user id. */
  id: string;
  name: string;
  email: string;
  headline: string;
  country: string;
  categories: JobCategory[];
  skills: string[];
  hoursPerWeek: number;
  minRate: number;
}
