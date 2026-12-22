// Reading rules of the PC register sync: the same cleaning as the first data load (tools/import/x_*.py),
// plus guards so that an upload only adds real rows and never blanks a website value.
// A register without rules here is never uploaded.
import type { RegisterConfig } from '../../shared/registers';
import { normHeader, rowKey } from '../../shared/logic';
import { cellValue } from '../../src/lib/excel';
import { POSITIONS } from './positions';
import { toIsoDate } from '../../shared/logic';

type Row = Record<string, unknown>;
interface Rules {
  // header (normalised; trailing * = "starts with") → column key, or null = never read this column
  headers: [string, string | null][];
  // false = template, heading, legend or empty row
  keep: (r: Row) => boolean;
  clean?: (r: Row) => void;
  // which other sheets hold older records (default: sheets of an earlier year)
  earlier?: (name: string, current: string) => boolean;
  // true: a key reused from an older sheet is still uploaded, after the older rows, so each matches its own record
  sendOlder?: boolean;
  // read by column position (positions.ts) instead of by heading
  byPlace?: boolean;
  // this field runs over the following rows, which carry nothing else: the lines are joined
  continues?: string;
  // of rows with a repeated key the first is sent (exact copies in the source), instead of none
  firstOfRepeat?: boolean;
  // the row's own number: used instead of the register's key fields, which may still be empty
  matchBy?: 'uid';
}

const text = (v: unknown) => String(v ?? '').trim();
const set = (r: Row, k: string, f: (s: string) => unknown) => {
  if (r[k] === undefined) return;
  const v = f(text(r[k]));
  if (v === null) delete r[k]; else r[k] = v;
};
const upper = (s: string) => s.toUpperCase();
const primary = (s: string) => (upper(s).startsWith('PROJECT') ? 'PROJECT' : upper(s));
const won = (s: string) => s.replace(/\.0$/, '');
const status = (s: string) => ({ closed: 'Closed', open: 'Open', ongoing: 'Ongoing', 'on going': 'Ongoing', cancelled: 'Cancelled', canceled: 'Cancelled' } as Record<string, string>)[s.toLowerCase()] ?? s;
const subCategory = (s: string) => ({ AUDIT: 'Audit', SURVEILLANCE: 'Surveillance', SURVIELLANCE: 'Surveillance', QWA: 'QWA', INSPECTION: 'Inspection' } as Record<string, string>)[upper(s)] ?? s;
const wholeNumber = (s: string) => (s !== '' && isFinite(Number(s)) ? Math.trunc(Number(s)) : null);
const fraction = (r: Row, k: string) => { const v = r[k]; if (typeof v === 'number' && v > 1.5) r[k] = Math.round((v / 100) * 10000) / 10000; };
const common = (r: Row) => { set(r, 'primary', primary); set(r, 'ext_int', upper); set(r, 'won', won); };
const RFI_STATUS: Record<string, string> = { APPROVED: 'Approved', 'APPROVED WITH COMMENTS': 'AWC', 'APPROVED WITH COMMENT': 'AWC', REJECTED: 'Rejected', CANCELLED: 'Cancelled', CANCELED: 'Cancelled', OPEN: 'Open' };
// a welding row counts only when it carries a figure or a defect (as in the first load)
const WELD_FIGURES = ['joints_welded', 'joints_rt', 'films_rt', 'films_rej', 'lm_welded', 'lm_rej', 'repair_length'];

