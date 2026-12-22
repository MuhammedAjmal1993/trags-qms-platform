// Turns the figures of the Monthly QA/QC Report into the words, bars and rings of the PowerPoint master.
// The field names are the shape names of public/report/monthly-master.pptx (see src/lib/pptxfill.ts).
// Figures come only from the registers; the texts listed as editable are proposals that QA/QC can rewrite.
import { addMonths, longMonth, shortMonth, type Item, type MonthlyReport } from './monthly';

export interface DeckFill { text: Record<string, string | string[]>; values: Record<string, number | null>; donuts: Record<string, number[]>; notes: Record<number, string> }
export interface EditableText { key: string; label: string; slide: number; proposed: string; value: string }
export interface MonthlyDeck { fill: DeckFill; editable: EditableText[] }

const n0 = (v: number | null | undefined) => (v === null || v === undefined ? 'n/a' : Math.round(v).toLocaleString('en-US'));
const n1 = (v: number | null) => (v === null ? 'n/a' : (Math.round(v * 10) / 10).toLocaleString('en-US'));
const pct = (v: number | null | undefined, digits = 1) => (v === null || v === undefined ? 'n/a' : `${(v * 100).toFixed(digits)}%`);
const dm = (d?: string) => (d ? `${d.slice(8, 10)} ${shortMonth(d)}` : '');
export const longDay = (d: string) => `${dm(d)} ${d.slice(0, 4)}`;
const dots = (l: (string | number | false | null | undefined)[]) => l.filter((x) => x !== '' && x !== false && x !== null && x !== undefined).join(' · ');
const plural = (n: number, one: string, more = `${one}s`) => `${n0(n)} ${n === 1 ? one : more}`;
const and = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);

