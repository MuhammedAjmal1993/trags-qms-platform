// Executive dashboard blocks (solid high-contrast tiles, large numbers) shared by the Master Dashboard and the
// Customer Feedback Dashboard. Data comes from the same /api/stats payloads as the tabs; nothing is computed on the server here.
import type { ReactNode } from 'react';
import '../exec.css';
import { pct, CountUp } from '../components/ui';

export function Tile({ tone = 'blue', label, value, sub, bar, mark, onClick }: { tone?: string; label: ReactNode; value: ReactNode; sub?: ReactNode; bar?: number | null; mark?: number; onClick?: () => void }) {
  const body = (
    <>
      <span className="ex-l">{label}</span>
      <span className="ex-v">{value ?? '–'}</span>
      {bar !== undefined && bar !== null && <span className="ex-bar" aria-hidden><i style={{ width: `${Math.max(0, Math.min(100, bar * 100))}%` }} />{mark !== undefined && <b style={{ left: `${Math.min(100, mark * 100)}%` }} />}</span>}
      {sub && <span className="ex-s">{sub}</span>}
    </>
  );
  return onClick ? <button type="button" className={`ex-tile ${tone}`} onClick={onClick}>{body}</button> : <div className={`ex-tile ${tone}`}>{body}</div>;
}

export const Section = ({ title, note }: { title: string; note?: ReactNode }) => <h2 className="ex-sec">{title}{note && <small>{note}</small>}</h2>;

// The seven quality objectives of the year, each against its target.
export function Objectives({ k, t, onOpen }: { k: any; t: any; onOpen: (to: string) => void }) {
  const items = [
    { l: 'Audit completion', v: k.audit_completion, t: t.audit_completion, hi: true, to: '/dashboard?tab=audits' },
    { l: 'NCR closure', v: k.ncr_closure, t: t.ncr_closure, hi: true, to: '/dashboard?tab=findings' },
    { l: 'Weld repair rate', v: k.repair_rate, t: t.repair_rate, hi: false, dp: 2, to: '/dashboard?tab=welding' },
    { l: 'RFI rejection', v: k.rfi_rejection, t: t.rfi_rejection, hi: false, dp: 2, to: '/dashboard?tab=rfi' },
    { l: 'Training completion', v: k.training_completion, t: t.training_completion, hi: true, to: '/dashboard?tab=training' },
    { l: 'Customer satisfaction', v: k.survey_score, t: t.customer_satisfaction, hi: true, to: '/feedback' },
    { l: 'NFI closure', v: k.nfi_closure, t: t.nfi_closure, hi: true, to: '/dashboard?tab=nfi' },
  ];
  const has = (v: any) => v !== null && v !== undefined && !Number.isNaN(v);
  const rated = items.filter((x) => has(x.v));
  const ok = rated.filter((x) => (x.hi ? x.v >= x.t : x.v <= x.t)).length;
  return (
    <section aria-label="Quality objectives">
      <Section title="Quality objectives" note={rated.length ? `${ok} of ${rated.length} on target` : 'no data in this period'} />
      <div className="ex-obj">
        {items.map((x) => {
          const met = has(x.v) ? (x.hi ? x.v >= x.t : x.v <= x.t) : null;
          const max = x.hi ? 1 : x.t * 2 || 1;
          return (
            <Tile key={x.l} tone={met === null ? 'slate' : met ? 'green' : 'red'} label={x.l} onClick={() => onOpen(x.to)}
              value={has(x.v) ? <CountUp value={x.v * 100} fmt={(n) => n.toFixed(x.dp || 0) + '%'} /> : '–'}
              bar={has(x.v) ? Math.min(1, x.v / max) : null} mark={x.t / max}
              sub={`${x.hi ? '≥' : '≤'} ${pct(x.t, x.dp ? 1 : 0)} · ${met === null ? 'no data' : met ? 'On target' : 'Below target'}`} />
          );
        })}
      </div>
    </section>
  );
}

