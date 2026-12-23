// Digital format library: list, screen form and filled file. Files are filled in the browser from the controlled format.
import { unzipSync, zipSync } from 'fflate';
import { api } from '../api';
import { fillParts, type Addr, type FillField, type Values } from './formfill';
import { saveBlob } from './excel';

export interface FormatEntry { id: string; no: string; variant: string; title: string; rev: number; prev: number | null; date: string; type: string; disc: string; qsp: string; kind: 'Excel' | 'Word' | 'PDF'; file: string; note: string; form: number; nf: number; ext: string; warn?: string[] }
export interface FormatStatus { rev: number; status: 'DRAFT' | 'APPROVED' | 'WITHDRAWN'; by: string; at: string }
export interface Cell { r: number; c: number; rs?: number; cs?: number; t?: string; b?: number; f?: string; bd?: string; s?: number; al?: string; red?: number; rot?: number; in?: { k: string; y: string; a?: number }; chk?: { l: string; k: string }[]; bx?: string[]; ul?: string[]; img?: { src: string; w: number }[] }
export interface Block { y: 't' | 'p'; w?: number[]; h?: number[]; cells?: Cell[]; t?: string; b?: number; al?: string; in?: Cell['in']; bx?: string[]; ul?: string[] }
export interface FormSheet { name: string; title?: string; land?: boolean; cl?: string[]; ph?: boolean; avail?: number; w?: number[]; h?: number[]; cells?: Cell[]; blocks?: Block[] }
export interface FormatForm { id: string; no: string; title: string; rev: number; date: string; sheets: FormSheet[]; fields: FillField[]; map: Record<string, Addr[]>; calc: string[]; on: string[]; left: string[]; media: Record<string, string>; wide?: Record<string, Record<string, string>>; fit?: Record<string, Record<string, number>> }
export interface SavedForm { id: number; format_id: string; revision: number; name: string | null; won: string | null; source: string | null; version: number; created_by: string; created_at: string; updated_by: string; updated_at: string; data?: Values }

export const STATUS_LABEL = { DRAFT: 'Draft', APPROVED: 'Approved', WITHDRAWN: 'Withdrawn' } as const;
/** Approval counts for the revision it was given to; a newer revision starts as a draft. */
export const statusOf = (f: Pick<FormatEntry, 'id' | 'rev'>, s: Record<string, FormatStatus>) => { const x = s[f.id]; return x && (x.rev === f.rev || x.status === 'WITHDRAWN') ? x.status : 'DRAFT'; };
export const mediaUrl = (n: string) => `/api/formats/media/${n}`;
const enc = encodeURIComponent;

let index: Promise<{ date: string; formats: FormatEntry[] }> | null = null;
export const loadIndex = () => (index ??= api.get('/api/formats/index').catch((e) => { index = null; throw e; }));
export const loadForm = (id: string) => api.get<FormatForm>(`/api/formats/${enc(id)}/form`);

