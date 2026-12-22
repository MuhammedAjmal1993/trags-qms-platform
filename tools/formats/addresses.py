"""Finds, for every field of a screen form, the exact place of that field in the controlled Excel or Word file.

The screen forms (Digital Format Library/forms/*.json) carry the layout but not the address. The address is rebuilt by
lining up the printed texts of the form with the texts of the file. A field whose place is not certain is reported and
left out of the map: it is never written somewhere by guessing.

Address kinds (first item), used by src/lib/formfill.ts:
  Excel  v part cell            the value cell                Word  v part n            the nth <w:tc>, empty cell
         l part cell            value after the label               l part n            value after the label in the nth <w:tc>
         u part cell i          the ith line of underscores         p part n            value after the label in the nth <w:p>
         t part cell            tick in an own cell                 u/q part n i        the ith underscore line in the nth tc / p
         c part vml shape link  form control check box              t part n            tick in an own cell
         w part cell            box printed with the Wingdings font  m/n part n i  after the ith colon in the nth tc / p
         s part id              drawn square                        g part kind n       nth symbol / check field / box / square
"""
import re, html, zipfile, posixpath, collections
from lxml import etree

S = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
R = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
XD = '{http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing}'
W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
W14 = '{http://schemas.microsoft.com/office/word/2010/wordml}'
WPS = '{http://schemas.microsoft.com/office/word/2010/wordprocessingShape}'
V = '{urn:schemas-microsoft-com:vml}'
A = '{http://schemas.openxmlformats.org/drawingml/2006/main}'
MC = '{http://schemas.openxmlformats.org/markup-compatibility/2006}'
GLYPH = '☐□❑❏⃞○◉'
LINE = re.compile(r'_{4,}')
norm = lambda s: re.sub(r'[\W_]+', '', str(s or '')).lower()


def col(n):
    s = ''
    while n: n, r = divmod(n - 1, 26); s = chr(65 + r) + s
    return s


def ref(a):
    m = re.match(r'\$?([A-Z]+)\$?(\d+)', a); n = 0
    for ch in m[1]: n = n * 26 + ord(ch) - 64
    return int(m[2]), n


def rels(z, part):
    p = posixpath.join(posixpath.dirname(part), '_rels', posixpath.basename(part) + '.rels')
    if p not in z.namelist(): return {}
    return {r.get('Id'): (r.get('Type').rsplit('/', 1)[1], posixpath.normpath(posixpath.join(posixpath.dirname(part), r.get('Target'))) if not r.get('Target').startswith('/') else r.get('Target')[1:])
            for r in etree.fromstring(z.read(p)) if r.get('TargetMode') != 'External'}


