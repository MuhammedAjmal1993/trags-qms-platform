import { useEffect, useId, useRef, useState, type KeyboardEvent as RKeyboardEvent, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';
import type { Column } from '../../shared/registers';
import { fmtDate } from '../../shared/logic';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Shared dialog behaviour: Escape closes, focus moves into the dialog, Tab stays inside it,
// and focus returns to the control that opened it.
const dialogStack: object[] = [];
function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const me = {};
    dialogStack.push(me);
    const prev = document.activeElement as HTMLElement | null;
    const box = ref.current;
    if (box && !box.contains(document.activeElement)) (box.querySelector<HTMLElement>('[autofocus]') || box).focus({ preventScroll: true });
    const k = (e: KeyboardEvent) => {
      if (dialogStack[dialogStack.length - 1] !== me) return; // only the top-most dialog reacts
      if (e.key === 'Escape') { close.current(); return; }
      if (e.key !== 'Tab' || !box) return;
      const f = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', k);
    const body = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', k);
      dialogStack.splice(dialogStack.indexOf(me), 1);
      document.body.style.overflow = body;
      if (prev && document.contains(prev)) prev.focus({ preventScroll: true });
    };
  }, []);
  return ref;
}

export function Drawer({ title, onClose, children, footer, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useDialog(onClose);
  const id = useId();
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className="drawer" role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} style={wide ? { width: 'min(1200px,100%)' } : undefined}>
        <div className="dhead"><h2 id={id} style={{ margin: 0 }}>{title}</h2><button className="ghost icon" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <div className="dbody">{children}</div>
        {footer && <div className="dfoot">{footer}</div>}
      </div>
    </div>
  );
}

export function Modal({ title, onClose, children, footer }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useDialog(onClose);
  const id = useId();
  return (
    <div className="overlay center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className="modal" role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}>
        <div className="dhead"><h2 id={id} style={{ margin: 0 }}>{title}</h2><button className="ghost icon" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <div className="dbody">{children}</div>
        {footer && <div className="dfoot">{footer}</div>}
      </div>
    </div>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) { return <span className="spinner" role="status" aria-label={label} />; }

// Shown when a page's data could not be loaded, instead of an endless loader.
export function ErrorState({ message, onRetry, action }: { message: string; onRetry?: () => void; action?: ReactNode }) {
  return (
    <div className="card state-card" role="alert">
      <div className="state-ic"><AlertTriangle size={22} /></div>
      <b>Could not load this page</b>
      <div className="muted">{message || 'The server did not respond. Check your connection and try again.'}</div>
      <div className="row" style={{ justifyContent: 'center', marginTop: 6 }}>
        {onRetry && <button className="primary" onClick={onRetry}><RotateCcw size={15} /> Try again</button>}
        {action}
      </div>
    </div>
  );
}

// Keyboard support for clickable non-button elements (rows, cards).
export const pressable = (fn?: () => void) => fn ? {
  role: 'button' as const, tabIndex: 0, onClick: fn,
  onKeyDown: (e: RKeyboardEvent) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); fn(); } },
} : {};

export function statusChip(s: unknown) {
  const v = String(s ?? '');
  if (!v) return null;
  const l = v.toLowerCase();
  const cls = /closed|conducted|approved|accepted|completed|implemented|active/.test(l) ? 'closed' : /open|ongoing|planned|notified|due|scheduled/.test(l) ? 'open' : /reject|cancel|overdue|expired/.test(l) ? 'red' : '';
  return <span className={`chip ${cls}`}>{v}</span>;
}

