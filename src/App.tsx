import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useApp } from './ctx';
import { Login, Setup, ChangePassword } from './pages/Auth';
import { Logo } from './components/Brand';
import { PageSkeleton } from './components/ui';
import { Assistant } from './components/Assistant';
import { QSide, QTop, QBanner, PageGuard, usePageTitle, useFabShrink } from './components/QShell';
import './qshell.css';

// Pages load on demand so the first screen arrives quickly.
const L = <T extends Record<string, any>>(f: () => Promise<T>, k: keyof T = 'default') => lazy<React.ComponentType<any>>(() => f().then((m) => ({ default: m[k] as React.ComponentType<any> })));
const Insights = L(() => import('./pages/Insights'));
const RegisterPage = L(() => import('./pages/RegisterPage'));
const Ingest = L(() => import('./pages/Ingest'));
const Documents = L(() => import('./pages/Documents'));
const Plans = L(() => import('./pages/Plans'));
const Reports = L(() => import('./pages/Reports'));
const Admin = L(() => import('./pages/Admin'));
const Review = L(() => import('./pages/Review'));
const QrPosters = L(() => import('./pages/Review'), 'QrPosters');
const QuickRaise = L(() => import('./pages/Public'), 'QuickRaise');
const Library = L(() => import('./pages/Hubs'), 'Library');
const Initiatives = L(() => import('./pages/Initiatives'));
const Blank = () => <div style={{ minHeight: '100vh', background: '#061a33' }} />;

// The landing page and the dashboards are the static page at /qms/ (public/qms). Old addresses forward there,
// so bookmarks and in-app links keep working.
const QMS = '/qms/#app/';
const DASH_TAB: Record<string, string> = { audits: 'audit/plan', findings: 'audit/findings', welding: 'insp/weld', rfi: 'insp/rfi', nfi: 'insp/nfi', training: 'people/training', feedback: 'cust', awards: 'culture/welder', trend: 'audit/five' };
const HUB_OF: Record<string, string> = { h1: 'wo', h2: 'audit', h3: 'insp', h4: 'people', h5: 'plans', h6: 'culture' };
function Go({ to }: { to: string | ((p: Record<string, string | undefined>, q: URLSearchParams) => string) }) {
  const params = useParams();
  const loc = useLocation();
  useEffect(() => { window.location.replace(typeof to === 'string' ? to : to(params, new URLSearchParams(loc.search))); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <Blank />;
}
function Shell() {
  const { registers } = useApp();
  const loc = useLocation();
  const [mob, setMob] = useState(false);
  useEffect(() => { setMob(false); window.scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => {
    if (!mob) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setMob(false); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [mob]);
  useFabShrink();
  const regName = (c: string) => (registers.find((r) => r.code === c)?.name || c).replace(/^\d+\s+/, '');
  const head = usePageTitle(regName);
  return (
    <div className={`qapp ${mob ? 'open' : ''}`}>
      <a className="skip-link" href="#content">Skip to content</a>
      <QSide onNavigate={() => setMob(false)} />
      {mob && <div className="overlay qonly-sm" style={{ zIndex: 55 }} onClick={() => setMob(false)} />}
      <div className="qmain">
        <QTop onMenu={() => setMob(true)} />
        <main className="content qview" id="content" tabIndex={-1} key={loc.pathname}>
          <QBanner title={head.title} sub={head.sub} />
          <PageGuard k={loc.pathname + loc.search}>
          <Suspense fallback={<PageSkeleton />}>
          <Routes>
            <Route path="/" element={<Go to={QMS + 'home'} />} />
            <Route path="/dashboard" element={<Go to={(_, q) => QMS + (DASH_TAB[q.get('tab') || ''] || 'home')} />} />
            <Route path="/feedback" element={<Go to={QMS + 'cust'} />} />
            <Route path="/insights" element={<Insights />} />
            <Route path="/wo" element={<Go to={QMS + 'wo'} />} />
            <Route path="/wo/:won" element={<Go to={(p) => QMS + 'wo/' + encodeURIComponent(p.won || '')} />} />
            <Route path="/r/:code" element={<RegisterPage />} />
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
            <Route path="/plans" element={<Plans />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/password" element={<ChangePassword />} />
            <Route path="/login" element={<Navigate to="/" />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
          </Suspense>
          </PageGuard>
        </main>
      </div>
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
  const { user, loading, needsSetup } = useApp();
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
        : <Suspense fallback={<Blank />}><Routes><Route path="/welcome" element={<Go to="/" />} /><Route path="/raise" element={<><QuickRaise /><Assistant signedIn /></>} /><Route path="*" element={<Shell />} /></Routes></Suspense>}
    </BrowserRouter>
  );
}
