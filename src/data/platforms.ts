import type { Platform, PlatformId } from './types';

// SAMPLE DATA. These platforms are fictional, and their referral terms are made up for demo purposes.
// The .example URLs are reserved for documentation and never resolve.
export const PLATFORMS: Record<PlatformId, Platform> = {
  brightpath: {
    id: 'brightpath',
    name: 'BrightPath',
    url: 'https://brightpath.example',
    blurb: 'Matches domain experts (engineers, doctors, lawyers, researchers) with AI labs for hourly evaluation and training work.',
    referralModel:
      'One personal referral link per referrer (works on any listing). The candidate signs up through it and confirms the referral within ~7 days. Referrer earns 20% of the referee’s earnings up to a cap (4x the first hourly rate). Paid twice a week after ID verification.',
    referralRules: [
      'No spam, unsolicited or misleading outreach.',
      'Do not imply you are BrightPath or a BrightPath recruiter.',
      'Paid job ads must not use the BrightPath brand.',
      'No self-referrals or duplicate accounts.',
      'Max 100 link uses per rolling 30 days.',
    ],
    color: '#111827',
  },
  kestrel: {
    id: 'kestrel',
    name: 'Kestrel AI',
    url: 'https://kestrel.example',
    blurb: 'Runs an AI interviewer to vet experts, then staffs them on human-data projects for frontier labs.',
    referralModel:
      'Per-role referral links generated in the Kestrel referral portal. The candidate must apply through that link. A flat bounty per role (shown on each posting, up to ~$3,000) is paid after the referee logs 10 hours, credited to a Kestrel wallet.',
    referralRules: [
      'No scrapers or bots, and no automated referral submission. Add listings by hand.',
      'Do not claim to be Kestrel’s recruiter or agent, or promise pay or placement.',
      'Do not share payouts with candidates or offer them inducements.',
      'Kestrel owns its name and logo. Do not use the logo without permission.',
      'Promotional content needs written pre-approval and an FTC disclosure.',
    ],
    color: '#4f46e5',
  },
  tasklane: {
    id: 'tasklane',
    name: 'TaskLane',
    url: 'https://tasklane.example',
    blurb: 'Large pool of flexible, task-based AI training work across writing, coding, STEM and languages.',
    referralModel: 'Not researched yet. Check the current referral terms before adding a referral link.',
    referralRules: ['Review the platform’s referral terms before adding a referral link.'],
    color: '#ea580c',
  },
  quorum: {
    id: 'quorum',
    name: 'Quorum Experts',
    url: 'https://quorum.example',
    blurb: 'Expert annotation and evaluation projects, often for specialists with advanced degrees.',
    referralModel: 'Not researched yet. Check the current referral terms before adding a referral link.',
    referralRules: ['Review the platform’s referral terms before adding a referral link.'],
    color: '#0891b2',
  },
  inkwell: {
    id: 'inkwell',
    name: 'Inkwell Data',
    url: 'https://inkwell.example',
    blurb: 'Flexible remote work rating chatbot responses and writing training data.',
    referralModel: 'Not researched yet. Check the current referral terms before adding a referral link.',
    referralRules: ['Review the platform’s referral terms before adding a referral link.'],
    color: '#16a34a',
  },
};

export const PLATFORM_LIST = Object.values(PLATFORMS);
