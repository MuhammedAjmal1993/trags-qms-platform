// Monthly QA/QC Report: choose the month, check the registers, read the slides, change the words, issue, download.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Download, FileCheck2, Printer, RotateCcw, Upload } from 'lucide-react';
import { api, fileUrl } from '../api';
import { useApp } from '../ctx';
import { Confirm, ErrorState, Modal, Skeleton, Spinner } from '../components/ui';
import SlideView from '../components/SlideView';
import { saveBlob } from '../lib/excel';
import { fillPptx, fontsOf, slidesOf } from '../lib/pptxfill';
import { monthlyDeck, longDay, type EditableText } from '../../shared/monthly-deck';
import { FIGURES, figureChanges, showFigure, type FigureLabel } from '../../shared/monthly-labels';
import { addMonths, longMonth, type Fig, type MonthlyReport as Report } from '../../shared/monthly';
import '../monthly.css';

interface Source { code: string; name: string; state: string; note: string; newest: string | null; at: string | null }
interface Draft { report: Report; texts: Record<string, string>; baseline: { count: number; at: string } | null; sources: Source[]; master: { file: string; at: string } | null }
interface IssueLine { id: number; issue_no: number; cutoff: string; issued_by: string; issued_at: string; file: string | null }
interface Issue extends IssueLine { month: string; report: Report; texts: Record<string, string> }

const SLIDES: { name: string; groups: string[] }[] = [
  { name: 'Cover', groups: [] }, { name: 'At a glance', groups: ['Audits', 'Findings'] }, { name: 'Audits', groups: ['Audits'] }, { name: 'Findings', groups: ['Findings'] }, { name: 'Training', groups: ['Training'] },
  { name: 'Inspection and RFI', groups: ['Source inspection (NFI)', 'RFI'] }, { name: 'Welding', groups: ['Welding'] }, { name: 'Customer feedback', groups: ['Customer feedback'] }, { name: 'Awards', groups: ['Awards'] }, { name: 'Lessons learned', groups: ['Lessons learned'] },
];
const CHIP: Record<string, string> = { 'Up to date': 'closed', Failed: 'red', Held: 'amber', Old: 'amber', 'Newer copy on the PC': 'amber' };
const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const nowInQatar = () => new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
const fileName = (month: string, tail: string) => `TRAGS Monthly QA QC Report - ${longMonth(month)}${tail}.pptx`;
const issuedAt = (v: string) => new Date(`${v.replace(' ', 'T')}Z`).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

const REG: Record<string, string> = { WRR: 'Welding', AWD: 'Awards', RFI: 'RFI' };
const noteText = (n: { register: string; text: string }) => (n.text.startsWith(REG[n.register]) ? n.text : `${REG[n.register] ?? n.register}: ${n.text}`);
const loadedFonts = new Set<string>();
async function loadFonts(master: Uint8Array) {
  for (const f of fontsOf(master)) {
    const k = `${f.family} ${f.weight}`; if (loadedFonts.has(k)) continue; loadedFonts.add(k);
    try { document.fonts.add(await new FontFace(f.family, f.data as unknown as ArrayBuffer, { weight: String(f.weight) }).load()); } catch { /* the app's own font is used */ }
  }
}