export function monthlyDeck(report: MonthlyReport, edits: Record<string, string> = {}): MonthlyDeck {
  const { month, cutoff, lists } = report;
  const F = (k: string) => { const f = report.figures[k]; if (!f) throw new Error(`No figure "${k}"`); return f.value; };
  const N = (k: string) => F(k) ?? 0;
  const period = (k: string) => report.figures[k]?.period;
  const text: DeckFill['text'] = {}, values: DeckFill['values'] = {}, donuts: DeckFill['donuts'] = {}, notes: DeckFill['notes'] = {}, editable: EditableText[] = [];
  const mon = shortMonth(month), monthName = longMonth(month).split(' ')[0], year = month.slice(0, 4), next = shortMonth(addMonths(month, 1));
  /** A text QA/QC can rewrite. lead: words in bold in front of it, which stay. */
  const own = (slide: number, key: string, label: string, proposed: string, lead?: string) => {
    const value = edits[key] ?? proposed; editable.push({ key, label, slide, proposed, value });
    text[key] = lead ? (value.trim() ? [lead, ` ${value}`] : '') : value;
  };
  const kinds = (p: number[]) => `${p[0]} NCR · ${p[1]} OBS · ${p[2]} AFI`;
  const span = (to?: string) => (to ? (to.endsWith('-01') ? shortMonth(to) : `Jan–${shortMonth(to)}`) : '');
  const footer = ['TRAGS QA/QC Department', ` · Monthly QA/QC Report · ${longMonth(month)}`];
  text.footer = footer; text.month = longMonth(month); text.cutoff = longDay(cutoff); text['month.short'] = mon;
  const end = `Cut-off ${longDay(cutoff)}.`;

  // ---- 1, 2: cover and summary ----
  const wTo = period('weld.joints'), rTo = period('rfi.ytd'), aTo = period('awards.nominated');
  const behind = [wTo && wTo < month && `Welding = ${shortMonth(wTo)}`, aTo && aTo < month && `Awards = ${shortMonth(aTo)}`, rTo && rTo < month && `RFI = ${span(rTo)}`].filter(Boolean);
  text['badge.summary'] = behind.length ? `${behind.join(' · ')} (${mon} pending)` : '';
  text['title.summary'] = `${longMonth(month)} at a Glance`;
  text['kpi.audits'] = `${N('audits.conducted')} / ${N('audits.planned')}`; text['kpi.audits.sub'] = F('audits.completion') === null ? 'No activity planned' : `${pct(F('audits.completion'))} plan completion`;
  text['kpi.findings'] = n0(F('findings.total')); text['kpi.findings.sub'] = `${N('findings.audit')} audit · ${N('findings.operational')} operational`;
  text['kpi.people'] = n0(F('training.people')); text['kpi.people.sub'] = `${N('training.held')} of ${plural(N('training.planned'), 'session')} held`;
  text['kpi.weld'] = pct(F('weld.joint_rate'), 2); text['kpi.weld.sub'] = wTo ? dots([wTo < month && `${shortMonth(wTo)} data`, `YTD ${pct(F('weld.ytd_rate'), 2)}`]) : 'No welding data';
  text['kpi.awards'] = `${N('awards.selected')} + ${N('feedback.month')}`; text['kpi.awards.sub'] = dots([plural(N('awards.selected'), 'welder'), plural(N('feedback.month'), 'client award')]);
  const change = F('findings.change');
  text['trend.change'] = change === null ? '' : `${change < 0 ? '−' : '+'}${pct(Math.abs(change))} vs ${shortMonth(addMonths(month, -1))}`;
  lists.trend.forEach((t, i) => { const k = `trend.${i + 1}`; values[k] = t.value; text[`${k}.n`] = n0(t.value); text[`${k}.month`] = t.label; });
  text['title.execution'] = `${monthName} Execution vs Plan`;
  for (const p of ['planned', 'conducted']) {
    for (const k of ['surveillance', 'audit', 'qwa']) { const v = N(`audits.${k}.${p}`); values[`exec.${k}.${p}`] = v; text[`exec.${k}.${p}.n`] = n0(v); values[`plan.${k}.${p}`] = v; text[`plan.${k}`] = `${N(`audits.${k}.conducted`)} / ${N(`audits.${k}.planned`)}`; }
    const v = N(p === 'planned' ? 'training.planned' : 'training.held'); values[`exec.training.${p}`] = v; text[`exec.training.${p}.n`] = n0(v);
  }
  notes[1] = `Source: the QMS registers (Audit Plan, Finding, Training, Inspection Log, RFI, Welding Monitoring, Customer Feedback, Trade Award, Lesson Learnt). ${end}`;
  notes[2] = `${N('audits.conducted')} of ${N('audits.planned')} planned assurance activities conducted. ${report.notes.map((x) => `${x.text}.`).join(' ')} ${end}`;

  // ---- 3: audits ----
  const mix = (p: string) => dots([`${N(`audits.surveillance.${p}`)} surveillance`, `${N(`audits.audit.${p}`)} audit`, `${N(`audits.qwa.${p}`)} QWA`, N(`audits.other.${p}`) > 0 && `${N(`audits.other.${p}`)} other`]);
  text['audits.planned'] = n0(F('audits.planned')); text['audits.planned.sub'] = mix('planned'); text['audits.conducted'] = n0(F('audits.conducted')); text['audits.conducted.sub'] = mix('conducted');
  const waiting = N('audits.pending');
  const planText = (area: 'audits' | 'training', left: number, one: string, more: string, verb: string) => (left ? `${plural(left, one, more)} ${verb} to ${next}` : N(`${area}.planned`) ? `All planned ${more} held` : `No ${one} planned`);
  text['audits.completion'] = pct(F('audits.completion')); text['audits.completion.sub'] = planText('audits', waiting, 'activity', 'activities', 'deferred');
  const [au, ...sources] = lists.sources;
  text['audits.findings'] = n0(au.value); text['audits.findings.sub'] = kinds(au.parts!);
  text['auditmix.total'] = n0(au.value); donuts.auditmix = [au.parts![1], au.parts![2], au.parts![0]];
  ['Observations', 'AFIs / OFIs', 'NCRs'].forEach((l, i) => { text[`auditmix.${i + 1}`] = donuts.auditmix[i] ? `${l} ${donuts.auditmix[i]}` : ''; });
  text['title.outcomes'] = `Key ${monthName} Outcomes`;
  const held = lists.conducted, shown = held.length > 4 ? held.slice(0, 3) : held, rest = held.slice(shown.length);
  const outcomes = shown.map((x) => [dots([x.label, dm(x.ref)]), x.sub ?? '']);
  if (rest.length) { const one = rest.every((x) => x.kind === 'surveillance'); outcomes.push([`${rest.length} more ${one ? (rest.length === 1 ? 'surveillance' : 'surveillances') : 'activities'}`, [...new Set(rest.map((x) => x.texts![0]))].join(', ')]); }
  for (let i = 1; i <= 4; i++) { own(3, `outcomes.${i}`, `Key outcome ${i}: heading`, outcomes[i - 1]?.[0] ?? (i === 1 ? 'No activity conducted' : '')); own(3, `outcomes.${i}.text`, `Key outcome ${i}: text`, outcomes[i - 1]?.[1] ?? ''); }
  notes[3] = `Source: 01-Audit Plan Register and 02-Finding Register (findings from audits only). ${end}`;

  // ---- 4: findings ----
  const total = N('findings.total'), share = (k: string) => (total ? ` (${Math.round((N(k) / total) * 100)}%)` : '');
  text['findings.total'] = n0(total); text['findings.total.sub'] = kinds([N('findings.ncr'), N('findings.obs'), N('findings.afi')]);
  text['findings.audit'] = n0(F('findings.audit')); text['findings.audit.label'] = `Audit-Specific${share('findings.audit')}`; text['findings.audit.sub'] = kinds(au.parts!);
  text['findings.operational'] = n0(F('findings.operational')); text['findings.operational.label'] = `Operational${share('findings.operational')}`;
  text['findings.operational.sub'] = dots([`${N('findings.operational.ncr')} NCR`, `${N('findings.operational.obs')} OBS`, N('findings.operational.afi') > 0 && `${N('findings.operational.afi')} AFI`]);
  text['findings.ncr'] = n0(F('findings.ncr')); text['findings.ncr.sub'] = N('findings.ncr') ? `${N('findings.ncr.closed')} closed · ${N('findings.ncr') - N('findings.ncr.closed')} open` : `None in ${mon}`;
  text['findings.closure'] = pct(F('findings.closure')); text['findings.closure.sub'] = `${N('findings.closed')} closed · ${N('findings.open')} open`;
  text['findings.high'] = `${N('findings.high')} High Risk`; text.criticality = ['Criticality:', ` ${N('findings.high')} High · ${N('findings.medium')} Medium · ${N('findings.low')} Low`];
  [au, ...sources].forEach((s, i) => { ['ncr', 'obs', 'afi'].forEach((k, j) => { values[`src${i + 1}.${k}`] = s.parts![j]; }); text[`src${i + 1}.n`] = s.parts!.join(' · '); });
  bars('functions', lists.functions, 5);
  [['findings.audit.closed', 'findings.audit'], ['findings.operational.closed', 'findings.operational'], ['findings.closed', 'findings.total']].forEach(([c, t], i) => { values[`close${i + 1}.closed`] = N(c); values[`close${i + 1}.open`] = N(t) - N(c); text[`close${i + 1}.n`] = `${N(c)} / ${N(t)}`; });
  notes[4] = `Source: 02-Finding Register. Audit-specific: ${N('findings.audit.closed')} of ${N('findings.audit')} closed. Operational: ${N('findings.operational.closed')} of ${N('findings.operational')} closed. A finding closed after the cut-off counts as open. ${end}`;

  // ---- 5: training ----
  const sessions = N('training.held'), later = N('training.pending');
  text['title.training'] = `Training Delivered in ${monthName}`;
  text['training.held'] = `${sessions} / ${N('training.planned')}`; text['training.held.sub'] = planText('training', later, 'session', 'sessions', 'carried');
  text['training.people'] = n0(F('training.people')); text['training.people.sub'] = sessions ? `Avg ${n1(F('training.average'))} per session` : `No session in ${mon}`;
  text['training.delivered'] = pct(F('training.delivered'), 0); text['training.delivered.sub'] = !sessions ? `No session in ${mon}` : N('training.recorded') === sessions ? `All ${plural(sessions, 'session')} completed` : `${N('training.recorded')} of ${sessions} marked conducted`;
  text['training.functions'] = n0(F('training.functions')); text['training.functions.sub'] = lists.departments.map((d) => d.label).join(' · ') || 'None';
  const small = lists.sessions.length > 4 ? lists.sessions.slice(3) : [], shownSessions: Item[] = small.length ? [...lists.sessions.slice(0, 3), { label: `Other (${small.length})`, value: small.reduce((t, x) => t + x.value, 0), sub: `${small.length} other sessions together` }] : lists.sessions;
  bars('sessions', shownSessions, 4); for (let i = 0; i < 4; i++) { const s = shownSessions[i]; text[`sessions.${i + 1}.sub`] = s ? dots([dm(s.ref), s.sub]) : ''; }
  text['departments.badge'] = `${n0(F('training.people'))} total`; text['departments.total'] = n0(F('training.people')); ringOf('departments', lists.departments, 4);
  notes[5] = `Source: 14-Training Register. ${plural(N('training.planned'), 'session')} planned, ${sessions} held, ${later} not yet held.${small.length ? ` Other: ${small.map((s) => s.label).join('; ')}.` : ''} ${end}`;

  // ---- 6: source inspection and RFI ----
  const wons = lists.nfi_wons;
  text['subtitle.nfi'] = `${monthName} NFI execution and RFI volume by discipline`; text['badge.rfi'] = report.notes.find((x) => x.register === 'RFI')?.text ?? '';
  text['nfi.raised'] = n0(F('nfi.raised')); text['nfi.raised.label'] = `NFIs Raised (${mon})`; text['nfi.raised.sub'] = !wons.length ? `None in ${mon}` : wons.length === 1 ? `WON ${wons[0].label}` : `${wons.length} WONs`;
  text['nfi.inspections'] = n0(F('nfi.inspections')); text['nfi.inspections.sub'] = `${N('nfi.inspected')} completed · ${N('nfi.inspections') - N('nfi.inspected')} ongoing`;
  text['nfi.closure'] = pct(F('nfi.closure')); text['nfi.closure.sub'] = `${n0(F('nfi.year_closed'))} of ${n0(F('nfi.year_total'))} closed`;
  text['rfi.ytd'] = n0(F('rfi.ytd')); text['rfi.ytd.label'] = dots([`YTD RFIs${rTo ? ` (${span(rTo)})` : ''}`]); text['rfi.ytd.sub'] = rTo ? `${pct(F('rfi.approved'))} approved · ${pct(F('rfi.rejected'), 2)} rejected` : `No RFI in ${year}`;
  text['title.nfi'] = `${monthName} NFI & Inspection Status`; text['nfi.badge'] = `At ${dm(cutoff)}`;
  [['nfi.raised_closed', 'nfi.raised'], ['nfi.inspected', 'nfi.inspections']].forEach(([d, t], i) => { values[`nfi${i + 1}.done`] = N(d); values[`nfi${i + 1}.open`] = N(t) - N(d); text[`nfi${i + 1}.n`] = `${N(d)} / ${N(t)} done`; });
  const places = lists.nfi_places.map((p) => p.label);
  own(6, 'nfi.footprint', 'Vendor footprint', places.length ? `${and(places.length > 6 ? [...places.slice(0, 5), `${places.length - 5} more`] : places)}.` : '', 'Vendor footprint:');
  text['rfi.period'] = rTo ? `${span(rTo)} ${year}` : ''; bars('disciplines', lists.disciplines, 5);
  notes[6] = `Sources: 21-Inspection Log Register and 08-RFI Register${rTo ? ` (data up to ${longMonth(rTo)})` : ''}. ${n0(F('rfi.rejected_count'))} RFIs rejected in the year to date. ${end}`;

  // ---- 7: welding ----
  text['badge.weld'] = report.notes.find((x) => x.register === 'WRR')?.text ?? (wTo ? `Data period: ${longMonth(wTo)}` : '');
  const w = (k: string, sub: string) => { text[k] = n0(F(k)); text[`${k}.sub`] = wTo ? sub : 'No data'; };
  w('weld.joints', `${n1(F('weld.inch'))} inch-dia`); w('weld.rt', `${n0(F('weld.accepted'))} accepted`);
  w('weld.rejected', lists.reject_sites.length ? dots([...lists.reject_sites.slice(0, lists.reject_sites.length > 3 ? 2 : 3).map((s) => `${s.label} ${n0(s.parts![0])}`), lists.reject_sites.length > 3 && `${lists.reject_sites.length - 2} others ${n0(lists.reject_sites.slice(2).reduce((t, s) => t + s.parts![0], 0))}`]) : 'None');
  text['weld.films'] = n0(F('weld.films_rejected')); text['weld.films.sub'] = wTo ? `of ${n0(F('weld.films'))} films (${pct(F('weld.film_rate'), 2)})` : 'No data';
  text['weld.rate'] = pct(F('weld.joint_rate'), 2); text['weld.rate.sub'] = `YTD average ${pct(F('weld.ytd_rate'), 2)}`;
  text['weld.linear'] = pct(F('weld.linear_rate'), 2); text['weld.linear.sub'] = wTo ? `${n0(F('weld.repair_length'))} mm of ${n0(F('weld.circumference'))} mm` : 'No data';
  const other = lists.sites.length > 6 ? lists.sites.slice(5) : [], siteList: Item[] = other.length ? [...lists.sites.slice(0, 5), { label: `Other sites (${other.length})`, value: other.reduce((t, x) => t + x.value, 0), inch: other.reduce((t, x) => t + (x.inch ?? 0), 0) }] : lists.sites;
  bars('sites', siteList.map((s) => ({ ...s, label: `${s.label} · ${n0(s.inch)}"` })), 6);
  const rates = wTo ? [...lists.reject_sites.slice(0, 3).map((s) => ({ label: s.label, value: s.rate ?? 0 })), { label: `${shortMonth(wTo)} overall`, value: N('weld.joint_rate') }, { label: `${wTo.slice(0, 4)} YTD`, value: N('weld.ytd_rate') }].sort((a, b) => a.value - b.value) : [];
  for (let i = 1; i <= 5; i++) { const r = rates[i - 1]; values[`rates.${i}`] = r?.value ?? null; text[`rates.${i}.n`] = r ? pct(r.value, 2) : ''; text[`rates.${i}.name`] = r?.label ?? ''; }
  const high = lists.reject_sites.filter((s) => (s.rate ?? 0) > N('weld.ytd_rate'));
  own(7, 'weld.watch', 'Welding watch-points', !wTo ? '' : high.length ? `${and([...high.slice(0, 3).map((s) => `${s.label} (${s.parts!.map(n0).join('/')})`), ...(high.length > 3 ? [`${high.length - 3} more`] : [])])} ${high.length === 1 ? 'is' : 'are'} above the YTD rate${high.every((s) => s.parts![1] < 50) ? ', on small RT samples' : ''}.` : 'No site is above the YTD rate.', 'Watch-points:');
  notes[7] = wTo ? `Source: 07-Welding Monitoring Register. All figures are ${longMonth(wTo)}, the latest month with data. YTD: ${n0(F('weld.ytd_joints'))} joints welded, ${n0(F('weld.ytd_rt'))} RT'd. ${end}` : `Source: 07-Welding Monitoring Register: no data. ${end}`;

  // ---- 8: customer feedback ----
  const claims = lists.highlights.filter((h) => h.kind === 'claims'), good = lists.highlights.filter((h) => h.kind !== 'claims');
  text['feedback.month'] = n0(F('feedback.month')); text['feedback.month.label'] = `Client Achievements (${mon})`; text['feedback.month.sub'] = lists.feedback_clients.map((c) => c.label).join(' · ') || `None in ${mon}`;
  text['feedback.positive'] = n0(F('feedback.positive')); text['feedback.positive.sub'] = `${N('feedback.appreciations')} appreciation · ${N('feedback.achievements')} achievement`;
  text['feedback.surveys'] = `${N('feedback.month_surveys')} / ${N('feedback.surveys')}`; text['feedback.surveys.sub'] = `${N('feedback.month_surveys')} in ${mon} · ${N('feedback.surveys')} YTD`;
  text['feedback.claims'] = n0(F('feedback.claims')); text['feedback.claims.sub'] = claims.map((c) => c.label).join(' · ') || `None in ${mon}`;
  text['title.feedback'] = `${year} YTD Feedback Mix`; text['feedback.total'] = n0(F('feedback.positive')); ringOf('feedback', lists.feedback, 3);
  text['title.highlights'] = `${monthName} Client Highlights`; text['highlights.badge'] = `${good.length} positive · ${plural(claims.length, 'claim')}`;
  // The fourth place is red in the master: it is only for a claim.
  const more = good.length > 3 ? good.slice(2) : [], gather = [...new Set(more.map((x) => x.label))].join(', ');
  [good[0], good[1], good[2], claims[0]].forEach((h, i) => {
    const k = `highlights.${i + 1}`, name = i === 3 ? 'Claim' : `Client highlight ${i + 1}`;
    if (i === 2 && more.length) { own(8, k, `${name}: heading`, `${more.length} more highlights`); own(8, `${k}.ref`, `${name}: reference and date`, ''); own(8, `${k}.text`, `${name}: text`, gather); return; }
    own(8, k, `${name}: heading`, h ? `${h.label} — ${h.texts![0]}${i === 3 && claims.length > 1 ? ` (${claims.length - 1} more)` : ''}` : i === 0 && !claims.length ? `No client feedback in ${monthName}` : ''); own(8, `${k}.ref`, `${name}: reference and date`, h ? dots([h.texts![1], dm(h.ref)]) : ''); own(8, `${k}.text`, `${name}: text`, h?.sub ?? '');
  });
  notes[8] = `Source: 06-Customer Feedback Register. ${end}`;

  // ---- 9: awards ----
  const late = aTo && aTo < month ? ` (${shortMonth(aTo)})` : '', scores = lists.winners.map((x) => x.value), low = Math.min(...scores), top = Math.max(...scores);
  text['badge.awards'] = report.notes.find((x) => x.register === 'AWD')?.text ?? '';
  text['awards.nominated'] = n0(F('awards.nominated')); text['awards.nominated.label'] = `Welders Nominated${late}`; text['awards.nominated.sub'] = plural(N('awards.sites'), 'workshop or site', 'workshops and sites');
  text['awards.selected'] = n0(F('awards.selected')); text['awards.selected.label'] = `Welders Awarded${late}`; text['awards.selected.sub'] = !scores.length ? 'None marked Selected' : low === top ? `All scored ${top} / 15` : `Scores ${low} to ${top} of 15`;
  text['awards.year'] = `${N('awards.year_selected')} / ${N('awards.year_nominated')}`; text['awards.year.sub'] = aTo ? `${pct(F('awards.year_share'))} selection (${span(aTo)})` : 'No nominations';
  text['awards.other'] = n0(F('awards.other')); text['awards.other.sub'] = N('awards.other') ? `In ${mon}` : `None recorded in ${mon}`;
  for (let i = 1; i <= 6; i++) { const s = lists.award_sites[i - 1]; text[`aw${i}`] = s?.label ?? ''; text[`aw${i}.n`] = s ? `${s.value} of ${s.of}` : ''; values[`aw${i}.won`] = s?.value ?? null; values[`aw${i}.rest`] = s ? s.of! - s.value : null; }
  text['title.winners'] = `${longMonth(aTo ?? month).split(' ')[0]} Award Winners`; text['winners.badge'] = scores.length ? dots([plural(scores.length, 'winner'), low === top && `${top}/15`]) : 'None yet';
  const others = lists.winners.length > 5 ? lists.winners.slice(4) : [], winners: Pick<Item, 'label' | 'sub'>[] = others.length ? [...lists.winners.slice(0, 4), { label: `${others.length} more winners`, sub: '' }] : lists.winners;
  for (let i = 1; i <= 5; i++) { const x = winners[i - 1]; text[`winners.${i}`] = x?.label ?? (i === 1 ? 'No winner marked yet' : ''); text[`winners.${i}.sub`] = x?.sub ?? ''; }
  own(9, 'awards.note', 'Note under the winners', '');
  notes[9] = `Source: 30-Trade Award Master Register${aTo ? `, ${longMonth(aTo)}` : ''}. ${plural(N('awards.nominated'), 'nomination')}, ${plural(N('awards.selected'), 'award')}.${others.length ? ` More winners: ${others.map((x) => dots([x.label, x.sub])).join('; ')}.` : ''} ${end}`;

  // ---- 10: lessons ----
  text['subtitle.lessons'] = `Lessons logged in ${monthName} and the preventive controls they trigger`;
  text['lessons.k1'] = n0(F('lessons.count')); text['lessons.k1.label'] = 'Lessons Logged'; text['lessons.k1.sub'] = lists.lessons.length > 2 ? `2 of ${lists.lessons.length} are shown below` : `In ${longMonth(month)}`;
  const tiles: [string, string, string][] = [[n0(F('lessons.actions')), 'With Preventive Action', `Of ${N('lessons.count')} logged in ${mon}`], [n0(F('lessons.year')), 'Lessons This Year', `${span(month)} ${year}`], [n0(F('lessons.open')), 'Still Open', `Of ${N('lessons.year')} this year`]];
  tiles.forEach(([a, b, c], i) => { const k = `lessons.k${i + 2}`; own(10, k, `Card ${i + 2}: large text`, a); own(10, `${k}.label`, `Card ${i + 2}: name`, b); own(10, `${k}.sub`, `Card ${i + 2}: small text`, c); });
  [0, 1].forEach((i) => {
    const l = lists.lessons[i], k = `lesson${i + 1}`, name = `Lesson ${i + 1}`;
    own(10, k, `${name}: title`, l?.texts![0] ?? (i ? '' : `No lessons logged in ${monthName}`)); own(10, `${k}.badge`, `${name}: tag`, l ? `Logged ${dm(l.ref)}` : '');
    // The tag grows to the left, towards the title.
    const tag = String(text[`${k}.badge`]); if (tag.length > 18) text[`${k}.badge`] = `${tag.slice(0, 17).trimEnd()}…`;
    [['Incident', l?.label], ['Root cause', l?.sub], ['Preventive action', l?.texts![1]]].forEach(([h, t], j) => { own(10, `${k}.p${j + 1}`, `${name}: heading ${j + 1}`, t ? h! : ''); own(10, `${k}.p${j + 1}.text`, `${name}: text ${j + 1}`, t ?? ''); });
  });
  notes[10] = `Source: 05-Lesson Learnt Register.${lists.lessons.length > 2 ? ` The slide shows 2 of ${lists.lessons.length} lessons.` : ''} ${end}`;

  return { fill: { text, values, donuts, notes }, editable };

  function bars(name: string, items: Item[], n: number) { for (let i = 1; i <= n; i++) { const x = items[i - 1], k = `${name}.${i}`; text[k] = x?.label ?? ''; text[`${k}.n`] = x ? n0(x.value) : ''; values[k] = x?.value ?? null; } }
  function ringOf(name: string, items: Item[], n: number) { donuts[name] = items.slice(0, n).map((x) => x.value); for (let i = 1; i <= n; i++) { const x = items[i - 1]; text[`${name}.${i}`] = x?.value ? `${x.label} ${n0(x.value)}` : ''; } }
}
