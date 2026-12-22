// Exact answers for the QA/QC Assistant. A question about records ("show open NCRs", "which department has the most
// observations", "audits in March") is read by rules, answered by SQL over the register itself, and written out here:
// the numbers never pass through the language model, so they are the same as on the register page (same year default,
// same open / overdue rules as src/pages/RegisterPage.tsx). The model is used only for analysis on top of these facts.
import { FINISHED_BEFORE } from '../shared/sqlrules';
import { type Env, type SessionUser, can } from './lib';
import { MODULE_OF_REGISTER, REGISTERS } from '../shared/registers';
import type { Hit } from './search';

type Link = { label: string; to: string };
export interface Exact { answer: string; links: Link[]; results: Hit[]; total: number; analysis: boolean; spec: Spec; facts: string }
type Status = '' | 'open' | 'closed' | 'overdue' | string;
export interface Spec {
  reg: string; type: string; sub: string; status: Status; ext: string; years: string[]; all: boolean; from: string; to: string; period: string;
  won: string; ref: string; dim: string; least: boolean; rate: boolean; words: string[]; analysis: boolean; kpi: boolean; overview: boolean; byDue?: boolean; latest: boolean; guess: boolean; crit: string; wrr: '' | 'best' | 'worst';
}

const DONE = "('closed','cancelled','completed','conducted','done','verified','implemented','approved','accepted','held','minutes issued','awc','inactive','expired','cancel','signed')";
const PAST = new Set(['FND', 'AUD', 'TRN']);              // records of a finished year count as closed / completed
/** First year that is not finished: the current one; findings stay open from 2026 on until they are closed. */
const openFrom = (reg: string, year: string | number) => (reg === 'FND' && String(year) > FINISHED_BEFORE.slice(0, 4) ? FINISHED_BEFORE.slice(0, 4) : String(year));
const NOYEAR = new Set(['CRT', 'WLD', 'RSK', 'OPP', 'LLR', 'PCR', 'PPL', 'TLB', 'WQT', 'POR', 'SIP', 'DOS', 'CAI', 'SIN', 'KPR']); // short lists: every year unless one is named
const D = 'COALESCE(plan_date, actual_date, close_date)';
const J = (k: string) => `json_extract(data,'$.${k}')`;
const NOUN: Record<string, [string, string]> = {
  FND: ['finding', 'findings'], AUD: ['audit', 'audits'], NFI: ['source inspection (NFI)', 'source inspections (NFI)'], RFI: ['RFI', 'RFIs'], TRN: ['training', 'trainings'],
  WRR: ['weekly weld repair record', 'weekly weld repair records'], CFB: ['customer feedback record', 'customer feedback records'], RSK: ['risk', 'risks'], OPP: ['opportunity', 'opportunities'],
  LLR: ['lesson learnt', 'lessons learnt'], CRT: ['certificate', 'certificates'], AWD: ['welder award nomination', 'welder award nominations'], WLD: ['welder', 'welders'],
  WQT: ['welder qualification (WQT)', 'welder qualifications (WQT)'], POR: ['PO review', 'PO reviews'], SIP: ['source inspection PO item', 'source inspection PO items'], DOS: ['dossier status entry', 'dossier status entries'], CAI: ['corrective action follow-up', 'corrective action follow-ups'], SIN: ['client instruction', 'client instructions'], KPR: ['project KPI report', 'project KPI reports'],
};
const TYPE: Record<string, [string, string]> = { NCR: ['NCR', 'NCRs'], OBSERVATION: ['observation', 'observations'], AFI: ['area for improvement', 'areas for improvement'] };
// Fields searched for the words of a question, and the text shown on a result.
const TEXT: Record<string, string[]> = {
  FND: ['project', 'location', 'recipient', 'actionee', 'raised_by', 'finding_no', 'description', 'root_cause', 'issue_group'], AUD: ['project', 'auditor', 'auditee', 'remarks'],
  NFI: ['itp_activity', 'itp_desc', 'location', 'inspector', 'comments', 'remarks'], RFI: ['activity', 'location', 'inspector', 'remarks'], TRN: ['subject', 'location', 'conducted_by', 'reason', 'remarks'],
  WRR: ['welder_name', 'emp_no', 'qc', 'defect_type'], CFB: ['description', 'action', 'remarks'], RSK: ['description', 'owner', 'cause'], OPP: ['description', 'benefit'], LLR: ['description', 'situation', 'action', 'project_title'],
  CRT: ['certification', 'body', 'scope'], AWD: ['winner', 'craft', 'nominator'], WLD: ['name', 'emp_no', 'qc'],
  WQT: ['name', 'emp_no', 'wps', 'position', 'mat1', 'code'], POR: ['originator', 'comments', 'reviewer'], SIP: ['item', 'product', 'manufacturer', 'supplier', 'tag_no'], DOS: ['title', 'engineer', 'dc', 'remarks'], CAI: ['action'], SIN: ['title', 'required_action', 'owner'], KPR: ['location'],
};
const SHOW: Record<string, string> = { FND: 'description', AUD: 'project', NFI: 'itp_desc', RFI: 'activity', TRN: 'subject', WRR: 'welder_name', CFB: 'description', RSK: 'description', OPP: 'description', LLR: 'description', CRT: 'certification', AWD: 'winner', WLD: 'name', WQT: 'name', POR: 'comments', SIP: 'item', DOS: 'title', CAI: 'action', SIN: 'title', KPR: 'location' };
// What a question can be grouped by: column per register.
const DIMS: Record<string, { label: string; cols: Record<string, string> }> = {
  process: { label: 'process / department', cols: { FND: 'process', AUD: 'process', TRN: 'process', CFB: 'process', RSK: 'process', LLR: 'process', RFI: 'process', NFI: 'sub_category', WRR: 'process', WQT: 'process', POR: 'process', SIP: 'category', DOS: 'process', KPR: 'process' } },
  location: { label: 'location', cols: { FND: J('location'), NFI: J('location'), RFI: J('location'), TRN: J('location'), WRR: 'process', WLD: 'process', AWD: 'process', CRT: 'process' } },
  project: { label: 'project', cols: { AUD: J('project'), LLR: J('project_title'), FND: 'won', RFI: 'won', NFI: 'won', TRN: 'won', WRR: 'won', CFB: 'won', AWD: 'won' } },
  won: { label: 'work order', cols: Object.fromEntries(['FND', 'AUD', 'NFI', 'RFI', 'TRN', 'WRR', 'CFB', 'RSK', 'OPP', 'LLR', 'AWD', 'WLD', 'WQT', 'POR', 'SIP', 'DOS'].map((r) => [r, 'won'])) },
  client: { label: 'client', cols: { FND: 'client', AUD: 'client', RFI: 'client', CFB: 'client', NFI: 'client' } },
  person: { label: 'person', cols: { FND: J('raised_by'), AUD: J('auditor'), NFI: J('inspector'), RFI: J('inspector'), TRN: J('conducted_by'), RSK: J('raised_by') } },
  owner: { label: 'responsible person', cols: { FND: J('actionee'), AUD: J('auditee'), RSK: J('owner'), LLR: J('owner'), OPP: J('action_by') } },
  month: { label: 'month', cols: new Proxy({}, { get: () => `substr(${D},1,7)`, has: () => true }) as Record<string, string> },
  type: { label: 'type', cols: { FND: 'finding_type', AUD: 'sub_category', CFB: 'sub_category', TRN: 'sub_category', RFI: 'process', LLR: 'category', CRT: 'category', AWD: 'sub_category', WLD: 'category', NFI: 'sub_category', RSK: 'criticality' } },
  issue: { label: 'issue group', cols: { FND: J('issue_group') } },
  cause: { label: 'root cause theme', cols: { FND: J('root_cause_theme') } },
  criticality: { label: 'criticality', cols: { FND: 'criticality', RSK: 'criticality', LLR: 'criticality', CFB: 'criticality', OPP: 'criticality' } },
};
const DIM_RE: [RegExp, string][] = [
  [/\b(departments?|process(es)?|areas?|disciplines?)\b/, 'process'], [/\b(locations?|sites?|yards?|where)\b/, 'location'], [/\b(work ?orders?|wons?)\b/, 'won'], [/\bprojects?\b/, 'project'],
  [/\b(clients?|customers?)\b/, 'client'], [/\b(root causes?|causes?)\b/, 'cause'], [/\b(issues?|topics?|themes?)\b/, 'issue'], [/\b(raised by|auditors?|inspectors?|trainers?|who (raised|audited|conducted|inspected))\b/, 'person'],
  [/\b(responsible|actionees?|auditees?|owners?|hods?)\b/, 'owner'], [/\b(monthly|months?|month.?wise)\b/, 'month'], [/\b(criticality|severity)\b/, 'criticality'], [/\b(types?|categor(y|ies))\b/, 'type'],
];
const MON = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const STOP = new Set(`the a an of for to in on at and or is are was were be been being show shows find search me all list lists listing any with about please record records there do does did we have has had get give gives how many much who whom when where why which what whats can could would will should tell need want see our my your this that these those from by per each wise total count counts number numbers status register registers still currently current now today date dates details detail more only just also latest recent recently last past year years month months week weeks day days most highest top high least lowest fewest less rank ranking breakdown distribution compare comparison versus vs between than across till until so far as it its them they not yet no display open opened pending outstanding overdue late delayed closed completed complete raised issued done against due having common into up out qaqc qa qc trags company i us you let know every ever overall percentage percent rate summary summarise summarize report reports reported data analysis analyse analyze insight insights pattern patterns trend trends recurring repeated main major key biggest focus improve improvement recommend recommendation recommendations explain happened happening good bad best worst performance performing next coming upcoming needs needing require requires required attention won wo work order older hours hour participants attendees manhours one ones same closure completion rejection compliance fabricated number no. quantity maximum minimum wise-wise split item items case cases thing things problem problems issue issues made make been happen occurs occurring repeat repeats`.split(/\s+/));

