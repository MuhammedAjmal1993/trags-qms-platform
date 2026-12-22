// Fills a PowerPoint master with the figures of a report. The master is an ordinary .pptx whose shapes carry names
// (PowerPoint: Home > Arrange > Selection Pane), so its design can be changed without touching the program.
//   t:<field>                       text. "t:<field> @<bar>" also moves with the end of that bar
//   b:<group>:<right|up>:<field>    bar, drawn at its full length in the master; the group shares one scale
//   s:<group>:right:<stack>:<field> part of a stacked bar; the parts together show the full length in the master
//   d:<list>                        ring; its colours are the fills of x:<list>.1, x:<list>.2 ...
//   x:<field>                       marker or line that belongs to t:<field>; removed with it when the text is empty
// Any other name is left as it is.
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

export interface FillData { text: Record<string, string | string[]>; values: Record<string, number | null>; donuts: Record<string, number[]>; notes: Record<number, string> }
export interface FillResult { file: Uint8Array; unknown: string[]; missing: string[] }

const PT = 12700;
const SHAPE = /<p:(sp|pic|cxnSp)\b[^>]*>[\s\S]*?<\/p:\1>/g;
const BOX = /<a:off x="(-?\d+)" y="(-?\d+)"\s*\/>\s*<a:ext cx="(\d+)" cy="(\d+)"\s*\/>/;
/** One line of plain text: line breaks become spaces, and characters that would make the file unreadable are removed. */
const plain = (s: string) => s.replace(/[\t\n\v\f\r\u0085\u2028\u2029]+/g, ' ').replace(/[\u0000-\u001f\u007f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');
const esc = (s: string) => plain(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unesc = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
const nameOf = (s: string) => unesc(s.match(/<p:cNvPr\b[^>]*?\bname="([^"]*)"/)?.[1] ?? '');
const colorOf = (s?: string) => { const m = s?.match(/<a:srgbClr val="(\w{6})"/); return m ? `#${m[1]}` : null; };
type Box = [number, number, number, number];
const boxOf = (s: string): Box | null => { const m = s.match(BOX); return m ? (m.slice(1).map(Number) as Box) : null; };
const place = (s: string, [x, y, w, h]: Box) => s.replace(BOX, `<a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(w)}" cy="${Math.round(h)}"/>`);

function open(master: Uint8Array): Record<string, Uint8Array> {
  let z: Record<string, Uint8Array> = {};
  try { z = unzipSync(master); } catch { /* reported below */ }
  if (!z['ppt/presentation.xml']) throw new Error('This file is not a PowerPoint presentation (.pptx).');
  return z;
}
/** Slide files in the order they are shown. */
function slidePaths(z: Record<string, Uint8Array>): string[] {
  const rels = strFromU8(z['ppt/_rels/presentation.xml.rels'] ?? new Uint8Array());
  const target = new Map([...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => [m[0].match(/\bId="([^"]+)"/)?.[1], m[0].match(/\bTarget="([^"]+)"/)?.[1]]));
  return [...strFromU8(z['ppt/presentation.xml']).matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)].map((m) => `ppt/${(target.get(m[1]) ?? '').replace(/^\/?(ppt\/)?/, '')}`).filter((p) => z[p]);
}
function relTarget(z: Record<string, Uint8Array>, slide: string, test: RegExp): string | null {
  const rels = z[slide.replace(/([^/]+)$/, '_rels/$1.rels')];
  if (!rels) return null;
  for (const m of strFromU8(rels).matchAll(/<Relationship\b[^>]*>/g)) if (test.test(m[0])) return `ppt/${(m[0].match(/\bTarget="([^"]+)"/)?.[1] ?? '').replace(/^\.\.\//, '')}`;
  return null;
}
const checkGroups = (xml: string, n: number) => { if (/<p:grpSp\b/.test(xml)) throw new Error(`Slide ${n} has grouped shapes. In PowerPoint, select them and choose Ungroup, then upload the file again.`); };

export function readNames(master: Uint8Array): string[] {
  const z = open(master);
  return slidePaths(z).flatMap((p) => [...strFromU8(z[p]).matchAll(SHAPE)].map((m) => nameOf(m[0]))).filter((n) => /^[tbsdx]:/.test(n)).sort();
}

// ---------- text ----------
// Letter widths of Inter (thousandths of the text size), from space to "~", then · … – — −.
const WIDTHS = ['281 288 466 633 642 982 644 300 365 365 501 662 288 460 288 360 631 407 610 618 646 593 620 566 619 620 288 302 662 662 662 511 966 690 654 730 722 601 590 746 743 269 571 672 565 903 753 765 639 765 644 642 646 744 690 985 682 679 629 365 360 365 471 456 323 562 612 571 612 583 370 613 591 242 242 549 242 876 591 600 612 612 376 528 327 591 562 818 546 562 552 426 333 426 662', '237 338 552 649 655 1016 672 339 377 377 559 679 334 468 334 388 674 431 630 646 676 622 649 582 651 649 334 343 679 679 679 560 1016 747 662 740 722 607 587 750 747 281 584 719 565 932 762 771 648 777 657 655 667 732 747 1038 738 731 664 377 388 377 487 476 365 581 630 588 630 596 398 632 623 271 271 580 271 913 623 613 630 630 407 560 366 623 600 850 580 602 573 469 372 469 679'].map((t) => t.split(' ').map(Number));
const SPECIAL: Record<string, [number, number]> = { '·': [288, 334], '…': [864, 1002], '–': [500, 500], '—': [1000, 1000], '−': [662, 679] };
/** Width of a text in points, with 1% to spare. */
export function textWidth(t: string, size: number, bold: boolean): number {
  let w = 0;
  for (const c of t) w += SPECIAL[c]?.[bold ? 1 : 0] ?? WIDTHS[bold ? 1 : 0][c.charCodeAt(0) - 32] ?? 680;
  return (w / 1000) * size * 1.01;
}
/** Cuts a text to the lines its box can hold, ending in "…". */
function fit(t: string, width: number, height: number, size: number, bold: boolean): string {
  const lines = Math.max(1, Math.floor(height / (size * 1.2)));
  const holds = (x: string) => {
    let n = 1, line = '';
    for (const word of x.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (textWidth(next, size, bold) <= width) { line = next; continue; }
      if (!line || textWidth(word, size, bold) > width) return false;
      line = word; n++;
    }
    return n <= lines;
  };
  if (holds(t)) return t;
  let kept = t;
  do { const word = kept.replace(/[\s·,:;-]*\s\S*$/, ''); kept = word !== kept && word ? word : kept.slice(0, -1); } while (kept && !holds(`${kept}…`));
  return `${kept}…`;
}
const RUN = /<a:r>[\s\S]*?<\/a:r>/g;
function setText(s: string, value: string | string[]): string {
  const pieces = (Array.isArray(value) ? value : [value]).map(plain);
  const box = boxOf(s)!, body = s.match(/<a:bodyPr\b[^>]*>/)?.[0] ?? '', first = s.match(/<a:rPr\b[^>]*>/)?.[0] ?? '';
  if (!/wrap="none"/.test(body)) {
    const inset = (k: string) => Number(body.match(new RegExp(`\\b${k}="(\\d+)"`))?.[1] ?? 91440);
    const all = pieces.join(''), size = Number(first.match(/\bsz="(\d+)"/)?.[1] ?? 1800) / 100;
    const cut = fit(all, (box[2] - inset('lIns') - inset('rIns')) / PT, box[3] / PT, size, pieces.length === 1 && /\bb="1"/.test(first));
    if (cut !== all) { const head = pieces.slice(0, -1).join(''); if (cut.length > head.length) pieces[pieces.length - 1] = cut.slice(head.length); else pieces.splice(0, pieces.length, cut); }
  }
  // A tag (coloured, centred, one line) takes the width of its text; its right edge stays.
  if (/wrap="none"/.test(body) && /algn="ctr"/.test(s) && /<\/a:prstGeom>\s*<a:solidFill>/.test(s)) {
    const size = Number(first.match(/\bsz="(\d+)"/)?.[1] ?? 1800) / 100, bold = /\bb="1"/.test(first);
    const w = (textWidth(pieces.join(''), size, bold) + size * 1.6) * PT;
    s = place(s, [box[0] + box[2] - w, box[1], w, box[3]]);
  }
  // A line that ends at the right edge of its box may not run into the text on its left. Short boxes hold figures.
  else if (/wrap="none"/.test(body) && /algn="r"/.test(s) && box[2] >= 100 * PT) {
    const size = Number(first.match(/\bsz="(\d+)"/)?.[1] ?? 1800) / 100, all = pieces.join(''), cut = fit(all, box[2] / PT, size * 1.2, size, /\bb="1"/.test(first)); if (cut !== all) pieces.splice(0, pieces.length, cut);
  }
  const runs = s.match(RUN)?.length ?? 0;
  if (pieces.length > runs) pieces.splice(Math.max(runs - 1, 0), pieces.length, pieces.slice(Math.max(runs - 1, 0)).join(''));
  let i = 0;
  const out = s.replace(RUN, (r) => { const p = pieces[i++]; return p === undefined ? '' : r.replace(/<a:t>[\s\S]*?<\/a:t>|<a:t\s*\/>/, () => `<a:t>${esc(p)}</a:t>`); });
  // Paragraphs left without text would show as empty lines.
  let n = 0;
  return out.replace(/<a:p>[\s\S]*?<\/a:p>/g, (p) => (n++ && !/<a:r>/.test(p) ? '' : p));
}

// ---------- drawing ----------
const custom = (w: number, h: number, path: string) => `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${w}" h="${h}">${path}<a:close/></a:path></a:pathLst></a:custGeom>`;
const pt = (x: number, y: number) => `<a:pt x="${Math.round(x)}" y="${Math.round(y)}"/>`;
const to = (x: number, y: number) => `<a:lnTo>${pt(x, y)}</a:lnTo>`;
const curve = (...p: number[]) => `<a:cubicBezTo>${pt(p[0], p[1])}${pt(p[2], p[3])}${pt(p[4], p[5])}</a:cubicBezTo>`;
/** A bar part: rounded only at the outer ends of the whole bar. */
function part(w: number, h: number, left: boolean, right: boolean): string {
  const W = Math.round(w), H = Math.round(h), r = Math.min(3 * PT, W / 2, H / 2), l = left ? r : 0, q = right ? r : 0, k = 0.4477;
  return custom(W, H, `<a:moveTo>${pt(l, 0)}</a:moveTo>${to(W - q, 0)}${q ? curve(W - q * k, 0, W, q * k, W, q) : ''}${to(W, H - q)}${q ? curve(W, H - q * k, W - q * k, H, W - q, H) : ''}${to(l, H)}${l ? curve(l * k, H, 0, H - l * k, 0, H - l) : ''}${to(0, l)}${l ? curve(0, l * k, l * k, 0, l, 0) : ''}`);
}
const OUTER = 0.4636, INNER = 0.3; // radii of the ring, as part of its box
function ring(id: number, name: string, box: Box, from: number, share: number, color: string): string {
  const d = box[2], c = d / 2, R = d * OUTER, r = d * INNER;
  const at = (radius: number, turn: number) => pt(c + radius * Math.sin(turn * 2 * Math.PI), c - radius * Math.cos(turn * 2 * Math.PI));
  const deg = (turn: number) => Math.round(((turn * 360 + 270) % 360) * 60000);
  const arc = (radius: number, start: number, sweep: number) => `<a:arcTo wR="${Math.round(radius)}" hR="${Math.round(radius)}" stAng="${deg(start)}" swAng="${Math.round(sweep * 21600000)}"/>`;
  // Two half arcs: a single arc of a full turn would draw nothing.
  const path = `<a:moveTo>${at(R, from)}</a:moveTo>${arc(R, from, share / 2)}${arc(R, from + share / 2, share / 2)}<a:lnTo>${at(r, from + share)}</a:lnTo>${arc(r, from + share, -share / 2)}${arc(r, from + share / 2, -share / 2)}`;
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${esc(name)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${box[0]}" y="${box[1]}"/><a:ext cx="${box[2]}" cy="${box[3]}"/></a:xfrm>${custom(d, d, path)}<a:solidFill><a:srgbClr val="${color.slice(1)}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`;
}

export function fillPptx(master: Uint8Array, data: FillData): FillResult {
  const z = open(master);
  const seen = new Set<string>(), unknown = new Set<string>();
  const empty = (f: string) => { const t = data.text[f]; return t === undefined || (Array.isArray(t) ? t.join('') : t).trim() === ''; };
  slidePaths(z).forEach((path, index) => {
    let xml = strFromU8(z[path]);
    checkGroups(xml, index + 1);
    const shapes = [...xml.matchAll(SHAPE)].map((m) => ({ xml: m[0], name: nameOf(m[0]) }));
    let nextId = Math.max(0, ...[...xml.matchAll(/<p:cNvPr\b[^>]*?\bid="(\d+)"/g)].map((m) => +m[1])) + 1;

    // Bars and stacks: full size in the master, and the largest total of each group.
    const full = new Map<string, Box>(), end = new Map<string, Box>(), total = new Map<string, number>(), biggest = new Map<string, number>(), dirs = new Map<string, string>();
    const partsOf = new Map<string, string[]>();
    const num = (f: string) => { const v = data.values[f]; return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0; };
    for (const s of shapes) {
      const [type, group, dir, a, b] = s.name.split(':'); const box = boxOf(s.xml);
      if ((type !== 'b' && type !== 's') || !box) continue;
      const field = type === 'b' ? a : b, old = full.get(a);
      if (!(field in data.values)) unknown.add(field);
      full.set(a, old ? [Math.min(old[0], box[0]), old[1], Math.max(old[0] + old[2], box[0] + box[2]) - Math.min(old[0], box[0]), old[3]] : box);
      dirs.set(a, dir); total.set(a, (total.get(a) ?? 0) + num(field)); partsOf.set(a, [...(partsOf.get(a) ?? []), field]);
      biggest.set(group, Math.max(biggest.get(group) ?? 0, total.get(a)!));
    }
    const groupOf = new Map(shapes.filter((s) => /^[bs]:/.test(s.name)).map((s) => { const p = s.name.split(':'); return [p[3], p[1]]; }));
    for (const [key, box] of full) {
      const most = biggest.get(groupOf.get(key)!) || 1, share = total.get(key)! / most, [x, y, w, h] = box;
      const len = (n: number) => (share > 0 ? Math.max(n * share, 2 * PT) : 0);
      end.set(key, dirs.get(key) === 'up' ? [x, y + h - len(h), w, len(h)] : [x, y, len(w), h]);
    }
    const colors = new Map(shapes.filter((s) => s.name.startsWith('x:')).map((s) => [s.name.slice(2), colorOf(s.xml.match(/<p:spPr>[\s\S]*?<\/p:spPr>/)?.[0]) ?? '#1F5BE0']));

    let i = 0;
    xml = xml.replace(SHAPE, (raw) => {
      const { name } = shapes[i++], [type, group, , a, b] = name.split(':');
      if (type === 't') {
        const [field, bar] = name.slice(2).split(' @'); seen.add(field);
        if (!(field in data.text)) { unknown.add(field); return raw; }
        if (empty(field)) return '';
        let s = setText(raw, data.text[field]);
        if (bar && full.has(bar)) { const m = full.get(bar)!, e = end.get(bar)!, t = boxOf(s)!; s = place(s, dirs.get(bar) === 'up' ? [t[0], t[1] + e[1] - m[1], t[2], t[3]] : [t[0] + e[0] + e[2] - m[0] - m[2], t[1], t[2], t[3]]); }
        return s;
      }
      if (type === 'x') { const f = name.slice(2); return f in data.text && empty(f) ? '' : raw; }
      if (type === 'b') { seen.add(a); if (!(a in data.values)) return raw; if (!total.get(a)) return ''; const m = full.get(a)!, e = end.get(a)!; return place(raw, e).replace(/(name="adj" fmla="val )(\d+)/, (_, h, v) => `${h}${Math.min(50000, Math.round((Number(v) * Math.min(m[2], m[3])) / Math.min(e[2], e[3])))}`); }
      if (type === 's') {
        seen.add(b); if (!(b in data.values)) return raw;
        const v = num(b); if (!v) return '';
        const e = end.get(a)!, list = partsOf.get(a)!.filter((f) => num(f)), before = list.slice(0, list.indexOf(b)).reduce((t, f) => t + num(f), 0), all = total.get(a)!;
        const w = (e[2] * v) / all;
        return place(raw, [e[0] + (e[2] * before) / all, e[1], w, e[3]]).replace(/<a:prstGeom\b[\s\S]*?<\/a:prstGeom>|<a:custGeom>[\s\S]*?<\/a:custGeom>/, () => part(w, e[3], list[0] === b, list[list.length - 1] === b));
      }
      if (type === 'd') {
        const values = data.donuts[group]; seen.add(group); if (!values) { unknown.add(group); return raw; }
        const all = values.reduce((t, v) => t + Math.max(0, v), 0), box = boxOf(raw)!; let from = 0;
        return values.map((v, k) => { if (v <= 0 || !all) return ''; const s = ring(nextId++, `${name} part ${k + 1}`, box, from, v / all, colors.get(`${group}.${k + 1}`) ?? '#8A97AD'); from += v / all; return s; }).join('');
      }
      return raw;
    });
    z[path] = strToU8(xml);

    const note = data.notes[index + 1], notesPath = relTarget(z, path, /notesSlide/);
    if (note !== undefined && notesPath && z[notesPath]) {
      z[notesPath] = strToU8(strFromU8(z[notesPath]).replace(SHAPE, (s) => (/<p:ph\b[^>]*type="body"/.test(s) ? s.replace(/(<a:lstStyle\s*\/>|<a:lstStyle>[\s\S]*?<\/a:lstStyle>|<a:bodyPr\b[^>]*\/>)?\s*<a:p>[\s\S]*<\/a:p>/, (_, head) => `${head ?? ''}<a:p><a:r><a:rPr lang="en-US"/><a:t>${esc(note)}</a:t></a:r></a:p>`) : s)));
    }
  });
  const missing = [...Object.keys(data.text), ...Object.keys(data.values), ...Object.keys(data.donuts)].filter((k) => !seen.has(k));
  return { file: zipSync(z, { level: 6 }), unknown: [...unknown], missing };
}

/** The fonts stored inside the file (Embedded OpenType, not compressed), so that the preview and the PDF use the same letters. */
export function fontsOf(file: Uint8Array): { family: string; weight: 400 | 700; data: Uint8Array }[] {
  const z = open(file), rels = strFromU8(z['ppt/_rels/presentation.xml.rels'] ?? new Uint8Array());
  return [...strFromU8(z['ppt/presentation.xml']).matchAll(/<p:embeddedFont>[\s\S]*?<\/p:embeddedFont>/g)].flatMap(({ 0: f }) => {
    const family = f.match(/typeface="([^"]+)"/)?.[1] ?? '';
    return (['regular', 'bold'] as const).flatMap((k) => {
      const id = f.match(new RegExp(`<p:${k} r:id="([^"]+)"`))?.[1], rel = id && [...rels.matchAll(/<Relationship\b[^>]*>/g)].find((m) => m[0].includes(`Id="${id}"`))?.[0], d = rel ? z[`ppt/${rel.match(/Target="([^"]+)"/)?.[1]}`] : undefined;
      if (!d || d.length < 200) return [];
      const v = new DataView(d.buffer, d.byteOffset, d.byteLength), size = v.getUint32(4, true);
      return v.getUint32(12, true) & 0x10000004 ? [] : [{ family, weight: k === 'bold' ? 700 as const : 400 as const, data: d.slice(d.length - size) }];
    });
  });
}

// ---------- reading, for the preview on the screen ----------
export interface TextRun { text: string; size: number; bold: boolean; color: string; font: string; spacing: number }
export interface SlideShape { name: string; x: number; y: number; w: number; h: number; fill: string | null; path: string | null; radius: number; line: { color: string; width: number } | null; image: Uint8Array | null; text: { runs: TextRun[]; align: 'left' | 'center' | 'right'; anchor: 'top' | 'middle' | 'bottom'; wrap: boolean; lineHeight: number | null } | null }
export interface Slide { width: number; height: number; background: string; shapes: SlideShape[] }

/** Turns a drawn path into an SVG path in points. */
function svgPath(geom: string, w: number, h: number): string | null {
  const p = geom.match(/<a:path\b([^>]*)>([\s\S]*?)<\/a:path>/);
  if (!p) return null;
  const pw = Number(p[1].match(/\bw="(\d+)"/)?.[1]) || w * PT, ph = Number(p[1].match(/\bh="(\d+)"/)?.[1]) || h * PT, sx = w / pw, sy = h / ph;
  let out = '', cx = 0, cy = 0; const r2 = (n: number) => Math.round(n * 100) / 100;
  for (const c of p[2].matchAll(/<a:(moveTo|lnTo|cubicBezTo|arcTo|close)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/a:\1>)/g)) {
    const pts = [...(c[3] ?? '').matchAll(/x="(-?\d+)" y="(-?\d+)"/g)].map((m) => [Number(m[1]) * sx, Number(m[2]) * sy]);
    if (c[1] === 'close') { out += 'Z'; continue; }
    if (c[1] === 'arcTo') {
      const at = (k: string) => Number(c[2].match(new RegExp(`\\b${k}="(-?\\d+)"`))?.[1] ?? 0), rx = at('wR') * sx, ry = at('hR') * sy, st = (at('stAng') / 60000) * (Math.PI / 180), sw = (at('swAng') / 60000) * (Math.PI / 180);
      cx += rx * (Math.cos(st + sw) - Math.cos(st)); cy += ry * (Math.sin(st + sw) - Math.sin(st));
      out += `A${r2(rx)} ${r2(ry)} 0 ${Math.abs(sw) > Math.PI ? 1 : 0} ${sw > 0 ? 1 : 0} ${r2(cx)} ${r2(cy)}`; continue;
    }
    out += (c[1] === 'moveTo' ? 'M' : c[1] === 'lnTo' ? 'L' : 'C') + pts.map(([x, y]) => `${r2(x)} ${r2(y)}`).join(' ');
    [cx, cy] = pts[pts.length - 1] ?? [cx, cy];
  }
  return out;
}

export function slidesOf(file: Uint8Array): Slide[] {
  const z = open(file), size = strFromU8(z['ppt/presentation.xml']).match(/<p:sldSz\b[^>]*cx="(\d+)"[^>]*cy="(\d+)"/);
  return slidePaths(z).map((path, index) => {
    const xml = strFromU8(z[path]); checkGroups(xml, index + 1);
    const shapes = [...xml.matchAll(SHAPE)].flatMap(({ 0: s }): SlideShape[] => {
      const box = boxOf(s); if (!box) return [];
      const [x, y, w, h] = box.map((v) => v / PT), props = s.match(/<p:spPr\b[^>]*>[\s\S]*?<\/p:spPr>/)?.[0] ?? '', ln = props.match(/<a:ln\b[^>]*>[\s\S]*?<\/a:ln>/)?.[0], area = props.replace(/<a:ln\b[\s\S]*?<\/a:ln>/, '').replace(/<a:effectLst>[\s\S]*?<\/a:effectLst>/, '');
      const lineColor = colorOf(ln), kind = props.match(/prst="(\w+)"/)?.[1], adj = Number(props.match(/fmla="val (\d+)"/)?.[1] ?? 16667);
      const body = s.match(/<p:txBody>[\s\S]*<\/p:txBody>/)?.[0], runs = [...(body ?? '').matchAll(/<a:(r|fld)\b[^>]*>[\s\S]*?<\/a:\1>/g)].map(({ 0: r }): TextRun => ({
        text: unesc(r.match(/<a:t>([\s\S]*?)<\/a:t>/)?.[1] ?? ''), size: Number(r.match(/<a:rPr\b[^>]*\bsz="(\d+)"/)?.[1] ?? 1800) / 100, bold: /<a:rPr\b[^>]*\bb="1"/.test(r), color: colorOf(r) ?? '#000000', font: r.match(/<a:latin typeface="([^"]+)"/)?.[1] ?? 'Inter', spacing: Number(r.match(/<a:rPr\b[^>]*\bspc="(-?\d+)"/)?.[1] ?? 0) / 100,
      }));
      const rid = s.startsWith('<p:pic') ? s.match(/r:embed="([^"]+)"/)?.[1] : null, media = rid ? relTarget(z, path, new RegExp(`\\bId="${rid}"`)) : null;
      const algn = body?.match(/<a:pPr\b[^>]*\balgn="(\w+)"/)?.[1], anchor = body?.match(/\banchor="(\w+)"/)?.[1], spc = body?.match(/<a:spcPts val="(\d+)"/)?.[1];
      return [{ name: nameOf(s), x, y, w, h, fill: /<a:noFill\s*\/>/.test(area) ? null : colorOf(area.replace(/<a:(?:prst|cust)Geom[\s\S]*?<\/a:(?:prst|cust)Geom>/, '')), path: svgPath(area, w, h), radius: kind === 'roundRect' ? (Math.min(w, h) * Math.min(adj, 50000)) / 100000 : 0,
        line: ln && lineColor && !/<a:noFill/.test(ln) ? { color: lineColor, width: Number(ln.match(/\bw="(\d+)"/)?.[1] ?? 9525) / PT } : null, image: (media && z[media]) || null,
        text: runs.length ? { runs, align: algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : 'left', anchor: anchor === 'ctr' ? 'middle' : anchor === 'b' ? 'bottom' : 'top', wrap: !/wrap="none"/.test(body!), lineHeight: spc ? Number(spc) / 100 : null } : null }];
    });
    return { width: Number(size?.[1] ?? 12192000) / PT, height: Number(size?.[2] ?? 6858000) / PT, background: colorOf(xml.match(/<p:bg>[\s\S]*?<\/p:bg>/)?.[0]) ?? '#FFFFFF', shapes };
  });
}
