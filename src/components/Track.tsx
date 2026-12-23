// Track of a record (corporate QMS or project), its PDCA step, and the filter by track. Shared by Tasks, Calendar, PDCA and registers.
import { useSearchParams } from 'react-router-dom';
import { TRACK_LABEL, trackOf, type Track } from '../../shared/track';
import { STEPS, STEP_LABEL, isEarlier, pdcaOf, type Step } from '../../shared/pdca';
import { today } from '../../shared/logic';

export const TRACK_COLOR: Record<string, string> = { QMS: '#1d4ed8', PROJECT: '#0e7490', NONE: '#5a6b8c' };
export const STEP_COLOR: Record<Step, string> = { PLAN: '#1565d8', DO: '#0e7490', CHECK: '#b45f06', ACT: '#c2410c', DONE: '#4a6288' };
const v = (c: string) => ({ '--c': c }) as React.CSSProperties;

export const trackName = (t: Track | null) => (t ? TRACK_LABEL[t] : 'Track not set');
export const TrackPill = ({ track }: { track: Track | null }) => <span className="tpill" style={v(TRACK_COLOR[track || 'NONE'])}>{trackName(track)}</span>;
export const StepPill = ({ step }: { step: Step }) => <span className="tpill" style={v(STEP_COLOR[step])}>{STEP_LABEL[step]}</span>;

/** Track, step and what the record waits for. */
export function StateLine({ code, data, openFindings }: { code: string; data: Record<string, unknown>; openFindings?: number }) {
  const t = today(), p = pdcaOf(code, { ...data, open_findings: openFindings }, t);
  return (
    <div className="state">
      <TrackPill track={trackOf(code, { primary: data.primary, won: data.won })} />
      {p && <ol className="pd" aria-label="PDCA step">{STEPS.map((s) => <li key={s} className={p.step === s ? 'on' : ''} aria-current={p.step === s ? 'step' : undefined} style={v(STEP_COLOR[s])}>{STEP_LABEL[s]}</li>)}</ol>}
      {p && <span>{p.step === 'DONE' ? 'All steps are complete' : <>Waiting for: <b>{p.waits}</b></>}</span>}
      {!p && isEarlier(code, data, t) && <span>Still open from an earlier year</span>}
    </div>
  );
}

export type TrackFilter = '' | Track | 'NONE';
export const isTrack = (f: TrackFilter, t: Track | null) => !f || (f === 'NONE' ? t === null : t === f);
/** The filter is kept in the address, so a link or the back button brings it back. */
export function useTrack(): [TrackFilter, (f: TrackFilter) => void] {
  const [sp, set] = useSearchParams(), t = sp.get('track') || '';
  return [(['QMS', 'PROJECT', 'NONE'].includes(t) ? t : '') as TrackFilter, (f) => set((old) => { const p = new URLSearchParams(old); f ? p.set('track', f) : p.delete('track'); p.delete('id'); return p; }, { replace: true })];
}
export const trackOptions = (count?: (f: TrackFilter) => number): [TrackFilter, string][] => ([['', 'All tracks'], ['QMS', 'Corporate QMS'], ['PROJECT', 'Project'], ['NONE', 'Track not set']] as [TrackFilter, string][]).map(([k, l]) => [k, count ? `${l} (${count(k).toLocaleString()})` : l]);
export function TrackBar({ value, onChange, count }: { value: TrackFilter; onChange: (f: TrackFilter) => void; count?: (f: TrackFilter) => number }) {
  return <Choice label="Track" value={value} onChange={onChange} options={trackOptions(count)} />;
}
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <div className="fl" role="group" aria-label={label}>{options.map(([k, l]) => <button key={k} type="button" aria-pressed={k === value} onClick={() => onChange(k)}>{l}</button>)}</div>;
}
/** Records of earlier years that are still open and stand in no list. */
export function EarlierNote({ list, name }: { list: { register: string; n: number }[]; name: (code: string) => string }) {
  if (!list.length) return null;
  return <p className="bnote note">Still open from earlier years: {list.map((e, i) => <span key={e.register}>{i ? ', ' : ''}<a href={`/r/${e.register}?year=all&earlier=1`}>{name(e.register)} ({e.n})</a></span>)}.</p>;
}
export const useRegName = (regs: { code: string; name: string }[]) => (c: string) => (regs.find((r) => r.code === c)?.name || c).replace(/^\d+\s+/, '');