async function bytes(url: string): Promise<Uint8Array> {
  const r = await fetch(url, { credentials: 'same-origin' });
  if (!r.ok) throw new Error(r.status === 401 ? 'Please sign in again.' : 'The stored format could not be loaded.');
  return new Uint8Array(await r.arrayBuffer());
}
/** The parts of the controlled file, with the shared pictures put back. */
async function parts(id: string, media: Record<string, string>) {
  const names = Object.entries(media), [file, ...pics] = await Promise.all([bytes(`/api/formats/${enc(id)}/file`), ...names.map(([, h]) => bytes(mediaUrl(`m-${h}`)))]);
  const z: Record<string, Uint8Array> = unzipSync(file); names.forEach(([p], i) => { z[p] = pics[i]; });
  return z;
}
const MIME: Record<string, string> = { xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pdf: 'application/pdf' };
const pack = (z: Record<string, Uint8Array>) => {
  // The list of contents comes first, as Excel and Word write it.
  const first = '[Content_Types].xml', o: Record<string, Uint8Array> = { [first]: z[first] }; for (const k of Object.keys(z)) o[k] = z[k];
  return zipSync(o, { level: 6 });
};
export const fileName = (f: FormatEntry, status: string, name?: string | null) => `F${f.no}, R${f.rev}${status === 'APPROVED' ? '' : ' DRAFT'} - ${f.title.replace(/[\\/:*?"<>|]+/g, '-').trim()}${name ? ` - ${name.replace(/[\\/:*?"<>|\s]+/g, ' ').trim().slice(0, 60)}` : ''}.${f.ext}`;

/** The address of a document: its number, or its id when the number is missing or cannot stand in an address. */
export const docPath = (d: { id: number; doc_no?: string | null }): string => `/doc/${/^[A-Za-z][\w .-]*$/.test(d.doc_no || '') ? encodeURIComponent(d.doc_no!) : d.id}`;
/** The number of a Level 4 entry of the document library as the format library writes it: 'F03' and 'Format 3' are F3. */
export const formatIdOf = (no: unknown): string => String(no ?? '').toUpperCase().replace(/^FORMAT\s*/, 'F').replace(/[\s()-]/g, '').replace(/^F0+(?=\d)/, 'F');
export async function downloadBlank(f: FormatEntry, status: string) {
  let b: Uint8Array;
  if (f.ext === 'pdf') b = await bytes(`/api/formats/${enc(f.id)}/file`);
  else { const form = await api.get<{ media?: Record<string, string> }>(`/api/formats/${enc(f.id)}/form`).catch(() => ({ media: {} })); b = pack(await parts(f.id, form.media ?? {})); }
  saveBlob(new Blob([b as BlobPart], { type: MIME[f.ext] }), fileName(f, status));
}
export interface FilledFile { blob: Blob; name: string; notPlaced: string[]; cut: string[]; odd: boolean }
export async function fillFormat(f: FormatEntry, form: FormatForm, values: Values, status: string, name?: string | null): Promise<FilledFile> {
  let out: Uint8Array, notPlaced: string[] = [], cut: string[] = [], odd = false;
  if (f.kind === 'PDF') { const r: { file: Uint8Array; notPlaced: string[]; odd: boolean } = await (await import('./formpdf')).fillPdf(await bytes(`/api/formats/${enc(f.id)}/file`), form, values); out = r.file; notPlaced = r.notPlaced; odd = r.odd; }
  else { const r = fillParts(await parts(f.id, form.media), { kind: f.kind, fields: form.fields, map: form.map, wide: form.wide, fit: form.fit }, values); out = pack(r.parts); notPlaced = r.notPlaced; cut = r.cut; }
  const label = new Map(form.fields.map((x) => [x.key, x.label])), left = form.left.filter((k) => values[k] !== undefined && values[k] !== '' && values[k] !== false && form.fields.find((x) => x.key === k)?.type !== 'signature');
  return { blob: new Blob([out as BlobPart], { type: MIME[f.ext] }), name: fileName(f, status, name), notPlaced: [...new Set([...notPlaced, ...left])].map((k) => label.get(k) || k), cut: cut.map((k) => (label.get(k) || k).replace(/\s+/g, ' ').trim()), odd };
}

// ---- names and values taken from the form itself ----
const REPORT = /\b(report|ref(erence)?|ncr|observation|tq|rfi|certificate|request|dcn|quotation|transmittal)\b.*\b(no|number|ref)\b|\bref\b/i;
const WON = /\b(w\.?o\.?n?\.?|work order|job)\b\.?\s*(no|number|#|:|$)|^wo\b|\bwon\b/i;
const filled = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
export function recordName(form: FormatForm, v: Values): { name: string; won: string } {
  const f = form.fields.filter((x) => filled(v[x.key]) && x.type !== 'signature' && x.type !== 'date');
  const no = f.find((x) => REPORT.test(x.label)) ?? f.find((x) => /\b(name|title|subject|tag)\b/i.test(x.label)) ?? f[0], won = f.find((x) => WON.test(x.label)) ?? null;
  return { name: no ? String(v[no.key]).replace(/\s+/g, ' ').slice(0, 80) : '', won: won ? (String(v[won.key]).match(/\d{7}/)?.[0] ?? String(v[won.key]).slice(0, 40)) : '' };
}
/** Known places for the values of a register record. The user checks and completes the form before it is used. */
const FROM: Record<string, Record<string, string>> = {
  F21: { ncr_no: 'finding_no', date_2: 'issue_date', ncr_ref: 'report_no', project_dept_process: 'process_won', location: 'location', a_1_description_of_non_conformance_2: 'description', name: 'raised_by', name_3: 'recipient', target_completion_date: 'correction_target', to_be_provided_within_2_days_of_issuance_date_by: 'correction' },
  F271: { observation_no: 'finding_no', date: 'issue_date', ref: 'report_no', a_1_description_of_observation: 'description', b_1_target_completion_date: 'correction_target', b_1_proposed_correction_action_s_if_applicable: 'correction', b_2_root_cause: 'root_cause', b_3_target_completion_date: 'ca_target', b_3_proposed_corrective_action_s: 'corrective_action', proposed_by_name: 'raised_by' },
};
const iso = (v: unknown) => /^\d{4}-\d\d-\d\d/.test(String(v)) ? String(v).slice(0, 10) : '';
const HEAD: [RegExp, string][] = [[/^client( name)?$/i, 'client'], [/^(project|project (title|name)|contract title)$/i, 'project'], [/^(project |contract )?(location|site)$/i, 'location'], [/^contract (no|number)\.?$/i, 'contract_no'], [WON, 'won']];
export function fromRecord(form: FormatForm, d: Record<string, any>): Values {
  const out: Values = {}, type = new Map(form.fields.map((f) => [f.key, f.type])), src = { ...d, process_won: [d.process, d.won && `WON ${d.won}`].filter(Boolean).join(' · ') } as Record<string, any>;
  const put = (k: string, v: unknown) => { if (!type.has(k) || v === null || v === undefined || v === '' || out[k] !== undefined) return; const x = type.get(k) === 'date' ? iso(v) : String(v); if (x) out[k] = x; };
  for (const [k, s] of Object.entries(FROM[form.id] ?? {})) put(k, src[s]);
  if (form.id === 'F271') { const c = String(d.sub_category || ''); out.project = d.primary === 'PROJECT'; out.internal = /internal/i.test(d.ext_int || ''); out.external = /external/i.test(d.ext_int || ''); out.audit = /audit/i.test(c); out.inspection = /inspection/i.test(c); }
  for (const f of form.fields) for (const [re, s] of HEAD) if (f.type !== 'signature' && f.type !== 'check' && re.test(f.label.replace(/[\s:.]+$/, '').trim())) { put(f.key, src[s]); break; }
  return out;
}
