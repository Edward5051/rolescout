import { useState } from 'react';
import { Link, Navigate, NavLink, useLocation, useSearchParams } from 'react-router-dom';
import { Briefcase, Kanban, LayoutDashboard, MousePointerClick, User } from 'lucide-react';
import type { ApplicationStatus, JobCategory } from '../data/types';
import { PLATFORMS } from '../data/platforms';
import { useStore } from '../lib/store';
import { Empty, JobCard, PlatformBadge } from '../components/ui';
import { daysAgo, formatPay, matchScore, PIPELINE, STATUS_LABELS } from '../lib/util';

const CATEGORIES: JobCategory[] = ['Coding', 'STEM', 'Writing', 'Languages', 'Medicine', 'Law & Finance', 'Generalist'];

export function SignIn() {
  const { signIn, user } = useStore();
  const [params] = useSearchParams();
  const loc = useLocation();
  const isNew = params.get('new') === '1';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [err, setErr] = useState<string | null>(null);
  const from = (loc.state as { from?: string } | null)?.from;
  if (user) return <Navigate to={from ?? '/dashboard'} replace />;

  if (state === 'sent')
    return (
      <div className="container section auth">
        <div className="card auth-card">
          <h1>Check your email</h1>
          <p className="muted">
            We sent a sign-in link to <strong>{email}</strong>. Open it on this device to {isNew ? 'finish creating your account' : 'sign in'}.
          </p>
          <button className="btn btn-ghost btn-block" onClick={() => setState('idle')}>Use a different email</button>
        </div>
      </div>
    );

  return (
    <div className="container section auth">
      <form
        className="card auth-card"
        onSubmit={async (e) => {
          e.preventDefault();
          setErr(null);
          setState('sending');
          const message = await signIn(name.trim(), email.trim(), isNew ? '/dashboard/profile' : (from ?? '/dashboard'));
          if (message) {
            setErr(message);
            setState('idle');
          } else setState('sent');
        }}
      >
        <h1>{isNew ? 'Create your free account' : 'Welcome back'}</h1>
        <p className="muted small">No password needed. We’ll email you a one-time sign-in link.</p>
        {isNew && (
          <label className="field">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ada Lovelace" autoComplete="name" />
          </label>
        )}
        <label className="field">
          <span>Email</span>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
        </label>
        {err && <p className="notice">{err}</p>}
        <button className="btn btn-primary btn-block" disabled={state === 'sending'}>
          {state === 'sending' ? 'Sending link…' : 'Email me a sign-in link'}
        </button>
        <p className="muted small center">
          {isNew ? <>Have an account? <Link to="/signin" className="link">Sign in</Link></> : <>New here? <Link to="/signin?new=1" className="link">Create an account</Link></>}
        </p>
      </form>
    </div>
  );
}

function RequireUser({ children }: { children: React.ReactNode }) {
  const { user } = useStore();
  const loc = useLocation();
  if (!user) return <Navigate to="/signin" replace state={{ from: loc.pathname }} />;
  return <>{children}</>;
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  return (
    <RequireUser>
      <div className="container dash">
        <aside className="dash-nav">
          <NavLink end to="/dashboard"><LayoutDashboard size={18} /> Overview</NavLink>
          <NavLink to="/dashboard/tracker"><Kanban size={18} /> Tracker</NavLink>
          <NavLink to="/dashboard/matches"><Briefcase size={18} /> Matches</NavLink>
          <NavLink to="/dashboard/profile"><User size={18} /> Profile</NavLink>
        </aside>
        <section className="dash-body">{children}</section>
      </div>
    </RequireUser>
  );
}