export default function MonthlyReport() {
  const { can, toast } = useApp();
  const today = nowInQatar();
  const [month, setMonth] = useState(addMonths(today.slice(0, 7), -1));
  const [cutoff, setCutoff] = useState(today);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [master, setMaster] = useState<{ key: string; bytes: Uint8Array } | null>(null);
  const [issues, setIssues] = useState<IssueLine[]>([]);
  const [issue, setIssue] = useState<{ issue: Issue; now: Report } | null>(null);
  const [slide, setSlide] = useState(1);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [asking, setAsking] = useState(false);
  const [records, setRecords] = useState<{ f: FigureLabel; fig: Fig } | null>(null);
  const [printing, setPrinting] = useState(false);
  const run = useRef(0);

  const load = async () => {
    const n = ++run.current; setErr('');
    try {
      const [d, list] = await Promise.all([api.get<Draft>(`/api/monthly/${month}?cutoff=${cutoff}`), api.get<IssueLine[]>(`/api/monthly/${month}/issues`)]);
      if (n !== run.current) return;
      setDraft(d); setIssues(list);
      const key = d.master ? d.master.file : 'standard';
      if (master?.key !== key) {
        const r = await fetch(d.master ? fileUrl(d.master.file) : '/report/monthly-master.pptx', { credentials: 'same-origin' });
        if (!r.ok) throw new Error('The PowerPoint design could not be loaded.');
        const bytes = new Uint8Array(await r.arrayBuffer()); await loadFonts(bytes);
        if (n === run.current) setMaster({ key, bytes });
      }
    } catch (e: any) { if (n === run.current) setErr(e.message || 'The report could not be loaded.'); }
  };
  useEffect(() => { setIssue(null); if (month && cutoff >= `${month}-01`) load(); else setErr('The cut-off date is before the report month.'); }, [month, cutoff]); // eslint-disable-line react-hooks/exhaustive-deps

  // While another month or cut-off is loading, the old draft is not shown, edited or saved under the new name.
  const current = !!draft && draft.report.month === month && draft.report.cutoff === cutoff;
  const report = issue?.issue.report ?? (current ? draft?.report : undefined), texts = issue?.issue.texts ?? draft?.texts;
  const deck = useMemo(() => (report && texts ? monthlyDeck(report, texts) : null), [report, texts]);
  const built = useMemo(() => { if (!deck || !master) return null; try { const r = fillPptx(master.bytes, deck.fill); return { ...r, slides: slidesOf(r.file), error: '' }; } catch (e: any) { return { file: null, slides: [], unknown: [], missing: [], error: e.message as string }; } }, [deck, master]);

  useEffect(() => {
    if (!printing) return;
    const css = document.createElement('style'); css.textContent = '@page { size: 13.333in 7.5in; margin: 0 }'; document.head.append(css); document.body.classList.add('mr-printing');
    const title = document.title; document.title = `TRAGS Monthly QA QC Report - ${longMonth(report?.month ?? month)}`;
    const t = setTimeout(() => { window.print(); setPrinting(false); }, 150);
    return () => { clearTimeout(t); css.remove(); document.body.classList.remove('mr-printing'); document.title = title; };
  }, [printing]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keeps the button of the shown slide in view, sideways only.
  const nav = useRef<HTMLElement>(null);
  useEffect(() => { const n = nav.current, b = n?.children[slide - 1] as HTMLElement | undefined; if (n && b) n.scrollLeft = b.offsetLeft - n.offsetLeft - (n.clientWidth - b.offsetWidth) / 2; }, [slide]);

  const save = async (e: EditableText, value: string | null) => {
    if (!draft || !current || value === e.value || (value === null && !(e.key in draft.texts))) return;
    const before = draft.texts, next = { ...before }; if (value === null) delete next[e.key]; else next[e.key] = value;
    setDraft({ ...draft, texts: next });
    try { await api.put(`/api/monthly/${month}/text`, { field: e.key, value }); } catch (x: any) { setDraft((d) => (d ? { ...d, texts: before } : d)); toast(`Not saved: ${x.message}`, 'err'); }
  };
  const makeIssue = async () => {
    setAsking(false); setBusy('issue');
    try {
      const made = await api.post<{ id: number; issue_no: number }>(`/api/monthly/${month}/issue`, { cutoff });
      const full = await api.get<Issue>(`/api/monthly/issue/${made.id}`), file = fillPptx(master!.bytes, monthlyDeck(full.report, full.texts).fill).file, name = fileName(month, ` (Issue ${made.issue_no})`);
      const blob = new Blob([file as unknown as BlobPart], { type: PPTX }), fd = new FormData(); fd.append('file', new File([blob], name, { type: PPTX }));
      try { await api.form(`/api/monthly/issue/${made.id}/file`, fd); } catch { toast('The report is issued. Its file could not be stored; it is built again when you download it.', 'err'); }
      saveBlob(blob, name); toast(`Issue ${made.issue_no} is saved and downloaded.`); await load();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(''); }
  };
  const openIssue = async (id: number) => {
    setBusy(`open${id}`);
    try { const i = await api.get<Issue>(`/api/monthly/issue/${id}`); const now = await api.get<Draft>(`/api/monthly/${i.month}?cutoff=${i.cutoff}`); setIssue({ issue: i, now: now.report }); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(''); }
  };
  const uploadDesign = async (f: File) => {
    setBusy('design');
    try {
      const bytes = new Uint8Array(await f.arrayBuffer()), r = fillPptx(bytes, deck!.fill);
      if (!Object.keys(deck!.fill.text).some((k) => !r.missing.includes(k))) throw new Error('This file has none of the named fields. Download the present design, change it, and upload that file.');
      const fd = new FormData(); fd.append('file', f); fd.append('label', 'Monthly QA/QC Report (PowerPoint)'); await api.form('/api/templates/MONTHLY', fd);
      toast(r.unknown.length ? `Design saved. These names are not known and stay as they are: ${r.unknown.slice(0, 5).join(', ')}` : r.missing.length ? `Design saved. ${r.missing.length} fields are not on your slides.` : 'Design saved. All fields were found.', r.unknown.length ? 'err' : undefined);
      await load();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(''); }
  };

  const warnings = draft && current ? [...draft.sources.filter((s) => s.state !== 'Up to date').map((s) => `${s.name}: ${s.state}${s.note ? `. ${s.note}` : ''}`), ...draft.report.notes.map(noteText)] : [];
  const mine = deck?.editable.filter((e) => e.slide === slide) ?? [], groups = SLIDES[slide - 1].groups;
  const ready = !!built?.file && !busy && !err;
  return (
    <div className="mr">
      <div className="card mr-bar no-print">
        <label className="f">Report month<input type="month" value={month} max={today.slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} /></label>
        <label className="f">Cut-off date<input type="date" value={cutoff} max={today} onChange={(e) => e.target.value && setCutoff(e.target.value)} /></label>
        <div className="mr-acts">
          <button disabled={!ready} onClick={() => (issue?.issue.file ? window.open(fileUrl(issue.issue.file, true)) : saveBlob(new Blob([built!.file as unknown as BlobPart], { type: PPTX }), fileName(report!.month, issue ? ` (Issue ${issue.issue.issue_no})` : ' (draft)')))}><Download size={16} aria-hidden /> PowerPoint</button>
          <button disabled={!ready} onClick={() => setPrinting(true)}><Printer size={16} aria-hidden /> PDF</button>
          {can('reports', 'approve') && !issue && <button className="primary" disabled={!ready || !draft} onClick={() => setAsking(true)}><FileCheck2 size={16} aria-hidden /> {busy === 'issue' ? 'Issuing…' : 'Issue report'}</button>}
        </div>
      </div>
      {issue && <div className="mr-banner" role="status"><div><b>Issue {issue.issue.issue_no} of {longMonth(issue.issue.month)}</b>, cut-off {longDay(issue.issue.cutoff)}, issued by {issue.issue.issued_by}. Its figures and words do not change.</div><button onClick={() => setIssue(null)}>Back to the draft</button></div>}
      {err ? <ErrorState message={err} onRetry={load} /> : !built || !deck || !report ? <Skeleton h={320} n={2} /> : built.error ? <ErrorState message={built.error} /> : (
        <div className="mr-grid">
          <section aria-label="Slides" className="mr-main">
            <nav ref={nav} className="mr-nav" aria-label="Slide">{SLIDES.map((s, i) => <button key={s.name} className={slide === i + 1 ? 'on' : ''} aria-current={slide === i + 1 ? 'true' : undefined} onClick={() => setSlide(i + 1)}><span>{i + 1}</span>{s.name}</button>)}</nav>
            <div className="mr-stage">{built.slides[slide - 1] && <SlideView slide={built.slides[slide - 1]} label={`Slide ${slide}: ${SLIDES[slide - 1].name}`} />}</div>
            <div className="mr-step"><button disabled={slide === 1} onClick={() => setSlide(slide - 1)}><ChevronLeft size={16} aria-hidden /> Back</button><span>{slide} of {SLIDES.length}</span><button disabled={slide === SLIDES.length} onClick={() => setSlide(slide + 1)}>Next <ChevronRight size={16} aria-hidden /></button></div>
            {mine.length > 0 && !issue && (
              <div className="card"><h2>Words on this slide</h2><p className="muted small">Proposed from the registers. Change what you need; it is saved as you type.</p>
                <div className="mr-words">{mine.map((e) => <Words key={`${month}:${e.key}`} e={e} locked={!can('reports', 'edit')} save={save} />)}</div></div>)}
            {groups.length > 0 && (
              <div className="card"><h2>Figures from the registers</h2><p className="muted small">Select a figure to see its records.</p>
                <div className="mr-figs">{FIGURES.filter((f) => groups.includes(f.group)).map((f) => {
                  const g = report.figures[f.key]; if (!g) return null; const old = g.period && g.period < month ? longMonth(g.period) : '';
                  const body = <><span>{f.label}{old && <small>{old}</small>}</span><b>{showFigure(f, g.value)}</b></>;
                  return g.ids.length ? <button key={f.key} onClick={() => setRecords({ f, fig: g })}>{body}</button> : <div key={f.key}>{body}</div>;
                })}</div></div>)}
          </section>
          <aside className="mr-side no-print">
            {issue && <Changes issue={issue.issue} now={issue.now} />}
            {!issue && draft && current && <div className="card"><h2>Check before you issue</h2>
              <ul className="mr-src">{draft.sources.map((s) => <li key={s.code}><div><b>{s.name}</b><span className="muted small">{s.newest ? `Last entry ${longDay(s.newest)}` : 'Last entry date not known'}</span></div><span className={`chip ${CHIP[s.state] ?? ''}`}>{s.state}</span></li>)}</ul>
              {draft.report.notes.map((n) => <p key={n.register} className="mr-note">{noteText(n)}</p>)}
              <p className="muted small">{draft.baseline ? `The plan of this month was saved on ${longDay(draft.baseline.at.slice(0, 10))} with ${draft.baseline.count} audits and trainings.` : 'No plan was saved at the start of this month. An audit moved to another month is not counted as planned.'}</p></div>}
            <div className="card"><h2>Issued reports</h2>{issues.length === 0 ? <p className="muted">None for {longMonth(month)}.</p> : <ul className="mr-iss">{issues.map((i) => <li key={i.id}><div><b>Issue {i.issue_no}</b><span className="muted small">Cut-off {longDay(i.cutoff)}<br />{issuedAt(i.issued_at)}, {i.issued_by}</span></div>
              <button disabled={!!busy} onClick={() => openIssue(i.id)}>{busy === `open${i.id}` ? 'Opening…' : 'Open'}</button></li>)}</ul>}</div>
            {can('admin', 'edit') && !issue && <details className="card mr-design"><summary>Change the report design</summary>
              <p className="small">Download the design, change colours, positions or fixed words in PowerPoint, and upload it. Keep the shape names (Home, Arrange, Selection Pane): the app finds each field by its name.</p>
              <div className="mr-acts"><button onClick={() => saveBlob(new Blob([master!.bytes as unknown as BlobPart], { type: PPTX }), 'Monthly report design.pptx')}><Download size={16} aria-hidden /> Download design</button>
                <label className="btn mr-file"><Upload size={16} aria-hidden /> {busy === 'design' ? 'Checking…' : 'Upload design'}<input type="file" accept=".pptx" disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadDesign(f); }} /></label>
                {draft?.master && <button onClick={async () => { try { await api.del('/api/templates/MONTHLY'); toast('The standard design is used again.'); load(); } catch (e: any) { toast(e.message, 'err'); } }}><RotateCcw size={16} aria-hidden /> Use the standard design</button>}</div></details>}
          </aside>
        </div>)}
      {asking && <Confirm yes="Issue report" onNo={() => setAsking(false)} onYes={makeIssue} text={<div><p><b>{longMonth(month)}</b>, cut-off <b>{longDay(cutoff)}</b>. The figures and words are saved as Issue {(issues[0]?.issue_no ?? 0) + 1} and do not change after this.</p>{warnings.length > 0 && <><p><b>Please note:</b></p><ul>{warnings.map((w) => <li key={w}>{w}</li>)}</ul></>}</div>} />}
      {records && <Records {...records} onClose={() => setRecords(null)} />}
      {printing && built && createPortal(<div className="mr-print">{built.slides.map((s, i) => <SlideView key={i} slide={s} scale={4 / 3} label={`Slide ${i + 1}`} />)}</div>, document.body)}
    </div>
  );
}

