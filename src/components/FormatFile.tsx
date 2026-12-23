// A format without a screen form: its file is shown (PDF) or offered for download.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Download } from 'lucide-react';
import { api, fileUrl } from '../api';
import { useApp } from '../ctx';
import { STATUS_LABEL, downloadBlank, formatIdOf, type FormatEntry } from '../lib/formats';
import { FileView } from './FileView';

export function FormatFile({ f, status }: { f: FormatEntry; status: 'DRAFT' | 'APPROVED' | 'WITHDRAWN' }) {
  const { toast } = useApp(), [src, setSrc] = useState<{ url: string; name: string } | null>(null), [busy, setBusy] = useState(false), [looked, setLooked] = useState(false);
  useEffect(() => {
    let url = '', live = true;
    (async () => {
      if (f.ext === 'pdf') {
        const r = await fetch(`/api/formats/${encodeURIComponent(f.id)}/file`); if (!r.ok) throw new Error();
        url = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'application/pdf' })); if (live) setSrc({ url, name: `${f.id} R${f.rev} ${f.title}.pdf` });
      } else if (!f.ext) {
        // The file of this format is not in the library: a copy may stand in the document library.
        const d = (await api.get<any[]>('/api/documents')).find((x) => x.r2_key && formatIdOf(x.doc_no) === f.id.toUpperCase());
        if (d && live) setSrc({ url: fileUrl(d.r2_key), name: d.filename || `${f.id}.pdf` });
      }
    })().catch(() => {}).finally(() => live && setLooked(true));
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [f]);
  const blank = async () => { setBusy(true); try { await downloadBlank(f, status); } catch (e: any) { toast(e.message, 'err'); } setBusy(false); };
  return (
    <div className="docv">
      <div className="card docv-head">
        <div className="grow"><h2>{f.id} {f.title}</h2><div className="muted small">{[f.type, f.qsp, `Revision ${f.rev}`, STATUS_LABEL[status], f.kind].filter(Boolean).join(' · ')}</div></div>
        <div className="row no-print"><Link className="btn sm" to="/formats"><ArrowLeft size={14} aria-hidden /> Format library</Link>
          {f.ext && <button className="sm primary" disabled={busy} onClick={blank}><Download size={14} aria-hidden /> {busy ? 'Loading' : `Download ${f.kind} file`}</button>}</div>
      </div>
      {src ? <FileView src={src.url} name={src.name} /> : looked && <div className="card"><b>{f.ext ? 'This format has no screen form.' : 'The file of this format is not stored.'}</b><p>{f.ext ? `Download the ${f.kind} file and fill it there.` : 'It must be added to the format folder first.'} {f.note}</p></div>}
    </div>
  );
}