const RULES: Record<string, Rules> = {
  AUD: {
    matchBy: 'uid',
    headers: [['uid', 'uid'], ['unique identification numbers uid', 'uid'], ['primary category', 'primary'], ['sub category', 'sub_category'], ['external internal', 'ext_int'],
      ['won', 'won'], ['client', 'client'], ['plan date of audit', 'plan_date'], ['audit report no', 'report_no'], ['department function process', 'process'], ['project', 'project'],
      ['auditor', 'auditor'], ['auditee', 'auditee'], ['actual date of audit*', 'actual_date'], ['number of ncr', 'ncr_no'], ['status of ncr', 'ncr_status'],
      ['number of observation*', 'obs_no'], ['status of observation', 'obs_status'], ['number of ofi', 'ofi_no'], ['action on ofi', 'ofi_status'], ['remarks', 'remarks'],
      ['month', null], ['actual month', null]],
    keep: (r) => !!(r.plan_date || r.actual_date) && !!(r.process || r.report_no || r.uid),
    clean: (r) => {
      common(r); set(r, 'sub_category', subCategory);
      for (const k of ['ncr_status', 'obs_status', 'ofi_status']) set(r, k, status);
      for (const k of ['ncr_no', 'obs_no', 'ofi_no']) set(r, k, wholeNumber);
      const rem = text(r.remarks).toLowerCase();
      if (rem.includes('cancel')) Object.assign(r, { status: 'Cancelled', status_locked: true });
      else if (rem.includes('postpone')) Object.assign(r, { status: 'Postponed', status_locked: true });
    },
  },
  FND: {
    headers: [['uid', 'uid'], ['uni*', 'uid'], ['primary category', 'primary'], ['sub category', 'sub_category'], ['external internal', 'ext_int'], ['won', 'won'], ['client', 'client'],
      ['issue date', 'issue_date'], ['months', null], ['finding no', 'finding_no'], ['type of finding', 'nature'], ['finding category', 'finding_type'], ['ncr', 'finding_type'],
      ['criticality of finding', 'criticality'], ['report no ref no', 'report_no'], ['raised by', 'raised_by'], ['process area department', 'process'], ['location', 'location'],
      ['recipient*', 'recipient'], ['actionee', 'actionee'], ['description*', 'description'], ['correction*', 'correction'], ['analysis*', 'root_cause'],
      ['corrective action to*', 'corrective_action'], ['corrective action approval date', 'ca_approval_date'], ['current status', 'status'], ['closeout date', 'closeout_date'],
      ['reference no of risk register*', 'risk_ref'], ['associated cost manpower', 'cost_manpower'], ['associated material', 'cost_material'], ['overdue', null],
      ['direct accountable person', 'accountable'], ['remarks', 'remarks'], ['issue category', 'issue_category'], ['issue group', 'issue_group'],
      ['secondary category', 'secondary_category'], ['nature of issue', 'nature_of_issue'], ['root cause theme', 'root_cause_theme']],
    keep: (r) => !!(r.description || r.finding_no || r.report_no),
    clean: (r) => {
      common(r); set(r, 'sub_category', subCategory); set(r, 'status', status);
      set(r, 'criticality', (s) => (s.toLowerCase() === 'n/a' ? null : ({ high: 'High', medium: 'Medium', low: 'Low' } as Record<string, string>)[s.toLowerCase()] ?? s));
      set(r, 'finding_type', (s) => ({ OBS: 'OBSERVATION', OFI: 'AFI' } as Record<string, string>)[upper(s)] ?? upper(s));
      set(r, 'nature', (s) => (upper(s) === 'NEGATIVE' ? 'NEGETIVE' : upper(s)));
    },
  },
  RSK: {
    headers: [['s n', null], ['unique identification numbers uid', 'uid'], ['primary category', 'primary'], ['sub category', null], ['external internal', 'ext_int'], ['won', 'won'],
      ['date of identification', 'id_date'], ['date of identfication', 'id_date'], ['source of risk', 'source'], ['raised by reported by', 'raised_by'], ['report no', 'report_no'],
      ['risk type external internal', null], ['owner of risk*', 'owner'], ['area of risk exist*', 'area'], ['description of risk', 'description'], ['ownership status*', 'ownership'],
      ['risk status*', 'risk_status'], ['risk treatment', 'treatment'], ['risk treatement', 'treatment'], ['cause of risk', 'cause'], ['identified specific impact*', 'impact_desc'],
      ['likelihood l 1 5', 'likelihood'], ['probability', 'likelihood'], ['impact i 1 5', 'impact'], ['impact', 'impact'], ['risk score l i', 'score'], ['risk level procedure', 'level'],
      ['green yellow red', 'level'], ['mitigation measures*', 'mitigation'], ['action by', 'action_by'], ['status open closed alarp', 'status'], ['closeout date', 'close_date'],
      ['date', 'close_date'], ['interested party', 'interested_party'], ['issues', 'issues'], ['need expectations', 'needs'], ['impact internal external', 'impact_ie'],
      ['remarks', 'remarks'], ['remakrs', 'remarks'], ['opportunity if any', 'opportunity'], ['opportunity reference no*', 'opp_ref']],
    keep: (r) => !!r.uid && !!(r.description || r.source),
    clean: (r) => {
      set(r, 'primary', primary); set(r, 'won', won); set(r, 'status', status);
      if (r.raised_by === '[Name]') delete r.raised_by;
      if (typeof r.level === 'number') delete r.level;
      if (r.score === 0) delete r.score;
    },
  },
  OPP: {
    headers: [['s n', null], ['uid', 'uid'], ['primary category', 'primary'], ['sub category', 'sub_category'], ['external internal', 'ext_int'], ['won', 'won'], ['date of identfication', 'id_date'],
      ['source of opportunity', 'source'], ['raised by reported by', 'raised_by'], ['report no', 'report_no'], ['strength opportunities', 'kind'], ['description of opportunity', 'description'],
      ['opportunity treatment', 'treatment'], ['benfits to business*', 'benefit'], ['action on opportunity', 'action'], ['implementation cost', 'cost'], ['implementation duration', 'duration'],
      ['inhouse capability', 'inhouse'], ['green yellow red', 'rag'], ['brief summary of action to be taken', 'summary'], ['action by', 'action_by'], ['status open closed ongoing', 'status'],
      ['date', 'date'], ['interested party', 'interested_party'], ['need expectations', 'needs'], ['remakrs', 'remarks'], ['reference no of opportunity source*', null]],
    keep: (r) => !!r.description,
    clean: (r) => { set(r, 'won', won); set(r, 'status', status); },
  },
  // One row per welder per month; most rows of the sheet are prepared but empty.
  AWD: {
    headers: [['month yyyy mm', 'period'], ['welder name', 'winner'], ['welder id', 'welder_id'], ['emp no', 'emp_no'], ['work order', 'won'], ['project site', 'site'], ['welder category', 'craft'],
      ['nominator*', 'nominator'], ['productivity*', 'productivity'], ['quality*', 'quality'], ['safety behaviour*', 'safety'], ['total*', 'total'], ['status', 'status'], ['month year selected', 'criteria']],
    keep: (r) => !!r.winner && !!r.period,
    clean: (r) => {
      set(r, 'won', won); set(r, 'emp_no', (s) => s);
      set(r, 'criteria', (s) => `Selected for ${s.slice(0, 7)}`);
      const month = text(r.period).slice(0, 7);
      Object.assign(r, { award: 'Welder of the Month', period: month });
      if (/^\d{4}-\d\d$/.test(month)) r.date = `${month}-01`;
    },
  },
  LLR: {
    headers: [['s n', null], ['unique identification numbers uid', 'uid'], ['primary category', 'primary'], ['sub category', 'category'], ['external internal', 'ext_int'], ['won', 'won'],
      ['source of ll', 'source_type'], ['report no of source*', 'source'], ['date of identfication', 'date'], ['raised by reported by designation', 'designation'],
      ['raised by reported by name', 'raised_by'], ['need improvement worked well', 'll_type'], ['discipline*', 'discipline'], ['project contract no*', 'project_no'],
      ['ll brief description', 'description'], ['issue situation*', 'situation'], ['suggested corrective*', 'action'], ['primary function responsibility*', 'owner'],
      ['safety impact', 'impact_safety'], ['cost impact', 'impact_cost'], ['quality impact', 'impact_quality'], ['schedule impact', 'impact_schedule'], ['green yellow red', 'rag'],
      ['status open closed ongoing', 'status'], ['date', 'close_date'], ['interested party', 'interested_party'], ['issues', 'issues'], ['need expectations', 'needs'],
      ['impact internal external', 'impact'], ['remakrs', 'remarks'], ['reference no of risk*', 'risk_ref']],
    keep: (r) => !!r.description,
    clean: (r) => {
      set(r, 'won', won); set(r, 'status', status); set(r, 'ext_int', upper);
      set(r, 'll_type', (s) => (s.toLowerCase().includes('worked') ? 'Worked Well' : 'Need Improvement'));
      if (r.discipline !== undefined) r.process = r.discipline;
    },
  },
  CFB: {
    headers: [['s n', null], ['unique identification numbers uid', 'uid'], ['primary category', 'primary'], ['sub category', 'sub_category'], ['external internal', 'ext_int'], ['wo', 'won'], ['won', 'won'],
      ['date of identfication', 'id_date'], ['raised by client', 'client'], ['report no', 'report_no'], ['process area department', 'process'], ['discipline*', 'process'],
      ['project contract no*', 'contract'], ['complaint brief description', 'description'], ['issue situation*', 'root_cause'], ['suggested corrective*', 'action'],
      ['primary function responsibility*', 'responsibility'], ['learning recommendation', 'learning'], ['safety impact', 'impact_safety'], ['cost impact', 'impact_cost'],
      ['quality impact', 'impact_quality'], ['schedule impact', 'impact_schedule'], ['green yellow red', 'rag'], ['status open closed ongoing', 'status'], ['date', 'close_date'],
      ['interested party', 'interested_party'], ['issues', 'issues'], ['need expectations', 'needs'], ['impact internal external', 'impact'], ['remakrs', 'remarks'], ['score', 'score'],
      ['reference no of ncr*', 'ref']],
    keep: (r) => !!r.id_date && !!(r.sub_category || r.description),
    clean: (r) => {
      common(r); set(r, 'status', status); fraction(r, 'score');
      if (text(r.rag).startsWith('#')) delete r.rag;
    },
  },
  TRN: {
    headers: [['sr no', 'sr_no'], ['uid', 'uid'], ['unique identification numbers uid', 'uid'], ['primary category', 'primary'], ['sub category', 'sub_category'], ['external internal', 'ext_int'], ['won', 'won'],
      ['training plan document no project', 'plan_doc'], ['training planned date', 'plan_date'], ['reason purpose of training', 'reason'], ['process area department', 'process'],
      ['department process', 'process'], ['subject on awareness session', 'subject'], ['training location', 'location'], ['training actual date', 'actual_date'],
      ['conducted by', 'conducted_by'], ['total no participants', 'participants'], ['assessment', 'evaluation'], ['attendance', 'attendance'],
      ['observation ncr no referance closeout', 'finding_ref'], ['training feedback', 'feedback_pct'], ['remarks', 'remarks'], ['training date', 'actual_date']],
    keep: (r) => !!r.subject && !!(r.plan_date || r.actual_date),
    clean: (r) => {
      common(r); set(r, 'participants', wholeNumber); fraction(r, 'feedback_pct');
      if (r.actual_date) r.status = 'Conducted';
    },
  },
  NFI: {
    headers: [['sl no', 'sl_no'], ['po number', 'po_no'], ['won', 'won'], ['subcontractor nfi received date', 'nfi_received'], ['subcontractor nfi no', 'nfi_no'], ['itp number', 'itp_no'],
      ['itp activity no', 'itp_activity'], ['itp activity description', 'itp_desc'], ['trags tpi inspection intervention*', 'trags_int'], ['required date of inspection', 'required_date'],
      ['location of inspection', 'location'], ['generate inspection request serial number', 'ir_no'], ['tpi approval status*', 'tpi_approval'], ['name of tpi agnecy company', 'tpi_agency'],
      ['name of inspector', 'inspector'], ['cv status*', 'cv_status'], ['tpi agency p o', 'tpi_po'], ['nfi inspection planned*', 'planned'], ['client tpi inspection intervention*', 'client_int'],
      ['client is notifed*', 'client_notified'], ['actual date of inspection', 'actual_date'], ['tpi inspection status*', 'tpi_status'], ['tpi flash report status*', 'flash_status'],
      ['tpi inspection report recived on date', 'report_received'], ['tpi inspection report no', 'tpi_report_no'], ['tpi inspection result*', 'result'], ['comments punch*', 'comments'],
      ['status of comments for the inspection', 'comment_status'], ['tpi final report no irn no', 'irn_no'], ['manufacturer report and tpi report*', 'reviewed_by'],
      ['nfi status*', 'status'], ['number of tpi man days', 'man_days'], ['inspector s performance', null], ['prefered for future inspections', 'preferred'], ['tpi booked order value', 'order_value'], ['remakrs', 'remarks']],
    keep: (r) => !!r.nfi_no,
    clean: (r) => { set(r, 'won', won); set(r, 'status', status); },
  },
  // The sheet's CLIENT and TRAGS columns are intervention codes; the client name is managed on the website.
  RFI: {
    headers: [['sn', null], ['unique identification numbers uid', 'uid'], ['primary category', 'primary'], ['sub category', 'sub_category'], ['external internal', 'ext_int'], ['won', 'won'],
      ['custodian', 'inspector'], ['location', 'location'], ['contractno', 'contract_no'], ['discipline', 'discipline'], ['rfino', 'rfi_no'], ['rfi date', 'rfi_date'], ['description', 'activity'],
      ['inspection date', 'inspection_date'], ['client', 'client_int'], ['trags', 'trags_int'], ['status code', 'status'], ['remaning rfi', 'remaining'], ['itr no', 'itr_no'],
      ['investigation report*', 'investigation_ref'], ['remarks', 'remarks'], ['project no', 'project_no']],
    keep: (r) => !!r.rfi_no,
    clean: (r) => {
      common(r);
      // as in the first load, an RFI without a status code is Open
      if (r.status === undefined) { r.status = 'Open'; return; }
      const raw = text(r.status), known = RFI_STATUS[upper(raw)];
      r.status = known ?? 'Open';
      if (!known) r.status_note = raw;
    },
    earlier: (name, current) => name === 'Roads' || isEarlierSheet(name, current),
  },
  // Weeks and welders repeat from year to year, so older rows are sent along with a reused key.
  WRR: {
    headers: [['s n', null], ['unique identification numbers uid', 'uid'], ['primary category', null], ['sub category', null], ['external internal', null], ['data input date', 'input_date'],
      ['week*', 'week'], ['emp no', 'emp_no'], ['welder type', 'welder_type'], ['name', 'welder_name'], ['welder no', 'welder_id'], ['no of joints', 'joints_welded'], ['inch dia', 'inch_dia'],
      ['no of joints rt carried out', 'joints_rt'], ['no of joints rt acc', 'joints_acc'], ['of joints accepted', null], ['no of films rt d', 'films_rt'], ['no of films rejected', 'films_rej'],
      ['repair rate*', null], ['circumference mm', 'circumference'], ['repair length mm', 'repair_length'], ['rejection linear', null], ['linear meter welded', 'lm_welded'],
      ['ndt rejected mtr', 'lm_rej'], ['won', 'won'], ['qc name', 'qc'], ['site', 'site'], ['hr allocation', 'hr_allocation'], ['defect type', 'defect_type'], ['size of defect*', 'defect_size'], ['remarks', 'remarks']],
    keep: (r) => !!(r.welder_id || r.welder_name) && !!r.week
      && (!!r.defect_type || WELD_FIGURES.some((k) => typeof r[k] === 'number' && (r[k] as number) > 0)),
    clean: (r) => {
      set(r, 'won', won);
      const uid = r.uid;
      if (typeof uid === 'string' && uid.length === 10 && uid[4] === '-') delete r.uid;
    },
    sendOlder: true,
  },
  // Certificate tracker: real rows have a number in the first column. Family and the public-page flag are
  // managed on the website and never sent.
  CRT: {
    headers: [['', 'sn'], ['certification standard', 'certification'], ['certifying body', 'body'], ['certificate no', 'cert_no'], ['site facility', 'site'], ['scope summary', 'scope'],
      ['issue date', 'issue_date'], ['expiry date', 'expiry_date'], ['days to expiry', null], ['status', 'status'], ['next surveillance due', 'next_surveillance'], ['recertification due', 'recert_due'],
      ['cert cost qar', 'cert_cost'], ['other costs qar', 'other_cost'], ['total cost qar', 'total_cost']],
    keep: (r) => typeof r.sn === 'number' && !!r.certification,
    clean: (r) => { delete r.sn; },
  },
  // Registers added on 22-Dec-2026, read by column position.
  WQT: {
    headers: [], byPlace: true, firstOfRepeat: true,
    keep: (r) => !!(r.welder_id && r.wps && r.name) && text(r.welder_id).toUpperCase() !== 'PREPARED BY',
    clean: (r) => { set(r, 'won', won); for (const k of ['emp_no', 'wps', 'wqt_no', 'welder_id', 'position', 'process', 'od']) set(r, k, (s) => s.replace(/\s+/g, ' ')); set(r, 'status', (s) => (upper(s).startsWith('CANCEL') ? 'CANCEL' : upper(s))); dates(r, ['qual_date', 'expiry', 'noc_expiry']); },
  },
  POR: {
    headers: [], byPlace: true, firstOfRepeat: true,
    keep: (r) => !!r.po_no,
    clean: (r) => { set(r, 'won', won); dates(r, ['review_date']); set(r, 'status', (s) => ({ signed: 'Signed', 'not signed': 'Not signed', cancelled: 'Cancelled' } as Record<string, string>)[s.toLowerCase()] ?? s); },
  },
  DOS: {
    headers: [], byPlace: true, firstOfRepeat: true,
    keep: (r) => !!(r.won && r.title),
    clean: (r) => { set(r, 'won', won); dates(r, ['report_date', 'start_date', 'end_date', 'due_date']); },
  },
  CAI: { headers: [], byPlace: true, continues: 'action', keep: (r) => !!(r.report_ref && r.action), clean: (r) => { set(r, 'status', upper); dates(r, ['date']); } },
  KPR: { headers: [], byPlace: true, keep: (r) => !!(r.uid && r.custodian), clean: (r) => { set(r, 'won', won); set(r, 'ext_int', upper); set(r, 'primary', primary); dates(r, ['date']); } },
  SIN: { headers: [], byPlace: true, keep: (r) => !!(r.si_no && r.title), clean: (r) => { set(r, 'rev', (s) => s); dates(r, ['issue_date', 'received_date', 'due_date', 'submitted_date', 'accepted_date']); } },
  SIP: {
    headers: [], byPlace: true,
    keep: (r) => !!(r.uid && (r.item || r.product)),
    clean: (r) => { set(r, 'won', won); set(r, 'criticality', (s) => s.replace(/^CR\s+/, 'CR')); set(r, 'level', (s) => s.replace(/^QIL\s+/, 'QIL')); dates(r, ['po_forecast', 'po_released', 'required_date', 'delivery_date', 'mr_forecast', 'mr_actual', 'delivered_date']); },
  },
};

