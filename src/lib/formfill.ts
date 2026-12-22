// Fills a controlled Excel or Word format. The file is changed only where a value goes: every other byte of the file
// (logo, borders, header, footer, print settings, check boxes) stays as in the approved format.
// The place of every field comes from tools/formats/addresses.py. Signature fields are never filled.
import { strFromU8, strToU8 } from 'fflate';

export type Addr = (string | number)[];
export interface FillField { key: string; label: string; type: string }
export interface FillDef { kind: 'Excel' | 'Word'; fields: FillField[]; map: Record<string, Addr[]>; calc?: string[]; wide?: Record<string, Record<string, string>>; fit?: Record<string, Record<string, number>> }
export type Values = Record<string, string | boolean | null | undefined>;
export interface FillResult { parts: Record<string, Uint8Array>; notPlaced: string[]; grown: string[]; cut: string[] }

const TICK = '✓';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const showDate = (s: string) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s); return m ? `${m[3]}-${MON[+m[2] - 1]}-${m[1]}` : s; };
const clean = (s: string) => s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');
const esc = (s: string) => clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unesc = (s: string) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const setAttr = (tag: string, name: string, v: string) => (attr(tag, name) === undefined ? tag.replace(/\s*(\/?)>$/, ` ${name}="${v}"$1>`) : tag.replace(new RegExp(`(\\s${name}=")[^"]*"`), `$1${v}"`));
const name = (n: number): string => (n > 0 ? name(Math.floor((n - 1) / 26)) + String.fromCharCode(65 + ((n - 1) % 26)) : '');
const colNo = (s: string) => { let n = 0; for (const c of s) n = n * 26 + c.charCodeAt(0) - 64; return n; };
const split = (a: string) => { const m = /^([A-Z]+)(\d+)$/.exec(a)!; return { c: colNo(m[1]), r: +m[2] }; };

/** Values that are printed: signatures and empty fields are left out; an unticked box counts only where the blank has a tick. */
function wanted(def: FillDef, v: Values) {
  const out: { f: FillField; v: string | boolean; at: Addr[] }[] = [];
  for (const f of def.fields) {
    const x = v[f.key];
    if (f.type === 'signature' || x === undefined || x === null || x === '' || !def.map[f.key]) continue;
    out.push({ f, v: f.type === 'check' ? !!x && x !== 'false' : clean(String(x)), at: def.map[f.key] });
  }
  return out;
}

