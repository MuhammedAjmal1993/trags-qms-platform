// PDCA: every open item stands in one step.
import { useState } from 'react';
import { useSWR } from '../api';
import { useApp } from '../ctx';
import { ErrorState, PageSkeleton } from '../components/ui';
import { Choice, EarlierNote, STEP_COLOR, StepPill, TrackBar, isTrack, useRegName, useTrack } from '../components/Track';
import { STEPS, STEP_LABEL, type Step } from '../../shared/pdca';
import { pdcaRows, type PdcaAnswer } from '../../shared/worklist';

const MEANS: Record<string, string> = { PLAN: 'Planned, or an action is still needed', DO: 'Work in progress or late', CHECK: 'Result to be checked', ACT: 'Correction and improvement' };
const PAGE = 50;

export default function Pdca() {
  const { registers } = useApp(), name = useRegName(registers);
  const { data, error, reload } = useSWR<PdcaAnswer>('/api/worklist/pdca');
  const [track, setTrack] = useTrack();
  const [step, setStep] = useState<Step | ''>('');
  const [by, setBy] = useState<'process' | 'project'>('process');
  const [key, setKey] = useState('');
  const [all, setAll] = useState(false);
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <PageSkeleton />;
  const inTrack = data.items.filter((i) => isTrack(track, i.track)), rows = pdcaRows(inTrack, by);
  const ofRow = (i: PdcaAnswer['items'][number]) => !key || pdcaRows([i], by)[0]?.key === key;
  const list = inTrack.filter((i) => (!step || i.step === step) && ofRow(i));
  return (
    <div className="bpage">
      <TrackBar value={track} onChange={(t) => { setTrack(t); setKey(''); }} />
      <div className="pdsteps">
        {STEPS.map((s) => <button key={s} type="button" aria-pressed={step === s} onClick={() => setStep(step === s ? '' : s)} style={{ '--c': STEP_COLOR[s] } as React.CSSProperties}><b>{inTrack.filter((i) => i.step === s).length}</b><strong>{STEP_LABEL[s]}</strong><span>{MEANS[s]}</span></button>)}
      </div>
      <div className="bg2">
        <section className="card bcard">
          <h2>{step ? STEP_LABEL[step] : 'All open items'}{key ? `, ${key}` : ''} <small>{list.length}</small></h2>
          {key && <button type="button" className="sm" onClick={() => setKey('')}>Clear {key}</button>}
          <div className="blist">
            {(all ? list : list.slice(0, PAGE)).map((i) => <a key={i.id} className="bli" href={`/r/${i.register}?id=${i.id}`} style={{ '--c': STEP_COLOR[i.step] } as React.CSSProperties}><span className="t"><b>{i.no || name(i.register)}</b><span>{i.waits}. {i.text}</span><span className="m">{name(i.register)}{i.won ? ` · WON ${i.won}` : ''}</span></span><StepPill step={i.step} /></a>)}
          </div>
          {!list.length && <p className="empty">No open items{step || key || track ? ' in this selection' : ''}.</p>}
          {!all && list.length > PAGE && <button type="button" className="sm" onClick={() => setAll(true)}>Show all {list.length}</button>}
        </section>
        <section className="card bcard">
          <h2>Open items</h2>
          <Choice label="Table by" value={by} onChange={(b) => { setBy(b); setKey(''); }} options={[['process', 'By process'], ['project', 'By project']]} />
          <div className="btable" tabIndex={0} role="region" aria-label="Open items by step"><table className="plain"><thead><tr><th>{by === 'process' ? 'Process' : 'Project WON'}</th>{STEPS.map((s) => <th key={s} className="num">{STEP_LABEL[s]}</th>)}</tr></thead>
            <tbody>{rows.map((r) => <tr key={r.key}><td><button type="button" className="blink" aria-pressed={key === r.key} onClick={() => setKey(key === r.key ? '' : r.key)}>{r.key}</button></td>{STEPS.map((s) => <td key={s} className="num">{r[s as 'PLAN'] || '–'}</td>)}</tr>)}</tbody></table></div>
        </section>
      </div>
      <EarlierNote list={data.earlier} name={name} />
      <p className="bnote">Audits, trainings, lessons and feedback of this year; findings from 2026 on; and every open risk, opportunity, corrective action, MRM action and transition item. Objectives and KPI results are added in a later stage.</p>
    </div>
  );
}
