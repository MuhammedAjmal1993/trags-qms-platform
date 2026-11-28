// Public showcase page for the TRAGS QA/QC Department. Shows only approved, non-confidential content:
// performance counts, company certifications, public news and photos marked public.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReelCarousel, type ReelCard } from '../components/ReelCarousel';
import { Link } from 'react-router-dom';
import {
  ArrowRight, LogIn, Camera, ShieldCheck, ClipboardCheck, Flame, GraduationCap, FolderOpen, Sparkles, Briefcase, Search, Wrench, BadgeCheck,
  BookOpen, Award, Users, Trophy, Newspaper, X, ChevronDown, FlaskConical, Factory, Leaf, HardHat, MapPin, CalendarDays, Gauge, Target, Radiation,
} from 'lucide-react';
import { api } from '../api';
import { Logo } from '../components/Brand';
import { CountUp } from '../components/ui';
import { fmtDate } from '../../shared/logic';

interface Stats {
  team: number; audits: number; findingsClosed: number; trainings: number; participants: number; projects: number; rfis: number; rfiRejection: number | null;
  films: number; joints: number; inchDia: number; repairRate: number | null; welderAwards: number; findingsTracked: number; since: string | null; survey: number | null; nfis: number;
}
interface Summary {
  tagline: string; year: number; stats: Stats | null;
  certificates: { name: string; family: string; body: string; site: string; expiry: string | null }[];
  news: { title: string; date: string; category: string; location: string; summary: string }[];
  photos: { id: number; caption: string | null; type: string | null }[];
}

function useReveal(dep: unknown) {
  useEffect(() => {
    const els = [...document.querySelectorAll('.reveal:not(.in)')];
    if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [dep]);
}

const HUBS = [
  { icon: Briefcase, c: '#38bdf8', t: 'Projects & Work Orders', d: 'Every audit, finding, inspection and weld record is linked to its work order, so each project has a live quality status.' },
  { icon: ClipboardCheck, c: '#f43f5e', t: 'Audit & Findings', d: 'Internal, project and supplier audits; NCR, CAR and observations from raise to verified close-out with root cause analysis.' },
  { icon: Flame, c: '#f59e0b', t: 'Inspection & Welding', d: 'RFI and NFI control, third-party inspection, welder qualification and film-based weld repair monitoring.' },
  { icon: GraduationCap, c: '#8b5cf6', t: 'People & Training', d: 'Inspector resources, the yearly training plan, a training library of more than 100 topics and certificate expiry tracking.' },
  { icon: FolderOpen, c: '#3b82f6', t: 'QMS Documents & Plans', d: 'Controlled documents, certifications, risk and opportunity registers, and quality objectives signed by management.' },
  { icon: Sparkles, c: '#ec4899', t: 'Quality Culture', d: 'Management review, initiatives, World Quality Week, Welder of the Month and the Quality Performer of the Year award.' },
];
const FLOW = [
  { k: '01', icon: Camera, t: 'Raise', d: 'Anyone on site raises an observation from a phone, with photos. No account needed.' },
  { k: '02', icon: Search, t: 'Review', d: 'QA/QC reviews each submission before it enters the Finding Register.' },
  { k: '03', icon: Wrench, t: 'Disposition & RCA', d: 'Correction, root cause and corrective action, with owners and target dates.' },
  { k: '04', icon: BadgeCheck, t: 'Verify & close', d: 'Evidence is checked, effectiveness is confirmed and the finding is closed.' },
  { k: '05', icon: BookOpen, t: 'Learn', d: 'Recurring issues and lessons learnt feed training and management review.' },
];
const FAMILY_ICON: Record<string, any> = { 'ISO Management System': ShieldCheck, Laboratory: FlaskConical, 'ASME / National Board': Factory, 'National Programme': Award };
const certIcon = (c: { name: string; family: string }) => (/14001|50001|14067/.test(c.name) ? Leaf : /45001/.test(c.name) ? HardHat : FAMILY_ICON[c.family] || ShieldCheck);
const pct = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? '–' : `${(v * 100).toFixed(d)}%`);