// A date column keeps only real dates; anything else written there ("TBA") is left out.
function dates(r: Row, keys: string[]) { for (const k of keys) set(r, k, (s) => toIsoDate(s)); }
/** Audit Plan rows are recognised by UID: a planned audit has no report number yet. */
export const syncKey = (cfg: RegisterConfig): RegisterConfig => (RULES[cfg.code]?.matchBy ? { ...cfg, keyFields: ['uid'] } : cfg);
export const matchBy = (code: string) => (RULES[code]?.matchBy ? 'uid-first' : 'key');
export const readByPlace = (code: string) => !!RULES[code]?.byPlace;
export const placeOf = (code: string) => POSITIONS[code];

export const hasReadingRules = (code: string) => code in RULES;

export const sendsOlderRows = (code: string) => !!RULES[code].sendOlder;
export const earlierSheet = (code: string, name: string, current: string) => (RULES[code].earlier ?? isEarlierSheet)(name, current);

// Rows of an older sheet that the first load stored, cleaned the same way.
export function earlierRows(code: string, cfg: RegisterConfig, raw: Row[]): Row[] {
  const out: Row[] = [];
  for (const x of raw) {
    const r = tidy(x);
    if (!RULES[code].keep(r)) continue;
    RULES[code].clean?.(r);
    if (rowKey(cfg, r).replace(/\|/g, '')) out.push(r);
  }
  return out;
}

