// Revision 2 shell for the register and working pages: the same sidebar, top bar and gradient hub header as the
// dashboards at /qms/. Menu, hub colours and icons come from /qms/menu.js (window.QMENU / window.QICONS), loaded by
// index.html before this bundle, so both parts of the platform always show one structure.
import { Component, Fragment, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../ctx';
import { api, clearCache, useSWR } from '../api';
import { openAssistant } from './Assistant';

type Hub = { t: string; c: string; g: string; i: string; m?: string; d: string; href?: string; tabs?: [string, string, string][]; regs?: [string, string, string][]; pages?: [string, string, string, string][] };
type Menu = { HUBS: Record<string, Hub>; NAV: [string, string[]][]; TINT: Record<string, string>; hubOf: (path: string, search?: string) => string | null };
declare global { interface Window { QMENU?: Menu; QICONS?: Record<string, string> } }

const FALLBACK: Menu = { HUBS: {}, NAV: [], TINT: {}, hubOf: () => null };
export const menu = (): Menu => window.QMENU || FALLBACK;
const QMS = '/qms/#app/';
const tint = (c: string) => menu().TINT[c] || c;
const cssVar = (v: Record<string, string>) => v as React.CSSProperties;

export function Ic({ k, size }: { k: string; size?: number }) {
  const P = window.QICONS || {};
  return <svg className="qi" viewBox="0 0 24 24" aria-hidden="true" style={size ? { width: size, height: size } : undefined}><path d={P[k] || P.grid || ''} /></svg>;
}

// A menu entry is a React route when it starts with '/' and is not the /qms/ page.
function Go({ to, className, style, children, title }: { to: string; className?: string; style?: React.CSSProperties; children: React.ReactNode; title?: string }) {
  if (to.startsWith('/qms/') || to === '/') return <a href={to} className={className} style={style} title={title}>{children}</a>;
  return <Link to={to} className={className} style={style} title={title}>{children}</Link>;
}

export function QSide({ onNavigate }: { onNavigate: () => void }) {
  const { can, registers, user, refresh } = useApp();
  const loc = useLocation();
  const nav = useNavigate();
  const { data: home } = useSWR<any>('/api/stats/home');
  const M = menu();
  const counts = Object.fromEntries(registers.map((r) => [r.code, r.count]));
  const here = loc.pathname + loc.search;
  const hub = M.hubOf(loc.pathname, loc.search);
  const ok = (m?: string) => !m || can(m);
  const logout = async () => { await api.post('/api/auth/logout'); clearCache(); await refresh(); nav('/'); window.location.replace('/'); };
  const initials = (user?.name || '?').split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
  return (
    <aside className="qside" aria-label="Platform sections" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) onNavigate(); }}>
      <a className="qbrand" href={QMS + 'home'}><span className="lbadge"><img src="/brand/trags-logo.png" alt="TRAGS" style={{ height: 28 }} /></span><span>QA/QC<small>Quality platform</small></span></a>
      <nav>
        {M.NAV.map(([label, keys]) => {
          const ks = keys.filter((k) => M.HUBS[k] && (ok(M.HUBS[k].m) || k === 'tools'));
          if (!ks.length) return null;
          return (
            <Fragment key={label}>
              <h6>{label}</h6>
              {ks.map((k) => {
                const h = M.HUBS[k];
                const open = hub === k;
                const c = tint(h.c);
                const regs = (h.regs || []).filter((r) => ok(r[2]));
                const pages = (h.pages || []).filter((p) => ok(p[3]));
                const pend = k === 'audit' && home?.review ? <small>{home.review}</small> : null;
                return (
                  <Fragment key={k}>
                    <Go to={h.href || QMS + k} className={open ? 'on' : ''} style={cssVar({ '--c': h.c === '#334155' || h.c === '#475569' ? '#94a3b8' : h.c })}><span className="d" style={cssVar({ '--c': c })}><Ic k={h.i} /></span>{h.t}{pend}</Go>
                    {open && (h.tabs || []).map((t) => <a key={t[0]} className="sub" href={`${QMS}${k}/${t[0]}`} style={cssVar({ '--c': c })}>{t[1]}</a>)}
                    {open && !!regs.length && <div className="subh">Registers</div>}
                    {open && regs.map((r) => <Go key={r[0]} to={`/r/${r[0]}`} className={`sub ${loc.pathname === `/r/${r[0]}` ? 'on' : ''}`} style={cssVar({ '--c': c })}>{r[1]}{counts[r[0]] !== undefined && <small>{counts[r[0]]}</small>}</Go>)}
                    {open && !!pages.length && <div className="subh">Working pages</div>}
                    {open && pages.map((p) => <Go key={p[1]} to={p[1]} className={`sub ${here === p[1] || (loc.pathname === p[1] && !loc.search) ? 'on' : ''}`} style={cssVar({ '--c': c })}>{p[0]}</Go>)}
                  </Fragment>
                );
              })}
            </Fragment>
          );
        })}
        <a href="/" style={cssVar({ '--c': '#fff' })}><span className="d"><Ic k="globe" /></span>Public site</a>
      </nav>
      <div className="me">
        <div className="av" aria-hidden>{initials}</div>
        <div><b>{user?.name}</b><span>{user?.role}</span>
          <span className="acts"><Link to="/password">Password</Link> · <button type="button" onClick={logout}>Sign out</button></span></div>
      </div>
    </aside>
  );
}

