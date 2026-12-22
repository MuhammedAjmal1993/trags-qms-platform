// Registers: one entry in the sidebar opens this page; every register opens from here in the main area.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../ctx';
import { prefetch, qs } from '../api';
import { Ic, useRegisterGroups } from '../components/QShell';
import { openingYear } from '../nav';

const RECENT = 'reg:recent';
export const recentRegisters = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT) || '[]'); } catch { return []; } };
export const touchRegister = (code: string) => { try { localStorage.setItem(RECENT, JSON.stringify([code, ...recentRegisters().filter((c) => c !== code)].slice(0, 5))); } catch { /* storage unavailable */ } };
/** Loads a register's definition and latest year before it is opened, so it appears at once. */
export const warmRegister = (code: string, year: string) => { prefetch(`/api/registers/${code}`); prefetch(`/api/records/${code}${qs({ year })}`); };

export function Registers() {
  const { registers } = useApp();
  const groups = useRegisterGroups();
  const [q, setQ] = useState('');
  const box = useRef<HTMLInputElement>(null);
  const hover = useRef(0);
  useEffect(() => { if (window.innerWidth > 900) box.current?.focus({ preventScroll: true }); }, []);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (t: string) => words.every((w) => t.toLowerCase().includes(w));
  const list = groups.map((g) => ({ ...g, regs: g.regs.filter((r) => hit(`${r.label} ${r.name} ${r.code} ${g.h.t}`)) })).filter((g) => g.regs.length);
  const flat = list.flatMap((g) => g.regs);
  const recent = useMemo(() => recentRegisters(), []);
  const all = groups.flatMap((g) => g.regs.map((r) => ({ ...r, h: g.h })));
  const rec = recent.map((c) => all.find((r) => r.code === c)).filter((r): r is (typeof all)[number] => !!r);
  const warm = (code: string) => ({
    onPointerEnter: () => { window.clearTimeout(hover.current); hover.current = window.setTimeout(() => warmRegister(code, openingYear(registers.find((r) => r.code === code), code)), 90); },
    onPointerLeave: () => window.clearTimeout(hover.current), onFocus: () => warmRegister(code, openingYear(registers.find((r) => r.code === code), code)),
  });
  return (
    <div className="regs">
      <form className="regsearch" role="search" onSubmit={(e) => { e.preventDefault(); if (flat[0]) (document.querySelector(`.regcard[href="/r/${flat[0].code}"]`) as HTMLElement | null)?.click(); }}>
        <Ic k="search" /><input ref={box} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a register: findings, RFI, welder, training…" aria-label="Find a register" />
        <span className="muted small">{q ? `${flat.length} found` : `${registers.length} registers · ${registers.reduce((s, r) => s + r.count, 0).toLocaleString()} records`}</span>
      </form>
      {!q && rec.length > 0 && <div className="regrecent"><span>Recently opened</span>{rec.map((r) => <a key={r.code} href={`/r/${r.code}`} style={{ '--c': r.h.c } as React.CSSProperties} {...warm(r.code)}>{r.label}</a>)}</div>}
      {list.map((g) => (
        <section key={g.k} className="reggroup" style={{ '--c': g.h.c, '--g': g.h.g } as React.CSSProperties}>
          <h2><span className="d"><Ic k={g.h.i} size={16} /></span>{g.h.t}</h2>
          <div className="regcards">
            {g.regs.map((r) => (
              <a key={r.code} className="regcard" href={`/r/${r.code}`} {...warm(r.code)}>
                <span className="no">{r.name.match(/^\d+/)?.[0] || r.code}</span>
                <span className="grow"><b>{r.label}</b><small>{r.count ? `${r.count.toLocaleString()} records` : 'No records yet'}</small></span>
                <Ic k="chev" size={18} />
              </a>
            ))}
          </div>
        </section>
      ))}
      {!list.length && <div className="card empty">No register matches “{q}”. <button className="sm" onClick={() => setQ('')}>Show all registers</button></div>}
    </div>
  );
}
