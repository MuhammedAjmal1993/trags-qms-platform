// Audit & Findings hub overview. Current calendar year only: no earlier-year or all-time totals.
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarCheck2 } from 'lucide-react';
import { useSWR } from '../api';
import { useApp } from '../ctx';
import { Scorecard, ScoreRow, PageSkeleton, ErrorState, statusChip, pct, pressable } from '../components/ui';
import { ChartCard, BarChart, TYPE_COLORS } from '../components/Charts';
import { MONTHS } from '../../shared/registers';
import { fmtDate } from '../../shared/logic';

interface AudRow { planned: number; conducted: number }
interface Data {
  year: string; targets: Record<string, number>;
  audits: null | { byMonth: (AudRow & { m: string })[]; byType: (AudRow & { k: string; overdue: number })[] };
  findings: null | {
    byMonth: { m: string; t: string; n: number }[]; byType: { t: string; n: number; closed: number; over90: number }[];
    categories: { k: string; n: number; open: number }[];
    open: { id: number; uid: string; report_no: string; finding_no: string; t: string; source: string; date: string; age: number; actionee: string }[];
  };
  feedback: null | { k: string; n: number; score: number | null; open: number }[];
  lessons: null | { k: string; n: number }[];
}

const TYPE_LABEL: Record<string, string> = { NCR: 'NCR', CAR: 'CAR', OBSERVATION: 'Observation', AFI: 'AFI' };
const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((s, r) => s + (f(r) || 0), 0);
const rate = (a: number, b: number) => (b ? a / b : null);
const monthName = (m: string) => MONTHS[Number(m.slice(5, 7)) - 1] || m;

function Section({ id, title, text, to, link, children }: { id: string; title: string; text: string; to: string; link: string; children: React.ReactNode }) {
  return (
    <section className="hub-sec" aria-labelledby={id}>
      <div className="hub-sec-h">
        <div><h2 id={id}>{title}</h2><p className="muted small">{text}</p></div>
        <Link className="btn sm" to={to}>{link} <ArrowRight size={14} aria-hidden /></Link>
      </div>
      {children}
    </section>
  );
}

