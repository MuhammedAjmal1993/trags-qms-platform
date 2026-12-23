// One digital form in its TRAGS layout: fill on screen, save, and download the controlled Excel, Word or PDF file filled.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Download, FilePlus2, Save, Trash2 } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../ctx';
import { Confirm, ErrorState, Skeleton } from '../components/ui';
import { STATUS_LABEL, downloadBlank, fillFormat, fromRecord, loadForm, loadIndex, recordName, statusOf, type FormatEntry, type FormatForm as Form, type FormatStatus, type SavedForm } from '../lib/formats';
import { drawList, drawSheet } from '../lib/formsheet';
import { saveBlob } from '../lib/excel';
import type { Values } from '../lib/formfill';
import { FORMAT_CHIP, dateOf } from './Formats';
import { FormatFile } from '../components/FormatFile';
import '../formats.css';

interface Draft { v: Values; name: string | null; version: number }
const store = { get: (k: string): Draft | null => { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch { return null; } }, set: (k: string, v: Draft | null) => { try { if (v) sessionStorage.setItem(k, JSON.stringify(v)); else sessionStorage.removeItem(k); } catch { /* storage full or private window: Save still works */ } } };

export default function FormatForm() {
  const { id = '' } = useParams(), [sp] = useSearchParams();
  // A new address is a new form: nothing of the previous one may stay behind.
  return <Page key={`${id}?${sp}`} id={id} rec={Number(sp.get('rec')) || 0} from={sp.get('from') || ''} />;
}