# ---------------------------------------------------------------- Excel
class Sheet:
    def __init__(self, z, part, strings):
        self.part = part; root = etree.fromstring(z.read(part)); self.cells = {}; self.formula = set(); self.number = set()
        self.hidden_rows = set(); self.hidden_cols = set(); self.max = 0; self.maxc = 0; self.w = {}; self.h = {}
        d = root.find(S + 'sheetFormatPr'); self.dh = float(d.get('defaultRowHeight') or 15) * 4 / 3 if d is not None else 20; self.dw = float((d.get('defaultColWidth') if d is not None else None) or 9.14) * 7 + 5
        for c in root.iter(S + 'col'):
            for i in range(int(c.get('min')), min(int(c.get('max')), 400) + 1): self.w[i] = 0 if c.get('hidden') in ('1', 'true') else float(c.get('width') or 9.14) * 7 + 5
            if c.get('hidden') in ('1', 'true') or float(c.get('width') or 9) == 0: self.hidden_cols |= set(range(int(c.get('min')), min(int(c.get('max')), 400) + 1))
        for row in root.iter(S + 'row'):
            r = int(row.get('r')); self.max = max(self.max, r)
            if row.get('ht'): self.h[r] = float(row.get('ht')) * 4 / 3
            if row.get('hidden') in ('1', 'true') or (row.get('ht') and float(row.get('ht')) == 0): self.hidden_rows.add(r)
            for c in row:
                if c.tag != S + 'c': continue
                k = ref(c.get('r')); self.maxc = max(self.maxc, k[1]); v = c.find(S + 'v'); t = c.get('t')
                if c.find(S + 'f') is not None: self.formula.add(k)
                if t == 's' and v is not None: x = strings[int(v.text)]
                elif t == 'inlineStr': x = ''.join(q.text or '' for q in c.iter(S + 't'))
                else:
                    x = v.text if v is not None else None
                    if x is not None and t != 'str': self.number.add(k)
                if x is not None: self.cells[k] = x
        self.merges = {}
        for m in root.iter(S + 'mergeCell'):
            a, b = (m.get('ref').split(':') * 2)[:2]; (r1, c1), (r2, c2) = ref(a), ref(b)
            for r in range(r1, r2 + 1):
                for c in range(c1, c2 + 1): self.merges[(r, c)] = (r1, c1, r2, c2)
        self.rel = rels(z, part)

    def centre(self, a):
        """The cell under the middle of a drawing; a = col, x, row, y, col, x, row, y (0-based cells, pixels)."""
        def mid(i, d, j, e, size, base):
            pos = lambda n: sum(size.get(k, base) for k in range(1, n + 1))
            m = (pos(i) + min(d, size.get(i + 1, base)) + pos(j) + min(e, size.get(j + 1, base))) / 2; k = 1; s = 0
            while s + size.get(k, base) <= m and k < 3000: s += size.get(k, base); k += 1
            return k
        return mid(a[2], a[3], a[6], a[7], self.h, self.dh), mid(a[0], a[1], a[4], a[5], self.w, self.dw)

    def top(self, k):
        m = self.merges.get(k); return (m[0], m[1]) if m else k


def align(sheet, cells):
    """Form row / column -> Excel row / column."""
    lab = [(c['r'], c['c'], norm(c['t'])) for c in cells if c.get('t') and norm(c['t'])]
    text = {k: norm(v) for k, v in sheet.cells.items() if norm(v)}
    soft = sheet.formula | sheet.number                      # shown differently on the form: dates, results, percentages
    best = None
    for hr in (0, 1):
        rows = [r for r in range(1, sheet.max + 500) if not (hr and r in sheet.hidden_rows)]
        for hc in (0, 1):
            cols = [c for c in range(1, 600) if not (hc and c in sheet.hidden_cols)]
            for ro in range(0, 16):
                for co in range(0, 4):
                    ok = sum(1 for r, c, t in lab if text.get(sheet.top((rows[r + ro], cols[c + co]))) == t)
                    if best is None or ok > best[0]: best = (ok, rows[ro:], cols[co:])
    _, rows, cols = best
    # Second pass: a column (or row) whose texts all sit elsewhere moves there.
    for _ in range(3):
        for axis in (1, 0):
            seq = cols if axis else rows; votes = collections.defaultdict(collections.Counter)
            for r, c, t in lab:
                i = c if axis else r
                if axis:
                    for x in range(max(1, seq[i] - 4), seq[i] + 5):
                        if text.get((rows[r], x)) == t: votes[i][x] += 1
                else:
                    for x in range(max(1, seq[i] - 4), seq[i] + 5):
                        if text.get((x, cols[c])) == t: votes[i][x] += 1
            fix = {i: v.most_common(1)[0][0] for i, v in votes.items() if v[seq[i]] == 0 and v.most_common(1)[0][1] >= 1}
            for i, x in fix.items():
                if (i == 0 or seq[i - 1] < x) and (i + 1 >= len(seq) or x < seq[i + 1] or i + 1 in fix or True): seq[i] = x
    miss = [(r, c, t) for r, c, t in lab if (lambda k: text.get(k) != t and k not in soft)(sheet.top((rows[r], cols[c])))]
    return rows, cols, len(lab), miss


