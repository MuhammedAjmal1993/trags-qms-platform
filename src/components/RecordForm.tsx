import { useEffect, useRef, useState } from 'react';
import type { Column, RegisterConfig } from '../../shared/registers';
import { computeColumn, toIsoDate } from '../../shared/logic';
import { NUMBER_MARKS, givesNumber, hiddenRequired, numberSeries } from '../../shared/shortform';
import { api, qs } from '../api';
import { fmtValue } from './ui';

// Config-driven form. Flagged fields (inferred or conflicting) show in red with the reason.
export function RecordForm({ cfg, value, onChange, readOnly, workorders, first, needed, hints }: {
  cfg: RegisterConfig; value: Record<string, any>; onChange: (v: Record<string, any>) => void; readOnly?: boolean;
  /** Fields of the short first screen, in this order; the others stand under "More details". */
  first?: string[]; needed?: boolean; hints?: Record<string, string>;
  workorders?: { won: string; client: string; title: string; project_no: string }[];
}) {
  const flags: Record<string, string> = value._flags || {};
  // The newest entries: an answer that arrives later is added to them and never replaces what was typed meanwhile.
  const latest = useRef(value);
  latest.current = value;
  const set = (k: string, v: any) => {
    const next = { ...value, [k]: v };
    if (k === 'finding_no') for (const m of NUMBER_MARKS) delete next[m];
    // WON drives client: fill client from the Work Order master when blank.
    if (k === 'won' && workorders) {
      const wo = workorders.find((w) => w.won === String(v).trim());
      const clientCol = cfg.columns.find((c) => c.role === 'client');
      if (wo?.client && clientCol && !value[clientCol.key]) next[clientCol.key] = wo.client;
    }
    onChange(next);
    setReserveErr({});
  };
  const [series, setSeries] = useState<any[]>([]);
  useEffect(() => { api.get('/api/numbering').then((s) => setSeries(s.filter((x: any) => x.register === cfg.code))).catch(() => {}); }, [cfg.code]);

  const [reserving, setReserving] = useState('');
  const [reserveErr, setReserveErr] = useState<Record<string, string>>({});
  // A finding shows the number that saving would give. The mark _auto_no tells the server to give the free number on saving.
  const isFindingNo = (col: Column) => cfg.code === 'FND' && col.key === 'finding_no';
  const findingNo = async () => {
    if (!givesNumber(value)) throw new Error(/^external$/i.test(String(value.ext_int ?? '').trim()) ? "Enter the client's number for an external finding." : 'Choose Internal and the finding category first.');
    const r = await api.get(`/api/worklist/finding-no${qs({ type: value.finding_type, report: String(value.report_no ?? '').trim(), date: value.issue_date })}`);
    if (!r.value) throw new Error('Enter the report number first.');
    return r;
  };
  // The shown number belongs to one series. When category, report or year change, the field returns to what it was before.
  // The marks stand in the value, so they are still there after a visit to the History or Attachments tab.
  const seriesNow = cfg.code === 'FND' ? numberSeries(value) : '';
  useEffect(() => {
    const v = latest.current;
    if (!v._auto_no || v.finding_no !== v._auto_no || !v._no_for || v._no_for === seriesNow) return;
    const next: Record<string, any> = { ...v, _no_lost: v._no_for }; for (const m of ['_auto_no', '_no_for', '_no_was']) delete next[m];
    if (v._no_was) next.finding_no = v._no_was; else delete next.finding_no;
    onChange(next);
  }, [seriesNow]); // eslint-disable-line react-hooks/exhaustive-deps
  const reserve = async (col: Column) => {
    const s = series.find((x) => x.field === col.key);
    if (!s && !isFindingNo(col)) return;
    const d = toIsoDate(value[cfg.columns.find((c) => c.role === 'plan_date')?.key || '']);
    setReserving(col.key); setReserveErr({ ...reserveErr, [col.key]: '' });
    try {
      const r = isFindingNo(col) ? await findingNo() : await api.post(`/api/numbering/reserve/${s.code}${d ? `?year=${d.slice(0, 4)}` : ''}`), now = latest.current;
      if (!isFindingNo(col)) onChange({ ...now, [col.key]: r.value });
      else if (numberSeries(now) !== seriesNow) throw new Error('The entries have changed. Press Next # again.');
      else { const next: Record<string, any> = { ...now, finding_no: r.value, _auto_no: r.value, _no_for: seriesNow, _no_was: now._auto_no ? now._no_was : String(now.finding_no ?? '') }; delete next._no_lost; if (next._flags?.finding_no) { next._flags = { ...next._flags }; delete next._flags.finding_no; } onChange(next); }
    } catch (e: any) { setReserveErr({ ...reserveErr, [col.key]: e.message || 'Could not assign a number.' }); }
    finally { setReserving(''); }
  };

  const field = (col: Column) => {
        const flagged = !!flags[col.key];
        const wide = col.type === 'textarea';
        const v = value[col.key];
        if (col.type === 'computed') {
          return (
            <label key={col.key} className="f"><span>{col.label}</span>
              <input aria-label={col.label} value={fmtValue(col, computeColumn(col, value))} disabled readOnly />
            </label>
          );
        }
        const hasSeries = series.some((s) => s.field === col.key);
        // A stand-alone NCR has no report number: it takes its own number on saving.
        const must = col.required && !(cfg.code === 'FND' && col.key === 'report_no' && givesNumber(value) && /^ncr$/i.test(String(value.finding_type ?? '').trim()));
        const a11y = { 'aria-label': col.label, 'aria-required': must || undefined, 'aria-invalid': flagged || undefined };
        return (
          <label key={col.key} className={`f ${flagged ? 'flag' : ''} ${wide ? 'full' : ''}`}>
            <span>{col.label}{must && <b className="red"> *</b>}</span>
            {col.type === 'uid' ? (
              <input value={v ?? ''} placeholder="Assigned on save" onChange={(e) => set(col.key, e.target.value)} disabled={readOnly} {...a11y} />
            ) : col.type === 'select' ? (
              <>
                <input list={`dl-${cfg.code}-${col.key}`} value={v ?? ''} onChange={(e) => set(col.key, e.target.value)} disabled={readOnly} {...a11y} />
                <datalist id={`dl-${cfg.code}-${col.key}`}>{(col.options || []).map((o) => <option key={o} value={o} />)}</datalist>
              </>
            ) : col.type === 'textarea' ? (
              <textarea rows={col.role === 'description' ? 5 : 3} value={v ?? ''} onChange={(e) => set(col.key, e.target.value)} disabled={readOnly} {...a11y} />
            ) : col.type === 'date' ? (
              <input type="date" value={toIsoDate(v) ?? ''} onChange={(e) => set(col.key, e.target.value || null)} disabled={readOnly} {...a11y} />
            ) : col.type === 'number' || col.type === 'percent' ? (
              <input type="number" step="any" value={v ?? ''} onChange={(e) => set(col.key, e.target.value === '' ? null : Number(e.target.value))} disabled={readOnly} {...a11y} />
            ) : col.role === 'won' ? (
              <>
                <input list="dl-won" value={v ?? ''} onChange={(e) => set(col.key, e.target.value)} disabled={readOnly} {...a11y} />
                <datalist id="dl-won">{(workorders || []).map((w) => <option key={w.won} value={w.won}>{[w.client, w.project_no, w.title].filter(Boolean).join(' · ').slice(0, 90)}</option>)}</datalist>
              </>
            ) : (
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input style={{ flex: 1 }} value={v ?? ''} onChange={(e) => set(col.key, e.target.value)} disabled={readOnly} {...a11y} />
                {(hasSeries || isFindingNo(col)) && !readOnly && <button type="button" className="sm" title="Assign next number" disabled={reserving === col.key} onClick={() => reserve(col)}>{reserving === col.key ? '…' : 'Next #'}</button>}
              </div>
            )}
            {flagged && <span className="flagnote">{flags[col.key]}</span>}
            {hints?.[col.key] && !v && <span className="fieldhint">{hints[col.key]}</span>}
            {isFindingNo(col) && value._no_lost && (!v || value._no_lost !== seriesNow) && <span className="flagnote" role="status">Report, category or year has changed. Press Next # again.</span>}
            {reserveErr[col.key] && <span className="flagnote" role="alert">{reserveErr[col.key]}</span>}
          </label>
        );
  };
  const [open, setOpen] = useState(false);
  const flagged = cfg.columns.some((c) => !!first && !first.includes(c.key) && flags[c.key]), need = !!first && (flagged || (!!needed && hiddenRequired(cfg, value, first).length > 0));
  // Opens by itself when something in it is needed; only the person closes it, never the typing.
  useEffect(() => { if (need) setOpen(true); }, [need]);
  if (!first) return <div className="form-grid">{cfg.columns.map(field)}</div>;
  const rest = cfg.columns.filter((c) => !first.includes(c.key));
  const missing = hiddenRequired(cfg, value, first).length > 0;
  return (
    <div className="form-grid">
      {first.map((k) => cfg.columns.find((c) => c.key === k)).filter((c): c is Column => !!c).map(field)}
      <details className="moref" open={open} onToggle={(e) => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }}>
        <summary>More details ({rest.length}){missing ? ': some are needed' : ''}</summary>
        <div className="form-grid">{rest.map(field)}</div>
      </details>
    </div>
  );
}
