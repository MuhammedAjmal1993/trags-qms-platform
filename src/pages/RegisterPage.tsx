import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { api, fileUrl, getShared, qs, peekCache, putCache, prefetch } from '../api';
import { openingYear } from '../nav';
import { touchRegister } from './Registers';
import { go } from '../lib/motion';
import { useApp } from '../ctx';
import type { RegisterConfig } from '../../shared/registers';
import { MODULE_OF_REGISTER } from '../../shared/registers';
import { Grid, type Row } from '../components/Grid';
import { RecordForm } from '../components/RecordForm';
import { useDebounced } from '../components/ui';
import { NUMBER_MARKS, SHORT, givesNumber, numberSeries, shortFields } from '../../shared/shortform';
import { Drawer, Spinner, Confirm, Modal, PageSkeleton, Stat, Scorecard, ScoreRow, YearChips, CURRENT_YEAR, pct } from '../components/ui';
import { Download } from 'lucide-react';
import { setUnsaved } from '../lib/unsaved';
import { CLOSED_RE, missingRequired, today } from '../../shared/logic';
import { findingDue, finishedYear, isEarlier } from '../../shared/pdca';
import { TRACK_LABEL, trackOf } from '../../shared/track';
import { Choice, StateLine, TrackBar, isTrack, useTrack, type TrackFilter } from '../components/Track';
import { Links, useLinks } from '../components/Links';
import { EXACT, exportExact } from '../lib/exactExport';
import { AWARD_FIRST_YEAR } from '../../shared/company';
import { fillPdfForm, printFindingForm, F271_DEFAULT_MAP, F257_DEFAULT_MAP, F21_CELLS, fillXlsxForm, formData } from '../lib/forms';
import { compressImage } from '../lib/images';

