import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { lazy, Suspense, useEffect, useState } from 'react';
import Dash, { bootDash } from './pages/Dash';
import { useMotion } from './lib/motion';
import { useApp } from './ctx';
import { Login, Setup, ChangePassword } from './pages/Auth';
import { Logo } from './components/Brand';
import { PageSkeleton } from './components/ui';
import { Assistant } from './components/Assistant';
import { menu, QSide, QTop, QBanner, PageGuard, usePageTitle, useFabShrink } from './components/QShell';
import { api, clearCache } from './api';
import { setUnsaved } from './lib/unsaved';
import { BottomBar } from './components/BottomBar';
import { Registers } from './pages/Registers';
import './qshell.css';
import './base.css';

// Pages load on demand so the first screen arrives quickly.
const L = <T extends Record<string, any>>(f: () => Promise<T>, k: keyof T = 'default') => lazy<React.ComponentType<any>>(() => f().then((m) => ({ default: m[k] as React.ComponentType<any> })));
const Insights = L(() => import('./pages/Insights'));
const RegisterPage = L(() => import('./pages/RegisterPage'));
const Ingest = L(() => import('./pages/Ingest'));
const Documents = L(() => import('./pages/Documents'));
const Formats = L(() => import('./pages/Formats'));
const DocView = L(() => import('./pages/DocView'));
const FormatForm = L(() => import('./pages/FormatForm'));
const Plans = L(() => import('./pages/Plans'));
const Reports = L(() => import('./pages/Reports'));
const RegisterSync = L(() => import('./pages/RegisterSync'));
const SyncWarning = L(() => import('./pages/RegisterSync').then((m) => ({ default: m.SyncWarning })));
const Admin = L(() => import('./pages/Admin'));
const Review = L(() => import('./pages/Review'));
const QrPosters = L(() => import('./pages/Review'), 'QrPosters');
const QuickRaise = L(() => import('./pages/Public'), 'QuickRaise');
const Library = L(() => import('./pages/Hubs'), 'Library');
const Tasks = L(() => import('./pages/Tasks'));
const QualityCalendar = L(() => import('./pages/QualityCalendar'));
const Pdca = L(() => import('./pages/Pdca'));
const Unlinked = L(() => import('./pages/Unlinked'));
const Initiatives = L(() => import('./pages/Initiatives'));
const Blank = () => <div style={{ minHeight: '100vh', background: '#061a33' }} />;

