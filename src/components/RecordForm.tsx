import { useEffect, useState } from 'react';
import type { Column, RegisterConfig } from '../../shared/registers';
import { computeColumn, toIsoDate } from '../../shared/logic';
import { givesNumber, hiddenRequired } from '../../shared/shortform';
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
  const set = (k: string, v: any) => {
    const next = { ...value, [k]: v };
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
  // A finding gets the number that saving would give, so the button and the automatic number never differ.
  const isFindingNo = (col: Column) => cfg.code === 'FND' && col.key === 'finding_no';
  const findingNo = async () => {
    if (!givesNumber(value)) throw new Error(/^external$/i.test(String(value.ext_int ?? '').trim()) ? "Enter the client's number for an external finding." : 'Choose Internal and the finding category first.');
    const r = await api.get(`/api/worklist/finding-no${qs({ type: value.finding_type, report: String(value.report_no ?? '').trim(), date: value.issue_date })}`);
    if (!r.value) throw new Error('Enter the report number first.');
    return r;
  };
  const reserve = async (col: Column) => {
    const s = series.find((x) => x.field === col.key);
    if (!s && !isFindingNo(col)) return;
    const d = toIsoDate(value[cfg.columns.find((c) => c.role === 'plan_date')?.key || '']);
    setReserving(col.key); setReserveErr({ ...reserveErr, [col.key]: '' });
    try {
      const r = isFindingNo(col) ? await findingNo() : await api.post(`/api/numbering/reserve/${s.code}${d ? `?year=${d.slice(0, 4)}` : ''}`);
      set(col.key, r.value);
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
        const a11y = { 'aria-label': col.label, 'aria-required': col.required || undefined, 'aria-invalid': flagged || undefined };
        return (
          <label key={col.key} className={`f ${flagged ? 'flag' : ''} ${wide ? 'full' : ''}`}>
            <span>{col.label}{col.required && <b className="red"> *</b>}</span>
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
