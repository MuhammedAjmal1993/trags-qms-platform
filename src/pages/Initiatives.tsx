// Quality Initiatives & Department Records: Monthly Welder Awards, Quality Alerts & Memos, the lessons
// learnt capture mechanism, and the quality automation programme with its dashboards.
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Award, BellRing, BookOpen, LayoutDashboard, Plus, ArrowRight, ExternalLink, Lightbulb, FileBarChart, Upload, QrCode, RefreshCw, FileCheck2, PencilLine, SearchCheck, ClipboardCheck, Share2,
} from 'lucide-react';
import { useSWR } from '../api';
import { useApp } from '../ctx';
import { Scorecard, ScoreRow, ErrorState, Spinner, statusChip, pressable, CURRENT_YEAR } from '../components/ui';
import { MONTHS } from '../../shared/registers';
import { AWARD_FIRST_YEAR } from '../../shared/company';
import { fmtDate } from '../../shared/logic';

type Row = { id: number; data: Record<string, any> };
const TABS = [
  { k: 'awards', l: 'Monthly Welder Awards', icon: Award, module: 'culture' },
  { k: 'alerts', l: 'Quality Alerts & Memos', icon: BellRing, module: 'culture' },
  { k: 'lessons', l: 'Lessons Learnt', icon: BookOpen, module: 'findings' },
  { k: 'automation', l: 'Automation & Dashboards', icon: LayoutDashboard, module: 'culture' },
];
const open = (nav: (to: string) => void, code: string, id: number) => pressable(() => nav(`/r/${code}?id=${id}&year=`));
const monthLabel = (m: unknown) => (/^\d{4}-\d{2}/.test(String(m)) ? `${MONTHS[Number(String(m).slice(5, 7)) - 1]} ${String(m).slice(0, 4)}` : String(m || '–'));

function useRows(code: string) {
  const { data, error, reload } = useSWR<{ rows: Row[] }>(`/api/records/${code}`);
  return { rows: data?.rows, error, reload };
}
const Wait = ({ error, reload }: { error: string; reload: () => void }) => (error ? <ErrorState message={error} onRetry={reload} /> : <Spinner />);

export default function Initiatives() {
  const { can } = useApp();
  const [sp, setSp] = useSearchParams();
  const tabs = TABS.filter((t) => can(t.module));
  const tab = tabs.find((t) => t.k === sp.get('tab'))?.k || tabs[0]?.k;
  return (
    <div>
      <div className="page-head">
        <div><h1>Quality Initiatives &amp; Department Records</h1><div className="muted small">Recognition, communication, learning and automation run by the QA/QC Department.</div></div>
        {can('culture') && <Link className="btn" to="/r/INI?year=">All initiative records <ArrowRight size={14} aria-hidden /></Link>}
      </div>
      <div className="tabs qi-tabs" role="tablist" aria-label="Sections">
        {tabs.map((t) => <button key={t.k} role="tab" aria-selected={tab === t.k} className={tab === t.k ? 'on' : ''} onClick={() => setSp({ tab: t.k }, { replace: true })}><t.icon size={15} aria-hidden /> {t.l}</button>)}
      </div>
      {tab === 'awards' && <WelderAwards />}
      {tab === 'alerts' && <Alerts />}
      {tab === 'lessons' && <Lessons />}
      {tab === 'automation' && <Automation />}
      {!tab && <div className="empty">You do not have access to these records.</div>}
    </div>
  );
}

