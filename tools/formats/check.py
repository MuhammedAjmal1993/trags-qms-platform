"""Reads the filled formats back with a second program and compares them with the controlled files.
Usage: python -X utf8 tools/formats/check.py "<Revised-Draft folder>" <pack folder> <filled folder> [numbers]
Checks: every value stands in its own place; no other text, formula, style, merge or part of the file has changed."""
import sys, os, re, json, zipfile, collections, concurrent.futures as cf
from decimal import Decimal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lxml import etree
import addresses as a
TICKS = '✓þ'


NUMS = ['12.5', '8.10', '65', '0', '123456789012', '1234.56', '-3.5'] if sys.argv[4:] == ['numbers'] else None


def shown(f, i):
    if NUMS and f['type'] not in ('check', 'date', 'signature'): return NUMS[i % 7]
    return {'check': '✓', 'date': '22-Dec-2026', 'number': str(1000 + i)}.get(f['type'], f'v{i}')


def cells(z, part, strings):
    out = {}; other = []
    root = etree.fromstring(z.read(part))
    for c in root.iter(a.S + 'c'):
        v = c.find(a.S + 'v'); t = c.get('t'); x = strings[int(v.text)] if t == 's' and v is not None else ''.join(q.text or '' for q in c.iter(a.S + 't')) if t == 'inlineStr' else v.text if v is not None else None
        f = c.find(a.S + 'f'); out[c.get('r')] = (x, c.get('s'), etree.tostring(f) if f is not None else None)
    for e in root:
        if e.tag != a.S + 'sheetData': other.append(etree.tostring(e))
    return out, other, [(r.get('r'), r.get('hidden'), r.get('s')) for r in root.iter(a.S + 'row')]


def styles(A, Z):
    """The filled file may add copies of cell styles that differ in the number format only. Returns new style -> old styles, and the formats of all."""
    if 'xl/styles.xml' not in A.namelist(): return {}, []
    ra, rz = etree.fromstring(A.read('xl/styles.xml')), etree.fromstring(Z.read('xl/styles.xml'))
    def key(x): return (tuple(sorted((k, v) for k, v in x.attrib.items() if k not in ('numFmtId', 'applyNumberFormat'))), b''.join(etree.tostring(c) for c in x))
    xa, xz = list(ra.find(a.S + 'cellXfs')), list(rz.find(a.S + 'cellXfs')); fm = {n.get('numFmtId'): n.get('formatCode') for n in rz.iter(a.S + 'numFmt')}
    assert [etree.tostring(x) for x in xa] == [etree.tostring(x) for x in xz[:len(xa)]], 'old styles changed'
    for r in (ra, rz):
        for t in ('cellXfs', 'numFmts'):
            e = r.find(a.S + t)
            if e is not None: r.remove(e)
    assert etree.tostring(ra) == etree.tostring(rz), 'styles file changed'
    return {str(i): {str(j) for j, y in enumerate(xa) if key(y) == key(x)} for i, x in enumerate(xz) if i >= len(xa)}, [fm.get(x.get('numFmtId'), {'9': '0%', '10': '0.00%'}.get(x.get('numFmtId'), '')) for x in xz]


def joined(other, d, part):
    """The parts beside the cells, without the joined areas the fill program may add (listed in 'wide')."""
    may = {f'{k}:{v}'.encode() for k, v in d.get('wide', {}).get(part, {}).items()}; res = []
    for x in other:
        if b'<mergeCells' in x[:200]:
            have = [r for r in re.findall(rb'<mergeCell [^>]*ref="([^"]+)"', x) if r not in may]
            if have: res.append(have)
        else: res.append(x)
    return res