// Batches of at most `size` rows. The website matches repeated keys within one batch only, so rows that
// share a key (and sit next to each other) are never split.
export function chunkRows(cfg: RegisterConfig, rows: Row[], size: number): Row[][] {
  const chunks: Row[][] = [];
  let cur: Row[] = [];
  for (let i = 0; i < rows.length;) {
    let j = i + 1;
    while (j < rows.length && rowKey(cfg, rows[j]) === rowKey(cfg, rows[i])) j++;
    if (cur.length && cur.length + (j - i) > size) { chunks.push(cur); cur = []; }
    cur.push(...rows.slice(i, j));
    i = j;
  }
  if (cur.length) chunks.push(cur);
  return chunks;
}

export function mapSyncHeaders(cfg: RegisterConfig, headers: string[]): (string | null)[] {
  if (readByPlace(cfg.code)) {
    const at = (L: string) => [...L].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
    const out: (string | null)[] = [];
    for (const [L, key] of Object.entries(POSITIONS[cfg.code].cols)) { while (out.length < at(L)) out.push(null); out[at(L)] = key; }
    // The headings must still be the known ones: a moved column would fill the wrong fields.
    const known = new Map(cfg.columns.map((c) => [c.key, normHeader(c.label)]));
    const same = out.filter((k, i) => { const h = normHeader(headers[i] || ''), w = k ? known.get(k) || '' : ''; return k && h && (h === w || h.startsWith(w) || w.startsWith(h) || w.endsWith(h)); }).length;
    if (same < out.filter(Boolean).length * 0.75) throw new Error(`the columns of this workbook have moved (${same} of ${out.filter(Boolean).length} headings as expected)`);
    return out;
  }
  const used = new Set<string>();
  return headers.map((h) => {
    const n = normHeader(h);
    for (const [pattern, key] of RULES[cfg.code].headers) {
      if (key && used.has(key)) continue;
      const hit = pattern.endsWith('*') ? n.startsWith(pattern.slice(0, -1)) : n === pattern;
      if (!hit) continue;
      if (key) used.add(key);
      return key;
    }
    return null;
  });
}

