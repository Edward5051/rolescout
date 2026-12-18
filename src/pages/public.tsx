import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Check, Clock, Globe, Search, ShieldCheck, Sparkles, Target } from 'lucide-react';
import { PLATFORMS, PLATFORM_LIST } from '../data/platforms';
import type { JobCategory } from '../data/types';
import { useStore } from '../lib/store';
import { ApplyLink, Empty, JobCard, PlatformBadge } from '../components/ui';
import { applyHref, daysAgo, formatPay, GO_URL, isReferred, matchScore, outboundUrl, plural } from '../lib/util';

const CATEGORIES: JobCategory[] = ['Coding', 'STEM', 'Writing', 'Languages', 'Medicine', 'Law & Finance', 'Generalist'];

export function Home() {
  const { activeJobs } = useStore();
  const [q, setQ] = useState('');
  const nav = useNavigate();
  const featured = activeJobs.filter((j) => j.featured).slice(0, 3);
  const topRate = Math.max(0, ...activeJobs.map((j) => j.payMax));
  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <span className="eyebrow"><Sparkles size={14} /> Paid work teaching AI models</span>
          <h1>Your expertise is what AI is missing. Get paid to share it.</h1>
          <p className="lead">
            Rubric collects AI training roles from the platforms that pay experts to evaluate, correct and write data for
            frontier models, so you can compare them in one place and track every application.
          </p>
          <form
            className="search-bar"
            onSubmit={(e) => {
              e.preventDefault();
              nav(`/jobs?q=${encodeURIComponent(q)}`);
            }}
          >
            <Search size={18} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Try “Python”, “nurse”, “Spanish”…" />
            <button className="btn btn-primary">Search roles</button>
          </form>
          <div className="hero-stats">
            <div><strong>{activeJobs.length}</strong><span>open roles</span></div>
            <div><strong>{PLATFORM_LIST.length}</strong><span>platforms</span></div>
            <div><strong>${topRate}/hr</strong><span>top listed rate</span></div>
          </div>
        </div>
      </section>

      <section className="container section">
        <div className="section-head">
          <h2>Browse by field</h2>
          <Link to="/jobs" className="link">All roles <ArrowRight size={16} /></Link>
        </div>
        <div className="cat-grid">
          {CATEGORIES.map((c) => (
            <Link key={c} to={`/jobs?cat=${encodeURIComponent(c)}`} className="card cat-card">
              <strong>{c}</strong>
              <span className="muted small">{plural(activeJobs.filter((j) => j.category === c).length, 'role')}</span>
            </Link>
          ))}
        </div>
      </section>

      {featured.length > 0 && (
        <section className="container section">
          <div className="section-head"><h2>Featured this week</h2></div>
          <div className="job-grid">{featured.map((j) => <JobCard key={j.id} job={j} />)}</div>
        </section>
      )}

      <section className="band">
        <div className="container section">
          <h2>How Rubric works</h2>
          <div className="steps">
            <div className="step"><Target /><strong>1. Tell us what you know</strong><p className="muted">Add your field, skills and the rate you want. We score each role against your profile.</p></div>
            <div className="step"><ArrowUpRight /><strong>2. Apply on the platform</strong><p className="muted">You apply directly on BrightPath, Kestrel AI and others. We never see your application or your pay.</p></div>
            <div className="step"><Check /><strong>3. Track it here</strong><p className="muted">Keep every application, assessment and onboarding step on one board.</p></div>
          </div>
        </div>
      </section>

      <section className="container section disclosure-box">
        <ShieldCheck />
        <div>
          <strong>Free for you, always.</strong>
          <p className="muted small">
            Some of our links are referral links. If you join a platform through one, that platform may pay Rubric a fee.
            It comes from the platform, not from your earnings. <Link to="/how-it-works" className="link">Read the full disclosure</Link>.
          </p>
        </div>
      </section>
    </>
  );
}

