// Conditions and expressions over the table records that several pages share, so that they can never differ between pages.

/** "OBS-1" alone says nothing outside its report, so the report number stands before it unless it is part of it. */
const FINDING_NO = (p: string) => { const f = `TRIM(json_extract(${p}data,'$.finding_no'))`; return `CASE WHEN COALESCE(${p}report_no,'') = '' OR INSTR(${f}, ${p}report_no) > 0 THEN ${f} ELSE ${p}report_no || COALESCE(' / ' || ${f}, '') END`; };
/** The number people use for a record. */
export const RECORD_NO = (a = '') => { const p = a ? `${a}.` : ''; return `CASE ${p}register WHEN 'FND' THEN ${FINDING_NO(p)} WHEN 'TRN' THEN ${p}uid WHEN 'RSK' THEN ${p}uid WHEN 'OPP' THEN ${p}uid WHEN 'LLR' THEN ${p}uid WHEN 'KPR' THEN ${p}uid ELSE COALESCE(${p}report_no, ${p}uid) END`; };
/** One line that says what the record is about. */
export const RECORD_TEXT = (a = '') => { const p = a ? `${a}.` : ''; return `CASE WHEN ${p}register = 'AUD' THEN TRIM(COALESCE(${p}sub_category,'') || ', ' || COALESCE(${p}process,''), ', ') ELSE SUBSTR(COALESCE(${['description', 'subject', 'title', 'name', 'action', 'change', 'certification', 'agenda'].map((k) => `json_extract(${p}data,'$.${k}')`).join(', ')}, ${p}process, ''), 1, 240) END`; };

/** Finished years: records up to 2025 count as completed or closed, whatever their status says (decided by the user).
 *  Findings from this day on stay open until they are closed, also after the turn of the year (22-Dec-2026). */
export const FINISHED_BEFORE = '2026-01-01';
/** Audits and trainings of any year before the current one count as completed. The day is the day in Qatar. */
export const PAST = "(plan_date IS NOT NULL AND plan_date < strftime('%Y','now','+3 hours') || '-01-01')";
export const FINISHED = `(plan_date IS NOT NULL AND plan_date < '${FINISHED_BEFORE}')`;
export const DONE = `(actual_date IS NOT NULL OR ${PAST})`;
export const CLOSED = `(LOWER(COALESCE(status,'')) IN ('closed','cancelled') OR ${FINISHED})`;
/** Actions, events and other lists: judged by the status only. */
export const ENDED = "(LOWER(TRIM(COALESCE(status,''))) IN ('closed','cancelled','completed','done','verified','implemented','conducted','approved','awc','minutes issued','held'))";

/** A typed date counts only in the form YYYY-MM-DD; any other text gives NULL and is never due. */
export const REAL_DATE = (x: string) => `CASE WHEN ${x} GLOB '[12][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]*' THEN date(substr(${x},1,10)) END`;
/** Days a finding may stay open. Stage 4 replaces it with the times of QSP-07 and QSP-21. */
export const FINDING_DAYS = 90;
/** Due date of a finding: 90 days after its issue, or its corrective action target when that is earlier. An AFI has none. */
export const FINDING_DUE = (() => { const a = `date(plan_date,'+${FINDING_DAYS} day')`, b = REAL_DATE("json_extract(data,'$.ca_target')"); return `CASE WHEN UPPER(COALESCE(finding_type,'')) <> 'AFI' THEN MIN(COALESCE(${a}, ${b}), COALESCE(${b}, ${a})) END`; })();
// Work that is still to be done. Home and Tasks use the same four conditions; "overdue" is always: due date before today.
export const AUDIT_OPEN = `register='AUD' AND deleted=0 AND NOT ${DONE} AND LOWER(COALESCE(status,'')) NOT IN ('cancelled','postponed')`;
export const FINDING_OPEN = `register='FND' AND deleted=0 AND NOT ${CLOSED}`;
export const TRAINING_OPEN = `register='TRN' AND deleted=0 AND NOT ${DONE} AND LOWER(COALESCE(status,'')) NOT IN ('cancelled')`;
export const ACTION_OPEN = `register='MRA' AND deleted=0 AND NOT ${ENDED}`;
