// Register sync: what is on the website for each Excel register, and how recent it is.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Wrench } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../ctx';
import { ErrorState, Skeleton } from '../components/ui';
import { Rich, Tile } from '../components/Rich';
import '../monthly.css';

export interface RegisterState { code: string; name: string; file: string; at: string | null; result: string; newest: string | null; rows: number | null; leftOut: number | null; monthly: boolean; fileTime: string | null; state: string; note: string }
export interface SyncInfo {
  state: 'Success' | 'Warning' | 'Failed' | 'Waiting' | 'Off'; note: string; lastRun: string | null; lastUpload: { at: string; register: string } | null;
  problems: { file: string; code: string; status: string; message: string }[]; registers: RegisterState[]; outside: { code: string; name: string }[];
  usage: { day: string; read: number; written: number; limit: number; warnAt: number };
}
export const STATE_CHIP: Record<string, string> = { Success: 'closed', 'Up to date': 'closed', Warning: 'amber', Old: 'amber', Held: 'amber', 'Newer copy on the PC': 'amber', Failed: 'red' };
export const when = (v: string | null) => (v ? new Date(v).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not yet');
const day = (v: string | null) => (v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { dateStyle: 'medium' }) : 'Not known');
const ORDER = ['Failed', 'Held', 'Newer copy on the PC', 'Old', 'Not uploaded yet', 'Up to date'];

export default function RegisterSync() {
  const { can, toast } = useApp();
  const [s, setS] = useState<SyncInfo | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => { setErr(''); return api.get<SyncInfo>('/api/admin/sync-status').then(setS).catch((e) => setErr(e.message || 'The sync state could not be loaded.')); };
  useEffect(() => { load(); }, []);
  const again = async () => { setBusy(true); try { await api.post('/api/admin/sync-fix'); toast('Requested. The PC checks the files again at its next 1:00 PM run.'); await load(); } catch (e: any) { toast(e.message, 'err'); } setBusy(false); };
  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!s) return <Skeleton h={200} n={2} />;
  const lines = [...s.registers].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || a.file.localeCompare(b.file)), share = Math.min(1, s.usage.read / s.usage.limit), much = s.usage.read > s.usage.warnAt;
  const other = s.problems;
  return (
    <div className="mr">
      <Rich><div className="kgrid k4">
        <Tile at={0} t="Up to date" v={lines.filter((r) => r.state === 'Up to date').length} g="green" i="check" s={`of ${lines.length} registers in the sync`} bar={lines.length ? lines.filter((r) => r.state === 'Up to date').length / lines.length : 0} />
        <Tile at={1} t="Need attention" v={lines.filter((r) => r.state !== 'Up to date').length} g={lines.some((r) => r.state !== 'Up to date') ? 'orange' : 'slate'} i="find" s="Old, held, failed or not uploaded" />
        <Tile at={2} t="Database use today" v={`${Math.round(share * 100)}%`} g={much ? 'red' : 'blue'} i="chart" st={much ? 'High' : 'Normal'} s={`${s.usage.read.toLocaleString('en-US')} of ${s.usage.limit.toLocaleString('en-US')} rows read`} bar={share} />
        <Tile at={3} t="Kept in the app" v={s.outside.length} g="violet" i="table" s="Registers that are not in the sync" />
      </div></Rich>
      <div className="rs-top">
        <div className="card">
          <div className="rs-h"><h2>Last run</h2><span className={`chip ${STATE_CHIP[s.state] ?? ''}`}>{s.state}</span></div>
          <p role="status">{s.note}</p>
          <p className="muted small">Last run: {when(s.lastRun)}<br />Last changes sent: {s.lastUpload ? `${when(s.lastUpload.at)}, ${s.lastUpload.register}` : 'none'}<br />Database: the free plan stops the website at {s.usage.limit.toLocaleString('en-US')} rows read in a day. The count starts again at 03:00. {s.usage.written.toLocaleString('en-US')} rows written today.</p>
          <div className="mr-acts" style={{ margin: 0 }}><button onClick={load}><RefreshCw size={16} aria-hidden /> Refresh</button>
            {can('admin', 'edit') && s.state !== 'Off' && <button disabled={busy || s.state === 'Waiting'} onClick={again}><Wrench size={16} aria-hidden /> Check the files again</button>}</div>
        </div>
      </div>
      {other.length > 0 && <div className="card"><h2>Messages of the last run</h2><ul className="sync-problems">{other.map((p) => <li key={`${p.file}-${p.status}`} className={p.status === 'error' ? 'bad' : ''}><b>{p.file}</b><div className="small">{p.message}</div></li>)}</ul></div>}
      <div className="card">
        <h2>Registers ({lines.length})</h2>
        {lines.length === 0 ? <p className="muted">The list arrives with the next run of the sync, at 1:00 PM.</p> : (
          <div className="rs-list" role="table" aria-label="Registers in the sync">
            <div className="rs-row rs-head" role="row">{['Register', 'State', 'Last entry', 'Last check', 'File saved', 'Rows'].map((h) => <span key={h} role="columnheader">{h}</span>)}</div>
            {lines.map((r) => (
              <div className="rs-row" role="row" key={r.file}>
                <span role="cell"><Link to={`/r/${r.code}`}><b>{r.name}</b></Link><small>{r.file}{r.monthly ? ' · uploaded monthly' : ''}</small></span>
                <span role="cell"><span className={`chip ${STATE_CHIP[r.state] ?? ''}`}>{r.state}</span>{r.note && <small>{r.note}</small>}</span>
                <span role="cell" data-l="Last entry">{day(r.newest)}</span>
                <span role="cell" data-l="Last check">{when(r.at)}{r.at && !['failed', 'held', 'never'].includes(r.result) && <small>{r.result.replace(/^./, (x) => x.toUpperCase())}</small>}</span>
                <span role="cell" data-l="File saved">{when(r.fileTime)}</span>
                <span role="cell" data-l="Rows">{r.rows === null ? '' : r.rows.toLocaleString('en-US')}{r.leftOut ? <small>{r.leftOut} left out</small> : null}</span>
              </div>))}
          </div>)}
        <p className="muted small">"Left out" counts rows without a number, or with a number that is already used. "Old" means no new entry for more than 30 days (45 days for monthly registers).</p>
      </div>
      <details className="card mr-design"><summary>Kept in the app, not in the sync ({s.outside.length})</summary><p className="chips-wrap">{s.outside.map((r) => <Link key={r.code} className="chip" to={`/r/${r.code}`}>{r.name}</Link>)}</p></details>
    </div>
  );
}

/** Strip on the home page. Shows nothing when all is well, and nothing when the check itself fails. */
export function SyncWarning() {
  const [w, setW] = useState<string[]>([]);
  useEffect(() => { api.get<{ warnings: string[] }>('/api/admin/sync-warning').then((r) => setW(r.warnings)).catch(() => {}); }, []);
  if (!w.length) return null;
  return <div className="rs-warn no-print" role="status"><div><b>{w[0]}</b>{w.length > 1 && <span> And {w.length - 1} more.</span>}</div><Link to="/sync">Open register sync</Link></div>;
}