// Audits and trainings dated before the current year, and findings up to 2025, are finished: they are shown as
// Completed / Closed (display only; the stored record keeps its value and is never changed here).
const PAST_CLOSED = ['FND', 'AUD', 'TRN'];
function forDisplay(cfg: RegisterConfig, rows: Row[]): Row[] {
  const sk = roleKey(cfg, 'status'), pk = roleKey(cfg, 'plan_date');
  if (!PAST_CLOSED.includes(cfg.code) || !sk || !pk) return rows;
  const done = cfg.code === 'FND' ? 'Closed' : 'Completed';
  return rows.map((r) => {
    const st = String(r.data[sk] ?? '').trim();
    if (!finishedYear(cfg.code, r.data[pk], today()) || CLOSED_RE.test(st) || /cancel|postpon/i.test(st)) return r;
    return { ...r, data: { ...r.data, [sk]: done } };
  });
}
const roleKey = (cfg: RegisterConfig, role: string) => cfg.columns.find((c) => c.role === role)?.key;
function statusCounts(cfg: RegisterConfig, rows: Row[]): [string, number][] {
  const k = roleKey(cfg, 'status');
  if (!k) return [];
  const m = new Map<string, number>();
  for (const r of rows) { const v = String(r.data[k] ?? '').trim(); m.set(v, (m.get(v) || 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
}
// Overdue: still open and past its due date (findings: past their due date; audits: plan date passed, not conducted).
// The register's own end states count as well: an expired qualification is finished, not open.
const ended = (cfg: RegisterConfig, st: string) => CLOSED_RE.test(st) || !!cfg.closedStatuses?.some((c) => c.toUpperCase() === st.toUpperCase());

function isOverdue(cfg: RegisterConfig, r: Row): boolean {
  const day = today();
  if (PAST_CLOSED.includes(cfg.code) && finishedYear(cfg.code, r.data[roleKey(cfg, 'plan_date') || ''], day)) return false;
  const st = String(r.data[roleKey(cfg, 'status') || ''] ?? '').trim();
  if (ended(cfg, st) || /postponed/i.test(st)) return false;
  const plan = String(r.data[roleKey(cfg, 'plan_date') || ''] ?? '');
  if (cfg.code === 'FND') { const due = findingDue(r.data); return !!due && due < day; }
  if (cfg.code === 'AUD' || cfg.code === 'TRN') return !!plan && plan < day && !r.data[roleKey(cfg, 'actual_date') || ''];
  const due = String(r.data[roleKey(cfg, 'due_date') || ''] ?? '');
  return !!due && /^\d{4}-\d{2}-\d{2}/.test(due) && due < day && !r.data[roleKey(cfg, 'close_date') || ''];
}

export default function RegisterPage() {
  const { code = '' } = useParams();
  const [sp, setSp] = useSearchParams();
  const { can, toast, refreshRegisters, registers } = useApp();
  const module = MODULE_OF_REGISTER[code] || 'findings';
  const [cfg, setCfg] = useState<RegisterConfig | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState(sp.get('q') || '');
  // The latest year always opens first; another year or all years is used only when the address asks for it.
  const urlYear = sp.get('year');
  // It is the newest year with records, so a register that has stopped (or has nothing yet this year) never opens empty.
  const reg = registers.find((r) => r.code === code);
  const latest = openingYear(reg, code);
  const year = urlYear === null || urlYear === 'latest' ? latest : urlYear === 'all' ? '' : urlYear;
  const [loadedYear, setLoadedYear] = useState<string | null>(null);
  const setYear = (y: string) => {
    const p = new URLSearchParams(sp); p.set('year', y || 'all'); p.delete('id'); p.delete('earlier'); setSf(null); setSp(p, { replace: true });
  };
  const [wonText, setWonText] = useState(sp.get('won') || '');
  const [won, setWon] = useState(sp.get('won') || '');
  // The server is asked once the number is complete, not on every key.
  useEffect(() => { const t = window.setTimeout(() => setWon(wonText.length === 0 || wonText.length >= 7 ? wonText : won), 250); return () => window.clearTimeout(t); }, [wonText]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { touchRegister(code); }, [code]);
  const [open, setOpen] = useState<Row | 'new' | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [showCols, setShowCols] = useState(false);
  const [wos, setWos] = useState<any[]>([]);
  const [binOpen, setBinOpen] = useState(false);
  const [sf, setSf] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [track, setTrack] = useTrack();

  const load = useCallback(async () => {
    setLoading(true);
    const cfgUrl = `/api/registers/${code}`, rowsUrl = `/api/records/${code}${qs({ year, won })}`;
    const applyCfg = (c: RegisterConfig) => {
      setCfg(c);
      let saved: string | null = null;
      try { saved = localStorage.getItem(`cols:${code}`); } catch { /* ignore */ }
      setHidden(new Set(saved ? JSON.parse(saved) : c.columns.filter((x) => x.hidden).map((x) => x.key)));
    };
    // Show the last loaded copy at once, then refresh from the server.
    const cc = peekCache<RegisterConfig>(cfgUrl), cr = peekCache<{ rows: Row[] }>(rowsUrl);
    if (cc && cr) { applyCfg(cc); setRows(cr.rows); setLoadedYear(year); setLoading(false); }
    try {
      const [c, r] = await Promise.all([getShared<RegisterConfig>(cfgUrl), getShared<{ rows: Row[] }>(rowsUrl)]);
      applyCfg(c); setRows(r.rows); setLoadedYear(year);
      putCache(cfgUrl, c); putCache(rowsUrl, r);
      // The year before is the next most likely click.
      if (year && !won && code !== 'RFI') window.setTimeout(() => prefetch(`/api/records/${code}${qs({ year: String(Number(year) - 1) })}`), 600);
    } catch (e: any) { toast(e.message, 'err'); } finally { setLoading(false); }
  }, [code, year, won, toast]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.get('/api/stats/filters').then((f) => setWos(f.workorders)).catch(() => {}); }, []);
  // Deep link to one record: fetched by itself, so it opens even when it is outside the loaded year or list.
  useEffect(() => {
    const id = sp.get('id');
    if (!id) return;
    let live = true;
    api.get(`/api/item/${Number(id)}`).then((r: any) => { if (live && r.register === code && !r.deleted) setOpen(r); }).catch((e) => toast(e.message, 'err'));
    return () => { live = false; };
  }, [sp, code]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (sp.get('new')) setOpen('new'); }, [sp]);

  const earlier = sp.get('earlier') === '1';
  const view = useMemo(() => {
    // The note "Still open from earlier years" opens exactly those records, with their stored status.
    const list = cfg ? (earlier ? rows.filter((r) => isEarlier(cfg.code, r.data, today())) : forDisplay(cfg, rows)) : rows;
    // The award track starts in AWARD_FIRST_YEAR: earlier entries are not listed, counted or exported.
    return cfg?.code === 'AWD' ? list.filter((r) => String(r.data.date || r.data.period || '').slice(0, 4) >= String(AWARD_FIRST_YEAR)) : list;
  }, [cfg, rows, earlier]);

  const toggleCol = (k: string) => {
    const n = new Set(hidden);
    n.has(k) ? n.delete(k) : n.add(k);
    setHidden(n);
    localStorage.setItem(`cols:${code}`, JSON.stringify([...n]));
  };

  if (!cfg) return loading ? <PageSkeleton /> : <div className="empty">Register not found.</div>;
  // A link from Ask QA/QC opens exactly the records it counted.
  const ask = { st: sp.get('fst') || '', type: sp.get('ftype') || '', ext: sp.get('fext') || '', sub: sp.get('fsub') || '', from: sp.get('ffrom') || '', to: sp.get('fto') || '' };
  const asked = Object.values(ask).some(Boolean);
  const val = (r: Row, role: string) => String(r.data[roleKey(cfg, role) || ''] ?? '').trim();
  const ofRow = (r: Row) => trackOf(cfg.code, { primary: r.data.primary, won: val(r, 'won') });
  const hasTrack = track !== '' || view.some((r) => ofRow(r) !== null), inTrack = track ? view.filter((r) => isTrack(track, ofRow(r))) : view;
  const listed = !asked ? inTrack : inTrack.filter((r) => {
    const st = val(r, 'status'), done = CLOSED_RE.test(st) || (['AUD', 'TRN'].includes(cfg.code) && !!val(r, 'actual_date'));
    const d = val(r, 'plan_date') || val(r, 'actual_date') || val(r, 'close_date');
    return (!ask.type || val(r, 'finding_type').toUpperCase() === ask.type) && (!ask.ext || val(r, 'ext_int').toUpperCase() === ask.ext) && (!ask.sub || val(r, 'sub_category').toLowerCase().includes(ask.sub))
      && (!ask.from || (d >= ask.from && d.slice(0, 10) <= ask.to))
      && (!ask.st || (ask.st === 'open' ? !done && !/^rejected$/i.test(st) : ask.st === 'closed' || ask.st === 'conducted' ? done && !(ask.st === 'closed' && cfg.code !== 'RFI' && /^cancelled$/i.test(st)) : ask.st === 'overdue' ? isOverdue(cfg, r) : st.toLowerCase() === ask.st));
  });
  const clearAsk = () => { const p = new URLSearchParams(sp); ['fst', 'ftype', 'fext', 'fsub', 'ffrom', 'fto'].forEach((k) => p.delete(k)); setSp(p, { replace: true }); };
  const shown = sf !== null ? listed.filter((r) => (sf === '__overdue' ? isOverdue(cfg, r) : String(r.data[roleKey(cfg, 'status') || ''] ?? '').trim() === sf)) : listed;
  const stCounts = statusCounts(cfg, listed);
  const overdueN = listed.filter((r) => isOverdue(cfg, r)).length;
  const switching = loading && loadedYear !== year;
  const filtered = shown.length !== rows.length;
  const trackName = !track ? '' : track === 'NONE' ? 'Track not set' : TRACK_LABEL[track];
  const exportNow = async () => {
    setExporting(true);
    try {
      const byId = new Map(rows.map((x) => [x.id, x]));
      const list = shown.map((r) => byId.get(r.id) || r);
      if (EXACT.has(code)) await exportExact(cfg, list, `${year || 'All years'}${trackName ? ` ${trackName}` : ''}`, filtered);
      else await (await import('../lib/excel')).exportRegister(cfg, list, trackName ? `${cfg.name} ${trackName} ${today()}.xlsx` : undefined);
      toast(`${list.length.toLocaleString()} records exported.`);
    } catch (e: any) { toast(e.message, 'err'); } finally { setExporting(false); }
  };
  // The address loses id and new, so the same record or form can be opened again from any link.
  const closeDrawer = () => { setOpen(null); if (sp.get('id') || sp.get('new')) { const p = new URLSearchParams(sp); p.delete('id'); p.delete('new'); setSp(p, { replace: true }); } };
  const openRow = (r: Row) => setOpen(rows.find((x) => x.id === r.id) || r);
  return (
    <div>
      <div className="page-head">
        <div><h1>{cfg.name}</h1><div className="muted small">{(year || 'All years')} · duplicates on {cfg.keyFields.map((k) => cfg.columns.find((c) => c.key === k)?.label || k).join(' + ')} are highlighted · red cells need review</div></div>
        <div className="row">
          {can(module, 'create') && <button className="primary" onClick={() => setOpen('new')}>+ New record</button>}
          {can('ingest', 'create') && <button onClick={() => go(`/ingest?target=${code}`)}>Import / upload</button>}
          {can(module, 'export') && <button className="export" disabled={exporting || !shown.length} title={EXACT.has(code) ? 'The exact format of the TRAGS Excel register' : 'Excel file with all columns of this register'} onClick={exportNow}><Download size={16} />{exporting ? 'Preparing…' : `Export ${year || 'all years'}${filtered ? ` (${shown.length} filtered)` : ''}`}</button>}
          <button onClick={() => setShowCols(true)}>Columns</button>
          {can(module, 'delete') && <button onClick={() => setBinOpen(true)}>Deleted</button>}
          {code === 'AUD' && can(module, 'edit') && <button title="Recount NCR/OBS/OFI per audit from the Finding Register" onClick={async () => { const r = await api.post('/api/records/FND/resync'); toast(`Finding Register check run on ${r.processed} findings.`); load(); }}>Finding Register check</button>}
        </div>
      </div>
      <div className="row" style={{ marginBottom: 10, gap: 10 }}>
        <YearChips value={year} onChange={setYear} all from={code === 'AWD' ? AWARD_FIRST_YEAR : undefined} />
        {code === 'AWD' && <span className="muted small">Award records from {AWARD_FIRST_YEAR}, when the award track started.</span>}
        {code === 'WQT' && !!year && <span className="muted small">Tests of {year} only. Choose All years for every valid qualification.</span>}
        {loading && <Spinner label={`Loading ${year || 'all years'}`} />}
      </div>
      {earlier && <div className="past-note" style={{ marginBottom: 10 }}>Only records of earlier years that are still open. <button className="sm" style={{ marginLeft: 6 }} onClick={() => setYear('')}>Show all</button></div>}
      {!earlier && PAST_CLOSED.includes(cfg.code) && finishedYear(cfg.code, `${year}-01-01`, today()) && <div className="past-note" style={{ marginBottom: 10 }}>{year} is a completed year: every item is shown as {cfg.code === 'FND' ? 'closed' : 'completed'}.</div>}
      {switching ? <div className="sc-row">{[1, 2, 3, 4, 5].map((i) => <div key={i} className="skel" style={{ height: 112 }} />)}</div>
        : <RegisterScorecards cfg={cfg} rows={inTrack} overdue={overdueN} sf={sf} setSf={setSf} />}
      <div className="row" style={{ marginBottom: 10 }}>
        <input style={{ width: 280 }} aria-label="Search all columns" placeholder="Search all columns" value={q} onChange={(e) => setQ(e.target.value)} />
        <input style={{ width: 120 }} aria-label="Work order number" placeholder="WON" value={wonText} inputMode="numeric" onChange={(e) => setWonText(e.target.value.trim())} />
        {hasTrack && <TrackBar value={track} onChange={(t: TrackFilter) => { setSf(null); setTrack(t); }} count={(t) => (t ? view.filter((r) => isTrack(t, ofRow(r))).length : view.length)} />}
      </div>
      {asked && <div className="ask-filter" role="status"><span>Showing {listed.length.toLocaleString()} of {view.length.toLocaleString()}: <b>{[ask.st, ask.ext.toLowerCase(), ask.type, ask.sub, ask.from && `${ask.from} to ${ask.to}`].filter(Boolean).join(' · ')}</b></span><button className="sm" onClick={clearAsk}>Clear filter</button></div>}
      {(stCounts.length > 0 || overdueN > 0) && (
        <div className="row" style={{ marginBottom: 10, gap: 6 }}>
          <button className={`sm ${sf === null ? 'primary' : ''}`} onClick={() => setSf(null)}>All <b>{listed.length}</b></button>
          {overdueN > 0 && <button className={`sm ${sf === '__overdue' ? 'primary' : ''}`} style={sf === '__overdue' ? undefined : { color: '#be123c', borderColor: '#fecdd3', background: '#fff5f7' }} onClick={() => setSf(sf === '__overdue' ? null : '__overdue')}>{cfg.code === 'WQT' ? 'Date passed' : 'Overdue'} <b>{overdueN}</b></button>}
          {stCounts.map(([k, n]) => <button key={k} className={`sm ${sf === k ? 'primary' : ''}`} onClick={() => setSf(sf === k ? null : k)}>{k || 'No status'} <b>{n}</b></button>)}
        </div>
      )}
      {switching ? <div className="card" aria-busy="true">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="skel" style={{ height: 30, marginBottom: 8 }} />)}<div className="muted small">Loading {year || 'all years'}…</div></div>
        : <Grid cfg={cfg} rows={shown} hidden={hidden} globalQ={q} onOpen={openRow} emptyText={year && (reg?.count || 0) > 0 ? <>No records dated {year}. {reg!.count.toLocaleString()} in the whole register. <button className="sm" style={{ marginLeft: 6 }} onClick={() => setYear('')}>Show all years</button></> : undefined} />}

      {open && <RecordDrawer key={open === 'new' ? 'new' : open.id} cfg={cfg} row={open === 'new' ? null : open} preset={sp.get('new') || ''} wos={wos} onClose={closeDrawer} onChanged={() => { load(); refreshRegisters(); }}
        onSaved={() => { closeDrawer(); load(); refreshRegisters(); }} />}
      {showCols && (
        <Modal title="Visible columns" onClose={() => setShowCols(false)}>
          <div className="form-grid">{cfg.columns.map((c) => <label key={c.key} className="row"><input type="checkbox" checked={!hidden.has(c.key)} onChange={() => toggleCol(c.key)} /> {c.label}</label>)}</div>
        </Modal>
      )}
      {binOpen && <DeletedBin cfg={cfg} onClose={() => setBinOpen(false)} onRestored={load} />}
    </div>
  );
}

