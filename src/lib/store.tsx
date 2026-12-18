import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { Application, ApplicationStatus, ClickEvent, Job, UserProfile } from '../data/types';
import { supabase } from './supabase';
import {
  appFromRow,
  clickFromRow,
  jobFromRow,
  jobToRow,
  profileFromRow,
  profilePatchToRow,
  type ApplicationRow,
  type ClickRow,
  type JobRow,
  type ProfileRow,
  PUBLIC_JOB_COLUMNS,
} from './db';
import { isReferred } from './util';

// Persistence: Supabase (see supabase/migrations). Every write is optimistic: local state updates
// at once, then the request runs, and the change is rolled back (with a visible error) if it fails.

interface Store {
  jobs: Job[];
  activeJobs: Job[];
  upsertJob: (job: Job) => void;
  deleteJob: (id: string) => void;
  /** Re-inserts the sample listings from src/data/jobs.ts (updates them if they already exist). */
  resetJobs: () => void;
  /** Bulk show/hide, e.g. "Mark as closed" in admin. */
  setJobsActive: (ids: string[], active: boolean) => void;

  user: UserProfile | null;
  isAdmin: boolean;
  /** Sends a magic link. Resolves to an error message, or null on success. */
  signIn: (name: string, email: string, redirectPath?: string) => Promise<string | null>;
  signOut: () => void;
  updateProfile: (patch: Partial<UserProfile>) => void;

  applications: Record<string, Application>;
  setStatus: (jobId: string, status: ApplicationStatus | null) => void;
  setNote: (jobId: string, note: string) => void;

  /** Admins: all clicks from the database. Everyone else: their own clicks from this browser. */
  clicks: ClickEvent[];
  /** Records a click locally (for the dashboard). The database row is written by the `go` edge function. */
  logClick: (job: Job, source: string) => ClickEvent;
  clearClicks: () => void;
  reloadClicks: () => void;
}

const Ctx = createContext<Store | null>(null);

const LOCAL_CLICKS_KEY = (uid: string) => `rubric.myclicks.v2.${uid}`;
const PROFILE_SAVE_DELAY = 600;

function readLocalClicks(uid: string | undefined): ClickEvent[] {
  if (!uid) return [];
  try {
    return JSON.parse(localStorage.getItem(LOCAL_CLICKS_KEY(uid)) ?? '[]') as ClickEvent[];
  } catch {
    return [];
  }
}

function writeLocalClicks(uid: string | undefined, list: ClickEvent[]) {
  if (!uid) return;
  try {
    localStorage.setItem(LOCAL_CLICKS_KEY(uid), JSON.stringify(list.slice(0, 200)));
  } catch {
    /* storage full or blocked */
  }
}

/**
 * Mirrors the access token into a first-party cookie, so the `go` edge function can attach user_id to a
 * click. Browsers only send it when the function is served from this site's domain (e.g. a hosting
 * rewrite from /go/* to the function). On the default *.supabase.co URL, clicks are logged as guests.
 */
