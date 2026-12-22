// Conditions and expressions over the table records that several pages share, so that they can never differ between pages.

/** The number people use for a record. */
export const RECORD_NO = (a = '') => { const p = a ? `${a}.` : ''; return `CASE ${p}register WHEN 'FND' THEN json_extract(${p}data,'$.finding_no') WHEN 'TRN' THEN ${p}uid WHEN 'RSK' THEN ${p}uid WHEN 'OPP' THEN ${p}uid WHEN 'LLR' THEN ${p}uid WHEN 'KPR' THEN ${p}uid ELSE COALESCE(${p}report_no, ${p}uid) END`; };
/** One line that says what the record is about. */
export const RECORD_TEXT = (a = '') => { const p = a ? `${a}.` : ''; return `CASE WHEN ${p}register = 'AUD' THEN TRIM(COALESCE(${p}sub_category,'') || ', ' || COALESCE(${p}process,''), ', ') ELSE SUBSTR(COALESCE(${['description', 'subject', 'title', 'name', 'action', 'change', 'certification', 'agenda'].map((k) => `json_extract(${p}data,'$.${k}')`).join(', ')}, ${p}process, ''), 1, 240) END`; };