const iso = (d: Date) => d.toISOString().slice(0, 10);
const nice = (s: unknown) => { const v = String(s || ''); return /^\d{4}-\d{2}-\d{2}/.test(v) ? `${+v.slice(8, 10)}-${MON[+v.slice(5, 7) - 1].slice(0, 3).replace(/^./, (c) => c.toUpperCase())}-${v.slice(2, 4)}` : ''; };
const N = (n: number) => n.toLocaleString('en-US');
const pct = (a: number, b: number, d = 1) => (b ? `${((a / b) * 100).toFixed(d)}%` : 'no data');
const key = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');

const REG_RE: [RegExp, string, string?][] = [
  [/\b(wqts?|wpqs?|welders? qualifications?|qualified welders?|qualifications?)\b/, 'WQT'], [/\b(po reviews?|purchase orders? reviews?|purchase orders?)\b/, 'POR'], [/\b(dossiers?)\b/, 'DOS'], [/\b(corrective action (implementation|log|follow.?ups?)s?)\b/, 'CAI'], [/\b(client instructions?|standing instructions?|si register)\b/, 'SIN'], [/\b(po items?)\b/, 'SIP'],
  [/\b(ncrs?|non.?conformances?|non.?conformit(y|ies))\b/, 'FND', 'NCR'], [/\b(observations?|obs)\b/, 'FND', 'OBSERVATION'], [/\b(afis?|ofis?|areas? (for|of) improvements?|opportunit(y|ies) for improvements?)\b/, 'FND', 'AFI'], [/\bfindings?\b/, 'FND'],
  [/\b(weld(er|ing)? repairs?|repair rates?|films?|radiograph\w*|welders? performance|(best|worst|top) (performing )?welders?|welders?.*(repair|reject))\b/, 'WRR'], [/\b(awards?|welders? of the month|nominat\w+)\b/, 'AWD'],
  [/\b(nfis?|source inspections?|third.?party|tpis?|notifications? for inspection)\b/, 'NFI'], [/\b(rfis?|inspection requests?|requests? for inspections?|inspections?)\b/, 'RFI'], [/\baudits?\b/, 'AUD'], [/\btrainings?\b/, 'TRN'],
  [/\b(customer (feedback|satisfaction|complaints?|surveys?|appreciations?)|complaints?|feedbacks?|surveys?|appreciations?)\b/, 'CFB'], [/\brisks?\b/, 'RSK'], [/\bopportunit(y|ies)\b/, 'OPP'], [/\blessons?( learn(t|ed))?\b/, 'LLR'],
  [/\b(certificates?|certifications?|asme|stamps?)\b/, 'CRT'], [/\bwelders?\b/, 'WLD'],
];

