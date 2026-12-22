// Draws a format on screen in its TRAGS layout. Returns HTML text: a sheet can hold more than 1,700 inputs, and plain
// HTML keeps typing instant. Every text and value is escaped. Signatures stay blank: they are signed on the document.
import type { Block, Cell, FormSheet, FormatEntry, FormatForm } from './formats';
import { mediaUrl } from './formats';
import { showDate, type FillField, type Values } from './formfill';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const EX = /^(yes|no|n\/?a|na|accept(ed)?|reject(ed)?|acc|rej|pass|fail|ok|not ok|satisfactory|unsatisfactory|good|excellent|very satisfied|satisfied|neutral|unsatisfied|very unsatisfied|closed|open|ongoing)\.?$/i;
/** Choices of one question ("Alignment - Yes", "Alignment - No"): only one of them can be ticked. */
export const groupOf = (label: string) => { const i = (label || '').lastIndexOf(' - '); return i > 0 && EX.test(label.slice(i + 3).trim()) ? label.slice(0, i) : ''; };
const dark = (f: string) => { const n = parseInt(f, 16); return 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255) < 110; };

export interface Draw { field: Map<string, FillField>; v: Values; left: Set<string>; calc: Set<string>; ro: boolean; row: string }
const input = (d: Draw, i: NonNullable<Cell['in']>, h = 0, ul = false) => {
  const f = d.field.get(i.k); if (!f) return '';
  const v = d.v[i.k] ?? '', label = f.label.replace(/\s+/g, ' ').trim() || 'Field', a = `data-k="${esc(i.k)}" data-r="${d.row}" aria-label="${esc(label)}"${d.ro ? ' disabled' : ''}`;
  if (d.calc.has(i.k)) return '<span class="ff-calc" title="Excel calculates this value">calculated</span>';
  if (f.type === 'signature') return '<span class="ff-sign" title="Signed on the document">signature</span>';
  const hand = d.left.has(i.k) ? ' data-hand="1" title="Write this one in the downloaded file by hand"' : '';
  if (f.type === 'check') return `<label class="ff-ck"><input type="checkbox" ${a}${hand} data-g="${esc(groupOf(label))}"${v ? ' checked' : ''}></label>`;
  if (f.type === 'textarea') return `<textarea class="ff-in" ${a}${hand} style="height:${Math.max(26, (h || 40) - (i.a ? 20 : 4))}px">${esc(v)}</textarea>`;
  const t = f.type === 'date' ? 'date' : f.type === 'email' ? 'email' : 'text';
  return `<input class="ff-in${ul ? ' ul' : ''}" type="${t}"${f.type === 'number' ? ' inputmode="decimal"' : ''} ${a}${hand} value="${esc(v)}" autocomplete="off">`;
};
const chk = (d: Draw, k: string, l: string) => { const f = d.field.get(k); return f ? `<label class="ff-ck"><input type="checkbox" data-k="${esc(k)}" data-r="${d.row}" data-g="${esc(groupOf(f.label))}" aria-label="${esc(f.label)}"${d.left.has(k) ? ' data-hand="1" title="Tick this one in the downloaded file by hand"' : ''}${d.v[k] ? ' checked' : ''}${d.ro ? ' disabled' : ''}>${esc(l)}</label>` : ''; };
function rich(d: Draw, c: Cell | Block, t: string) {
  if (c.bx) { const p = t.split(/[☐□❑❏⃞○◉]/); return esc(p[0]) + c.bx.map((k, i) => chk(d, k, p[i + 1] || '')).join(' '); }
  if (c.ul) return t.split(/_{4,}/).map((x, i) => esc(x) + (i < c.ul!.length ? input(d, { k: c.ul![i], y: 'text' }, 0, true) : '')).join('');
  return esc(t);
}
const img = (s: string) => (/^(data:image\/(png|jpe?g|gif);base64,|\/api\/formats\/media\/)/.test(s) ? s : '');
function table(d: Draw, g: { w: number[]; h: number[]; cells: Cell[] }, part = 0) {
  const at: Cell[][] = []; for (const c of g.cells) (at[c.r] ??= []).push(c);
  const W = g.w.reduce((a, b) => a + b, 0);
  return `<table class="ff-g" style="width:${W}px"><colgroup>${g.w.map((w) => `<col style="width:${w}px">`).join('')}</colgroup><tbody>${g.h.map((h, r) => `<tr style="height:${h}px">${(at[r] || []).map((c) => {
    d.row = `${part}.${r}`; const b = c.bd || '', B = (x: string) => (b.includes(x) ? '1px solid #000' : '0'), fill = /^[0-9A-F]{6}$/i.test(c.f || '') ? c.f! : '';
    const s = `border-left:${B('l')};border-right:${B('r')};border-top:${B('t')};border-bottom:${B('b')};${fill ? `background:#${fill};` : ''}${fill && dark(fill) ? 'color:#fff;' : c.red ? 'color:#c00000;' : ''}${c.b ? 'font-weight:700;' : ''}${c.al ? `text-align:${c.al === 'c' ? 'center' : 'right'};` : ''}${c.s ? `font-size:${Math.min(20, Math.max(8, c.s * 1.33)).toFixed(1)}px;` : ''}`;
    const H = g.h.slice(r, r + (c.rs || 1)).reduce((x, y) => x + y, 0); let x = c.t ? (c.rot ? `<div class="ff-rot">${esc(c.t)}</div>` : rich(d, c, c.t)) : '';
    if (c.chk) x += (x ? ' ' : '') + c.chk.map((z) => chk(d, z.k, z.l)).join('');
    if (c.img) x += c.img.filter((i) => img(i.src)).map((i) => `<img src="${esc(i.src)}" alt="" style="width:${Number(i.w) || 40}px;max-width:100%">`).join('');
    if (c.in) x += input(d, c.in, H);
    return `<td${c.rs! > 1 ? ` rowspan="${c.rs}"` : ''}${c.cs! > 1 ? ` colspan="${c.cs}"` : ''}${c.in?.y === 'check' && !c.t ? ' class="k"' : ''} style="${s}${H > 44 && c.t && c.in ? 'vertical-align:top;' : ''}">${x}</td>`;
  }).join('')}</tr>`).join('')}</tbody></table>`;
}
export function drawSheet(f: FormatEntry, form: FormatForm, s: FormSheet, v: Values, ro = false): { html: string; width: number } {
  const d: Draw = { field: new Map(form.fields.map((x) => [x.key, x])), v, left: new Set(form.left), calc: new Set(form.calc), ro, row: '' };
  let body = '', W = 0;
  if (s.blocks) {
    s.blocks.forEach((b, n) => { d.row = `p${n}`; if (b.y === 't') { W = Math.max(W, b.w!.reduce((a, c) => a + c, 0)); body += table(d, b as any, n) + '<div class="ff-gap"></div>'; } else body += `<div class="ff-p" style="${b.b ? 'font-weight:700;' : ''}${b.al ? `text-align:${b.al === 'c' ? 'center' : 'right'}` : ''}">${rich(d, b, b.t || '')}${b.in ? input(d, b.in) : ''}</div>`; });
    W = Math.max(W, Math.min(s.avail || 640, s.land ? 1000 : 680));
  } else { W = s.w!.reduce((a, c) => a + c, 0); body = table(d, s as any); }
  W = Math.max(W, 420);
  const cl = (s.cl || []).map((h) => `<img src="${mediaUrl(`l-${encodeURIComponent(h)}`)}" alt="Client logo">`).join(' ') || (s.ph ? 'CLIENT LOGO' : '');
  return { width: W, html: `<div style="width:${W}px"><div class="ff-id"><b>Format No. ${esc(f.no)} R${f.rev}</b><br>Dt. ${esc(showDate(f.date))}</div><div class="ff-hd"><img class="l" src="${mediaUrl('l-logo')}" alt="TRAGS"><img class="b" src="${mediaUrl('l-band')}" alt="Trading and Agency Services Limited Company W.L.L"><div class="c">${cl}</div></div><div class="ff-ti">${esc(s.title || f.title)}</div>${body}</div>` };
}

