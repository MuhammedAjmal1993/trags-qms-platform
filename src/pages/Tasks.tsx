// Tasks: everything that is due, from all registers, in one list.
import { useState } from 'react';
import { useSWR } from '../api';
import { useApp } from '../ctx';
import { ErrorState, PageSkeleton } from '../components/ui';
import { EarlierNote, TRACK_COLOR, isTrack, trackName, trackOptions, useRegName, useTrack } from '../components/Track';
import { Bars, Card, Donut, Li, Mini, Pill, Rich, Seg, Tile, hue, type Hue } from '../components/Rich';
import { TASK_LABEL, groupTasks, type TaskAnswer, type TaskKind } from '../../shared/worklist';

const HUE: Record<TaskKind, Hue> = { audit: 'indigo', finding: 'red', training: 'teal', mrm: 'violet', certificate: 'cyan', welder: 'orange', document: 'blue', transition: 'navy', review: 'pink' };
const GROUP: Record<string, { g: Hue; i: string; s: string }> = {
  Overdue: { g: 'red', i: 'find', s: 'Due date passed' }, 'Next 7 days': { g: 'orange', i: 'cal', s: 'Due today or in a week' },
  Later: { g: 'blue', i: 'trend', s: 'Due after a week' }, 'No date': { g: 'slate', i: 'doc', s: 'No due date is entered' },
};
const PAGE = 50;

export default function Tasks() {
  const { registers } = useApp(), name = useRegName(registers);
  const { data, error, reload } = useSWR<TaskAnswer>('/api/worklist/tasks');
  const [track, setTrack] = useTrack();
  const [kind, setKind] = useState<TaskKind | ''>(''), [group, setGroup] = useState('');
  const [won, setWon] = useState('');
  const [more, setMore] = useState<Record<string, boolean>>({});
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <PageSkeleton />;
  const base = data.tasks.filter((t) => isTrack(track, t.track) && (!won || (t.won || '').includes(won)));
  const kinds = (Object.keys(TASK_LABEL) as TaskKind[]).filter((k) => k === kind || base.some((t) => t.kind === k));
  const list = kind ? base.filter((t) => t.kind === kind) : base, groups = groupTasks(list), size = (g: string) => groups.find((x) => x[0] === g)?.[1].length ?? 0;
  const late = list.filter((t) => t.days !== null && t.days < 0), oldest = Math.max(0, ...late.map((t) => -t.days!));
  // The same person is typed in several ways ("SOMAN", "Soman"), so the names are compared without case.
  const who = new Map<string, { n: string; v: number }>();
  for (const t of late) { const n = (t.owner || '').trim() || 'No name entered', k = n.toUpperCase(), o = who.get(k); if (o) o.v++; else who.set(k, { n, v: 1 }); }
  const chosen = !!(track || kind || won || group);
  return (
    <Rich>
      <div className="fbar">
        <div className="frow">
          <Seg label="Track" value={track} onChange={setTrack} options={trackOptions()} />
          <select value={kind} aria-label="Kind" onChange={(e) => setKind(e.target.value as TaskKind | '')}><option value="">All kinds ({base.length})</option>{kinds.map((k) => <option key={k} value={k}>{TASK_LABEL[k]} ({base.filter((t) => t.kind === k).length})</option>)}</select>
          <input value={won} onChange={(e) => setWon(e.target.value.trim())} inputMode="numeric" placeholder="WON" aria-label="Work order number" />
          {chosen && <button type="button" className="slr" onClick={() => { setTrack(''); setKind(''); setWon(''); setGroup(''); }}>Reset filters</button>}
        </div>
      </div>
      <div className="kgrid k4">{Object.entries(GROUP).map(([g, x], i) => <Tile key={g} at={i} t={g} v={size(g)} g={x.g} i={x.i} s={g === 'Overdue' && oldest ? `Oldest: ${oldest} days` : x.s} on={group === g} onClick={() => setGroup(group === g ? '' : g)} />)}</div>
      <div className="mgrid">{kinds.map((k, i) => <Mini key={k} at={i} t={TASK_LABEL[k]} v={base.filter((t) => t.kind === k).length} g={HUE[k]} on={kind === k} onClick={() => setKind(kind === k ? '' : k)} />)}</div>
      <div className="cg">
        <div className="c8 stack">
          {groups.filter(([g]) => !group || g === group).map(([g, l]) => (
            <Card key={g} t={g} sub={`${l.length} ${l.length === 1 ? 'task' : 'tasks'}`} c={hue(GROUP[g].g)}>
              <div className="list">{(more[g] ? l : l.slice(0, PAGE)).map((t) => (
                <Li key={`${t.kind}${t.register}${t.id}`} to={t.to} c={t.days === null ? '#475569' : t.days < 0 ? '#c81e4a' : t.days <= 7 ? '#c2410c' : '#1565d8'}
                  top={t.days === null ? '–' : Math.abs(t.days)} bot={t.days === null ? 'no date' : t.days < 0 ? (t.days === -1 ? 'day late' : 'days late') : t.days === 1 ? 'day' : 'days'}
                  t={`${TASK_LABEL[t.kind]} ${t.no}`} s={t.text} m={[t.owner, t.won && `WON ${t.won}`].filter(Boolean).join(' · ')} r={<Pill c={TRACK_COLOR[t.track || 'NONE']}>{trackName(t.track)}</Pill>} />))}</div>
              {l.length > PAGE && !more[g] && <button type="button" className="btn sm more" onClick={() => setMore({ ...more, [g]: true })}>Show all {l.length}</button>}
            </Card>
          ))}
          {!groups.some(([g]) => !group || g === group) && <Card t="Nothing is due"><p className="note">{chosen ? 'No task matches this selection.' : 'Everything in the registers is up to date.'}</p></Card>}
        </div>
        <div className="c4 stack">
          <Card t="Tasks by kind" sub={kind ? TASK_LABEL[kind] : 'all kinds'} c="#4f46e5"><Donut sub="tasks" parts={kinds.map((k) => ({ n: TASK_LABEL[k], v: list.filter((t) => t.kind === k).length, c: hue(HUE[k]) }))} /></Card>
          {late.length > 0 && <Card t="Overdue by name" sub="as entered in the register" c="#e11d48"><Bars c="#e11d48" rows={[...who.values()].sort((a, b) => b.v - a.v).slice(0, 10)} /></Card>}
          <Card t="How the dates are counted" c="#0891b2"><p className="note">Listed from 30 days before the due date; welders from 60 days, certificates and documents from 120 days. Observations and NCRs are due 90 days after issue, or on their target date when that is earlier.</p><EarlierNote list={data.earlier} name={name} /></Card>
        </div>
      </div>
    </Rich>
  );
}

