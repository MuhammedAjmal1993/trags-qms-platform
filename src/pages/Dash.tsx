// Host for the dashboards (public/qms/app.js + pages.js). It stays mounted for the whole visit and is only hidden
// while a register or working page is open, so going back to a dashboard is instant and nothing reloads.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api, onWrite } from '../api';
import { useApp } from '../ctx';
import { go } from '../lib/motion';
import { openAssistant } from '../components/Assistant';
import 'virtual:qdash.css';

type QDash = { show: (p: string) => void; hide: () => void; refresh: () => void; getF: () => unknown; setF: (f: unknown) => void };
declare global { interface Window { QDASH?: QDash; QGO?: (to: string) => void; QUSER?: unknown; QDATA?: unknown; QDATA_AT?: string; QX?: unknown; QREGC?: Record<string, number>; QPEND?: number; openAsk?: (q?: string) => void } }
// Top-level lists declared by the classic script site.js (certificates, news, photos), filled from the approved public content.
declare const CERTS: unknown[], NEWS: unknown[], PHOTOS: unknown[];

const VER = (document.querySelector('script[src*="/qms/menu.js"]') as HTMLScriptElement | null)?.src.split('?')[1] || '';
const script = (n: string) => new Promise<void>((ok, no) => { const s = document.createElement('script'); s.src = `/qms/${n}.js?${VER}`; s.async = false; s.onload = () => ok(); s.onerror = () => { s.remove(); no(new Error('The dashboards could not be loaded. Check the connection and try again.')); }; document.body.append(s); });
const NOT_IN_GALLERY = new Set([3, 4, 14, 15]);

async function loadData() {
  const j = await api.get('/api/hub/data');
  window.QDATA = j.data; window.QDATA_AT = j.at;
  window.QX = { forms: j.forms, itt: j.itt, teams: j.teams, iar: j.iar };
}
let boot: Promise<void> | null = null;
/** Loads the dashboard code and data once. Called early (idle) so the first dashboard opens at once. */
export function bootDash(): Promise<void> {
  if (!boot) boot = (async () => {
    const pub = api.get('/api/public/summary').catch(() => null);
    await Promise.all([loadData(), script('core').then(() => script('site'))]);
    const p = await Promise.race([pub, new Promise<null>((ok) => setTimeout(ok, 2500, null))]);
    const put = (a: unknown[], r: unknown[]) => { if (r.length) a.splice(0, a.length, ...r); };
    if (p) {
      put(CERTS, (p.certificates || []).map((c: any) => [c.name, c.family, c.body, String(c.site || '').replace(/^TRAGS\s*[–-]\s*/, ''), c.expiry]));
      put(NEWS, (p.news || []).map((n: any) => [n.title, n.date, n.category, n.location, n.summary]));
      put(PHOTOS, (p.photos || []).filter((x: any) => !NOT_IN_GALLERY.has(x.id) && x.type !== 'Infographic').map((x: any) => [x.id, x.caption, x.type]));
    }
    await script('app'); await script('pages'); await script('analysis');
  })().catch((e) => { boot = null; throw e; });
  return boot;
}

export default function Dash({ active, path }: { active: boolean; path: string }) {
  const { user, registers } = useApp();
  const loc = useLocation();
  const [ready, setReady] = useState(!!window.QDASH);
  const [err, setErr] = useState('');
  const stale = useRef(false);
  const key = useRef('');

  window.QUSER = user; window.QGO = go; window.openAsk = openAssistant;
  window.QREGC = Object.fromEntries(registers.map((r) => [r.code, r.count]));

  const start = useCallback(() => { setErr(''); bootDash().then(() => setReady(true)).catch((e) => setErr(e.status === 403 ? 'Your account does not include the dashboards. The registers you can use are under Registers.' : e.message || String(e))); }, []);
  useEffect(() => { if (active && !ready) start(); }, [active, ready, start]);
  // Records changed in this visit: refresh the figures the next time a dashboard is shown.
  useEffect(() => onWrite(() => { stale.current = true; }), []);

  useLayoutEffect(() => {
    if (!ready || !window.QDASH) return;
    const Q = window.QDASH;
    const save = () => { if (key.current) try { sessionStorage.setItem(`dash:${key.current}`, JSON.stringify(Q.getF())); } catch { /* storage unavailable */ } };
    save();
    if (!active) { key.current = ''; Q.hide(); return; }
    // Back and forward bring the filters of that visit back; tabs keep the current filters.
    let f: string | null = null; try { f = sessionStorage.getItem(`dash:${loc.key}`); } catch { /* storage unavailable */ }
    if (f) Q.setF(JSON.parse(f));
    key.current = loc.key;
    Q.show(path);
    if (stale.current) { stale.current = false; loadData().then(() => Q.refresh()).catch(() => { stale.current = true; }); }
  }, [ready, active, path, loc.key]);

  return (
    <div id="app" className={`qdash ${active ? '' : 'hide'}`} hidden={!active}>
      <div className="view" id="view" />
      {active && !ready && !err && <div className="view"><div className="skl big" /><div className="kgrid">{[1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="skl tile" />)}</div><p className="note" role="status">Loading the dashboards…</p></div>}
      {active && err && <div className="view"><div className="card" role="alert" style={{ maxWidth: 640 }}><h3>The dashboards are not available</h3><p>{err}</p><button className="btn sm" onClick={start}>Try again</button> <a className="btn sm ghost" href="/registers">Open the registers</a></div></div>}
      <div id="drawer" className="drawer hide" role="dialog" aria-label="Details" />
      <div id="lb" className="lightbox hide" role="dialog" aria-modal="true" />
      <div id="tip" className="tip" />
    </div>
  );
}
