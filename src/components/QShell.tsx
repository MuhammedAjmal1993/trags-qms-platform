// The one shell of the platform: sidebar, top bar and gradient hub header around dashboards, registers and working
// pages. Menu, hub colours and icons come from /qms/menu.js (window.QMENU / window.QICONS), shared with the dashboards.
import { Component, Fragment, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { go as goTo, goBack, useBack } from '../lib/motion';
import { useApp } from '../ctx';
import { api, clearCache, useSWR } from '../api';
import { openAssistant } from './Assistant';
import { AddButton } from './BottomBar';
import { InstallHint } from './Install';

type Hub = { t: string; c: string; g: string; i: string; m?: string; d: string; href?: string; also?: string[]; tabs?: [string, string, string, string?][]; regs?: [string, string, string][]; pages?: [string, string, string, string, string?][] };
type Menu = { HUBS: Record<string, Hub>; NAV: [string, string[]][]; TINT: Record<string, string>; MOVED: Record<string, string>; RELATED: Record<string, string>; formatHit: (f: object, q: string) => boolean; tabsOf: (h: Hub, can: (m: string) => boolean) => [string, string, string, string?][]; shows: (h: Hub, can: (m: string) => boolean) => boolean; hubOf: (path: string, search?: string) => string | null; pageAt: (pages: Hub['pages'], path: string, search?: string) => string | null };
declare global { interface Window { QMENU?: Menu; QICONS?: Record<string, string> } }

const FALLBACK: Menu = { HUBS: {}, NAV: [], TINT: {}, MOVED: {}, RELATED: {}, tabsOf: (h) => h.tabs || [], shows: () => true, hubOf: () => null, formatHit: () => true, pageAt: () => null };
export const menu = (): Menu => window.QMENU || FALLBACK;
const QMS = '/app/';
const tint = (c: string) => menu().TINT[c] || c;
const cssVar = (v: Record<string, string>) => v as React.CSSProperties;

export function Ic({ k, size }: { k: string; size?: number }) {
  const P = window.QICONS || {};
  return <svg className="qi" viewBox="0 0 24 24" aria-hidden="true" style={size ? { width: size, height: size } : undefined}><path d={P[k] || P.grid || ''} /></svg>;
}

function Go({ to, className, style, children, title }: { to: string; className?: string; style?: React.CSSProperties; children: React.ReactNode; title?: string }) {
  return <a href={to} className={className} style={style} title={title}>{children}</a>;
}

export function QSide({ onNavigate }: { onNavigate: () => void }) {
  const { can, registers, user, refresh } = useApp();
  const loc = useLocation();
  const nav = useNavigate();
  const { data: home } = useSWR<any>('/api/stats/home');
  const M = menu();
  // One entry for all registers: the register itself is chosen in the main area.
  const dash = loc.pathname.match(/^\/app(?:\/([^/]*)(?:\/([^/]*))?)?/);
  const hub = dash ? (dash[1] === 'upload' ? 'tools' : dash[1] || 'home') : /^\/r(egisters)?(\/|$)/.test(loc.pathname) ? 'registers' : M.hubOf(loc.pathname, loc.search);
  const tab = dash?.[2] || (loc.pathname === '/review' ? 'review' : null);
  const ok = (m?: string) => !m || can(m);
  const logout = async () => { await api.post('/api/auth/logout'); clearCache(); await refresh(); nav('/'); window.location.replace('/'); };
  const initials = (user?.name || '?').split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
  return (
    <aside className="qside" aria-label="Platform sections" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) onNavigate(); }}>
      <a className="qbrand" href={QMS + 'home'}><span className="lbadge"><img src="/brand/trags-logo.png" alt="TRAGS" style={{ height: 28 }} /></span><span>QA/QC<small>Quality platform</small></span></a>
      <nav>
        {M.NAV.map(([label, keys]) => {
          const ks = keys.filter((k) => M.HUBS[k] && (M.shows(M.HUBS[k], can) || k === 'tools'));
          if (!ks.length) return null;
          return (
            <Fragment key={label}>
              <h6>{label}</h6>
              {ks.map((k) => {
                const h = M.HUBS[k];
                const open = hub === k;
                const c = tint(h.c);
                const pages = (h.pages || []).filter((p) => ok(p[3]));
                const pend = k === 'audit' && home?.review ? <small title="Submissions waiting for review">{home.review}</small> : k === 'registers' ? <small>{registers.length}</small> : null;
                const tabs = M.tabsOf(h, can), first = tabs[0]?.[0];
                return (
                  <Fragment key={k}>
                    <Go to={h.href || (h.m && !can(h.m) && !tabs.length && pages[0]?.[1]) || QMS + k} className={open ? 'on' : ''} style={cssVar({ '--c': h.c === '#334155' || h.c === '#475569' ? '#94a3b8' : h.c })}><span className="d" style={cssVar({ '--c': c })}><Ic k={h.i} /></span>{h.t}{pend}</Go>
                    {open && tabs.map((t) => <a key={t[0]} className={`sub ${(tab || (dash ? first : null)) === t[0] ? 'on' : ''}`} href={`${QMS}${k}/${t[0]}`} style={cssVar({ '--c': c })}>{t[1]}</a>)}
                    {open && !!pages.length && k !== 'home' && <div className="subh">Working pages</div>}
                    {open && pages.map((p) => <Go key={p[1]} to={p[1]} className={`sub ${M.pageAt(pages, loc.pathname, loc.search) === p[1] ? 'on' : ''}`} style={cssVar({ '--c': c })}>{p[0]}</Go>)}
                  </Fragment>
                );
              })}
            </Fragment>
          );
        })}
        <a href="/" style={cssVar({ '--c': '#fff' })}><span className="d"><Ic k="globe" /></span>Public site</a>
      </nav>
      <InstallHint />
      <div className="me">
        <div className="av" aria-hidden>{initials}</div>
        <div><b>{user?.name}</b><span>{user?.role}</span>
          <span className="acts"><Link to="/password">Password</Link> · <button type="button" onClick={logout}>Sign out</button></span></div>
      </div>
    </aside>
  );
}