// Planned / conducted / pending, by audit type, with the schedule beside it. All in one panel.
export function AuditBlock({ d, k, onOpen }: { d: any; k: any; onOpen: (to: string) => void }) {
  const mx = (sub: string, key: 'planned' | 'actual' | 'pending') => d.audits.matrix.filter((r: any) => !sub || r.k === sub).reduce((a: number, r: any) => a + Number(r[key] || 0), 0);
  const rows: [string, string][] = [['Total', ''], ['Audit', 'Audit'], ['Surveillance', 'Surveillance'], ['QWA', 'QWA']];
  const cols: [string, 'planned' | 'actual' | 'pending'][] = [['Planned', 'planned'], ['Conducted', 'actual'], ['Pending', 'pending']];
  const target = d.targets?.audit_completion;
  const met = k.audit_completion === null || k.audit_completion === undefined ? null : k.audit_completion >= target;
  const due = d.audits.due || {};
  return (
    <section className="ex-panel" aria-label="Audits">
      <h3>Audits <a href="/r/AUD" onClick={(e) => { e.preventDefault(); onOpen('/r/AUD'); }}>Audit plan →</a></h3>
      <div className="ex-aud">
        <div className="ex-aud-side">
          <Tile tone={met === null ? 'slate' : met ? 'green' : 'red'} label="Completion" value={pct(k.audit_completion, 0)} bar={k.audit_completion} mark={target} sub={`Target ≥ ${pct(target, 0)}`} />
        </div>
        <div>
          <div className="ex-matrix" role="table" aria-label="Audits planned, conducted and pending by type">
            <span />
            {cols.map(([l, key]) => <span key={key} className={`ex-mh ${key}`} role="columnheader">{l}</span>)}
            {rows.map(([l, sub]) => (
              <div key={l} style={{ display: 'contents' }} role="row">
                <span className="ex-mr" role="rowheader">{l}</span>
                {cols.map(([cl, key]) => { const n = mx(sub, key); return <span key={key} role="cell" aria-label={`${l} ${cl}`} className={`ex-mv ${key} ${n ? '' : 'zero'} ${sub ? '' : 'total'}`}>{n}</span>; })}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="ex-sched">
            <Tile tone={k.audits_overdue ? 'red' : 'slate'} label="Overdue" value={<CountUp value={k.audits_overdue} />} onClick={() => onOpen('/r/AUD')} />
            <Tile tone="amber" label="Due 7 days" value={due.d7 ?? 0} onClick={() => onOpen('/r/AUD')} />
            <Tile tone="blue" label="Due 30 days" value={due.d30 ?? 0} onClick={() => onOpen('/r/AUD')} />
            <Tile tone="green" label="Done 10 days" value={due.done10 ?? 0} onClick={() => onOpen('/r/AUD')} />
      </div>
    </section>
  );
}

export function FindingsBlock({ k, ncrOpen, obsOpen, onOpen, yr }: { k: any; ncrOpen: number; obsOpen: number; onOpen: (to: string) => void; yr: string }) {
  return (
    <section className="ex-panel" aria-label="Findings and complaints">
      <h3>Findings <a href="/disposition" onClick={(e) => { e.preventDefault(); onOpen('/disposition'); }}>Tracker →</a></h3>
      <div className="ex-find">
        <Tile tone="blue" label="NCR" value={<CountUp value={k.ncr} />} sub={`${ncrOpen} open`} onClick={() => onOpen(`/r/FND?q=NCR&year=${yr}`)} />
        <Tile tone="sky" label="Observations" value={<CountUp value={k.obs} />} sub={`${obsOpen} open`} onClick={() => onOpen(`/r/FND?q=OBSERVATION&year=${yr}`)} />
        <Tile tone={k.aging?.over90 ? 'red' : 'slate'} label="Open > 90 days" value={<CountUp value={k.aging?.over90 ?? 0} />} sub={`${k.aging?.open ?? 0} open in total`} onClick={() => onOpen('/disposition')} />
        <Tile tone={k.complaints_open ? 'amber' : 'teal'} label="Open complaints" value={<CountUp value={k.complaints_open} />} sub={`${k.feedback_total} feedback records`} onClick={() => onOpen('/feedback')} />
      </div>
    </section>
  );
}