def controls(z, sheet):
    """Check boxes of a sheet: (row, col, x, label, address)."""
    out = []; root = etree.fromstring(z.read(sheet.part)); vml = next((p for t, p in sheet.rel.values() if t == 'vmlDrawing' and b'Checkbox' in z.read(p)), None); seen = set()
    vt = {}
    if vml:
        raw = z.read(vml).decode('utf8', 'ignore')
        for m in re.finditer(r'<v:shape [^>]*id="([^"]+)".*?</v:shape>', raw, re.S):
            if 'ObjectType="Checkbox"' not in m[0]: continue
            div = re.search(r'<v:textbox.*?</v:textbox>', m[0], re.S); lab = html.unescape(re.sub(r'<[^>]+>', '', div[0])) if div else ''
            an = re.search(r'<x:Anchor>([^<]+)<', m[0]); lk = re.search(r'<x:FmlaLink>([^<]+)<', m[0])
            if re.search(r'<x:Checked>\s*1', m[0]): ticked.add('_x0000_s' + m[1].split('_s')[-1])
            vt[m[1]] = (lab.replace('&nbsp;', ' ').strip(), [int(q) for q in an[1].split(',')] if an else None, lk[1] if lk else None)
    for c in root.iter(S + 'control'):
        sid = c.get('shapeId'); part = sheet.rel.get(c.get(R + 'id'), (None, None))[1]; v = vt.get('_x0000_s' + sid)
        if sid in seen or not part or v is None or v[1] is None: continue
        seen.add(sid); a = v[1]; out.append((*sheet.centre(a), a[0] * 10000 + a[1], v[0], ['c', part, vml, '_x0000_s' + sid] + ([v[2]] if v[2] else [])))
    for t, part in sheet.rel.values():
        if t != 'drawing': continue
        for an in etree.fromstring(z.read(part)):
            f = an.find(XD + 'from')
            if f is None: continue
            for sp in an.findall(XD + 'sp'):
                g = sp.find('.//' + A + 'prstGeom'); e = an.find(XD + 'to')
                if g is None or g.get('prst') not in ('rect', 'ellipse', 'flowChartProcess', 'roundRect'): continue
                if ''.join(q.text or '' for q in sp.iter(A + 't')).strip() not in ('', 'P', 'ü', '√', '✓', 'X'): continue
                px = lambda q: [int(q[0].text), int(q[1].text) / 9525, int(q[2].text), int(q[3].text) / 9525]
                p = px(f) + (px(e) if e is not None else px(f)); out.append((*sheet.centre(p), p[0] * 10000 + p[1], '', ['s', part, sp.find('.//' + XD + 'cNvPr').get('id')]))
    return out


def headings(z, sheet):
    out = set()
    for t, part in sheet.rel.values():
        if t != 'table': continue
        e = etree.fromstring(z.read(part)); (r, a), (last, b) = (ref(x) for x in e.get('ref').split(':'))
        if e.get('headerRowCount') != '0': out |= {(r, c) for c in range(a, b + 1)}
        if e.get('totalsRowCount', '0') != '0': out |= {(last, c) for c in range(a, b + 1)}
    return out


