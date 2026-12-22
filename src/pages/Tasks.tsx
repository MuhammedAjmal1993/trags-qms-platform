// Tasks: everything that is due, from all registers, in one list.
import { useState } from 'react';
import { useSWR } from '../api';
import { useApp } from '../ctx';
import { ErrorState, PageSkeleton } from '../components/ui';
import { Choice, EarlierNote, TrackBar, TrackPill, isTrack, useRegName, useTrack } from '../components/Track';
import { TASK_LABEL, groupTasks, type TaskAnswer, type TaskKind } from '../../shared/worklist';

const color = (d: number | null) => (d === null ? '#5a6b8c' : d < 0 ? '#c81e4a' : d <= 7 ? '#b45f06' : '#1565d8');
const PAGE = 50;

export default function Tasks() {
  const { registers } = useApp(), name = useRegName(registers);
  const { data, error, reload } = useSWR<TaskAnswer>('/api/worklist/tasks');
  const [track, setTrack] = useTrack();
  const [kind, setKind] = useState<TaskKind | ''>('');
  const [won, setWon] = useState('');
  const [more, setMore] = useState<Record<string, boolean>>({});
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <PageSkeleton />;
  const base = data.tasks.filter((t) => isTrack(track, t.track) && (!won || (t.won || '').includes(won)));
  const list = kind ? base.filter((t) => t.kind === kind) : base, kinds = (Object.keys(TASK_LABEL) as TaskKind[]).filter((k) => k === kind || base.some((t) => t.kind === k));
  const late = data.tasks.filter((t) => t.days !== null && t.days < 0).length, week = data.tasks.filter((t) => t.days !== null && t.days >= 0 && t.days <= 7).length;
  return (
    <div className="bpage">
      <p className="blead"><b>{late}</b> overdue, <b>{week}</b> in the next 7 days.</p>
      <TrackBar value={track} onChange={setTrack} />
      <div className="fl-row">
        <Choice label="Kind" value={kind} onChange={setKind} options={[['', `All (${base.length})`], ...kinds.map((k): [TaskKind, string] => [k, `${TASK_LABEL[k]} (${base.filter((t) => t.kind === k).length})`])]} />
        <input className="bwon" value={won} onChange={(e) => setWon(e.target.value.trim())} inputMode="numeric" placeholder="WON" aria-label="Work order number" />
      </div>
      {groupTasks(list).map(([g, l]) => (
        <section className="card bcard" key={g}>
          <h2>{g} <small>{l.length}</small></h2>
          <div className="blist">
            {(more[g] ? l : l.slice(0, PAGE)).map((t) => (
              <a key={`${t.kind}${t.register}${t.id}`} className="bli" href={t.to} style={{ '--c': color(t.days) } as React.CSSProperties}>
                <span className="n">{t.days === null ? '–' : Math.abs(t.days)}<small>{t.days === null ? 'no date' : t.days < 0 ? (t.days === -1 ? 'day late' : 'days late') : t.days === 1 ? 'day' : 'days'}</small></span>
                <span className="t"><b>{TASK_LABEL[t.kind]} {t.no}</b><span>{t.text}</span>{(t.owner || t.won) && <span className="m">{[t.owner, t.won && `WON ${t.won}`].filter(Boolean).join(' · ')}</span>}</span>
                <TrackPill track={t.track} />
              </a>
            ))}
          </div>
          {l.length > PAGE && !more[g] && <button type="button" className="sm" onClick={() => setMore({ ...more, [g]: true })}>Show all {l.length}</button>}
        </section>
      ))}
      {!list.length && <div className="card bcard empty">Nothing is due{track || kind || won ? ' in this selection' : ''}.</div>}
      <EarlierNote list={data.earlier} name={name} />
      <p className="bnote">Listed from 30 days before the due date; welders from 60 days, certificates and documents from 120 days. Observations and NCRs are due 90 days after issue, or on their target date when that is earlier.</p>
    </div>
  );
}