function Meter({ value, target, lowerIsBetter }: { value: number | null; target: number; lowerIsBetter?: boolean }) {
  if (value === null) return null;
  const ok = lowerIsBetter ? value <= target : value >= target;
  const w = lowerIsBetter ? Math.min(100, (value / (target * 2)) * 100) : Math.min(100, value * 100);
  return (
    <div className="lp-meter">
      <div className="bar"><i style={{ width: `${w}%`, background: ok ? 'linear-gradient(90deg,#3b82f6,#93c5fd)' : 'linear-gradient(90deg,#f43f5e,#fb7185)' }} /><b style={{ left: `${lowerIsBetter ? 50 : target * 100}%` }} /></div>
      <span className={ok ? 'ok' : 'bad'}>{ok ? 'Within' : 'Outside'} target {lowerIsBetter ? '≤' : '≥'} {pct(target, target < 0.1 ? 1 : 0)}</span>
    </div>
  );
}

// Reelmark frame unit: the hero is laid out on a 1440×1080 frame scaled to fit; phones use a stacked layout.
function useFrameUnit() {
  const calc = () => {
    // Some browsers report 0 while a tab is still hidden or restoring; never let the scale collapse to 0.
    const w = document.documentElement.clientWidth || window.innerWidth || 1440;
    const h = window.innerHeight || document.documentElement.clientHeight || 900;
    return w <= 820
      ? { mobile: true, u: Math.max(0.4, Math.min(w / 640, 0.62)), w }
      : { mobile: false, u: Math.max(0.4, Math.min(w / 1440, Math.max(h, 640) / 1080)), w };
  };
  const [v, setV] = useState(calc);
  useEffect(() => {
    const f = () => setV((o) => { const n = calc(); return n.u === o.u && n.mobile === o.mobile && n.w === o.w ? o : n; });
    const ro = new ResizeObserver(f);
    ro.observe(document.documentElement);
    window.addEventListener('resize', f);
    f();
    return () => { ro.disconnect(); window.removeEventListener('resize', f); };
  }, []);
  return v;
}
const QA_TILES = [
  { l: 'Audits', i: ClipboardCheck, c: '#1f5fbf' }, { l: 'Inspection', i: Search, c: '#1d6fb8' }, { l: 'Welding control', i: Flame, c: '#b45309' },
  { l: 'Radiography', i: Radiation, c: '#6d28d9' }, { l: 'Training', i: GraduationCap, c: '#1e4f8f' }, { l: 'Certification', i: BadgeCheck, c: '#0b3a75' },
  { l: 'Findings & CAPA', i: Wrench, c: '#be123c' }, { l: 'Calibration', i: Gauge, c: '#334155' }, { l: 'Quality culture', i: Sparkles, c: '#9d174d' }, { l: 'Management review', i: Target, c: '#123f7a' },
];
const typeIcon = (t: string | null) => (/train/i.test(t || '') ? GraduationCap : /recogn|award/i.test(t || '') ? Trophy : /quality week|event/i.test(t || '') ? Sparkles : /visit/i.test(t || '') ? Users : /facility/i.test(t || '') ? Factory : /audit/i.test(t || '') ? ClipboardCheck : Camera);

