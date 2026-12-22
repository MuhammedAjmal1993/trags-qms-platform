"""Places of the fields in the PDF formats. Kinds: f = form field, k = tick box of the form, r = one choice of a group,
x = page x0 y0 x1 y1 (points from the top left), for a place without a form field."""
import re

F271 = dict(observation_no='Observation No', date='Date1_af_date', ref='Ref', a_1_description_of_observation='Text16', b_1_target_completion_date='Date12_af_date',
            b_1_proposed_correction_action_s_if_applicable='Text17', b_2_root_cause='Text18', b_3_target_completion_date='Date13_af_date', b_3_proposed_corrective_action_s='Text19',
            proposed_by_name='Text20', proposed_by_date='Date14_af_date', verified_by_name='Text21', verified_by_date='Date15_af_date')
F271_TICKS = dict(project=3, department=4, process=5, internal=6, external=7, audit=8, inspection=10, others=11, approved=22, approved_w_comment=23, rejected=24, closed=25, open=26, ongoing=27)
F349 = dict(request_date='Request Date', ref_no='undefined', project_code='Project Code', stn='STN', emp_code='Emp Code', employee_name='Employee Name', any_other_specify='Any Other Specify',
            problem_description='Problem Description', work_around_and_cost_implication='Work Around  Cost Implication To be filled by IT', attended_by='Attended By IT staff Name')
F349_AT = dict(it_asset_ref_serial_no_service_no=(258, 318, 588, 336), asset_description=(346, 366, 588, 384), attended_date=(298, 576, 430, 592), attended_time=(298, 592, 430, 608),
               problem_resolved_date=(474, 592, 588, 608), problem_resolved_time=(478, 608, 588, 624), remarks=(262, 658, 430, 686))
F67 = dict(project_title='Text1', suggestions_comments_recommendation='Text2', customer='Text3', name='Text4', designation='Text5', telephone='Text6', fax='Text7', e_mail='Text8')
RATING = ['very_satisfied', 'satisfied', 'neutral', 'unsatisfied', 'very_unsatisfied', 'na']


def f244(path, form):
    import pymupdf
    page = pymupdf.open(path)[0]; cells = [c for t in page.find_tables().tables for c in t.cells if c]; out = {}
    word = {}
    for b in page.get_text('blocks'): word.setdefault(re.sub(r'\W+', '', b[4]).lower(), b[:4])
    lines = [(re.sub(r'\W+', '', ''.join(s['text'] for s in l['spans'])).lower(), l['bbox']) for b in page.get_text('dict')['blocks'] for l in b.get('lines', [])]
    spot = lambda t: next(b for n, b in lines if n.startswith(re.sub(r'\W+', '', t).lower()))
    def cell(x, y):
        c = [c for c in cells if c[0] <= x <= c[2] and c[1] <= y <= c[3]]; return min(c, key=lambda c: (c[2] - c[0]) * (c[3] - c[1]))
    head = {k: spot(k) for k in ('UNSATISFACTORY', 'SATISFACTORY', 'GOOD', 'EXCELLENT')}; head['SATISFACTORY'] = next(b for n, b in lines if n == 'satisfactory')
    mid = lambda b: ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); r = lambda c, d=2: ['x', 0, *[round(v, 1) for v in (c[0] + d, c[1] + d, c[2] - d, c[3] - d)]]
    g = form['sheets'][0]['blocks'][0]['cells']; label = {c['r']: c['t'] for c in g if c['c'] == 0 and c.get('t')}
    for c in g:
        if not c.get('in'): continue
        k = c['in']['k']
        if 5 <= c['r'] <= 21: b = head[{4: 'UNSATISFACTORY', 6: 'SATISFACTORY', 8: 'GOOD', 10: 'EXCELLENT'}[c['c']]]; h = cell(*mid(b)); y = mid(spot(label[c['r']]))[1]; out[k] = [r((h[0], y - 11, h[2], y + 11))]
    for k, t in dict(employee_name='EMPLOYEE NAME', department='DEPARTMENT', employee_id='EMPLOYEE ID', reviewer_name='REVIEWER NAME', position_held='POSITION HELD', date='DATE').items():
        b = next(b for n, b in lines if n == re.sub(r'\W+', '', t).lower()); own = cell(*mid(b)); out[k] = [r(cell(own[2] + 12, mid(b)[1]))]
    b = [b for n, b in lines if n == 'date'][-1]; own = cell(*mid(b)); out['comments_date'] = [['x', 0, round(b[2] + 3, 1), own[1] + 2, own[2] - 2, own[3] - 2]]
    hr = spot('HR'); top = cell(*mid(hr))[1]; out['comments_and_observation'] = [['x', 0, 42, round(top - 55, 1), 578, round(top - 2, 1)]]
    return out


def places(fid, path, form):
    keys = {f['key'] for f in form['fields']}; out = {}
    if fid == 'F271': out = {k: [['f', v]] for k, v in F271.items()} | {k: [['k', f'Check Box{v}']] for k, v in F271_TICKS.items()}
    elif fid == 'F349': out = {k: [['f', v]] for k, v in F349.items()} | {k: [['x', 0, *v]] for k, v in F349_AT.items()}
    elif fid == 'F67':
        out = {k: [['f', v]] for k, v in F67.items()}; ticks = [f['key'] for f in form['fields'] if f['type'] == 'check']
        for i, k in enumerate(ticks): out[k] = [['r', f'Group{i // 6 + 1}', f'Choice{i % 6 + 1}']]
    elif fid == 'F244': out = f244(path, form)
    bad = set(out) - keys
    if bad: raise ValueError(f'{fid}: unknown fields {bad}')
    return out