/** The fields of a sheet in reading order, under their headings: the easy way to fill a form on a phone. */
export interface ListItem { head?: string; key?: string; row?: string }
export function listFields(s: FormSheet, form: FormatForm): ListItem[] {
  const out: ListItem[] = [], has = new Set(form.fields.map((f) => f.key)), seen = new Set<string>();
  let row = '';
  const add = (k?: string) => { if (k && has.has(k) && !seen.has(k)) { seen.add(k); out.push({ key: k, row }); } };
  const cells = s.blocks ? s.blocks.flatMap((b, n) => (b.y === 't' ? [...b.cells!].sort((a, c) => a.r - c.r || a.c - c.c).map((c) => ({ ...c, at: `${n}.${c.r}` })) : [{ ...(b as unknown as Cell), at: `p${n}` }])) : [...(s.cells || [])].sort((a, c) => a.r - c.r || a.c - c.c);
  for (const c of cells as (Cell & { hd?: number; at?: string })[]) {
    row = c.at ?? `0.${c.r}`;
    if (c.hd && c.t && !c.in && (c.cs || 1) >= 6) out.push({ head: c.t.replace(/\s+/g, ' ').trim() });
    c.ul?.forEach(add); c.bx?.forEach(add); c.chk?.forEach((x) => add(x.k)); add(c.in?.k);
  }
  return out.filter((x, i) => x.key || out[i + 1]?.key);
}
export function drawList(form: FormatForm, s: FormSheet, v: Values, ro = false): string {
  const d: Draw = { field: new Map(form.fields.map((x) => [x.key, x])), v, left: new Set(form.left), calc: new Set(form.calc), ro, row: '' };
  return listFields(s, form).map((x) => {
    if (x.head) return `<h3>${esc(x.head)}</h3>`;
    const f = d.field.get(x.key!)!; d.row = x.row || '';
    return `<div class="ff-row${f.type === 'check' ? ' ck' : ''}"><span>${esc(f.label.replace(/\s+/g, ' ').trim() || 'Field')}</span>${input(d, { k: f.key, y: f.type }, 90)}</div>`;
  }).join('');
}
