// Formats and digital forms: the index of all controlled formats (Level 4) and the forms filled with them.
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, FileText, PenLine } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../ctx';
import { Confirm, ErrorState, Skeleton, useDebounced } from '../components/ui';
import { STATUS_LABEL, downloadBlank, loadIndex, statusOf, type FormatEntry, type FormatStatus, type SavedForm } from '../lib/formats';
import { Rich, Tile } from '../components/Rich';
import '../formats.css';

export const FORMAT_CHIP = { DRAFT: 'amber', APPROVED: 'closed', WITHDRAWN: 'red' } as const;
export const dateOf = (v: string) => (v ? new Date(v.length === 10 ? `${v}T00:00:00` : `${v.replace(' ', 'T')}Z`).toLocaleDateString('en-GB', { dateStyle: 'medium' }) : '');
type State = { status: Record<string, FormatStatus>; records: Record<string, number> };
const byNo = new Intl.Collator('en', { numeric: true });

const NO_FILTER = { type: '', disc: '', qsp: '', status: '', kind: '', form: '' };

export default function Formats() {
  const { can, toast } = useApp();
  const [sp, setSp] = useSearchParams();
  const [all, setAll] = useState<FormatEntry[] | null>(null);
  const [st, setSt] = useState<State>({ status: {}, records: {} });
  const [err, setErr] = useState('');
  const [q, setQ] = useState(sp.get('q') || '');
  const [f, setF] = useState(NO_FILTER);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [ask, setAsk] = useState<'DRAFT' | 'APPROVED' | 'WITHDRAWN' | null>(null);
  const [busy, setBusy] = useState('');
  const saved = sp.get('tab') === 'saved';
  const load = () => { setErr(''); return Promise.all([loadIndex(), api.get<State>('/api/formats/state')]).then(([i, s]) => { setAll([...i.formats].sort((a, b) => byNo.compare(a.id, b.id))); setSt(s); }).catch((e) => setErr(e.message || 'The formats could not be loaded.')); };
  useEffect(() => { load(); }, []);
  const rows = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return (all || []).filter((x) => (!f.type || x.type === f.type) && (!f.disc || x.disc === f.disc) && (!f.qsp || x.qsp === f.qsp) && (!f.kind || x.kind === f.kind) && (!f.form || x.form) && (!f.status || statusOf(x, st.status) === f.status)
      && words.every((w) => /^f?\d[\w.]*$/.test(w) && x.no.toLowerCase().startsWith(w.replace(/^f/, '')) || `${x.id} ${x.title} ${x.variant} ${x.type} ${x.disc}`.toLowerCase().includes(w)));
  }, [all, st, q, f]);
  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!all) return <Skeleton h={220} n={2} />;
  const values = (k: 'type' | 'disc' | 'qsp') => [...new Set(all.map((x) => x[k]).filter(Boolean))].sort(byNo.compare);
  const count = (s: string) => all.filter((x) => statusOf(x, st.status) === s).length;
  const approve = can('documents', 'approve'), picked = rows.filter((x) => sel.has(x.id));
  const setStatus = async () => {
    const status = ask!; setAsk(null); setBusy('status');
    try { await api.put('/api/formats/status', { ids: picked.map((x) => x.id), status }); toast(`${picked.length} format${picked.length === 1 ? '' : 's'} set to ${STATUS_LABEL[status]}.`); setSel(new Set()); setSt(await api.get('/api/formats/state')); } catch (e: any) { toast(e.message, 'err'); }
    setBusy('');
  };
  const blank = async (x: FormatEntry) => { setBusy(x.id); try { await downloadBlank(x, statusOf(x, st.status)); } catch (e: any) { toast(e.message, 'err'); } setBusy(''); };
  const pick = (id: string, on: boolean) => setSel((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
  const drop = (k: keyof typeof f, label: string, o: [string, string][]) => <label className="f">{label}<select value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}><option value="">All</option>{o.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;
  const same = (a: string[]): [string, string][] => a.map((v) => [v, v]);
  const active = !!q || Object.values(f).some(Boolean), clear = () => { setQ(''); setF(NO_FILTER); };

  return (
    <div className="ff">
      <div className="tabs no-print" role="tablist">
        <button role="tab" aria-selected={!saved} className={saved ? '' : 'on'} onClick={() => setSp({})}>All formats ({all.length})</button>
        <button role="tab" aria-selected={saved} className={saved ? 'on' : ''} onClick={() => setSp({ tab: 'saved' })}>Saved forms ({Object.values(st.records).reduce((a, b) => a + b, 0)})</button>
      </div>
      {saved ? <Saved all={all} /> : <>
        <Rich><div className="kgrid k4">
          <Tile at={0} t="All formats" v={all.length} g="blue" i="table" s="Numbered TRAGS formats, Level 4" onClick={clear} />
          <Tile at={1} t="Fill on screen" v={all.filter((x) => x.form).length} g="violet" i="rfi" s="Fill, save and download the TRAGS file" on={f.form === '1'} onClick={() => setF({ ...f, form: f.form ? '' : '1' })} />
          <Tile at={2} t="Draft" v={count('DRAFT')} g="amber" i="find" s="Waiting for the QA/QC Manager" on={f.status === 'DRAFT'} onClick={() => setF({ ...f, status: f.status === 'DRAFT' ? '' : 'DRAFT' })} />
          <Tile at={3} t="Approved" v={count('APPROVED')} g="green" i="check" s="Ready for project records" on={f.status === 'APPROVED'} onClick={() => setF({ ...f, status: f.status === 'APPROVED' ? '' : 'APPROVED' })} />
        </div></Rich>
        {count('DRAFT') > 0 && <p className="ff-note">{count('DRAFT')} of {all.length} formats are drafts. The QA/QC Manager must approve a format before it is used for project records. Files of a draft format have DRAFT in the file name.</p>}
        <div className="card ff-filter">
          <label className="f ff-q">Search<input type="search" value={q} placeholder="Format number or title, for example 21 or hydrotest" onChange={(e) => setQ(e.target.value)} /></label>
          {drop('type', 'Type', same(values('type')))}{drop('disc', 'Discipline', same(values('disc')))}{drop('qsp', 'Procedure', same(values('qsp')))}
          {drop('kind', 'File', same(['Excel', 'Word', 'PDF']))}{drop('status', 'Status', Object.entries(STATUS_LABEL))}
        </div>
        <div className="ff-bar">
          <b>{rows.length} format{rows.length === 1 ? '' : 's'}</b>
          {active && <button className="sm" onClick={clear}>Clear filters</button>}
          {approve && <span className="ff-pick">
            <label className="ff-ck"><input type="checkbox" checked={!!rows.length && picked.length === rows.length} onChange={(e) => setSel(e.target.checked ? new Set(rows.map((x) => x.id)) : new Set())} />Select all shown</label>
            {picked.length > 0 && <><b>{picked.length} selected</b><button className="sm" disabled={!!busy} onClick={() => setAsk('APPROVED')}>Set approved</button><button className="sm" disabled={!!busy} onClick={() => setAsk('DRAFT')}>Set draft</button><button className="sm" disabled={!!busy} onClick={() => setAsk('WITHDRAWN')}>Withdraw</button></>}
          </span>}
        </div>
        <ul className="ff-list card">
          {rows.map((x) => { const s = statusOf(x, st.status), n = st.records[x.id]; return (
            <li key={x.id}>
              {approve && <input type="checkbox" aria-label={`Select format ${x.id}`} checked={sel.has(x.id)} onChange={(e) => pick(x.id, e.target.checked)} />}
              <span className="no"><b>{x.id}</b><small>R{x.rev}</small></span>
              <span className="ti">{x.form ? <Link to={`/formats/${encodeURIComponent(x.id)}`}>{x.title}</Link> : <b>{x.title}</b>}
                <small>{[x.type, x.disc !== 'General' && x.disc, x.qsp, x.kind, x.variant !== 'Main' && x.variant, n && `${n} saved`].filter(Boolean).join(' · ')}</small>
                {!x.form && <small>{x.ext ? 'No screen form: use the file.' : 'The file is not stored.'} {x.note}</small>}
                {x.warn && <details><summary>Point to check</summary><ul>{x.warn.map((w) => <li key={w}>{w}</li>)}</ul></details>}</span>
              <span className={`chip ${FORMAT_CHIP[s]}`}>{STATUS_LABEL[s]}</span>
              <span className="ac">
                {x.form ? <Link className="btn sm" to={`/formats/${encodeURIComponent(x.id)}`}><PenLine size={14} aria-hidden /> Fill</Link> : null}
                {x.ext && <button className="sm" disabled={busy === x.id} onClick={() => blank(x)} aria-label={`Download blank ${x.id} ${x.title}`}><Download size={14} aria-hidden /> {busy === x.id ? 'Loading' : 'Blank'}</button>}
              </span>
            </li>); })}
        </ul>
        {!rows.length && <div className="empty">No format matches. Clear the filters or search for another word.</div>}
      </>}
      {ask && <Confirm yes={ask === 'APPROVED' ? 'Set approved' : ask === 'DRAFT' ? 'Set draft' : 'Withdraw'} danger={ask === 'WITHDRAWN'} onNo={() => setAsk(null)} onYes={setStatus}
        text={<>{ask === 'APPROVED' ? 'Set these formats as approved for use? Do this only after the QA/QC Manager has approved them. Your name and the date are recorded.' : ask === 'DRAFT' ? 'Set these formats back to draft?' : 'Withdraw these formats? New forms can no longer be started with them. Saved forms stay.'}<br /><b>{picked.length} format{picked.length === 1 ? '' : 's'}:</b> {picked.slice(0, 12).map((x) => `${x.id} R${x.rev}`).join(', ')}{picked.length > 12 && ` and ${picked.length - 12} more`}</>} />}
    </div>
  );
}

function Saved({ all }: { all: FormatEntry[] }) {
  const [q, setQ] = useState(''), dq = useDebounced(q, 300);
  const [rows, setRows] = useState<SavedForm[] | null>(null);
  const [err, setErr] = useState('');
  const load = () => { setErr(''); api.get<SavedForm[]>(`/api/formats/records?q=${encodeURIComponent(dq)}`).then(setRows).catch((e) => setErr(e.message || 'The saved forms could not be loaded.')); };
  useEffect(load, [dq]);
  const by = new Map(all.map((x) => [x.id, x]));
  if (err) return <ErrorState message={err} onRetry={load} />;
  return <>
    <div className="card ff-filter"><label className="f ff-q">Search<input type="search" value={q} placeholder="Report number, work order or format number" onChange={(e) => setQ(e.target.value)} /></label></div>
    {!rows ? <Skeleton h={160} /> : rows.length ? <ul className="ff-list card">{rows.map((r) => <li key={r.id}>
      <span className="no"><b>{r.format_id}</b><small>R{r.revision}</small></span>
      <span className="ti"><Link to={`/formats/${encodeURIComponent(r.format_id)}?rec=${r.id}`}>{r.name || `Form ${r.id}`}</Link><small>{[by.get(r.format_id)?.title, r.won && `WON ${r.won}`].filter(Boolean).join(' · ')}</small></span>
      <span className="muted small">{dateOf(r.updated_at)}<br />{r.updated_by}</span>
      <span className="ac"><Link className="btn sm" to={`/formats/${encodeURIComponent(r.format_id)}?rec=${r.id}`}><FileText size={14} aria-hidden /> Open</Link></span>
    </li>)}</ul> : <div className="empty">{dq ? 'No saved form matches.' : 'No form is saved yet. Open a format, fill it and select Save.'}</div>}
    {rows && rows.length >= 300 && <p className="muted small">The newest 300 forms are shown. Search to find older ones.</p>}
  </>;
}