function Words({ e, locked, save }: { e: EditableText; locked: boolean; save: (e: EditableText, v: string | null) => void }) {
  const [v, setV] = useState(e.value);
  useEffect(() => setV(e.value), [e.value]);
  const last = useRef(save); last.current = save;
  useEffect(() => { if (locked || v === e.value) return; const t = setTimeout(() => last.current(e, v), 1200); return () => clearTimeout(t); }, [v, e, locked]);
  return (
    <div className="mr-word">
      <label className="f">{e.label}<textarea rows={v.length > 70 ? 3 : 1} maxLength={600} value={v} readOnly={locked} onChange={(x) => setV(x.target.value)} onBlur={() => save(e, v)} /></label>
      {!locked && e.value !== e.proposed && <button className="sm" onClick={() => save(e, null)}><RotateCcw size={13} aria-hidden /> Use the proposal</button>}
    </div>
  );
}

function Changes({ issue, now }: { issue: Issue; now: Report }) {
  const c = figureChanges(issue.report.figures, now.figures);
  return <div className="card"><h2>Changes since this issue</h2>{c.length === 0 ? <p className="muted">The registers still give the same figures.</p> : <table className="plain"><thead><tr><th>Figure</th><th>Issued</th><th>Now</th></tr></thead><tbody>{c.map((x) => <tr key={x.key}><td><b>{x.group}</b><br />{x.label}</td><td>{x.before}</td><td>{x.after}</td></tr>)}</tbody></table>}</div>;
}

