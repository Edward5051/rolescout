// Inserts (or updates) the sample listings from src/data/jobs.ts.
// Usage: npm run seed   (reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.local)
// Uses the service role, which bypasses RLS. Never expose that key to the browser.
import { createClient } from '@supabase/supabase-js';
import { SEED_JOBS } from '../src/data/jobs.ts';
import { jobToRow } from '../src/lib/db.ts';

const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Set SUPABASE_URL (or VITE_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false } });
const { error, count } = await db.from('jobs').upsert(SEED_JOBS.map(jobToRow), { onConflict: 'id', count: 'exact' });
if (error) {
  console.error('Seed failed:', error.message);
  process.exit(1);
}
console.log(`Seeded ${count ?? SEED_JOBS.length} jobs.`);
