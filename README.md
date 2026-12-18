# Rubric: AI training jobs referral site (MVP frontend)

Rubric is a job board for paid AI training work (the sample platforms BrightPath, Kestrel AI, TaskLane, Quorum Experts and Inkwell Data are fictional). Candidates browse roles, apply on the platform through your referral link, and track their applications in a dashboard. "Rubric" is a working name, so change it in `index.html`, `src/components/ui.tsx` and `public/favicon.svg`.

## Run it
```
npm install
cp .env.example .env.local   # then fill in your Supabase URL and keys
npm run dev                  # http://localhost:5173
npm run build                # outputs to dist/
```

## Supabase setup
1. Create a Supabase project. In **Authentication → URL Configuration**, add `http://localhost:5173` and your production URL to the redirect URLs (magic links redirect to `/dashboard` and `/dashboard/profile`).
2. Apply the migrations in `supabase/migrations/` in order (`supabase db push` with the CLI, or paste them into the SQL editor).
3. Seed the sample listings: `npm run seed`. This needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`. Never prefix the service key with `VITE_`.
4. Sign in once, then make yourself an admin in the SQL editor. Users can't set this themselves, because the column isn't granted to them:
   ```sql
   update public.profiles set is_admin = true
   where id = (select id from auth.users where email = 'you@example.com');
   ```
5. Deploy the edge functions, then set `VITE_GO_URL=https://<project-ref>.supabase.co/functions/v1/go`:
   ```
   supabase functions deploy go --no-verify-jwt
   supabase functions deploy link-check
   supabase secrets set IP_HASH_SALT=<random string>
   ```
   Without `VITE_GO_URL`, Apply buttons use the client-side `/go` page. That fallback is for local dev only: it can't write clicks, and it sends visitors to the plain listing URL.

## Stack
This uses the same stack as the Solidity IDE: Vite 5, React 18 and TypeScript, plus react-router 6 and lucide-react. All styling is in `src/styles.css` (CSS variables, light and dark). The backend is Supabase: Postgres with RLS, magic-link auth and two edge functions. `src/lib/store.tsx` wraps it behind `useStore()`, with optimistic updates.

## Pages
| Route | What it is |
|---|---|
| `/` | Landing page: search, browse by field, featured roles, how it works, disclosure |
| `/jobs` | Search and filters (field, platform, minimum rate, sort by newest, pay or match). Filters are kept in the URL. |
| `/jobs/:id` | Role detail with an Apply button and Save to tracker |
| `/go/:id` | Local-dev fallback redirect, used when `VITE_GO_URL` is unset. In production, old `/go/:id` links forward to the `go` edge function. |
| `/platforms` | One card per platform |
| `/how-it-works` | Independence statement and referral disclosure |
| `/signin` | Email magic-link sign-in and sign-up |
| `/dashboard` | Overview: stats, "Did you apply?" follow-ups, top matches, recent activity |
| `/dashboard/tracker` | Kanban: Saved → Applied → Assessment → Onboarding → Working / Not selected, with notes |
| `/dashboard/matches` | All roles ranked by profile fit |
| `/dashboard/profile` | Fields, skills, minimum rate, hours |
| `/admin` | Referral health (missing referral links, dead listing URLs, the BrightPath 100-per-30-day meter, bulk "Mark as closed"), add and edit listings and paste referral links, click stats, CSV export, and the referral rules for each platform |

## How referral tracking works
1. You get your own referral link from each platform's referral dashboard. BrightPath gives one link per referrer, and Kestrel AI gives one link per role.
2. In `/admin`, paste the link into **Your referral link** on each listing.
3. Every Apply button links to the `go` edge function (`supabase/functions/go`). It looks up the job with the service role, logs a click (job, platform, user if known, source, salted IP hash), rate-limits each IP to 20 clicks a minute, and returns a 302 to the referral link, or to the plain listing if none is set. `referral_url` isn't granted to the public API roles, so the links never reach the browser. Admins read them through the `admin_jobs()` RPC.
   - Clicks get a `user_id` only when the function is served from the site's own domain (for example a hosting rewrite from `/go/*` to the function), because the browser then sends the `sb-access-token` cookie. On the default `*.supabase.co` URL, clicks are logged as guests.
4. **Attribution and payment happen on the platform, not on Rubric.** Rubric only counts clicks. Sign-ups, hours and payouts appear in each platform's referral dashboard.

What the sample programs pay (fictional terms, for demo only):
- **BrightPath**: 20% of the referee's earnings, capped at 4x their first hourly rate. Paid twice a week after ID verification. Limit of 100 link uses per 30 days.
- **Kestrel AI**: a flat amount per role (up to about $3,000), paid once the referee has logged 10 hours. Credited to your Kestrel wallet.

## Rules the site is built around
- There is **no scraping**. Listings are added by hand, because platform terms ban bots and scrapers.
- The site states on every outbound step that it is **independent**. It never claims to be a recruiter or agent, and it promises no pay or placement.
- **Referral disclosure** appears in the footer, on the redirect page and on the How it works page (FTC-style).
- **No cash-back or shared bounties** for candidates, because platform terms ban inducements.
- **No platform logos**. Badges show only the platform name and a colour dot.
- Before launch, email each platform's partnerships team and get **written OK** for a third-party referral site.

## Before production
- The server-side redirect skips the old disclosure page. The referral disclosure now appears only on the role page, the footer and How it works, not on the outbound step itself. Check that this still meets your disclosure rule, or add a line next to the card Apply buttons.
- Put real referral links in `/admin` (the database), not in `src/data/jobs.ts`: that file is still served as a static chunk.
- Replace the sample listings in `src/data/jobs.ts`. They are placeholders.
- Add a privacy policy and terms page, analytics with consent, and SEO (an SSR or prerendered job pages).
