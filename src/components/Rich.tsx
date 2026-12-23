// Tiles, cards, filter bars and lists of the working pages in the look of the dashboards: the same classes and colours as
// public/qms/app.js and style.css. Everything inside <Rich> takes the dashboard style sheet.
import type { CSSProperties, ReactNode } from 'react';
import { Ic } from './QShell';

const G = {
  blue: ['#1565d8', 'linear-gradient(135deg,#1565d8,#3b82f6)'], indigo: ['#4f46e5', 'linear-gradient(135deg,#4338ca,#6366f1)'], violet: ['#7c3aed', 'linear-gradient(135deg,#6d28d9,#a855f7)'],
  orange: ['#ea580c', 'linear-gradient(135deg,#c2410c,#f97316)'], red: ['#ef4444', 'linear-gradient(135deg,#dc2626,#f87171)'], green: ['#16a34a', 'linear-gradient(135deg,#15803d,#22c55e)'],
  teal: ['#0d9488', 'linear-gradient(135deg,#0f766e,#14b8a6)'], amber: ['#d97706', 'linear-gradient(135deg,#b45309,#f59e0b)'], pink: ['#db2777', 'linear-gradient(135deg,#be185d,#ec4899)'],
  cyan: ['#0891b2', 'linear-gradient(135deg,#0e7490,#22d3ee)'], navy: ['#0b1f4d', 'linear-gradient(135deg,#061433,#1e3a8a)'], slate: ['#475569', 'linear-gradient(135deg,#334155,#64748b)'],
} as const;
export type Hue = keyof typeof G;
export const hue = (g: Hue) => G[g][0];
const vars = (g: Hue, i = 0) => ({ '--g': G[g][1], '--c': G[g][0], animationDelay: `${i * 45}ms` }) as CSSProperties;
const n = (v: number | string) => (typeof v === 'number' ? v.toLocaleString('en-US') : v);

// Two elements: the rules of the dashboard sheet reach what stands inside .qdash, so .qrich is inside it.
export const Rich = ({ children }: { children: ReactNode }) => <div className="qdash"><div className="qrich">{children}</div></div>;

/** Large tile. With onClick it is a filter button that shows whether it is chosen. */
export function Tile({ t, v, s, i, g, at = 0, st, bar, on, onClick }: { t: string; v: number | string; s?: ReactNode; i: string; g: Hue; at?: number; st?: string; bar?: number; on?: boolean; onClick?: () => void }) {
  const body = <>{st && <span className="st">{st}</span>}<span className="t"><Ic k={i} />{t}</span><span className="v">{n(v)}</span>{bar !== undefined && <span className="bar"><b style={{ width: `${Math.min(100, Math.max(bar * 100, 1))}%` }} /></span>}<span className="s">{s}</span></>;
  return onClick ? <button type="button" className="kt" style={vars(g, at)} aria-pressed={!!on} onClick={onClick}>{body}</button> : <div className="kt" style={vars(g, at)}>{body}</div>;
}
/** Small tile: name above a large number. */
export const Mini = ({ t, v, g, at = 0, on, onClick }: { t: string; v: number; g: Hue; at?: number; on: boolean; onClick: () => void }) =>
  <button type="button" className="mx" style={vars(g, at)} aria-pressed={on} onClick={onClick}><span>{t}</span><b>{n(v)}</b></button>;

export const Card = ({ t, sub, c = '#1565d8', cls = 'c12', children, note }: { t: string; sub?: ReactNode; c?: string; cls?: string; children: ReactNode; note?: ReactNode }) =>
  <section className={`card ${cls}`} style={{ '--c': c } as CSSProperties}><h3><span className="b" />{t}{sub !== undefined && <small>{sub}</small>}</h3>{children}{note && <p className="note">{note}</p>}</section>;

export function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <div className="seg" role="group" aria-label={label}>{options.map(([k, l]) => <button key={k} type="button" className={k === value ? 'on' : ''} aria-pressed={k === value} onClick={() => onChange(k)}>{l}</button>)}</div>;
}
/** One line of a list: a number or a day at the left, a coloured word at the right. */
export function Li({ to, c, top, bot, t, s, m, r }: { to?: string | null; c: string; top?: ReactNode; bot?: ReactNode; t: ReactNode; s?: ReactNode; m?: ReactNode; r?: ReactNode }) {
  return <a className="li" href={to || undefined} style={{ '--c': c } as CSSProperties}>{top !== undefined && <span className="dt">{top}<small>{bot}</small></span>}<span className="x"><b>{t}</b>{s && <span className="cl">{s}</span>}{m && <span className="m">{m}</span>}</span>{r && <span className="r">{r}</span>}</a>;
}
export const Pill = ({ c, children }: { c: string; children: ReactNode }) => <span className="pill" style={{ background: c }}>{children}</span>;

/** Ring with its parts named beside it. */
export function Donut({ parts, sub }: { parts: { n: string; v: number; c: string }[]; sub: string }) {
  const list = parts.filter((p) => p.v > 0), all = list.reduce((a, p) => a + p.v, 0), R = 62, C = 2 * Math.PI * R;
  let from = 0;
  return (
    <div className="donut">
      <svg className="ch" viewBox="-85 -85 170 170" role="img" aria-label={list.map((p) => `${p.n}: ${p.v}`).join(', ') || 'Nothing to show'}>
        <circle r={R} fill="none" stroke="#eef2f8" strokeWidth="24" />
        {list.map((p) => { const len = (p.v / all) * C, off = -from; from += len; return <circle key={p.n} r={R} fill="none" stroke={p.c} strokeWidth="24" strokeDasharray={`${len.toFixed(2)} ${C}`} strokeDashoffset={off.toFixed(2)} transform="rotate(-90)" className="sl"><title>{`${p.n}: ${p.v}`}</title></circle>; })}
        <text textAnchor="middle" y="4" style={{ font: '800 24px var(--h)', fill: '#14254d' }}>{n(all)}</text><text textAnchor="middle" y="22" style={{ font: '600 11px var(--f)', fill: '#5a6b8c' }}>{sub}</text>
      </svg>
      <div className="leg">{list.map((p) => <span key={p.n} style={{ '--c': p.c } as CSSProperties}><span><i />{p.n}</span><b>{n(p.v)}</b></span>)}</div>
    </div>
  );
}
/** Bars with names, longest first. */
export function Bars({ rows, c }: { rows: { n: string; v: number }[]; c: string }) {
  const top = Math.max(1, ...rows.map((r) => r.v));
  return <div className="hbars" style={{ '--c': c } as CSSProperties}>{rows.map((r) => <div key={r.n}><span title={r.n}>{r.n}</span><i><b style={{ width: `${(r.v / top) * 100}%` }} /></i><em>{n(r.v)}</em></div>)}</div>;
}
/** Shade of a table cell by its share of the largest value. */
export const heat = (v: number, top: number, rgb: string): CSSProperties => (v ? { background: `rgba(${rgb},${(0.08 + (0.8 * v) / top).toFixed(2)})`, color: v / top > 0.55 ? '#fff' : '#14254d', fontWeight: 700 } : {});
