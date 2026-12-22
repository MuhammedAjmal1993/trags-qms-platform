"""Free room beside the entry cells of an Excel format.

wide: cells with line wrapping that are narrower than the empty, borderless cells beside them. A person would type
      over these cells or join them; the fill program joins them when an entry needs more than one line.
fit:  the width (in characters) for a date behind a label, up to the next entry or the edge of the printed page.

A date whose own cell is too narrow is moved to the joined empty area directly beside it, on the same line of the
form: that is where the blank has the room (and the date format) for it. moved lists these for the report.
"""
import re, warnings, zipfile
import openpyxl
from openpyxl.utils import range_boundaries as rb, get_column_letter as L

moved = []
AREA = re.compile(r'\$?[A-Z]+\$?\d+:\$?[A-Z]+\$?\d+')


def sheets(path):
    with zipfile.ZipFile(path) as z:
        book, rel = z.read('xl/workbook.xml').decode('utf8'), z.read('xl/_rels/workbook.xml.rels').decode('utf8')
    target = {re.search(r'\bId="([^"]+)"', r)[1]: re.search(r'Target="([^"]+)"', r)[1] for r in re.findall(r'<Relationship [^>]+>', rel)}
    return ['xl/' + target[re.search(r'r:id="([^"]+)"', s)[1]].removeprefix('/').removeprefix('xl/') for s in re.findall(r'<sheet [^>]+>', book)]


def room(path, form, amap):
    with warnings.catch_warnings():
        warnings.simplefilter('ignore'); book = openpyxl.load_workbook(path)
    info = {}
    for part, ws in zip(sheets(path), book._sheets):
        if not hasattr(ws, 'merged_cells'): continue
        tables = [rb(t.ref if hasattr(t, 'ref') else t) for t in ws.tables.values()]
        edge = max([rb(q.replace('$', ''))[2] for q in AREA.findall(ws.print_area or '')] or [0])
        info[part] = (ws, [rb(str(m)) for m in ws.merged_cells.ranges], tables, edge or ws.max_column)
    used = {(a[1], a[2]) for v in amap.values() for a in v if a[0] in 'vlutw'}
    wide, fit = {}, {}; moved.clear()
    for f in form['fields']:
        for a in amap.get(f['key'], []):
            if a[0] not in 'vl' or f['type'] in ('check', 'signature'): continue
            ws, merged, tables, edge = info[a[1]]; c = ws[a[2]]; within = lambda boxes, col: any(b[0] <= col <= b[2] and b[1] <= c.row <= b[3] for b in boxes)
            if within(merged, c.column) or within(tables, c.column): continue
            def width(k):
                d = next((v for v in ws.column_dimensions.values() if v.min and v.min <= k <= v.max), None)
                return 0 if d and d.hidden else d.width if d and d.width else ws.sheet_format.defaultColWidth or 9.14
            wrap, k = bool(c.alignment.wrap_text), c.column
            while k < edge:
                q, n = ws.cell(c.row, k), ws.cell(c.row, k + 1)
                line = (q.border.right and q.border.right.style) or (n.border.left and n.border.left.style)
                if (wrap and line) or n.value is not None or (a[1], n.coordinate) in used or within(merged, k + 1): break
                k += 1
            space = sum(width(q) for q in range(c.column, k + 1)); text = len(str(c.value or '')) + 1 if a[0] == 'l' else 0; size = (c.font.sz or 11) / 11
            short = f['type'] == 'date' and (text + 11) * size > space
            box = next((b for b in merged if b[0] == k + 1 and b[1] == c.row), None) if short and k < edge else None
            if box and ws.cell(c.row, box[0]).value is None and not any((a[1], f'{L(x)}{y}') in used for y in range(box[1], box[3] + 1) for x in range(box[0], box[2] + 1)) \
                    and not (ws.cell(c.row, k).border.right.style or ws.cell(c.row, box[0]).border.left.style) and sum(width(x) for x in range(box[0], box[2] + 1)) > (11 * size if a[0] == 'l' else space):
                to = f'{L(box[0])}{c.row}'; moved.append((f['key'], a[0], a[2], to)); used.add((a[1], to)); a[0], a[2] = 'v', to; continue
            if wrap and k > c.column: wide.setdefault(a[1], {})[a[2]] = f'{L(k)}{c.row}'
            elif a[0] == 'l' and f['type'] == 'date' and not wrap: fit.setdefault(a[1], {})[a[2]] = round(space, 1)
    return {k: v for k, v in (('wide', wide), ('fit', fit)) if v}