/** Reads one question. `null` when it is not about register records. */
export function parse(q0: string, today = iso(new Date())): Spec {
  const Y = +today.slice(0, 4);
  let q = ` ${q0.toLowerCase().replace(/[’']s\b/g, '').replace(/[^a-z0-9%&./\- ]/g, ' ').replace(/\s+/g, ' ')} `;
  const s: Spec = { reg: '', type: '', sub: '', status: '', ext: '', years: [], all: false, from: '', to: '', period: '', won: '', ref: '', dim: '', least: false, rate: false, words: [], analysis: false, kpi: false, overview: false, latest: false, guess: false, crit: '', wrr: '' };
  const has = (re: RegExp) => re.test(q);
  const cut = (re: RegExp) => { q = q.replace(new RegExp(re.source, 'g'), ' '); };
  s.won = q.match(/\b\d{7}\b/)?.[0] || ''; if (s.won) cut(/\b\d{7}\b/);
  // A report number, UID or finding number: letters and digits joined by - or /, or 3 groups of digits.
  const r = q.match(/\b(\d{3}-\d{2,3}-\d{2,4}|\d{2}\/(?:ncr\/)?\d{3,4}|[a-z]{2,8}(?:-[a-z]{2,5})?-\d{1,5}(?:-\d{1,5})*|[a-z]{2}\d{6,}|\d{4}-\d{3}-\d{4})\b/);
  if (r && !/^(iso|asme|qsp|f)-?\d/.test(r[0])) { s.ref = r[0]; q = q.replace(r[0], ' '); }

  if (has(/\b(kpis?|targets?|quality objectives?)\b/)) s.kpi = true;
  for (const [re, reg, type] of REG_RE) if (has(re)) { s.reg = reg; s.type = type || ''; break; }
  if (s.reg === 'FND') { const m = q.match(/\b(audit|surveillance|inspection|qwa)s?\b/); if (m && !/\b(which|by|per) (audit|inspection)/.test(q)) s.sub = m[1]; }
  if (s.reg === 'AUD') { const m = q.match(/\b(surveillance|qwa)s?\b/); if (m) s.sub = m[1]; }
  if (s.reg === 'CFB') { const m = q.match(/\b(complaint|survey|appreciation)s?\b/); if (m) s.sub = m[1]; else if (has(/satisfaction/)) s.sub = 'survey'; }
  if (s.reg === 'WRR') s.wrr = has(/\b(best|top|lowest|good)\b/) ? 'best' : has(/\b(worst|highest|most|high|above|poor)\b/) ? 'worst' : '';
  for (const [re, reg] of REG_RE) if (reg === s.reg && has(re)) cut(re);
  if (s.reg === 'WQT') cut(/\b(qualified |valid )?welders?\b|\bmatrix\b/);
  if (s.sub) cut(new RegExp(`\\b(audit|surveillance|inspection|qwa|complaint|survey|appreciation)s?\\b`));

  if (has(/\b(overdue|late|delayed|past due|beyond due)\b/)) s.status = 'overdue';
  else if (has(/\b(not (yet )?signed|unsigned)\b/)) { s.status = 'not signed'; cut(/\b(not (yet )?signed|unsigned)\b/); }
  else if (has(/\b(not (yet )?(closed|conducted|completed|done)|open|opened|pending|outstanding|unclosed|ongoing|remaining)\b/)) s.status = 'open';
  else { const m = q.match(/\b(rejected|rejections?|cancelled|canceled|postponed|planned|conducted|approved|awc|inactive|valid|expired|signed|active|nominated|selected|winners?|closed|completed)\b/); if (m) s.status = /^reject/.test(m[1]) ? 'rejected' : /^cancel/.test(m[1]) ? 'cancelled' : /^winner/.test(m[1]) ? 'selected' : m[1] === 'completed' ? 'closed' : m[1]; }
  cut(/\b(rejected|rejections?|cancelled|canceled|postponed|planned|conducted|approved|awc|inactive|valid|expired|signed|active|nominated|selected|winners?|unclosed|ongoing|remaining|beyond)\b/);
  if (has(/\bexternal\b/) && !has(/\binternal\b/)) s.ext = 'EXTERNAL'; else if (has(/\binternal\b/) && !has(/\bexternal\b/)) s.ext = 'INTERNAL';
  const both = has(/\bexternal\b/) && has(/\binternal\b/);
  cut(/\b(external|internal)\b/);

  // Period
  const range = q.match(/\b(20[12]\d)\s*(?:to|-|till|until|through)\s*(20[12]\d)\b/);
  if (range) for (let y = +range[1]; y <= +range[2]; y++) s.years.push(String(y));
  else s.years = [...new Set(q.match(/\b20[12]\d\b/g) || [])].sort();
  if (has(/\blast year\b|\bprevious year\b/)) s.years.push(String(Y - 1));
  if (has(/\bthis year\b|\bcurrent year\b/)) s.years.push(String(Y));
  const ly = q.match(/\b(?:last|past) (\d|two|three|four|five) years\b/);
  if (ly) { const n = +ly[1] || ({ two: 2, three: 3, four: 4, five: 5 } as any)[ly[1]]; for (let y = Y - n + 1; y <= Y; y++) s.years.push(String(y)); }
  s.all = has(/\b(all (the )?years|all time|ever|every year|overall|year.?wise|yearly|over the years|history|so far in total)\b/);
  const day = (n: number) => iso(new Date(Date.parse(today) + n * 86400000));
  const old = q.match(/\b(?:older than|more than|over|beyond|above|exceeding) (\d{1,3}) (day|week|month)s?\b/);
  const ld = q.match(/\b(?:last|past) (\d{1,3}) (day|week|month)s?\b/);
  if (ld) { s.from = day(-+ld[1] * (ld[2] === 'day' ? 1 : ld[2] === 'week' ? 7 : 30)); s.to = today; s.period = `in the last ${ld[1]} ${ld[2]}s`; }
  else if (old) { s.from = '2000-01-01'; s.to = day(-(+old[1] * (old[2] === 'day' ? 1 : old[2] === 'week' ? 7 : 30)) - 1); s.period = `older than ${old[1]} ${old[2]}s`; if (!s.status) s.status = 'open'; }
  else if (has(/\bthis month\b/)) { s.from = `${today.slice(0, 7)}-01`; s.to = `${today.slice(0, 7)}-31`; s.period = 'this month'; }
  else if (has(/\bnext month\b|\bcoming month\b/)) { const p = iso(new Date(Date.UTC(Y, +today.slice(5, 7), 1))).slice(0, 7); s.from = `${p}-01`; s.to = `${p}-31`; s.period = 'next month'; }
  else if (has(/\bnext week\b/)) { const wd = new Date(today).getUTCDay(); s.from = day(7 - wd); s.to = day(13 - wd); s.period = 'next week'; }
  else if (has(/\blast month\b|\bprevious month\b/)) { const p = iso(new Date(Date.UTC(Y, +today.slice(5, 7) - 2, 1))).slice(0, 7); s.from = `${p}-01`; s.to = `${p}-31`; s.period = 'last month'; }
  else if (has(/\bthis week\b/)) { const wd = new Date(today).getUTCDay(); s.from = day(-wd); s.to = day(6 - wd); s.period = 'this week'; }
  else if (has(/\blast week\b/)) { const wd = new Date(today).getUTCDay(); s.from = day(-wd - 7); s.to = day(-wd - 1); s.period = 'last week'; }
  else if (has(/\btoday\b/)) { s.from = s.to = today; s.period = 'today'; }
  else {
    // "may" is a month only where it reads like one.
    const ms = MON.map((m, i) => ({ i, m })).filter(({ m }) => (m === 'may' ? /\b(in|of|during|since|to|and) may\b|\bmay 20\d\d\b/ : new RegExp(`\\b(${m}|${m.slice(0, 3)}${m === 'september' ? '|sept' : ''})\\b`)).test(q));
    if (ms.length) {
      const y = s.years[0] || String(Y), a = ms[0], b = ms[ms.length - 1], p = (i: number) => String(i + 1).padStart(2, '0');
      s.from = `${y}-${p(a.i)}-01`; s.to = `${y}-${p(b.i)}-31`; s.years = [];
      const cap = (x: string) => x[0].toUpperCase() + x.slice(1);
      s.period = a.i === b.i ? `in ${cap(a.m)} ${y}` : `from ${cap(a.m)} to ${cap(b.m)} ${y}`;
      // "before 31 March 2027", "until June", "after 5 May", "on 12 October 2026"
      const word = `(?:${a.m}|${a.m.slice(0, 3)}|sept)`, d = a.i === b.i && (q.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? (?:of )?${word}\\b`)) || q.match(new RegExp(`\\b${word} (\\d{1,2})(?:st|nd|rd|th)?\\b`)));
      const dd = d && +d[1] >= 1 && +d[1] <= 31 ? +d[1] : 0, lead = a.i === b.i ? q.match(new RegExp(`\\b(before|until|till|up to|by|after|since)(?: the)?(?: end of)?(?: \\d{1,2}(?:st|nd|rd|th)?)?(?: of)? ${word}\\b`))?.[1] : '';
      const at = (n: number) => iso(new Date(Date.UTC(+y, a.i, (dd || 1) + n))), cap2 = `${dd ? `${dd} ` : ''}${cap(a.m)} ${y}`;
      if (lead === 'before') { s.from = '2000-01-01'; s.to = at(-1); s.period = `before ${cap2}`; }
      else if (lead === 'after') { s.from = dd ? at(1) : iso(new Date(Date.UTC(+y, a.i + 1, 1))); s.to = '2100-12-31'; s.period = `after ${cap2}`; }
      else if (lead === 'since') { s.from = at(0); s.to = '2100-12-31'; s.period = `since ${cap2}`; }
      else if (lead) { s.from = '2000-01-01'; if (dd) s.to = at(0); s.period = `until ${dd ? '' : 'the end of '}${cap2}`; }
      else if (dd) { s.from = s.to = at(0); s.period = `on ${cap2}`; }
      cut(/\b(before|until|till|up to|after|since)\b/);
      for (const { m } of ms) cut(new RegExp(`\\b(?:\\d{1,2}(?:st|nd|rd|th)? (?:of )?)?(${m}|${m.slice(0, 3)}|sept)\\b`));
    }
  }
  s.years = [...new Set(s.years)].sort();

  const cr = q.match(/\b(critical|high|medium|low)[- ]?(criticality|priority|risks?|severity|level)?\b/);
  if (cr && (cr[2] || s.reg === 'RSK' || (s.reg === 'FND' && !/highest|lowest/.test(q)))) { s.crit = cr[1].toUpperCase(); cut(/\b(critical|high|medium|low)\b/); cut(/\b(priority|level|criticality|severity)\b/); }
  s.least = has(/\b(least|lowest|fewest)\b/);
  s.rate = has(/\b(rate|percent|percentage|%|completion|closure|satisfaction)\b/) && !s.wrr;
  s.latest = has(/\b(latest|newest|most recent|recent|last (one|\d+))\b/) && !s.period;
  const group = has(/\b(most|highest|top|rank\w*|least|lowest|fewest|which|breakdown|distribution|wise|by|per|each|across|compare|maximum|minimum|main|common|where|split|repeated|who)\b/);
  for (const [re, d] of DIM_RE) if (has(re)) { if (group && !s.dim) s.dim = d; }
  if (s.dim) for (const [re] of DIM_RE) cut(re);
  if (!s.dim && group && /\bwho\b/.test(q)) s.dim = 'owner';
  if (both && !s.dim) s.dim = 'type';
  s.analysis = has(/\b(insights?|patterns?|trends?|recurring|repeated|why|root causes?|analy[sz]\w*|recommend\w*|focus|improve\w*|lessons from|explain|summar\w+|common)\b/);
  s.overview = !s.reg && has(/\b(overview|summary|summari[sz]e|how (are|is) (we|the|our)|performance|dashboard|health|status of (the )?(qms|quality|department))\b/);
  // "Recurring issues in fabrication", "which department needs focus": without a register named, the findings are meant.
  if (!s.reg && !s.won && !s.ref && !s.kpi && !s.overview && ((s.analysis && /\b(issues?|problems?|causes?|recurring|repeated|focus|patterns?|insights?)\b/.test(q0.toLowerCase())) || (s.dim && group))) s.guess = true;
  cut(/\b20[12]\d\b/);
  s.words = [...new Set(q.replace(/[^a-z0-9&\- ]/g, ' ').split(/\s+/).map((w) => w.replace(/^-+|-+$/g, '')).filter((w) => (w.length > 2 || (s.reg === 'WQT' && /^(p\d|\d[gf])$/.test(w))) && !STOP.has(w) && !/^\d{1,3}$/.test(w)))].slice(0, 5);
  return s;
}

/** "Only the external ones", "and in 2025?": a short follow-up keeps the subject of the question before it. */
export function parseTurns(questions: string[], today?: string): Spec {
  let prev = null as Spec | null;
  for (const q of questions.slice(-4)) {
    const s = parse(q, today);
    const own = s.reg || s.won || s.ref || s.kpi || s.overview;
    const follow = prev?.reg && !own && q.trim().split(/\s+/).length <= 9 && (s.status || s.ext || s.years.length || s.all || s.period || s.dim || s.sub || s.latest || s.rate || /\b(those|these|them|ones?|only|and|same|what about|how about|list|show)\b/i.test(q));
    if (follow && prev) {
      prev = { ...(prev as Spec), status: s.status || prev.status, ext: s.ext || prev.ext, years: s.years.length || s.all || s.period ? s.years : prev.years, all: s.all || (prev.all && !s.years.length && !s.period), from: s.from || (s.years.length || s.all ? '' : prev.from), to: s.to || (s.years.length || s.all ? '' : prev.to), period: s.period || (s.years.length || s.all ? '' : prev.period), dim: s.dim, sub: s.sub || prev.sub, latest: s.latest, rate: s.rate, least: s.least, analysis: s.analysis, words: s.words.length ? s.words : prev.words };
    } else prev = s;
  }
  return prev || parse('', today);
}

const stem = (w: string) => (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);

function whereOf(s: Spec, today: string, skip: { year?: boolean; status?: boolean } = {}): { sql: string; args: unknown[] } {
  const Y = today.slice(0, 4), w = ['register = ?', 'deleted = 0'], a: unknown[] = [s.reg];
  const st = "LOWER(TRIM(COALESCE(status,'')))", past = PAST.has(s.reg) ? ` OR substr(${D},1,4) < '${openFrom(s.reg, Y)}'` : '';
  const did = s.reg === 'AUD' || s.reg === 'TRN' ? ' OR actual_date IS NOT NULL' : '';
  const closed = `(${st} IN ${DONE}${did}${past})`;
  if (s.type) { w.push('UPPER(finding_type) = ?'); a.push(s.type); }
  if (s.sub) { w.push('LOWER(sub_category) LIKE ?'); a.push(`%${s.sub}%`); }
  if (s.ext) { w.push('UPPER(TRIM(ext_int)) = ?'); a.push(s.ext); }
  if (s.crit) { w.push('UPPER(criticality) LIKE ?'); a.push(`%${s.crit}%`); }
  if (s.won) { w.push('won = ?'); a.push(s.won); }
  if (!skip.status && s.status) {
    if (s.status === 'open') w.push(`NOT ${closed} AND ${st} <> 'rejected'`);
    else if (s.status === 'closed') w.push(closed + (s.reg === 'RFI' ? '' : ` AND ${st} NOT IN ('cancelled')`));
    else if (s.status === 'overdue') {
      w.push(`NOT ${closed} AND ${st} NOT LIKE '%postponed%'`);
      if (s.reg === 'FND') { w.push(`julianday(?) - julianday(plan_date) > 90`); a.push(today); }
      else if (s.reg === 'AUD' || s.reg === 'TRN') { w.push('plan_date < ? AND actual_date IS NULL'); a.push(today); }
      else { w.push('due_date < ? AND close_date IS NULL'); a.push(today); }
    } else if (s.status === 'conducted' && PAST.has(s.reg)) w.push(closed);
    else { w.push(`${st} = ?`); a.push(s.status); }
  }
  if (!skip.year) {
    if (s.from) { w.push(`${s.byDue ? 'due_date' : D} BETWEEN ? AND ?`); a.push(s.from, s.to); }
    else if (s.years.length) { w.push(`substr(${D},1,4) IN (${s.years.map(() => '?').join(',')})`); a.push(...s.years); }
  }
  const text = `LOWER(${['process', 'client', 'report_no', 'uid', 'sub_category', 'category', 'criticality', ...(TEXT[s.reg] || []).map(J)].map((c) => `COALESCE(${c},'')`).join("||' '||")})`;
  for (const t of s.words) { w.push(`${text} LIKE ?`); a.push(`%${stem(t)}%`); }
  return { sql: w.join(' AND '), args: a };
}

function noun(s: Spec, n: number) {
  const base = s.type ? TYPE[s.type] : NOUN[s.reg], one = n === 1 ? 0 : 1;
  const sub = s.sub && s.reg === 'FND' ? ` from ${s.sub === 'qwa' ? 'QWA' : s.sub === 'surveillance' ? s.sub : `${s.sub}s`}` : '';
  const pre = s.reg === 'CFB' && s.sub ? ({ complaint: ['customer complaint', 'customer complaints'], survey: ['satisfaction survey', 'satisfaction surveys'], appreciation: ['customer appreciation', 'customer appreciations'] } as any)[s.sub][one] : base[one];
  const st = s.status === 'open' && s.reg === 'AUD' ? 'not yet conducted ' : s.status ? `${s.status} ` : '';
  return `${st}${s.crit ? s.crit.toLowerCase() + (s.reg === 'RSK' ? ' ' : '-criticality ') : ''}${s.ext ? s.ext.toLowerCase() + ' ' : ''}${pre}${sub}`;
}
const scope = (s: Spec) => [s.period || (s.years.length > 2 ? `in ${s.years[0]} to ${s.years[s.years.length - 1]}` : s.years.length ? `in ${s.years.join(' and ')}` : 'in all years'), s.won && `for WON ${s.won}`, s.words.length && `matching “${s.words.join(' ')}”`].filter(Boolean).join(' ');

const COLS = (reg: string) => `id, register, uid, won, client, status, report_no, finding_type, process, ext_int, criticality, sub_category, plan_date, actual_date, due_date, close_date, num1, ${J(SHOW[reg])} AS text, ${J('location')} AS loc, ${J('finding_no')} AS fno`;
function toHit(r: any, today: string): Hit {
  r = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'string' && /^\s*(n\/?a|nil|-+)\s*$/i.test(v) ? null : v]));
  const text = String(r.text || '').replace(/\s+/g, ' ').trim(), date = r.plan_date || r.actual_date;
  const past = PAST.has(r.register) && String(date || '') < `${openFrom(r.register, today.slice(0, 4))}-01-01`;
  const title = r.register === 'FND' ? [r.finding_type, r.uid].filter(Boolean).join(' ') + (r.fno && r.fno !== r.uid ? ` · ${r.fno}` : '') : ['CRT', 'AWD', 'WLD', 'WQT'].includes(r.register) ? [text, r.report_no].filter(Boolean).join(' · ') : [r.report_no || r.uid, r.register === 'AUD' ? r.process : ''].filter(Boolean).join(' · ') || text.slice(0, 60) || `Record ${r.id}`;
  const age = r.register === 'FND' && !past && /open/i.test(r.status || '') && r.plan_date ? `open ${Math.max(0, Math.round((Date.parse(today) - Date.parse(r.plan_date)) / 86400000))} days` : past ? (r.register === 'FND' ? 'Closed' : 'Completed') : r.status || (['AUD', 'TRN'].includes(r.register) ? (r.actual_date ? 'Conducted' : 'Planned') : 'no status recorded');
  const due = (r.register === 'CRT' || r.register === 'WQT') && r.due_date ? `expires ${nice(r.due_date)}` : '';
  return { register: r.register, name: REGISTERS.find((x) => x.code === r.register)?.name || r.register, id: r.id, title: title.slice(0, 90), to: `/r/${r.register}?id=${r.id}&year=${String(date || '').slice(0, 4) || 'all'}`,
    sub: [age, nice(date), due, r.ext_int && String(r.ext_int).toLowerCase(), r.won && `WON ${r.won}`, r.client, r.register === 'FND' ? r.process : '', r.loc, ['CRT', 'AWD', 'WLD', 'WQT'].includes(r.register) ? '' : text.slice(0, 150)].filter(Boolean).join(' · ') };
}

function listLink(s: Spec, total: number): Link {
  const p = new URLSearchParams({ year: s.from ? (s.from.slice(0, 4) === s.to.slice(0, 4) ? s.from.slice(0, 4) : 'all') : s.years.length === 1 ? s.years[0] : 'all' });
  if (s.won) p.set('won', s.won);
  if (s.status) p.set('fst', s.status); if (s.type) p.set('ftype', s.type); if (s.ext) p.set('fext', s.ext); if (s.sub) p.set('fsub', s.sub);
  if (s.from) { p.set('ffrom', s.from); p.set('fto', s.to); }
  if (s.words.length === 1) p.set('q', stem(s.words[0]));
  return { label: s.words.length > 1 || s.years.length > 1 ? `Open the ${REGISTERS.find((r) => r.code === s.reg)?.name.replace(/^\d+\s+/, '')}` : `Open ${total === 1 ? 'it' : `all ${N(total)}`} in the register`, to: `/r/${s.reg}?${p}` };
}

const TARGETS: Record<string, number> = { audit_completion: 0.9, ncr_closure: 0.9, repair_rate: 0.015, rfi_rejection: 0.02, training_completion: 0.95, customer_satisfaction: 0.95, nfi_closure: 0.9 };
async function kpis(env: Env, user: SessionUser, s: Spec, today: string): Promise<Exact> {
  const y = s.years[0] || today.slice(0, 4), past = y < today.slice(0, 4), regs = ['AUD', 'FND', 'WRR', 'RFI', 'TRN', 'CFB', 'NFI'].filter((r) => can(user, MODULE_OF_REGISTER[r], 'view'));
  const one = (reg: string, sel: string, more = '') => env.DB.prepare(`SELECT '${reg}' AS reg, ${sel} FROM records WHERE register='${reg}' AND deleted=0 AND substr(${D},1,4) = ? ${more}`).bind(y);
  const done = past ? 'COUNT(*)' : "SUM(LOWER(COALESCE(status,'')) IN ('conducted','completed','closed') OR actual_date IS NOT NULL)";
  const Q: Record<string, D1PreparedStatement> = {
    AUD: one('AUD', `COUNT(*) AS n, ${done} AS a`, `AND plan_date <= '${today}'`), FND: one('FND', `COUNT(*) AS n, ${past ? 'COUNT(*)' : "SUM(LOWER(COALESCE(status,''))='closed')"} AS a`, "AND finding_type='NCR'"),
    WRR: one('WRR', 'SUM(num1) AS n, SUM(num2) AS a'), RFI: one('RFI', "SUM(LOWER(COALESCE(status,''))<>'cancelled') AS n, SUM(LOWER(status)='rejected') AS a"), TRN: one('TRN', `COUNT(*) AS n, ${done} AS a`, `AND plan_date <= '${today}'`),
    CFB: one('CFB', 'COUNT(num1) AS n, AVG(num1) AS a', "AND sub_category='Customer Satisfaction Survey'"), NFI: one('NFI', "COUNT(*) AS n, SUM(status='Closed') AS a"),
  };
  const res = regs.length ? await env.DB.batch(regs.map((r) => Q[r])) : [];
  let tg = TARGETS; try { const v = await env.DB.prepare("SELECT value FROM settings WHERE key='kpi_targets'").first<{ value: string }>(); if (v?.value) tg = { ...tg, ...JSON.parse(v.value) }; } catch { /* defaults */ }
  const DEF: Record<string, [string, string, string, 'max' | 'min']> = { AUD: ['Audit completion', 'audit_completion', 'planned audits due to date', 'max'], FND: ['NCR closure', 'ncr_closure', 'NCRs', 'max'], WRR: ['Weld repair rate', 'repair_rate', 'films', 'min'], RFI: ['RFI rejection', 'rfi_rejection', 'RFIs', 'min'], TRN: ['Training completion', 'training_completion', 'trainings due to date', 'max'], CFB: ['Customer satisfaction', 'customer_satisfaction', 'surveys', 'max'], NFI: ['NFI closure', 'nfi_closure', 'NFIs', 'max'] };
  let ok = 0, bad: string[] = [];
  const lines = regs.map((r, i) => {
    const v: any = res[i].results[0] || {}, [name, k, unit, dir] = DEF[r], t = tg[k], n = Number(v.n) || 0;
    const val = r === 'CFB' ? (n ? (Number(v.a) > 1 ? Number(v.a) / 100 : Number(v.a)) : null) : n ? Number(v.a) / n : null;
    const met = val === null ? null : dir === 'max' ? val >= t : val <= t; if (met) ok++; else if (met === false) bad.push(name);
    const d = dir === 'min' ? 2 : 1;
    return `- **${name}: ${val === null ? 'no data' : (val * 100).toFixed(d) + '%'}** · target ${dir === 'max' ? '≥' : '≤'} ${+(t * 100).toFixed(1)}%${val === null ? '' : ` · ${met ? 'met' : 'not met'} (${N(Math.round(n))} ${unit})`}`;
  });
  const answer = `KPI results against target for ${y}: **${ok} of ${lines.length} met**${bad.length ? `; not met: ${bad.join(', ')}` : ''}.\n\n${lines.join('\n')}`;
  return { answer, links: [{ label: 'Open the Master Dashboard', to: '/app/overview' }], results: [], total: lines.length, analysis: s.analysis, spec: s, facts: answer };
}

async function workOrder(env: Env, user: SessionUser, s: Spec, today: string): Promise<Exact | null> {
  const regs = Object.keys(NOUN).filter((r) => MODULE_OF_REGISTER[r] && can(user, MODULE_OF_REGISTER[r], 'view'));
  if (!regs.length) return null;
  const st = "LOWER(TRIM(COALESCE(status,'')))", in_ = regs.map(() => '?').join(',');
  const open = `NOT (${st} IN ${DONE} OR ${st}='rejected' OR (register IN ('AUD','TRN') AND actual_date IS NOT NULL) OR (register IN ('AUD','TRN') AND substr(${D},1,4) < '${today.slice(0, 4)}') OR (register = 'FND' AND substr(${D},1,4) < '${openFrom('FND', today.slice(0, 4))}'))`;
  const [g, f] = await env.DB.batch([
    env.DB.prepare(`SELECT register, finding_type, COUNT(*) AS n, SUM(${open}) AS o, MAX(client) AS client, SUM(num1) AS films, SUM(num2) AS rej, SUM(${st}='rejected') AS rjc FROM records WHERE won = ? AND deleted = 0 AND register IN (${in_}) GROUP BY register, CASE WHEN register='FND' THEN finding_type END`).bind(s.won, ...regs),
    env.DB.prepare(`SELECT ${COLS('FND')} FROM records WHERE won = ? AND deleted = 0 AND register = 'FND' AND ${open} ORDER BY plan_date DESC LIMIT 30`).bind(s.won),
  ]);
  const rows = g.results as any[];
  if (!rows.length) return { answer: `No record in the registers carries work order **${s.won}**. Check the number, or search for the project name.`, links: [], results: [], total: 0, analysis: false, spec: s, facts: '' };
  const client = rows.find((r) => r.register !== 'NFI' && r.client)?.client, lines: string[] = [];
  const fnd = rows.filter((r) => r.register === 'FND'), sum = (k: string) => fnd.reduce((a, r) => a + (Number(r[k]) || 0), 0);
  if (fnd.length) lines.push(`- **Findings: ${N(sum('n'))}**, ${N(sum('o'))} open (${fnd.map((r) => `${N(r.n)} ${(TYPE[r.finding_type] || [r.finding_type, r.finding_type])[r.n === 1 ? 0 : 1]}`).join(', ')})`);
  for (const r of rows) {
    if (r.register === 'FND') continue;
    if (r.register === 'WRR') lines.push(`- **Weld repair rate: ${pct(r.rej, r.films, 2)}** (${N(+(r.rej || 0).toFixed(1))} of ${N(Math.round(r.films || 0))} films rejected)`);
    else lines.push(`- **${NOUN[r.register][1][0].toUpperCase() + NOUN[r.register][1].slice(1)}: ${N(r.n)}**${['WLD', 'AWD'].includes(r.register) ? '' : `, ${N(r.o)} ${r.register === 'AUD' || r.register === 'TRN' ? 'not yet conducted' : 'open'}`}${r.register === 'RFI' ? `, ${N(r.rjc)} rejected` : ''}`);
  }
  const results = can(user, 'findings', 'view') ? (f.results as any[]).map((r) => toHit(r, today)) : [];
  const answer = `Work order **${s.won}**${client ? ` (${client})` : ''}, all years:\n\n${lines.join('\n')}${results.length ? '\n\nIts open findings are listed below.' : ''}`;
  return { answer, links: [{ label: `Open work order ${s.won}`, to: `/wo/${s.won}` }], results, total: results.length, analysis: s.analysis, spec: s, facts: answer };
}

async function reference(env: Env, user: SessionUser, s: Spec, today: string): Promise<Exact | null> {
  const regs = Object.keys(NOUN).filter((r) => (!s.reg || r === s.reg) && can(user, MODULE_OF_REGISTER[r], 'view') && !['RFI', 'WRR'].includes(r) || r === s.reg && can(user, MODULE_OF_REGISTER[r], 'view'));
  if (!regs.length) return null;
  const like = `%${s.ref}%`;
  const r = await env.DB.prepare(`SELECT ${COLS('FND').replace(J('description') + ' AS text', `COALESCE(${['description', 'subject', 'itp_desc', 'activity', 'project', 'certification', 'winner', 'name'].map(J).join(',')}) AS text`)}, data FROM records WHERE deleted = 0 AND register IN (${regs.map(() => '?').join(',')}) AND (LOWER(uid) LIKE ? OR LOWER(report_no) LIKE ? OR LOWER(${J('finding_no')}) LIKE ?) ORDER BY (LOWER(uid)=? OR LOWER(report_no)=?) DESC, plan_date DESC LIMIT 30`)
    .bind(...regs, like, like, like, s.ref, s.ref).all<any>();
  const rows = r.results;
  if (!rows.length) return null;
  const results = rows.map((x) => toHit(x, today));
  let answer: string;
  if (rows.length === 1) {
    const d = JSON.parse(rows[0].data), h = results[0], f = (label: string, v: unknown) => (v ? `- **${label}:** ${String(v).replace(/\s+/g, ' ').trim().slice(0, 600)}` : '');
    answer = `**${h.title}** (${h.name}): ${h.sub.split(' · ')[0]}.\n\n${[f('Date', nice(rows[0].plan_date || rows[0].actual_date)), f('WON', d.won), f('Client', d.client), f('Process', rows[0].process), f('Location', d.location), f('Raised by', d.raised_by || d.auditor), f('Responsible', d.actionee || d.auditee), f('Description', rows[0].text), f('Correction', d.correction), f('Root cause', d.root_cause), f('Corrective action', d.corrective_action), f('Closed on', nice(rows[0].close_date)), f('Remarks', d.remarks)].filter(Boolean).join('\n')}`;
  } else answer = `**${rows.length}${rows.length === 30 ? '+' : ''} records** carry the reference “${s.ref.toUpperCase()}”.`;
  return { answer, links: [], results, total: rows.length, analysis: s.analysis, spec: s, facts: answer };
}

async function welders(env: Env, s: Spec, today: string): Promise<Exact> {
  const { sql, args } = whereOf({ ...s, status: '' }, today);
  const [t, w] = await env.DB.batch([
    env.DB.prepare(`SELECT SUM(num1) AS f, SUM(num2) AS r, COUNT(DISTINCT report_no) AS w FROM records WHERE ${sql}`).bind(...args),
    env.DB.prepare(`SELECT report_no AS id, MAX(${J('welder_name')}) AS name, SUM(num1) AS f, SUM(num2) AS r FROM records WHERE ${sql} GROUP BY report_no HAVING f >= 10 ORDER BY (r * 1.0 / f) ${s.wrr === 'best' ? 'ASC, f DESC' : 'DESC, f DESC'} LIMIT 10`).bind(...args),
  ]);
  const T: any = t.results[0] || {}, sc = scope(s);
  const head = T.f ? `The weld repair rate ${sc} is **${pct(T.r || 0, T.f, 2)}**: ${N(+(T.r || 0).toFixed(1))} of ${N(Math.round(T.f))} radiographed films rejected (target ≤ 1.5%).` : `No radiographed films are recorded ${sc}.`;
  const rows = (w.results as any[]).filter((r) => s.wrr !== 'worst' && s.wrr !== '' || r.r > 0);
  const list = rows.length ? `\n\n${s.wrr === 'best' ? 'Best performing welders' : 'Highest repair rates'} (at least 10 films):\n${rows.map((r) => `- **${String(r.name || r.id).trim()}** (${r.id}): ${pct(r.r, r.f, 2)}, ${N(+(r.r || 0).toFixed(1))} of ${N(Math.round(r.f))} films`).join('\n')}` : '';
  return { answer: head + list, links: [{ label: 'Open the weld repair dashboard', to: '/app/weld/repair' }, listLink({ ...s, status: '' }, 2)], results: [], total: rows.length, analysis: s.analysis, spec: s, facts: head + list };
}

async function expiringWelders(env: Env, s: Spec, now: string, to: string): Promise<Exact> {
  const { sql, args } = whereOf({ ...s, status: 'valid', from: '', to: '', years: [] }, now);
  const [n, r] = await env.DB.batch<any>([
    env.DB.prepare(`SELECT COUNT(*) AS valid, COUNT(DISTINCT report_no) AS w, SUM(due_date BETWEEN ? AND ?) AS soon, SUM(due_date < ?) AS past FROM records WHERE ${sql}`).bind(now, to, now, ...args),
    env.DB.prepare(`SELECT ${COLS('WQT')} FROM records WHERE ${sql} AND due_date BETWEEN ? AND ? ORDER BY due_date LIMIT 30`).bind(...args, now, to),
  ]);
  const t = n.results[0] || {};
  const answer = `**${N(t.soon || 0)} welder qualifications** expire by ${nice(to)}. ${N(t.valid || 0)} qualifications of ${N(t.w || 0)} welders are marked valid${t.past ? `; ${N(t.past)} of them already have an expiry date in the past, so check their status` : ''}.${t.soon > 30 ? '\n\nThe first 30 are listed below by expiry date.' : ''}`;
  return { answer, links: [{ label: 'Open the qualification matrix', to: '/r/WQT?year=all&fst=valid' }], results: r.results.map((x: any) => toHit(x, now)), total: t.soon || 0, analysis: false, spec: s, facts: answer };
}

/** The exact answer, or null when the question is not one the registers can answer directly. */
export async function exactAnswer(env: Env, user: SessionUser, questions: string[], now = iso(new Date())): Promise<Exact | null> {
  const s = parseTurns(questions, now), Y = now.slice(0, 4);
  if (!s.reg && s.guess) s.reg = 'FND';
  if ((s.kpi && (!s.reg || s.words.length === 0)) || s.overview) return kpis(env, user, s, now);
  if (s.ref) { const r = await reference(env, user, s, now); if (r) return r; }
  if (s.won && !s.reg) return workOrder(env, user, s, now);
  if (!s.reg) return null;
  const module = MODULE_OF_REGISTER[s.reg];
  if (!can(user, module, 'view')) return { answer: `You do not have access to this register. Contact Muhammed Ajmal, QA/QC Coordinator, if you need it.`, links: [], results: [], total: 0, analysis: false, spec: s, facts: '' };
  // The latest year is the default, as on the register pages; a work order is answered over all years.
  if (!s.years.length && !s.from && !s.all && !s.won && !NOYEAR.has(s.reg)) s.years = [Y];
  if (s.reg === 'WRR' && (!s.dim || s.wrr)) return welders(env, s, now);
  const expiring = (s.reg === 'CRT' || s.reg === 'WQT') && /\bexpir(y|ing|es?)\b|renew|\bdue\b|\bvalid (until|till|up to|to)\b/.test(questions[questions.length - 1].toLowerCase());
  // An expiry question means the expiry date, from today on.
  if (expiring) s.byDue = true;
  if (expiring && s.from && s.from < now && s.to >= now) s.from = now;
  if (expiring) { s.words = s.words.filter((w) => !/expir|renew|valid|soon|next/.test(w)); s.status = ''; }

  // Welder qualifications: the ones that still count, expiring within 90 days unless a period is given.
  if (expiring && s.reg === 'WQT') { const lim = iso(new Date(Date.parse(now) + 90 * 86400000)); return expiringWelders(env, s, now, s.from && s.to > now ? s.to : lim); }
  if (s.reg === 'WQT' && s.status === 'active') s.status = 'valid';
  const { sql, args } = whereOf(s, now), all = whereOf(s, now, { status: true });
  const order = expiring ? 'due_date ASC' : s.status === 'overdue' ? `${D} ASC` : `${D} DESC, id DESC`;
  const dims = s.analysis && !s.dim ? ['process', 'location', 'issue', 'cause'].filter((d) => DIMS[d].cols[s.reg]) : s.dim && DIMS[s.dim].cols[s.reg] ? [s.dim] : [];
  const cl = `(LOWER(TRIM(COALESCE(status,''))) IN ${DONE}${s.reg === 'AUD' || s.reg === 'TRN' ? ' OR actual_date IS NOT NULL' : ''}${PAST.has(s.reg) ? ` OR substr(${D},1,4) < '${openFrom(s.reg, Y)}'` : ''})`;
  const res = await env.DB.batch<any>([
    env.DB.prepare(`SELECT COUNT(*) AS n, SUM(num1) AS s1, SUM(num2) AS s2 FROM records WHERE ${sql}`).bind(...args),
    env.DB.prepare(`SELECT ${COLS(s.reg)} FROM records WHERE ${sql} ORDER BY ${order} LIMIT 30`).bind(...args),
    env.DB.prepare(`SELECT UPPER(COALESCE(ext_int,'')) AS e, ${s.reg === 'FND' ? 'finding_type' : s.reg === 'CFB' || s.reg === 'AUD' ? 'sub_category' : "''"} AS t, substr(${D},1,4) AS y, COUNT(*) AS n FROM records WHERE ${sql} GROUP BY 1,2,3`).bind(...args),
    env.DB.prepare(`SELECT CASE WHEN ${PAST.has(s.reg) ? `substr(${D},1,4) < '${openFrom(s.reg, Y)}'` : '0'} THEN '${s.reg === 'FND' ? 'Closed' : 'Completed'}' ELSE COALESCE(NULLIF(TRIM(status),''),'No status') END AS st, COUNT(*) AS n, SUM(${cl}) AS c, SUM(plan_date <= ?) AS due, SUM(${cl} AND plan_date <= ?) AS duec FROM records WHERE ${all.sql} GROUP BY 1 ORDER BY 2 DESC`).bind(now, now, ...all.args),
    ...dims.map((d) => env.DB.prepare(`SELECT ${DIMS[d].cols[s.reg]} AS k, COUNT(*) AS n, SUM(NOT ${cl}) AS o, SUM(finding_type='NCR') AS ncr FROM records WHERE ${sql} GROUP BY 1`).bind(...args)),
  ]);
  let total = Number(res[0].results[0]?.n || 0);
  const hits = res[1].results.map((r) => toHit(r, now)), split = res[2].results, sts = res[3].results, base = sts.reduce((a, r) => a + r.n, 0);
  const sc = scope(s), lines: string[] = [];
  const tally = (k: string) => { const m = new Map<string, number>(); for (const r of split) if (r[k]) m.set(r[k], (m.get(r[k]) || 0) + r.n); return [...m].sort((a, b) => b[1] - a[1]); };

  if (!total) {
    // Nothing in this year: say so, and say where there is something.
    const other = whereOf(s, now, { year: true }), n = s.years.length || s.from ? Number((await env.DB.prepare(`SELECT COUNT(*) AS n FROM records WHERE ${other.sql}`).bind(...other.args).first<any>())?.n || 0) : 0;
    if (s.words.length && !n) return s.analysis || s.words.length ? { answer: '', links: [listLink({ ...s, words: [] }, 2)], results: [], total: 0, analysis: true, spec: s, facts: '' } : null;
    return { answer: `There are **no ${noun(s, 2)}** ${sc}.${n ? ` In all years together there ${n === 1 ? 'is' : 'are'} ${N(n)}.` : base ? ` The register has ${N(base)} ${noun({ ...s, status: '' }, base)} ${sc}.` : ''}`, links: [listLink({ ...s, status: '', all: true }, 2)], results: [], total: 0, analysis: false, spec: s, facts: '' };
  }

  lines.push(`There ${total === 1 ? 'is' : 'are'} **${N(total)} ${noun(s, total)}** ${sc}.`);
  if (expiring) {
    const lim = (n: number) => iso(new Date(Date.parse(now) + n * 86400000)), due = res[1].results.filter((r) => r.due_date);
    const past = due.filter((r) => r.due_date < now).length, soon = due.filter((r) => r.due_date >= now && r.due_date <= lim(180)).length;
    lines[0] = `**${past ? `${past} of the ${total} certificates ${past === 1 ? 'has' : 'have'} expired` : `None of the ${total} certificates has expired`}**; ${soon ? `${soon} expire${soon === 1 ? 's' : ''}` : 'none expires'} within 180 days. They are listed by expiry date.`;
    if (s.from) lines[0] = `**${N(total)} certificate${total === 1 ? '' : 's'}** expire${total === 1 ? 's' : ''} ${sc}, listed by expiry date.`;
  }
  const b: string[] = [];
  if (!s.status && base) {
    if (s.reg === 'FND') { const c = sts.reduce((a, r) => a + r.c, 0); b.push(`- Status: ${N(base - c)} open, ${N(c)} closed (${pct(c, base)} closed)`); }
    else if (sts.length > 1 || sts[0]?.st !== 'No status') b.push(`- Status: ${sts.slice(0, 6).map((r) => `${N(r.n)} ${String(r.st).toLowerCase()}`).join(', ')}`);
  }
  if (s.rate && ['AUD', 'TRN'].includes(s.reg)) { const due = sts.reduce((a, r) => a + (r.due || 0), 0), dn = sts.reduce((a, r) => a + (r.duec || 0), 0); b.push(`- Completion: **${pct(dn, due)}** (${N(dn)} of ${N(due)} planned up to today)`); }
  if (s.reg === 'TRN') { const t: any = res[0].results[0]; if (t?.s1) b.push(`- Participants: ${N(Math.round(t.s1))}${t.s2 >= 1 ? `; training time: ${N(Math.round(t.s2))} hours` : ""}`); }
  if (s.reg === 'RFI' && (s.rate || s.status === 'rejected')) { const g = (x: string) => sts.filter((r) => String(r.st).toLowerCase() === x).reduce((a, r) => a + r.n, 0); b.push(`- Rejection rate: **${pct(g('rejected'), base - g('cancelled'), 2)}** of ${N(base - g('cancelled'))} RFIs, cancelled ones left out (target ≤ 2%)`); }
  if (s.status === 'open' && base > total) b.push(`- That is ${pct(total, base)} of the ${N(base)} ${noun({ ...s, status: '' }, base)} ${sc}`);
  if (!s.type && s.reg === 'FND') b.push(`- Type: ${tally('t').map(([k, n]) => `${N(n)} ${(TYPE[k] || [k, k])[n === 1 ? 0 : 1]}`).join(', ')}`);
  if (['AUD', 'CFB'].includes(s.reg) && !s.sub && tally('t').length > 1) b.push(`- Type: ${tally('t').slice(0, 6).map(([k, n]) => `${N(n)} ${k}`).join(', ')}`);
  if (!s.ext && tally('e').length > 1) b.push(`- Source: ${tally('e').map(([k, n]) => `${N(n)} ${k.toLowerCase()}`).join(', ')}`);
  if (s.reg === 'WQT') { const w = await env.DB.prepare(`SELECT COUNT(DISTINCT report_no) AS w, COUNT(DISTINCT CASE WHEN LOWER(TRIM(COALESCE(status,''))) = 'valid' THEN report_no END) AS v FROM records WHERE ${sql}`).bind(...args).first<any>(); b.unshift(`- Welders: **${N(w?.w || 0)}**${s.status ? '' : `, of whom **${N(w?.v || 0)}** hold a qualification marked valid`}`); }
  const ys = tally('y').sort((a, z) => (a[0] < z[0] ? -1 : 1));
  if (ys.length > 1 && ys.length <= 10 && s.dim !== 'month') b.push(`- By year: ${ys.map(([k, n]) => `${k}: ${N(n)}`).join(', ')}`);
  if (s.status === 'open' && s.reg === 'FND') { const ages = res[1].results.map((r) => (r.plan_date ? Math.round((Date.parse(now) - Date.parse(r.plan_date)) / 86400000) : 0)); if (total <= 30) { const od = ages.filter((x) => x > 90).length; b.push(`- Age: oldest ${Math.max(...ages)} days; ${od} open for more than 90 days`); } }

  const factGroups: string[] = [];
  dims.forEach((d, i) => {
    const m = new Map<string, { k: string; n: number; o: number; ncr: number; top: number }>(); let blank = 0;
    for (const r of res[4 + i].results) {
      const v = String(r.k ?? '').trim(); if (!v || /^(n\/?a|nil|-+|not stated.*|other( \/ unclear)?)$/i.test(v)) { blank += r.n; continue; }
      const c = key(v), x = m.get(c); if (!x) m.set(c, { k: v, n: r.n, o: r.o || 0, ncr: r.ncr || 0, top: r.n }); else { if (r.n > x.top) { x.k = v; x.top = r.n; } x.n += r.n; x.o += r.o || 0; x.ncr += r.ncr || 0; }
    }
    const month = d === 'month', list = [...m.values()].sort((a, z) => (month ? (a.k < z.k ? -1 : 1) : s.least ? a.n - z.n : z.n - a.n));
    if (!list.length) { if (s.dim) factGroups.push(`The ${DIMS[d].label} is not recorded for these records.`); return; }
    const row = (x: (typeof list)[0]) => `- **${month ? `${MON[+x.k.slice(5, 7) - 1]?.slice(0, 3).replace(/^./, (c) => c.toUpperCase())} ${x.k.slice(0, 4)}` : /^\d{7}$/.test(x.k) ? `WON ${x.k}` : x.k}**: ${N(x.n)}${s.reg === 'FND' ? ` (${[!s.type && x.ncr ? `${x.ncr} NCR` : '', !s.status ? `${x.o} open` : ''].filter(Boolean).join(', ')})`.replace(' ()', '') : ''}`;
    const text = `By ${DIMS[d].label}${s.least ? ' (fewest first)' : ''}:\n${list.slice(0, month ? 24 : 10).map(row).join('\n')}${!month && list.length > 10 ? `\n- ${list.length - 10} more with ${N(list.slice(10).reduce((a, x) => a + x.n, 0))} in total` : ''}${blank ? `\n- ${N(blank)} without a usable ${DIMS[d].label}` : ''}`;
    factGroups.push(text);
    if (s.dim && !month) lines[0] = `**${/^\d{7}$/.test(list[0].k) ? 'WON ' : ''}${list[0].k}** has the ${s.least ? 'fewest' : 'most'} ${noun(s, 2)} ${sc}: **${N(list[0].n)} of ${N(total)}** (${pct(list[0].n, total)}).`;
  });
  if (b.length) lines.push(b.join('\n'));
  if (s.dim) lines.push(...factGroups);
  if (s.dim && !dims.length) lines.push(`This register does not record the ${DIMS[s.dim].label}, so it cannot be split that way.`);
  const showList = !s.dim && s.years.length < 2;
  if (showList && total > hits.length) lines.push(`The ${s.status === 'overdue' ? 'oldest' : expiring ? 'first' : 'latest'} ${hits.length} are listed below; the button opens all of them.`);
  const answer = lines.join('\n\n');
  return { answer, links: [listLink(s, total)], results: showList ? hits : [], total, analysis: s.analysis, spec: s, facts: [answer, ...(s.dim ? [] : factGroups)].join('\n\n') };
}