def excel(path, form):
    dropped.clear(); ticked.clear(); twice.clear(); z = zipfile.ZipFile(path); names = z.namelist(); out = {}; problems = []; calc = set()
    strings = [''.join(t.text or '' for t in si.iter(S + 't') if t.getparent().tag != S + 'rPh') for si in etree.fromstring(z.read('xl/sharedStrings.xml'))] if 'xl/sharedStrings.xml' in names else []
    wr = rels(z, 'xl/workbook.xml'); parts = {s.get('name'): wr[s.get(R + 'id')][1] for s in etree.fromstring(z.read('xl/workbook.xml')).iter(S + 'sheet')}
    for s in form['sheets']:
        part = parts.get(s['name'])
        if not part or 'cells' not in s: problems.append(f"sheet {s['name']} not found"); continue
        sh = Sheet(z, part, strings); rows, cols, n, miss = align(sh, s['cells'])
        for m in miss: problems.append(f"{s['name']} r{m[0]} c{m[1]} text '{m[2][:30]}' not at {col(cols[m[1]])}{rows[m[0]]}")
        bad = {(m[0]) for m in miss}; at = lambda k: col(k[1]) + str(k[0]); ctl = controls(z, sh); heads = headings(z, sh); used = set(); wait = []
        for c in s['cells']:
            k = sh.top((rows[c['r']], cols[c['c']]))
            if c.get('in'):
                f = c['in']
                if c['r'] in bad and len(miss) > .2 * n: problems.append(f"{f['k']}: row not certain"); continue
                if k in heads: dropped.add(f['k']); continue
                if k in sh.formula: calc.add(f['k']); continue
                have = norm(sh.cells.get(k))
                if f.get('a') or have: out.setdefault(f['k'], []).append(['l', part, at(k)])
                else: out.setdefault(f['k'], []).append(['t' if f['y'] == 'check' else 'v', part, at(k)])
            for i, key in enumerate(c.get('ul') or []): out.setdefault(key, []).append(['u', part, at(k), i])
            if c.get('chk'): wait.append((c, k))
        wait.sort(key=lambda q: 0 if all(x['l'] for x in q[0]['chk']) else 1)
        for c, k in wait:
            m = sh.merges.get(k, (*k, *k)); r2 = max(m[2], rows[c['r']]); c2 = max(m[3], cols[c['c'] + (c.get('cs') or 1) - 1]); want = c['chk']
            inside = [x for x in ctl if m[0] <= x[0] <= r2 and m[1] <= x[1] <= c2 and x[4][-1 if x[4][0] == 's' else 3] not in used]
            lab = [x for x in want if x['l']]
            for w in lab:                                    # controls with their own text: same text in the same cell, all copies
                hit = [x for x in inside if norm(x[3]) == norm(w['l'])]
                if not hit: hit = [x for x in ctl if norm(x[3]) == norm(w['l']) and abs(x[0] - k[0]) <= 1 and abs(x[1] - k[1]) <= 4 and x[4][3 if x[4][0] == 'c' else -1] not in used][:1]
                spot = None
                for x in sorted(hit, key=lambda x: (x[0], x[1], x[2])):
                    if spot and abs(x[0] - spot[0]) + abs(x[1] - spot[1]) > 0: break
                    spot = x; out.setdefault(w['k'], []).append(x[4]); used.add(x[4][3])
                if not hit: problems.append(f"tick {w['k']} '{w['l']}' at {at(k)}: control not found")
            rest = [x for x in want if not x['l']]
            if len(rest) == 1 and len(sh.cells.get(k, '').strip()) == 1 and sh.cells[k].strip() in '¨qoðr£':   # one letter of the Wingdings font
                out.setdefault(rest[0]['k'], []).append(['w', part, at(k)]); continue
            if rest:
                free = [x for x in inside if not norm(x[3])]
                groups = []
                for x in sorted(free, key=lambda x: (x[1], x[2], x[0])):  # copies drawn on top of each other are one box
                    if groups and groups[-1][0][:3] == x[:3]: groups[-1].append(x)
                    else: groups.append([x])
                rowwise = sorted(groups, key=lambda g: (g[0][0], g[0][1], g[0][2]))
                if not rowwise and len(rest) == 1:
                    near = [x for x in ctl if not norm(x[3]) and x[0] == k[0] and abs(x[1] - k[1]) <= 2 and x[4][2 if x[4][0] == 's' else 3] not in used]
                    if len({x[:3] for x in near}) == 1: rowwise = [near]
                if len(rowwise) != len(rest): problems.append(f"tick boxes at {at(k)}: form {len(rest)}, file {len(rowwise)}"); continue
                for w, g in zip(rest, rowwise):
                    for x in g: out.setdefault(w['k'], []).append(x[4]); used.add(x[4][2] if x[4][0] == 's' else x[4][3])
    return out, calc, problems


# ---------------------------------------------------------------- Word
def in_fallback(e):
    while e is not None:
        if e.tag == MC + 'Fallback': return True
        e = e.getparent()
    return False


def wtext(e, own=True):
    o = ''
    for x in e.iter():
        if own and x is not e and any(p.tag == W + 'txbxContent' for p in until(x, e)): continue
        if x.tag == W + 't': o += x.text or ''
        elif x.tag in (W + 'br', W + 'p') and o: o += '\n'
        elif x.tag == W + 'tab' and x.getparent().tag == W + 'r': o += '\t'
    return o


