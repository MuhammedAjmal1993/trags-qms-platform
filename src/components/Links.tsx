// "Comes from" and "Leads to" of a record, and the form that adds a link.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../ctx';
import { MODULE_OF_REGISTER } from '../../shared/registers';
import { KINDS, KIND_REGISTER, NOT_SEARCHED, type LinkRow } from '../../shared/links';
import { Confirm, Modal, Spinner, useDebounced } from './ui';
import { useRegName } from './Track';

export interface LinksAnswer { from: LinkRow[]; to: LinkRow[]; hidden: number; more: number }
export function useLinks(id: number | null): [LinksAnswer | null, string, () => void] {
  const [data, setData] = useState<LinksAnswer | null>(null), [err, setErr] = useState('');
  const load = useCallback(() => { if (id) api.get<LinksAnswer>(`/api/links/${id}`).then((d) => { setData(d); setErr(''); }).catch((e) => setErr(e.message)); }, [id]);
  useEffect(() => { setData(null); load(); }, [load]);
  return [data, err, load];
}

export function Links({ id, code, data, error, reload }: { id: number; code: string; data: LinksAnswer | null; error: string; reload: () => void }) {
  const { can, toast, registers } = useApp(), name = useRegName(registers);
  const [add, setAdd] = useState(false), [drop, setDrop] = useState<LinkRow | null>(null);
  const edit = can(MODULE_OF_REGISTER[code] || 'findings', 'edit');
  if (error) return <p className="bnote" role="alert">The links could not be loaded: {error} <button type="button" className="sm" onClick={reload}>Try again</button></p>;
  if (!data) return <p className="bnote"><Spinner label="Loading links" /></p>;
  const Side = ({ title, list, none }: { title: string; list: LinkRow[]; none: string }) => (
    <section><h3>{title} <small>{list.length}</small></h3>
      {list.map((l) => { const what = l.record?.no || l.key || name(l.register); return (
        <div className="lk" key={`${l.link}${l.kind}${l.record?.id}`}>
          {l.record ? <a className="bli" href={`/r/${l.register}?id=${l.record.id}`}><span className="t"><small>{l.label}{l.auto ? ', by number' : ''}</small><b>{what}</b><span>{l.record.text}</span>{l.note && <span className="m">{l.note}</span>}{l.unclear && <span className="m warn">Several records have this number.</span>}</span>{l.record.status && <span className="chip">{l.record.status}</span>}</a>
            : <div className="bli off"><span className="t"><small>{l.label}</small><b>{what}</b><span className="m warn">{l.unclear ? 'Several records have this number. Remove the link and choose the right one.' : 'This record no longer exists.'}</span></span></div>}
          {!l.auto && edit && <button type="button" className="ibtn" aria-label={`Remove link to ${what}`} onClick={() => setDrop(l)}>×</button>}
        </div>); })}
      {!list.length && <p className="bnote">{none}</p>}
    </section>
  );
  return (
    <div className="links">
      <div className="bg2 eq"><Side title="Comes from" list={data.from} none="No source is linked." /><Side title="Leads to" list={data.to} none="Nothing is linked yet." /></div>
      {data.hidden > 0 && <p className="bnote">{data.hidden} more in registers or projects you have no access to.</p>}
      {data.more > 0 && <p className="bnote">{data.more} more are not shown here. Open the register and filter by the report number.</p>}
      {edit && <button type="button" onClick={() => setAdd(true)}>+ Add link</button>}
      {add && <AddLink id={id} onClose={() => setAdd(false)} onSaved={() => { setAdd(false); toast('Link added. It shows on both records.'); reload(); }} />}
      {drop && <Confirm danger yes="Remove link" text={`Remove the link to ${drop.record?.no || drop.key}? Both records stay.`} onNo={() => setDrop(null)} onYes={async () => { const l = drop; setDrop(null); try { await api.del(`/api/links/${l.link}`); toast('Link removed.'); } catch (e: any) { toast(e.message, 'err'); } reload(); }} />}
    </div>
  );
}

function AddLink({ id, onClose, onSaved }: { id: number; onClose: () => void; onSaved: () => void }) {
  const { registers, toast, can } = useApp();
  const regs = registers.filter((r) => !NOT_SEARCHED.includes(r.code) && can(MODULE_OF_REGISTER[r.code] || 'findings')), kinds = Object.keys(KINDS).filter((k) => k !== 'raised');
  const start = (k: string) => (regs.some((r) => r.code === KIND_REGISTER[k]) ? KIND_REGISTER[k] : regs[0]?.code || '');
  const [kind, setKind] = useState('risk'), [reg, setReg] = useState(() => start('risk')), [q, setQ] = useState(''), [note, setNote] = useState('');
  const [list, setList] = useState<{ id: number; no: string; text: string; status: string | null }[] | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const find = useDebounced(q, 300);
  useEffect(() => { if (!reg) return; let live = true; setErr(''); setList(null); api.get(`/api/links/find?register=${reg}&q=${encodeURIComponent(find)}`).then((r) => live && setList(r)).catch((e) => live && setErr(e.message)); return () => { live = false; }; }, [reg, find]);
  const pick = async (to: number) => { if (busy) return; setBusy(true); try { await api.post('/api/links', { from: id, to, kind, note }); onSaved(); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); } };
  return (
    <Modal title="Add link" onClose={onClose}>
      <div className="form-grid">
        <label className="f"><span>This record leads to</span><select value={kind} onChange={(e) => { setKind(e.target.value); setReg(start(e.target.value)); }}>{kinds.map((k) => <option key={k} value={k}>{KINDS[k].from}</option>)}</select></label>
        <label className="f"><span>Register</span><select value={reg} onChange={(e) => setReg(e.target.value)}>{regs.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}</select></label>
        <label className="f full"><span>Note (optional)</span><input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} /></label>
        <label className="f full"><span>Find the record</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Number or words" autoComplete="off" /></label>
      </div>
      <div className="blist pick" aria-busy={!list}>
        {err ? <p className="bnote" role="alert">{err}</p> : !list ? <Spinner label="Searching" /> : list.filter((r) => r.id !== id).map((r) => <button key={r.id} type="button" className="bli" disabled={busy} onClick={() => pick(r.id)}><span className="t"><b>{r.no || `Record ${r.id}`}</b><span>{r.text}</span></span>{r.status && <span className="chip">{r.status}</span>}</button>)}
        {list && !list.length && <p className="bnote">No record matches.</p>}
        {list && list.length === 20 && <p className="bnote">The newest 20 are shown. Type more to narrow the list.</p>}
      </div>
    </Modal>
  );
}
