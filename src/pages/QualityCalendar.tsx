// Quality calendar: a month grid on the PC, a list on the phone.
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSWR } from '../api';
import { ErrorState, PageSkeleton } from '../components/ui';
import { Ic } from '../components/QShell';
import { isTrack, trackOptions, useTrack } from '../components/Track';
import { Card, Li, Mini, Rich, Seg, Tile, hue, type Hue } from '../components/Rich';
import { CAL_LABEL, hasResult, type CalItem, type CalKind } from '../../shared/calendar';
import { today as qatarDay } from '../../shared/logic';

const HUE: Record<CalKind, Hue> = { audit: 'indigo', training: 'teal', event: 'pink', mrm: 'violet', action: 'orange', certificate: 'cyan', dnv: 'green', document: 'slate', update: 'blue', week: 'pink', policy: 'navy' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const c = (k: CalKind) => ({ '--c': hue(HUE[k]) }) as React.CSSProperties;
const DAY_LIMIT = 4;

export default function QualityCalendar() {
  const [sp, setSp] = useSearchParams(), now = qatarDay();
  const month = /^(20[1-9]\d|2100)-(0[1-9]|1[0-2])$/.test(sp.get('month') || '') && sp.get('month')! >= '2015' ? sp.get('month')! : now.slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  const { data: got, error, reload } = useSWR<{ year: number; items: CalItem[] }>(`/api/worklist/calendar?year=${y}`);
  // While another year is loading, or when it fails, the dates of the former year are not taken for an empty year.
  const data = got?.year === y ? got : undefined;
  const [track, setTrack] = useTrack();
  const [kind, setKind] = useState<CalKind | ''>('');
  const [openDay, setOpenDay] = useState('');
  const show = (t: string) => { if (t < '2015-01' || t > '2100-12') return; setOpenDay(''); setSp((o) => { const p = new URLSearchParams(o); p.set('month', t); return p; }, { replace: true }); };
  const go = (n: number) => show(n ? new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7) : now.slice(0, 7));
  // On a narrow screen the row of months scrolls: the shown month stands in the middle of it.
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = strip.current, on = el?.querySelector<HTMLElement>('.on'); if (el && on) el.scrollLeft += on.getBoundingClientRect().left - el.getBoundingClientRect().left - (el.clientWidth - on.offsetWidth) / 2; }, [month, data]);
  const all = (data?.items || []).filter((i) => isTrack(track, i.track)), inMonth = all.filter((i) => i.date?.startsWith(month));
  const shown = kind ? inMonth.filter((i) => i.kind === kind) : inMonth, exact = shown.filter((i) => i.exact), loose = shown.filter((i) => !i.exact), unclear = all.filter((i) => !i.date && (!kind || i.kind === kind));
  const kinds = (Object.keys(CAL_LABEL) as CalKind[]).filter((k) => k === kind || inMonth.some((i) => i.kind === k));
  const due = shown.filter(hasResult), done = due.filter((i) => i.done).length, passed = due.filter((i) => i.exact && !i.done && i.date! < now).length, ahead = exact.filter((i) => !i.done && i.date! >= now).length;
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const Ev = ({ i }: { i: CalItem }) => <a className={`ev ${i.done ? 'dn' : ''}`} href={i.to || undefined} style={c(i.kind)} title={`${CAL_LABEL[i.kind]}: ${i.title}${i.done ? ' (done)' : ''}`}><span>{i.title}</span>{i.done && <span className="sr"> (done)</span>}</a>;
  return (<>
    <Rich>
      <div className="fbar">
        <div className="frow">
          <div className="calnav"><button type="button" onClick={() => show(`${y - 1}-${month.slice(5)}`)} aria-label="Previous year"><Ic k="back" /></button><b>{y}</b><button type="button" onClick={() => show(`${y + 1}-${month.slice(5)}`)} aria-label="Next year"><Ic k="chev" /></button></div>
          <div className="yrs" ref={strip} role="group" aria-label="Month">{MONTHS.map((n, i) => { const t = `${y}-${String(i + 1).padStart(2, '0')}`, k = all.filter((x) => x.date?.startsWith(t)).length; return <button key={n} type="button" className={t === month ? 'on' : ''} aria-pressed={t === month} aria-label={`${n}, ${k} ${k === 1 ? 'date' : 'dates'}`} onClick={() => show(t)}>{n.slice(0, 3)}{k > 0 && <small>{k}</small>}</button>; })}</div>
          <button type="button" className="ally" onClick={() => go(0)}>Today</button>
        </div>
        <div className="frow sl">
          <Seg label="Track" value={track} onChange={setTrack} options={trackOptions()} />
          <select value={kind} aria-label="Kind" onChange={(e) => setKind(e.target.value as CalKind | '')}><option value="">All kinds ({inMonth.length})</option>{kinds.map((k) => <option key={k} value={k}>{CAL_LABEL[k]} ({inMonth.filter((i) => i.kind === k).length})</option>)}</select>
          {(track || kind) && <button type="button" className="slr" onClick={() => { setTrack(''); setKind(''); }}>Reset filters</button>}
        </div>
      </div>
    </Rich>
    {!data ? (error ? <ErrorState message={error} onRetry={reload} /> : <PageSkeleton />) : <Rich>
      <div className="kgrid k4">
        <Tile at={0} t={`In ${MONTHS[m - 1]}`} v={shown.length} g="blue" i="cal" s={kind ? CAL_LABEL[kind] : 'All dates of the month'} />
        <Tile at={1} t="Done" v={done} g="green" i="check" s={due.length ? `${Math.round((done / due.length) * 100)}% of ${due.length} ${due.length === 1 ? 'activity' : 'activities'}` : 'No activities'} bar={due.length ? done / due.length : 0} />
        <Tile at={2} t="Still ahead" v={ahead} g="orange" i="trend" s="Today or later in this month" />
        <Tile at={3} t="Passed, not done" v={passed} g={passed ? 'red' : 'slate'} i="find" s="Date passed without a result" />
      </div>
      {kinds.length > 1 && <div className="mgrid">{kinds.map((k, i) => <Mini key={k} at={i} t={CAL_LABEL[k]} v={inMonth.filter((x) => x.kind === k).length} g={HUE[k]} on={kind === k} onClick={() => setKind(kind === k ? '' : k)} />)}</div>}
      <div className="cg">
        <Card t={`${MONTHS[m - 1]} ${y}`} sub={`${exact.length} with a fixed day`} note={loose.length > 0 && <><b>In {MONTHS[m - 1]}, day not fixed:</b> {loose.map((i, n) => <span key={n}>{n ? ', ' : ''}{i.to ? <a href={i.to}>{i.title}</a> : i.title}</span>)}</>}>
          <div className="cal">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <b key={d}>{d}</b>)}
            {Array.from({ length: first }, (_, i) => <i key={i} />)}
            {Array.from({ length: days }, (_, i) => {
              const d = `${month}-${String(i + 1).padStart(2, '0')}`, l = exact.filter((x) => x.date === d), full = openDay === d || l.length <= DAY_LIMIT, wd = (first + i) % 7;
              return <div key={d} className={d === now ? 'td' : wd > 4 ? 'we' : ''}><span>{i + 1}</span>{(full ? l : l.slice(0, DAY_LIMIT - 1)).map((x, n) => <Ev key={n} i={x} />)}{!full && <button type="button" className="evm" onClick={() => setOpenDay(d)}>{l.length - DAY_LIMIT + 1} more</button>}</div>;
            })}
          </div>
          <div className="callist"><div className="list">
            {exact.map((i, n) => <Li key={n} to={i.to} c={hue(HUE[i.kind])} top={Number(i.date!.slice(8))} bot={MONTHS[m - 1].slice(0, 3)} t={i.title} s={`${CAL_LABEL[i.kind]}${i.done ? ', done' : ''}`} />)}
            {!exact.length && <p className="note">No dates in this month.</p>}
          </div></div>
        </Card>
        {unclear.length > 0 && <details className="card c12"><summary>Date not clear ({unclear.length})</summary><div className="list">{unclear.map((i, n) => <Li key={n} to={i.to} c={hue(HUE[i.kind])} t={i.title} s={CAL_LABEL[i.kind]} />)}</div></details>}
      </div>
    </Rich>}
  </>);
}
