import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, fileUrl, useSWR } from '../api';
import { useApp } from '../ctx';
import { Spinner, Drawer, Modal, statusChip, FileDrop, ErrorState, pressable } from '../components/ui';
import { snapshot, exportChartsToPptx, ChartCard, BarChart, DonutChart } from '../components/Charts';
import { HUBS } from '../nav';
import { fmtDate } from '../../shared/logic';
import { compressImage } from '../lib/images';
import { Search } from 'lucide-react';
import { COMPANY_NAME } from '../../shared/company';

// Loads one register's rows with error and retry state (read-only views).
function useRows(code: string) {
  const { data, error, reload } = useSWR<{ rows: any[] }>(`/api/records/${code}`);
  return { rows: data ? data.rows : null, error, reload };
}

// ---------- Hub overview ----------
export function Hub() {
  const { hub = '' } = useParams();
  const h = HUBS[hub];
  const { registers } = useApp();
  const nav = useNavigate();
  const [c, setC] = useState<any[]>([]);
  useEffect(() => { api.get('/api/stats/hubcounts').then(setC).catch(() => {}); }, []);
  if (!h) return <div className="empty">Unknown hub.</div>;
  const cm = Object.fromEntries(c.map((x) => [x.register, x]));
  return (
    <div>
      <div className="page-head"><div><h1>{h.title}</h1><div className="muted small">{h.text}</div></div><div className="row">{h.links.map((l) => <button key={l.to} onClick={() => nav(l.to)}>{l.label}</button>)}</div></div>
      <div className="cards">
        {h.registers.map((code) => {
          const r = registers.find((x) => x.code === code);
          if (!r) return null;
          const s = cm[code] || {};
          return (
            <div key={code} className="card hubcard" onClick={() => nav(code === 'TLB' ? '/library' : `/r/${code}`)}>
              <h3>{r.name.replace(/^\d+\s/, '')}</h3>
              <div className="row" style={{ gap: 18, marginTop: 6 }}>
                <div><div className="big">{s.total ?? 0}</div><div className="muted small">records</div></div>
                <div><div className="big">{s.open ?? 0}</div><div className="muted small">open / active</div></div>
                <div><div className={`big ${s.overdue ? 'red' : ''}`}>{s.overdue ?? 0}</div><div className="muted small">overdue</div></div>
              </div>
              <div className="muted small" style={{ marginTop: 6 }}>Last update {s.last ? s.last.slice(0, 16) : '–'} UTC</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Disposition & RCA tracker ----------
const STAGES = [
  { k: 'await', l: 'Awaiting disposition', hint: 'Open, no root cause or corrective action yet' },
  { k: 'disp', l: 'Disposition received', hint: 'Root cause / CA proposed, approval pending' },
  { k: 'impl', l: 'CA approved · implementing', hint: 'Approved, close-out pending' },
  { k: 'eff', l: 'Closed · effectiveness pending', hint: 'Closed, effectiveness check not recorded' },
  { k: 'done', l: 'Verified effective', hint: 'Closed and effective' },
];
function stageOf(d: any): string {
  const closed = /^(closed|cancelled)$/i.test(d.status || '');
  if (closed) return /^effective$/i.test(d.effectiveness_result || '') ? 'done' : 'eff';
  if (d.ca_approval_date) return 'impl';
  if ((d.root_cause || '').trim() || (d.corrective_action || '').trim()) return 'disp';
  return 'await';
}
const age = (iso?: string) => (iso ? Math.floor((Date.now() - new Date(iso + 'T00:00:00Z').getTime()) / 86400000) : null);

export function Disposition() {
  const nav = useNavigate();
  const { rows, error, reload } = useRows('FND');
  const [f, setF] = useState({ type: '', client: '', q: '', year: String(new Date().getFullYear()) });
  const view = useMemo(() => (rows || []).filter((r) => {
    const d = r.data;
    if (f.type && String(d.finding_type).toUpperCase() !== f.type) return false;
    if (f.client && d.client !== f.client) return false;
    if (f.year && !String(d.issue_date || '').startsWith(f.year) && !(stageOf(d) !== 'done' && stageOf(d) !== 'eff')) return false;
    if (f.q && !JSON.stringify(d).toLowerCase().includes(f.q.toLowerCase())) return false;
    return true;
  }), [rows, f]);
  if (!rows) return error ? <ErrorState message={error} onRetry={reload} /> : <Spinner />;
  const clients = [...new Set(rows.map((r) => r.data.client).filter(Boolean))].sort();
  const by = (k: string) => view.filter((r) => stageOf(r.data) === k);
  const closedRows = view.filter((r) => /closed/i.test(r.data.status) && r.data.issue_date && r.data.closeout_date);
  const within90 = closedRows.filter((r) => (new Date(r.data.closeout_date).getTime() - new Date(r.data.issue_date).getTime()) / 86400000 <= 90).length;
  const appr = view.filter((r) => r.data.ca_approval_date && r.data.issue_date);
  const within14 = appr.filter((r) => (new Date(r.data.ca_approval_date).getTime() - new Date(r.data.issue_date).getTime()) / 86400000 <= 14).length;
  const withRca = view.filter((r) => (r.data.root_cause || '').trim()).length;
  return (
    <div>
      <div className="page-head"><div><h1>Disposition &amp; RCA Tracker</h1><div className="muted small">Every NCR, CAR and observation from issue to verified close-out. Timelines: CA proposed within 14 days, implemented within 90 days (QSP-07 §8.4); observation root cause within 15 days (QSP-21 §8.2).</div></div></div>
      <div className="row card" style={{ padding: 10, marginBottom: 12 }}>
        <label className="f">Issued in<select value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })}><option value="">All years</option>{[0, 1, 2, 3].map((i) => <option key={i}>{new Date().getFullYear() - i}</option>)}</select></label>
        <label className="f">Type<select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="">All</option><option>NCR</option><option>OBSERVATION</option><option>AFI</option></select></label>
        <label className="f">Client<select value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })}><option value="">All</option>{clients.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="f">Search<input value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /></label>
        <span className="muted small">Open items of earlier years stay visible.</span>
      </div>
      <div className="kpis">
        <div className="kpi"><div className="l">In scope</div><div className="v">{view.length}</div></div>
        <div className="kpi amber"><div className="l">Open</div><div className="v">{view.filter((r) => !/closed|cancelled/i.test(r.data.status)).length}</div></div>
        <div className="kpi"><div className="l">Root cause recorded</div><div className="v">{view.length ? Math.round((withRca / view.length) * 100) : 0}%</div></div>
        <div className={`kpi ${appr.length && within14 / appr.length < 0.8 ? 'red' : 'green'}`}><div className="l">CA approved ≤ 14 days</div><div className="v">{appr.length ? Math.round((within14 / appr.length) * 100) + '%' : '–'}</div><div className="s">{within14}/{appr.length}</div></div>
        <div className={`kpi ${closedRows.length && within90 / closedRows.length < 0.8 ? 'red' : 'green'}`}><div className="l">Closed ≤ 90 days</div><div className="v">{closedRows.length ? Math.round((within90 / closedRows.length) * 100) + '%' : '–'}</div><div className="s">{within90}/{closedRows.length}</div></div>
      </div>
      <div className="kanban">
        {STAGES.map((s) => (
          <div key={s.k} className="kcol">
            <div className="khead"><b>{s.l}</b><span className="chip">{by(s.k).length}</span><div className="muted small">{s.hint}</div></div>
            {by(s.k).slice(0, 60).map((r) => {
              const d = r.data, a = age(d.issue_date);
              return (
                <div key={r.id} className="kcard" onClick={() => nav(`/r/FND?id=${r.id}&year=`)}>
                  <div className="row" style={{ justifyContent: 'space-between' }}><b>{d.finding_no || d.report_no || d.uid}</b><span className={`chip ${String(d.finding_type).toUpperCase() === 'NCR' ? 'red' : 'amber'}`}>{d.finding_type}</span></div>
                  <div className="small">{d.client} · {d.won}</div>
                  <div className="small muted clip">{d.description}</div>
                  <div className="row small" style={{ justifyContent: 'space-between', marginTop: 4 }}><span>{d.actionee || d.recipient || '—'}</span>{a !== null && s.k !== 'done' && s.k !== 'eff' && <span className={a > 90 ? 'red' : a > 30 ? 'amber-t' : ''}>{a} d</span>}</div>
                </div>
              );
            })}
            {by(s.k).length > 60 && <div className="muted small">+ {by(s.k).length - 60} more (use filters)</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Organization chart ----------
// Role colour of a card, from the designation (the register has no separate role field).
const LEGEND: [string, string][] = [['r-mgr', 'QA/QC Manager'], ['r-pm', 'Project managers'], ['r-lead', 'Leads & engineers'], ['r-weld', 'Welding / mechanical'], ['r-ei', 'E&I'], ['r-civil', 'Civil'], ['r-coat', 'Painting / coating'], ['r-admin', 'Coordination & documents'], ['r-team', 'Team']];
function roleClass(r: any): string {
  const d = String(r.data.designation || '').toLowerCase();
  if (r.box) return 'r-team';
  if (/^qa\/qc manager$/.test(d.trim())) return 'r-mgr';
  if (/manager/.test(d)) return 'r-pm';
  if (/coordinator|assistant|controller|operator|secretary|admin/.test(d)) return 'r-admin';
  if (/engineer|lead|superintendent|supervisor/.test(d)) return 'r-lead';
  if (/e&i|electrical|instrument/.test(d)) return 'r-ei';
  if (/civil/.test(d)) return 'r-civil';
  if (/paint|coat/.test(d)) return 'r-coat';
  return 'r-weld';
}

export function OrgChart() {
  const nav = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  const { rows, error, reload } = useRows('PPL');
  const [site, setSite] = useState('');
  const [issuedOpen, setIssuedOpen] = useState(false);
  const [closed, setClosed] = useState<Set<string>>(new Set());
  // The signed-off chart image from the Document Library, shown beside the live chart (hidden without access).
  const { data: docs } = useSWR<any[]>('/api/documents');
  if (!rows) return error ? <ErrorState message={error} onRetry={reload} /> : <Spinner />;
  const active = rows.filter((r) => !/resigned|terminated|transferred|^left|not on current/i.test(r.data.status || '') && (!site || r.data.site === site));
  // "Reports to" may hold the manager's employee number or name; both resolve to the manager's record.
  const key = (r: any) => String(r.id);
  const norm = (v: unknown) => String(v || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const byRef = new Map<string, any>();
  for (const r of active) { if (r.data.emp_no) byRef.set(norm(r.data.emp_no), r); if (r.data.name) byRef.set(norm(r.data.name), r); }
  const kids = new Map<string, any[]>();
  const roots: any[] = [];
  const add = (m: any, r: any) => (kids.get(key(m)) || kids.set(key(m), []).get(key(m))!).push(r);
  // A "Reports to" value that is not a person on the list (the General Manager, or a team such as
  // "TRAGS Fab Shop (QA/QC)") becomes its own box, so the chart keeps the issued structure.
  const boxes = new Map<string, any>();
  for (const r of active) {
    const m = byRef.get(norm(r.data.reports_to));
    if (m && m.id !== r.id) { add(m, r); continue; }
    const label = String(r.data.reports_to || '').trim();
    if (!label || m) { roots.push(r); continue; }
    let box = boxes.get(norm(label));
    if (!box) {
      const gm = label.match(/^(.*?)\s*\(general manager\)$/i);
      box = { id: `box:${norm(label)}`, box: true, team: !gm, data: { name: gm ? gm[1] : label.replace(/\s*\(QA\/QC\)$/i, ''), designation: gm ? 'General Manager' : 'QA/QC team' } };
      boxes.set(norm(label), box);
    }
    add(box, r);
  }
  const manager = active.find((r) => /^qa\/qc manager$/i.test(String(r.data.designation || '').trim()));
  for (const box of boxes.values()) { if (box.team && manager) add(manager, box); else roots.push(box); }
  // Chart root: the QA/QC Manager. Everyone placed under a manager, and the team boxes, hang below him.
  const size = (r: any): number => (kids.get(key(r)) || []).reduce((n, k) => n + 1 + size(k), 0);
  const rank = (r: any) => (r.box ? 1 : /manager/i.test(r.data.designation || '') ? 0 : kids.has(key(r)) ? 2 : 3);
  for (const list of kids.values()) list.sort((a, b) => rank(a) - rank(b) || size(b) - size(a));
  const others = roots.filter((r) => r !== manager);
  const unplaced = others.filter((r) => !kids.has(key(r)) && !r.box);
  const rootKids = [...(manager ? kids.get(key(manager)) || [] : []), ...others.filter((r) => kids.has(key(r)) || r.box)];
  rootKids.sort((a, b) => rank(a) - rank(b) || size(b) - size(a));
  const top = manager || { id: 'root', data: { name: 'Rajesh Verma', designation: 'QA/QC Manager' }, box: true, virtual: true };
  kids.set(key(top), rootKids);
  const chartDoc = (docs || []).find((x: any) => /organi[sz]ation chart/i.test(x.title || '') && x.r2_key && x.status !== 'Withdrawn');
  const since = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  const joiners = rows.filter((r) => (r.data.join_date || '') >= since);
  const leavers = rows.filter((r) => (r.data.exit_date || '') >= since);
  const sites = [...new Set(rows.map((r) => r.data.site).filter(Boolean))].sort();
  const count = (k: string) => Object.entries(active.reduce((m: any, r) => { const v = r.data[k] || '(blank)'; m[v] = (m[v] || 0) + 1; return m; }, {})).sort((a: any, b: any) => b[1] - a[1]);
  const toggle = (id: string) => setClosed((c) => { const n = new Set(c); if (!n.delete(id)) n.add(id); return n; });
  // A plain function, not a component: expanding a branch must not remount the whole tree.
  // Children that are all people without a team of their own (the inspectors) stack in one column;
  // managers and leads sit side by side in a branch row.
  const node = (r: any, depth: number): ReactNode => {
    const under = depth < 6 ? kids.get(key(r)) || [] : [];
    const open = !closed.has(key(r));
    const stack = under.length > 0 && under.every((k) => !(kids.get(key(k)) || []).length);
    return (
      <li key={r.id} className={`oc ${r.virtual ? '' : roleClass(r)}`}>
        <div className="ocard-wrap">
          <div className={`ocard ${r.box ? 'obox' : ''}`} {...(r.box ? {} : pressable(() => nav(`/r/PPL?id=${r.id}&year=`)))}>
            <b>{r.data.name}</b><span className="orole">{r.data.designation}</span>
            {(r.data.discipline || r.data.site) && <span className="osite">{[r.data.discipline, r.data.site].filter(Boolean).join(' · ')}</span>}
          </div>
          {under.length > 0 && <button type="button" className="ocount" onClick={() => toggle(key(r))} aria-expanded={open} aria-label={`${open ? 'Collapse' : 'Expand'} the team of ${r.data.name}`}>{open ? '−' : '+'} {under.length}</button>}
        </div>
        {under.length > 0 && open && <ul className={stack ? 'ostack' : ''}>{under.map((k) => node(k, depth + 1))}</ul>}
      </li>
    );
  };
  return (
    <div ref={ref}>
      <div className="page-head">
        <div><h1>QA/QC Organization Chart</h1><div className="muted small">Built from the Resource List (Reports To). Updates as people join, move or leave.</div></div>
        <div className="row no-print"><select value={site} onChange={(e) => setSite(e.target.value)}><option value="">All sites</option>{sites.map((s) => <option key={s}>{s}</option>)}</select><button onClick={() => ref.current && snapshot(ref.current, 'QA-QC Organization Chart')}>Snapshot</button><button className="primary" onClick={() => nav('/r/PPL')}>Resource list</button></div>
      </div>
      <div className="kpis">
        <div className="kpi"><div className="l">Active headcount</div><div className="v">{active.length}</div></div>
        <div className="kpi green"><div className="l">Joined (90 d)</div><div className="v">{joiners.length}</div></div>
        <div className="kpi amber"><div className="l">Left (90 d)</div><div className="v">{leavers.length}</div></div>
        {count('site').slice(0, 4).map(([k, v]: any) => <div key={k} className="kpi"><div className="l">{k}</div><div className="v">{v}</div></div>)}
      </div>
      {!active.length ? <div className="empty">Add people to the QA/QC Resource List (import the inspector master list in the Upload Center) to build the chart.</div> : (
        <>
          <div className="card org">
            <div className="org-tools no-print">
              <button className="sm" onClick={() => setClosed(new Set())}>Expand all</button>
              <button className="sm" onClick={() => setClosed(new Set([...kids.entries()].filter(([k, v]) => k !== key(top) && v.some((x) => !(kids.get(key(x)) || []).length)).map(([k]) => k)))}>Collapse to managers</button>
              <span className="muted small">Colour shows the role. Select a card to open the person's record.</span>
            </div>
            <div className="olegend no-print" aria-label="Colour key">{LEGEND.map(([c, t]) => <span key={c} className={`oc ${c}`}><i />{t}</span>)}</div>
            <div className="otree-scroll"><ul className="otree" aria-label="Reporting lines, top-down">{node(top, 0)}</ul></div>
          </div>
          {unplaced.length > 0 && (
            <div className="card" style={{ marginTop: 12 }}>
              <h3>Site inspectors and staff without a recorded line manager ({unplaced.length})</h3>
              <div className="muted small" style={{ marginBottom: 8 }}>Fill "Reports to" in the Resource List to place them in the chart.</div>
              <div className="chips-wrap">{unplaced.map((r) => <span key={r.id} className="chip" style={{ cursor: 'pointer' }} {...pressable(() => nav(`/r/PPL?id=${r.id}&year=`))}>{r.data.name} · {r.data.designation || '–'}</span>)}</div>
            </div>
          )}
          {chartDoc && (
            <details className="card org-issued" style={{ marginTop: 12 }} onToggle={(e) => setIssuedOpen((e.target as HTMLDetailsElement).open)}>
              <summary><b>Issued chart: {chartDoc.title}</b></summary>
              {issuedOpen && <>
                <div className="muted small" style={{ margin: '8px 0' }}>The signed chart as issued. It can be older than the Resource List above; <a href={fileUrl(chartDoc.r2_key)} target="_blank" rel="noreferrer">open it full size</a>.</div>
                {/^image\//.test(chartDoc.mime || '') || /\.(png|jpe?g|webp)$/i.test(chartDoc.filename || '')
                  ? <img src={fileUrl(chartDoc.r2_key)} alt={chartDoc.title} style={{ width: '100%', borderRadius: 10, display: 'block' }} /> : null}
              </>}
            </details>
          )}
        </>
      )}
      <div className="cards" style={{ marginTop: 12 }}>
        <ChartCard title="Headcount by designation"><BarChart horizontal labels={count('designation').map((x: any) => x[0])} series={[{ label: 'People', data: count('designation').map((x: any) => x[1]) }]} /></ChartCard>
        <ChartCard title="Headcount by discipline"><DonutChart labels={count('discipline').map((x: any) => x[0])} data={count('discipline').map((x: any) => x[1])} /></ChartCard>
      </div>
    </div>
  );
}

// ---------- Training library ----------
// The material register has no scope column: a topic that names a project (or project editions) is
// project-specific, every other topic applies to its department process.
const PROJECT_TOPIC = /project editions?|\bBMS\b|desalter|\bWWTP\b|\bboiler\b|\bproject (civil|quality plan)/i;
function TopicSummary({ t, onClose }: { t: any; onClose: () => void }) {
  const project = PROJECT_TOPIC.test(t.title || '');
  const area = t.category || 'Other';
  return (
    <Modal title={t.title} onClose={onClose}>
      <dl className="tm-meta">
        <div><dt>Duration</dt><dd>{t.duration_hrs ? `${t.duration_hrs} h` : 'Not recorded'}</dd></div>
        <div><dt>Scope</dt><dd>{project ? 'Project-specific' : 'Process-specific'}</dd></div>
        <div><dt>Process / function</dt><dd>{area}</dd></div>
        <div><dt>Reference</dt><dd>{t.ref || '–'}</dd></div>
      </dl>
      <h3>Overview</h3>
      <p>{t.overview || `${t.title}. Training material of the ${area} process${t.audience ? `, intended for: ${t.audience}` : ''}.`}</p>
      <p className="muted small">{[t.level && `Level: ${t.level}`, t.format && `Format: ${t.format}`, t.owner && `Owner: ${t.owner}`, t.status && `Status: ${t.status}`, t.tags].filter(Boolean).join(' · ')}</p>
      <p className="muted small">Scope is read from the topic title; the material register does not record it.</p>
      {/^https?:/.test(t.link || '') ? <a className="btn" href={t.link} target="_blank" rel="noreferrer">Open material</a> : t.link ? <p className="small">Location: {t.link}</p> : null}
    </Modal>
  );
}

export function Library() {
  const { can } = useApp();
  const nav = useNavigate();
  const { rows, error, reload } = useRows('TLB');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [topic, setTopic] = useState<any>(null);
  if (!rows) return error ? <ErrorState message={error} onRetry={reload} /> : <Spinner />;
  const cats = Object.entries(rows.reduce((m: any, r) => { const c = r.data.category || 'Other'; m[c] = (m[c] || 0) + 1; return m; }, {})).sort((a: any, b: any) => b[1] - a[1]);
  const view = rows.filter((r) => (!cat || (r.data.category || 'Other') === cat) && (!q || JSON.stringify(r.data).toLowerCase().includes(q.toLowerCase())) && r.data.status !== 'Archived');
  return (
    <div>
      <div className="page-head">
        <div><h1>Training Library</h1><div className="muted small">{rows.length} training materials · searchable by title, category and keywords</div></div>
        <div className="row">{can('training', 'create') && <button className="primary" onClick={() => nav('/r/TLB?new=1')}>+ Add material</button>}<button onClick={() => nav('/r/TLB')}>Table view</button></div>
      </div>
      <input style={{ width: 'min(480px, 100%)', marginBottom: 10 }} placeholder="Search training materials" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="row" style={{ marginBottom: 12 }}>
        <button className={`sm ${!cat ? 'primary' : ''}`} onClick={() => setCat('')}>All ({rows.length})</button>
        {cats.map(([c, n]: any) => <button key={c} className={`sm ${cat === c ? 'primary' : ''}`} onClick={() => setCat(c)}>{c} ({n})</button>)}
      </div>
      <div className="cards">
        {view.slice(0, 300).map((r) => (
          <div key={r.id} className="card libcard" aria-haspopup="dialog" {...pressable(() => setTopic(r))}>
            <div className="row" style={{ justifyContent: 'space-between' }}><span className="chip">{r.data.category || 'Other'}</span><span className="muted small">{r.data.format} {r.data.duration_hrs ? `· ${r.data.duration_hrs} h` : ''}</span></div>
            <h3 style={{ margin: '8px 0 4px' }}>{r.data.title}</h3>
            <div className="muted small">{r.data.ref} {r.data.level ? `· ${r.data.level}` : ''} {r.data.audience ? `· ${r.data.audience}` : ''}</div>
            {r.data.link && <a className="small" href={/^https?:/.test(r.data.link) ? r.data.link : undefined} title={r.data.link} onClick={(e) => e.stopPropagation()} target="_blank">{/^https?:/.test(r.data.link) ? 'Open material' : r.data.link}</a>}
          </div>
        ))}
      </div>
      {!view.length && <div className="empty">No materials match. Import the training library list in the Upload Center, or add materials one by one.</div>}
      {topic && <TopicSummary t={topic.data} onClose={() => setTopic(null)} />}
    </div>
  );
}

// ---------- Photo library ----------
// Includes the types used by the imported albums (26-Nov-2026 load) so new uploads can match them.
const PHOTO_TYPES = ['Audit', 'Surveillance', 'Quality Walkabout', 'Inspection', 'Training', 'Event', 'World Quality Week', 'Award', 'Recognition', 'Client Visit', 'Facility', 'Management Review', 'News', 'Special Job', 'Infographic', 'Other'];
export function Photos() {
  const { can, toast } = useApp();
  const [f, setF] = useState({ type: '', won: '', year: '' });
  const [view, setView] = useState<any>(null);
  const [add, setAdd] = useState(false);
  // useSWR ignores late responses for an older filter, so fast typing in WON cannot show stale photos.
  const { data: rows, error, reload: load } = useSWR<any[]>(`/api/stats/photos?${new URLSearchParams(Object.entries(f).filter(([, v]) => v) as any)}`);
  const filtered = !!(f.type || f.won || f.year);
  // Filter choices come from the photos that exist (imported albums use types such as Recognition,
  // World Quality Week and News, which the fixed upload list did not contain).
  const { data: all } = useSWR<any[]>('/api/stats/photos?');
  const typeOpts = useMemo(() => [...new Set([...(all || []).map((p) => p.type || p.register).filter(Boolean)])].sort(), [all]);
  const yearOpts = useMemo(() => {
    const ys = new Set((all || []).map((p) => String(p.date || p.uploaded_at || '').slice(0, 4)).filter((y) => /^\d{4}$/.test(y)));
    ys.add(String(new Date().getFullYear()));
    return [...ys].sort().reverse();
  }, [all]);
  return (
    <div>
      <div className="page-head">
        <div><h1>Photo Library</h1><div className="muted small">Audit, surveillance, walkabout, training, event, award and special-job photos, tagged by date, project and type.</div></div>
        {can('culture', 'create') && <button className="primary" onClick={() => setAdd(true)}>+ Add photos</button>}
      </div>
      <div className="row" style={{ marginBottom: 12 }}>
        <select aria-label="Photo type" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="">All types</option>{(typeOpts.length ? typeOpts : PHOTO_TYPES).map((t) => <option key={t}>{t}</option>)}</select>
        <input aria-label="Work order number" placeholder="WON" style={{ width: 110 }} value={f.won} onChange={(e) => setF({ ...f, won: e.target.value.trim() })} />
        <select aria-label="Year" value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })}><option value="">All years</option>{yearOpts.map((y) => <option key={y}>{y}</option>)}</select>
        {filtered && <button className="ghost sm" onClick={() => setF({ type: '', won: '', year: '' })}>Clear filters</button>}
      </div>
      {!rows ? (error ? <ErrorState message={error} onRetry={load} /> : <Spinner />) : !rows.length ? (
        <div className="card state-card"><div className="state-ic info"><Search size={22} /></div>
          <b>{filtered ? 'No photos match these filters' : 'No photos yet'}</b>
          <div className="muted">{filtered ? 'Try another type, year or work order.' : 'Add the first album of audit, inspection or event photos.'}</div>
          <div className="row" style={{ justifyContent: 'center', marginTop: 6 }}>
            {filtered ? <button onClick={() => setF({ type: '', won: '', year: '' })}>Clear filters</button> : can('culture', 'create') && <button className="primary" onClick={() => setAdd(true)}>+ Add photos</button>}
          </div></div>
      ) : (
        <div className="gallery">
          {rows.map((p) => (
            <figure key={p.id} {...pressable(() => setView(p))} aria-label={`Open photo: ${p.caption || p.filename}`}>
              <img loading="lazy" src={fileUrl(p.r2_key)} alt={p.caption || p.filename} />
              <figcaption><b>{p.caption || p.filename}</b><span>{[p.type || p.register, p.won, fmtDate(p.date)].filter(Boolean).join(' · ')}</span></figcaption>
            </figure>
          ))}
        </div>
      )}
      {view && <Modal title={view.caption || view.filename || 'Photo'} onClose={() => setView(null)}><img src={fileUrl(view.r2_key)} alt={view.caption || view.filename || ''} style={{ width: '100%', borderRadius: 10, display: 'block' }} /><div className="muted small" style={{ marginTop: 8 }}>{[view.type || view.register, view.won, fmtDate(view.date)].filter(Boolean).join(' · ')}</div></Modal>}
      {add && <AddPhotos onClose={() => setAdd(false)} onDone={() => { setAdd(false); load(); toast('Photos uploaded.'); }} />}
    </div>
  );
}

function AddPhotos({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { toast } = useApp();
  const [v, setV] = useState<any>({ type: 'Audit', date: new Date().toISOString().slice(0, 10) });
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState('');
  const save = async () => {
    if (!v.title || !files.length) return toast('Title and at least one photo are required.', 'err');
    try {
      setBusy('Creating album…');
      const rec = await api.post('/api/records/PHO', { data: v });
      for (let i = 0; i < files.length; i++) {
        setBusy(`Uploading ${i + 1} of ${files.length}…`);
        const fd = new FormData(); fd.append('file', await compressImage(files[i]));
        await api.form(`/api/item/${rec.id}/attachments`, fd);
      }
      onDone();
    } catch (e: any) { toast(e.message, 'err'); setBusy(''); }
  };
  return (
    <Drawer title="Add photos" onClose={onClose} footer={<><button onClick={onClose}>Cancel</button><button className="primary" disabled={!!busy} onClick={save}>{busy || `Upload ${files.length} photo(s)`}</button></>}>
      <div className="form-grid">
        <label className="f full">Album / title *<input value={v.title || ''} onChange={(e) => setV({ ...v, title: e.target.value })} /></label>
        <label className="f">Type<select value={v.type} onChange={(e) => setV({ ...v, type: e.target.value })}>{PHOTO_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label className="f">Date<input type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></label>
        <label className="f">WON<input value={v.won || ''} onChange={(e) => setV({ ...v, won: e.target.value })} /></label>
        <label className="f">Location<input value={v.location || ''} onChange={(e) => setV({ ...v, location: e.target.value })} /></label>
        <label className="f">Linked ref (UID / report no.)<input value={v.linked_ref || ''} onChange={(e) => setV({ ...v, linked_ref: e.target.value })} /></label>
      </div>
      <div style={{ marginTop: 12 }}><FileDrop accept="image/*" onFiles={(f) => setFiles([...files, ...f])}><div><b>Drop photos here</b><div className="muted small">Photos are resized to 1600 px before upload</div></div></FileDrop></div>
      {files.length > 0 && <div className="muted small" style={{ marginTop: 6 }}>{files.length} photo(s) selected</div>}
    </Drawer>
  );
}

// ---------- Department showcase ----------
export function Showcase() {
  const ref = useRef<HTMLDivElement>(null);
  const nav = useNavigate();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  const [tries, setTries] = useState(0);
  useEffect(() => {
    const y = new Date().getFullYear();
    setErr('');
    Promise.all([
      api.get(`/api/stats/dashboard?from=${y}-01-01&to=${y}-12-31`),
      api.get('/api/records/INI'), api.get('/api/records/AWD'), api.get('/api/records/SPJ'), api.get('/api/records/EVT'),
      api.get('/api/records/PPL'), api.get('/api/records/PCR'), api.get('/api/documents'), api.get('/api/stats/photos'),
    ]).then(([dash, ini, awd, spj, evt, ppl, pcr, docs, photos]) => setD({ dash, ini: ini.rows, awd: awd.rows, spj: spj.rows, evt: evt.rows, ppl: ppl.rows, pcr: pcr.rows, docs, photos }))
      .catch((e) => setErr(e.message || 'Failed to load'));
  }, [tries]);
  if (!d) return err ? <ErrorState message={err} onRetry={() => setTries((n) => n + 1)} /> : <Spinner />;
  const k = d.dash.kpi;
  const y = new Date().getFullYear();
  // As on the public page, only the primary ISO 9001:2015 is shown; the site copies stay in the document library.
  const certs = d.docs.filter((x: any) => /certificate/i.test(x.category) && x.status !== 'Withdrawn' && !/^ISO 9001.*\(Site/i.test(x.title));
  const client = d.docs.filter((x: any) => /client|capabilit|presentation/i.test(x.category + ' ' + x.title));
  const highlights = d.ini.filter((r: any) => r.data.showcase !== 'No' && /achievement|appreciation|zero|initiative|improvement|contingency/i.test(r.data.type || '')).slice(-8).reverse();
  const awards = [...d.awd].sort((a: any, b: any) => String(b.data.date).localeCompare(String(a.data.date))).slice(0, 8);
  const photoFor = (id: number) => d.photos.find((p: any) => p.record_id === id);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div>
      <div className="page-head no-print">
        <div><h1>QA/QC Department Showcase</h1><div className="muted small">Live view for client visits, GM meetings and World Quality Week. Content comes from the registers.</div></div>
        <div className="row"><button onClick={() => ref.current && snapshot(ref.current, `TRAGS QA-QC Showcase ${y}`)}>Snapshot</button><button className="primary" onClick={() => ref.current && exportChartsToPptx(ref.current, 'TRAGS QA/QC Department', String(y))}>Export to PowerPoint</button></div>
      </div>
      <div ref={ref}>
        <div className="hero">
          <div><div className="hero-k">{COMPANY_NAME} · Quality Assurance &amp; Quality Control</div><h1>Quality you can verify, on every work order.</h1>
            <div>Trading and Agency Services Limited Company W.L.L. · Doha, Mesaieed, Ras Laffan</div></div>
        </div>
        <div className="kpis chart-card" data-title={`QA/QC at a glance ${y}`}>
          <div className="kpi"><div className="l">QA/QC team</div><div className="v">{d.ppl.filter((r: any) => !/resigned|terminated|transferred|^left|not on current/i.test(r.data.status || '')).length}</div><div className="s">active personnel</div></div>
          <div className="kpi"><div className="l">Personnel certifications</div><div className="v">{d.pcr.filter((r: any) => !r.data.expiry_date || r.data.expiry_date >= today).length}</div><div className="s">valid</div></div>
          <div className="kpi"><div className="l">Audits {y}</div><div className="v">{k.audits_conducted}</div><div className="s">conducted</div></div>
          <div className="kpi"><div className="l">Findings closed</div><div className="v">{k.findings_total - k.findings_open}</div><div className="s">of {k.findings_total} raised in {y}</div></div>
          <div className="kpi"><div className="l">Weld repair rate</div><div className="v">{k.repair_rate === null ? '–' : (k.repair_rate * 100).toFixed(2) + '%'}</div><div className="s">film based, {y}</div></div>
          <div className="kpi"><div className="l">Training delivered</div><div className="v">{k.trainings_conducted}</div><div className="s">{k.participants} participants</div></div>
          <div className="kpi"><div className="l">Company certifications</div><div className="v">{certs.length}</div><div className="s">ISO, ASME and quality</div></div>
        </div>
        <div className="section-title"><h2>Certifications</h2></div>
        <div className="chips-wrap">{certs.map((c: any) => <span key={c.id} className="cert">{c.title}{c.expiry_date ? <small> · valid to {fmtDate(c.expiry_date)}</small> : null}</span>)}{!certs.length && <span className="muted">Upload certificates in the Document Library.</span>}</div>
        <div className="split" style={{ marginTop: 14 }}>
          <div className="card chart-card" data-title="Achievements and initiatives">
            <h2>Achievements &amp; initiatives</h2>
            {highlights.map((r: any) => <div key={r.id} className="li" onClick={() => nav(`/r/INI?id=${r.id}`)}><div><div className="li-t">{r.data.title}</div><div className="muted small">{r.data.type} · {fmtDate(r.data.start_date)}</div></div></div>)}
            {!highlights.length && <div className="muted">Record achievements, client appreciation and initiatives in Initiatives &amp; Records.</div>}
          </div>
          <div className="card chart-card" data-title="Recognition">
            <h2>Recognition</h2>
            {awards.map((r: any) => <div key={r.id} className="li" onClick={() => nav(`/r/AWD?id=${r.id}`)}><div><div className="li-t">{r.data.winner}</div><div className="muted small">{r.data.award} · {r.data.period}</div></div>{photoFor(r.id) && <img className="thumb" src={fileUrl(photoFor(r.id).r2_key)} alt="" />}</div>)}
            {!awards.length && <div className="muted">Record Quality Performer and Welder of the Month awards in Recognition &amp; Awards.</div>}
          </div>
        </div>
        <div className="section-title"><h2>Special jobs</h2></div>
        <div className="cards">
          {d.spj.slice(-6).reverse().map((r: any) => (
            <div key={r.id} className="card chart-card" data-title={`Special job: ${r.data.title}`} onClick={() => nav(`/r/SPJ?id=${r.id}`)}>
              {photoFor(r.id) && <img className="cover" src={fileUrl(photoFor(r.id).r2_key)} alt="" />}
              <h3 style={{ marginTop: 8 }}>{r.data.title}</h3><div className="muted small">{r.data.client} · {r.data.category} · {fmtDate(r.data.date)}</div>
              <div className="small clip">{r.data.scope}</div>
            </div>
          ))}
          {!d.spj.length && <div className="muted">Add special jobs with photos and client approvals in Special Jobs.</div>}
        </div>
        <div className="split" style={{ marginTop: 14 }}>
          <div className="card"><h2>Upcoming quality events</h2>{d.evt.filter((r: any) => (r.data.date || '') >= today).slice(0, 6).map((r: any) => <div key={r.id} className="li"><div><div className="li-t">{r.data.title}</div><div className="muted small">{r.data.type} · {fmtDate(r.data.date)}</div></div></div>)}</div>
          <div className="card"><h2>Client-facing material</h2>{client.map((c: any) => <div key={c.id} className="li"><div><div className="li-t">{c.title}</div><div className="muted small">{c.category} · Rev {c.rev}</div></div>{c.r2_key && <a href={fileUrl(c.r2_key)} target="_blank">Open</a>}</div>)}{!client.length && <div className="muted small">Add client presentations and capability statements to the Document Library (category Client Presentation / Capability).</div>}</div>
        </div>
      </div>
    </div>
  );
}

export { statusChip };