// ---------- Monthly Welder Awards (Recognition & Awards register) ----------
function WelderAwards() {
  const nav = useNavigate();
  const { can } = useApp();
  const [sp, setSp] = useSearchParams();
  const { rows, error, reload } = useRows('AWD');
  const { data: info } = useSWR<any>('/api/quality/monitoring');
  if (!rows) return <Wait error={error} reload={reload} />;
  const all = rows.filter((r) => /welder of the month/i.test(r.data.award || '') && String(r.data.period || '').slice(0, 4) >= String(AWARD_FIRST_YEAR));
  const years = Array.from({ length: CURRENT_YEAR - AWARD_FIRST_YEAR + 1 }, (_, i) => String(CURRENT_YEAR - i));
  const year = years.includes(sp.get('year') || '') ? sp.get('year')! : years[0];
  const inYear = all.filter((r) => String(r.data.period).startsWith(year));
  const months = [...new Set(inYear.map((r) => String(r.data.period)))].sort().reverse();
  const won = (r: Row) => /^(selected|winner)$/i.test(r.data.status || '');
  const selected = inYear.filter(won);
  const mech = info?.mechanism?.welderAward;
  return (
    <>
      <div className="row" style={{ marginBottom: 12, gap: 10 }}>
        <div className="years" role="group" aria-label="Award year">{years.map((y) => <button key={y} aria-pressed={y === year} onClick={() => setSp({ tab: 'awards', year: y }, { replace: true })}>{y}</button>)}</div>
        <span className="muted small">Award records start in {AWARD_FIRST_YEAR}.</span>
        <span style={{ flex: 1 }} />
        {can('culture', 'create') && <button className="primary" onClick={() => nav('/r/AWD?new=1')}><Plus size={15} aria-hidden /> Add nomination</button>}
        <Link className="btn" to={`/r/AWD?year=${year}`}>Award register</Link>
      </div>
      <ScoreRow>
        <Scorecard label={`Welders selected ${year}`} value={selected.length} />
        <Scorecard label="Nominations recorded" value={inYear.length} />
        <Scorecard label="Nomination months" value={months.length} />
      </ScoreRow>
      {mech && (
        <details className="card qi-mech">
          <summary><b>How the monthly award works</b></summary>
          <ol className="qi-steps">{mech.steps.map((s: any) => <li key={s.t}><b>{s.t}.</b> {s.d}</li>)}</ol>
          <div className="qi-crit">{mech.criteria.map((s: any) => <div key={s.t}><b>{s.t}</b><span className="muted small">{s.d}</span></div>)}</div>
          <div className="muted small">Source: {mech.source}</div>
        </details>
      )}
      {months.map((m) => {
        const list = inYear.filter((r) => String(r.data.period) === m);
        const win = list.filter(won);
        const sel = win.map((r) => String(r.data.criteria || '').match(/Selected for (\d{4}-\d{2})/)?.[1]).find(Boolean);
        return (
          <section key={m} className="card qi-month" aria-label={`Nominations of ${monthLabel(m)}`}>
            <div className="qi-month-h"><h3>{monthLabel(m)} nominations</h3><span className="muted small">{list.length} nominated · {win.length} selected{sel ? ` (${monthLabel(sel)})` : ''}</span></div>
            {win.length ? (
              <div className="qi-winners">
                {win.map((r) => (
                  <div key={r.id} className="qi-winner" {...open(nav, 'AWD', r.id)}>
                    <Award size={18} aria-hidden />
                    <span><b>{r.data.winner}</b><small>{[r.data.welder_id, r.data.craft].filter(Boolean).join(' · ')}</small><small>{[r.data.site, r.data.won].filter(Boolean).join(' · ')}</small></span>
                  </div>
                ))}
              </div>
            ) : <div className="muted">No selection is recorded for these nominations yet.</div>}
          </section>
        );
      })}
      {!months.length && <div className="empty">No welder nominations recorded for {year}.</div>}
    </>
  );
}

