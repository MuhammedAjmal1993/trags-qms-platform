// QMS performance monitoring mechanism: the evaluation methodology for the Quality Performer of the Year
// and the award plaque. All wording and names come from /api/quality/monitoring (signed-in users only).
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Camera, Star, Trophy, Target, GraduationCap, Clock4, ClipboardCheck, ClipboardX, ShieldAlert, Lightbulb, UserCog } from 'lucide-react';
import { useSWR, fileUrl } from '../api';
import { useApp } from '../ctx';
import { ErrorState, PageSkeleton, Modal } from '../components/ui';
import { Logo } from '../components/Brand';
import { fmtDate } from '../../shared/logic';

interface Photo { id: number; r2_key: string; title: string }
interface Data {
  methodology: {
    award: string; statement: string;
    elements: { name: string; expect: string[] }[];
    scoring: { outcome: string; distribution: string; score: number }[];
    measuring: string;
    evaluation: { note: string; year: string; participants: { department: string; lead: string }[] };
    projectManagers: { name: string; role: string; scope: string }[];
    nomination: string; announcement: string[];
  };
  performer: {
    source: string; presentedBy: { name: string; role: string };
    editions: { year: string; edition: string; presented: string | null; winners: { category: string | null; name: string; detail: string }[]; photos: Photo[] }[];
  };
}

// One icon and colour per element, in the order of the methodology.
const LOOK = [Target, GraduationCap, Clock4, ClipboardCheck, ClipboardX, ShieldAlert, Lightbulb];

function Step({ letter, title, note, children }: { letter: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section className="card mon-step" aria-labelledby={`mon-${letter}`}>
      <div className="mon-h"><span className="mon-letter" aria-hidden>{letter}</span><h2 id={`mon-${letter}`}>{title}</h2></div>
      {note && <p className="muted small">{note}</p>}
      {children}
    </section>
  );
}

export default function Monitoring() {
  const { can } = useApp();
  const { data: d, error, reload } = useSWR<Data>('/api/quality/monitoring');
  const [photo, setPhoto] = useState<Photo | null>(null);
  // A copy saved by an earlier version of the page lacks newer fields: wait for the fresh response.
  if (!d?.methodology?.projectManagers) return error ? <ErrorState message={error} onRetry={reload} /> : <PageSkeleton />;
  const m = d.methodology, p = d.performer;
  return (
    <div className="mon">
      <div className="page-head"><div><h1>QMS Performance Monitoring</h1><div className="muted small">Evaluation methodology for the {m.award}.</div></div></div>

      <div className="card mon-award">
        <Trophy size={30} aria-hidden />
        <div><span>{m.statement}</span><b>{m.award}</b></div>
      </div>

      <Step letter="A" title="Elements and expectations" note="For reference">
        <ol className="mon-cards">
          {m.elements.map((e, i) => {
            const Icon = LOOK[i % LOOK.length];
            return (
              <li key={e.name} className={`mon-card c${(i % 7) + 1}`}>
                <div className="mon-card-h"><Icon size={22} aria-hidden /><span>Element {i + 1}</span></div>
                <h3>{e.name}</h3>
                {e.expect.map((x) => <p key={x}>{x}</p>)}
              </li>
            );
          })}
        </ol>
      </Step>

      <section className="card mon-step" aria-labelledby="mon-pm">
        <div className="mon-h"><UserCog size={20} aria-hidden /><h2 id="mon-pm">Project Managers</h2></div>
        <div className="mon-pms">{m.projectManagers.map((x) => <div key={x.name}><b>{x.name}</b><span>{x.role}</span><small>{x.scope}</small></div>)}</div>
      </section>

      <Step letter="B" title="Scoring methodology" note="For information">
        <div className="mon-scroll"><table className="mon-table">
          <thead><tr><th scope="col" className="sn">S.N.</th><th scope="col">Review outcome</th><th scope="col">% distribution</th><th scope="col" className="num">Score</th></tr></thead>
          <tbody>{m.scoring.map((x, i) => <tr key={x.outcome}><td className="sn">{i + 1}</td><th scope="row">{x.outcome}</th><td>{x.distribution}</td><td className="num"><b>{x.score}</b></td></tr>)}</tbody>
        </table></div>
      </Step>

      <Step letter="C" title="Measuring methodology" note={m.measuring}>
        <div className="mon-scroll"><table className="mon-table">
          <thead><tr><th scope="col" className="sn">S.N.</th><th scope="col">Element</th><th scope="col">Assigned / identified qty</th><th scope="col">Compliance qty</th></tr></thead>
          <tbody>{m.elements.map((e, i) => <tr key={e.name}><td className="sn">{i + 1}</td><th scope="row">{e.name}</th><td className="fill" /><td className="fill" /></tr>)}</tbody>
        </table></div>
      </Step>

      <Step letter="D" title="Comprehensive evaluation methodology" note={m.evaluation.note}>
        <div className="mon-scroll" tabIndex={0} role="region" aria-label="Comprehensive evaluation table"><table className="mon-table wide">
          <thead><tr><th scope="col">Year</th><th scope="col">Department</th><th scope="col">HOD / Lead</th>{m.elements.map((e) => <th scope="col" key={e.name}>{e.name}</th>)}<th scope="col">Total</th></tr></thead>
          <tbody>{m.evaluation.participants.map((x) => <tr key={`${x.department}|${x.lead}`}><td>{m.evaluation.year}</td><th scope="row">{x.department}</th><td>{x.lead}</td>{m.elements.map((e) => <td key={e.name} className="fill" />)}<td className="fill" /></tr>)}</tbody>
        </table></div>
      </Step>

      <Step letter="E" title="Winner nomination"><p>{m.nomination}</p></Step>

      <Step letter="F" title="Announcement"><ul>{m.announcement.map((x) => <li key={x}>{x}</li>)}</ul></Step>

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