def one(j):
    root, pack, out, m = j; bad = []; d = json.load(open(f"{pack}/{m['id']}.json", encoding='utf8')); n = 0
    try:
        A = zipfile.ZipFile(f"{root}/{m['kind']}/{m['file']}"); Z = zipfile.ZipFile(f"{out}/{m['id']}.{m['ext']}")
        if set(A.namelist()) != set(Z.namelist()): bad.append(f'parts differ: {set(A.namelist()) ^ set(Z.namelist())}')
        diff = [p for p in A.namelist() if p in Z.namelist() and A.read(p) != Z.read(p)]
        use = {str(x) for v in d['map'].values() for q in v for x in q[1:3]} | {'xl/workbook.xml', 'xl/styles.xml'}
        for p in diff:
            if p not in use: bad.append('changed without reason: ' + p)
            if not p.endswith('.vml'): etree.fromstring(Z.read(p))
        S = lambda z: [''.join(t.text or '' for t in si.iter(a.S + 't') if t.getparent().tag != a.S + 'rPh') for si in etree.fromstring(z.read('xl/sharedStrings.xml'))] if 'xl/sharedStrings.xml' in z.namelist() else []
        want = collections.defaultdict(list)
        for i, f in enumerate(d['fields']):
            for q in d['map'].get(f['key'], []):
                if f['type'] != 'signature': want[(q[1], q[2]) if q[0] not in 'cs' else (q[0], *q[1:])].append((q, f, i))
        if m['kind'] == 'Excel':
            sa, sz = S(A), S(Z); copy, code = styles(A, Z)
            for part in {k[0] for k in want if k[0] not in ('c', 's')}:
                x, ox, rx = cells(A, part, sa); y, oy, ry = cells(Z, part, sz)
                ox, oy = joined(ox, d, part), joined(oy, d, part)
                if ox != oy: bad.append(part + ': something beside the cells changed')
                if [r for r in ry if r in rx] != rx: bad.append(part + ': rows changed')
                for ref in set(x) | set(y):
                    w = want.get((part, ref)); p, q = x.get(ref, (None, None, None)), y.get(ref)
                    if q is None: bad.append(f'{ref} lost'); continue
                    if (p[1] != q[1] and not (w and (p[1] or '0') in copy.get(q[1], ()))) or p[2] != q[2]: bad.append(f'{ref} style or formula changed')
                    if not w:
                        if p != q: bad.append(f'{ref} changed: {p[0]!r} -> {q[0]!r}')
                        continue
                    if p[2] is not None: continue
                    for (k, f, i) in w:
                        n += 1; s = shown(f, i); v = q[0] or ''
                        if k[0] == 'v' and re.fullmatch(r'-?[\d.]+(e-?\d+)?', v) and '%' in re.sub(r'"[^"]*"', '', code[int(q[1] or 0)]) and re.fullmatch(r'-?[\d.]+', s) and Decimal(v) * 100 == Decimal(s): v = s
                        if k[0] == 'v' and v == s + '%' and '%' in code[int(q[1] or 0)]: v = s
                        ok = {'v': v == s or (f['type'] == 'date' and v == '46378'), 't': v == '✓', 'w': v == 'þ', 'l': v.startswith(p[0] or '') and s in v[len(p[0] or ''):], 'u': s in v}[k[0]]
                        if not ok: bad.append(f'{ref} {f["key"]}: {v!r}, expected {s!r}')
            for k, w in want.items():
                if k[0] == 'c':
                    n += 1; ok = b'checked="Checked"' in Z.read(k[1]) and re.search(re.escape(k[3]) + r'"(?:(?!</v:shape>).)*<x:Checked>1<', Z.read(k[2]).decode('utf8', 'ignore'), re.S)
                    if not ok: bad.append(f'control {k[3]} not ticked')
                elif k[0] == 's':
                    n += 1; r = etree.fromstring(Z.read(k[1])); sp = [s for s in r.iter(a.XD + 'sp') if s.find('.//' + a.XD + 'cNvPr').get('id') == k[2]]
                    if not sp or any('✓' not in ''.join(t.text or '' for t in s.iter(a.A + 't')) for s in sp): bad.append(f'square {k[2]} not ticked')
        else:
            for part in {k[0] for k in want}:
                ra, rz = etree.fromstring(A.read(part)), etree.fromstring(Z.read(part))
                box = lambda r: [e for e in r.iter(a.W + 'tc')]; par = lambda r: [e for e in r.iter(a.W + 'p') if e.getparent().tag != a.W + 'txbxContent']; every = lambda r: list(r.iter(a.W + 'p'))
                T = (box(ra), box(rz)); P = (par(ra), par(rz)); ins = collections.Counter()
                if len(T[0]) != len(T[1]) or len(P[0]) != len(P[1]): bad.append(f'{part}: cells {len(T[0])}/{len(T[1])}, paragraphs {len(P[0])}/{len(P[1])}')
                for (_, w) in ((k, w) for k, w in want.items() if k[0] == part):
                    for q, f, i in w:
                        n += 1; s = shown(f, i)
                        if q[0] == 'g': ins[('g', q[2])] += 1; continue
                        b0 = (every(ra) if q[0] in 'pnq' else T[0])[q[2]]; b = a.wtext(b0); v = a.wtext(T[1][q[2]] if q[0] not in 'pnq' else P[1][P[0].index(b0)] if b0 in P[0] else every(rz)[q[2]])
                        if s not in v or (q[0] in 'vt' and a.norm(b)): bad.append(f'{q} {f["key"]}: {v[:60]!r}, expected {s!r}')
                        ins[s] += 1
                raw = Z.read(part).decode('utf8'); ticks = raw.count('F0FE') + len(re.findall(r'<w:checked/>', raw)) + raw.count('☒') + raw.count('◉') + raw.count('<w:t>✓</w:t></w:r></w:p></w:txbxContent>')
                want_g = sum(c for k, c in ins.items() if isinstance(k, tuple))
                if ticks < want_g: bad.append(f'{part}: {ticks} of {want_g} boxes ticked')
                # Everything that was printed before is still there, in the same order.
                full = lambda r: re.sub(r'[\s_….☐□❑❏☒✓○◉]+', '', ''.join(t.text or '' for t in r.iter(a.W + 't'))); x, y = full(ra), full(rz); k = 0
                for ch in y:
                    if k < len(x) and x[k] == ch: k += 1
                if k < len(x): bad.append(f'{part}: printed text lost near {x[k:k + 30]!r}')
    except Exception as e:
        import traceback; bad.append('ERR ' + traceback.format_exc()[-250:])
    return m['id'], n, bad


if __name__ == '__main__':
    root, pack, out = [x.rstrip('/\\') for x in sys.argv[1:4]]; F = [m for m in json.load(open(pack + '/index.json', encoding='utf8'))['formats'] if m['form'] and m['kind'] in ('Excel', 'Word')]
    with cf.ProcessPoolExecutor(5) as ex: R = list(ex.map(one, [(root, pack, out, m) for m in F], chunksize=6))
    for i, n, bad in R:
        if bad: print(i, len(bad), bad[:4])
    print(len(R), 'files,', sum(r[1] for r in R), 'values read back,', sum(bool(r[2]) for r in R), 'files with a problem'); sys.exit(any(r[2] for r in R))