// ---------- Quality Alerts & Memos ----------
function Alerts() {
  const nav = useNavigate();
  const { can } = useApp();
  const [sp, setSp] = useSearchParams();
  const qam = useRows('QAM');
  const ini = useRows('INI');
  if (!qam.rows || !ini.rows) return <Wait error={qam.error || ini.error} reload={() => { qam.reload(); ini.reload(); }} />;
  // Memos recorded earlier as initiative records (type "Quality Memo") stay listed here.
  const items = [
    ...qam.rows.map((r) => ({ code: 'QAM', id: r.id, type: r.data.type, ref: r.data.ref, title: r.data.title, date: r.data.date, by: r.data.issued_by, to: r.data.audience, text: r.data.summary, action: r.data.action, status: r.data.status })),
    ...ini.rows.filter((r) => r.data.type === 'Quality Memo').map((r) => ({ code: 'INI', id: r.id, type: 'Quality Memo', ref: r.data.ref, title: r.data.title, date: r.data.start_date, by: r.data.owner, to: r.data.process, text: r.data.details, action: '', status: r.data.status })),
  ].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const type = sp.get('type') || '';
  const view = items.filter((x) => !type || x.type === type);
  return (
    <>
      <div className="row" style={{ marginBottom: 12, gap: 10 }}>
        <div className="years" role="group" aria-label="Type">
          {['', 'Quality Alert', 'Quality Memo'].map((t) => <button key={t} aria-pressed={type === t} onClick={() => setSp(t ? { tab: 'alerts', type: t } : { tab: 'alerts' }, { replace: true })}>{t ? `${t}s (${items.filter((x) => x.type === t).length})` : `All (${items.length})`}</button>)}
        </div>
        <span style={{ flex: 1 }} />
        {can('culture', 'create') && <button className="primary" onClick={() => nav('/r/QAM?new=1')}><Plus size={15} aria-hidden /> New alert or memo</button>}
        <Link className="btn" to="/r/QAM?year=">Repository table</Link>
      </div>
      {view.length ? (
        <div className="qi-list">
          {view.map((x) => (
            <article key={x.code + x.id} className="card qi-item" {...open(nav, x.code, x.id)}>
              <div className="row" style={{ justifyContent: 'space-between' }}><span className={`chip ${x.type === 'Quality Alert' ? 'amber' : 'blue'}`}>{x.type}</span>{x.status && statusChip(x.status)}</div>
              <h3>{x.title}</h3>
              <div className="muted small">{[x.ref, fmtDate(x.date), x.by && `Issued by ${x.by}`, x.to && `To ${x.to}`].filter(Boolean).join(' · ')}</div>
              {x.text && <p className="clip">{x.text}</p>}
              {x.action && <p className="small"><b>Action:</b> {x.action}</p>}
            </article>
          ))}
        </div>
      ) : (
        <div className="card state-card"><div className="state-ic info"><BellRing size={22} /></div>
          <b>{type ? `No ${type.toLowerCase()}s recorded` : 'No quality alerts or memos recorded yet'}</b>
          <div className="muted">Each issued alert or memo is kept here with its reference, date, audience, action required and attached copy.</div>
        </div>
      )}
    </>
  );
}

// ---------- Lessons learnt: capture, document, review, share ----------
const LL_STEPS = [
  { icon: PencilLine, t: '1. Capture', d: 'Record what happened, the date, WON, discipline, who raised it, and whether it worked well or needs improvement.' },
  { icon: ClipboardCheck, t: '2. Document', d: 'Add the issue or root cause, the corrective or preventive action or best practice, and who is responsible.' },
  { icon: SearchCheck, t: '3. Review', d: 'The lesson is reviewed: enter who reviewed it, the date and the outcome on the record.' },
  { icon: Share2, t: '4. Share and close', d: 'Communicate the learning to management for amendment into procedures and work practices, then set the status.' },
];
function Lessons() {
  const nav = useNavigate();
  const { can } = useApp();
  const { rows, error, reload } = useRows('LLR');
  const { data: info } = useSWR<any>(can('culture') ? '/api/quality/monitoring' : null);
  if (!rows) return <Wait error={error} reload={reload} />;
  const done = (r: Row) => /^(closed|implemented)$/i.test(r.data.status || '');
  const thisYear = (r: Row) => String(r.data.date || '').startsWith(String(CURRENT_YEAR));
  const byDate = (a: Row, b: Row) => String(b.data.date || '').localeCompare(String(a.data.date || ''));
  const cols = [
    { t: 'Awaiting review', d: 'Open, no review recorded', list: rows.filter((r) => !done(r) && !r.data.review_date) },
    { t: 'Reviewed, action open', d: 'Review recorded, not yet closed', list: rows.filter((r) => !done(r) && r.data.review_date) },
    { t: `Closed in the ${CURRENT_YEAR} list`, d: `Identified in ${CURRENT_YEAR}, closed or implemented`, list: rows.filter((r) => done(r) && thisYear(r)) },
  ];
  return (
    <>
      <ol className="qi-flow">{LL_STEPS.map((s) => <li key={s.t} className="card"><s.icon size={20} aria-hidden /><b>{s.t}</b><span className="muted small">{s.d}</span></li>)}</ol>
      {info?.mechanism?.lessons && <div className="past-note" style={{ marginBottom: 12 }}>{info.mechanism.lessons.text} ({info.mechanism.lessons.source})</div>}
      <div className="row" style={{ marginBottom: 12, gap: 10 }}>
        {can('findings', 'create') && <button className="primary" onClick={() => nav('/r/LLR?new=1')}><Plus size={15} aria-hidden /> Capture a lesson</button>}
        <Link className="btn" to="/r/LLR?year=">Lesson Learnt Register</Link>
        <span className="muted small">Rows that come from the Excel register keep following the Excel file at each sync; the review fields stay as entered here.</span>
      </div>
      <div className="qi-board">
        {cols.map((c) => (
          <section key={c.t} className="kcol" aria-label={c.t}>
            <div className="khead"><b>{c.t}</b><span className="chip">{c.list.length}</span><div className="muted small">{c.d}</div></div>
            {[...c.list].sort(byDate).slice(0, 30).map((r) => (
              <div key={r.id} className="kcard" {...open(nav, 'LLR', r.id)}>
                <div className="row" style={{ justifyContent: 'space-between' }}><b>{r.data.uid || `#${r.id}`}</b>{r.data.status && statusChip(r.data.status)}</div>
                <div className="small clip">{r.data.description}</div>
                <div className="row small muted" style={{ justifyContent: 'space-between', marginTop: 4 }}><span>{r.data.owner || 'No owner'}</span><span>{fmtDate(r.data.date)}</span></div>
              </div>
            ))}
            {!c.list.length && <div className="muted small">Nothing here.</div>}
            {c.list.length > 30 && <div className="muted small">+ {c.list.length - 30} more in the register</div>}
          </section>
        ))}
      </div>
    </>
  );
}