const PLACEHOLDER = /^(|-|--|—|–|null)$/i;
const EXCEL_ERROR = /^#(REF|N\/A|VALUE|DIV|NAME)/;

// Blank cells are left out of the row altogether: the website then keeps the value it has.
function tidy(raw: Row): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v === null || v === undefined) continue;
    if (typeof v === 'string') {
      const s = v.replace(/_x000D_/g, '').replace(/\r\n/g, '\n').trim();
      if (!PLACEHOLDER.test(s) && !EXCEL_ERROR.test(s)) out[k] = s;
    } else if (typeof v === 'number') {
      if (isFinite(v)) out[k] = Number.isInteger(v) ? v : Math.round(v * 1e6) / 1e6;
    } else out[k] = v;
  }
  return out;
}

// Same reading as readRows in src/lib/excel.ts, but only cells that exist are touched: some registers carry
// formatting over a very large empty range, and creating those cells runs out of memory.
export const continuesIn = (code: string) => RULES[code]?.continues;
export function readSheet(wb: any, sheet: string, headerRow: number, mapping: (string | null)[], continues?: string): Row[] {
  const rows: Row[] = [];
  wb.getWorksheet(sheet).eachRow({ includeEmpty: false }, (row: any, n: number) => {
    if (n <= headerRow) return;
    const rec: Row = {};
    let filled = 0;
    mapping.forEach((key, i) => {
      if (!key) return;
      let v = cellValue(row.findCell(i + 1)?.value);
      if (v instanceof Date) v = isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
      if (typeof v === 'string' && !v.trim()) v = null;
      if (v !== null && v !== undefined) filled++;
      rec[key] = v;
    });
    const last = rows[rows.length - 1];
    // The other cells of a multi-line entry are merged, so they repeat; or empty.
    if (continues && last && rec[continues] && Object.keys(rec).every((k) => k === continues || rec[k] === null || rec[k] === last[k])) last[continues] = `${last[continues] ?? ''}\n${String(rec[continues]).trim()}`.trim();
    else if (filled >= 2) rows.push(rec);
  });
  return rows;
}