function Records({ f, fig, onClose }: { f: FigureLabel; fig: Fig; onClose: () => void }) {
  const { registers } = useApp();
  const [rows, setRows] = useState<any[] | null>(null), [err, setErr] = useState('');
  useEffect(() => { api.get(`/api/records/${fig.register}?ids=${fig.ids.join(',')}`).then((d) => setRows(d.rows)).catch((e) => setErr(e.message)); }, [fig]);
  const cfg = registers.find((r) => r.code === fig.register), col = (role: string) => cfg?.columns.find((c) => c.role === role)?.key ?? '';
  const [uid, date, status] = [col('uid'), col('plan_date') || col('actual_date'), col('status')];
  return (
    <Modal title={`${f.group}: ${f.label} (${showFigure(f, fig.value)})`} onClose={onClose}>
      {err ? <ErrorState message={err} /> : !rows ? <Spinner /> : <><p className="muted small">{rows.length} {rows.length === 1 ? 'record' : 'records'} in {cfg?.name ?? fig.register}</p>
        <ul className="mr-recs">{rows.map((r) => <li key={r.id}><Link to={`/r/${fig.register}?id=${r.id}`}><b>{r.data[uid] || r.data.report_no || r.data.period || `Record ${r.id}`}</b><span>{[r.data[date], r.data.report_no, r.data[status]].filter(Boolean).join(' · ')}</span><span className="small">{String(r.data.description || r.data.subject || r.data.winner || '').slice(0, 140)}</span></Link></li>)}</ul></>}
    </Modal>
  );
}