function Page({ id, rec, from }: { id: string; rec: number; from: string }) {
  const { can, toast } = useApp(), nav = useNavigate();
  const [f, setF] = useState<FormatEntry | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [status, setStatus] = useState<'DRAFT' | 'APPROVED' | 'WITHDRAWN'>('DRAFT');
  const [meta, setMeta] = useState<SavedForm | null>(null);
  const [saved, setSaved] = useState<SavedForm[]>([]);
  const [err, setErr] = useState('');
  const [plain, setPlain] = useState<FormatEntry | null>(null);
  const [tab, setTab] = useState(0);
  const [list, setList] = useState(() => window.innerWidth < 720);
  const [tick, setTick] = useState(0);
  const [name, setName] = useState<string | null>(null);
  const [auto, setAuto] = useState('');
  const [dirty, setDirty] = useState(false);
  const [restored, setRestored] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [ask, setAsk] = useState(false);
  const vals = useRef<Values>({}), base = useRef<Values>({}), version = useRef(0), timer = useRef(0), nameRef = useRef<string | null>(null), own = useRef<string | null>(null);
  const key = `format:${id}:${rec || from || 'new'}`;
  nameRef.current = name;

  const load = useCallback(async () => {
    setErr(''); setPlain(null);
    if (!can('documents')) { setErr('You have no access to the formats. Ask the administrator of the platform for the right to view documents.'); return; }
    try {
      const [ix, st] = await Promise.all([loadIndex(), api.get<{ status: Record<string, FormatStatus> }>('/api/formats/state')]);
      const e = ix.formats.find((x) => x.id === id);
      if (!e) throw new Error('This format is not in the library.');
      if (!e.form) { setPlain(e); setStatus(statusOf(e, st.status)); return; }
      const src = /^[A-Z0-9]+:(\d+)$/.exec(from);
      const [fm, r, item, rs] = await Promise.all([loadForm(id), rec ? api.get<SavedForm>(`/api/formats/records/${rec}`) : null, !rec && src ? api.get(`/api/item/${src[1]}`) : null, api.get<SavedForm[]>(`/api/formats/records?format=${encodeURIComponent(id)}`)]);
      if (r && r.format_id !== id) throw new Error('This saved form belongs to another format.');
      const start: Values = r ? r.data! : { ...Object.fromEntries(fm.on.map((k) => [k, true])), ...(item ? fromRecord(fm, item.data) : {}) };
      const d = store.get(key), keep = d && d.version === (r?.version ?? 0) ? d : null;
      base.current = start; vals.current = { ...(keep?.v ?? start) }; version.current = r?.version ?? 0;
      own.current = r && r.name && r.name !== recordName(fm, r.data!).name ? r.name : null; // a name typed by the user; else it follows the report number
      setName(keep ? keep.name : own.current); setAuto(recordName(fm, vals.current).name); setDirty(!!keep); setRestored(!!keep);
      if (item) setNote('Filled from the register record. Check every entry before you use the form.');
      setF(e); setStatus(statusOf(e, st.status)); setMeta(r); setSaved(rs); setForm(fm); setTick((t) => t + 1);
    } catch (e: any) { setErr(e.message || 'The form could not be loaded.'); }
  }, [id, rec, from, key]);
  useEffect(() => { load(); return () => clearTimeout(timer.current); }, [load]);
  useEffect(() => { const h = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); }; window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h); }, [dirty]);

  const sheet = form?.sheets[Math.min(tab, form.sheets.length - 1)];
  const ro = !can('documents', rec ? 'edit' : 'create');
  const drawn = useMemo(() => (!f || !form || !sheet ? null : list ? { html: drawList(form, sheet, vals.current, ro), width: 0 } : drawSheet(f, form, sheet, vals.current, ro)), [f, form, sheet, list, ro, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const html = useMemo(() => ({ __html: drawn?.html || '' }), [drawn]);
  // The sheet is made smaller to fit the page, but never so small that it cannot be read; then it scrolls.
  const stage = useRef<HTMLDivElement>(null), [zoom, setZoom] = useState(1);
  useLayoutEffect(() => {
    const el = stage.current; if (!el || !drawn?.width) return;
    const fit = () => setZoom(Math.max(0.62, Math.min(1.25, (el.clientWidth - 42) / drawn.width)));
    fit(); const o = new ResizeObserver(fit); o.observe(el); return () => o.disconnect();
  }, [drawn]);

  const remember = () => { clearTimeout(timer.current); timer.current = window.setTimeout(() => { store.set(key, { v: vals.current, name: nameRef.current, version: version.current }); if (form) setAuto(recordName(form, vals.current).name); }, 350); };
  const onInput = (e: React.FormEvent<HTMLDivElement>) => {
    const t = e.target as HTMLInputElement, k = t.dataset.k; if (!k) return;
    if (t.type === 'checkbox') {
      if (t.checked && t.dataset.g) e.currentTarget.querySelectorAll<HTMLInputElement>('input[type=checkbox]').forEach((o) => { if (o !== t && o.checked && o.dataset.g === t.dataset.g && o.dataset.r === t.dataset.r) { o.checked = false; vals.current[o.dataset.k!] = false; } });
      vals.current[k] = t.checked;
    } else vals.current[k] = t.value;
    if (!dirty) setDirty(true); remember();
  };
  const onClick = (e: React.MouseEvent) => { const c = (e.target as HTMLElement); if (c.matches('td.k')) c.querySelector('input')?.click(); };

  if (plain) return <FormatFile f={plain} status={status} />;
  if (err) return <ErrorState message={err} onRetry={load} action={<Link className="btn" to="/formats">All formats</Link>} />;
  if (!f || !form || !sheet || !drawn) return <Skeleton h={420} />;
  const shown = name ?? auto, old = meta && meta.revision !== f.rev, stopped = status === 'WITHDRAWN' && !rec;
  const hand = form.left.map((k) => form.fields.find((x) => x.key === k)).filter((x) => x && x.type !== 'signature').map((x) => x!.label);
  const save = async () => {
    setBusy('save');
    try {
      const won = recordName(form, vals.current).won, data = Object.fromEntries(Object.entries(vals.current).filter(([k, v]) => v !== '' && v !== null && v !== undefined && (v !== false || form.on.includes(k))));
      const b = { format_id: id, name: shown, won, source: from || meta?.source || null, data, version: version.current };
      clearTimeout(timer.current);
      const r = rec ? await api.put(`/api/formats/records/${rec}`, b) : await api.post('/api/formats/records', b);
      store.set(key, null); setDirty(false); setRestored(false); toast('Form saved.');
      if (!rec) nav(`/formats/${encodeURIComponent(id)}?rec=${r.id}`, { replace: true }); else { version.current = r.version; base.current = { ...vals.current }; }
    } catch (e: any) { toast(e.message, 'err'); remember(); }
    setBusy('');
  };
  const file = async () => {
    setBusy('file');
    try {
      const r = await fillFormat(f, form, vals.current, status, shown); saveBlob(r.blob, r.name);
      const more = r.cut.length > 6 ? ` and ${r.cut.length - 6} more` : '';
      if (r.notPlaced.length) setNote(`Write by hand in the file: ${r.notPlaced.join(', ')}.`);
      else if (r.cut.length) setNote(`These entries may be longer than their cell in the file: ${r.cut.slice(0, 6).join(', ')}${more}. Check them before you print.`);
      else if (r.odd) setNote('The PDF cannot show some letters you typed. Check the file.');
      toast(`${r.name} downloaded.${r.notPlaced.length ? ' Some entries must be written by hand.' : ''}`, r.notPlaced.length ? 'err' : 'ok');
    } catch (e: any) { toast(e.message || 'The file could not be made.', 'err'); }
    setBusy('');
  };
  const reset = () => { vals.current = { ...base.current }; clearTimeout(timer.current); store.set(key, null); setName(own.current); setAuto(recordName(form, vals.current).name); setDirty(false); setRestored(false); setTick((t) => t + 1); };
  const del = async () => { setAsk(false); setBusy('del'); try { await api.del(`/api/formats/records/${rec}`); store.set(key, null); setDirty(false); toast('Saved form deleted.'); nav('/formats?tab=saved', { replace: true }); } catch (e: any) { toast(e.message, 'err'); } setBusy(''); };

  return (
    <div className="ff">
      <div className="ff-top no-print">
        <Link className="ff-back" to={rec ? '/formats?tab=saved' : '/formats'}><ArrowLeft size={16} aria-hidden /> {rec ? 'Saved forms' : 'All formats'}</Link>
        <h2>{f.id} {f.title} <small>R{f.rev}</small> <span className={`chip ${FORMAT_CHIP[status]}`}>{STATUS_LABEL[status]}</span></h2>
      </div>
      <div className="ff-tools card no-print">
        <label className="f ff-q">Form name or report number<input value={shown} maxLength={120} disabled={ro || busy === 'save'} placeholder="Taken from the report number" onChange={(e) => { setName(e.target.value); setDirty(true); nameRef.current = e.target.value; remember(); }} /></label>
        <div className="acts">
          {!ro && !stopped && <button className="primary" disabled={!!busy || (!dirty && !!rec)} onClick={save}><Save size={15} aria-hidden /> {busy === 'save' ? 'Saving' : dirty || !rec ? 'Save' : 'Saved'}</button>}
          <button disabled={!!busy || stopped} onClick={file}><Download size={15} aria-hidden /> {busy === 'file' ? 'Preparing' : `Download ${f.kind}`}</button>
          <button disabled={!!busy} onClick={async () => { setBusy('blank'); try { await downloadBlank(f, status); } catch (e: any) { toast(e.message, 'err'); } setBusy(''); }}>Blank file</button>
          {rec > 0 && !stopped && <Link className="btn" to={`/formats/${encodeURIComponent(id)}`}><FilePlus2 size={15} aria-hidden /> New</Link>}
          {rec > 0 && can('documents', 'delete') && <button disabled={!!busy} aria-label="Delete this saved form" title="Delete this saved form" onClick={() => setAsk(true)}><Trash2 size={15} aria-hidden /></button>}
        </div>
        {saved.length > 0 && <label className="f">Saved forms<select value={rec || ''} disabled={busy === 'save'} onChange={(e) => nav(`/formats/${encodeURIComponent(id)}${e.target.value ? `?rec=${e.target.value}` : ''}`)}><option value="">{rec ? 'New form' : 'Open a saved form'}</option>{saved.map((r) => <option key={r.id} value={r.id}>{r.name || `Form ${r.id}`} ({dateOf(r.updated_at)})</option>)}</select></label>}
      </div>
      {status === 'DRAFT' && <p className="ff-note no-print">This format is a draft. The QA/QC Manager must approve it before it is used for project records.</p>}
      {status === 'WITHDRAWN' && <p className="ff-note no-print">This format is withdrawn. New forms cannot be started with it.</p>}
      {old && <p className="ff-note no-print">This form was started with revision R{meta!.revision}. The download uses the present revision R{f.rev}: check all entries.</p>}
      {restored && <p className="ff-note info no-print">Entries you did not save are back on this form. <button className="sm" disabled={!!busy} onClick={reset}>Discard them</button></p>}
      {note && <p className="ff-note info no-print" role="status">{note}</p>}
      {(f.warn || hand.length > 0) && <details className="ff-warn no-print"><summary>Points to check in this format</summary><ul>{hand.length > 0 && <li>Write by hand in the downloaded file: {hand.join(', ')}.</li>}{f.warn?.map((w) => <li key={w}>{w}</li>)}</ul></details>}
      <div className="ff-view no-print">
        {form.sheets.length > 1 && <div className="tabs" role="tablist">{form.sheets.map((s, i) => <button key={s.name + i} role="tab" aria-selected={i === tab} className={i === tab ? 'on' : ''} onClick={() => setTab(i)}>{s.name}</button>)}</div>}
        <div className="seg" role="group" aria-label="View"><button aria-pressed={!list} className={list ? '' : 'on'} onClick={() => setList(false)}>TRAGS layout</button><button aria-pressed={list} className={list ? 'on' : ''} onClick={() => setList(true)}>List</button></div>
      </div>
      <div ref={stage} inert={busy === 'save'} className={list ? 'ff-fields card' : 'ff-stage'}>
        <div className={list ? '' : 'ff-sheet'} style={list ? undefined : { zoom }} onInput={onInput} onClick={onClick} dangerouslySetInnerHTML={html} />
      </div>
      <p className="muted small no-print">The downloaded {f.kind} file is the controlled TRAGS format with your entries in it. Signatures stay blank and are signed on the document.</p>
      {ask && <Confirm danger yes="Delete" text={`Delete the saved form "${shown || rec}"?`} onNo={() => setAsk(false)} onYes={del} />}
    </div>
  );
}
