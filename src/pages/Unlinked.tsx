// References typed in a register that lead to no record, or to more than one.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useApp } from '../ctx';
import { ErrorState, Spinner } from '../components/ui';
import { Card, Li, Rich, Seg } from '../components/Rich';

type Ref = { id: number; register: string; no: string; field: string; value: string; matches: number };
export default function Unlinked() {
  const { can } = useApp();
  const [reg, setReg] = useState<'TRN' | 'FND'>('TRN');
  const [rows, setRows] = useState<Ref[] | null>(null), [end, setEnd] = useState(false), [err, setErr] = useState('');
  const turn = useRef(0), [busy, setBusy] = useState(false);
  // Only the answer of the last request counts, so a late answer of the former choice is ignored.
  const load = useCallback((after: number) => { const n = ++turn.current; setErr(''); setBusy(true); return api.get<Ref[]>(`/api/links/unmatched?register=${reg}&after=${after}`).then((r) => { if (n !== turn.current) return; setRows((o) => (after ? [...(o || []), ...r] : r)); setEnd(r.length < 100); }).catch((e) => { if (n === turn.current) setErr(e.message); }).finally(() => { if (n === turn.current) setBusy(false); }); }, [reg]);
  useEffect(() => { setRows(null); load(0); }, [load]);
  if (!can('findings')) return <div className="card empty">This page needs access to the findings.</div>;
  return (
    <><Rich><div className="fbar"><div className="frow"><Seg label="Reference" value={reg} onChange={setReg} options={[['TRN', 'Trainings: finding number'], ['FND', 'Findings: risk reference']]} /></div></div></Rich>
      {err ? <ErrorState message={err} onRetry={() => load(0)} /> : !rows ? <Spinner /> : (
        <Rich><div className="cg"><Card t={reg === 'TRN' ? 'Trainings' : 'Findings'} sub={`${rows.length}${end ? '' : ' or more'} to correct`} c={reg === 'TRN' ? '#0d9488' : '#ef4444'} note="These references could not be matched to one record. Open the record to correct the number or to add the link by hand.">
          <div className="list">{rows.map((r) => <Li key={r.id} to={`/r/${r.register}?id=${r.id}`} c={r.matches ? '#b45f06' : '#5a6b8c'} t={r.no || `Record ${r.id}`} s={r.value} m={r.matches ? `${r.matches} records have this number` : 'No record has this number'} />)}</div>
          {!rows.length && <p className="note">Every reference leads to one record.</p>}
          {!end && <button type="button" className="btn sm more" disabled={busy} onClick={() => load(rows.at(-1)!.id)}>Show more</button>}
        </Card></div></Rich>
      )}
    </>
  );
}
