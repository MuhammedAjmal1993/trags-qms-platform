"""Packs the controlled formats for the website.

Usage: python -X utf8 tools/formats/build.py "<Revised-Draft folder>" [public/import/formats]

Reads the Digital Format Library (screen forms, index) and the Excel / Word / PDF files beside it, finds the place of
every field in the file (addresses.py) and writes, for each format:
  <id>.bin    the file itself. Pictures that repeat in many formats are taken out and stored once (m-<hash>.bin);
              the browser puts them back, so the file that is filled in is the controlled file, part by part.
  <id>.json   the screen form, the address of every field, and the pictures to put back.
  index.json  the list of formats.
Nothing in the source folder is changed. report.txt lists every field that has no certain place.
"""
import sys, os, re, json, zipfile, hashlib, base64, collections, io, concurrent.futures as cf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import addresses as adr
import room as free

GLUE = re.compile(r':[\s.…]*(\t|\s{3,}|\n)\s*\S[^:]{0,60}:')
sha = lambda b: hashlib.sha256(b).hexdigest()[:20]


def slug(label, taken):
    k = b = re.sub(r'\W+', '_', label.strip().lower()).strip('_')[:40] or 'field'; n = 2
    while k in taken: k = f'{b}_{n}'; n += 1
    return k


def blocks(form):
    for s in form['sheets']:
        for g in ([s] if 'cells' in s else s.get('blocks', [])):
            for c in (g.get('cells') or [g]): yield c


def split_labels(form):
    """'To:      Date:' was one field on the screen form; every label gets its own."""
    taken = {f['key'] for f in form['fields']}
    for c in blocks(form):
        t = c.get('t') or ''
        if not c.get('in') or not GLUE.search(t) or 'TEST PRE' in t: continue
        old = c.pop('in')['k']; at = next(i for i, f in enumerate(form['fields']) if f['key'] == old); form['fields'].pop(at); taken.discard(old)
        parts = re.split(r'(:)', t); out = ''; c['mid'] = []; c['ul'] = []; n = 0
        for x in parts:
            out += x
            if x != ':': label = re.split(r'\t|\s{3,}|\n', x)[-1].strip() or x.strip(); continue
            y = 'signature' if re.match(r'sign', label, re.I) else 'date' if re.match(r'date', label, re.I) else 'text'
            k = slug(label, taken); taken.add(k); form['fields'].insert(at + n, {'key': k, 'label': label, 'type': y}); c['mid'].append([n, k]); c['ul'].append(k); out += ' ____'; n += 1
        c['show'] = out


def one(job):
    root, m = job; lib = root + '/Digital Format Library/forms/'; out = {'id': m['id'], 'problems': []}
    src = f"{root}/{m['kind']}/{m['file']}"
    if m['file'] and os.path.isfile(src): out['raw'] = open(src, 'rb').read()
    if m['form']:
        form = json.load(open(lib + m['id'] + '.json', encoding='utf8')); split_labels(form)
        amap, calc, prob = ({}, set(), [])
        if 'raw' in out and m['kind'] in ('Excel', 'Word'):
            try: amap, calc, prob = (adr.excel if m['kind'] == 'Excel' else adr.word)(src, _no_ul(form))
            except Exception as e: prob = [f'not readable: {e!r}']
        if 'raw' in out and m['kind'] == 'PDF':
            import pdf_fields; amap = pdf_fields.places(m['id'], src, form); adr.dropped.clear(); adr.twice.clear(); adr.ticked.clear()
        if adr.twice:                                                            # one box that was shown twice
            gone = set(adr.twice)
            for c in blocks(form):
                if c.get('chk'): c['chk'] = [x for x in c['chk'] if x['k'] not in gone]
            form['fields'] = [f for f in form['fields'] if f['key'] not in gone]
        if adr.dropped:
            form['fields'] = [f for f in form['fields'] if f['key'] not in adr.dropped]
            for c in blocks(form):
                if (c.get('in') or {}).get('k') in adr.dropped: c.pop('in')
        on = [k for k, v in amap.items() for a in v if (a[0] == 'c' and a[3] in adr.ticked) or (a[0] == 'g' and tuple(a[2:]) in adr.ticked)]
        for c in blocks(form):
            c.pop('mid', None)
            if 'show' in c: c['t'] = c.pop('show')
        form.update(map=amap, calc=sorted(calc), on=sorted(set(on)), left=[f['key'] for f in form['fields'] if f['key'] not in amap and f['key'] not in calc])
        if m['kind'] == 'Excel': form.update(free.room(src, form, amap))
        out['form'] = form; out['problems'] = prob
    return out


def _no_ul(form):
    """The address finder sees the printed text; split lines are found by their colons, not by underscores."""
    f = json.loads(json.dumps(form))
    for c in blocks(f):
        if c.get('mid'): c.pop('ul', None); c.pop('show', None)
    return f


