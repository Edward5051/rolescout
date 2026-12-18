// POST /link-check   body: { jobIds?: string[] }   (admin only, run on demand from /admin)
// Requests each listing's source_url and reports the HTTP status, so the admin can close dead listings.
// One request per listing, made only when an admin clicks "Check links". This is not a crawler.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const TIMEOUT_MS = 8000;
const CONCURRENCY = 5;
const MAX_JOBS = 300;

const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

export interface LinkResult {
  jobId: string;
  url: string;
  /** HTTP status, or null when the request failed (DNS, timeout, TLS, invalid URL). */
  status: number | null;
  error?: string;
}

async function probe(url: string): Promise<{ status: number | null; error?: string }> {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return { status: null, error: 'Not an http(s) URL' };
  } catch {
    return { status: null, error: 'Invalid URL' };
  }
  const attempt = async (method: 'HEAD' | 'GET') => {
    const res = await fetch(url, {
      method,
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; RubricLinkCheck/1.0)' },
    });
    await res.body?.cancel();
    return res.status;
  };
  try {
    let status = await attempt('HEAD');
    // Some sites don't support HEAD, so retry those with GET before reporting them.
    if ([403, 405, 501].includes(status)) status = await attempt('GET');
    return { status };
  } catch (e) {
    return { status: null, error: e instanceof Error ? e.name === 'TimeoutError' ? 'Timed out' : e.message : String(e) };
  }
}

async function isAdmin(req: Request): Promise<boolean> {
  const token = req.headers.get('authorization')?.replace(/^bearer\s+/i, '');
  if (!token) return false;
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return false;
  const { data: prof } = await db.from('profiles').select('is_admin').eq('id', data.user.id).maybeSingle();
  return Boolean(prof?.is_admin);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });
  if (!(await isAdmin(req))) return json(403, { error: 'Admin only' });

  let jobIds: string[] | undefined;
  try {
    const body = await req.json();
    if (Array.isArray(body?.jobIds)) jobIds = body.jobIds.filter((x: unknown) => typeof x === 'string');
  } catch {
    /* empty body: check every active listing */
  }

  let q = db.from('jobs').select('id, source_url').limit(MAX_JOBS);
  q = jobIds?.length ? q.in('id', jobIds) : q.eq('active', true);
  const { data: jobs, error } = await q;
  if (error) return json(500, { error: error.message });

  const results: LinkResult[] = [];
  const queue = [...(jobs ?? [])];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        results.push({ jobId: job.id, url: job.source_url, ...(await probe(job.source_url)) });
      }
    }),
  );

  return json(200, { checkedAt: new Date().toISOString(), results });
});