// Ranked bars with the full category name above each bar, so long names stay readable on a phone.
function Categories({ rows }: { rows: { k: string; n: number; open: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  if (!rows.length) return <div className="muted">No findings recorded in this year.</div>;
  return (
    <>
      <ul className="hub-cats">
        {rows.map((r) => (
          <li key={r.k}>
            <div className="hub-cat-l"><span>{r.k}</span><b>{r.n}<small>{r.open ? ` · ${r.open} open` : ''}</small></b></div>
            <div className="hub-cat-bar" aria-hidden>
              {r.n - r.open > 0 && <i className="closed" style={{ width: `${((r.n - r.open) / max) * 100}%` }} />}
              {r.open > 0 && <i className="open" style={{ width: `${(r.open / max) * 100}%` }} />}
            </div>
          </li>
        ))}
      </ul>
      <div className="hub-key" aria-hidden><span><i className="closed" />Closed</span><span><i className="open" />Open</span></div>
    </>
  );
}

export default function AuditHub() {
  const nav = useNavigate();
  const { can } = useApp();
  const { data: d, error, reload } = useSWR<Data>('/api/quality/audit-hub');
  if (!d) return error ? <ErrorState message={error} onRetry={reload} /> : <PageSkeleton />;
  const y = d.year;
  const reg = (code: string) => `/r/${code}?year=${y}`;
  const T = d.targets;

  const aud = d.audits;
  const planned = sum(aud?.byType || [], (r) => r.planned), conducted = sum(aud?.byType || [], (r) => r.conducted), overdueAud = sum(aud?.byType || [], (r) => r.overdue);
  const completion = rate(conducted, planned);

  const fnd = d.findings;
  const raised = sum(fnd?.byType || [], (r) => r.n), closed = sum(fnd?.byType || [], (r) => r.closed), over90 = sum(fnd?.byType || [], (r) => r.over90);
  const open = raised - closed;
  const ncr = fnd?.byType.find((r) => r.t === 'NCR');
  const ncrRate = rate(ncr?.closed || 0, ncr?.n || 0);
  const months = [...new Set((fnd?.byMonth || []).map((r) => r.m))].sort();
  const types = (fnd?.byType || []).map((r) => r.t);

  const target = (v: number | null, t: number) => ({ text: `Target ≥ ${pct(t, 0)}`, met: v === null ? null : v >= t, mark: t });

  return (
    <div className="hub-ov">
      <div className="page-head">
        <div>
          <div className="eyebrow">Audit &amp; Findings</div>
          <h1>Hub overview {y}</h1>
          <p className="hub-scope"><CalendarCheck2 size={14} aria-hidden /> Showing {y} only: 1 January to 31 December {y}. Earlier years are in the registers and the dashboard.</p>
        </div>
        <div className="row">
          {can('findings') && <button onClick={() => nav('/disposition')}>Disposition &amp; RCA tracker</button>}
          {can('insights') && <button onClick={() => nav('/insights')}>Recurring issues</button>}
        </div>
      </div>

      <ScoreRow label={`Where ${y} stands`}>
        {aud && <Scorecard label="Audit completion" value={pct(completion, 0)} bar={completion} target={target(completion, T.audit_completion)} sub={`${conducted} of ${planned} planned audits conducted`} tone={completion !== null && completion < T.audit_completion ? 'amber' : 'blue'} onClick={() => nav(reg('AUD'))} />}
        {fnd && <Scorecard label="Findings closed" value={pct(rate(closed, raised), 0)} bar={rate(closed, raised)} sub={`${closed} of ${raised} raised in ${y}`} onClick={() => nav(reg('FND'))} />}
        {fnd && <Scorecard label="NCR closure" value={pct(ncrRate, 0)} bar={ncrRate} target={target(ncrRate, T.ncr_closure)} sub={`${ncr?.closed || 0} of ${ncr?.n || 0} NCRs closed`} tone={ncrRate !== null && ncrRate < T.ncr_closure ? 'amber' : 'blue'} onClick={() => nav(reg('FND'))} />}
        {fnd && <Scorecard label="Open findings" value={open.toLocaleString()} sub={over90 ? `${over90} open for more than 90 days` : 'None open for more than 90 days'} tone={over90 ? 'red' : open ? 'amber' : 'blue'} alert={over90 > 0} onClick={() => nav('/disposition')} />}
      </ScoreRow>

      {aud && (
        <Section id="hub-aud" title="Audit programme" text={overdueAud ? `${overdueAud} planned ${overdueAud === 1 ? 'audit is' : 'audits are'} past the plan date and not yet conducted.` : 'No audit is past its plan date.'} to={reg('AUD')} link={`Audit plan ${y}`}>
          <div className="hub-grid">
            <ChartCard title={`Planned and conducted by month, ${y}`}>
              <BarChart labels={aud.byMonth.map((r) => monthName(r.m))} series={[{ label: 'Planned', data: aud.byMonth.map((r) => r.planned), color: '#6aaaf0' }, { label: 'Conducted', data: aud.byMonth.map((r) => r.conducted), color: '#1f5fbf' }]} />
            </ChartCard>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>By audit type</h3>
              <div className="hub-table"><table className="plain">
                <thead><tr><th scope="col">Type</th><th scope="col" className="num">Planned</th><th scope="col" className="num">Conducted</th><th scope="col" className="num">Past date</th></tr></thead>
                <tbody>
                  {aud.byType.map((r) => <tr key={r.k}><th scope="row">{r.k}</th><td className="num">{r.planned}</td><td className="num">{r.conducted}</td><td className={`num ${r.overdue ? 'red' : ''}`}>{r.overdue}</td></tr>)}
                  {!aud.byType.length && <tr><td colSpan={4} className="muted">No audits planned in {y}.</td></tr>}
                </tbody>
              </table></div>
            </div>
          </div>
        </Section>
      )}

      {fnd && (
        <Section id="hub-fnd" title="Findings" text={`${raised} findings raised in ${y}: ${(fnd.byType || []).map((r) => `${r.n} ${TYPE_LABEL[r.t] || r.t || 'untyped'}`).join(', ') || 'none yet'}.`} to={reg('FND')} link={`Finding register ${y}`}>
          <div className="hub-grid even">
            <ChartCard title={`Raised by month and type, ${y}`}>
              <BarChart stacked labels={months.map(monthName)} series={types.map((t) => ({ label: TYPE_LABEL[t] || t || 'Untyped', color: TYPE_COLORS[t] || '#64748b', data: months.map((m) => fnd.byMonth.find((r) => r.m === m && r.t === t)?.n || 0) }))} />
            </ChartCard>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Most frequent issue categories, {y}</h3>
              <Categories rows={fnd.categories} />
            </div>
          </div>
          <div className="card" style={{ marginTop: 12 }}>
            <h3 style={{ marginTop: 0 }}>Oldest open findings from {y}</h3>
            {fnd.open.length ? (
              <ul className="hub-open">
                {fnd.open.map((r) => (
                  <li key={r.id} {...pressable(() => nav(`/r/FND?id=${r.id}&year=${y}`))}>
                    <span className="hub-age"><b className={r.age > 90 ? 'red' : ''}>{r.age}</b><small>days</small></span>
                    <span className="grow"><b>{r.finding_no || r.report_no || r.uid}</b><small className="muted">{[r.source, fmtDate(r.date), r.actionee && `Action: ${r.actionee}`].filter(Boolean).join(' · ')}</small></span>
                    <span className={`chip ${String(r.t).toUpperCase() === 'NCR' ? 'red' : 'amber'}`}>{TYPE_LABEL[String(r.t).toUpperCase()] || r.t}</span>
                  </li>
                ))}
              </ul>
            ) : <div className="muted">Every finding raised in {y} is closed.</div>}
            {open > fnd.open.length && <div className="muted small" style={{ marginTop: 6 }}>{open - fnd.open.length} more open findings in the tracker.</div>}
          </div>
        </Section>
      )}

      <div className="hub-grid even">
        {d.feedback && (
          <Section id="hub-cfb" title="Customer feedback" text={`Feedback received in ${y}.`} to={reg('CFB')} link="Register">
            <div className="card hub-table"><table className="plain">
              <thead><tr><th scope="col">Type</th><th scope="col" className="num">Received</th><th scope="col" className="num">Open</th><th scope="col" className="num">Survey score</th></tr></thead>
              <tbody>
                {d.feedback.map((r) => <tr key={r.k}><th scope="row">{r.k}</th><td className="num">{r.n}</td><td className="num">{r.open}</td><td className="num">{/survey/i.test(r.k) ? pct(r.score, 1) : '–'}</td></tr>)}
                {!d.feedback.length && <tr><td colSpan={4} className="muted">No feedback recorded in {y}.</td></tr>}
              </tbody>
            </table></div>
          </Section>
        )}
        {d.lessons && (
          <Section id="hub-llr" title="Lessons learnt" text={`Lessons identified in ${y}.`} to="/initiatives?tab=lessons" link="Review board">
            <div className="card hub-table"><table className="plain">
              <thead><tr><th scope="col">Status</th><th scope="col" className="num">Lessons</th></tr></thead>
              <tbody>
                {d.lessons.map((r) => <tr key={r.k}><th scope="row">{statusChip(r.k)}</th><td className="num">{r.n}</td></tr>)}
                {!d.lessons.length && <tr><td colSpan={2} className="muted">No lessons recorded in {y}.</td></tr>}
              </tbody>
            </table></div>
          </Section>
        )}
      </div>
    </div>
  );
}