// True for a sheet of an earlier year than the sheet being synced ("Data-2025" beside "Data-2026").
// Scratch sheets without a year are ignored.
export function isEarlierSheet(name: string, current: string): boolean {
  const year = (s: string) => Number(s.match(/(?:19|20)\d{2}/)?.[0] ?? NaN);
  const y = year(name), c = year(current);
  return !isNaN(y) && (isNaN(c) || y < c);
}

// Keys found on an earlier sheet of the same workbook.
export function keysOf(code: string, cfg: RegisterConfig, raw: Row[]): Set<string> {
  const keys = new Set<string>();
  for (const x of raw) {
    const r = tidy(x);
    RULES[code].clean?.(r);
    const key = rowKey(cfg, r);
    if (key.replace(/\|/g, '')) keys.add(key);
  }
  return keys;
}

// The first data load took these finding fields from "Finding Register - 5 YEAR" (see tools/import/x_fnd.py).
// Doing the same keeps an upload from undoing them.
const OVERLAY_FIELDS = ['issue_category', 'issue_group', 'secondary_category', 'nature_of_issue', 'root_cause_theme', 'client', 'process', 'location', 'raised_by'];
export function overlayFindings(rows: Row[], overlay: Row[]) {
  const key = (r: Row) => `${text(r.uid)}|${normHeader(String(r.finding_no ?? ''))}|${r.issue_date ?? ''}`;
  const byKey = new Map<string, Row[]>();
  for (const o of overlay) { const l = byKey.get(key(o)); if (l) l.push(o); else byKey.set(key(o), [o]); }
  for (const r of rows) {
    const list = byKey.get(key(r));
    if (!list) continue;
    const o = tidy(list.length > 1 ? list.shift()! : list[0]);
    for (const f of OVERLAY_FIELDS) if (o[f]) r[f] = o[f];
  }
}

