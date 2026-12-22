// Fills the PDF formats. Form fields stay open for signatures; places without a form field get printed text.
import type { FillDef, Values } from './formfill';
import { showDate } from './formfill';

export async function fillPdf(bytes: Uint8Array, def: Pick<FillDef, 'fields' | 'map'>, values: Values): Promise<{ file: Uint8Array; notPlaced: string[]; odd: boolean }> {
  const { PDFDocument, StandardFonts, PDFTextField, PDFCheckBox, PDFRadioGroup, rgb } = await import('pdf-lib');
  const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true }), form = pdf.getForm(), font = await pdf.embedFont(StandardFonts.Helvetica), ink = rgb(0, 0, 0.55);
  const notPlaced: string[] = []; let odd = false; const used = new Set<ReturnType<typeof form.getField>>();
  // The letters of a PDF form cover Western characters only; others are replaced and reported.
  const safe = (s: string) => [...s.replace(/\r\n?/g, '\n').replace(/[\t\u00a0]/g, ' ').replace(/[\u0000-\u0009\u000b-\u001f]/g, '')].map((c) => { if (c === '\n') return c; try { font.encodeText(c); return c; } catch { odd = true; return '?'; } }).join('');
  const wrap = (s: string, size: number, w: number) => s.split('\n').flatMap((p) => { const out: string[] = []; let l = ''; for (const x of p.split(' ')) { const t = l ? `${l} ${x}` : x; if (l && font.widthOfTextAtSize(t, size) > w) { out.push(l); l = x; } else l = t; } return [...out, l]; });
  for (const f of def.fields) {
    const v = values[f.key], at = def.map[f.key];
    if (f.type === 'signature' || v === undefined || v === null || v === '' || !at) continue;
    const s = typeof v === 'boolean' ? '' : safe(f.type === 'date' ? showDate(v) : v);
    for (const a of at) try {
      if (a[0] === 'x') {
        if (v === false) continue;
        const [, p, x0, y0, x1, y1] = a.map(Number), page = pdf.getPage(p), H = page.getHeight(), w = x1 - x0, h = y1 - y0;
        if (v === true) { const cx = (x0 + x1) / 2, cy = H - (y0 + y1) / 2; page.drawLine({ start: { x: cx - 5, y: cy }, end: { x: cx - 1.5, y: cy - 4 }, thickness: 1.6, color: ink }); page.drawLine({ start: { x: cx - 1.5, y: cy - 4 }, end: { x: cx + 6, y: cy + 5 }, thickness: 1.6, color: ink }); continue; }
        let size = 10; while (size > 4.5 && (wrap(s, size, w).length * size * 1.18 > h + 1 || wrap(s, size, w).some((l) => font.widthOfTextAtSize(l, size) > w))) size -= 0.5;
        const ls = wrap(s, size, w), top = ls.length === 1 ? (h - size) / 2 : 0;
        ls.forEach((l, i) => page.drawText(l, { x: x0, y: H - y0 - top - size * 0.85 - i * size * 1.18, size, font, color: ink }));
        continue;
      }
      const field = form.getField(String(a[1])); used.add(field);
      if (field instanceof PDFCheckBox) { if (v) field.check(); else field.uncheck(); }
      else if (field instanceof PDFRadioGroup) { if (v) field.select(String(a[2])); }
      else if (field instanceof PDFTextField) {
        if (field.isRichFormatted()) field.disableRichFormatting();
        const max = field.getMaxLength(); if (max !== undefined && s.length > max) field.setMaxLength(s.length);
        const box = field.acroField.getWidgets()[0].getRectangle(), many = box.height > 28;
        if (many) field.enableMultiline();
        field.setText(many ? s : s.replace(/\n/g, ' '));
        let size = 10; const w = box.width - 6, h = box.height - 4;
        while (size > 4.5 && (many ? wrap(s, size, w).length * size * 1.2 > h : font.widthOfTextAtSize(s.replace(/\n/g, ' '), size) > w)) size -= 0.5;
        field.setFontSize(size);
      } else notPlaced.push(f.key);
    } catch { notPlaced.push(f.key); }
  }
  // Only the filled fields are drawn again: the empty ones of the blank stay as they are (some cannot be read by pdf-lib).
  for (const f of used) if (f.needsAppearancesUpdate()) f.defaultUpdateAppearances(font);
  return { file: await pdf.save({ updateFieldAppearances: false }), notPlaced, odd };
}
