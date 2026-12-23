// Admin panel: outcome of the last register sync from the QA/QC PC, with a retry request.
import { useEffect, useState } from 'react';
import { RefreshCw, Wrench } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../ctx';
import { Link } from 'react-router-dom';
import { ErrorState } from './ui';

interface Result { file: string; code: string; status: string; message: string }
interface Status {
  state: 'Success' | 'Warning' | 'Failed' | 'Waiting' | 'Off'; note: string;
  lastRun: string | null; lastUpload: { at: string; register: string } | null; problems: Result[]; results: Result[];
}
const CHIP: Record<Status['state'], string> = { Success: 'closed', Warning: 'open', Failed: 'overdue', Waiting: '', Off: '' };
const when = (v: string) => new Date(v).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

export default function SyncStatus() {
  const { can, toast } = useApp();
  const [s, setS] = useState<Status | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => { setErr(''); return api.get('/api/admin/sync-status').then(setS).catch((e) => setErr(e.message || 'Failed to load')); };
  useEffect(() => { load(); }, []);
  const fix = async () => {
    setBusy(true);
    try { await api.post('/api/admin/sync-fix'); toast('Retry requested. It runs at the next 1:00 PM sync.'); await load(); } catch (e: any) { toast(e.message, 'err'); }
    setBusy(false);
  };
  if (!s) return err ? <ErrorState message={err} onRetry={load} /> : null;
  return (
    <div className="card sync-card">
      <div className="row" style={{ justifyContent: 'space-between' }}><h2>Sync Status</h2><button className="sm" onClick={load}><RefreshCw size={13} aria-hidden /> Refresh</button></div>
      <dl className="tm-meta">
        <div><dt>Last sync run</dt><dd>{s.lastRun ? when(s.lastRun) : 'Not reported yet'}</dd></div>
        <div><dt>Last upload</dt><dd>{s.lastUpload ? `${when(s.lastUpload.at)} · ${s.lastUpload.register}` : 'None'}</dd></div>
        <div><dt>Status</dt><dd><span className={`chip ${CHIP[s.state]}`}>{s.state}</span></dd></div>
      </dl>
      <p role="status">{s.note}</p>
      {s.problems.length > 0 && <ul className="sync-problems">{s.problems.map((p) => <li key={`${p.file}-${p.status}`} className={p.status === 'error' ? 'bad' : ''}><b>{p.file}</b> <span className="chip">{p.status}</span><div className="small">{p.message}</div></li>)}</ul>}
      {s.results.length > 0 && <details><summary>All files in the last run ({s.results.length})</summary><table className="plain"><tbody>{s.results.map((r) => <tr key={r.file}><td>{r.file}</td><td>{r.status}</td><td className="small">{r.message}</td></tr>)}</tbody></table></details>}
      <p><Link to="/sync">Open the list of all registers</Link></p>
      {can('admin', 'edit') && s.state !== 'Off' && <button className="primary" disabled={busy || s.state === 'Success'} onClick={fix}><Wrench size={14} aria-hidden /> Fix / Re-sync</button>}
      <div className="muted small">Fix clears the errors and makes the QA/QC PC check the affected files again at its next 1:00 PM run. The safety hold still applies.</div>
    </div>
  );
}
