// One controlled document, readable in the page: the Quality Manual, the policy, a procedure or a certificate.
import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, History, LayoutDashboard } from 'lucide-react';
import { fileUrl, useSWR } from '../api';
import { useApp } from '../ctx';
import { FileView } from '../components/FileView';
import { menu } from '../components/QShell';
import { ErrorState, PageSkeleton } from '../components/ui';
import { docPath, formatIdOf, loadIndex, type FormatEntry } from '../lib/formats';
import { fmtDate } from '../../shared/logic';
import '../formats.css';

export default function DocView() {
  const { no = '' } = useParams(), { can } = useApp(), M = menu();
  const { data: docs, error, reload } = useSWR<any[]>(can('documents') ? '/api/documents' : null);
  const [formats, setFormats] = useState<FormatEntry[]>([]);
  useEffect(() => { loadIndex().then((i) => setFormats(i.formats)).catch(() => {}); }, []);
  if (!can('documents')) return <div className="card"><b>You have no access to the controlled documents.</b><p>Ask the administrator of the platform for the right to view documents.</p></div>;
  if (!docs) return error ? <ErrorState message={error} onRetry={reload} /> : <PageSkeleton />;
  const key = no.trim().toUpperCase(), d = docs.find((x) => String(x.doc_no || '').toUpperCase() === key) || docs.find((x) => String(x.id) === no);
  if (!d) return <div className="card"><h2>{no} is not in the document library</h2><p><Link to="/documents">Open the document library</Link></p></div>;
  const fmt = d.level === 4 && !d.r2_key ? formats.find((f) => f.id.toUpperCase() === formatIdOf(d.doc_no)) : undefined;
  if (fmt) return <Navigate to={`/formats/${encodeURIComponent(fmt.id)}`} replace />;
  // The next and the previous document of the same level, in the order of the master list.
  const row = docs.filter((x) => x.level === d.level && x.r2_key && x.category === d.category), at = row.findIndex((x) => x.id === d.id);
  const own = formats.filter((f) => f.qsp && f.qsp === d.doc_no), rel = M.RELATED[d.doc_no], tab = rel && M.HUBS[rel.split('/')[0]], relName = tab && (tab.tabs?.find((t) => t[0] === rel.split('/')[1])?.[1] || tab.t);
  return (
    <div className="docv">
      <div className="card docv-head">
        <div className="grow"><h2>{[/^n\/?a$/i.test(d.doc_no || '') ? '' : d.doc_no, d.title].filter(Boolean).join(' ')}</h2>
          <div className="muted small">{[d.category, d.issue_no && `Issue ${d.issue_no}`, d.rev && `Revision ${d.rev}`, d.rev_date && fmtDate(d.rev_date), d.status].filter(Boolean).join(' · ')}</div></div>
        <div className="row no-print">
          {row[at - 1] && <Link className="btn sm" to={docPath(row[at - 1])}><ArrowLeft size={14} aria-hidden /> {row[at - 1].doc_no || 'Previous'}</Link>}
          {at >= 0 && row[at + 1] && <Link className="btn sm" to={docPath(row[at + 1])}>{row[at + 1].doc_no || 'Next'} <ArrowRight size={14} aria-hidden /></Link>}
          <Link className="btn sm" to={`/documents?tab=${d.level}&doc=${d.id}`}><History size={14} aria-hidden /> Revisions</Link>
          {relName && can('dashboard') && <a className="btn sm" href={`/app/${rel}`}><LayoutDashboard size={14} aria-hidden /> Dashboard: {relName}</a>}
        </div>
      </div>
      {d.r2_key ? <FileView src={fileUrl(d.r2_key)} name={d.filename || `${d.doc_no}.pdf`} download={fileUrl(d.r2_key, true)} />
        : <div className="card"><b>No file is stored for this document.</b><p>Only its entry in the master list is in the platform. {can('documents', 'edit') ? <Link to={`/documents?tab=${d.level}&doc=${d.id}`}>Upload the file here</Link> : 'Ask QA/QC to upload the file.'}</p></div>}
      {own.length > 0 && <div className="card"><h3>Formats of {d.doc_no} ({own.length})</h3><ul className="docv-f">{own.map((f) => <li key={f.id}><Link to={`/formats/${encodeURIComponent(f.id)}`}><b>{f.id}</b> {f.title}</Link></li>)}</ul></div>}
    </div>
  );
}