def ids_of(text, all_ids):
    """'F14, F363 to F365, F67A' -> the format ids it names."""
    out = set(); nos = {i: re.match(r'F(\d+)', i) for i in all_ids}
    for a, b in re.findall(r'F(\d+)\w*\s+to\s+F(\d+)', text): out |= {i for i, n in nos.items() if n and int(a) <= int(n[1]) <= int(b)}
    for t in re.findall(r'F\d+[\w.\-]*', text): out |= {i for i in all_ids if i == t.rstrip('.')}
    return out


def review_points(root, all_ids):
    """High priority points of the review log, by format, so that they are seen on the form."""
    import openpyxl, glob, warnings; warnings.simplefilter('ignore'); out = collections.defaultdict(list)
    for f in glob.glob(root + '/Format Review Log*.xlsx'):
        ws = openpyxl.load_workbook(f, data_only=True, read_only=True)['Points for review']
        for r in ws.iter_rows(min_row=5, values_only=True):
            if r[0] and r[5] == 'High' and r[1] != 'List of Formats':
                for i in ids_of(str(r[2]), all_ids): out[i].append(str(r[3]).strip())
    return out


def main(root, dst):
    root = root.rstrip('/\\'); idx = json.load(open(root + '/Digital Format Library/formats_index.json', encoding='utf8')); F = idx['formats']
    with cf.ProcessPoolExecutor(6) as ex: R = {r['id']: r for r in ex.map(one, [(root, m) for m in F], chunksize=6)}
    seen = collections.Counter(); blob = {}
    for r in R.values():
        if 'raw' in r and r['raw'][:2] == b'PK':
            for i in zipfile.ZipFile(io.BytesIO(r['raw'])).infolist():
                if i.compress_size > 4000 and '/media/' in i.filename: seen[sha(zipfile.ZipFile(io.BytesIO(r['raw'])).read(i))] += 1
    os.makedirs(dst, exist_ok=True)
    for f in os.listdir(dst): os.remove(os.path.join(dst, f))
    logos = json.load(open(root + '/Digital Format Library/forms/_logos.json', encoding='utf8')); used = set(); warn = review_points(root, [m['id'] for m in F]); rep = []; out = []; tot = collections.Counter()
    save = lambda n, b: open(os.path.join(dst, n), 'wb').write(b)
    js = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':')).encode('utf8')
    for m in F:
        r = R[m['id']]; media = {}; ext = ''
        if 'raw' in r:
            raw = r['raw']; ext = m['file'].rsplit('.', 1)[1].lower()
            if raw[:2] == b'PK':
                z = zipfile.ZipFile(io.BytesIO(raw)); b = io.BytesIO(); w = zipfile.ZipFile(b, 'w', zipfile.ZIP_DEFLATED, compresslevel=9)
                for i in z.infolist():
                    d = z.read(i); h = sha(d)
                    if seen.get(h, 0) > 1: media[i.filename] = h; blob[h] = d; continue
                    w.writestr(i.filename, d)
                w.close(); raw = b.getvalue()
            save(m['id'] + '.bin', raw)
        f = r.get('form')
        if f:
            for s in f['sheets']:
                for h in s.get('cl') or []: used.add(h)
            f['media'] = media; f.pop('schema', None); save(m['id'] + '.json', js(f)); tot['fields'] += len(f['fields']); tot['left'] += len(f['left']); tot['calc'] += len(f['calc'])
            if f['left'] or r['problems']: rep.append(f"{m['id']}: {len(f['left'])} field(s) without a certain place. " + ' | '.join(r['problems'][:12]))
        elif media: save(m['id'] + '.json', js({'id': m['id'], 'media': media}))
        e = {k: m[k] for k in ('id', 'no', 'variant', 'title', 'rev', 'prev', 'date', 'type', 'disc', 'qsp', 'kind', 'file', 'note')}
        e.update(form=1 if f else 0, nf=len(f['fields']) if f else 0, ext=ext)
        if warn.get(m['id']): e['warn'] = warn[m['id']]
        out.append(e)
    for h in used:
        u = logos.get(h)
        if u: save('l-' + h + '.bin', base64.b64decode(u.split(',', 1)[1]))
    for h, d in blob.items(): save('m-' + h + '.bin', d)
    for n in ('logo', 'band'):
        d = zipfile.ZipFile(io.BytesIO(R['F21']['raw'])).read(f'xl/media/trags_{n}.png'); save(f'l-{n}.bin', d)
    save('index.json', js({'date': idx['date'], 'formats': out})); open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'report.txt'), 'w', encoding='utf8', newline='\n').write('\n'.join(rep) + '\n')
    size = sum(os.path.getsize(os.path.join(dst, f)) for f in os.listdir(dst))
    print(f"{len(out)} formats, {sum(e['form'] for e in out)} with a screen form, {tot['fields']} fields, {tot['calc']} calculated by Excel, {tot['left']} without a place; {len(os.listdir(dst))} files, {size / 1e6:.1f} MB"); print('\n'.join(x[:260] for x in rep))


if __name__ == '__main__': main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'public/import/formats')
