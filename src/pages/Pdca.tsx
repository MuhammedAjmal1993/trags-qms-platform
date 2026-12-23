// PDCA: every open item stands in one step.
import { useState } from 'react';
import { useSWR } from '../api';
import { useApp } from '../ctx';
import { ErrorState, PageSkeleton } from '../components/ui';
import { EarlierNote, STEP_COLOR, isTrack, trackOptions, useRegName, useTrack } from '../components/Track';
import { Card, Donut, Li, Pill, Rich, Seg, Tile, heat, type Hue } from '../components/Rich';
import { STEPS, STEP_LABEL, type Step } from '../../shared/pdca';
import { pdcaRows, type PdcaAnswer } from '../../shared/worklist';

const MEANS: Record<string, string> = { PLAN: 'Planned, or an action is still needed', DO: 'Work in progress or late', CHECK: 'Result to be checked', ACT: 'Correction and improvement' };
const HUE: Record<string, Hue> = { PLAN: 'blue', DO: 'cyan', CHECK: 'amber', ACT: 'orange' }, ICON: Record<string, string> = { PLAN: 'cal', DO: 'trend', CHECK: 'check', ACT: 'cycle' }, RGB: Record<string, string> = { PLAN: '21,101,216', DO: '14,116,144', CHECK: '180,95,6', ACT: '194,65,12' };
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
  const inTrack = data.items.filter((i) => isTrack(track, i.track)), rows = pdcaRows(inTrack, by), top = Math.max(1, ...rows.flatMap((r) => STEPS.map((s) => r[s as 'PLAN'])));
  const ofRow = (i: PdcaAnswer['items'][number]) => !key || pdcaRows([i], by)[0]?.key === key;
  const list = inTrack.filter((i) => (!step || i.step === step) && ofRow(i)), count = (s: Step) => inTrack.filter((i) => i.step === s).length;
  return (
    <Rich>
      <div className="fbar"><div className="frow">
        <Seg label="Track" value={track} onChange={(t) => { setTrack(t); setKey(''); }} options={trackOptions()} />
        {(track || step || key) && <button type="button" className="slr" onClick={() => { setTrack(''); setStep(''); setKey(''); }}>Reset filters</button>}
      </div></div>
      <div className="kgrid k4">{STEPS.map((s, i) => <Tile key={s} at={i} t={STEP_LABEL[s]} v={count(s)} g={HUE[s]} i={ICON[s]} s={MEANS[s]} on={step === s} onClick={() => setStep(step === s ? '' : s)} />)}</div>
      <div className="cg">
        <div className="c7 stack">
          <Card t={`${step ? STEP_LABEL[step] : 'All open items'}${key ? `, ${key}` : ''}`} sub={`${list.length} ${list.length === 1 ? 'item' : 'items'}`} c={step ? STEP_COLOR[step] : '#1565d8'}>
            {key && <button type="button" className="btn sm ghost" style={{ marginBottom: 10 }} onClick={() => setKey('')}>Clear {key}</button>}
            <div className="list">{(all ? list : list.slice(0, PAGE)).map((i) => <Li key={i.id} to={`/r/${i.register}?id=${i.id}`} c={STEP_COLOR[i.step]} t={i.no || name(i.register)} s={`${i.waits}. ${i.text}`} m={`${name(i.register)}${i.won ? ` · WON ${i.won}` : ''}`} r={<Pill c={STEP_COLOR[i.step]}>{STEP_LABEL[i.step]}</Pill>} />)}</div>
            {!list.length && <p className="note">No open items{step || key || track ? ' in this selection' : ''}.</p>}
            {!all && list.length > PAGE && <button type="button" className="btn sm more" onClick={() => setAll(true)}>Show all {list.length}</button>}
          </Card>
        </div>
        <div className="c5 stack">
          <Card t="Where the open items stand" c="#0891b2"><Donut sub="open items" parts={STEPS.map((s) => ({ n: STEP_LABEL[s], v: count(s), c: STEP_COLOR[s] }))} /></Card>
          <Card t={by === 'process' ? 'Open items by process' : 'Open items by project'} sub="select a row to filter" c="#4f46e5">
            <div style={{ display: 'flex', marginBottom: 10 }}><Seg label="Table by" value={by} onChange={(b) => { setBy(b); setKey(''); }} options={[['process', 'By process'], ['project', 'By project']]} /></div>
            <div className="tw" tabIndex={0} role="region" aria-label="Open items by step"><table className="t"><thead><tr><th>{by === 'process' ? 'Process' : 'Project WON'}</th>{STEPS.map((s) => <th key={s} className="n">{STEP_LABEL[s]}</th>)}</tr></thead>
              <tbody>{rows.map((r) => <tr key={r.key}><td><button type="button" className="rowb" aria-pressed={key === r.key} onClick={() => setKey(key === r.key ? '' : r.key)}>{r.key}</button></td>{STEPS.map((s) => <td key={s} className="n" style={heat(r[s as 'PLAN'], top, RGB[s])}>{r[s as 'PLAN'] || ''}</td>)}</tr>)}</tbody></table></div>
          </Card>
          <Card t="What is counted" c="#d97706"><p className="note">Audits, trainings, lessons and feedback of this year; findings from 2026 on; and every open risk, opportunity, corrective action, MRM action and transition item. Objectives and KPI results are added in a later stage.</p><EarlierNote list={data.earlier} name={name} /></Card>
        </div>
      </div>
    </Rich>
  );
}
