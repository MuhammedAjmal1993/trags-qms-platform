// Breadcrumbs and a one-level Back button for every signed-in page, e.g. Home › Audit & Findings › Findings › NCR › 2026.
// Back goes up one level (to the parent crumb), not only to Home; browser back/forward still work because
// filters (tab, year, type) live in the URL.
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Home as HomeIcon } from 'lucide-react';
import { useApp } from '../ctx';
import { NAV, HUBS } from '../nav';

type Crumb = { label: string; to?: string };

const DASH_TABS: Record<string, string> = {
  audits: 'Audits', findings: 'Findings', welding: 'Welding', rfi: 'RFI', nfi: 'Source inspection', training: 'Training',
  feedback: 'Customer feedback', awards: 'Trade awards', trend: 'Findings: 5 years',
};
const PAGES: Record<string, string> = {
  '/insights': 'Insights & Patterns', '/reports': 'Reports & Exports', '/disposition': 'Disposition & RCA', '/review': 'Review queue',
  '/qr': 'Quick-raise QR codes', '/orgchart': 'Organization Chart', '/library': 'Training Library', '/photos': 'Photo Library',
  '/showcase': 'Department Showcase', '/ingest': 'Upload Center', '/documents': 'Document Library', '/plans': 'Plans & Objectives',
  '/admin': 'Admin Panel', '/password': 'Change password', '/initiatives': 'Quality Initiatives & Department Records', '/monitoring': 'QMS Performance Monitoring',
};
const groupOf = (pred: (to: string, reg?: string) => boolean) => NAV.find((g) => g.items.some((i) => pred(i.to, i.register)));
const groupCrumb = (g?: typeof NAV[number]): Crumb[] => (g ? [{ label: g.label, to: HUBS[g.id] ? `/hub/${g.id}` : undefined }] : []);

function build(path: string, sp: URLSearchParams, regName: (c: string) => string): Crumb[] {
  const year = sp.get('year');
  if (path === '/dashboard') {
    const tab = sp.get('tab');
    const c: Crumb[] = [{ label: 'Monitor & Insights' }, { label: 'Master Dashboard', to: '/dashboard' + (year ? `?year=${year}` : '') }];
    if (tab && DASH_TABS[tab]) c.push({ label: DASH_TABS[tab], to: `/dashboard?tab=${tab}` + (year ? `&year=${year}` : '') });
    if (year) c.push({ label: year });
    return c;
  }
  const reg = path.match(/^\/r\/([A-Z]+)/);
  if (reg) {
    const code = reg[1];
    const c: Crumb[] = [...groupCrumb(groupOf((_, r) => r === code)), { label: regName(code), to: `/r/${code}` }];
    const q = (sp.get('q') || '').toUpperCase();
    if (code === 'FND' && (q === 'NCR' || q === 'OBSERVATION')) c.push({ label: q === 'NCR' ? 'NCR' : 'Observations', to: `/r/FND?q=${q}` + (year ? `&year=${year}` : '') });
    if (year) c.push({ label: year });
    return c;
  }
  const hub = path.match(/^\/hub\/(\w+)/);
  if (hub) return [{ label: HUBS[hub[1]]?.title || 'Hub' }];
  if (path === '/wo') return [{ label: 'Projects & Work Orders', to: '/wo' }];
  const wo = path.match(/^\/wo\/(\d+)/);
  if (wo) return [{ label: 'Projects & Work Orders', to: '/wo' }, { label: `WON ${wo[1]}` }];
  if (PAGES[path]) {
    const tab = sp.get('tab');
    return [...groupCrumb(groupOf((to) => to.split('?')[0] === path)), { label: PAGES[path], to: path }, ...(path === '/documents' && tab === 'cert' ? [{ label: 'Certificates & Expiry' }] : [])];
  }
  return [];
}

export function Crumbs() {
  const loc = useLocation();
  const nav = useNavigate();
  const { registers } = useApp();
  if (loc.pathname === '/') return null;
  const regName = (c: string) => (registers.find((r) => r.code === c)?.name || c).replace(/^\d+\s+/, '');
  const trail = build(loc.pathname, new URLSearchParams(loc.search), regName);
  if (!trail.length) return null;
  // The last linked crumb is the current level; Back goes to the one before it (Home when there is none).
  const linked = trail.filter((c) => c.to);
  const parent = linked.length >= 2 ? linked[linked.length - 2].to! : '/';
  const parentLabel = parent === '/' ? 'Home' : trail.find((c) => c.to === parent)?.label || 'Back';
  return (
    <nav className="crumbs no-print" aria-label="Breadcrumb">
      <button type="button" className="back" onClick={() => nav(parent)} aria-label={`Back to ${parentLabel}`}><ArrowLeft size={15} aria-hidden /> Back</button>
      <ol>
        <li><Link to="/" aria-label="Home"><HomeIcon size={14} aria-hidden style={{ verticalAlign: '-2px' }} /> Home</Link></li>
        {trail.map((c, i) => {
          const last = i === trail.length - 1;
          return <li key={i}>{last || !c.to ? <span aria-current={last ? 'page' : undefined}>{c.label}</span> : <Link to={c.to}>{c.label}</Link>}</li>;
        })}
      </ol>
    </nav>
  );
}
