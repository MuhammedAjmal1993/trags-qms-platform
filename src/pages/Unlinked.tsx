// References typed in a register that lead to no record, or to more than one.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../ctx';
import { ErrorState, Spinner } from '../components/ui';
import { Choice } from '../components/Track';

type Ref = { id: number; register: string; no: string; field: string; value: string; matches: number };
export default function Unlinked() {
  const { can } = useApp();
  const [reg, setReg] = useState<'TRN' | 'FND'>('TRN');
  const [rows, setRows] = useState<Ref[] | null>(null), [end, setEnd] = useState(false), [err, setErr] = useState('');
  const load = useCallback((after: number) => { setErr(''); return api.get<Ref[]>(`/api/links/unmatched?register=${reg}&after=${after}`).then((r) => { setRows((o) => (after ? [...(o || []), ...r] : r)); setEnd(r.length < 100); }).catch((e) => setErr(e.message)); }, [reg]);
  useEffect(() => { setRows(null); load(0); }, [load]);
  if (!can('findings')) return <div className="card empty">This page needs access to the findings.</div>;
  return (
    <div className="bpage">
      <p className="blead">These references could not be matched to one record. Open the record to correct the number or to add the link by hand.</p>
      <Choice label="Reference" value={reg} onChange={setReg} options={[['TRN', 'Trainings: finding number'], ['FND', 'Findings: risk reference']]} />
      {err ? <ErrorState message={err} onRetry={() => load(0)} /> : !rows ? <Spinner /> : (
        <section className="card bcard"><div className="blist">
          {rows.map((r) => <a key={r.id} className="bli" href={`/r/${r.register}?id=${r.id}`} style={{ '--c': r.matches ? '#b45f06' : '#5a6b8c' } as React.CSSProperties}><span className="t"><b>{r.no || `Record ${r.id}`}</b><span>{r.value}</span></span><span className="m">{r.matches ? `${r.matches} records have this number` : 'No record has this number'}</span></a>)}
          {!rows.length && <p className="empty">Every reference leads to one record.</p>}
        </div>{!end && <button type="button" className="sm" onClick={() => load(rows.at(-1)!.id)}>Show more</button>}</section>
      )}
    </div>
  );
}
