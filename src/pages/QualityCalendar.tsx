// Quality calendar: a month grid on the PC, a list on the phone.
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSWR } from '../api';
import { ErrorState, PageSkeleton } from '../components/ui';
import { Ic } from '../components/QShell';
import { Choice, TrackBar, isTrack, useTrack } from '../components/Track';
import { CAL_LABEL, type CalItem, type CalKind } from '../../shared/calendar';
import { today as qatarDay } from '../../shared/logic';

const COLOR: Record<CalKind, string> = { audit: '#4f46e5', training: '#0369a1', event: '#be185d', mrm: '#6d28d9', action: '#b45f06', certificate: '#0e7490', dnv: '#0f766e', document: '#475569', update: '#1565d8', week: '#be185d', policy: '#1d4ed8' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const c = (k: CalKind) => ({ '--c': COLOR[k] }) as React.CSSProperties;
const DAY_LIMIT = 4;

export default function QualityCalendar() {
  const [sp, setSp] = useSearchParams(), now = qatarDay();
  const month = /^(20[1-9]\d|2100)-(0[1-9]|1[0-2])$/.test(sp.get('month') || '') && sp.get('month')! >= '2015' ? sp.get('month')! : now.slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  const { data, error, reload } = useSWR<{ items: CalItem[] }>(`/api/worklist/calendar?year=${y}`);
  const [track, setTrack] = useTrack();
  const [kind, setKind] = useState<CalKind | ''>('');
  const [openDay, setOpenDay] = useState('');
  const go = (n: number) => { const t = n ? new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7) : now.slice(0, 7); if (t < '2015-01' || t > '2100-12') return; setOpenDay(''); setSp((o) => { const p = new URLSearchParams(o); p.set('month', t); return p; }, { replace: true }); };
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  const all = (data?.items || []).filter((i) => isTrack(track, i.track)), inMonth = all.filter((i) => i.date?.startsWith(month));
  const shown = kind ? inMonth.filter((i) => i.kind === kind) : inMonth, exact = shown.filter((i) => i.exact), loose = shown.filter((i) => !i.exact), unclear = all.filter((i) => !i.date && (!kind || i.kind === kind));
  const kinds = (Object.keys(CAL_LABEL) as CalKind[]).filter((k) => k === kind || inMonth.some((i) => i.kind === k));
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const Ev = ({ i }: { i: CalItem }) => <a className={`ev ${i.done ? 'dn' : ''}`} href={i.to || undefined} style={c(i.kind)} title={`${CAL_LABEL[i.kind]}: ${i.title}${i.done ? ' (done)' : ''}`}>{i.title}{i.done && <span className="sr"> (done)</span>}</a>;
  return (
    <div className="bpage">
      <div className="calhead">
        <button type="button" className="ibtn" onClick={() => go(-1)} aria-label="Previous month"><Ic k="back" /></button>
        <h2 aria-live="polite">{MONTHS[m - 1]} {y}</h2>
        <button type="button" className="ibtn" onClick={() => go(1)} aria-label="Next month"><Ic k="chev" /></button>
        <button type="button" onClick={() => go(0)}>Today</button>
      </div>
      <TrackBar value={track} onChange={setTrack} />
      <Choice label="Kind" value={kind} onChange={setKind} options={[['', `All (${inMonth.length})`], ...kinds.map((k): [CalKind, string] => [k, `${CAL_LABEL[k]} (${inMonth.filter((i) => i.kind === k).length})`])]} />
      {!data ? <PageSkeleton /> : <>
        {loose.length > 0 && <div className="bnote box"><b>In {MONTHS[m - 1]}, day not fixed:</b> {loose.map((i, n) => <span key={n}>{n ? ', ' : ''}{i.to ? <a href={i.to}>{i.title}</a> : i.title}</span>)}</div>}
        <div className="cal">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <b key={d}>{d}</b>)}
          {Array.from({ length: first }, (_, i) => <i key={i} />)}
          {Array.from({ length: days }, (_, i) => {
            const d = `${month}-${String(i + 1).padStart(2, '0')}`, l = exact.filter((x) => x.date === d), full = openDay === d || l.length <= DAY_LIMIT;
            return <div key={d} className={d === now ? 'td' : ''}><span>{i + 1}</span>{(full ? l : l.slice(0, DAY_LIMIT - 1)).map((x, n) => <Ev key={n} i={x} />)}{!full && <button type="button" className="evm" onClick={() => setOpenDay(d)}>{l.length - DAY_LIMIT + 1} more</button>}</div>;
          })}
          {Array.from({ length: (7 - ((first + days) % 7)) % 7 }, (_, i) => <i key={`e${i}`} />)}
        </div>
        <section className="card bcard callist"><div className="blist">
          {exact.map((i, n) => <a key={n} className="bli" href={i.to || undefined} style={c(i.kind)}><span className="n">{Number(i.date!.slice(8))}<small>{MONTHS[m - 1].slice(0, 3)}</small></span><span className="t"><b>{i.title}</b><span>{CAL_LABEL[i.kind]}{i.done ? ', done' : ''}</span></span></a>)}
          {!exact.length && <p className="empty">No dates in this month.</p>}
        </div></section>
        {unclear.length > 0 && <details className="card bcard"><summary>Date not clear ({unclear.length})</summary><div className="blist">{unclear.map((i, n) => <a key={n} className="bli" href={i.to || undefined} style={c(i.kind)}><span className="t"><b>{i.title}</b><span>{CAL_LABEL[i.kind]}</span></span></a>)}</div></details>}
      </>}
    </div>
  );
}
