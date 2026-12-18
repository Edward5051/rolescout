import { describe, expect, it } from 'vitest';
import { SEED_JOBS } from '../data/jobs';
import type { Job, UserProfile } from '../data/types';
import { formatPay, matchScore } from './util';

const job: Job = {
  ...SEED_JOBS[0],
  category: 'Coding',
  payMin: 30,
  payMax: 50,
  payType: 'hourly',
  skills: ['JavaScript', 'Code review'],
};

const user: UserProfile = {
  id: 'test-user',
  name: 'Sample User',
  email: 'sample@example.com',
  headline: '',
  country: '',
  categories: [],
  skills: [],
  hoursPerWeek: 10,
  minRate: 0,
};

describe('formatPay', () => {
  it('shows a range', () => {
    expect(formatPay(job)).toBe('$30\u201350/hr');
  });

  it('shows one number when min and max are equal', () => {
    expect(formatPay({ ...job, payMin: 50 })).toBe('$50/hr');
  });

  it('uses /task for per-task pay', () => {
    expect(formatPay({ ...job, payType: 'per-task' })).toBe('$30\u201350/task');
  });
});

describe('matchScore', () => {
  it('returns null when the profile is empty', () => {
    expect(matchScore(job, user)).toBeNull();
  });

  it('adds points for category, skill and rate', () => {
    const p = { ...user, categories: [job.category], skills: ['javascript'], minRate: 40 };
    expect(matchScore(job, p)).toBe(87);
  });

  it('matches a whole word inside a longer skill', () => {
    expect(matchScore(job, { ...user, skills: ['review'] })).toBe(42);
  });

  it('does not match part of a word', () => {
    expect(matchScore(job, { ...user, skills: ['Java'] })).toBe(30);
    expect(matchScore(job, { ...user, skills: ['R'] })).toBe(30);
  });
});
