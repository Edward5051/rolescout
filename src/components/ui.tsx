import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Bookmark, BookmarkCheck, Clock, Globe, LogOut, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { PLATFORMS } from '../data/platforms';
import type { Job, PlatformId } from '../data/types';
import { useStore } from '../lib/store';
import { applyHref, daysAgo, formatPay, GO_URL, matchScore } from '../lib/util';

export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="Rubric home">
      <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="var(--brand)" />
        <path d="M9 17l4.5 4.5L23 11" stroke="#fff" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>Rubric</span>
    </Link>
  );
}

export function Layout() {
  const { user, isAdmin, signOut } = useStore();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const links = (
    <>
      <NavLink to="/jobs" onClick={() => setOpen(false)}>Find work</NavLink>
      <NavLink to="/platforms" onClick={() => setOpen(false)}>Platforms</NavLink>
      <NavLink to="/how-it-works" onClick={() => setOpen(false)}>How it works</NavLink>
      {isAdmin && <NavLink to="/admin" onClick={() => setOpen(false)}>Admin</NavLink>}
    </>
  );
  return (
    <div className="app">
      <header className="topbar">
        <div className="container topbar-inner">
          <Logo />
          <nav className="nav-desktop">{links}</nav>
          <div className="topbar-actions">
            {user ? (
              <>
                <Link to="/dashboard" className="btn btn-primary btn-sm">Dashboard</Link>
                <button
                  className="icon-btn"
                  title="Sign out"
                  onClick={() => {
                    signOut();
                    nav('/');
                  }}
                >
                  <LogOut size={18} />
                </button>
              </>
            ) : (
              <>
                <Link to="/signin" className="btn btn-ghost btn-sm hide-sm">Sign in</Link>
                <Link to="/signin?new=1" className="btn btn-primary btn-sm">Get started</Link>
              </>
            )}
            <button className="icon-btn show-sm" aria-label="Menu" onClick={() => setOpen((o) => !o)}>
              {open ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {open && <nav className="nav-mobile container">{links}</nav>}
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="footer">
        <div className="container footer-inner">
          <div>
            <Logo />
            <p className="muted small">
              Rubric is an independent directory. We are not affiliated with, endorsed by, or acting for any platform listed.
              Some links are referral links: if you join through one, the platform may pay us a referral fee. It never changes what you are paid.
            </p>
          </div>
          <div className="footer-links">
            <Link to="/jobs">Find work</Link>
            <Link to="/platforms">Platforms</Link>
            <Link to="/how-it-works">How it works &amp; disclosure</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function PlatformBadge({ id }: { id: PlatformId }) {
  const p = PLATFORMS[id];
  return (
    <span className="platform-badge">
      <span className="dot" style={{ background: p.color }} />
      {p.name}
    </span>
  );
}

export function JobCard({ job }: { job: Job }) {
  const { user, applications, setStatus } = useStore();
  const saved = Boolean(applications[job.id]);
  const match = matchScore(job, user);
  return (
    <article className="card job-card">
      <div className="job-card-top">
        <PlatformBadge id={job.platformId} />
        {match !== null && <span className={`match ${match >= 70 ? 'hi' : ''}`}>{match}% match</span>}
      </div>
      <Link to={`/jobs/${job.id}`} className="job-title">{job.title}</Link>
      <p className="muted small clamp-2">{job.summary}</p>
      <div className="chips">
        <span className="chip">{job.category}</span>
        {job.skills.slice(0, 2).map((s) => (
          <span key={s} className="chip chip-soft">{s}</span>
        ))}
      </div>
      <div className="job-meta">
        <strong className="pay">{formatPay(job)}</strong>
        <span><Clock size={14} /> {job.hoursPerWeek}</span>
        <span><Globe size={14} /> {job.locations}</span>
      </div>
      <div className="job-card-actions">
        <span className="muted small">{daysAgo(job.postedAt)}</span>
        <button
          className="icon-btn"
          title={saved ? 'Remove from tracker' : 'Save to tracker'}
          onClick={() => (saved ? setStatus(job.id, null) : setStatus(job.id, 'saved'))}
          disabled={!user}
        >
          {saved ? <BookmarkCheck size={18} color="var(--brand)" /> : <Bookmark size={18} />}
        </button>
        <ApplyLink job={job} from="card" className="btn btn-primary btn-sm">Apply</ApplyLink>
      </div>
    </article>
  );
}

/**
 * Every Apply button. With VITE_GO_URL set, it links straight to the `go` edge function, which logs the
 * click and 302s to the platform. The click is also noted locally, and the role saved to the tracker, so
 * the dashboard's "Did you apply?" still works. Without VITE_GO_URL it uses the client-side /go page.
 */
export function ApplyLink({ job, from, className, children }: { job: Job; from: string; className?: string; children: React.ReactNode }) {
  const { user, applications, setStatus, logClick } = useStore();
  if (!GO_URL) return <Link to={applyHref(job, from)} className={className}>{children}</Link>;
  return (
    <a
      href={applyHref(job, from)}
      className={className}
      rel="noopener"
      onClick={() => {
        logClick(job, from);
        if (user && !applications[job.id]) setStatus(job.id, 'saved');
      }}
    >
      {children}
    </a>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children && <div className="muted small">{children}</div>}
    </div>
  );
}