export function fillParts(src: Record<string, Uint8Array>, def: FillDef, values: Values): FillResult {
  const parts = { ...src }, text = new Map<string, string>(), notPlaced = new Set<string>(), grown = new Set<string>(), cut = new Set<string>();
  const get = (p: string) => { if (!text.has(p)) { if (!src[p]) throw new Error(`The stored format is incomplete (${p}).`); text.set(p, strFromU8(src[p])); } return text.get(p)!; };
  const items = wanted(def, values);
  const set = (p: string, t: string) => void text.set(p, t);
  if (def.kind === 'Excel') excel(items, get, set, notPlaced, grown, (p) => !!src[p], def, cut, () => Object.keys(src).filter((p) => /^xl\/worksheets\/[^/]+\.xml$/.test(p))); else word(items, get, set);
  for (const [p, t] of text) if (t !== strFromU8(src[p])) parts[p] = strToU8(t);
  return { parts, notPlaced: [...notPlaced], grown: [...grown], cut: [...cut] };
}
/** True when a cell with this number format shows the typed number itself: not rounded, hidden, or as a fraction. */
export function showsAsTyped(code: string, v: string): boolean {
  const dec = v.split('.')[1]?.length ?? 0;
  if (!code || /^general$/i.test(code)) return String(Number(v)) === v && v.length <= 11;
  const parts = code.replace(/"[^"]*"|\\.|\[[^\]]*\]|_.|\*./g, '').split(';'), n = Number(v);
  const p = n < 0 && parts.length > 1 ? parts[1] : n === 0 && parts.length > 2 ? parts[2] : parts[0];
  if (!/[0#?]/.test(p) || /[/@eymdhs]|general/i.test(p) || /,\s*(%|$|\.)/.test(p.trim())) return false;
  const [whole, rest = ''] = p.split('.'), places = rest.replace(/[^0#?]/g, '');
  return places.length >= dec && !(/0$/.test(v) && dec > (places.match(/0/g)?.length ?? 0)) && !(n === 0 && !/0/.test(whole + places));
}
const NUM: Record<string, string> = { 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00', 12: '# ?/?', 13: '# ??/??', 37: '#,##0', 38: '#,##0', 39: '#,##0.00', 40: '#,##0.00', 41: '#,##0', 42: '#,##0', 43: '#,##0.00', 44: '#,##0.00', 45: 'mm:ss', 46: 'h:mm:ss', 47: 'mm:ss', 48: '0.0E+0' };
type Get = (p: string) => string;
type Set_ = (p: string, t: string) => void;
type Items = ReturnType<typeof wanted>;

// ---------------------------------------------------------------- Excel
const RUN = /<r>[\s\S]*?<\/r>|<r\s[^>]*>[\s\S]*?<\/r>/g;
const T = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t\s*\/>/g;
const plain = (si: string) => [...si.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(T)].map((m) => unesc(m[1] ?? '')).join('');
const tEl = (s: string) => `<t xml:space="preserve">${esc(s)}</t>`;

function excel(items: Items, get: Get, set: Set_, notPlaced: Set<string>, grown: Set<string>, has: (p: string) => boolean, def: Pick<FillDef, 'wide' | 'fit'>, cut: Set<string>, sheets: () => string[]) {
  const byPart = new Map<string, Map<string, { f: FillField; v: string | boolean; a: Addr }[]>>();
  const ticks: { v: boolean; a: Addr }[] = [];
  const put = (part: string, cell: string, e: { f: FillField; v: string | boolean; a: Addr }) => { const m = byPart.get(part) ?? new Map(); byPart.set(part, m); m.set(cell, [...(m.get(cell) ?? []), e]); };
  for (const { f, v, at } of items) for (const a of at) {
    if (a[0] === 'c' || a[0] === 's') ticks.push({ v: v === true, a });
    else if (typeof v === 'boolean' && !v) continue;
    else put(String(a[1]), String(a[2]), { f, v, a });
  }
  for (const { v, a } of ticks) (a[0] === 'c' ? control : square)(get, set, a, v);
  if (!byPart.size) return;

  const si = has('xl/sharedStrings.xml') ? get('xl/sharedStrings.xml').match(/<si>[\s\S]*?<\/si>|<si\s*\/>/g) ?? [] : [];
  const st = has('xl/styles.xml') ? get('xl/styles.xml') : '';
  const custom = new Map([...st.matchAll(/<numFmt\b[^>]*>/g)].map((m) => [attr(m[0], 'numFmtId'), unesc(attr(m[0], 'formatCode') ?? '')]));
  const xfs = (st.match(/<cellXfs\b[\s\S]*?<\/cellXfs>/)?.[0].match(/<xf\b[^>]*?\/>|<xf\b[\s\S]*?<\/xf>/g) ?? []);
  const sizes = (st.match(/<fonts\b[\s\S]*?<\/fonts>/)?.[0].match(/<font\s*\/>|<font\b[\s\S]*?<\/font>/g) ?? []).map((f) => +(f.match(/<sz val="([\d.]+)"/)?.[1] ?? 11));
  const fonts = (st.match(/<fonts\b[\s\S]*?<\/fonts>/)?.[0].match(/<font\s*\/>|<font\b[\s\S]*?<\/font>/g) ?? []).map((f) => f.match(/<name val="([^"]+)"/)?.[1]);
  const style = (s?: string) => {
    const xf = xfs[+(s ?? 0)] ?? '', id = attr(xf.match(/^<xf\b[^>]*>/)?.[0] ?? '', 'numFmtId') ?? '0', code = (custom.get(id) ?? '').replace(/"[^"]*"|\\.|\[[^\]]*\]/g, '');
    const known: Record<string, number> = { 14: 10, 15: 9, 16: 6, 17: 6, 22: 16 };
    return { chars: known[id] ?? Math.max(6, (custom.get(id) ?? '').split(';')[0].replace(/\[[^\]]*\]|[\\"@]/g, '').replace(/m{4,}/gi, 'mmmmmmmmm').replace(/d{4,}/gi, 'ddddddddd').length), date: (+id >= 14 && +id <= 22) || /[dmy]/i.test(code), text: id === '49' || code === '@', wrap: /wrapText="(1|true)"/.test(xf), size: sizes[+(attr(xf.match(/^<xf\b[^>]*>/)?.[0] ?? '', 'fontId') ?? 0)] ?? 11, side: /\stextRotation="(?!0")\d+"/.test(xf), font: fonts[+(attr(xf.match(/^<xf\b[^>]*>/)?.[0] ?? '', 'fontId') ?? 0)] ?? 'Arial' };
  };
  // A typed number stays a number, so that Excel can calculate with it. Where the format of the cell would show another
  // number (12.5 as 13, clause 8.10 as 8.1), the cell gets a copy of its style with the right number of decimals.
  const added: string[] = [], newFormats: string[] = [], copies = new Map<string, string>();
  let sums: boolean | undefined; // does any sheet of the file calculate?
  const calculates = () => (sums ??= sheets().some((p) => /<f[\s>/]/.test(get(p))));
  const number = (v: string, s: string | undefined, room: number, size: number, zeros: boolean): { s?: string; v: string; text?: string; tight?: boolean } | null => {
    const xf = xfs[+(s ?? 0)]; if (!xf) return null;
    const id = attr(xf.match(/^<xf\b[^>]*>/)![0], 'numFmtId') ?? '0', code = custom.get(id) ?? NUM[id] ?? '', pct = code.replace(/"[^"]*"|\\./g, '').includes('%');
    const val = pct ? String(Number(`${v}e-2`)) : v;
    const own = showsAsTyped(code, v), dec = v.split('.')[1]?.length ?? 0;
    const [whole, rest = ''] = code.replace(/"[^"]*"|\\./g, '').split(';')[0].split('.'), n = v.split('.')[0].length;
    const long = n + (own && whole.includes(',') ? Math.floor((n - 1) / 3) : 0) + Math.max(dec, own ? (rest.match(/0/g)?.length ?? 0) : 0) + (dec || (own && /0/.test(rest)) ? 1 : 0) + (pct ? 1 : 0);
    // Column widths are counted in letters of the first font of the file. Too narrow, Excel rounds or shows ####.
    const need = (wider: number) => (long * wider + 1) * size / (sizes[0] || 11) > room, tight = need(1.25); // 1.25: bold and wide letters
    if ((!zeros && Number(v) === 0) || (tight && !calculates())) return { s, v: val, text: pct ? `${v}%` : v, tight };
    if (own && !(dec && need(1.8) && (!code || /general/i.test(code)))) return { s, v: val, tight };
    const want = `0${dec ? `.${'0'.repeat(dec)}` : ''}${pct ? '%' : ''}`, known = `${s ?? 0}|${want}`;
    if (!copies.has(known)) {
      let fmt = Object.entries({ 1: '0', 2: '0.00', 9: '0%', 10: '0.00%' }).find((x) => x[1] === want)?.[0] ?? [...custom].find((x) => x[1] === want)?.[0];
      if (!fmt) { fmt = String(Math.max(199, ...[...custom.keys()].map(Number)) + 1); custom.set(fmt, want); newFormats.push(`<numFmt numFmtId="${fmt}" formatCode="${want}"/>`); }
      added.push(xf.replace(/^<xf\b[^>]*>/, (t) => setAttr(setAttr(t, 'numFmtId', fmt!), 'applyNumberFormat', '1')));
      copies.set(known, String(xfs.length + added.length - 1));
    }
    return { s: copies.get(known), v: val, tight };
  };
  let changed = false;
  for (const [part, cells] of byPart) {
    let xml = get(part);
    const cols = [...(xml.match(/<cols>[\s\S]*?<\/cols>/)?.[0] ?? '').matchAll(/<col\b[^>]*>/g)].map((m) => ({ a: +attr(m[0], 'min')!, b: +attr(m[0], 'max')!, w: attr(m[0], 'hidden') === '1' ? 0 : +(attr(m[0], 'width') ?? 9.14) }));
    const zeros = !/<sheetView\b[^>]*\sshowZeros="(0|false)"/.test(xml);
    const fmt = xml.match(/<sheetFormatPr\b[^>]*>/)?.[0] ?? '', dw = +(attr(fmt, 'defaultColWidth') ?? 9.14), dh = +(attr(fmt, 'defaultRowHeight') ?? 15);
    const width = (c: number) => cols.find((x) => c >= x.a && c <= x.b)?.w ?? dw;
    const merges = new Map([...xml.matchAll(/<mergeCell ref="([A-Z]+\d+):([A-Z]+\d+)"/g)].map((m) => [m[1], split(m[2])]));
    const start = xml.search(/<sheetData\s*\/?>/), head = xml.match(/<sheetData\s*(\/?)>/)!;
    const open = start + head[0].length, close = head[1] ? open : xml.indexOf('</sheetData>', open);
    const rows = head[1] ? [] : (xml.slice(open, close).match(/<row\b[^>]*?\/>|<row\b[\s\S]*?<\/row>/g) ?? []);
    const no = rows.map((r) => +attr(r.match(/^<row\b[^>]*>/)![0], 'r')!), at = new Map(no.map((n, i) => [n, i]));
    const joined: string[] = [], span = (c: string, p = split(c), m = merges.get(c) ?? p) => { let w = 0; for (let k = p.c; k <= m.c; k++) w += width(k); return w; };
    const fresh = new Map<number, string>(), need = new Map<number, number>();
    const height = (r: number) => { const i = at.get(r), h = i === undefined ? undefined : attr(rows[i].match(/^<row\b[^>]*>/)![0], 'ht'); return +(h ?? dh); };

    for (const [cell, list] of cells) {
      const p = split(cell), i = at.get(p.r); let row = i === undefined ? fresh.get(p.r) ?? `<row r="${p.r}"></row>` : rows[i];
      if (/^<row\b[^>]*\/>$/.test(row)) row = row.replace(/\s*\/>$/, '></row>');
      const old = row.match(new RegExp(`<c r="${cell}"(?:\\s[^>]*)?(?:/>|>[\\s\\S]*?</c>)`))?.[0].match(/^<c\b[^>]*\/>|^<c\b[^>]*>[\s\S]*?<\/c>/)?.[0];
      if (old && /<f[\s>/]/.test(old)) { for (const e of list) notPlaced.add(e.f.key); continue; }
      const s = old ? attr(old.match(/^<c\b[^>]*>/)![0], 's') : undefined, look = style(s), raw = old?.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      const cur = !old ? '' : attr(old.match(/^<c\b[^>]*>/)![0], 't') === 's' ? si[+raw!] ?? '' : old.match(/<is>[\s\S]*?<\/is>/)?.[0] ?? (raw !== undefined ? `<si><t>${raw}</t></si>` : '');
      const c0 = `<c r="${cell}"${s !== undefined ? ` s="${s}"` : ''}`; let out: string, shown: string;
      const e = list[0], kind = e.a[0];
      if (kind === 'u') {
        const got = new Map(list.map((x) => [Number(x.a[3]), str(x.f, x.v)])); let n = -1;
        const body = (cur.match(/<si>([\s\S]*)<\/si>|<is>([\s\S]*)<\/is>/)?.slice(1).find(Boolean) ?? '').replace(RUN, (r) => (plain(r) ? r : '')).replace(/(<t(?:\s[^>]*)?>)([^<]*)(<\/t>)/g, (_, a, b, z) => (/_{4,}/.test(b) ? a.replace(/^<t>$/, '<t xml:space="preserve">') + b.replace(/_{4,}/g, (l: string) => { n++; return got.has(n) ? esc(got.get(n)!) : l; }) + z : a + b + z));
        out = `${c0} t="inlineStr"><is>${body}</is></c>`; shown = plain(body);
      } else if (kind === 'l') {
        const val = list.map((x) => str(x.f, x.v)).join(' '), label = plain(cur), inner = cur.match(/<si>([\s\S]*)<\/si>|<is>([\s\S]*)<\/is>/)?.slice(1).find(Boolean) ?? '';
        const gap = !label || /\s$/.test(label) ? '' : look.wrap && e.f.type === 'textarea' ? '\n' : ' ', runs = inner.match(RUN)?.filter((r) => plain(r));
        const rpr = (runs?.at(-1)?.match(/<rPr>[\s\S]*?<\/rPr>/)?.[0] ?? '').replace(/<b\s*\/>|<b val="[^"]*"\s*\/>|<u\s*\/>|<u val="[^"]*"\s*\/>/g, '');
        // The printed page ends here: a date that does not fit behind its label is written in smaller letters.
        const free = def.fit?.[part]?.[cell], over = free ? free - (label + gap).length * look.size / 11 : 0, small = free && (label + gap + val).length * look.size / 11 > free ? Math.max(6, Math.floor(2 * Math.min(look.size, over * 11 / val.length)) / 2) : 0;
        if (small) {
          const font = /<sz\b/.test(rpr) ? rpr.replace(/<sz\b[^>]*>/, `<sz val="${small}"/>`) : `<rPr><sz val="${small}"/><rFont val="${look.font}"/></rPr>`;
          out = `${c0} t="inlineStr"><is>${runs ? runs.join('') : `<r>${tEl(label)}</r>`}<r>${font}${tEl(gap + val)}</r></is></c>`;
        } else out = runs ? `${c0} t="inlineStr"><is>${runs.join('')}<r>${rpr}${tEl(gap + val)}</r></is></c>` : `${c0} t="inlineStr"><is>${tEl(label + gap + val)}</is></c>`; shown = label + gap + val;
      } else {
        const v = e.v; let num: ReturnType<typeof number> = null, room = span(cell);
        // Printed sideways, the height counts: about 6 points a letter.
        if (look.side) { room = 0; for (let r = p.r; r <= (merges.get(cell) ?? p).r; r++) room += height(r) / 6; }
        shown = kind === 'w' ? 'þ' : v === true ? TICK : str(e.f, v);
        const iso = e.f.type === 'date' && /^\d{4}-\d\d-\d\d$/.test(String(v));
        if (iso && look.date && (look.chars + 1) * look.size / 11 <= span(cell)) out = `${c0}><v>${Math.round(Date.parse(`${v}T00:00:00Z`) / 864e5) + 25569}</v></c>`;
        else if (typeof v === 'string' && kind === 'v' && !iso && !look.text && !look.date && /^-?(0|[1-9]\d{0,14})(\.\d{1,10})?$/.test(v.trim()) && (num = number(v.trim(), s, room, look.size, zeros))) {
          if (num.text) { shown = num.text; out = `${c0} t="inlineStr"><is>${tEl(shown)}</is></c>`; } else out = `<c r="${cell}"${num.s !== undefined ? ` s="${num.s}"` : ''}><v>${num.v}</v></c>`;
          if (num.tight && (!num.text || shown.length * look.size / (sizes[0] || 11) > room)) cut.add(e.f.key);
        }
        else out = `${c0} t="inlineStr"><is>${tEl(shown)}</is></c>`;
      }
      if (old) row = row.replace(old, () => out);
      else {
        const later = [...row.matchAll(/<c r="([A-Z]+)\d+"/g)].find((m) => colNo(m[1]) > p.c), k = later ? later.index! : row.lastIndexOf('</row>');
        row = row.slice(0, k) + out + row.slice(k);
      }
      if (i === undefined) fresh.set(p.r, row); else rows[i] = row;
      changed = true;
      // A text that does not fit makes the last row of its cell taller, as a person would do in Excel.
      if (!/<v>/.test(out) && (look.wrap || shown.includes('\n'))) {
        const per = (w: number) => Math.max(1, Math.floor((w * 11 * 0.95) / look.size)), wide = def.wide?.[part]?.[cell];
        // Empty cells beside a narrow one belong to the same entry: they are joined when one line is not enough.
        if (wide && !merges.has(cell) && lines(shown, per(span(cell))) > 1) { merges.set(cell, split(wide)); joined.push(`${cell}:${wide}`); }
        const m = merges.get(cell) ?? p, w = span(cell); let h = 0;
        for (let r = p.r; r <= m.r; r++) h += height(r) + (need.get(r) ?? 0);
        const n = lines(shown, per(w)), want = n * look.size * 1.25 + 2;
        if (n > 1 && want > h + 1 && w > 0) { need.set(m.r, (need.get(m.r) ?? 0) + want - h); for (const x of list) grown.add(x.f.key); }
      } else if (!/<v>/.test(out) && shown.length * look.size / 11 * 0.85 > span(cell)) {
        // Without line wrapping a longer text runs over empty cells only; joined cells and filled neighbours cut it.
        const next = row.match(new RegExp(`<c r="${name(p.c + 1)}${p.r}"(?:\\s[^>]*)?>`))?.[0];
        if (merges.has(cell) || (next && !next.endsWith('/>'))) for (const x of list) if (x.f.type !== 'check') cut.add(x.f.key);
      }
    }
    for (const [r, more] of need) {
      const ht = Math.min(409, Math.round((height(r) + more) * 100) / 100), i = at.get(r), row = i === undefined ? fresh.get(r) ?? `<row r="${r}"></row>` : rows[i];
      const res = row.replace(/^<row\b[^>]*>/, (t) => setAttr(setAttr(t, 'ht', String(ht)), 'customHeight', '1'));
      if (i === undefined) fresh.set(r, res); else rows[i] = res;
    }
    const all = [...rows.map((x, i) => [no[i], x] as const), ...fresh].sort((a, b) => a[0] - b[0]);
    // Rows may carry text between them (line breaks); it has no meaning in a sheet.
    if (all.length) xml = `${xml.slice(0, start)}<sheetData>${all.map((x) => x[1]).join('')}</sheetData>${xml.slice(head[1] ? open : close + 12)}`;
    if (joined.length) {
      const add = joined.map((r) => `<mergeCell ref="${r}"/>`).join(''), old = xml.match(/<mergeCells\b[^>]*>([\s\S]*?)<\/mergeCells>/);
      if (old) xml = xml.replace(old[0], () => `<mergeCells count="${(old[1].match(/<mergeCell\b/g) ?? []).length + joined.length}">${old[1]}${add}</mergeCells>`);
      else { const end = xml.indexOf('</sheetData>') + 12, k = xml.slice(end).search(/<(phoneticPr|conditionalFormatting|dataValidations|hyperlinks|printOptions|pageMargins|pageSetup|headerFooter|rowBreaks|colBreaks|customProperties|cellWatches|ignoredErrors|smartTags|drawing|legacyDrawing|legacyDrawingHF|picture|oleObjects|controls|webPublishItems|tableParts|extLst)\b|<mc:AlternateContent|<\/worksheet>/); xml = `${xml.slice(0, end + k)}<mergeCells count="${joined.length}">${add}</mergeCells>${xml.slice(end + k)}`; }
    }
    set(part, xml);
  }
  if (added.length) {
    let t = st.replace(/<cellXfs\b[^>]*>/, (x) => setAttr(x, 'count', String(xfs.length + added.length))).replace('</cellXfs>', () => `${added.join('')}</cellXfs>`);
    if (newFormats.length) t = /<numFmts\b[^>]*>[\s\S]*?<\/numFmts>/.test(t) ? t.replace(/<numFmts\b[^>]*>/, (x) => setAttr(x, 'count', String((t.match(/<numFmt\b/g) ?? []).length + newFormats.length))).replace('</numFmts>', () => `${newFormats.join('')}</numFmts>`)
      : t.replace(/<styleSheet\b[^>]*>/, (x) => `${x}<numFmts count="${newFormats.length}">${newFormats.join('')}</numFmts>`);
    set('xl/styles.xml', t);
  }
  if (changed) {
    const b = get('xl/workbook.xml');
    set('xl/workbook.xml', /<calcPr\b/.test(b) ? b.replace(/<calcPr\b[^>]*>/, (t) => setAttr(t, 'fullCalcOnLoad', '1')) : b.replace(/(<\/definedNames>|<\/sheets>)(?![\s\S]*(<\/definedNames>))/, '$1<calcPr fullCalcOnLoad="1"/>'));
  }
}
const str = (f: FillField, v: string | boolean) => (v === true ? TICK : f.type === 'date' ? showDate(String(v)) : String(v));
function lines(t: string, per: number): number {
  let n = 0;
  for (const p of t.split('\n')) { let w = 0; n++; for (const x of p.split(' ')) { if (w && w + x.length > per) { n++; w = 0; } n += Math.max(0, Math.ceil(x.length / per) - 1); w += (x.length % per) + 1; } }
  return n;
}
function control(get: Get, set: Set_, a: Addr, on: boolean) {
  const [, part, vml, id] = a.map(String);
  set(part, get(part).replace(/<formControlPr\b[^>]*>/, (t) => { const c = t.replace(/\schecked="[^"]*"/, ''); return on ? c.replace(/(\sobjectType="CheckBox")/, '$1 checked="Checked"') : c; }));
  const x = get(vml), i = x.search(new RegExp(`<v:shape\\s[^>]*id="${id}"`));
  if (i < 0) return;
  const end = x.indexOf('</v:shape>', i), body = x.slice(i, end).replace(/\s*<x:Checked>[^<]*<\/x:Checked>|\s*<x:Checked\s*\/>/g, '');
  set(vml, x.slice(0, i) + (on ? body.replace(/<\/x:Anchor>/, '</x:Anchor><x:Checked>1</x:Checked>') : body) + x.slice(end));
}
function square(get: Get, set: Set_, a: Addr, on: boolean) {
  if (!on) return;
  const part = String(a[1]), body = `<xdr:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/><a:lstStyle/><a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="en-US" sz="1000" b="1"><a:solidFill><a:srgbClr val="000000"/></a:solidFill></a:rPr><a:t>${TICK}</a:t></a:r></a:p></xdr:txBody>`;
  set(part, get(part).replace(/<xdr:sp[\s>][\s\S]*?<\/xdr:sp>/g, (s) => {
    if (attr(s.match(/<xdr:cNvPr\b[^>]*>/)?.[0] ?? '', 'id') !== String(a[2])) return s;
    const t = s.replace(/<xdr:txBody>[\s\S]*?<\/xdr:txBody>/, '');
    return t.replace(/<\/xdr:sp>$/, `${body}</xdr:sp>`);
  }));
}

// ---------------------------------------------------------------- Word
let seen: { xml: string; at: Map<string, { index: number; 0: string }[]> } = { xml: '', at: new Map() };
/** The nth element with this name, counted in the order of the file. */
function nth(xml: string, name: string, n: number): { a: number; b: number; open: string; empty: boolean } {
  if (seen.xml !== xml) seen = { xml, at: new Map() };
  let list = seen.at.get(name);
  if (!list) { list = [...xml.matchAll(new RegExp(`<${name}(?:\\s[^>]*)?>`, 'g'))].map((x) => ({ index: x.index!, 0: x[0] })); seen.at.set(name, list); }
  const m = list[n];
  if (m) {
    if (m[0].endsWith('/>')) return { a: m.index, b: m.index + m[0].length, open: m[0], empty: true };
    const t = new RegExp(`<${name}(?:\\s[^>]*)?>|</${name}>`, 'g'); t.lastIndex = m.index; let d = 0, q: RegExpExecArray | null;
    while ((q = t.exec(xml))) { if (q[0].startsWith('</')) d--; else if (!q[0].endsWith('/>')) d++; if (!d) return { a: m.index, b: q.index + q[0].length, open: m[0], empty: false }; }
  }
  throw new Error('The stored format does not match its field list.');
}
interface Edit { a: number; b: number; t: string }
const wRun = (s: string, rpr = '') => `<w:r>${rpr}${s.split('\n').map((l) => `<w:t xml:space="preserve">${esc(l)}</w:t>`).join('<w:br/>')}</w:r>`;
const light = (rpr: string) => { const r = rpr.replace(/<w:(b|bCs|u|vanish)(\s[^>]*)?\/>/g, ''); return r === '<w:rPr></w:rPr>' ? '' : r; };
const lastRpr = (p: string) => light([...p.matchAll(/<w:r(?:\s[^>]*)?>\s*(<w:rPr>[\s\S]*?<\/w:rPr>)?/g)].at(-1)?.[1] ?? '');
const markRpr = (p: string) => light(p.match(/<w:pPr>[\s\S]*?<\/w:pPr>/)?.[0].match(/<w:rPr>[\s\S]*?<\/w:rPr>/)?.[0].replace(/<w:rPrChange[\s\S]*?<\/w:rPrChange>/, '') ?? '');
const visible = (p: string) => [...p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('');

function word(items: Items, get: Get, set: Set_) {
  const by = new Map<string, Edit[]>(), add = (p: string, e: Edit) => { const l = by.get(p); if (l) l.push(e); else by.set(p, [e]); };
  const lined = new Map<string, { part: string; name: string; n: number; got: Map<number, string> }>();
  for (const { f, v, at } of items) for (const a of at) {
    const k = String(a[0]), part = String(a[1]), xml = get(part);
    if (k === 'g') { tick(xml, a, v === true, (e) => add(part, e)); continue; }
    if (v === false) continue;
    const s = str(f, v), n = Number(a[2]), name = k === 'p' || k === 'n' || k === 'q' ? 'w:p' : 'w:tc';
    if (k === 'u' || k === 'q') { const id = `${part}|${name}|${n}`, l = lined.get(id) ?? { part, name, n, got: new Map() }; l.got.set(Number(a[3]), s); lined.set(id, l); continue; }
    const el = nth(xml, name, n), body = xml.slice(el.a, el.b);
    if (k === 'm' || k === 'n') {
      let c = -1; const re = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g; let m: RegExpExecArray | null, done = false;
      while (!done && (m = re.exec(body))) for (let i = 0; i < m[1].length; i++) if (m[1][i] === ':' && ++c === Number(a[3])) {
        const from = m.index + m[0].indexOf('>') + 1 + i + 1, end = body.indexOf('</w:r>', m.index), rest = m[1].slice(i + 1), rpr = body.slice(body.lastIndexOf('<w:r>', m.index) > body.lastIndexOf('<w:r ', m.index) ? body.lastIndexOf('<w:r>', m.index) : body.lastIndexOf('<w:r ', m.index), m.index).match(/<w:rPr>[\s\S]*?<\/w:rPr>/)?.[0] ?? '';
        if (!rest.trim() && end >= 0 && !/<w:(t|tab|br)\b/.test(body.slice(m.index + m[0].length, end))) add(part, { a: el.a + end + 6, b: el.a + end + 6, t: wRun(` ${s}`, light(rpr)) });
        else add(part, { a: el.a + from, b: el.a + from, t: `</w:t></w:r>${wRun(` ${s}`, light(rpr))}<w:r>${rpr}<w:t xml:space="preserve">` });
        done = true; break;
      }
      continue;
    }
    if (k === 'p') { add(part, { a: el.b - 6, b: el.b - 6, t: wRun((/\s$/.test(visible(body)) ? '' : ' ') + s, lastRpr(body)) }); continue; }
    // Inside a table cell: its paragraphs, without those of a table within it.
    const ps: { a: number; b: number; t: string }[] = []; const re = /<w:tbl>|<\/w:tbl>|<w:p(?:\s[^>]*)?\/>|<w:p(?:\s[^>]*)?>|<\/w:p>/g; let m: RegExpExecArray | null, deep = 0, from = -1, lvl = 0;
    re.lastIndex = el.open.length;
    while ((m = re.exec(body))) {
      if (m[0] === '<w:tbl>') deep++; else if (m[0] === '</w:tbl>') deep--; else if (deep) continue;
      else if (m[0] === '</w:p>') { if (--lvl === 0) ps.push({ a: from, b: m.index + 6, t: body.slice(from, m.index + 6) }); }
      else if (m[0].endsWith('/>')) { if (!lvl) ps.push({ a: m.index, b: m.index + m[0].length, t: m[0] }); }
      else if (lvl++ === 0) from = m.index;
    }
    const full = ps.map((p, i) => (visible(p.t).trim() ? i : -1)).filter((i) => i >= 0);
    const into = (p: (typeof ps)[number], t: string) => (p.t.endsWith('/>') ? add(part, { a: el.a + p.a, b: el.a + p.b, t: p.t.replace(/\s*\/>$/, '>') + t + '</w:p>' }) : add(part, { a: el.a + p.b - 6, b: el.a + p.b - 6, t }));
    if (k === 'v' || k === 't' || !full.length) {
      const p = ps[0]; if (!p) continue;
      // Some blanks have an indent as wide as the cell itself, or one that starts left of it: the entry would be cut off and could not be read.
      const ind = p.t.match(/<w:pPr>[\s\S]*?(<w:ind\b[^>]*\/>)/), wide = Number(body.match(/<w:tcW\b(?=[^>]*w:type="dxa")[^>]*w:w="(\d+)"|<w:tcW\b[^>]*w:w="(\d+)"(?=[^>]*w:type="dxa")/)?.slice(1).find(Boolean)) - 216;
      if (ind && wide > 0) {
        const at = (x: string) => Number(ind[1].match(new RegExp(`w:${x}="(-?\\d+)"`))?.[1] ?? 0), need = Math.min(wide, 110 * Math.max(...s.split(/\s+/).map((x) => x.length)));
        const from = (at('left') || at('start')) + at('firstLine') - at('hanging');
        if (from < -108 || wide - from - (at('right') || at('end')) < need) { const o = el.a + p.a + p.t.indexOf(ind[1]); add(part, { a: o, b: o + ind[1].length, t: '<w:ind w:left="0"/>' }); }
      }
      into(p, wRun(s, markRpr(p.t))); continue;
    }
    const lab = ps[full.at(-1)!], next = ps[full.at(-1)! + 1];
    if (f.type === 'textarea' && next) into(next, wRun(s, markRpr(next.t) || lastRpr(lab.t)));
    else into(lab, wRun((/\s$/.test(visible(lab.t)) ? '' : ' ') + s, lastRpr(lab.t)));
  }
  for (const { part, name, n, got } of lined.values()) {
    const xml = get(part), el = nth(xml, name, n), body = xml.slice(el.a, el.b); const ch: { at: number; c: string }[] = [];
    for (const m of body.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)) { const o = m.index! + m[0].indexOf('>') + 1; for (let i = 0; i < m[1].length; i++) ch.push({ at: o + i, c: m[1][i] }); ch.push({ at: -1, c: '' }); }
    const seq = ch.filter((x) => x.at >= 0), all = seq.map((x) => x.c).join('');
    [...all.matchAll(/_{4,}|[….]{4,}/g)].forEach((m, i) => {
      if (!got.has(i)) return;
      for (let j = m.index!; j < m.index! + m[0].length; j++) add(part, { a: el.a + seq[j].at, b: el.a + seq[j].at + 1, t: j === m.index ? esc(got.get(i)!.replace(/\n/g, ' ')) : '' });
    });
    // Spaces at the edge of a changed text are kept.
    for (const m of body.matchAll(/<w:t>(?=[^<]*[_….])/g)) add(part, { a: el.a + m.index!, b: el.a + m.index! + 5, t: '<w:t xml:space="preserve">' });
  }
  for (const [p, list] of by) {
    const x = get(p), out: string[] = []; let k = 0;
    for (const e of list.map((e, i) => ({ ...e, i })).sort((q, r) => q.a - r.a || q.b - r.b || q.i - r.i)) { out.push(x.slice(k, e.a), e.t); k = Math.max(k, e.b); }
    set(p, out.join('') + x.slice(k));
  }
}
const inBox = (p: string) => `<w:txbxContent><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="200" w:lineRule="exact"/><w:ind w:left="0" w:right="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="000000"/><w:sz w:val="18"/></w:rPr><w:t>${p}</w:t></w:r></w:p></w:txbxContent>`;
function tick(xml: string, a: Addr, on: boolean, add: (e: Edit) => void) {
  const kind = String(a[2]), n = Number(a[3]);
  if (kind === 'sym') { if (!on) return; const e = nth(xml, 'w:sym', n); add({ a: e.a, b: e.b, t: setAttr(setAttr(e.open, 'w:font', 'Wingdings'), 'w:char', 'F0FE') }); }
  else if (kind === 'fld') { const e = nth(xml, 'w:checkBox', n), b = xml.slice(e.a, e.b).replace(/<w:checked(\s[^>]*)?\/>/, '').replace('</w:checkBox>', `<w:checked${on ? '' : ' w:val="0"'}/></w:checkBox>`); add({ a: e.a, b: e.b, t: b }); }
  else if (kind === 'w14') {
    const e = nth(xml, 'w14:checkbox', n), c = xml.indexOf('<w:sdtContent>', e.b), z = xml.indexOf('</w:sdtContent>', c);
    const b = xml.slice(e.a, e.b); add({ a: e.a, b: e.b, t: /<w14:checked\b/.test(b) ? b.replace(/<w14:checked\b[^>]*>/, `<w14:checked w14:val="${on ? 1 : 0}"/>`) : b.replace(/^<w14:checkbox>/, `$&<w14:checked w14:val="${on ? 1 : 0}"/>`) });
    if (c > 0) { const g = xml.slice(c, z).search(/[☐☒☑]/); if (g >= 0) add({ a: c + g, b: c + g + 1, t: on ? '☒' : '☐' }); }
  } else if (kind === 'chr') {
    const e = nth(xml, 'w:t', n), hit = [...xml.slice(e.a, e.b).matchAll(/[☐□❑❏⃞○◉]/g)][Number(a[4])];
    const to = !hit ? '' : /[○◉]/.test(hit[0]) ? (on ? '◉' : '○') : on ? '☒' : hit[0];
    if (hit && to !== hit[0]) add({ a: e.a + hit.index!, b: e.a + hit.index! + 1, t: to });
  } else if (kind === 'wsp') {
    if (!on) return; const e = nth(xml, 'wps:wsp', n), b = xml.slice(e.a, e.b).replace(/<wps:txbx\b[\s\S]*?<\/wps:txbx>/, '');
    add({ a: e.a, b: e.b, t: b.replace(/<wps:bodyPr\b[^>]*?(\/?)>/, (_, s) => `<wps:txbx>${inBox(TICK)}</wps:txbx><wps:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"${s}>`) });
  } else if (kind === 'vml') {
    if (!on) return; const all = [...xml.matchAll(/<v:(rect|oval)(?:\s[^>]*)?>/g)][n]; if (!all) return;
    const t = `<v:textbox inset="0,0,0,0">${inBox(TICK)}</v:textbox>`;
    if (all[0].endsWith('/>')) add({ a: all.index!, b: all.index! + all[0].length, t: `${all[0].replace(/\s*\/>$/, '>')}${t}</v:${all[1]}>` });
    else { const z = xml.indexOf(`</v:${all[1]}>`, all.index!), b = xml.slice(all.index!, z).replace(/<v:textbox\b[\s\S]*?<\/v:textbox>|<v:textbox\b[^>]*\/>/, ''); add({ a: all.index!, b: z, t: b + t }); }
  }
}