function syncAuthCookie(s: Session | null) {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  if (s?.access_token && s.expires_at) {
    const maxAge = Math.max(0, s.expires_at - Math.floor(Date.now() / 1000));
    document.cookie = `sb-access-token=${encodeURIComponent(s.access_token)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
  } else {
    document.cookie = `sb-access-token=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileRow, setProfileRow] = useState<ProfileRow | null>(null);
  const [profileReady, setProfileReady] = useState(false);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobsReady, setJobsReady] = useState(false);
  const [applications, setApplications] = useState<Record<string, Application>>({});
  const [dbClicks, setDbClicks] = useState<ClickEvent[]>([]);
  const [localClicks, setLocalClicks] = useState<ClickEvent[]>([]);
  const [error, setError] = useState<string | null>(null);

  const authUser = session?.user ?? null;
  const uid = authUser?.id;
  const isAdmin = Boolean(profileRow?.is_admin);

  const jobsRef = useRef(jobs);
  jobsRef.current = jobs;
  const appsRef = useRef(applications);
  appsRef.current = applications;

  const fail = useCallback((what: string, e: unknown) => {
    console.error(what, e);
    setError(`${what}: ${(e as { message?: string })?.message ?? String(e)}`);
  }, []);

  // ---- auth ---------------------------------------------------------------
  useEffect(() => {
    // Fires INITIAL_SESSION first, then sign-in/out and token refreshes. Don't await Supabase calls in here.
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setAuthReady(true);
      syncAuthCookie(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // ---- profile + applications for the signed-in user ----------------------
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    setLocalClicks(readLocalClicks(uid));
    if (!uid) {
      setProfileRow(null);
      setApplications({});
      setProfileReady(true);
      return;
    }
    setProfileReady(false);
    (async () => {
      let { data: prof, error: e1 } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle<ProfileRow>();
      if (!e1 && !prof) {
        // First login: create the profile row. The name comes from the sign-up form (user metadata).
        const meta = (authUser?.user_metadata ?? {}) as { name?: string };
        const name = meta.name?.trim() || (authUser?.email ?? '').split('@')[0];
        ({ data: prof, error: e1 } = await supabase.from('profiles').insert({ id: uid, name }).select('*').single<ProfileRow>());
        // Another tab (or StrictMode's second effect run) created it first: read that row instead.
        if (e1?.code === '23505') ({ data: prof, error: e1 } = await supabase.from('profiles').select('*').eq('id', uid).single<ProfileRow>());
      }
      const { data: apps, error: e2 } = await supabase.from('applications').select('*').eq('user_id', uid);
      if (cancelled) return;
      if (e1) fail('Could not load your profile', e1);
      if (e2) fail('Could not load your tracker', e2);
      setProfileRow(prof ?? null);
      setApplications(Object.fromEntries(((apps ?? []) as ApplicationRow[]).map((r) => [r.job_id, appFromRow(r)])));
      setProfileReady(true);
    })();
    return () => {
      cancelled = true;
    };
    // authUser is read for metadata only; reloading on uid change is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, uid, fail]);

  // ---- jobs ----------------------------------------------------------------
  const loadJobs = useCallback(async () => {
    // Admins read referral links through a security-definer RPC. Everyone else selects only the public
    // columns, so referral_url never reaches their browser.
    const { data, error: e } = isAdmin
      ? await supabase.rpc('admin_jobs')
      : await supabase.from('jobs').select(PUBLIC_JOB_COLUMNS).order('posted_at', { ascending: false });
    if (e) fail('Could not load listings', e);
    else setJobs((data as JobRow[]).map(jobFromRow));
    setJobsReady(true);
  }, [isAdmin, fail]);

  useEffect(() => {
    if (!authReady || !profileReady) return;
    // Admins also see hidden listings (RLS), so reload when the admin flag changes.
    void loadJobs();
  }, [authReady, profileReady, loadJobs]);

  // ---- clicks (admin only can read) ---------------------------------------
  const reloadClicks = useCallback(async () => {
    if (!isAdmin) {
      setDbClicks([]);
      return;
    }
    const { data, error: e } = await supabase.from('clicks').select('*').order('created_at', { ascending: false }).limit(5000);
    if (e) fail('Could not load clicks', e);
    else setDbClicks((data as ClickRow[]).map(clickFromRow));
  }, [isAdmin, fail]);

  useEffect(() => {
    void reloadClicks();
  }, [reloadClicks]);

  // ---- job writes ----------------------------------------------------------
  const writeJob = useCallback(async (job: Job, exists: boolean) => {
    const row = jobToRow(job);
    return exists ? supabase.from('jobs').update(row).eq('id', job.id) : supabase.from('jobs').insert(row);
  }, []);

  const upsertJob = useCallback(
    (input: Job) => {
      const job = { ...input, hasReferral: Boolean(input.referralUrl.trim()) };
      const prev = jobsRef.current;
      const exists = prev.some((j) => j.id === job.id);
      setJobs((jobsRef.current = exists ? prev.map((j) => (j.id === job.id ? job : j)) : [job, ...prev]));
      void writeJob(job, exists).then(({ error: e }) => {
        if (e) {
          setJobs(prev);
          fail('Could not save listing', e);
        }
      });
    },
    [writeJob, fail],
  );

  const deleteJob = useCallback(
    (id: string) => {
      const prev = jobsRef.current;
      setJobs((jobsRef.current = prev.filter((j) => j.id !== id)));
      void supabase.from('jobs').delete().eq('id', id).then(({ error: e }) => {
        if (e) {
          setJobs(prev);
          fail('Could not delete listing', e);
        }
      });
    },
    [fail],
  );

  const setJobsActive = useCallback(
    (ids: string[], active: boolean) => {
      if (!ids.length) return;
      const prev = jobsRef.current;
      setJobs((jobsRef.current = prev.map((j) => (ids.includes(j.id) ? { ...j, active } : j))));
      void supabase.from('jobs').update({ active }).in('id', ids).then(({ error: e }) => {
        if (e) {
          setJobs(prev);
          fail('Could not update listings', e);
        }
      });
    },
    [fail],
  );

  const resetJobs = useCallback(async () => {
    // Lazy chunk: sample data (and any referral links pasted into it) stays out of the public bundle.
    const { SEED_JOBS } = await import('../data/jobs');
    const prev = jobsRef.current;
    const byId = new Map(prev.map((j) => [j.id, j]));
    for (const s of SEED_JOBS) byId.set(s.id, s);
    setJobs([...byId.values()].sort((a, b) => b.postedAt.localeCompare(a.postedAt)));
    const existing = new Set(prev.map((j) => j.id));
    void Promise.all(SEED_JOBS.map((s) => writeJob(s, existing.has(s.id)))).then((results) => {
      const e = results.find((r) => r.error)?.error;
      if (e) {
        fail('Could not restore sample listings', e);
        void loadJobs();
      }
    });
  }, [writeJob, fail, loadJobs]);

  // ---- profile writes (debounced: the profile form saves on every keystroke) ----
  const pendingPatch = useRef<Partial<UserProfile>>({});
  const saveTimer = useRef<ReturnType<typeof setTimeout>>();

  const flushProfile = useCallback(async () => {
    clearTimeout(saveTimer.current);
    const patch = pendingPatch.current;
    pendingPatch.current = {};
    if (!uid || Object.keys(patch).length === 0) return;
    const { error: e } = await supabase.from('profiles').update(profilePatchToRow(patch)).eq('id', uid);
    if (e) fail('Could not save your profile', e);
  }, [uid, fail]);

  const updateProfile = useCallback(
    (patch: Partial<UserProfile>) => {
      if (!uid) return;
      setProfileRow((r) => (r ? { ...r, ...profilePatchToRow(patch) } : r));
      pendingPatch.current = { ...pendingPatch.current, ...patch };
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => void flushProfile(), PROFILE_SAVE_DELAY);
    },
    [uid, flushProfile],
  );

  // ---- application writes --------------------------------------------------
  const setStatus = useCallback(
    (jobId: string, status: ApplicationStatus | null) => {
      if (!uid) return;
      const prev = appsRef.current;
      const next = { ...prev };
      let req;
      if (status === null) {
        delete next[jobId];
        req = supabase.from('applications').delete().eq('user_id', uid).eq('job_id', jobId);
      } else {
        const app: Application = { jobId, status, note: prev[jobId]?.note ?? '', updatedAt: new Date().toISOString() };
        next[jobId] = app;
        req = supabase
          .from('applications')
          .upsert({ user_id: uid, job_id: jobId, status, note: app.note, updated_at: app.updatedAt });
      }
      appsRef.current = next;
      setApplications(next);
      void req.then(({ error: e }) => {
        if (e) {
          // Roll back just this role, so later edits to other roles survive.
          setApplications((cur) => {
            const c = { ...cur };
            if (prev[jobId]) c[jobId] = prev[jobId];
            else delete c[jobId];
            return (appsRef.current = c);
          });
          fail('Could not update your tracker', e);
        }
      });
    },
    [uid, fail],
  );

  const setNote = useCallback(
    (jobId: string, note: string) => {
      const prev = appsRef.current;
      const cur = prev[jobId];
      if (!uid || !cur || cur.note === note) return;
      const next = { ...prev, [jobId]: { ...cur, note } };
      appsRef.current = next;
      setApplications(next);
      void supabase
        .from('applications')
        .update({ note })
        .eq('user_id', uid)
        .eq('job_id', jobId)
        .then(({ error: e }) => {
          if (e) {
            setApplications((c) => (appsRef.current = c[jobId] ? { ...c, [jobId]: { ...c[jobId], note: cur.note } } : c));
            fail('Could not save your note', e);
          }
        });
    },
    [uid, fail],
  );

  // ---- clicks --------------------------------------------------------------
  const logClick = useCallback(
    (job: Job, source: string) => {
      const ev: ClickEvent = {
        id: crypto.randomUUID(),
        jobId: job.id,
        platformId: job.platformId,
        at: new Date().toISOString(),
        referred: isReferred(job),
        userId: uid ?? null,
        source,
      };
      setLocalClicks((prev) => {
        const next = [ev, ...prev];
        writeLocalClicks(uid, next);
        return next;
      });
      return ev;
    },
    [uid],
  );

  // ---- auth actions --------------------------------------------------------
  const signIn = useCallback(async (name: string, email: string, redirectPath = '/dashboard') => {
    const { error: e } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin + redirectPath, data: name ? { name } : undefined },
    });
    return e ? e.message : null;
  }, []);

  const signOut = useCallback(() => {
    void flushProfile().finally(() => supabase.auth.signOut());
  }, [flushProfile]);

  const user = useMemo<UserProfile | null>(
    () => (profileRow && authUser ? profileFromRow(profileRow, authUser.email ?? '') : null),
    [profileRow, authUser],
  );

  const value = useMemo<Store>(
    () => ({
      jobs,
      activeJobs: jobs.filter((j) => j.active),
      upsertJob,
      deleteJob,
      resetJobs: () => void resetJobs(),
      setJobsActive,
      user,
      isAdmin,
      signIn,
      signOut,
      updateProfile,
      applications,
      setStatus,
      setNote,
      clicks: isAdmin ? dbClicks : localClicks,
      logClick,
      clearClicks: () => {
        setLocalClicks([]);
        writeLocalClicks(uid, []);
      },
      reloadClicks: () => void reloadClicks(),
    }),
    [jobs, upsertJob, deleteJob, resetJobs, setJobsActive, user, isAdmin, signIn, signOut, updateProfile, applications, setStatus, setNote, dbClicks, localClicks, logClick, uid, reloadClicks],
  );

  const ready = authReady && profileReady && jobsReady;

  return (
    <Ctx.Provider value={value}>
      {ready ? children : <div className="app-loading"><div className="spinner" /></div>}
      {error && (
        <div className="store-error notice" role="alert">
          <span>{error}</span>
          <button className="link xsmall" onClick={() => setError(null)}>Dismiss</button>
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}