// ---------- Quality automation programme & QA/QC dashboards ----------
function Automation() {
  const { can } = useApp();
  const { data } = useSWR<{ looker: string | null }>('/api/quality/dashboards');
  const dash = [
    { to: '/dashboard', m: 'dashboard', icon: LayoutDashboard, t: 'Master Dashboard', d: 'Audits, findings, welding, RFI, source inspection, training, feedback and trade awards against targets.' },
    { to: '/insights', m: 'insights', icon: Lightbulb, t: 'Insights & Patterns', d: 'Recurring issues and department performance mapped to QMS procedures.' },
    { to: '/reports', m: 'reports', icon: FileBarChart, t: 'Reports & Exports', d: 'Monthly QC report for any period, register exports to Excel and charts to PowerPoint.' },
  ].filter((x) => can(x.m));
  const auto = [
    { to: '/ingest', m: 'ingest', icon: Upload, t: 'Upload Center', d: 'Excel registers are mapped by header name; documents and scans are read by AI and reviewed before saving.' },
    { to: '/qr', m: 'findings', icon: QrCode, t: 'Quick raise by QR code', d: 'Observations raised from a phone go to the QA/QC review queue before entering a register.' },
    { to: '/admin', m: 'admin', icon: RefreshCw, t: 'Register auto-sync', d: 'The QA/QC PC uploads the Excel registers to the website daily. RFI and Welding are uploaded monthly, from the 15th.' },
    { to: '/r/FND', m: 'findings', icon: FileCheck2, t: 'Controlled forms from a finding', d: 'NCR (F21) and Observation Report (F257) filled from the record; signature sections stay blank.' },
  ].filter((x) => can(x.m));
  const Card = ({ x }: { x: (typeof dash)[number] }) => (
    <Link to={x.to} className="card qi-app"><x.icon size={22} aria-hidden /><b>{x.t}</b><span className="muted small">{x.d}</span><em>Open <ArrowRight size={13} aria-hidden /></em></Link>
  );
  return (
    <>
      <h2>QA/QC dashboards</h2>
      <div className="qi-apps">
        {dash.map((x) => <Card key={x.to} x={x} />)}
        {data?.looker && <a className="card qi-app" href={data.looker} target="_blank" rel="noreferrer"><ExternalLink size={22} aria-hidden /><b>TRAGS Quality Dashboard (Looker Studio)</b><span className="muted small">The existing Looker Studio report. Opens in a new tab; access follows its own sharing settings.</span><em>Open <ExternalLink size={13} aria-hidden /></em></a>}
      </div>
      <h2 style={{ marginTop: 20 }}>Quality automation programme</h2>
      <div className="qi-apps">{auto.map((x) => <Card key={x.to} x={x} />)}</div>
    </>
  );
}