export function Jobs() {
  const { activeJobs, user } = useStore();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const cat = params.get('cat') ?? '';
  const plat = params.get('platform') ?? '';
  const sort = params.get('sort') ?? (user ? 'match' : 'new');
  const minPay = Number(params.get('min') ?? 0);

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  const hasFilters = Boolean(q || cat || plat || minPay);
  const clearFilters = () => {
    const next = new URLSearchParams();
    const s = params.get('sort');
    if (s) next.set('sort', s);
    setParams(next, { replace: true });
  };

  const results = useMemo(() => {
    const needle = q.toLowerCase();
    const list = activeJobs.filter(
      (j) =>
        (!cat || j.category === cat) &&
        (!plat || j.platformId === plat) &&
        j.payMax >= minPay &&
        (!needle || [j.title, j.summary, j.category, PLATFORMS[j.platformId].name, ...j.skills].join(' ').toLowerCase().includes(needle)),
    );
    return list.sort((a, b) => {
      if (sort === 'pay') return b.payMax - a.payMax;
      if (sort === 'match') return (matchScore(b, user) ?? 0) - (matchScore(a, user) ?? 0);
      return b.postedAt.localeCompare(a.postedAt);
    });
  }, [activeJobs, q, cat, plat, minPay, sort, user]);

  return (
    <div className="container section">
      <h1 className="page-title">Find AI training work</h1>
      <div className="filters card">
        <label className="field grow">
          <span>Search</span>
          <input value={q} onChange={(e) => set('q', e.target.value)} onKeyDown={(e) => e.key === 'Escape' && set('q', '')} placeholder="Role, skill or platform" />
        </label>
        <label className="field">
          <span>Field</span>
          <select value={cat} onChange={(e) => set('cat', e.target.value)}>
            <option value="">All fields</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Platform</span>
          <select value={plat} onChange={(e) => set('platform', e.target.value)}>
            <option value="">All platforms</option>
            {PLATFORM_LIST.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Min. rate</span>
          <select value={String(minPay)} onChange={(e) => set('min', e.target.value === '0' ? '' : e.target.value)}>
            {[0, 20, 40, 60, 100].map((n) => <option key={n} value={n}>{n ? `$${n}+/hr` : 'Any'}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Sort</span>
          <select value={sort} onChange={(e) => set('sort', e.target.value)}>
            <option value="new">Newest</option>
            <option value="pay">Highest pay</option>
            {user && <option value="match">Best match</option>}
          </select>
        </label>
      </div>
      <p className="muted small">
        {plural(results.length, 'role')}
        {hasFilters && (<> · <button type="button" className="link" onClick={clearFilters}>Clear filters</button></>)}
      </p>
      {results.length ? (
        <div className="job-grid">{results.map((j) => <JobCard key={j.id} job={j} />)}</div>
      ) : (
        <Empty title="No roles match those filters">Try a broader search or{' '}<button type="button" className="link" onClick={clearFilters}>clear all filters</button>.</Empty>
      )}
    </div>
  );
}

export function JobDetail() {
  const { id } = useParams();
  const { jobs, user, applications, setStatus } = useStore();
  const job = jobs.find((j) => j.id === id);
  if (!job) return <div className="container section"><Empty title="Role not found"><Link to="/jobs" className="link">Back to all roles</Link></Empty></div>;
  const p = PLATFORMS[job.platformId];
  const match = matchScore(job, user);
  const app = applications[job.id];
  return (
    <div className="container section detail">
      <div className="detail-main">
        <Link to="/jobs" className="link small">← All roles</Link>
        <PlatformBadge id={job.platformId} />
        <h1>{job.title}</h1>
        <div className="job-meta big">
          <strong className="pay">{formatPay(job)}</strong>
          <span><Clock size={16} /> {job.hoursPerWeek}</span>
          <span><Globe size={16} /> {job.locations}</span>
          <span className="muted">Posted {daysAgo(job.postedAt).toLowerCase()}</span>
        </div>
        {!job.active && <p className="notice">This role is closed.</p>}
        <h3>What you’ll do</h3>
        <p>{job.summary}</p>
        <h3>What they look for</h3>
        <ul className="checks">{job.requirements.map((r) => <li key={r}><Check size={16} /> {r}</li>)}</ul>
        <h3>Skills</h3>
        <div className="chips">{job.skills.map((s) => <span key={s} className="chip chip-soft">{s}</span>)}</div>
        <p className="muted small">
          Pay, hours and eligibility are set by {p.name} and can change. Check the live listing before you apply.
        </p>
      </div>
      <aside className="card detail-side">
        {match !== null && <div className={`match big ${match >= 70 ? 'hi' : ''}`}>{match}% match with your profile</div>}
        <ApplyLink job={job} from="detail" className="btn btn-primary btn-block">
          Apply on {p.name} <ArrowUpRight size={16} />
        </ApplyLink>
        {user ? (
          <button className="btn btn-ghost btn-block" onClick={() => setStatus(job.id, app ? null : 'saved')}>
            {app ? 'Remove from tracker' : 'Save to tracker'}
          </button>
        ) : (
          <Link to="/signin" className="btn btn-ghost btn-block">Sign in to track this role</Link>
        )}
        <hr />
        <strong>About {p.name}</strong>
        <p className="muted small">{p.blurb}</p>
        <p className="muted xsmall">
          {isReferred(job) ? 'This is a referral link. ' : ''}Rubric is independent and not part of {p.name}.
        </p>
      </aside>
    </div>
  );
}

/**
 * Client-side outbound redirect: a fallback for local dev when VITE_GO_URL isn't set. In production,
 * Apply links go straight to the `go` edge function, and old /go/:id links are forwarded there. Note that
 * this fallback can't write clicks to the database (only the edge function can), and since non-admins
 * never receive referral_url, it sends them to the plain sourceUrl.
 */
export function Go() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { jobs, logClick, user, applications, setStatus } = useStore();
  const job = jobs.find((j) => j.id === id);
  const logged = useRef(false);

  useEffect(() => {
    if (!job) return;
    // useRef guard so React StrictMode's double effect run doesn't count the click twice.
    if (!logged.current) {
      logged.current = true;
      logClick(job, params.get('from') ?? 'direct');
      // Put the role on the tracker so we can ask "did you apply?" later.
      if (user && !applications[job.id]) setStatus(job.id, 'saved');
    }
    if (GO_URL) {
      window.location.replace(applyHref(job, params.get('from') ?? 'direct'));
      return;
    }
    const t = setTimeout(() => window.location.assign(outboundUrl(job)), 2500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job]);

  if (!job) return <div className="container section"><Empty title="Role not found" /></div>;
  const p = PLATFORMS[job.platformId];
  return (
    <div className="container section go">
      <div className="card go-card">
        <div className="spinner" />
        <h2>Taking you to {p.name}…</h2>
        <p className="muted">
          You’ll apply for <strong>{job.title}</strong> directly on {p.name}. Rubric isn’t part of {p.name} and can’t affect
          whether you’re accepted.
        </p>
        {isReferred(job) && (
          <p className="muted small">This is a referral link. {p.name} may pay Rubric a fee if you join. Your pay is the same either way.</p>
        )}
        <a className="btn btn-primary" href={outboundUrl(job)} rel="noopener">Continue now <ArrowUpRight size={16} /></a>
        {user && <p className="muted xsmall">We added this role to your tracker. Update its status once you’ve applied.</p>}
      </div>
    </div>
  );
}

export function Platforms() {
  const { activeJobs } = useStore();
  return (
    <div className="container section">
      <h1 className="page-title">Platforms</h1>
      <p className="lead muted">The companies that hire people to train and evaluate AI models. Each runs its own vetting and pays you directly.</p>
      <div className="platform-grid">
        {PLATFORM_LIST.map((p) => {
          const n = activeJobs.filter((j) => j.platformId === p.id).length;
          return (
            <div key={p.id} className="card platform-card">
              <PlatformBadge id={p.id} />
              <p className="muted small">{p.blurb}</p>
              <div className="platform-card-foot">
                <Link to={`/jobs?platform=${p.id}`} className="link">{plural(n, 'open role')} <ArrowRight size={14} /></Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function HowItWorks() {
  return (
    <div className="container section prose">
      <h1 className="page-title">How it works &amp; disclosure</h1>
      <h3>What Rubric is</h3>
      <p>
        Rubric is an independent directory of AI training work: roles where people with real expertise rate, correct and write
        data for AI models. We list roles from several platforms so you can compare pay, hours and requirements in one place.
      </p>
      <h3>What Rubric isn’t</h3>
      <p>
        We are not a recruiter or agent for any platform, and we are not affiliated with or endorsed by them. Platform names are
        used only to say where a role is listed. We can’t promise pay, placement or acceptance. Each platform makes its own
        decisions.
      </p>
      <h3>How we make money</h3>
      <p>
        Some “Apply” buttons use referral links. If you join a platform through one and start working, the platform may pay
        Rubric a referral fee. That fee comes from the platform’s referral program and never reduces your pay. Roles without a
        referral link go to the platform’s normal page.
      </p>
      <h3>Your data</h3>
      <p>
        Your profile and tracker help you organise your search. We count clicks on “Apply” so we know which roles are useful. We
        don’t see your applications or earnings on any platform.
      </p>
    </div>
  );
}