export function fmtValue(col: Column | undefined, v: unknown): string {
  if (v === null || v === undefined || v === '') return '';
  if (!col) return String(v);
  if (col.type === 'date' || (col.type === 'computed' && /^add_days/.test(col.compute || ''))) return fmtDate(String(v)) || String(v);
  if (col.type === 'computed' && /^ratio/.test(col.compute || '')) return typeof v === 'number' ? (v * 100).toFixed(2) + '%' : String(v);
  if (col.type === 'percent') return typeof v === 'number' ? (v <= 1 ? (v * 100).toFixed(1) : v.toFixed(1)) + '%' : String(v);
  if (col.type === 'number' && typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(2);
  return String(v);
}

export function pct(v: number | null | undefined, d = 1) { return v === null || v === undefined || isNaN(v) ? '–' : (v * 100).toFixed(d) + '%'; }

export function FileDrop({ onFiles, accept, multiple = true, children, capture }: { onFiles: (f: File[]) => void; accept?: string; multiple?: boolean; children?: ReactNode; capture?: boolean }) {
  const [over, setOver] = useState(false);
  const inp = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);
  return (
    <div className={`drop ${over ? 'over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = [...e.dataTransfer.files]; if (f.length) onFiles(multiple ? f : f.slice(0, 1)); }}>
      {children || <div><b>Drag and drop files here</b><div className="muted small">Excel registers, PDF reports, scans, photos, Word documents</div></div>}
      <div className="row" style={{ justifyContent: 'center', marginTop: 12 }}>
        <button type="button" className="primary" onClick={() => inp.current?.click()}>Upload file</button>
        {capture !== false && <button type="button" onClick={() => cam.current?.click()}>Scan with camera</button>}
      </div>
      <input ref={inp} type="file" hidden accept={accept} multiple={multiple} onChange={(e) => { const f = [...(e.target.files || [])]; e.target.value = ''; if (f.length) onFiles(f); }} />
      <input ref={cam} type="file" hidden accept="image/*" capture="environment" onChange={(e) => { const f = [...(e.target.files || [])]; e.target.value = ''; if (f.length) onFiles(f); }} />
    </div>
  );
}

export function Confirm({ text, onYes, onNo, yes = 'Confirm', danger }: { text: ReactNode; onYes: () => void; onNo: () => void; yes?: string; danger?: boolean }) {
  return (
    <Modal title="Confirm" onClose={onNo} footer={<><button onClick={onNo}>Cancel</button><button className={danger ? 'danger' : 'primary'} onClick={onYes}>{yes}</button></>}>
      <div>{text}</div>
    </Modal>
  );
}

export function useDebounced<T>(v: T, ms = 250): T {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

// Animated number: counts up from 0 to the target when it first appears.
export function CountUp({ value, ms = 900, fmt }: { value: number | null | undefined; ms?: number; fmt?: (n: number) => string }) {
  const [n, setN] = useState(0);
  const target = Number(value ?? 0);
  useEffect(() => {
    if (!isFinite(target)) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setN(target); return; }
    let raf = 0; const t0 = performance.now(); const from = 0;
    const step = (t: number) => { const p = Math.min(1, (t - t0) / ms); const e = 1 - Math.pow(1 - p, 3); setN(from + (target - from) * e); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  if (value === null || value === undefined || !isFinite(target)) return <>–</>;
  return <>{fmt ? fmt(n) : Math.round(n).toLocaleString()}</>;
}

// ---------- Scorecard: the one KPI tile used everywhere (Looker Studio scorecard pattern) ----------
// Small label on top, large value in the middle, optional subtext / target / comparison below.
// Tone is semantic only: 'warn' (amber), 'crit' (red), 'done' (blue-grey, completed/closed), otherwise neutral blue.
export type Tone = 'neutral' | 'warn' | 'crit' | 'done' | 'ok';
const TONE: Record<string, Tone> = { red: 'crit', pink: 'crit', amber: 'warn', grey: 'done', green: 'ok', blue: 'neutral', violet: 'neutral', teal: 'neutral' };
export const toTone = (t?: string): Tone => (t && (TONE[t] || (['neutral', 'warn', 'crit', 'done', 'ok'].includes(t) ? t as Tone : 'neutral'))) || 'neutral';

export function Scorecard({ label, value, sub, tone, onClick, bar, target, alert }: {
  label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: string; onClick?: () => void;
  /** 0..1 progress bar under the value */ bar?: number | null;
  /** Target line, e.g. { text: 'Target ≥ 90%', met: true, mark: 0.9 } */ target?: { text: string; met: boolean | null; mark?: number };
  /** Small red dot for items that need attention */ alert?: boolean;
}) {
  const t = toTone(tone);
  const body = (
    <>
      <span className="sc-l">{label}{alert && <i className="sc-dot" aria-label="Needs attention" />}</span>
      <span className="sc-v">{value ?? '–'}</span>
      {(bar !== undefined && bar !== null) && (
        <span className="sc-bar" aria-hidden><i style={{ width: `${Math.max(0, Math.min(100, bar * 100))}%` }} />{target?.mark !== undefined && <b style={{ left: `${Math.min(100, target.mark * 100)}%` }} />}</span>
      )}
      {target && <span className={`sc-t ${target.met === null ? '' : target.met ? 'met' : 'miss'}`}>{target.text}{target.met !== null && <em>{target.met ? 'On target' : 'Below target'}</em>}</span>}
      {sub && <span className="sc-s">{sub}</span>}
    </>
  );
  return onClick
    ? <button type="button" className={`sc ${t} clickable`} onClick={onClick}>{body}</button>
    : <div className={`sc ${t}`}>{body}</div>;
}

// Older call sites: both render the standard Scorecard so every tile looks the same.
export function Kpi({ l, v, s, tone, onClick, bar }: { l: string; v: ReactNode; s?: ReactNode; tone?: string; icon?: ReactNode; onClick?: () => void; bar?: number | null }) {
  return <Scorecard label={l} value={v} sub={s} tone={tone} onClick={onClick} bar={bar} />;
}
export function Stat({ n, t, d, tone, onClick, pulse }: { n: ReactNode; t: string; d?: ReactNode; tone: string; icon?: ReactNode; onClick?: () => void; pulse?: boolean }) {
  return <Scorecard label={t} value={n} sub={d} tone={tone} onClick={onClick} alert={pulse} />;
}
// ---------- Year selection: current year by default, 2020 onward on request ----------
export const CURRENT_YEAR = new Date().getFullYear();
export const FIRST_YEAR = 2020;
export const YEARS = Array.from({ length: CURRENT_YEAR - FIRST_YEAR + 1 }, (_, i) => String(CURRENT_YEAR - i));
/** Records dated before the current year are treated as completed / closed for display. */
export const isPastYear = (date: unknown) => typeof date === 'string' && /^\d{4}/.test(date) && Number(date.slice(0, 4)) < CURRENT_YEAR;

export function YearChips({ value, onChange, all, from = FIRST_YEAR }: { value: string; onChange: (y: string) => void; all?: boolean; from?: number }) {
  // Newest year first. A new year gets its tab by itself on 1 January. "All years" is a separate choice, loaded only on request.
  return (
    <div className="yearbar" role="group" aria-label="Year">
      <div className="years">
        {[...YEARS].map(Number).filter((y) => y >= from).sort((a, b) => b - a).map(String).map((y) => <button key={y} type="button" aria-pressed={value === y} onClick={() => onChange(y)}>{y}{Number(y) === CURRENT_YEAR && <small>current</small>}</button>)}
      </div>
      {all && <button type="button" className="allyears" aria-pressed={value === ''} onClick={() => onChange('')}>All years</button>}
    </div>
  );
}

/** Filters remembered for this browser session (a new visit starts at the current year again). */
export function useRemembered<T>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => { try { const s = sessionStorage.getItem(key); return s ? { ...(initial as any), ...JSON.parse(s) } : initial; } catch { return initial; } });
  const set = (n: T) => { setV(n); try { sessionStorage.setItem(key, JSON.stringify(n)); } catch { /* storage unavailable */ } };
  return [v, set];
}

export function ScoreRow({ children, label }: { children: ReactNode; label?: string }) {
  return label ? <section className="sc-band" aria-label={label}><h3 className="sc-band-l">{label}</h3><div className="sc-row">{children}</div></section> : <div className="sc-row">{children}</div>;
}

export function Skeleton({ h = 120, n = 1 }: { h?: number; n?: number }) {
  return <>{Array.from({ length: n }).map((_, i) => <div key={i} className="skel" style={{ height: h, marginBottom: 12 }} />)}</>;
}

export function PageSkeleton() {
  return (
    <div className="page">
      <div className="skel" style={{ height: 34, width: 280, marginBottom: 16 }} />
      <div className="sc-row">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="skel" style={{ height: 112 }} />)}</div>
      <div className="cards wide">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skel" style={{ height: 290 }} />)}</div>
    </div>
  );
}