// A field corrected on the website: not sent while the Excel cell still holds the old value.
export interface Keep { register: string; key: string; field: string; excelValue: string }

export interface Prepared { rows: Row[]; skipped: { notData: number; noKey: number; olderKey: number; repeatedKey: number }; repeatedKeys: string[] }

export function prepareRows(code: string, cfg: RegisterConfig, raw: Row[], opts: { olderKeys?: Set<string>; olderRows?: Row[]; keep?: Keep[] } = {}): Prepared {
  const rules = RULES[code];
  const skipped = { notData: 0, noKey: 0, olderKey: 0, repeatedKey: 0 };
  const keyed: { r: Row; key: string }[] = [];
  for (const x of raw) {
    const r = tidy(x);
    if (!rules.keep(r)) { skipped.notData++; continue; }
    rules.clean?.(r);
    const key = rowKey(cfg, r);
    // Without a key the website cannot recognise the row and would add it again on every upload.
    if (key.split('|').every((p) => !p || /^n\/?a$/i.test(p))) { skipped.noKey++; continue; }
    // The website matches a key to its oldest record, so a reused key would overwrite an earlier year.
    if (opts.olderKeys?.has(key)) { skipped.olderKey++; continue; }
    for (const k of opts.keep ?? []) if (k.register === code && k.key === key && String(r[k.field] ?? '') === k.excelValue) delete r[k.field];
    keyed.push({ r, key });
  }
  const count = new Map<string, number>();
  for (const { key } of keyed) count.set(key, (count.get(key) || 0) + 1);
  // A repeated key cannot be matched to the right website record, so none of those rows is sent.
  const sent = new Set<string>();
  const single = keyed.filter(({ key }) => count.get(key) === 1 || (rules.firstOfRepeat && !sent.has(key) && sent.add(key)));
  skipped.repeatedKey = keyed.length - single.length;
  // Older rows with the same key go first, oldest first: the website holds them in that order.
  const older = new Map<string, Row[]>();
  for (const r of opts.olderRows ?? []) { const k = rowKey(cfg, r); const l = older.get(k); if (l) l.push(r); else older.set(k, [r]); }
  const dateKey = cfg.columns.find((c) => c.role === 'actual_date')?.key ?? '';
  const rows = single.flatMap(({ r, key }) => [...(older.get(key) ?? []).sort((a, b) => String(a[dateKey] ?? '').localeCompare(String(b[dateKey] ?? ''))), r]);
  return { rows, skipped, repeatedKeys: [...count].filter(([, n]) => n > 1).map(([k]) => k) };
}