export function Landing({ signedIn }: { signedIn?: boolean }) {
  const [s, setS] = useState<Summary | null>(null);
  const [solid, setSolid] = useState(false);
  const [intro, setIntro] = useState(() => {
    try { if (matchMedia('(prefers-reduced-motion: reduce)').matches || sessionStorage.getItem('intro')) return false; sessionStorage.setItem('intro', '1'); } catch { /* ignore */ }
    return true;
  });
  // The intro fades out by CSS; remove it from the page afterwards so it can never block the view.
  useEffect(() => { if (!intro) return; const t = setTimeout(() => setIntro(false), 2800); return () => clearTimeout(t); }, [intro]);
  const [qr, setQr] = useState('');
  const [img, setImg] = useState<{ id: number; caption: string | null } | null>(null);
  const [gf, setGf] = useState('All');
  useEffect(() => { api.get<Summary>('/api/public/summary').then((x) => setS({ ...x, certificates: x.certificates || [], news: x.news || [], photos: x.photos || [] })).catch(() => setS({ tagline: '', year: new Date().getFullYear(), stats: null, certificates: [], news: [], photos: [] })); }, []);
  useEffect(() => { const f = () => setSolid(window.scrollY > 60); f(); window.addEventListener('scroll', f, { passive: true }); return () => window.removeEventListener('scroll', f); }, []);
  useEffect(() => { import('qrcode').then((Q) => Q.toDataURL(`${location.origin}/raise`, { margin: 1, width: 360, color: { dark: '#0b2545', light: '#ffffff' } }).then(setQr)).catch(() => {}); }, []);
  useReveal(s);
  const fu = useFrameUnit();
  const unitRef = useCallback(() => fuRef.current, []);
  const fuRef = useRef(fu.u); fuRef.current = fu.u;
  const st = s?.stats;
  const y = s?.year || new Date().getFullYear();
  const photos = s?.photos || [];
  const find = (re: RegExp) => photos.find((p) => re.test(p.caption || ''));
  const award = find(/award presentation/i) || find(/Quality Performer/i);
  const welderPics = photos.filter((p) => /Welder/i.test(p.caption || '')).slice(0, 3);
  const scope = photos.find((p) => p.type === 'Infographic');
  const gallery = photos.filter((p) => p.type !== 'Infographic' && p !== award && !/medal|corporate poster/i.test(p.caption || ''));
  const types = ['All', ...Array.from(new Set(gallery.map((p) => p.type || 'Other')))];
  const shown = gf === 'All' ? gallery : gallery.filter((p) => (p.type || 'Other') === gf);
  const certs = s?.certificates || [];
  const fams = useMemo(() => Array.from(new Set(certs.map((c) => c.family))), [certs]);
  const ticker = certs.map((c) => c.name);
  // Section links only point at sections that are actually rendered (no dead anchors when data is empty).
  const kpis = st ? [
    { icon: ClipboardCheck, c: '#1f5fbf', n: st.audits, l: 'Audits conducted', s: `Internal, project and supplier · ${y}` },
    { icon: BadgeCheck, c: '#3b82f6', n: st.findingsClosed, l: 'Findings closed', s: `Raised in ${y} and verified closed` },
    { icon: Search, c: '#0ea5e9', n: st.rfis, l: 'RFIs inspected', s: `Request for inspection · ${y}` },
    { icon: Radiation, c: '#8b5cf6', n: st.films, l: 'Films radiographed', s: `${st.joints.toLocaleString()} joints · ${st.inchDia.toLocaleString()} inch-dia welded` },
    { icon: GraduationCap, c: '#f59e0b', n: st.trainings, l: 'Training sessions', s: `${st.participants.toLocaleString()} participants trained` },
    { icon: Trophy, c: '#ec4899', n: st.welderAwards, l: 'Welders recognised', s: 'Welder of the Month programme' },
    { icon: Users, c: '#38bdf8', n: st.team, l: 'QA/QC professionals', s: 'Engineers, inspectors and coordinators' },
    { icon: Briefcase, c: '#64748b', n: st.projects, l: 'Work orders covered', s: 'Active in the last 12 months' },
  ].filter((k) => k.n > 0) : [];
  const hasPerf = kpis.length > 0 || st?.rfiRejection != null || st?.repairRate != null;
  const hasRecognition = !!award || welderPics.length > 0;
  const hasNews = !!s?.news.length;
  const sections = [
    hasPerf && { href: '#performance', l: 'Performance' },
    { href: '#certifications', l: 'Certifications' },
    { href: '#hubs', l: 'Platform' },
    hasRecognition && { href: '#recognition', l: 'Recognition' },
    hasNews && { href: '#news', l: 'News' },
    gallery.length > 0 && { href: '#gallery', l: 'Gallery' },
  ].filter(Boolean) as { href: string; l: string }[];
  useEffect(() => {
    if (!img) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setImg(null);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [img]);
  // Carousel cards: the department's own public photos, labelled by activity; QA/QC activity tiles when no photos are published.
  const reel: ReelCard[] = useMemo(() => {
    const pics = photos.filter((p) => p.type !== 'Infographic' && !/medal/i.test(p.caption || ''));
    if (!pics.length) return QA_TILES.map((t) => ({ key: t.l, label: t.l, icon: <t.i size={15} />, tone: t.c }));
    const out: ReelCard[] = [];
    for (let i = 0; out.length < Math.max(10, Math.min(pics.length, 14)); i++) {
      const p = pics[i % pics.length]; const I = typeIcon(p.type);
      out.push({ key: `p${p.id}-${i}`, img: `/api/public/photo/${p.id}`, label: p.type || 'QA/QC', icon: <I size={13} />, onOpen: () => setImg(p) });
    }
    return out;
  }, [photos]);
  const zoom = (p: { id: number; caption: string | null }) => ({
    role: 'button' as const, tabIndex: 0, 'aria-label': `Enlarge photo${p.caption ? `: ${p.caption}` : ''}`, onClick: () => setImg(p),
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setImg(p); } },
  });

  return (
    <div className="lp">
      <a className="skip-link" href="#main">Skip to content</a>
      {intro && (
        <div className="lp-intro" aria-hidden="true"><div className="mark"><Logo size={150} white /><div className="line" /><div className="tag">Quality Assurance · Quality Control</div></div></div>
      )}
      <nav className={`lp-nav rm-nav ${solid ? 'solid' : ''}`} aria-label="Main">
        <a href="#top" className="lbrand" aria-label="TRAGS QA/QC Department, back to top"><Logo size={52} /><span className="sep" /><span className="dept">QA/QC<br /><small>Department</small></span></a>
        <div className="links">{sections.map((x) => <a key={x.href} className="lk" href={x.href}>{x.l}</a>)}</div>
        <div className="rm-actions">
          <Link className="btn rm-pill light hide-xs" to="/raise"><Camera size={15} />Raise</Link>
          <Link className="btn rm-pill dark" to={signedIn ? '/' : '/login'}><LogIn size={15} />{signedIn ? 'Open platform' : 'Sign in'}</Link>
        </div>
      </nav>

      <header className="rm-hero" id="top" style={{ ['--u' as any]: `${fu.u}px`, height: fu.mobile ? undefined : 1080 * fu.u }}>
        <div className={`rm-stage ${fu.mobile ? 'm' : ''}`} style={fu.mobile ? undefined : { width: 1440 * fu.u, height: 1080 * fu.u }}>
          <span className="rm-badge"><ShieldCheck size={15} aria-hidden /> {certs.length ? `${certs.length} active certifications · ISO & ASME` : 'Trading and Agency Services · Doha, Qatar'}</span>
          <h1 className="rm-h1"><span>Quality you can verify,</span><span>on every work order.</span></h1>
          <p className="rm-sub">The TRAGS QA/QC Department runs audits, inspections, welding control, <br className="hide-sm" />training and certification for every project, with each record <br className="hide-sm" />traceable from site to management review.</p>
          {!fu.mobile && (
            <svg className="rm-doodle" viewBox="0 0 60 40" aria-hidden><path d="M8 34 L26 6 M30 34 L48 6" /></svg>
          )}
          {!fu.mobile && (
            <div className="rm-note n1" aria-hidden>Zero defects<br />starts here
              <svg viewBox="0 0 160 220"><path d="M60 8 C 120 40, 150 110, 70 190" /><path d="M58 176 L70 192 L88 180" /></svg>
            </div>
          )}
          {/* The row spans the full screen width; its curve keeps the Reelmark proportions around the centre. */}
          <div className="rm-reel" style={fu.mobile ? undefined : { top: 490 * fu.u, height: 390 * fu.u, left: -(fu.w - 1440 * fu.u) / 2, width: fu.w }}>
            <ReelCarousel cards={reel} center={fu.w / (2 * fu.u)} span={fu.mobile ? Math.max(300, fu.w / (2 * fu.u) - 7) : 706} cy={fu.mobile ? 212 : 197} unit={unitRef} height={(fu.mobile ? 420 : 390) * fu.u} />
          </div>
          <div className="rm-cta">
            <Link className="btn rm-make" to="/raise"><Camera size={18} aria-hidden /> Raise an observation</Link>
            <div className="rm-note n2" aria-hidden>No login needed
              <svg viewBox="0 0 120 60"><path d="M6 10 C 40 4, 80 18, 104 44" /><path d="M92 46 L106 46 L102 32" /></svg>
            </div>
          </div>
        </div>
      </header>

      <nav className="lp-jump" aria-label="Page sections">{sections.map((x) => <a key={x.href} href={x.href}>{x.l}</a>)}</nav>

      {!!ticker.length && (
        <div className="lp-ticker" aria-hidden>
          <div className="track">{[...ticker, ...ticker, ...ticker].map((t, i) => <span key={i}><ShieldCheck size={15} />{t}</span>)}</div>
        </div>
      )}

      <main id="main" tabIndex={-1}>
      {st && hasPerf && (
        <section className="lp-sec" id="performance">
          <div className="head reveal"><div className="eyebrow">Quality in numbers · {y}</div><h2>Measured every week, reviewed every month</h2>
            <p>Figures below are calculated live from the department registers: audits, findings, RFIs, weld radiography and training.</p></div>
          <div className="lp-kpis">
            {kpis.map((k, i) => (
              <div key={k.l} className="lp-kpi reveal" style={{ transitionDelay: `${i * 50}ms` }}>
                <div className="ki" style={{ background: `${k.c}1a`, color: k.c }}><k.icon size={20} /></div>
                <div className="n"><CountUp value={k.n} ms={1500} /></div><div className="l">{k.l}</div><div className="s">{k.s}</div>
              </div>
            ))}
          </div>
          <div className="lp-targets">
            {st.rfiRejection != null && <div className="lp-target reveal"><Gauge size={20} color="#1f5fbf" /><div className="grow"><div className="row" style={{ justifyContent: 'space-between' }}><b>RFI rejection rate</b><span className="big2">{pct(st.rfiRejection, 2)}</span></div><Meter value={st.rfiRejection} target={0.02} lowerIsBetter /></div></div>}
            {st.repairRate != null && <div className="lp-target reveal"><Target size={20} color="#8b5cf6" /><div className="grow"><div className="row" style={{ justifyContent: 'space-between' }}><b>Weld repair rate (film)</b><span className="big2">{pct(st.repairRate, 2)}</span></div><Meter value={st.repairRate} target={0.015} lowerIsBetter /></div></div>}
          </div>
        </section>
      )}

      <section className="lp-sec lp-dark" id="certifications">
        <div className="orb" style={{ width: 420, height: 420, right: -120, top: -120, background: 'radial-gradient(circle, rgba(50,124,255,.35), transparent 70%)' }} />
        <div className="head reveal"><div className="eyebrow">Certifications & accreditations</div><h2>Certified management systems and code stamps</h2>
          <p>{certs.length ? `${certs.length} active certifications across management systems, laboratory accreditation and ASME / National Board code stamps.` : 'Company certifications are listed here once published.'}</p></div>
        <div className="lp-certgrid">
          <div className="lp-certs">
            {fams.map((f) => (
              <div key={f} className="reveal">
                <div className="fam">{f}</div>
                <div className="lp-certlist">
                  {certs.filter((c) => c.family === f).map((c) => { const I = certIcon(c); return (
                    <div key={c.name} className="lp-cert"><div className="ci"><I size={18} /></div><div><b>{c.name}</b><span>{[c.body, c.site].filter(Boolean).join(' · ')}{c.expiry && /^\d{4}/.test(c.expiry) ? ` · valid to ${fmtDate(c.expiry)}` : ''}</span></div></div>
                  ); })}
                </div>
              </div>
            ))}
          </div>
          {scope && <figure className="lp-scope reveal" {...zoom(scope)}><img src={`/api/public/photo/${scope.id}`} alt="TRAGS certification scope" loading="lazy" /><figcaption>Certification scope</figcaption></figure>}
        </div>
      </section>

      <section className="lp-sec" id="hubs">
        <div className="head reveal"><div className="eyebrow">What the platform covers</div><h2>Six hubs, one quality picture</h2>
          <p>Registers that used to live in separate spreadsheets now share one database, one numbering system and one dashboard.</p></div>
        <div className="lp-hubs">
          {HUBS.map((h, i) => (
            <div key={h.t} className="lp-hub reveal" style={{ transitionDelay: `${i * 60}ms`, ['--c' as any]: h.c }}>
              <div className="hi"><h.icon size={22} /></div><h3>{h.t}</h3><p>{h.d}</p><span className="num">0{i + 1}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="lp-sec lp-flow" id="flow">
        <div className="head reveal"><div className="eyebrow">How it works</div><h2>From a photo on site to a closed finding</h2>
          <p>Every observation follows the same controlled route, so nothing is lost between the site, QA/QC and management.</p></div>
        <div className="steps">
          {FLOW.map((f, i) => (
            <div key={f.k} className="step reveal" style={{ transitionDelay: `${i * 80}ms` }}>
              <div className="row" style={{ justifyContent: 'space-between' }}><span className="k">{f.k}</span><f.icon size={20} /></div>
              <h3>{f.t}</h3><p>{f.d}</p>
            </div>
          ))}
        </div>
      </section>

      {hasRecognition && (
        <section className="lp-sec lp-gold" id="recognition">
          <div className="head reveal"><div className="eyebrow">Recognition</div><h2>Celebrating quality performance</h2>
            <p>The Quality Performer of the Year award recognises the team with the strongest quality record; the Welder of the Month programme recognises welders for productivity, quality and safe behaviour.</p></div>
          <div className="lp-award">
            {award && (
              <figure className="poster reveal" {...zoom(award)}>
                <img src={`/api/public/photo/${award.id}`} alt={award.caption || ''} loading="lazy" />
              </figure>
            )}
            <div className="col reveal" style={{ gap: 14 }}>
              <div className="lp-awardcard"><Trophy size={28} color="#f5b83d" /><div><b>Quality Performer of the Year 2025</b><span>Presented by the General Manager, Mr. Ivan Morgan, to the Combined Project Team led by Jad Azar, Project Manager.</span></div></div>
              <div className="lp-awardcard"><Award size={28} color="#f5b83d" /><div><b>Welder of the Month</b><span>{st?.welderAwards ? `${st.welderAwards} welders selected so far. ` : ''}Five welders a month are nominated by project leadership and reviewed by QA/QC.</span></div></div>
              {!!welderPics.length && <div className="lp-mini">{welderPics.map((p) => <img key={p.id} src={`/api/public/photo/${p.id}`} alt={p.caption || ''} loading="lazy" {...zoom(p)} />)}</div>}
            </div>
          </div>
        </section>
      )}

      {!!s?.news.length && (
        <section className="lp-sec" id="news">
          <div className="head reveal"><div className="eyebrow">TRAGS Times · Quality news</div><h2>Latest from the department</h2></div>
          <div className="lp-news">
            {s.news.map((n, i) => (
              <article key={n.title} className={`lp-newscard reveal ${i === 0 ? 'lead' : ''}`} style={{ transitionDelay: `${(i % 3) * 60}ms` }}>
                <div className="row" style={{ justifyContent: 'space-between' }}><span className="chip blue">{n.category}</span><span className="muted small row" style={{ gap: 4 }}><CalendarDays size={13} />{fmtDate(n.date)}</span></div>
                <h3>{n.title}</h3><p>{n.summary}</p>
                {n.location && <span className="muted small row" style={{ gap: 4 }}><MapPin size={13} />{n.location}</span>}
              </article>
            ))}
          </div>
        </section>
      )}

      {!!gallery.length && (
        <section className="lp-sec lp-dark" id="gallery">
          <div className="head reveal"><div className="eyebrow">Gallery</div><h2>Quality in action</h2></div>
          <div className="lp-filters" role="group" aria-label="Filter photos">{types.map((t) => <button key={t} className={gf === t ? 'on' : ''} aria-pressed={gf === t} onClick={() => setGf(t)}>{t}</button>)}</div>
          <div className="lp-masonry">
            {shown.map((p) => (
              <figure key={p.id} {...zoom(p)}><img src={`/api/public/photo/${p.id}`} alt={p.caption || 'TRAGS QA/QC'} loading="lazy" />{p.caption && <figcaption>{p.caption}</figcaption>}</figure>
            ))}
          </div>
        </section>
      )}

      <section className="lp-sec">
        <div className="lp-raise reveal">
          <div>
            <div className="eyebrow">Seen something?</div>
            <h2>Raise an observation in under a minute</h2>
            <p>Scan the code or open the form on your phone. Add a photo and a short description. QA/QC reviews it and follows it up.</p>
            <Link className="btn primary lg" to="/raise"><Camera size={17} /> Open the quick form</Link>
          </div>
          {qr && <img src={qr} alt="QR code for the quick-raise form" className="qr hide-sm" />}
        </div>
      </section>
      </main>

      <footer className="lp-foot">
        <div className="cols">
          <div><Logo size={70} white /><p>QA/QC Department<br />Trading and Agency Services Limited Company W.L.L.<br />Doha, State of Qatar</p></div>
          <div><b>Group entities</b><span>Trading and Agency Services (TRAGS)</span><span>Qatar Factory for Gas and Petroleum Equipment</span><span>TRAGS Security Services</span></div>
          <div><b>Platform</b><Link to={signedIn ? '/' : '/login'}>Sign in</Link><Link to="/raise">Raise an observation</Link><a href="#certifications">Certifications</a>{hasNews && <a href="#news">News</a>}</div>
        </div>
        <div className="base"><span>© {new Date().getFullYear()} TRAGS · QA/QC Department</span><span><Newspaper size={13} /> Internal platform · accounts issued by QA/QC</span></div>
      </footer>

      {img && <div className="overlay center" onClick={() => setImg(null)}><div className="lightbox" role="dialog" aria-modal="true" aria-label={img.caption || 'Photo'}><button className="ghost icon lb-close" aria-label="Close photo" autoFocus onClick={() => setImg(null)}><X size={18} /></button><img src={`/api/public/photo/${img.id}`} alt={img.caption || ''} />{img.caption && <div className="small">{img.caption}</div>}</div></div>}
    </div>
  );
}

export default Landing;
