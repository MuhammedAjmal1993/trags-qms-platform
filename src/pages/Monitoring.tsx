// QMS performance monitoring mechanism and the Quality Performer of the Year plaque.
// All wording and names come from /api/quality/monitoring (signed-in users only).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Target, LayoutDashboard, Users2, Trophy, ArrowRight, Camera, Star } from 'lucide-react';
import { useSWR, fileUrl } from '../api';
import { useApp } from '../ctx';
import { ErrorState, PageSkeleton, Modal, statusChip, pct } from '../components/ui';
import { Logo } from '../components/Brand';
import { fmtDate } from '../../shared/logic';

interface Photo { id: number; r2_key: string; title: string }
interface Data {
  mechanism: {
    performerElements: { source: string; system: string[]; booster: string[] };
    welderAward: { source: string; criteria: { t: string; d: string }[] };
    review: { source: string; next: string };
  };
  targets: Record<string, number>;
  reviews: { id: number; no: string; planned: string | null; held: string | null; status: string | null }[];
  performer: {
    source: string; presentedBy: { name: string; role: string };
    editions: { year: string; edition: string; presented: string | null; winners: { category: string | null; name: string; detail: string }[]; photos: Photo[] }[];
  };
}

const TARGETS: [string, string, '≥' | '≤'][] = [
  ['audit_completion', 'Audit completion', '≥'], ['ncr_closure', 'NCR closure', '≥'], ['repair_rate', 'Weld repair rate', '≤'],
  ['rfi_rejection', 'RFI rejection', '≤'], ['training_completion', 'Training completion', '≥'], ['customer_satisfaction', 'Customer satisfaction', '≥'], ['nfi_closure', 'NFI closure', '≥'],
];