function RecordDrawer({ cfg, row, wos, preset, onClose, onSaved, onChanged }: { cfg: RegisterConfig; row: Row | null; wos: any[]; preset?: string; onClose: () => void; onSaved: () => void; onChanged: () => void }) {
  const { can, toast } = useApp();
  const module = MODULE_OF_REGISTER[cfg.code];
  const start = useRef<Record<string, any>>(row ? { ...row.data } : defaults(cfg, preset));
  const [val, setVal] = useState<Record<string, any>>(start.current);
  // All fields stand open, as in the register. The short form is a choice and is remembered on this device.
  const hasShort = !row && !!SHORT[cfg.code], [short, setShort] = useState(() => { try { return hasShort && localStorage.getItem('form.short') === '1'; } catch { return false; } });
  const chooseForm = (v: '' | '1') => { setShort(v === '1'); try { localStorage.setItem('form.short', v); } catch { /* storage unavailable */ } };
  const reqId = useRef(crypto.randomUUID());
  const [photos, setPhotos] = useState<File[]>([]), [sent, setSent] = useState<{ id: number; no: string; more: boolean } | null>(null);
  const editable = row ? can(module, 'edit') : can(module, 'create');
  const [askClose, setAskClose] = useState<(() => void) | null>(null), [round, setRound] = useState(0);
  // The marks of a shown number are not entries of the user.
  const plain = (v: object) => JSON.stringify(Object.entries(v).filter(([k, x]) => !NUMBER_MARKS.includes(k) && x !== undefined));
  const dirty = plain(val) !== plain(start.current) || photos.length > 0;
  const close = () => (busy ? undefined : dirty && editable ? setAskClose(() => onClose) : onClose());
  // Links, Back and closing the tab ask too while something is not saved.
  useEffect(() => { if (!dirty || !editable) return; setUnsaved((leave) => setAskClose(() => leave)); return () => setUnsaved(null); }, [dirty, editable]);
  const [tried, setTried] = useState(false);
  const [audit, looked, looking] = useAuditFill(cfg.code === 'FND' && !row, val, setVal, start.current, short);
  const nextNo = useNextNo(cfg.code === 'FND' && !row, val, round);
  const [detail, setDetail] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [tab, setTab] = useState<'form' | 'history' | 'files'>('form');
  const [links, linksErr, reloadLinks] = useLinks(row?.id ?? null);
  // Findings of this audit that are still open, from the link by report number.
  const openFindings = cfg.code === 'AUD' ? links?.to.filter((l) => l.kind === 'raised' && l.record && !CLOSED_RE.test(l.record.status || '')).length : undefined;

  const loadDetail = useCallback(() => { if (row) api.get(`/api/item/${row.id}`).then(setDetail).catch(() => {}); }, [row]);
  useEffect(() => { loadDetail(); }, [loadDetail]);

  /** Sends the photos of a new record; those that fail stay in the list and can be sent again. */
  const sendPhotos = async (id: number, list: File[]) => {
    const left: File[] = [];
    for (const f of list) { try { const fd = new FormData(); fd.append('file', await compressImage(f)); await api.form(`/api/item/${id}/attachments`, fd); } catch { left.push(f); } }
    setPhotos(left); return left;
  };
  const afterCreate = (more: boolean) => {
    if (!more) return onSaved();
    // The next finding of the same report: the report, its audit details, process and location stay.
    const keep = ['report_no', 'primary', 'sub_category', 'ext_int', 'won', 'client', 'issue_date', 'raised_by', 'process', 'location', 'status', 'nature', 'finding_type'];
    const n = Object.fromEntries(keep.filter((k) => val[k] !== undefined).map((k) => [k, val[k]]));
    start.current = n; setVal(n); setPhotos([]); setSent(null); reqId.current = crypto.randomUUID(); setRound(round + 1); onChanged();
  };
  const save = async (more = false) => {
    const miss = missingRequired(cfg, val).map((k) => cfg.columns.find((c) => c.key === k)?.label || k);
    setTried(true);
    if (miss.length) return toast(`Required: ${miss.join(', ')}`, 'err');
    setBusy(true);
    try {
      if (row) { const u = await api.put(`/api/item/${row.id}`, { data: val }); toast(val._auto_no && u.data.finding_no ? `Record updated. Finding No ${u.data.finding_no}.` : 'Record updated.'); onSaved(); return; }
      let r = await api.post(`/api/records/${cfg.code}`, { data: val, request_id: reqId.current });
      // The first sending was stored although its answer was lost: what was changed since then is saved as a change.
      const shown = val._auto_no && val._auto_no === val.finding_no;
      // Under another report or category the number of the first sending no longer fits: the server gives the free one there.
      const move = cfg.code === 'FND' && (shown || !val.finding_no) && givesNumber(val) && numberSeries(r.data) !== numberSeries(val) ? { finding_no: 'new', _auto_no: 'new' } : {};
      if (r.differs) r = await api.put(`/api/item/${r.id}`, { data: { ...Object.fromEntries(Object.entries(val).filter(([k, v]) => !NUMBER_MARKS.includes(k) && !(shown && k === 'finding_no') && (v || !['finding_no', 'report_no', 'uid'].includes(k)))), ...move } });
      const no = String((cfg.code === 'FND' && r.data.finding_no) || r.data.uid || r.data[cfg.keyFields[0]] || '');
      if (photos.length && (await sendPhotos(r.id, photos)).length) { setSent({ id: r.id, no, more }); return; }
      toast(`Saved${no ? ` as ${no}` : ''}.`); afterCreate(more);
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  const del = async () => {
    try { await api.del(`/api/item/${row!.id}`); toast('Record deleted (restorable from Deleted).'); onSaved(); } catch (e: any) { toast(e.message, 'err'); }
  };
  const attach = async (f: File) => {
    const fd = new FormData(); fd.append('file', await compressImage(f));
    try { await api.form(`/api/item/${row!.id}/attachments`, fd); toast('Attachment uploaded.'); loadDetail(); } catch (e: any) { toast(e.message, 'err'); }
  };
  // Controlled TRAGS formats: F21 NCR (Excel), F257 Observation Report (Surveillance / QWA), F271 (other observations).
  const genForm = async (want: 'OBS' | 'NCR') => {
    const tpls = await api.get('/api/templates');
    const find = (c: string) => tpls.find((x: any) => x.code === c && x.r2_key);
    const data = formData(val);
    const id = val.finding_no || val.uid || '';
    try {
      if (want === 'NCR') {
        const t = find('NCR');
        if (t && /\.xlsx?$/i.test(t.filename || '')) { await fillXlsxForm(t.r2_key, Array.isArray(t.field_map) && t.field_map.length ? t.field_map : F21_CELLS, data, `NCR ${id}.xlsx`.trim()); return toast('NCR generated in the F21 format. Section C and signatures stay for QA/QC.'); }
        if (t && Array.isArray(t.field_map) && t.field_map.length) { const w = await fillPdfForm(t.r2_key, t.field_map, data, `NCR ${id}.pdf`); return toast(w.length ? `Form generated with warnings: ${w.join(' ')}` : 'Form generated.', w.length ? 'err' : 'ok'); }
        printFindingForm('NCR', val); return toast('Controlled NCR template not uploaded; TRAGS print layout opened.');
      }
      const f257 = ['Surveillance', 'QWA'].includes(val.sub_category) ? find('F257') : null;
      const t = f257 || find('F271') || find('F257');
      if (t) {
        const map = Array.isArray(t.field_map) && t.field_map.length ? t.field_map : t.code === 'F257' ? F257_DEFAULT_MAP : F271_DEFAULT_MAP;
        const w = await fillPdfForm(t.r2_key, map, data, `${t.code} ${id}.pdf`.trim());
        return toast(w.length ? `Form generated with warnings: ${w.join(' ')}` : `Generated in the ${t.code} format.`, w.length ? 'err' : 'ok');
      }
      printFindingForm('OBS', val); toast('Controlled observation template not uploaded; TRAGS print layout opened.');
    } catch (e: any) { toast(e.message, 'err'); }
  };

  const flagsCount = Object.keys(val._flags || {}).length;
  return (
    <Drawer wide title={row ? `${cfg.name.replace(/^\d+\s/, '')} · ${val.uid || val[cfg.keyFields[0]] || '#' + row.id}` : `New ${cfg.name.replace(/^\d+\s/, '')} record`} onClose={sent ? onSaved : close}
      footer={<>
        {row && can(module, 'delete') && <button className="danger" onClick={() => setConfirmDel(true)}>Delete</button>}
        <span style={{ flex: 1 }} />
        {cfg.code === 'FND' && !sent && <><button onClick={async () => { try { await (await import('../lib/exactExport')).exportF271(val); toast('F271 form downloaded. Signatures and Section C are left blank.'); } catch (e: any) { toast(e.message, 'err'); } }}>F271 disposition (Excel)</button><button onClick={() => genForm('OBS')}>Observation form (PDF)</button><button onClick={() => genForm('NCR')}>NCR form (F21)</button>{row && can('documents') && <a className="btn" href={`/formats/${row.data.finding_type === 'NCR' ? 'F21' : 'F271'}?from=FND:${row.id}`} target="_blank" rel="noopener">New digital form</a>}</>}
        <button onClick={sent ? onSaved : close}>Close</button>
        {!row && !sent && cfg.code === 'FND' && editable && <button disabled={busy || looking} onClick={() => save(true)}>Save and add another</button>}
        {editable && !sent && <button className="primary" disabled={busy || looking} onClick={() => save()}>{busy ? 'Saving…' : 'Save'}</button>}
      </>}>
      {flagsCount > 0 && <div className="card" style={{ borderColor: '#f3c0c0', background: '#fff7f7', marginBottom: 10 }}><b className="red">{flagsCount} field(s) need review.</b> <span className="small">Red fields were inferred or conflict with another register. Editing a field clears its flag.</span></div>}
      {row && <div className="tabs"><button className={tab === 'form' ? 'on' : ''} onClick={() => setTab('form')}>Record</button><button className={tab === 'files' ? 'on' : ''} onClick={() => setTab('files')}>Attachments {detail?.attachments?.length ? `(${detail.attachments.length})` : ''}</button><button className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>History</button></div>}
      {sent && <div className="fromaudit warn" role="alert"><span>The record is saved{sent.no ? ` as ${sent.no}` : ''}. These photos could not be sent: <b>{photos.map((f) => f.name).join(', ')}</b></span><button type="button" disabled={busy} onClick={async () => { setBusy(true); const left = await sendPhotos(sent.id, photos); setBusy(false); if (!left.length) { toast('Photos sent.'); afterCreate(sent.more); } }}>Send again</button>{sent.more && <button type="button" onClick={() => afterCreate(true)}>Continue without them</button>}</div>}
      {tab === 'form' && !sent && <>
        {row && <StateLine code={cfg.code} data={val} openFindings={openFindings} />}
        {hasShort && editable && <div className="formpick"><Choice label="Form" value={short ? '1' : ''} onChange={chooseForm} options={[['', 'All fields'], ['1', 'Short form']]} />{cfg.code === 'FND' && !val.finding_no && <span className="muted small">The number is assigned automatically on save (TRAGS numbering). Enter the client's number instead for external findings.</span>}</div>}
        {audit}
        <RecordForm cfg={cfg} value={val} onChange={setVal} readOnly={!editable} workorders={wos} first={short ? shortFields(cfg.code, val, today()) : undefined} needed={tried || looked} hints={nextNo ? { finding_no: `Will be saved as ${nextNo}`, ...(val.finding_type === 'NCR' && { report_no: 'Leave empty when the NCR stands alone' }) } : undefined} />
        {!row && editable && can(module, 'edit') && <div className="shots"><label className="btn">Add photos<input type="file" accept="image/*" multiple hidden onChange={(e) => { setPhotos([...photos, ...Array.from(e.target.files || [])]); e.target.value = ''; }} /></label>{photos.map((f, i) => <span key={i} className="chip">{f.name}<button type="button" aria-label={`Remove ${f.name}`} onClick={() => setPhotos(photos.filter((_, n) => n !== i))}>×</button></span>)}</div>}
        {cfg.code !== 'WLD' && val.won && <div style={{ marginTop: 12 }}><a href={`/wo/${val.won}`}>Open work order {val.won} drill-down →</a></div>}
        {row && <Links id={row.id} code={cfg.code} data={links} error={linksErr} reload={reloadLinks} />}
      </>}
      {tab === 'files' && detail && (
        <div className="col">
          {editable && <input type="file" onChange={(e) => e.target.files?.[0] && attach(e.target.files[0])} />}
          <table className="plain"><thead><tr><th>File</th><th>Size</th><th>Uploaded</th></tr></thead><tbody>
            {detail.attachments.map((a: any) => <tr key={a.id}><td><a href={fileUrl(a.r2_key)} target="_blank">{a.filename}</a></td><td>{Math.round(a.size / 1024)} KB</td><td>{a.uploaded_at}</td></tr>)}
          </tbody></table>
          {!detail.attachments.length && <div className="muted">No attachments.</div>}
        </div>
      )}
      {tab === 'history' && detail && (
        <div className="hist">
          {detail.history.map((h: any) => (
            <div key={h.id}><b>{h.action}</b> · {h.user_name || 'system'} · <span className="muted">{h.at} UTC</span>
              {h.changes && h.action.startsWith('update') && <div className="small">{Object.entries(JSON.parse(h.changes)).map(([k, v]: any) => <div key={k}><span className="muted">{cfg.columns.find((c) => c.key === k)?.label || k}:</span> {String(v[0] ?? '∅').slice(0, 120)} → <b>{String(v[1] ?? '∅').slice(0, 120)}</b></div>)}</div>}
            </div>
          ))}
        </div>
      )}
      {askClose && <Confirm danger yes="Close without saving" text="Your entries are not saved." onNo={() => setAskClose(null)} onYes={() => { const leave = askClose; setAskClose(null); setUnsaved(null); leave(); }} />}
      {confirmDel && <Confirm danger yes="Delete" text="Delete this record? It moves to the Deleted list and can be restored." onNo={() => setConfirmDel(false)} onYes={del} />}
    </Drawer>
  );
}

function defaults(cfg: RegisterConfig, preset?: string): Record<string, any> {
  const d: Record<string, any> = {};
  if (cfg.code === 'FND') Object.assign(d, { status: 'Open', nature: 'NEGETIVE' });
  if (cfg.code === 'FND' && (preset === 'NCR' || preset === 'OBSERVATION')) Object.assign(d, { finding_type: preset, ext_int: 'INTERNAL', primary: 'PROJECT', issue_date: today() });
  if (cfg.code === 'AUD') Object.assign(d, { status: 'Planned' });
  if (cfg.code === 'TRN') Object.assign(d, { ext_int: 'INTERNAL', sub_category: 'Training' });
  return d;
}

type AuditMatch = { id: number; primary: string | null; sub_category: string | null; ext_int: string | null; won: string | null; client: string | null; issue_date: string | null; auditor: string | null };
/** A typed report number brings the details of its audit into the empty fields. Two audits with one number are shown for choice. */
function useAuditFill(on: boolean, val: Record<string, any>, setVal: (f: (v: Record<string, any>) => Record<string, any>) => void, preset: Record<string, any>, short: boolean): [React.ReactNode, boolean, boolean] {
  const { can } = useApp(), no = String(val.report_no ?? '').trim(), given = useRef<Record<string, unknown>>({});
  // What "New NCR" and "New observation" set in advance gives way to the details of the audit.
  const base = useRef(Object.fromEntries(['primary', 'ext_int', 'issue_date'].filter((k) => preset[k]).map((k) => [k, preset[k]])));
  const [found, setFound] = useState<{ no: string; list: AuditMatch[]; used: number | null; failed?: boolean } | null>(null), [again, setAgain] = useState(0);
  const use = (m: AuditMatch | null) => {
    const next: Record<string, unknown> = m ? Object.fromEntries(Object.entries({ primary: m.primary, sub_category: m.sub_category, ext_int: m.ext_int, won: m.won, client: m.client, issue_date: m.issue_date, raised_by: m.auditor }).filter(([, v]) => v)) : {}, was = given.current, first = base.current;
    // Only empty fields and those that a preset or a former report number filled are set; what was typed stays.
    setVal((v) => { const o = { ...v }; for (const k of new Set([...Object.keys(was), ...Object.keys(next)])) if (!o[k] || o[k] === was[k] || o[k] === first[k]) { if (next[k]) o[k] = next[k]; else if (first[k]) o[k] = first[k]; else delete o[k]; } return o; });
    given.current = next;
  };
  useEffect(() => {
    if (!on || !can('audits') || found?.no === no) return;
    // The details of the former report go at once, so they can never be saved under the new number.
    setFound(null); use(null);
    if (no.length < 3) return;
    let live = true;
    const t = window.setTimeout(() => api.get<{ matches: AuditMatch[] }>(`/api/worklist/audit?report=${encodeURIComponent(no)}`).then(({ matches: l }) => { if (!live) return; use(l.length === 1 ? l[0] : null); setFound({ no, list: l, used: l.length === 1 ? l[0].id : null }); }).catch(() => live && setFound({ no, list: [], used: null, failed: true })), 400);
    return () => { live = false; window.clearTimeout(t); };
  }, [no, on, again]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!on || no.length < 3) return [null, false, false];
  if (!can('audits')) return [null, true, false];
  if (found?.no !== no) return [<div className="fromaudit" role="status">Looking for the audit {no}…</div>, false, true];
  if (found.failed) return [<div className="fromaudit warn" role="alert"><span>The audit of {no} could not be looked up. Fill in the details below, or</span><button type="button" onClick={() => { setFound(null); setAgain(again + 1); }}>try again</button></div>, true, false];
  if (!found.list.length) return [<div className="fromaudit warn" role="status">No audit has the number {found.no}. Fill in the details below.</div>, true, false];
  if (found.used) return [<div className="fromaudit" role="status">Details from audit {found.no}. You can change them {short ? 'under More details' : 'below'}.</div>, true, false];
  return [<div className="fromaudit warn" role="status"><span>{found.list.length} audits have the number {found.no}. Choose one:</span>{found.list.map((m) => <button key={m.id} type="button" onClick={() => { use(m); setFound({ ...found, used: m.id }); }}>{[m.sub_category, m.won && `WON ${m.won}`, m.issue_date].filter(Boolean).join(', ') || `Record ${m.id}`}</button>)}</div>, false, false];
}
/** The number an internal finding will get on saving. */
function useNextNo(on: boolean, v: Record<string, any>, round: number): string {
  const [no, setNo] = useState(''), ask = on && !v.finding_no && givesNumber(v) ? qs({ type: v.finding_type, report: String(v.report_no ?? '').trim(), date: v.issue_date }) : '', q = useDebounced(ask, 400);
  useEffect(() => { setNo(''); if (!q) return; let live = true; api.get(`/api/worklist/finding-no${q}`).then((r) => live && setNo(r.value)).catch(() => {}); return () => { live = false; }; }, [q, round]);
  return ask ? no : '';
}

function DeletedBin({ cfg, onClose, onRestored }: { cfg: RegisterConfig; onClose: () => void; onRestored: () => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const { toast } = useApp();
  const load = () => api.get(`/api/deleted/${cfg.code}`).then(setRows);
  useEffect(() => { load(); }, []);
  return (
    <Drawer title={`Deleted records · ${cfg.name}`} onClose={onClose}>
      <table className="plain"><thead><tr><th>Key</th><th>Deleted</th><th /></tr></thead><tbody>
        {rows.map((r) => <tr key={r.id}><td>{cfg.keyFields.map((k) => r.data[k]).filter(Boolean).join(' / ') || r.data.uid || r.id}</td><td>{r.updated_at}</td>
          <td><button className="sm" onClick={async () => { await api.post(`/api/item/${r.id}/restore`); toast('Restored.'); load(); onRestored(); }}>Restore</button></td></tr>)}
      </tbody></table>
      {!rows.length && <div className="empty">Nothing deleted.</div>}
    </Drawer>
  );
}

// Register scorecards: the same Looker-style tiles as the dashboard, computed from the loaded year.
function RegisterScorecards({ cfg, rows, overdue, sf, setSf }: { cfg: RegisterConfig; rows: Row[]; overdue: number; sf: string | null; setSf: (v: string | null) => void }) {
  const sk = roleKey(cfg, 'status') || '', ak = roleKey(cfg, 'actual_date') || '';
  const st = (r: Row) => String(r.data[sk] ?? '').trim();
  const closed = rows.filter((r) => ended(cfg, st(r))).length;
  const pick = (v: string) => () => setSf(sf === v ? null : v);
  if (cfg.code === 'FND') {
    const ty = (t: string) => rows.filter((r) => String(r.data.finding_type ?? '').toUpperCase() === t);
    const ncr = ty('NCR'), obs = ty('OBSERVATION');
    const open = (xs: Row[]) => xs.filter((r) => !CLOSED_RE.test(st(r))).length;
    return (
      <ScoreRow>
        <Stat tone="blue" n={ncr.length.toLocaleString()} t="NCR count" d={`${open(ncr)} open`} />
        <Stat tone="blue" n={obs.length.toLocaleString()} t="Observation count" d={`${open(obs)} open`} />
        <Stat tone={rows.length - closed ? 'amber' : 'blue'} n={(rows.length - closed).toLocaleString()} t="Open" onClick={pick('Open')} />
        <Stat tone="grey" n={closed.toLocaleString()} t="Closed" onClick={pick('Closed')} />
        <Scorecard label="Closure rate" value={pct(rows.length ? closed / rows.length : null, 0)} bar={rows.length ? closed / rows.length : null} />
        <Stat tone={overdue ? 'red' : 'blue'} n={overdue.toLocaleString()} t="Open over 90 days" onClick={pick('__overdue')} />
      </ScoreRow>
    );
  }
  if (cfg.code === 'AUD' || cfg.code === 'TRN') {
    const done = rows.filter((r) => (ak && r.data[ak]) || CLOSED_RE.test(st(r))).length;
    const canc = rows.filter((r) => /cancel|postpon/i.test(st(r))).length;
    const planned = rows.length - canc;
    return (
      <ScoreRow>
        <Stat tone="blue" n={rows.length.toLocaleString()} t="Planned" d={canc ? `${canc} cancelled / postponed` : undefined} onClick={() => setSf(null)} />
        <Stat tone="grey" n={done.toLocaleString()} t="Conducted" />
        <Stat tone={planned - done > 0 ? 'amber' : 'blue'} n={Math.max(0, planned - done).toLocaleString()} t="Pending" />
        <Scorecard label="Completion" value={pct(planned ? done / planned : null, 0)} bar={planned ? done / planned : null} />
        <Stat tone={overdue ? 'red' : 'blue'} n={overdue.toLocaleString()} t="Overdue" onClick={pick('__overdue')} />
      </ScoreRow>
    );
  }
  if (cfg.code === 'WQT') {
    const valid = rows.filter((r) => /^valid$/i.test(st(r))), today = new Date().toISOString().slice(0, 10), lim = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10), dk = roleKey(cfg, 'due_date') || '';
    const soon = valid.filter((r) => { const d = String(r.data[dk] ?? ''); return d >= today && d <= lim; }).length;
    return (
      <ScoreRow>
        <Stat tone="blue" n={rows.length.toLocaleString()} t="Qualifications" d={`${new Set(rows.map((r) => r.data.welder_id)).size.toLocaleString()} welders`} onClick={() => setSf(null)} />
        <Stat tone="blue" n={valid.length.toLocaleString()} t="Valid" d={`${new Set(valid.map((r) => r.data.welder_id)).size.toLocaleString()} welders`} />
        <Stat tone={soon ? 'amber' : 'blue'} n={soon.toLocaleString()} t="Expire within 90 days" />
        <Stat tone="grey" n={closed.toLocaleString()} t="Expired / cancelled" />
        <Stat tone={overdue ? 'red' : 'blue'} n={overdue.toLocaleString()} t="Marked valid, date passed" onClick={overdue ? pick('__overdue') : undefined} />
      </ScoreRow>
    );
  }
  return (
    <ScoreRow>
      <Stat tone="blue" n={rows.length.toLocaleString()} t="Records" onClick={() => setSf(null)} />
      {sk && <Stat tone={rows.length - closed ? 'amber' : 'blue'} n={(rows.length - closed).toLocaleString()} t="Open / active" />}
      {sk && <Stat tone="grey" n={closed.toLocaleString()} t="Closed / completed" />}
      <Stat tone={overdue ? 'red' : 'blue'} n={overdue.toLocaleString()} t="Overdue" onClick={overdue ? pick('__overdue') : undefined} />
    </ScoreRow>
  );
}