def until(x, stop):
    x = x.getparent()
    while x is not None and x is not stop: yield x; x = x.getparent()


def boxes(e, idx):
    """Tick marks inside a paragraph or cell, in reading order."""
    out = []
    for x in e.iter():
        if x.tag == W + 'sym' and x.get(W + 'char', '').upper() in ('F071', 'F0A8', 'F06F', 'F072', 'F0FE', 'F078', 'F0A3', 'F0A6', 'F0A0', 'F099', 'F09A', '00A8', '00FE', '0071', '006F'): out.append(('sym', idx[x]))
        elif x.tag == W + 'checkBox':
            out.append(('fld', idx[x])); d = x.find(W + 'checked'); d = x.find(W + 'default') if d is None else d
            if d is not None and d.get(W + 'val', '1') in ('1', 'true', 'on'): ticked.add(('fld', idx[x]))
        elif x.tag == W14 + 'checkbox':
            out.append(('w14', idx[x])); d = x.find(W14 + 'checked')
            if d is not None and d.get(W14 + 'val') in ('1', 'true'): ticked.add(('w14', idx[x]))
        elif x.tag == W + 't' and x.text and not any(p.tag == W + 'sdt' and p.find('.//' + W14 + 'checkbox') is not None for p in until(x, e)):
            for i, ch in enumerate(re.findall('[' + GLYPH + ']', x.text)):
                out.append(('chr', idx[x], i))
                if ch == '◉': ticked.add(('chr', idx[x], i))
        elif x.tag == WPS + 'wsp' and not in_fallback(x):
            g = x.find('.//' + A + 'prstGeom')
            if g is not None and g.get('prst') in ('rect', 'ellipse', 'flowChartProcess', 'roundRect') and not ''.join(t.text or '' for t in x.iter(W + 't')).strip(): out.append(('wsp', idx[x]))
        elif x.tag in (V + 'rect', V + 'oval') and not in_fallback(x) and not any(p.tag == WPS + 'wsp' for p in until(x, None)) and not ''.join(t.text or '' for t in x.iter(W + 't')).strip(): out.append(('vml', idx[x]))
    return out


