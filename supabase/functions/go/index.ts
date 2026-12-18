// GET /go/:jobId?from=<source>
// Logs an outbound Apply click, then 302s to the job's referral_url (or source_url if none is set).
// Deploy with JWT verification off, because browsers follow this link without an Authorization header:
//   supabase functions deploy go --no-verify-jwt     (also set in supabase/config.toml)
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
// Salt for IP hashes. Set IP_HASH_SALT as a secret; falls back to the service key (also secret).
const SALT = Deno.env.get('IP_HASH_SALT') ?? SERVICE_KEY;

const RATE_LIMIT = 20; // clicks
const RATE_WINDOW_MS = 60_000; // per minute, per IP
const AUTH_COOKIE = 'sb-access-token';

const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const text = (status: number, body: string, extra: Record<string, string> = {}) =>
  new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...extra } });

function jobIdFrom(url: URL): string {
  // Works both at /functions/v1/go/<id> (hosted) and /go/<id> (local serve or a proxy rewrite).
  const parts = url.pathname.split('/').filter(Boolean);
  const i = parts.indexOf('go');
  return decodeURIComponent(parts[i + 1] ?? '');
}

function clientIp(req: Request): string | null {
  const fwd = req.headers.get('x-forwarded-for');
  return (fwd?.split(',')[0] ?? req.headers.get('cf-connecting-ip') ?? req.headers.get('x-real-ip'))?.trim() || null;
}

async function sha256(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

function readToken(req: Request): string | null {
  const auth = req.headers.get('authorization');
  if (auth?.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  const cookie = req.headers.get('cookie') ?? '';
  const m = cookie.match(new RegExp(`(?:^|;\\s*)${AUTH_COOKIE}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}

async function userIdFrom(req: Request): Promise<string | null> {
  const token = readToken(req);
  if (!token) return null;
  // Validates the signature and expiry. The anon key or a bad token gives an error, so it counts as a guest.
  const { data, error } = await db.auth.getUser(token);
  return error ? null : (data.user?.id ?? null);
}

function safeDestination(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return text(405, 'Method not allowed', { allow: 'GET, HEAD' });

  const url = new URL(req.url);
  const jobId = jobIdFrom(url);
  if (!jobId) return text(404, 'Role not found');

  const { data: job, error } = await db
    .from('jobs')
    .select('id, platform_id, referral_url, source_url, active')
    .eq('id', jobId)
    .maybeSingle();
  if (error) {
    console.error('job lookup failed', error);
    return text(500, 'Something went wrong. Please try again.');
  }
  if (!job || !job.active) return text(404, 'Role not found or no longer open');

  const referral = safeDestination(job.referral_url);
  const destination = referral ?? safeDestination(job.source_url);
  if (!destination) return text(404, 'This role has no valid link');

  // HEAD (link previews, prefetchers) gets the redirect but isn't counted.
  if (req.method === 'HEAD') return new Response(null, { status: 302, headers: { location: destination, 'cache-control': 'no-store' } });

  const ip = clientIp(req);
  const ipHash = ip ? await sha256(`${SALT}:${ip}`) : null;

  if (ipHash) {
    const since = new Date(Date.now() - RATE_WINDOW_MS).toISOString();
    const { count, error: countErr } = await db
      .from('clicks')
      .select('id', { count: 'exact', head: true })
      .eq('ip_hash', ipHash)
      .gte('created_at', since);
    if (countErr) console.error('rate-limit count failed', countErr);
    else if ((count ?? 0) >= RATE_LIMIT) return text(429, 'Too many requests. Please wait a minute and try again.', { 'retry-after': '60' });
  }

  const source = (url.searchParams.get('from') ?? 'direct').replace(/[^\w-]/g, '').slice(0, 40) || 'direct';
  const { error: insertErr } = await db.from('clicks').insert({
    job_id: job.id,
    platform_id: job.platform_id,
    user_id: await userIdFrom(req),
    referred: Boolean(referral),
    source,
    ip_hash: ipHash,
  });
  // Never block the visitor because logging failed.
  if (insertErr) console.error('click insert failed', insertErr);

  return new Response(null, { status: 302, headers: { location: destination, 'cache-control': 'no-store' } });
});