export function QTop({ onMenu }: { onMenu: () => void }) {
  const [q, setQ] = useState('');
  const { data: home } = useSWR<any>('/api/stats/home');
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const v = q.trim();
    if (!v) return;
    window.location.href = /^\d{7}$/.test(v) ? `${QMS}wo/${v}` : `${QMS}search/${encodeURIComponent(v)}`;
  };
  return (
    <header className="qtop no-print">
      <button className="ibtn qmenu" onClick={onMenu} aria-label="Open menu"><Ic k="menu" /></button>
      <form className="sb" role="search" onSubmit={go}>
        <Ic k="search" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask anything: open NCRs at Fabshop, who verifies a closed NCR…" aria-label="Search the QMS by meaning, or type a 7-digit WON" />
        <kbd>Enter</kbd>
      </form>
      <div className="r">
        <button className="btn sm ai-ask" type="button" onClick={() => openAssistant(q.trim() || undefined)}><Ic k="spark" size={15} /> Ask AI</button>
        <a className="btn sm ghost hide-sm" href="/raise" target="_blank" rel="noreferrer"><Ic k="cam" size={15} /> Quick raise</a>
        <a className="ibtn" href={QMS + 'audit/review'} title="Review queue" aria-label="Review queue"><Ic k="inbox" />{!!home?.review && <span className="dot" />}</a>
      </div>
    </header>
  );
}

// Gradient hub header for a working page: hub name, page title, and the hub's dashboard tabs plus this page.
export function QBanner({ title, sub }: { title: string; sub?: string }) {
  const loc = useLocation();
  const M = menu();
  const k = M.hubOf(loc.pathname, loc.search) || 'tools';
  const h = M.HUBS[k];
  if (!h) return null;
  return (
    <div className="hh no-print" style={cssVar({ '--g': h.g, '--c': h.c })}>
      <div className="row1">
        <div className="ico"><Ic k={h.i} /></div>
        <div><div className="crumb">TRAGS QA/QC · {h.t}</div><h1>{title}</h1><p>{sub || h.d}</p></div>
      </div>
      <nav className="tabs">
        <span className="on"><Ic k="table" />{title}</span>
        {(h.tabs || []).map((t) => <a key={t[0]} href={`${QMS}${k}/${t[0]}`}><Ic k={t[2]} />{t[1]}</a>)}
      </nav>
    </div>
  );
}

// Page titles for the banner, from the menu (registers and working pages) or the fallback list.
const TITLES: Record<string, string> = { '/password': 'Change password', '/admin': 'Admin panel', '/ingest': 'Upload & AI extraction', '/qr': 'Quick-raise QR posters' };
export function usePageTitle(regName: (code: string) => string): { title: string; sub?: string } {
  const loc = useLocation();
  const M = menu();
  const m = loc.pathname.match(/^\/r\/([A-Z]+)/);
  if (m) return { title: regName(m[1]), sub: 'Register · add, edit, filter and export records. Exact duplicates are highlighted; red cells need review.' };
  for (const h of Object.values(M.HUBS)) {
    if (h.href === loc.pathname) return { title: h.t, sub: h.d };
    const p = (h.pages || []).find((x) => x[1] === loc.pathname + loc.search) || (h.pages || []).find((x) => x[1].split('?')[0] === loc.pathname);
    if (p) return { title: p[0].replace(/^./, (c) => c.toUpperCase()) };
  }
  return { title: TITLES[loc.pathname] || 'QA/QC platform' };
}

// Keeps the floating AI button from covering the last rows: it shrinks to a round button while the page scrolls.
export function useFabShrink() {
  const t = useRef<number | undefined>(undefined);
  useEffect(() => {
    const on = () => { document.body.classList.add('scrolling'); window.clearTimeout(t.current); t.current = window.setTimeout(() => document.body.classList.remove('scrolling'), 900); };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
}

// A page that fails to render shows a message inside the shell instead of blanking the whole platform.
export class PageGuard extends Component<{ children: React.ReactNode; k: string }, { err: string | null }> {
  state = { err: null as string | null };
  static getDerivedStateFromError(e: unknown) { return { err: e instanceof Error ? e.message : String(e) }; }
  componentDidUpdate(prev: { k: string }) { if (prev.k !== this.props.k && this.state.err) this.setState({ err: null }); }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="card" role="alert" style={{ maxWidth: 680 }}>
        <h2>This page could not be shown</h2>
        <p className="muted">Something in the data stopped the page from loading. The rest of the platform still works.</p>
        <p className="small muted">Details: {this.state.err}</p>
        <button className="primary" onClick={() => window.location.reload()}>Reload the page</button>
      </div>
    );
  }
}