export function Overview() {
  const { user, applications, jobs, clicks } = useStore();
  const apps = Object.values(applications);
  const count = (s: ApplicationStatus) => apps.filter((a) => a.status === s).length;
  const myClicks = clicks.filter((c) => c.userId === user!.id);
  const profileDone = [user!.headline, user!.country, user!.categories.length, user!.skills.length].filter(Boolean).length;
  const top = jobs
    .filter((j) => j.active && !applications[j.id])
    .map((j) => ({ j, s: matchScore(j, user) ?? 0 }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 3);
  const followUps = apps
    .filter((a) => a.status === 'saved' && myClicks.some((c) => c.jobId === a.jobId))
    .map((a) => jobs.find((j) => j.id === a.jobId))
    .filter(Boolean);

  return (
    <>
      <h1 className="page-title">Hi {user!.name.split(' ')[0]}</h1>
      <div className="stat-row">
        <div className="card stat"><span>Tracked</span><strong>{apps.length}</strong></div>
        <div className="card stat"><span>Applied</span><strong>{apps.length - count('saved')}</strong></div>
        <div className="card stat"><span>In progress</span><strong>{count('assessment') + count('onboarding')}</strong></div>
        <div className="card stat"><span>Working</span><strong>{count('working')}</strong></div>
      </div>

      {profileDone < 4 && (
        <div className="card notice-card">
          <div>
            <strong>Finish your profile ({profileDone}/4)</strong>
            <p className="muted small">Add your field and skills so we can rank roles by fit.</p>
          </div>
          <Link to="/dashboard/profile" className="btn btn-primary btn-sm">Complete profile</Link>
        </div>
      )}

      {followUps.length > 0 && (
        <div className="card">
          <h3>Did you apply?</h3>
          <p className="muted small">You opened these roles but haven’t updated them yet.</p>
          <FollowUpList ids={followUps.map((j) => j!.id)} />
        </div>
      )}

      <div className="section-head"><h3>Top matches for you</h3><Link to="/dashboard/matches" className="link small">See all</Link></div>
      <div className="job-grid">{top.map(({ j }) => <JobCard key={j.id} job={j} />)}</div>

      <div className="card">
        <h3><MousePointerClick size={18} /> Recent activity</h3>
        {myClicks.length === 0 ? (
          <p className="muted small">No roles opened yet.</p>
        ) : (
          <ul className="activity">
            {myClicks.slice(0, 6).map((c) => {
              const j = jobs.find((x) => x.id === c.jobId);
              return <li key={c.id}><span>Opened <strong>{j?.title ?? c.jobId}</strong> on {PLATFORMS[c.platformId].name}</span><span className="muted xsmall">{daysAgo(c.at)}</span></li>;
            })}
          </ul>
        )}
      </div>
    </>
  );
}

function FollowUpList({ ids }: { ids: string[] }) {
  const { jobs, setStatus } = useStore();
  return (
    <ul className="activity">
      {ids.map((id) => {
        const j = jobs.find((x) => x.id === id)!;
        return (
          <li key={id}>
            <span><strong>{j.title}</strong> · {PLATFORMS[j.platformId].name}</span>
            <span className="row-actions">
              <button className="btn btn-primary btn-xs" onClick={() => setStatus(id, 'applied')}>Yes, applied</button>
              <button className="btn btn-ghost btn-xs" onClick={() => setStatus(id, null)}>Not interested</button>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function Tracker() {
  const { applications, jobs, setStatus, setNote } = useStore();
  const apps = Object.values(applications);
  if (apps.length === 0)
    return (
      <>
        <h1 className="page-title">Application tracker</h1>
        <Empty title="Nothing tracked yet">Save a role or click Apply on one and it will show up here. <Link to="/jobs" className="link">Browse roles</Link></Empty>
      </>
    );
  return (
    <>
      <h1 className="page-title">Application tracker</h1>
      <div className="board">
        {PIPELINE.map((status) => {
          const col = apps.filter((a) => a.status === status);
          return (
            <div key={status} className="board-col">
              <div className="board-col-head"><strong>{STATUS_LABELS[status]}</strong><span className="count">{col.length}</span></div>
              {col.map((a) => {
                const j = jobs.find((x) => x.id === a.jobId);
                if (!j) return null;
                return (
                  <div key={a.jobId} className="card board-card">
                    <PlatformBadge id={j.platformId} />
                    <Link to={`/jobs/${j.id}`} className="board-title">{j.title}</Link>
                    <span className="muted xsmall">{formatPay(j)} · updated {daysAgo(a.updatedAt).toLowerCase()}</span>
                    <select value={a.status} onChange={(e) => setStatus(a.jobId, e.target.value as ApplicationStatus)}>
                      {PIPELINE.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
                    </select>
                    <textarea
                      rows={2}
                      placeholder="Notes (assessment date, contact…)"
                      defaultValue={a.note}
                      onBlur={(e) => setNote(a.jobId, e.target.value)}
                    />
                    <button className="link xsmall left" onClick={() => setStatus(a.jobId, null)}>Remove</button>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </>
  );
}

export function Matches() {
  const { jobs, user } = useStore();
  const ranked = jobs
    .filter((j) => j.active)
    .map((j) => ({ j, s: matchScore(j, user) }))
    .sort((a, b) => (b.s ?? 0) - (a.s ?? 0));
  return (
    <>
      <h1 className="page-title">Matches</h1>
      {ranked[0]?.s === null && (
        <p className="notice">Add fields and skills on your <Link to="/dashboard/profile" className="link">profile</Link> to rank these by fit.</p>
      )}
      <div className="job-grid">{ranked.map(({ j }) => <JobCard key={j.id} job={j} />)}</div>
    </>
  );
}

export function Profile() {
  const { user, updateProfile } = useStore();
  const [skills, setSkills] = useState(user!.skills.join(', '));
  const [saved, setSaved] = useState(false);
  const u = user!;
  return (
    <>
      <h1 className="page-title">Your profile</h1>
      <form
        className="card form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          updateProfile({ skills: skills.split(',').map((s) => s.trim()).filter(Boolean) });
          setSaved(true);
          setTimeout(() => setSaved(false), 2000);
        }}
      >
        <label className="field"><span>Name</span><input value={u.name} onChange={(e) => updateProfile({ name: e.target.value })} /></label>
        <label className="field"><span>Email</span><input value={u.email} disabled /></label>
        <label className="field span-2"><span>Headline</span><input value={u.headline} onChange={(e) => updateProfile({ headline: e.target.value })} placeholder="e.g. Backend engineer, 6 yrs Python" /></label>
        <label className="field"><span>Country</span><input value={u.country} onChange={(e) => updateProfile({ country: e.target.value })} placeholder="e.g. United States" /></label>
        <label className="field"><span>Hours per week</span><input type="number" min={1} max={60} value={u.hoursPerWeek} onChange={(e) => updateProfile({ hoursPerWeek: Number(e.target.value) })} /></label>
        <label className="field"><span>Minimum rate ($/hr)</span><input type="number" min={0} value={u.minRate} onChange={(e) => updateProfile({ minRate: Number(e.target.value) })} /></label>
        <div className="field span-2">
          <span>Fields</span>
          <div className="chips">
            {CATEGORIES.map((c) => {
              const on = u.categories.includes(c);
              return (
                <button
                  type="button"
                  key={c}
                  className={`chip toggle ${on ? 'on' : ''}`}
                  onClick={() => updateProfile({ categories: on ? u.categories.filter((x) => x !== c) : [...u.categories, c] })}
                >
                  {c}
                </button>
              );
            })}
          </div>
        </div>
        <label className="field span-2"><span>Skills (comma separated)</span><input value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="Python, React, Spanish, clinical research" /></label>
        <div className="span-2 row-actions">
          <button className="btn btn-primary">Save skills</button>
          {saved && <span className="muted small">Saved</span>}
        </div>
      </form>
    </>
  );
}