export function QTop({ onMenu, title }: { onMenu: () => void; title: string }) {
  const back = useBack(title);
  const [q, setQ] = useState('');
  const { data: home } = useSWR<any>('/api/stats/home');
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const v = q.trim();
    if (!v) return;
    setQ('');
    if (/^\d{7}$/.test(v)) goTo(`${QMS}wo/${v}`); else openAssistant(v);
  };
  return (
    <header className="qtop no-print">
      <button className="ibtn qmenu" onClick={onMenu} aria-label="Open menu"><Ic k="menu" /></button>
      <button className="qback" type="button" onClick={goBack} disabled={!back} title={back ? `Back to ${back}` : 'This is the first page of your visit'} aria-label={back ? `Back to ${back}` : 'Back'}>
        <Ic k="back" size={18} /><span>{back || 'Back'}</span>
      </button>
      <form className="sb" role="search" onSubmit={go}>
        <Ic k="search" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask anything: open NCRs at Fabshop, who verifies a closed NCR…" aria-label="Search the QMS by meaning, or type a 7-digit WON" />
        <kbd>Enter</kbd>
      </form>
      <div className="r">
        <AddButton />
        <button className="btn sm ai-ask" type="button" onClick={() => openAssistant(q.trim() || undefined)}><Ic k="spark" size={15} /> Ask AI</button>
        <a className="btn sm ghost hide-sm" href="/raise" target="_blank" rel="noreferrer"><Ic k="cam" size={15} /> Quick raise</a>
        <a className="ibtn" href={QMS + 'audit/review'} title="Review queue" aria-label="Review queue"><Ic k="inbox" />{!!home?.review && <span className="dot" />}</a>
      </div>
    </header>
  );
}

// Register groups for the tabs in the main area: the hubs that own registers, with only the registers this user may open.
export function useRegisterGroups() {
  const { registers, can } = useApp();
  const M = menu();
  const names = new Map(registers.map((r) => [r.code, r]));
  const seen = new Set<string>();
  const groups = Object.entries(M.HUBS).filter(([, h]) => h.regs?.length).map(([k, h]) => ({
    k, h, regs: (h.regs || []).filter((r) => names.has(r[0]) && can(r[2])).map((r) => { seen.add(r[0]); return { code: r[0], label: r[1], count: names.get(r[0])!.count, name: names.get(r[0])!.name }; }),
  })).filter((g) => g.regs.length);
  const rest = registers.filter((r) => !seen.has(r.code)).map((r) => ({ code: r.code, label: r.name.replace(/^\d+\s+/, ''), count: r.count, name: r.name }));
  if (rest.length) groups.push({ k: 'other', h: { ...M.HUBS.registers, t: 'Other registers' }, regs: rest });
  return groups;
}

