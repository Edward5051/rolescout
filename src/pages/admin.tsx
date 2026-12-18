import { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Activity, AlertTriangle, Download, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { PLATFORMS, PLATFORM_LIST } from '../data/platforms';
import type { Job, JobCategory, PlatformId } from '../data/types';
import { useStore } from '../lib/store';
import { formatPay } from '../lib/util';

const CATEGORIES: JobCategory[] = ['Coding', 'STEM', 'Writing', 'Languages', 'Medicine', 'Law & Finance', 'Generalist'];

const CAP_LIMIT = 100; // referral link uses per rolling 30 days
const CAP_WARN = 80;

const blank = (): Job => ({
  id: `j-${Date.now().toString(36)}`,
  platformId: 'brightpath',
  title: '',
  category: 'Coding',
  payMin: 20,
  payMax: 40,
  payType: 'hourly',
  hoursPerWeek: 'Flexible',
  locations: 'Worldwide',
  skills: [],
  summary: '',
  requirements: [],
  sourceUrl: '',
  referralUrl: '',
  postedAt: new Date().toISOString().slice(0, 10),
  active: true,
});

export function Admin() {
  const { isAdmin, jobs, clicks, upsertJob, deleteJob, resetJobs, reloadClicks } = useStore();
  const [editing, setEditing] = useState<Job | null>(null);
  const [tab, setTab] = useState<'listings' | 'clicks' | 'rules'>('listings');

  const stats = useMemo(() => {
    const byJob: Record<string, { total: number; referred: number }> = {};
    const byPlatform: Record<string, number> = {};
    for (const c of clicks) {
      byJob[c.jobId] ??= { total: 0, referred: 0 };
      byJob[c.jobId].total++;
      if (c.referred) byJob[c.jobId].referred++;
      byPlatform[c.platformId] = (byPlatform[c.platformId] ?? 0) + 1;
    }
    const last30 = clicks.filter((c) => Date.now() - new Date(c.at).getTime() < 30 * 86_400_000);
    return { byJob, byPlatform, last30 };
  }, [clicks]);

  if (!isAdmin) return <Navigate to="/signin" replace />;

  const missingRef = jobs.filter((j) => j.active && !j.referralUrl).length;
  const capped30 = stats.last30.filter((c) => c.platformId === 'brightpath' && c.referred).length;

  const exportCsv = () => {
    const rows = [['at', 'job_id', 'platform', 'referred', 'user', 'source'], ...clicks.map((c) => [c.at, c.jobId, c.platformId, String(c.referred), c.userId ?? '', c.source])];
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'rubric-clicks.csv';
    a.click();
  };

  return (
    <div className="container section">
      <h1 className="page-title">Admin</h1>
      <div className="stat-row">
        <div className="card stat"><span>Active listings</span><strong>{jobs.filter((j) => j.active).length}</strong></div>
        <div className="card stat"><span>Missing referral link</span><strong className={missingRef ? 'warn' : ''}>{missingRef}</strong></div>
        <div className="card stat"><span>Apply clicks (30d)</span><strong>{stats.last30.length}</strong></div>
        <div className="card stat"><span>BrightPath referral clicks (30d)</span><strong className={capped30 >= CAP_WARN ? 'warn' : ''}>{capped30}/{CAP_LIMIT}</strong></div>
      </div>

      <ReferralHealth />

      <div className="tabs">
        <button className={tab === 'listings' ? 'on' : ''} onClick={() => setTab('listings')}>Listings</button>
        <button className={tab === 'clicks' ? 'on' : ''} onClick={() => setTab('clicks')}>Clicks</button>
        <button className={tab === 'rules' ? 'on' : ''} onClick={() => setTab('rules')}>Referral rules</button>
      </div>

      {tab === 'listings' && (
        <>
          <div className="row-actions">
            <button className="btn btn-primary btn-sm" onClick={() => setEditing(blank())}><Plus size={16} /> Add listing</button>
            <button className="btn btn-ghost btn-sm" onClick={resetJobs}>Reset to sample data</button>
          </div>
          <div className="table-wrap card">
            <table>
              <thead><tr><th>Role</th><th>Platform</th><th>Pay</th><th>Referral</th><th>Clicks</th><th>Status</th><th /></tr></thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id}>
                    <td>{j.title || <em className="muted">Untitled</em>}</td>
                    <td>{PLATFORMS[j.platformId].name}</td>
                    <td>{formatPay(j)}</td>
                    <td>{j.referralUrl ? <span className="tag ok">Set</span> : <span className="tag warn">Missing</span>}</td>
                    <td>{stats.byJob[j.id]?.total ?? 0}</td>
                    <td>
                      <label className="switch">
                        <input type="checkbox" checked={j.active} onChange={(e) => upsertJob({ ...j, active: e.target.checked })} />
                        {j.active ? 'Live' : 'Hidden'}
                      </label>
                    </td>
                    <td className="row-actions">
                      <button className="icon-btn" title="Edit" onClick={() => setEditing(j)}><Pencil size={16} /></button>
                      <button className="icon-btn" title="Delete" onClick={() => deleteJob(j.id)}><Trash2 size={16} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'clicks' && (
        <>
          <div className="row-actions">
            <button className="btn btn-ghost btn-sm" onClick={exportCsv} disabled={!clicks.length}><Download size={16} /> Export CSV</button>
            <button className="btn btn-ghost btn-sm" onClick={reloadClicks}>Refresh</button>
          </div>
          <div className="stat-row">
            {PLATFORM_LIST.map((p) => (
              <div key={p.id} className="card stat"><span>{p.name}</span><strong>{stats.byPlatform[p.id] ?? 0}</strong></div>
            ))}
          </div>
          <div className="table-wrap card">
            <table>
              <thead><tr><th>When</th><th>Role</th><th>Platform</th><th>Referral</th><th>User</th><th>From</th></tr></thead>
              <tbody>
                {clicks.slice(0, 200).map((c) => (
                  <tr key={c.id}>
                    <td>{new Date(c.at).toLocaleString()}</td>
                    <td>{jobs.find((j) => j.id === c.jobId)?.title ?? c.jobId}</td>
                    <td>{PLATFORMS[c.platformId].name}</td>
                    <td>{c.referred ? 'Yes' : 'No'}</td>
                    <td>{c.userId ? <code title={c.userId}>{c.userId.slice(0, 8)}</code> : <span className="muted">guest</span>}</td>
                    <td>{c.source}</td>
                  </tr>
                ))}
                {!clicks.length && <tr><td colSpan={6} className="muted center">No clicks yet. Click “Apply” on any role to see one here.</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="muted xsmall">These are clicks counted by Rubric. Sign-ups and payouts are only visible in each platform’s own referral dashboard.</p>
        </>
      )}

      {tab === 'rules' && (
        <div className="platform-grid">
          {PLATFORM_LIST.map((p) => (
            <div key={p.id} className="card">
              <strong>{p.name}</strong>
              <p className="small">{p.referralModel}</p>
              <ul className="rules">
                {p.referralRules.map((r) => <li key={r}><AlertTriangle size={14} /> {r}</li>)}
              </ul>
            </div>
          ))}
        </div>
      )}

      {editing && <JobEditor job={editing} onClose={() => setEditing(null)} onSave={(j) => { upsertJob(j); setEditing(null); }} />}
    </div>
  );
}

function JobEditor({ job, onClose, onSave }: { job: Job; onClose: () => void; onSave: (j: Job) => void }) {
  const [j, setJ] = useState<Job>(job);
  const [skills, setSkills] = useState(job.skills.join(', '));
  const [reqs, setReqs] = useState(job.requirements.join('\n'));
  const set = <K extends keyof Job>(k: K, v: Job[K]) => setJ((p) => ({ ...p, [k]: v }));
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="card modal form-grid"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          onSave({
            ...j,
            skills: skills.split(',').map((s) => s.trim()).filter(Boolean),
            requirements: reqs.split('\n').map((s) => s.trim()).filter(Boolean),
          });
        }}
      >
        <h2 className="span-2">{job.title ? 'Edit listing' : 'Add listing'}</h2>
        <label className="field span-2"><span>Title</span><input required value={j.title} onChange={(e) => set('title', e.target.value)} /></label>
        <label className="field"><span>Platform</span>
          <select value={j.platformId} onChange={(e) => set('platformId', e.target.value as PlatformId)}>
            {PLATFORM_LIST.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="field"><span>Field</span>
          <select value={j.category} onChange={(e) => set('category', e.target.value as JobCategory)}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="field"><span>Pay min ($)</span><input type="number" value={j.payMin} onChange={(e) => set('payMin', Number(e.target.value))} /></label>
        <label className="field"><span>Pay max ($)</span><input type="number" value={j.payMax} onChange={(e) => set('payMax', Number(e.target.value))} /></label>
        <label className="field"><span>Pay type</span>
          <select value={j.payType} onChange={(e) => set('payType', e.target.value as Job['payType'])}>
            <option value="hourly">Hourly</option><option value="per-task">Per task</option>
          </select>
        </label>
        <label className="field"><span>Hours per week</span><input value={j.hoursPerWeek} onChange={(e) => set('hoursPerWeek', e.target.value)} /></label>
        <label className="field"><span>Locations</span><input value={j.locations} onChange={(e) => set('locations', e.target.value)} /></label>
        <label className="field"><span>Posted</span><input type="date" value={j.postedAt} onChange={(e) => set('postedAt', e.target.value)} /></label>
        <label className="field span-2"><span>Summary</span><textarea rows={3} value={j.summary} onChange={(e) => set('summary', e.target.value)} /></label>
        <label className="field span-2"><span>Requirements (one per line)</span><textarea rows={3} value={reqs} onChange={(e) => setReqs(e.target.value)} /></label>
        <label className="field span-2"><span>Skills (comma separated)</span><input value={skills} onChange={(e) => setSkills(e.target.value)} /></label>
        <label className="field span-2"><span>Listing URL (on the platform)</span><input type="url" required value={j.sourceUrl} onChange={(e) => set('sourceUrl', e.target.value)} /></label>
        <label className="field span-2">
          <span>Your referral link</span>
          <input type="url" value={j.referralUrl} onChange={(e) => set('referralUrl', e.target.value)} placeholder="Paste from the platform's referral dashboard" />
          <small className="muted">{PLATFORMS[j.platformId].referralModel}</small>
        </label>
        <label className="switch span-2"><input type="checkbox" checked={!!j.featured} onChange={(e) => set('featured', e.target.checked)} /> Featured on home page</label>
        <div className="span-2 row-actions">
          <button className="btn btn-primary">Save</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

/** Result row from the link-check edge function (supabase/functions/link-check). */
interface LinkResult {
  jobId: string;
  url: string;
  status: number | null;
  error?: string;
}

type Issue = 'no-referral' | 'not-found';

function ReferralHealth() {
  const { jobs, clicks, setJobsActive } = useStore();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [check, setCheck] = useState<{ at: string; results: LinkResult[] } | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkErr, setCheckErr] = useState<string | null>(null);
  const [capped30, setCapped30] = useState<number | null>(null);

  // Exact server-side count (the loaded click list is capped). Re-runs when clicks are refreshed.
  useEffect(() => {
    let cancelled = false;
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
    void supabase
      .from('clicks')
      .select('id', { count: 'exact', head: true })
      .eq('platform_id', 'brightpath')
      .eq('referred', true)
      .gte('created_at', since)
      .then(({ count, error }) => {
        if (!cancelled) setCapped30(error ? null : (count ?? 0));
      });
    return () => {
      cancelled = true;
    };
  }, [clicks]);

  const runCheck = async () => {
    setChecking(true);
    setCheckErr(null);
    const { data, error } = await supabase.functions.invoke<{ checkedAt: string; results: LinkResult[] }>('link-check', { body: {} });
    setChecking(false);
    if (error || !data) setCheckErr(error?.message ?? 'Link check failed');
    else setCheck({ at: data.checkedAt, results: data.results });
  };

  const rows = useMemo(() => {
    const byId = new Map<string, { job: Job; issues: Issue[]; status?: number | null }>();
    const add = (job: Job, issue: Issue, status?: number | null) => {
      const r = byId.get(job.id) ?? { job, issues: [] };
      r.issues.push(issue);
      if (status !== undefined) r.status = status;
      byId.set(job.id, r);
    };
    for (const j of jobs) if (j.active && !j.referralUrl.trim()) add(j, 'no-referral');
    for (const r of check?.results ?? []) {
      const j = jobs.find((x) => x.id === r.jobId);
      if (j?.active && (r.status === 404 || r.status === 410)) add(j, 'not-found', r.status);
    }
    return [...byId.values()];
  }, [jobs, check]);

  const unverified = useMemo(
    () =>
      (check?.results ?? []).filter((r) => {
        const j = jobs.find((x) => x.id === r.jobId);
        return j?.active && r.status !== 404 && r.status !== 410 && (r.status === null || r.status >= 400);
      }),
    [check, jobs],
  );

  // Rows drop out of the table once closed, so only count selections that are still visible.
  const visibleIds = new Set(rows.map((r) => r.job.id));
  const chosen = [...selected].filter((id) => visibleIds.has(id));
  const allChosen = rows.length > 0 && chosen.length === rows.length;
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const noRef = rows.filter((r) => r.issues.includes('no-referral')).length;
  const notFound = rows.filter((r) => r.issues.includes('not-found')).length;
  const pct = capped30 === null ? 0 : Math.min(100, (capped30 / CAP_LIMIT) * 100);
  const cappedWarn = capped30 !== null && capped30 >= CAP_WARN;

  return (
    <div className="card health">
      <div className="section-head">
        <h3><Activity size={18} /> Referral health</h3>
        <button className="btn btn-ghost btn-sm" onClick={runCheck} disabled={checking}>
          <RefreshCw size={16} className={checking ? 'spin' : ''} /> {checking ? 'Checking links…' : 'Check listing links'}
        </button>
      </div>

      <div className="health-summary">
        <div>
          <span className="muted small">Active, no referral link</span>
          <strong className={noRef ? 'warn' : ''}>{noRef}</strong>
        </div>
        <div>
          <span className="muted small">Listing URL returns 404</span>
          <strong className={notFound ? 'warn' : ''}>{check ? notFound : '–'}</strong>
          <span className="muted xsmall">{check ? `Checked ${new Date(check.at).toLocaleTimeString()}` : 'Not checked yet'}</span>
        </div>
        <div className="health-meter">
          <span className="muted small">BrightPath referral clicks, last 30 days</span>
          <strong className={cappedWarn ? 'warn' : ''}>{capped30 ?? '–'} / {CAP_LIMIT}</strong>
          <div className="meter" role="progressbar" aria-valuemin={0} aria-valuemax={CAP_LIMIT} aria-valuenow={capped30 ?? 0}>
            <div className={`meter-fill ${cappedWarn ? 'warn' : ''}`} style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      {cappedWarn && (
        <p className="notice">
          <AlertTriangle size={14} /> {capped30! >= CAP_LIMIT ? 'BrightPath’s 100-use limit is reached' : `BrightPath is at ${capped30} of ${CAP_LIMIT} referral uses`} for
          this 30-day window. Consider removing the referral link from BrightPath listings until older clicks age out.
        </p>
      )}
      {checkErr && <p className="notice">Link check failed: {checkErr}</p>}

      {rows.length > 0 ? (
        <>
          <div className="row-actions">
            <button className="btn btn-primary btn-sm" disabled={!chosen.length} onClick={() => { setJobsActive(chosen, false); setSelected(new Set()); }}>
              Mark {chosen.length || ''} as closed
            </button>
            {chosen.length > 0 && <button className="btn btn-ghost btn-sm" onClick={() => setSelected(new Set())}>Clear selection</button>}
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={allChosen}
                      onChange={() => setSelected(allChosen ? new Set() : new Set(rows.map((r) => r.job.id)))}
                    />
                  </th>
                  <th>Role</th><th>Platform</th><th>Issue</th><th>Listing URL</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ job, issues, status }) => (
                  <tr key={job.id}>
                    <td><input type="checkbox" aria-label={`Select ${job.title}`} checked={selected.has(job.id)} onChange={() => toggle(job.id)} /></td>
                    <td>{job.title || <em className="muted">Untitled</em>}</td>
                    <td>{PLATFORMS[job.platformId].name}</td>
                    <td>
                      <span className="row-actions tight">
                        {issues.includes('no-referral') && <span className="tag warn">No referral link</span>}
                        {issues.includes('not-found') && <span className="tag warn">{status ?? 404} Not found</span>}
                      </span>
                    </td>
                    <td><a className="link xsmall" href={job.sourceUrl} target="_blank" rel="noreferrer noopener">{job.sourceUrl}</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="muted small">All active listings have a referral link{check ? ' and a working listing URL' : ''}.</p>
      )}

      {unverified.length > 0 && (
        <p className="muted xsmall">
          Couldn’t verify {unverified.length} other {unverified.length === 1 ? 'listing' : 'listings'} (not a 404, so not flagged):{' '}
          {unverified.map((r) => `${jobs.find((j) => j.id === r.jobId)?.title ?? r.jobId} (${r.status ?? r.error})`).join('; ')}.
        </p>
      )}
    </div>
  );
}
