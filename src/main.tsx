import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { StoreProvider } from './lib/store';
import { supabaseConfigured } from './lib/supabase';
import { Layout } from './components/ui';
import { Go, Home, HowItWorks, JobDetail, Jobs, Platforms } from './pages/public';
import { DashboardShell, Matches, Overview, Profile, SignIn, Tracker } from './pages/account';
import { Admin } from './pages/admin';
import './styles.css';

const dash = (el: React.ReactNode) => <DashboardShell>{el}</DashboardShell>;

function MissingConfig() {
  return (
    <div className="container section prose">
      <h1 className="page-title">Supabase isn’t configured</h1>
      <p>
        Copy <code>.env.example</code> to <code>.env.local</code>, set <code>VITE_SUPABASE_URL</code> and{' '}
        <code>VITE_SUPABASE_ANON_KEY</code>, then restart <code>npm run dev</code>. See the README for setup steps.
      </p>
    </div>
  );
}

const root = createRoot(document.getElementById('root')!);

if (!supabaseConfigured) root.render(<MissingConfig />);
else root.render(
  <StrictMode>
    <StoreProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="jobs" element={<Jobs />} />
            <Route path="jobs/:id" element={<JobDetail />} />
            <Route path="go/:id" element={<Go />} />
            <Route path="platforms" element={<Platforms />} />
            <Route path="how-it-works" element={<HowItWorks />} />
            <Route path="signin" element={<SignIn />} />
            <Route path="dashboard" element={dash(<Overview />)} />
            <Route path="dashboard/tracker" element={dash(<Tracker />)} />
            <Route path="dashboard/matches" element={dash(<Matches />)} />
            <Route path="dashboard/profile" element={dash(<Profile />)} />
            <Route path="admin" element={<Admin />} />
            <Route path="*" element={<Home />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </StoreProvider>
  </StrictMode>,
);