def word(path, form):
    dropped.clear(); ticked.clear(); twice.clear(); z = zipfile.ZipFile(path); out = {}; problems = []
    parts = sorted((n for n in z.namelist() if re.match(r'word/header\d*\.xml$', n))) + ['word/document.xml'] + sorted(n for n in z.namelist() if re.match(r'word/footer\d*\.xml$', n))
    T = []; P = []
    for part in parts:
        root = etree.fromstring(z.read(part)); cnt = collections.Counter(); idx = {}
        for e in root.iter():
            if not isinstance(e.tag, str): continue
            t = 'vml' if e.tag in (V + 'rect', V + 'oval') else e.tag
            idx[e] = cnt[t]; cnt[t] += 1
        for e in root.iter(W + 'tbl'):
            if in_fallback(e): continue
            cs = []
            for r, tr in enumerate(x for x in e if x.tag in (W + 'tr', W + 'sdt') for x in ([x] if x.tag == W + 'tr' else x.iter(W + 'tr'))):
                pr = tr.find(W + 'trPr'); gb = pr.find(W + 'gridBefore') if pr is not None else None; g = int(gb.get(W + 'val')) if gb is not None else 0
                for tc in [y for x in tr for y in ([x] if x.tag == W + 'tc' else x.findall('.//' + W + 'tc') if x.tag == W + 'sdt' else [])]:
                    p = tc.find(W + 'tcPr'); sp = p.find(W + 'gridSpan') if p is not None else None; vm = p.find(W + 'vMerge') if p is not None else None
                    if vm is None or vm.get(W + 'val') == 'restart': cs.append((r, g, norm(wtext(tc)), tc))
                    g += int(sp.get(W + 'val')) if sp is not None else 1
            T.append((part, idx, e, cs))
        for e in root.iter(W + 'p'):
            if in_fallback(e) or any(p.tag == W + 'tbl' for p in until(e, None)): continue
            P.append((part, idx, e, norm(wtext(e))))
    used_t = set(); used_p = set()
    for s in form['sheets']:
        for b in s.get('blocks', []):
            if b['y'] == 't':
                L = [norm(c.get('t')) for c in b['cells']]; score = []
                for i, (part, idx, e, cs) in enumerate(T):
                    if i in used_t: continue
                    have = collections.Counter(x[2] for x in cs if x[2]); hit = 0; lab = [l for l in L if l]
                    for l in lab:
                        if have[l] > 0: have[l] -= 1; hit += 1
                    score.append((hit / max(1, len(lab)) if lab else 0, -abs(len(cs) - len(b['cells'])), -i))
                if not score: problems.append('table not found: ' + ' '.join(L)[:40]); continue
                h, _, i = max(score); i = -i
                if h < .8 and any(L): problems.append(f"table not certain ({h:.0%}): " + ' '.join(x for x in L if x)[:50]); continue
                used_t.add(i); same = [i] + [k for k in range(len(T)) if k not in used_t and T[k][0] != T[i][0] and T[k][0].startswith('word/header') and [x[:3] for x in T[k][3]] == [x[:3] for x in T[i][3]]]
                for i in same:
                    used_t.add(i); part, idx, e, cs = T[i]; pos = {(r, g): (t, tc) for r, g, t, tc in cs}
                    direct = len(cs) == len(b['cells']) and all(norm(c.get('t')) == x[2] or not norm(c.get('t')) for c, x in zip(b['cells'], cs))
                    for n, c in enumerate(b['cells']):
                        hitc = (cs[n][2], cs[n][3]) if direct else pos.get((c['r'], c['c']))
                        need = c.get('in') or c.get('ul') or c.get('chk') or c.get('bx') or c.get('mid')
                        if not need: continue
                        if hitc is None or (norm(c.get('t')) and norm(c.get('t')) != hitc[0]): problems.append(f"cell r{c['r']} c{c['c']} '{(c.get('t') or '')[:25]}' not certain"); continue
                        put(out, problems, c, 'v', 'l', 'u', part, idx, hitc[1], hitc[0])
            else:
                need = b.get('in') or b.get('ul') or b.get('bx') or b.get('mid')
                if not need and not norm(b.get('t')): continue
                k = next((i for i, p in enumerate(P) if i not in used_p and p[3] == norm(b.get('t'))), None)
                if k is None:
                    if need: problems.append(f"paragraph '{(b.get('t') or '')[:30]}' not found")
                    continue
                used_p.add(k); part, idx, e, t = P[k]
                if need: put(out, problems, b, 'p', 'p', 'q', part, idx, e, t)
    return out, set(), problems


dropped = set()  # inputs on the heading or total row of an Excel table: Excel does not open a file where these were changed
ticked = set()   # boxes that are already ticked in the blank file
twice = {}   # second key -> first key, read by build.py after each file


def put(out, problems, c, v, l, u, part, idx, e, have):
    for i, key in c.get('mid') or []: out.setdefault(key, []).append(['m' if l == 'l' else 'n', part, idx[e], i])
    if c.get('in'):
        f = c['in']; out.setdefault(f['k'], []).append([('t' if f['y'] == 'check' else v) if not have and v == 'v' else l, part, idx[e]])
    for i, key in enumerate(c.get('ul') or []): out.setdefault(key, []).append([u, part, idx[e], i])
    keys = [x['k'] for x in c.get('chk') or []] + list(c.get('bx') or [])
    if keys:
        bx = boxes(e, idx)
        if len(keys) == 2 * len(bx) and all(b[0] == 'wsp' for b in bx): twice.update({k2: k1 for k1, k2 in zip(keys[::2], keys[1::2])}); keys = keys[::2]
        if len(bx) != len(keys): problems.append(f"tick boxes '{(c.get('t') or '')[:30]}': form {len(keys)}, file {len(bx)}"); return
        for key, b in zip(keys, bx): out.setdefault(key, []).append(['g', part, *b])
