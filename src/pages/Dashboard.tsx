import { useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Camera, Presentation, ClipboardX, AlertTriangle, Clock4, MessageSquareWarning, Flame, CalendarRange, RotateCcw, ClipboardCheck, Search, GraduationCap, LayoutGrid, PackageCheck, MessageSquareHeart, Award, History } from 'lucide-react';
import { qs, useSWR } from '../api';
import { useApp } from '../ctx';
import { ChartCard, BarChart, LineChart, DonutChart, Ring, TYPE_COLORS, snapshot, exportChartsToPptx } from '../components/Charts';
import { pct, Spinner, statusChip, Stat, CountUp, PageSkeleton, ErrorState, Scorecard, ScoreRow, YearChips, CURRENT_YEAR, isPastYear, useRemembered } from '../components/ui';
import { MONTHS } from '../../shared/registers';
import { fmtDate } from '../../shared/logic';
import { Objectives, AuditBlock, FindingsBlock } from './ExecDash';
import { WeldingTab, RfiTab, NfiTab, TrainingTab, FeedbackTab, AwardsTab, TrendTab, AuditSummary } from './DashSections';

export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4)), m = Number(from.slice(5, 7));
  const ey = Number(to.slice(0, 4)), em = Number(to.slice(5, 7));
  while ((y < ey || (y === ey && m <= em)) && out.length < 60) { out.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } }
  return out;
}
export const mLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]}-${ym.slice(2, 4)}`;

// Dashboard filters: the current year by default; the last choice is remembered and the year is kept in the URL,
// so a shared link or the browser back button returns to the same view.
export function useFilters() {
  const [sp, setSp] = useSearchParams();
  const yd = (y: string | number) => ({ from: `${y}-01-01`, to: `${y}-12-31` });
  const [saved, save] = useRemembered('dash:filters', { ...yd(CURRENT_YEAR), client: '', won: '', extint: '' });
  // The URL decides the year (so browser back/forward is exact); a remembered non-current year is
  // restored only when the page is opened fresh without one.
  const urlYear = sp.get('year');
  useEffect(() => {
    if (!urlYear && !saved.from.startsWith(String(CURRENT_YEAR))) { const p = new URLSearchParams(sp); p.set('year', saved.from.slice(0, 4)); setSp(p, { replace: true }); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const y0 = urlYear && /^\d{4}$/.test(urlYear) ? urlYear : String(CURRENT_YEAR);
  const f = saved.from.startsWith(y0) ? saved : { ...saved, ...yd(y0) };
  const setF = (n: typeof saved) => {
    save(n);
    const y = n.from.slice(0, 4);
    const p = new URLSearchParams(sp);
    if (y === String(CURRENT_YEAR) && n.to.startsWith(y)) p.delete('year'); else p.set('year', y);
    setSp(p);
  };
  const { data } = useSWR<{ clients: string[]; years: string[]; workorders: any[] }>('/api/stats/filters');
  const opts = data || { clients: [], years: [], workorders: [] };
  return { f, setF, opts };
}

export function FilterBar({ f, setF, opts }: ReturnType<typeof useFilters>) {
  const setYear = (y: string) => setF({ ...f, from: `${y}-01-01`, to: `${y}-12-31` });
  const reset = () => setF({ from: `${CURRENT_YEAR}-01-01`, to: `${CURRENT_YEAR}-12-31`, client: '', won: '', extint: '' });
  const y = f.from.slice(0, 4);
  return (
    <div className="card no-print dash-filters">
      <div className="row" style={{ alignItems: 'flex-end', gap: 8 }}>
        <YearChips value={f.from.slice(0, 4) === f.to.slice(0, 4) ? y : ''} onChange={setYear} />
        <label className="f">From<input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
        <label className="f">To<input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
        <label className="f">Client<select value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })}><option value="">All clients</option>{opts.clients.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="f">Work order<input list="dash-won" value={f.won} placeholder="All" onChange={(e) => setF({ ...f, won: e.target.value.trim() })} style={{ width: 110 }} />
          <datalist id="dash-won">{opts.workorders.map((w: any) => <option key={w.won} value={w.won}>{[w.client, w.title].filter(Boolean).join(' · ').slice(0, 80)}</option>)}</datalist></label>
        <label className="f">Ext/Int<select value={f.extint} onChange={(e) => setF({ ...f, extint: e.target.value })}><option value="">All</option><option>EXTERNAL</option><option>INTERNAL</option></select></label>
      <button className="ghost sm" onClick={reset} title="Reset filters" aria-label="Reset filters"><RotateCcw size={14} /></button>
      </div>
      {isPastYear(f.from) && f.from.slice(0, 4) === f.to.slice(0, 4) && <div className="past-note" style={{ marginTop: 6 }}>{y} is a completed year: all items are shown as completed or closed.</div>}
    </div>
  );
}

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'audits', label: 'Audits', icon: ClipboardCheck },
  { id: 'findings', label: 'Findings', icon: AlertTriangle },
  { id: 'welding', label: 'Welding', icon: Flame },
  { id: 'rfi', label: 'RFI', icon: Search },
  { id: 'nfi', label: 'Source inspection', icon: PackageCheck },
  { id: 'training', label: 'Training', icon: GraduationCap },
  { id: 'feedback', label: 'Customer feedback', icon: MessageSquareHeart },
  { id: 'awards', label: 'Trade awards', icon: Award },
  { id: 'trend', label: 'Findings: 5 years', icon: History },
];
const LEGACY: Record<string, string> = { inspection: 'welding', people: 'training' };

export default function Dashboard() {
  const flt = useFilters();
  const { f } = flt;
  const { can } = useApp();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const tab = LEGACY[sp.get('tab') || ''] || sp.get('tab') || 'overview';
  const { data: d, loading, error, reload } = useSWR<any>(`/api/stats/dashboard${qs(f)}`);
  const { data: home } = useSWR<any>('/api/stats/home');
  const root = useRef<HTMLDivElement>(null);
  const months = useMemo(() => monthsBetween(f.from, f.to), [f.from, f.to]);
  const by = (rows: any[], m: string, k: string) => Number(rows?.find((r) => r.m === m)?.[k] ?? 0);
  const period = `${fmtDate(f.from)} to ${fmtDate(f.to)}`;
  if (!d) return error ? <ErrorState message={error} onRetry={reload} /> : <PageSkeleton />;
  const k = d.kpi;
  const fType = (t: string) => months.map((m) => Number(d.findings.byMonth.find((r: any) => r.m === m && r.t === t)?.n ?? 0));
  const wrT = Number(d.targets?.repair_rate ?? 0.015);
  const wrrRate = months.map((m) => { const r = d.welding.byMonth.find((x: any) => x.m === m); return r && r.films ? r.rej / r.films : null; });
  const rfiRate = months.map((m) => { const r = d.inspections.rfi.find((x: any) => x.m === m); return r && r.n - r.canc ? r.rej / (r.n - r.canc) : null; });
  const go = (to: string) => () => nav(to);
  const yearOf = (lbl: string) => `20${lbl.slice(-2)}`;
  const bg = (I: any) => <I className="bg" size={74} />;
  const tabLabel = TABS.find((t) => t.id === tab)?.label || 'Overview';
  const subLine = `${period}${f.client ? ` · ${f.client}` : ''}${f.won ? ` · WON ${f.won}` : ''}${f.extint ? ` · ${f.extint}` : ''}`;
  const subs = [...new Set(d.audits.bySub.map((r: any) => r.k))] as string[];
  const yr = f.from.slice(0, 4);
  const fRow = (t: string) => d.findings.totals.find((r: any) => r.t === t) || { n: 0, closed: 0 };
  const fTot = (t: string) => Number(fRow(t).n || 0), fClosed = (t: string) => Number(fRow(t).closed || 0), fOpen = (t: string) => fTot(t) - fClosed(t);
  const crit = (c: string) => d.findings.heat.filter((r: any) => r.c === c).reduce((a: number, r: any) => a + r.n, 0);

  const auditPlanVsDone = <ChartCard title="Audits planned vs conducted" sub="By plan month · click a bar for the audit plan"><BarChart onPick={(l) => nav(`/r/AUD?year=${yearOf(l)}`)} labels={months.map(mLabel)} series={[{ label: 'Planned', data: months.map((m) => by(d.audits.byMonth, m, 'planned')), color: '#c7dcf5' }, { label: 'Conducted', data: months.map((m) => by(d.audits.byMonth, m, 'conducted')), color: '#1f5fbf' }]} /></ChartCard>;
  const findingsByMonth = <ChartCard title="Findings raised by month" sub="NCR / Observation · click to open"><BarChart stacked onPick={(l, t) => nav(`/r/FND?q=${encodeURIComponent(t)}&year=${yearOf(l)}`)} labels={months.map(mLabel)} series={['NCR', 'OBSERVATION'].map((t) => ({ label: t, data: fType(t), color: TYPE_COLORS[t] }))} /></ChartCard>;
  const findingsByClient = <ChartCard title="Findings by client" sub="Total vs still open · click a client"><BarChart horizontal onPick={(l) => nav(`/r/FND?q=${encodeURIComponent(l)}&year=`)} labels={d.findings.byClient.map((r: any) => r.k)} series={[{ label: 'Total', data: d.findings.byClient.map((r: any) => r.n), color: '#c7dcf5' }, { label: 'Open', data: d.findings.byClient.map((r: any) => r.open), color: '#f43f5e' }]} /></ChartCard>;
  const ageing = <ChartCard title="Open findings ageing" sub="All open findings, days since issue · click for the tracker"><BarChart onPick={() => nav('/disposition')} labels={['≤ 30 d', '31–60 d', '61–90 d', '> 90 d']} series={[{ label: 'Open findings', data: [k.aging?.d30, k.aging?.d60, k.aging?.d90, k.aging?.over90].map(Number), color: '#f59e0b' }]} /></ChartCard>;
  const wrr = <ChartCard title="Weld repair rate (film based)" sub="Rejected films / films RT'd"><LineChart pct labels={months.map(mLabel)} series={[{ label: 'Repair rate', data: wrrRate, color: '#7c3aed' }, { label: `Target ${(wrT * 100).toFixed(1)}%`, data: months.map(() => wrT), color: '#f43f5e', dashed: true }]} /></ChartCard>;

  return (
    <div ref={root} className="page">
      <div className="page-head">
        <div><div className="eyebrow">Monitor & Insights</div><h1>Master Dashboard</h1><div className="sub row" style={{ gap: 6 }}><CalendarRange size={13} />{subLine} {loading && <Spinner />}</div></div>
        <div className="row no-print">
          <button onClick={() => root.current && snapshot(root.current, `QA-QC Dashboard ${tabLabel} ${period}`)}><Camera size={15} /> Snapshot</button>
          {can('reports', 'export') || can('dashboard', 'export') ? <button className="primary" onClick={() => root.current && exportChartsToPptx(root.current, `TRAGS QA/QC Dashboard · ${tabLabel}`, period)}><Presentation size={15} /> Export to PowerPoint</button> : null}
        </div>
      </div>
      <div className="tabs no-print" role="tablist" aria-label="Dashboard sections">{TABS.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => { const p = new URLSearchParams(sp); if (t.id === 'overview') p.delete('tab'); else p.set('tab', t.id); setSp(p); }}><t.icon size={14} aria-hidden /> {t.label}</button>)}</div>
      {error && <div className="card row small" role="alert" style={{ marginBottom: 12, borderColor: '#f6c6d0', color: '#9f1239' }}>Showing the last loaded figures: {error} <button className="sm" onClick={reload}>Retry</button></div>}
      <FilterBar {...flt} />

      {tab === 'overview' && (
        <div className="stagger" key="ov">
          <div className="ex">
            <Objectives k={k} t={d.targets} onOpen={(to) => nav(to)} />
            <div className="ex-grid">
              <AuditBlock d={d} k={k} onOpen={(to) => nav(to)} />
              <FindingsBlock k={k} ncrOpen={fOpen('NCR')} obsOpen={fOpen('OBSERVATION')} onOpen={(to) => nav(to)} yr={yr} />
            </div>
          </div>
          <h2 className="sec-h">Trends</h2>
          <div className="cards wide">
            {findingsByMonth}
            {auditPlanVsDone}
            {ageing}
            {wrr}
          </div>
          <h2 className="sec-h">Details</h2>
          <AuditSummary rows={d.audSummary || []} />
          {home && (
            <div className="cards wide" style={{ marginTop: 14 }}>
              <div className="card"><h2 className="row"><Clock4 size={16} color="#e11d48" /> Overdue findings</h2>
                <table className="plain"><thead><tr><th>Finding</th><th>Client / WON</th><th>Actionee</th><th>Age</th></tr></thead><tbody>
                  {home.pending.overdueFindings.slice(0, 10).map((x: any) => <tr key={x.id} style={{ cursor: 'pointer' }} onClick={go(`/r/FND?id=${x.id}`)}><td><b>{x.finding_type}</b> {x.finding_no || x.report_no}</td><td>{x.client} <span className="muted small">{x.won}</span></td><td>{x.actionee || <span className="muted">–</span>}</td><td><span className="chip red">{x.age} d</span></td></tr>)}
                </tbody></table>
                {!home.pending.overdueFindings.length && <div className="empty">No overdue findings.</div>}
              </div>
              <div className="card"><h2 className="row"><ClipboardX size={16} color="#e11d48" /> Overdue and upcoming audits</h2>
                <table className="plain"><thead><tr><th>Date</th><th>Type</th><th>Client / WON</th><th>Status</th></tr></thead><tbody>
                  {[...home.pending.audits.map((a: any) => ({ ...a, late: true })), ...d.audits.upcoming.slice(0, 8)].slice(0, 12).map((a: any) => <tr key={a.id} style={{ cursor: 'pointer' }} onClick={go(`/r/AUD?id=${a.id}`)}><td>{fmtDate(a.plan_date)}</td><td>{a.sub_category}</td><td>{a.client} <span className="muted small">{a.won}</span></td><td>{a.late ? <span className="chip red">Overdue</span> : statusChip(a.status)}</td></tr>)}
                </tbody></table>
                {!home.pending.audits.length && !d.audits.upcoming.length && <div className="empty">Nothing overdue or due in 60 days.</div>}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'audits' && (
        <div className="stagger" key="au">
          <div className="ex" style={{ marginBottom: 12 }}><AuditBlock d={d} k={k} onOpen={(to) => nav(to)} /></div>
          <div className="cards wide" style={{ marginBottom: 14 }}>
            <div className="card chart-card" data-title="Planned / Actual / Pending by audit type">
              <h3>Planned / Actual / Pending by audit type</h3>
              <table className="plain"><thead><tr><th>Type</th><th className="num">Planned</th><th className="num">Actual</th><th className="num">Pending</th><th className="num">Cancelled / postponed</th><th>Completion</th></tr></thead><tbody>
                {d.audits.matrix.map((r: any) => <tr key={r.k}><td><b>{r.k}</b></td><td className="num">{r.planned}</td><td className="num">{r.actual}</td><td className="num" style={{ color: r.pending ? '#be123c' : undefined }}>{r.pending}</td><td className="num">{r.cancelled}</td><td style={{ minWidth: 120 }}><div className="meter"><i style={{ width: `${r.planned ? (r.actual / r.planned) * 100 : 0}%`, background: 'var(--grad)' }} /></div><span className="small muted">{pct(r.planned ? r.actual / r.planned : null)}</span></td></tr>)}
              </tbody></table>
            </div>
            <div className="card chart-card" data-title="Auditor summary">
              <h3>Auditor summary</h3>
              <div style={{ maxHeight: 300, overflow: 'auto' }}><table className="plain"><thead><tr><th>Auditor</th><th className="num">Planned</th><th className="num">Conducted</th><th className="num">NCR</th><th className="num">OBS</th></tr></thead><tbody>
                {d.audits.auditors.map((r: any) => <tr key={r.k}><td>{r.k}</td><td className="num">{r.n}</td><td className="num">{r.done}</td><td className="num">{r.ncr}</td><td className="num">{r.obs}</td></tr>)}
              </tbody></table></div>
            </div>
          </div>
          <div className="cards wide">
            {auditPlanVsDone}
            <ChartCard title="Audits by type" sub="Audit / Surveillance / QWA, internal vs external">
              <BarChart stacked labels={subs} series={['EXTERNAL', 'INTERNAL'].map((e, i) => ({ label: e, color: i ? '#38bdf8' : '#1f5fbf', data: subs.map((x) => Number(d.audits.bySub.find((r: any) => r.k === x && r.e === e)?.n ?? 0)) }))} />
            </ChartCard>
            <div className="card chart-card" data-title="Upcoming audits (next 60 days)">
              <div className="row" style={{ justifyContent: 'space-between' }}><h3>Upcoming audits (next 60 days)</h3><a className="no-snap small" href="/r/AUD">Audit Plan →</a></div>
              <div style={{ maxHeight: 260, overflow: 'auto' }}>
                <table className="plain"><thead><tr><th>Date</th><th>Type</th><th>Client / WON</th><th>Process</th><th>Status</th></tr></thead><tbody>
                  {d.audits.upcoming.map((a: any) => <tr key={a.id} onClick={go(`/r/AUD?id=${a.id}`)} style={{ cursor: 'pointer' }}><td>{fmtDate(a.plan_date)}</td><td>{a.sub_category} <span className="muted small">{a.ext_int}</span></td><td>{a.client} <span className="muted small">{a.won}</span></td><td>{a.process}</td><td>{statusChip(a.status)}</td></tr>)}
                </tbody></table>
                {!d.audits.upcoming.length && <div className="empty">No audits planned in the next 60 days.</div>}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'findings' && (
        <div className="stagger" key="fi">
          {(['NCR', 'OBSERVATION'] as const).map((t) => (
            <ScoreRow key={t} label={t === 'NCR' ? 'NCR' : 'Observations'}>
              <Stat tone="blue" n={<CountUp value={fTot(t)} />} t={t === 'NCR' ? 'NCR count' : 'Observation count'} d="Raised in period" onClick={go(`/r/FND?q=${t}&year=${yr}`)} />
              <Stat tone="grey" n={<CountUp value={fClosed(t)} />} t="Closed" />
              <Stat tone={fOpen(t) ? (t === 'NCR' ? 'red' : 'amber') : 'blue'} n={<CountUp value={fOpen(t)} />} t="Open" onClick={go('/disposition')} />
              {t === 'NCR'
                ? <Scorecard label="NCR closure rate" value={pct(k.ncr_closure)} bar={k.ncr_closure} target={tgt(k.ncr_closure, d.targets.ncr_closure, true)} />
                : <Scorecard label="Observation closure rate" value={pct(fTot(t) ? fClosed(t) / fTot(t) : null)} bar={fTot(t) ? fClosed(t) / fTot(t) : null} />}
            </ScoreRow>
          ))}
          <ScoreRow label="Close-out and risk">
            <Stat tone="blue" n={k.avg_closeout === null || k.avg_closeout === undefined ? '–' : <CountUp value={k.avg_closeout} fmt={(n) => n.toFixed(1)} />} t="Avg close-out (days)" d="Issue to close, closed in period" />
            <Stat tone={k.aging?.over90 ? 'red' : 'blue'} n={<CountUp value={k.aging?.over90 ?? 0} />} t="Open over 90 days" d="All open findings" onClick={go('/disposition')} />
            {['High', 'Medium', 'Low'].map((c) => <Stat key={c} tone={c === 'High' && crit(c) ? 'red' : c === 'Medium' && crit(c) ? 'amber' : 'blue'} n={<CountUp value={crit(c)} />} t={`Severity: ${c}`} />)}
          </ScoreRow>
          <div className="cards wide">
            {findingsByMonth}
            <ChartCard title="Findings by source" sub="Audit, surveillance, QWA, inspection">
              <BarChart labels={d.findings.bySub.map((r: any) => r.k)} series={[{ label: 'Raised', data: d.findings.bySub.map((r: any) => r.n), color: '#1f5fbf' }, { label: 'Closed', data: d.findings.bySub.map((r: any) => r.closed), color: '#64748b' }]} />
            </ChartCard>
            {findingsByClient}
            <ChartCard title="Findings by process / area">
              <BarChart horizontal labels={d.findings.byProcess.map((r: any) => r.k)} series={[{ label: 'Findings', data: d.findings.byProcess.map((r: any) => r.n), color: '#7c3aed' }]} />
            </ChartCard>
            {ageing}
            <ChartCard title="Findings: external vs internal">
              <DonutChart labels={d.findings.byExt.map((r: any) => r.k)} data={d.findings.byExt.map((r: any) => r.n)} center="Findings" />
            </ChartCard>
            <ChartCard title="Issue categories (recurring themes)" sub="Classification from the 5-year analysis and keyword rules">
              <BarChart horizontal labels={d.findings.byCategory.map((r: any) => r.k)} series={[{ label: 'Findings', data: d.findings.byCategory.map((r: any) => r.n), color: '#1f5fbf' }, { label: 'Open', data: d.findings.byCategory.map((r: any) => r.open), color: '#f43f5e' }]} />
            </ChartCard>
            <HeatCard rows={d.findings.heat} />
            <div className="card chart-card" data-title="Open findings by actionee">
              <h3>Open findings by actionee</h3>
              <div style={{ maxHeight: 300, overflow: 'auto' }}><table className="plain"><thead><tr><th>Actionee</th><th className="num">Raised</th><th className="num">Open</th><th className="num">Open &gt; 90 d</th></tr></thead><tbody>
                {d.findings.actionee.map((r: any) => <tr key={r.k}><td>{r.k}</td><td className="num">{r.n}</td><td className="num">{r.open ? <span className="chip amber">{r.open}</span> : 0}</td><td className="num">{r.over90 ? <span className="chip red">{r.over90}</span> : 0}</td></tr>)}
              </tbody></table></div>
            </div>
          </div>
        </div>
      )}

      {tab === 'welding' && <WeldingTab f={f} months={months} target={wrT} />}
      {tab === 'rfi' && <RfiTab f={f} d={d} months={months} />}
      {tab === 'nfi' && <NfiTab f={f} months={months} />}
      {tab === 'training' && <TrainingTab f={f} d={d} months={months} />}
      {tab === 'feedback' && <FeedbackTab f={f} d={d} months={months} />}
      {tab === 'awards' && <AwardsTab f={f} />}
      {tab === 'trend' && <TrendTab f={f} />}
    </div>
  );
}

function HeatCard({ rows }: { rows: { k: string; c: string; n: number }[] }) {
  const crits = ['High', 'Medium', 'Low', '(blank)'].filter((c) => rows.some((r) => r.c === c));
  const locs = Array.from(new Set(rows.map((r) => r.k)));
  const tot = (l: string) => rows.filter((r) => r.k === l).reduce((a, r) => a + r.n, 0);
  locs.sort((a, b) => tot(b) - tot(a));
  const max = Math.max(1, ...rows.map((r) => r.n));
  const col = (c: string, n: number) => { const a = 0.12 + (n / max) * 0.8; return c === 'High' ? `rgba(244,63,94,${a})` : c === 'Medium' ? `rgba(245,158,11,${a})` : c === 'Low' ? `rgba(20,184,166,${a})` : `rgba(100,116,139,${a})`; };
  return (
    <div className="card chart-card" data-title="Findings heat map: location x criticality">
      <h3>Findings heat map: location × criticality</h3>
      <div style={{ maxHeight: 300, overflow: 'auto' }}><table className="plain"><thead><tr><th>Location</th>{crits.map((c) => <th key={c} className="num">{c}</th>)}<th className="num">Total</th></tr></thead><tbody>
        {locs.slice(0, 14).map((l) => <tr key={l}><td>{l}</td>{crits.map((c) => { const n = rows.find((r) => r.k === l && r.c === c)?.n || 0; return <td key={c} className="num" style={{ background: n ? col(c, n) : undefined, fontWeight: n ? 700 : 400 }}>{n || ''}</td>; })}<td className="num"><b>{tot(l)}</b></td></tr>)}
      </tbody></table></div>
    </div>
  );
}


// Target line for a scorecard: "higher is better" (hi) or "lower is better".
export function tgt(v: number | null | undefined, t: number | undefined, hi: boolean, dp = 0) {
  if (t === undefined || t === null) return undefined;
  const has = v !== null && v !== undefined && !Number.isNaN(v);
  return { text: `Target ${hi ? '≥' : '≤'} ${pct(t, dp)}`, met: has ? (hi ? v! >= t : v! <= t) : null, mark: hi ? t : 0.5 };
}
