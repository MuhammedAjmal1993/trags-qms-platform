// Export in the format of the TRAGS Excel register itself. The template (titles, logo, slicers, widths, styles, table)
// is the register's own sheet without its data rows, made by tools/templates/build.cjs; this file fills in the rows.
import { strFromU8, strToU8, unzipSync, zip, type Zippable } from 'fflate';
import type { RegisterConfig } from '../../shared/registers';
import { computeColumn, toIsoDate } from '../../shared/logic';

type Col = { c: string; k: string; s: number; d: 0 | 1; p: 0 | 1 };
type Meta = { code: string; name: string; sheet: string; hr: number; last: string; ht: number | null; tops: Record<string, string>; cols: Col[]; tail1: string; tail2: string; links: string; table?: string; filter?: 1 };
type Data = Record<string, any>;

/** Registers with a template of their own workbook. */
export const EXACT = new Set(['AUD', 'FND', 'RSK', 'OPP', 'LLR', 'CFB', 'WRR', 'RFI', 'TRN', 'NFI', 'CRT', 'AWD', 'WQT', 'SIP', 'POR', 'DOS', 'CAI', 'KPR', 'SIN']);
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// Characters Excel does not accept in a cell are left out.
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const serial = (iso: string) => Math.round((Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 86400000);
const short = (iso: string) => `${+iso.slice(8, 10)}-${MON[+iso.slice(5, 7) - 1].slice(0, 3)}-${iso.slice(2, 4)}`;
const isIso = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])/.test(v);

/** Satisfaction survey scores are stored as "Heading: score; …" and go back under the matching heading of the sheet. */
function rating(d: Data, words: string) {
  const hit = String(d.ratings || '').split(';').map((x) => x.split(':')).find(([h, v]) => v && h.trim().toLowerCase().startsWith(words.toLowerCase()));
  return hit ? (isNaN(+hit[1]) ? hit[1].trim() : +hit[1]) : null;
}
function valueOf(key: string, d: Data, i: number, cfg: RegisterConfig): unknown {
  if (!key) return null;
  if (key === '#') return i + 1;
  if (key[0] === '=') return key.slice(1);
  if (key[0] === '?') return rating(d, key.slice(1));
  if (key.startsWith('~MMMM:')) { const iso = toIsoDate(d[key.slice(6)]); return iso ? MON[+iso.slice(5, 7) - 1] : null; }
  if (key.startsWith('!days:')) { const iso = toIsoDate(d[key.slice(6)]); return iso ? serial(iso) - serial(new Date().toISOString()) : null; }
  const col = cfg.columns.find((c) => c.key === key);
  const own = d[key];
  if (own !== undefined && own !== null && own !== '') return own;
  return col?.type === 'computed' ? computeColumn(col, d) : null;
}
const closed = (d: Data) => /closed|cancel/i.test(String(d.status || ''));
function topValue(rule: string, rows: Data[]) {
  const [r, k] = rule.split(':'), n = rows.length;
  if (r === 'n') return n;
  const done = k === 'closeout' || r === 'closed' ? rows.filter(closed).length : rows.filter((d) => d[k]).length;
  return r === 'rest' ? n - done : done;
}