export default function Monitoring() {
  const { can } = useApp();
  const { data: d, error, reload } = useSWR<Data>('/api/quality/monitoring');
  const [photo, setPhoto] = useState<Photo | null>(null);
  if (!d) return error ? <ErrorState message={error} onRetry={reload} /> : <PageSkeleton />;
  const m = d.mechanism, p = d.performer;
  return (
    <div className="mon">
      <div className="page-head"><div><h1>QMS Performance Monitoring</h1><div className="muted small">How quality performance is measured, reviewed and recognised.</div></div></div>

      <ol className="mon-flow">
        <li className="card">
          <div className="mon-h"><Target size={20} aria-hidden /><h2>1. Targets</h2></div>
          <table className="plain"><tbody>{TARGETS.filter(([k]) => d.targets[k] !== undefined).map(([k, l, op]) => <tr key={k}><th scope="row">{l}</th><td className="num">{op} {pct(d.targets[k], d.targets[k] < 0.1 ? 1 : 0)}</td></tr>)}</tbody></table>
          <div className="muted small">Current platform targets. Department objectives are in Plans &amp; Objectives.</div>
          {can('plans') && <Link className="btn sm" to="/plans">Plans &amp; Objectives <ArrowRight size={13} aria-hidden /></Link>}
        </li>
        <li className="card">
          <div className="mon-h"><LayoutDashboard size={20} aria-hidden /><h2>2. Monitoring</h2></div>
          <p>Registers feed the Master Dashboard, which compares results with the targets. Reports and exports are produced from the same records.</p>
          <div className="row">
            {can('dashboard') && <Link className="btn sm" to="/dashboard">Master Dashboard <ArrowRight size={13} aria-hidden /></Link>}
            {can('reports') && <Link className="btn sm" to="/reports">Reports</Link>}
            {can('insights') && <Link className="btn sm" to="/insights">Insights</Link>}
          </div>
        </li>
        <li className="card">
          <div className="mon-h"><Users2 size={20} aria-hidden /><h2>3. Management review</h2></div>
          <table className="plain"><thead><tr><th scope="col">Review</th><th scope="col">Held</th><th scope="col">Status</th></tr></thead>
            <tbody>{d.reviews.map((r) => <tr key={r.id}><th scope="row">{r.no}</th><td>{fmtDate(r.held) || '–'}</td><td>{r.status ? statusChip(r.status) : '–'}</td></tr>)}</tbody></table>
          <div className="small"><b>Next:</b> {m.review.next}</div>
          <Link className="btn sm" to="/r/MRA?year=">Review actions <ArrowRight size={13} aria-hidden /></Link>
        </li>
        <li className="card">
          <div className="mon-h"><Trophy size={20} aria-hidden /><h2>4. Recognition</h2></div>
          <p><b>Monthly Welder Award</b> is assessed on {m.welderAward.criteria.map((c) => c.t.toLowerCase()).join(', ')}.</p>
          <p><b>Quality Performer Award</b> is assessed on the elements below.</p>
          <Link className="btn sm" to="/initiatives?tab=awards">Monthly Welder Awards <ArrowRight size={13} aria-hidden /></Link>
        </li>
      </ol>

      <section className="card mon-elements" aria-labelledby="mon-el">
        <h2 id="mon-el">Quality Performer Award elements</h2>
        <div className="mon-cols">
          <div><h3>System-driven elements</h3><ol>{m.performerElements.system.map((x) => <li key={x}>{x}</li>)}</ol></div>
          <div><h3>HOD / Lead booster elements</h3><ol>{m.performerElements.booster.map((x) => <li key={x}>{x}</li>)}</ol></div>
        </div>
        <div className="muted small">Source: {m.performerElements.source}. Review schedule: {m.review.source}.</div>
      </section>

      <section className="plaque" aria-labelledby="plaque-title">
        <div className="plaque-head">
          <Logo size={64} onDark />
          <h2 id="plaque-title">Quality Performer of the Year</h2>
          <div className="plaque-rule"><Star size={16} aria-hidden /></div>
          <div className="plaque-sub">Annual award · {p.editions[0].year} – {p.editions[p.editions.length - 1].year}</div>
        </div>
        <div className="plaque-years">
          {p.editions.map((e) => (
            <article key={e.year} className="plaque-year" aria-label={`${e.year} winners`}>
              <div className="plaque-ed">{e.year} · {e.edition}</div>
              <div className="plaque-ribbon">{e.winners.length > 1 ? 'Winners' : 'Winner'} {e.year}</div>
              {e.photos.length ? (
                <div className="plaque-photos">
                  {e.photos.map((ph, i) => (
                    <button key={ph.id} type="button" className={i === 0 ? 'main' : ''} onClick={() => setPhoto(ph)} aria-label={`Enlarge photo: ${ph.title}`}>
                      <img src={fileUrl(ph.r2_key)} alt={ph.title} loading="lazy" />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="plaque-nophoto"><Camera size={26} aria-hidden /><b>Winner photo not yet added</b><span>Add it in the Photo Library with a title starting “Quality Performer of the Year {e.year}”.</span>{can('culture', 'create') && <Link to="/photos">Open Photo Library</Link>}</div>
              )}
              {e.winners.map((w) => (
                <div key={w.name} className="plaque-winner">{w.category && <small>{w.category}</small>}<b>{w.name}</b><span>{w.detail}</span></div>
              ))}
              {e.presented && <div className="plaque-date">Presented {fmtDate(e.presented)}</div>}
            </article>
          ))}
        </div>
        <div className="plaque-foot">
          <small>Award presented by</small><b>{p.presentedBy.name}</b><span>{p.presentedBy.role}</span>
          <em>Recognising excellence in quality performance</em>
        </div>
      </section>
      <div className="muted small" style={{ marginTop: 8 }}>Source: {p.source}.</div>
      {photo && <Modal title={photo.title} onClose={() => setPhoto(null)}><img src={fileUrl(photo.r2_key)} alt={photo.title} style={{ width: '100%', borderRadius: 10, display: 'block' }} /></Modal>}
    </div>
  );
}