// Gradient hub header. Working pages show the dashboards of their hub; registers show the other registers, so moving
// from one register to the next happens here in the main area.
export function QBanner({ title, sub }: { title: string; sub?: string }) {
  const loc = useLocation();
  const { can } = useApp();
  const M = menu();
  const groups = useRegisterGroups();
  const strip = useRef<HTMLElement>(null);
  const code = loc.pathname.match(/^\/r\/([A-Z0-9]+)/)?.[1];
  const own = code ? groups.find((g) => g.regs.some((r) => r.code === code)) : undefined;
  const [pick, setPick] = useState<string | null>(null);
  useEffect(() => { setPick(null); }, [code]);
  useEffect(() => {
    const go = () => { const el = strip.current, on = el?.querySelector<HTMLElement>('.on'); if (el && on) el.scrollTo({ left: on.offsetLeft - el.clientWidth / 2 + on.offsetWidth / 2 }); };
    // Once more when the web font has loaded: the names are wider then.
    let live = true; go(); document.fonts?.ready.then(() => { if (live) go(); }); return () => { live = false; };
  }, [code, pick, loc.pathname, loc.search]);
  const k = code ? own?.k || 'registers' : loc.pathname === '/registers' ? 'registers' : M.hubOf(loc.pathname, loc.search) || 'tools';
  const h = own?.h || M.HUBS[k];
  if (!h) return null;
  const cur = groups.find((g) => g.k === (pick || own?.k));
  const tabs = !code && k !== 'registers' ? M.tabsOf(h, can) : [];
  const pages = !code ? (h.pages || []).filter((p) => !p[1].startsWith('/app/') && (!p[3] || can(p[3]))) : [];
  const at = M.pageAt(pages, loc.pathname, loc.search);
  const known = tabs.some((t) => loc.pathname === '/review' && t[0] === 'review') || !!at || k === 'registers' || h.href === loc.pathname;
  return (
    <div className="hh no-print" style={cssVar({ '--g': h.g, '--c': h.c })}>
      <div className="row1">
        <div className="ico"><Ic k={h.i} /></div>
        <div className="grow"><div className="crumb">{code ? <><a href="/registers">Registers</a> · {h.t}</> : <>TRAGS QA/QC · {h.t}</>}</div><h1>{title}</h1><p>{sub || h.d}</p></div>
      </div>
      {code && <div className="reggroups" role="group" aria-label="Register groups">
        <a className="all" href="/registers"><Ic k="grid" size={14} />All registers</a>
        {groups.map((g) => <button key={g.k} type="button" className={g.k === cur?.k ? 'on' : ''} aria-pressed={g.k === cur?.k} onClick={() => setPick(g.k)}>{g.h.t}</button>)}
      </div>}
      {(code || tabs.length + pages.length > 0) ? <nav className="tabs" ref={strip} aria-label={code ? 'Registers in this group' : 'Pages in this section'}>
        {code && cur?.regs.map((r) => <a key={r.code} href={`/r/${r.code}`} className={r.code === code ? 'on' : ''} aria-current={r.code === code ? 'page' : undefined}>{r.label}<small>{r.count.toLocaleString()}</small></a>)}
        {!code && !known && <span className="on">{title}</span>}
        {k === 'home' && can('dashboard') && <a href={`${QMS}home`}><Ic k="home" />{h.t}</a>}
        {tabs.map((t) => <a key={t[0]} href={`${QMS}${k}/${t[0]}`} className={loc.pathname === '/review' && t[0] === 'review' ? 'on' : ''}><Ic k={t[2]} />{t[1]}</a>)}
        {pages.map((p) => <a key={p[1]} href={p[1]} className={p[1] === at ? 'on' : ''} aria-current={p[1] === at ? 'page' : undefined}><Ic k={p[2]} />{p[0]}</a>)}
      </nav> : <div style={{ height: 22 }} />}
    </div>
  );
}

// Page titles for the banner, from the menu (registers and working pages) or the fallback list.
const TITLES: Record<string, string> = { '/review': 'Review queue', '/password': 'Change password', '/admin': 'Admin panel', '/ingest': 'Upload & AI extraction', '/qr': 'Quick-raise QR posters' };
export function usePageTitle(regName: (code: string) => string): { title: string; sub?: string } {
  const loc = useLocation(), { can } = useApp();
  // A document without a usable number is opened by its id: the banner then shows its name.
  const docId = loc.pathname.match(/^\/doc\/(\d+)$/)?.[1], { data: docs } = useSWR<any[]>(docId && can('documents') ? '/api/documents' : null);
  const M = menu();
  const d = loc.pathname.match(/^\/app(?:\/([^/]*)(?:\/([^/]*))?)?/);
  if (d) {
    const hub = M.HUBS[d[1] || 'home'] || M.HUBS.home;
    if (d[1] === 'wo' && d[2]) return { title: `Work order ${decodeURIComponent(d[2])}` };
    if (d[1] === 'upload') return { title: 'Upload center' };
    return { title: hub?.tabs?.find((t) => t[0] === d[2])?.[1] || hub?.tabs?.[0]?.[1] || hub?.t || 'QA/QC platform' };
  }
  const m = loc.pathname.match(/^\/r\/([A-Z0-9]+)/);
  if (m) return { title: regName(m[1]), sub: 'Register · add, edit, filter and export records. Exact duplicates are highlighted; red cells need review.' };
  if (loc.pathname.startsWith('/doc/')) return { title: docId ? docs?.find((d) => String(d.id) === docId)?.title || 'Document' : decodeURIComponent(loc.pathname.slice(5)), sub: 'Controlled copy from the document library.' };
  if (loc.pathname.startsWith('/formats')) return { title: 'Format library and digital forms', sub: 'Level 4 formats of the QMS: fill a form on screen, save it and download the TRAGS file.' };
  for (const h of Object.values(M.HUBS)) {
    if (h.href === loc.pathname) return { title: h.t, sub: h.d };
    const p = (h.pages || []).find((x) => x[1] === loc.pathname + loc.search) || (h.pages || []).find((x) => x[1].split('?')[0] === loc.pathname);
    if (p) return { title: p[0].replace(/^./, (c) => c.toUpperCase()), sub: p[4] };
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