export async function exactWorkbook(tpl: Uint8Array, cfg: RegisterConfig, rows: Data[], period: string): Promise<Blob> {
  const z = unzipSync(tpl), text = (n: string) => strFromU8(z[n]);
  const M: Meta = JSON.parse(text('meta.json'));
  const end = M.hr + Math.max(1, rows.length), links: string[] = [], rels: string[] = [], out: string[] = [];
  const ref: Record<string, unknown> = {};
  rows.forEach((d, i) => {
    const r = M.hr + 1 + i; let s = `<row r="${r}"${M.ht ? ` ht="${M.ht}" customHeight="1"` : ''}>`;
    for (const c of M.cols) {
      let v = valueOf(c.k, d, i, cfg);
      const at = `<c r="${c.c}${r}"${c.s ? ` s="${c.s}"` : ''}`;
      if (c.d && typeof v === 'string' && /^\d{4}-\d{2}$/.test(v)) v = `${v}-01`;
      if (v === null || v === undefined || v === '') { s += `${at}/>`; continue; }
      if (isIso(v)) { s += c.d ? `${at}><v>${serial(v)}</v></c>` : `${at} t="inlineStr"><is><t>${short(v)}</t></is></c>`; continue; }
      const num = typeof v === 'number' ? v : (c.k === 'won' || c.k === 'emp_no') && /^[1-9]\d{0,14}$/.test(String(v)) ? Number(v) : null;
      if (num !== null && isFinite(num)) s += `${at}><v>${num}</v></c>`;
      else s += `${at} t="inlineStr"><is><t xml:space="preserve">${esc(String(v)).slice(0, 32000)}</t></is></c>`;
      if (c.k === 'uid' && cfg.uncPath) {
        const iso = toIsoDate(d[cfg.columns.find((q) => q.role === 'plan_date')?.key || '']), year = iso ? iso.slice(0, 4) : `20${String(v).slice(-2)}`;
        const path = cfg.uncPath.replace('{YYYY}', year).replace('{UID}', String(v));
        let id = ref[path] as string | undefined;
        if (!id) { id = `rIdL${rels.length + 1}`; ref[path] = id; rels.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${esc('file:///' + path.replace(/ /g, '%20'))}" TargetMode="External"/>`); }
        links.push(`<hyperlink ref="${c.c}${r}" r:id="${id}"/>`);
      }
    }
    out.push(s + '</row>');
  });
  const all = M.links + links.join('');
  const fill = (t: string) => t.replaceAll('{{END}}', String(end));
  const sheetName = (period === 'All years' && /20\d\d/.test(M.name) ? `${cfg.name.replace(/^\d+\s+/, '')} all years` : M.name.replace(/\b20\d\d\b/, period)).replace(/[\\/?*[\]:']/g, ' ').slice(0, 31);
  const sq = (t: string) => t.replaceAll(`'${M.name}'!`, `'${esc(sheetName)}'!`);
  let head = text(M.sheet);
  for (const k in M.tops) head = head.replace(`{{${k}}}`, String(topValue(M.tops[k], rows)));
  const tail = sq(fill(M.tail1 + (all ? `<hyperlinks>${all}</hyperlinks>` : '') + M.tail2));
  z[M.sheet] = strToU8(fill(head).replace('{{ROWS}}', () => out.join('')).replace('{{TAIL}}', () => (M.filter ? `<autoFilter ref="A${M.hr}:${M.last}${end}"/>` : '') + tail));
  const rp = M.sheet.replace('worksheets/', 'worksheets/_rels/') + '.rels';
  z[rp] = strToU8(text(rp).replace('{{RELS}}', () => rels.join('')));
  if (M.table) z[M.table] = strToU8(fill(text(M.table)));
  z['xl/workbook.xml'] = strToU8(text('xl/workbook.xml').replaceAll('{{SHEET}}', () => esc(sheetName)));
  // The year in the sheet's own title follows the exported year.
  z['xl/sharedStrings.xml'] = strToU8(text('xl/sharedStrings.xml').replace(/(REGISTER|PLAN) 20\d\d/g, (_, w) => `${w} ${period === 'All years' ? '– ALL YEARS' : period}`));
  delete z['meta.json'];
  const bytes = await new Promise<Uint8Array>((ok, no) => zip(z as Zippable, { level: 6 }, (e, b) => (e ? no(e) : ok(b))));
  return new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export async function exportExact(cfg: RegisterConfig, rows: { data: Data }[], period: string, filtered: boolean) {
  const r = await fetch(`/api/registers/${cfg.code}/template`, { credentials: 'same-origin' });
  if (!r.ok) throw new Error('The register format could not be loaded. Try again.');
  const blob = await exactWorkbook(new Uint8Array(await r.arrayBuffer()), cfg, rows.map((x) => x.data), period);
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `${cfg.name.replace(/[\\/:*?"<>|]/g, '')} ${period}${filtered ? ' (filtered)' : ''}.xlsx`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

/** The F271 R1 Observation Disposition Form with one finding filled in. Signatures, signing dates and Section C stay empty. */
export async function f271Workbook(tpl: Uint8Array, d: Data): Promise<Blob> {
  const z = unzipSync(tpl), path = 'xl/worksheets/sheet1.xml', up = (v: unknown) => String(v ?? '').trim().toUpperCase();
  const issued = toIsoDate(d.issue_date), sub = up(d.sub_category), cat = up(d.primary);
  // Same rule as the TRAGS workbook: 30 days after the issue date.
  const target = issued ? short(new Date(Date.parse(issued) + 30 * 86400000).toISOString()) : '';
  const box: Record<string, boolean> = { H4: cat === 'PROJECT', N4: cat === 'DEPARTMENT', T4: cat !== 'PROJECT' && cat !== 'DEPARTMENT', K5: up(d.ext_int) === 'INTERNAL', S5: up(d.ext_int) === 'EXTERNAL', D6: sub.includes('AUDIT'), L6: sub.includes('INSPECTION'), T6: !!sub && !/AUDIT|INSPECTION/.test(sub) };
  const val: Data = { ...d, issue_date: issued ? short(issued) : '', correction_target: target, ca_target: target };
  let x = strFromU8(z[path]).replace(/\{\{(\w+)(?::(\w+))?\}\}/g, (_, k, at) => (k === 'box' ? (box[at] ? '☑' : '☐') : esc(String(val[k] ?? ''))));
  // Rows grow with the text, so nothing is cut off when printed (about 105 characters a line).
  for (const [row, key] of [[9, 'description'], [12, 'correction'], [14, 'root_cause'], [16, 'corrective_action']] as const) {
    const lines = String(d[key] ?? '').split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 105)), 0), need = Math.min(400, lines * 13 + 8);
    x = x.replace(new RegExp(`<row ([^>]*?)r="${row}"([^>]*)>`), (all, a, b) => { const now = Number((a + b).match(/ ht="([\d.]+)"/)?.[1] || 15); return need <= now ? all : `<row ${a}r="${row}"${b.replace(/ (ht|customHeight)="[^"]*"/g, '')} ht="${need}" customHeight="1">`.replace(/( ht="[^"]*")(.*)( ht="[^"]*")/, '$2$3'); });
  }
  z[path] = strToU8(x);
  const bytes = await new Promise<Uint8Array>((ok, no) => zip(z as Zippable, { level: 6 }, (e, b) => (e ? no(e) : ok(b))));
  return new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
export async function exportF271(d: Data) {
  const r = await fetch('/api/forms/f271', { credentials: 'same-origin' });
  if (!r.ok) throw new Error('The F271 form could not be loaded. Try again.');
  const a = document.createElement('a'); a.href = URL.createObjectURL(await f271Workbook(new Uint8Array(await r.arrayBuffer()), d));
  a.download = `F271 ${[d.uid, d.finding_no].filter(Boolean).join(' ') || 'form'}.xlsx`.replace(/[\\/:*?"<>|]/g, '-');
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