// Dashboards live at /app/<hub>/<tab> in this same app (pages/Dash). The landing page stays a static page at /.
// Old addresses forward, so bookmarks keep working.
const QMS = '/app/';
const DASH_TAB: Record<string, string> = { audits: 'audit/plan', findings: 'audit/findings', welding: 'insp/weld', rfi: 'insp/rfi', nfi: 'insp/nfi', training: 'people/training', feedback: 'cust', awards: 'culture/welder', trend: 'audit/five' };
const HUB_OF: Record<string, string> = { h1: 'wo', h2: 'audit', h3: 'insp', h4: 'people', h5: 'plans', h6: 'culture' };
function Go({ to }: { to: string | ((p: Record<string, string | undefined>, q: URLSearchParams) => string) }) {
  const params = useParams();
  const loc = useLocation();
  const t = typeof to === 'string' ? to : to(params, new URLSearchParams(loc.search));
  useEffect(() => { if (t === '/') window.location.replace('/'); }, [t]);
  return t === '/' ? <Blank /> : <Navigate to={t} replace />;
}
// Page code is fetched while the browser is idle, so the first click on any page opens it at once.
const idlePages = [() => import('./pages/RegisterPage'), () => import('./pages/Insights'), () => import('./pages/Review'), () => import('./pages/Documents'), () => import('./pages/Reports'), () => import('./pages/Plans'), () => import('./pages/Ingest'), () => import('./pages/Hubs'), () => import('./pages/Initiatives')];
// Each register is its own page instance, so filters of one register never leak into another.
function RegisterRoute() { const { code } = useParams(); return <RegisterPage key={code} />; }
function Shell() {
  const { registers, can } = useApp();
  const loc = useLocation();
  const [mob, setMob] = useState(false);
  useMotion();
  const dash = loc.pathname.match(/^\/app(?:\/(.*))?$/);
  useEffect(() => { setMob(false); }, [loc.pathname]);
  useEffect(() => {
    const run = () => { bootDash().catch(() => {}); idlePages.forEach((f) => f().catch(() => {})); };
    const t = window.setTimeout(run, 1200);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!mob) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setMob(false); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [mob]);
  useFabShrink();
  const regName = (c: string) => (registers.find((r) => r.code === c)?.name || c).replace(/^\d+\s+/, '');
  const head = usePageTitle(regName);
  const moved = menu().MOVED[dash?.[1] || ''];
  if (moved) return <Navigate to={QMS + moved + loc.search} replace />;
  return (
    <div className={`qapp ${mob ? 'open' : ''}`}>
      <a className="skip-link" href="#content">Skip to content</a>
      <QSide onNavigate={() => setMob(false)} />
      {mob && <div className="overlay qonly-sm" style={{ zIndex: 55 }} onClick={() => setMob(false)} />}
      <div className="qmain">
        <QTop onMenu={() => setMob(true)} title={head.title} />
        <main className={dash ? 'qdash-host' : 'content qview'} id="content" tabIndex={-1}>
          {dash && (dash[1] || 'home') === 'home' && can('admin', 'view') && <Suspense fallback={null}><SyncWarning /></Suspense>}
          <Dash active={!!dash} path={dash?.[1] || 'home'} />
          {!dash && <QBanner title={head.title} sub={head.sub} />}
          {!dash && <PageGuard k={loc.pathname + loc.search}>
          <Suspense fallback={<PageSkeleton />}>
          <Routes>
            <Route path="/" element={<Go to={QMS + 'home'} />} />
            <Route path="/dashboard" element={<Go to={(_, q) => QMS + (DASH_TAB[q.get('tab') || ''] || 'home')} />} />
            <Route path="/feedback" element={<Go to={QMS + 'cust'} />} />
            <Route path="/insights" element={<Insights />} />
            <Route path="/wo" element={<Go to={QMS + 'wo'} />} />
            <Route path="/wo/:won" element={<Go to={(p) => QMS + 'wo/' + encodeURIComponent(p.won || '')} />} />
            <Route path="/tasks" element={<Tasks />} />
            <Route path="/calendar" element={<QualityCalendar />} />
            <Route path="/pdca" element={<Pdca />} />
            <Route path="/unlinked" element={<Unlinked />} />
            <Route path="/registers" element={<Registers />} />
            <Route path="/r/:code" element={<RegisterRoute />} />
            <Route path="/hub/:hub" element={<Go to={(p) => QMS + (HUB_OF[p.hub || ''] || 'home')} />} />
            <Route path="/initiatives" element={<Initiatives />} />
            <Route path="/monitoring" element={<Go to={QMS + 'culture/performer'} />} />
            <Route path="/disposition" element={<Go to={QMS + 'audit/dispo'} />} />
            <Route path="/review" element={<Review />} />
            <Route path="/qr" element={<QrPosters />} />
            <Route path="/orgchart" element={<Go to={QMS + 'people/org'} />} />
            <Route path="/library" element={<Library />} />
            <Route path="/photos" element={<Go to={QMS + 'culture/photos'} />} />
            <Route path="/showcase" element={<Go to="/" />} />
            <Route path="/ingest" element={<Ingest />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/documents" element={<Documents />} />
            <Route path="/doc/:no" element={<DocView />} />
            <Route path="/formats" element={<Formats />} />
            <Route path="/formats/:id" element={<FormatForm />} />
            <Route path="/plans" element={<Plans />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/sync" element={<RegisterSync />} />
            <Route path="/password" element={<ChangePassword />} />
            <Route path="/login" element={<Navigate to="/" />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
          </Suspense>
          </PageGuard>}
        </main>
      </div>
      <BottomBar more={mob} onMore={() => setMob(!mob)} />
      <Assistant signedIn />
    </div>
  );
}

function Public() {
  return (
    <Suspense fallback={<Blank />}>
    <Routes>
      <Route path="/" element={<Go to="/" />} />
      <Route path="/welcome" element={<Go to="/" />} />
      <Route path="/raise" element={<QuickRaise />} />
      <Route path="*" element={<Login />} />
    </Routes>
    <Assistant signedIn={false} />
    </Suspense>
  );
}

export default function App() {
  const { user, loading, needsSetup, expired, refresh } = useApp();
  const [mustChange, setMustChange] = useState(false);
  useEffect(() => {
    const f = () => setMustChange(true);
    window.addEventListener('auth:mustchange', f);
    return () => window.removeEventListener('auth:mustchange', f);
  }, []);
  const path = location.pathname;
  // Public pages render without waiting for the session check.
  if (path === '/raise') return <BrowserRouter><Suspense fallback={<Blank />}><Routes><Route path="*" element={<><QuickRaise /><Assistant signedIn={!!user} /></>} /></Routes></Suspense></BrowserRouter>;
  if (loading) return <div className="auth"><div className="col" style={{ alignItems: 'center', gap: 16 }}><Logo size={90} onDark /><span className="spinner" /></div></div>;
  return (
    <BrowserRouter>
      {needsSetup ? <Setup />
        : !user ? <Public />
        : user.must_change_pw || mustChange ? <ChangePassword forced />
        : <><div style={{ display: 'contents', visibility: expired ? 'hidden' : undefined }} inert={expired}><Suspense fallback={<Blank />}><Routes><Route path="/welcome" element={<Go to="/" />} /><Route path="/raise" element={<><QuickRaise /><Assistant signedIn /></>} /><Route path="*" element={<Shell />} /></Routes></Suspense></div>
          {expired && <div className="again"><Login onDone={async () => {
            // Another person must not see or send what the former one had open.
            const s = await api.get('/api/auth/status');
            clearCache();
            if (s.user?.id !== user.id) { setUnsaved(null); window.location.reload(); return; }
            await refresh();
          }} /></div>}</>}
    </BrowserRouter>
  );
}
