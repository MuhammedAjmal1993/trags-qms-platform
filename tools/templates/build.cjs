// Builds the export templates (public/import/forms/<CODE>.bin) from the source Excel registers.
// A template is the register's own sheet with every data row removed: titles, logo, header cells, column widths, cell
// styles, table design, drop-down lists and conditional colours stay. The app fills it in src/lib/exactExport.ts.
// /import/* is never served publicly; the worker hands a template out at /api/registers/:code/template after sign-in.
//   node tools/templates/build.cjs "<folder with the Excel registers>" [CODE ...]
const fs = require('fs'), path = require('path');
const F = require('fflate');
const [dir, ...only] = process.argv.slice(2);
if (require.main === module && !dir) { console.error('Give the folder with the Excel registers.'); process.exit(1); }

// Column letter → platform field. '#': running number. '=text': fixed text. '~MMMM:field': full month name of a date.
const S = (t) => Object.fromEntries(t.trim().split(/\s+/).map((x) => { const i = x.indexOf(':'); return [x.slice(0, i), x.slice(i + 1).replace(/_\+_/g, ' ')]; }));
const SRC = {
  AUD: ['01- Audit Plan Register.xlsx', 'Data-2026', 6, S('A:uid B:primary C:sub_category D:ext_int E:won F:client G:plan_date H:report_no I:process J:project K:auditor L:auditee M:actual_date N:followup_date O:ncr_no P:ncr_status Q:obs_no R:obs_status S:ofi_no T:ofi_status U:remarks V:plan_month W:actual_month'), { A3: 'n', B3: 'done:actual_date', C3: 'rest:actual_date', D3: 'n' }],
  FND: ['02- Finding Register.xlsx', 'Data-2026', 4, S('A:uid B:primary C:sub_category D:ext_int E:won F:client G:issue_date H:~MMMM:issue_date I:finding_no J:nature K:finding_type L:criticality M:report_no N:raised_by O:process P:location Q:recipient R:actionee S:description T:correction U:root_cause V:corrective_action W:ca_approval_date X:status Y:closeout_date Z:risk_ref AA:cost_manpower AB:cost_material AC:overdue AD:accountable AE:remarks'), { A3: 'n', B3: 'rest:closeout', C3: 'closed', D3: 'n' }],
  RSK: ['03- Risk Register.xlsx', 'Risk Register', 2, S('A:# B:uid C:primary E:ext_int F:won G:id_date H:source I:raised_by J:report_no K:owner L:area M:description N:ownership O:risk_status P:treatment Q:cause R:impact_desc S:likelihood T:impact U:score V:level W:mitigation X:action_by Y:status Z:close_date AA:issues AB:needs AC:impact_ie AD:remarks AE:opportunity AF:opp_ref')],
  OPP: ['04- Opportunity Register.xlsx', 'Opportunity Register', 2, S('A:# B:uid C:primary D:sub_category E:ext_int F:won G:id_date H:source I:raised_by J:report_no K:kind L:description M:treatment N:benefit O:action P:cost Q:duration R:inhouse S:rag T:summary U:action_by V:status W:date X:interested_party Y:needs Z:remarks AA:source_ref')],
  LLR: ['05- Lesson Learnt Register.xlsx', 'Lesson Learnt Register', 2, S('A:# B:uid C:primary D:category E:ext_int F:won G:source_type H:source I:date J:designation K:raised_by L:ll_type M:discipline N:project_no O:description P:situation Q:action R:owner S:impact_safety T:impact_cost U:impact_quality V:impact_schedule W:rag X:status Y:close_date Z:interested_party AA:issues AB:needs AC:impact AD:remarks AE:risk_ref')],
  CFB: ['06- Customer Feedback Register.xlsx', 'CFR-2026', 2, S('A:# B:uid C:primary D:sub_category E:ext_int F:won G:id_date H:client I:report_no J:process K:contract L:description M:root_cause N:action O:responsibility P:learning Q:?Communication R:?HSE S:?Readiness T:?Resource U:?Project_+_Governance V:?Planning W:?Quality_+_Control X:?Complaint Y:?Work_+_Execution Z:?Risk AA:impact_safety AB:impact_cost AC:impact_quality AD:impact_schedule AE:rag AF:status AG:close_date AH:interested_party AI:issues AJ:needs AK:impact AL:remarks AM:score AN:ref')],
  WRR: ['07- Welding Monitoring Register.xlsx', 'Register 2026', 4, S('A:# B:uid C:=Project D:=Weld_+_Repair_+_Rate E:=Internal F:input_date G:week H:emp_no I:welder_type J:welder_name K:welder_id L:joints_welded M:inch_dia N:joints_rt O:joints_acc P:joint_acc_rate Q:films_rt R:films_rej S:film_repair_rate T:circumference U:repair_length V:length_rate W:lm_welded X:lm_rej Y:lm_rate Z:won AA:qc AB:site AC:hr_allocation AD:defect_type AE:defect_size AF:remarks')],
  RFI: ['08- RFI Register.xlsx', 'RFI Register 2026', 1, S('A:# B:uid C:primary D:sub_category E:ext_int F:won G:inspector H:location I:contract_no J:discipline K:rfi_no L:rfi_date M:activity N:inspection_date O:client_int P:trags_int Q:status R:remaining S:itr_no T:investigation_ref U:remarks V:project_no')],
  TRN: ['14- Training Register.xlsx', 'Training 2026', 4, S('A:# B:uid C:primary D:sub_category E:ext_int F:won G:plan_doc H:plan_date I:reason J:process K:subject L:location M:actual_date N:conducted_by O:participants P:invitation Q:material R:evaluation S:feedback T:photos U:attendance V:finding_ref W:feedback_pct X:remarks Y:planned_month Z:actual_month'), { A3: 'n', B3: 'done:actual_date', C3: 'rest:actual_date', D3: 'n' }],
  NFI: ['21_Inspection Log Register.xlsx', '2_Inspection Log', 1, S('A:sl_no B:po_no C:won D:nfi_received E:nfi_no F:itp_no G:itp_activity H:itp_desc I:trags_int J:required_date K:location L:ir_no M:tpi_approval N:tpi_agency O:inspector P:cv_status Q:tpi_po R:planned S:client_int T:client_notified U:actual_date V:tpi_status W:flash_status X:report_received Y:tpi_report_no Z:result AA:comments AB:comment_status AC:irn_no AD:reviewed_by AE:status AF:man_days AG:performance AH:preferred AI:order_value AJ:remarks')],
  CRT: ['25- Oraganizational Certification Tracker.xlsx', 'Main Tracker', 3, S('A:# B:certification C:body D:cert_no E:site F:scope G:issue_date H:expiry_date I:!days:expiry_date J:status K:next_surveillance L:recert_due M:cert_cost N:other_cost O:total_cost')],
  SIP: ["20-Source Inspection Register_Rev 05.xlsx", "1_PO Item Update", 5, S('B:uid C:client D:won E:product F:tag_no G:item H:free_issue I:qty J:unit K:criticality L:level M:tpi_required N:vendor_audit O:vendor_audit_date P:tbe_required Q:mar_required R:supplier S:supplier_location T:po_no U:po_forecast V:po_released W:manufacturer X:manufacturer_location Y:required_date Z:delivery_date AA:mr_forecast AB:mr_actual AC:mr_no AD:itp_status AE:tbe_status AF:doc_mrb AG:doc_ga AH:doc_datasheet AI:doc_subvendor AJ:doc_itp AK:doc_wps AL:doc_wqt AM:doc_ht AN:doc_rt AO:doc_ut AP:doc_mt AQ:doc_pt AR:doc_pressure AS:doc_fat AT:doc_painting AU:doc_preservation AV:doc_others AW:pim_required AX:pim_plan AY:pim_actual AZ:sat BA:status BB:delivered_date A:#')],
  WQT: ["WQT Matrix.xlsx", "WQT Matrix", 6, S('A:# B:emp_no C:name D:welder_id E:wps F:code G:process H:type I:mat1 J:mat2 K:position L:f_no M:t_gtaw N:t_smaw O:t_fcaw P:t_gmaw Q:t_saw R:od S:groove T:fillet U:backing V:backing_gas W:qual_date X:expiry Z:status AA:noc_expiry AC:noc_status AD:wqt_no AE:won AF:remarks Y:!days:expiry AG:expiry')],
  POR: ["15- PO Review Register-1.xlsx", "PO Review Register", 2, S('A:# B:review_date C:project_no D:won E:po_no F:originator G:reviewer H:status I:comments J:criticality K:comment_type L:remarks')],
  DOS: ["17-Project Dossier Closeout Monitoring.xlsx", "Value", 4, S('A:# B:report_date C:week D:location E:won F:contract_no G:title H:start_date I:end_date J:due_date K:progress L:gen_total M:gen_ok N:gen_pct O:gen_action P:gen_by Q:eng_total R:eng_ok S:eng_pct T:eng_action U:eng_by V:ven_total W:ven_ok X:ven_pct Y:ven_action Z:ven_by AA:qc_total AB:qc_ok AC:qc_pct AD:qc_action AE:qc_by AF:con_total AG:con_ok AH:con_pct AI:con_action AJ:con_by AK:input_pct AL:input_var AM:gen_in AN:eng_in AO:ven_in AP:qc_in AQ:con_in AR:dossier_pct AS:compile_var AT:engineer AU:planner AV:dc AW:remarks')],
  CAI: ["19. Monitoring of Corrective Action Implementation Log.xlsx", "Document 1", 3, S('A:# B:report_ref C:finding_no D:action E:status F:date')],
  KPR: ["09- KPI Register.xlsx", "KPI Register", 3, S('A:# B:uid C:primary D:sub_category E:ext_int F:won G:date H:custodian I:location J:contract_no K:doc_sub L:doc_acc M:doc_rej N:mat_tot O:mat_acc P:mat_rej Q:rfi_tot R:rfi_acc S:rfi_rej T:rfi_can U:rt_tot V:rt_acc W:rt_rej X:lw_tot Y:lw_acc Z:lw_rej AA:wel_tot AB:wel_rep AC:wel_films AD:wel_avg AE:fit_tot AF:fit_acc AG:fit_rej AH:ndt_req AI:ndt_done AJ:ndt_back AK:ncr_tot AL:ncr_plan AM:ncr_closed AN:car_tot AO:car_plan AP:car_closed AQ:aud_plan AR:aud_done AS:trn_plan AT:trn_done AU:pqp_review AV:mrm AW:sur_con AX:sur_pro AY:sur_doc AZ:sur_des BA:qwa BB:remarks')],
  SIN: ["51_TRAGS CLIENT INSTRUCTION REGISTER.xlsx", "SI Register", 3, S('A:# B:si_no C:rev D:title E:issue_date F:received_date G:classification H:action_type I:required_action J:owner K:due_date L:submitted_date M:accepted_date N:status O:remarks')],
  AWD: ['30-Trade Award Master Register.xlsx', 'Nomination Log', 3, S('A:period B:winner C:welder_id D:emp_no E:won F:site G:craft H:nominator I:productivity J:quality K:safety L:total M:status N:selected_month')],
};
module.exports = { SRC };

const num = (a) => [...a].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
const let_ = (n) => { let s = ''; while (n) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; };
const dec = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#10;/g, '\n').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const cellsOf = (inner) => [...(inner || '').matchAll(/<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map((m) => ({ c: m[1], r: +m[2], a: m[3], b: m[4] || '', s: (m[3].match(/ s="(\d+)"/) || [])[1], t: (m[3].match(/ t="(\w+)"/) || [])[1] }));
const mode = (a) => { const m = new Map(); a.forEach((x) => m.set(x, (m.get(x) || 0) + 1)); return [...m].sort((p, q) => q[1] - p[1])[0]?.[0]; };

function build(code) {
  const [file, sheetName, hr, cols, tops] = SRC[code];
  const z = F.unzipSync(fs.readFileSync(path.join(dir, file)));
  const g = (n) => (z[n] ? F.strFromU8(z[n]) : '');
  const wbx = g('xl/workbook.xml'), rels = (n) => [...g(n).matchAll(/<Relationship [^>]*>/g)].map((m) => ({ id: m[0].match(/ Id="([^"]+)/)[1], t: m[0].match(/Target="([^"]+)/)[1], ty: m[0].match(/Type="([^"]+)/)[1].split('/').pop(), type: m[0].match(/Type="([^"]+)/)[1], ext: /TargetMode="External"/.test(m[0]) }));
  const sheets = [...wbx.matchAll(/<sheet [^>]*>/g)].map((m) => m[0]), si = sheets.findIndex((s) => dec(s.match(/name="([^"]+)/)[1]) === sheetName);
  if (si < 0) throw new Error(`${code}: sheet ${sheetName} not found`);
  const wr = rels('xl/_rels/workbook.xml.rels'), full = (t) => t.replace(/^\/?(xl\/)?/, 'xl/');
  const sp = full(wr.find((r) => r.id === sheets[si].match(/r:id="([^"]+)/)[1]).t);
  const x = g(sp), a = x.indexOf('<sheetData'), b = x.indexOf('</sheetData>');
  const sis = [...g('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map((m) => m[0]);
  const last = Math.max(...Object.keys(cols).map(num)), out = {}, strings = [];
  const rowsX = [...x.slice(a, b).matchAll(/<row ([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)].map((m) => ({ a: m[1], r: +m[1].match(/r="(\d+)"/)[1], cells: m[2] || '' }));

  // Title and header rows, with only their own texts kept from the shared strings.
  const head = rowsX.filter((r) => r.r <= hr).map((r) => `<row ${r.a.replace(/ (?:x14ac:dyDescent|spans)="[^"]*"/g, '')}>${cellsOf(r.cells).filter((c) => r.r < hr || num(c.c) <= last).map((c) => {
    let v = '', t = c.t;
    if (/<f/.test(c.b)) { const f = c.b.match(/<f[^>]*>[\s\S]*?<\/f>/)?.[0] || ''; t = undefined; v = /[[\]]\d|#REF/.test(f) || !f ? '' : `${f.replace(/<f[^>]*>/, '<f>')}${tops && tops[c.c + c.r] ? `<v>{{${c.c + c.r}}}</v>` : ''}`; }
    else if (t === 's') { let k = sis[+c.b.match(/<v>(\d+)/)[1]]; strings.push(k); v = `<v>${strings.length - 1}</v>`; }
    else v = c.b;
    return `<c r="${c.c}${c.r}"${c.s ? ` s="${c.s}"` : ''}${v && t ? ` t="${t}"` : ''}>${v}</c>`;
  }).join('')}</row>`).join('');

  // The most used style and row height of the data rows.
  const data = rowsX.filter((r) => r.r > hr && r.cells), by = {};
  data.slice(0, 4000).forEach((r) => cellsOf(r.cells).forEach((c) => { if (num(c.c) <= last && (c.b || data.length < 40)) (by[c.c] ||= []).push(c.s || '0'); }));
  data.slice(0, 200).forEach((r) => cellsOf(r.cells).forEach((c) => { if (num(c.c) <= last && !by[c.c]) by[c.c] = [c.s || '0']; }));
  const styles = g('xl/styles.xml'), fmts = Object.fromEntries([...styles.matchAll(/<numFmt numFmtId="(\d+)" formatCode="([^"]*)"/g)].map((m) => [m[1], dec(m[2])]));
  const xfs = [...styles.match(/<cellXfs[\s\S]*?<\/cellXfs>/)[0].matchAll(/<xf [^>]*>/g)].map((m) => m[0].match(/numFmtId="(\d+)"/)?.[1] || '0');
  const isDate = (s) => { const n = xfs[+s]; return (+n >= 14 && +n <= 22) || /[dy]/i.test((fmts[n] || '').replace(/\[[^\]]*\]|"[^"]*"/g, '')); };
  const meta = { code, name: sheetName, sheet: sp, hr, last: let_(last), tops: tops || {}, ht: null, cols: [] };
  const ht = mode(data.map((r) => (/customHeight/.test(r.a) ? r.a.match(/ ht="([\d.]+)"/)?.[1] : '') || ''));
  if (ht) meta.ht = +ht;
  for (let i = 1; i <= last; i++) { const L = let_(i); let s = mode(by[L] || ['0']); if (isDate(s) && !/date|_received|closeout|period|month|expiry|recert|surveillance|report_received/.test(cols[L] || '')) s = mode((by[L] || []).filter((q) => !isDate(q))) || mode((by.D || by.C || ['0']).filter((q) => !isDate(q))) || '0'; meta.cols.push({ c: L, k: cols[L] || '', s: +s, d: isDate(s) ? 1 : 0, p: /%/.test(fmts[xfs[+s]] || '') || ['9', '10'].includes(xfs[+s]) ? 1 : 0 }); }

  // Tail: the parts that belong to the format.
  const slX = (x.slice(b + 12).match(/<ext [^>]*>(?:(?!<\/ext>)[\s\S])*slicerList[\s\S]*?<\/ext>/) || [''])[0];
  let tail = x.slice(b + 12).replace(/<extLst>[\s\S]*?<\/extLst>/g, '');
  const take = (re) => (tail.match(re) || []).join('');
  const clampR = (sq) => sq.split(' ').map((q) => { const m = q.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/); if (!m) return ''; const r0 = +m[2]; return r0 <= hr + 6 && r0 > 1 && num(m[1]) <= last ? `${m[1]}${Math.max(r0, hr + 1)}:${let_(Math.min(num(m[3] || m[1]), last))}{{END}}` : ''; }).filter(Boolean)[0] || '';
  const okF = (s) => !/#REF|!|\[\d/.test(s);
  const seen = new Set();
  const cf = (tail.match(/<conditionalFormatting[\s\S]*?<\/conditionalFormatting>/g) || []).map((c) => { const q = clampR(c.match(/sqref="([^"]+)"/)[1]); if (!q || !okF(c) || seen.has(q + c.slice(c.indexOf('<cfRule')))) return ''; seen.add(q + c.slice(c.indexOf('<cfRule'))); return `<conditionalFormatting sqref="${q}">${c.slice(c.indexOf('<cfRule'))}`; }).join('');
  const dvs = [...tail.matchAll(/<dataValidation ([^>]*)>([\s\S]*?)<\/dataValidation>/g)].filter((m) => /type="list"/.test(m[1]) && okF(m[2])).map((m) => { const q = clampR(m[1].match(/sqref="([^"]+)"/)[1]); return q && !/\$?[A-Z]+\$?\d/.test(m[2]) ? `<dataValidation ${m[1].replace(/sqref="[^"]+"/, `sqref="${q}"`).replace(/ xr:uid="[^"]*"/, '')}>${m[2]}</dataValidation>` : ''; }).filter(Boolean);
  const mg = [...take(/<mergeCells[\s\S]*?<\/mergeCells>/g).matchAll(/ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)].filter((m) => +m[4] <= hr).map((m) => `<mergeCell ref="${m[1]}${m[2]}:${m[3]}${m[4]}"/>`);
  const links = [...take(/<hyperlinks>[\s\S]*?<\/hyperlinks>/g).matchAll(/<hyperlink [^>]*>/g)].map((m) => m[0]).filter((h) => +h.match(/ref="[A-Z]+(\d+)/)[1] <= hr && /location=/.test(h) && !/r:id=/.test(h))
    .map((h) => `<hyperlink ref="${h.match(/ref="([^"]+)"/)[1]}" location="'${sheetName}'!A${/\D([1-6])"$/.test(h.match(/location="[^"]*"/)[0]) || +(h.match(/location="[^"]*?(\d+)"/)?.[1] || 0) <= hr ? 1 : '{{END}}'}"/>`);
  const srel = rels(sp.replace('worksheets/', 'worksheets/_rels/') + '.rels'), keep = srel.filter((r) => !r.ext && (r.ty === 'drawing' || r.ty === 'table' || r.ty === 'slicer' || (r.ty === 'vmlDrawing' && tail.includes(`legacyDrawingHF r:id="${r.id}"`))));
  const has = (id) => keep.some((r) => r.id === id);
  const draw = (tail.match(/<drawing [^>]*>/) || []).filter((d) => has(d.match(/r:id="([^"]+)/)[1])).join('') + (tail.match(/<legacyDrawingHF [^>]*>/) || []).filter((d) => has(d.match(/r:id="([^"]+)/)[1])).join('');
  meta.tail1 = (mg.length ? `<mergeCells count="${mg.length}">${mg.join('')}</mergeCells>` : '') + cf + (dvs.length ? `<dataValidations count="${dvs.length}">${dvs.join('')}</dataValidations>` : '');
  meta.links = links.join('');
  const tb = keep.find((r) => r.ty === 'table');
  meta.tail2 = take(/<printOptions[^>]*>/g) + take(/<pageMargins[^>]*>/g) + take(/<pageSetup[^>]*>/g).replace(/ r:id="[^"]*"/, '') + take(/<headerFooter[\s\S]*?<\/headerFooter>/g) + draw + (tb ? `<tableParts count="1"><tablePart r:id="${tb.id}"/></tableParts>` : '') + (slX ? `<extLst>${slX}</extLst>` : '');
  if (!tb && /<autoFilter/.test(tail)) meta.filter = 1;
  let pre = x.slice(0, a).replace(/<dimension[^>]*>/, '').replace(/<selection [^>]*>/g, '').replace(/<sheetPr[^>]*filterMode="1"/, (m) => m.replace(' filterMode="1"', '')).replace(/ tabSelected="1"/, '').replace(/<sheetView /, '<sheetView tabSelected="1" ').replace(/ topLeftCell="[^"]*"/g, '');
  pre = pre.replace(/<pane ([^>]*)>/, (m) => (/ySplit="(\d+)/.test(m) ? m.replace(/\/?>$/, ` topLeftCell="${/xSplit="(\d+)/.test(m) ? let_(+m.match(/xSplit="(\d+)/)[1] + 1) : 'A'}${+m.match(/ySplit="(\d+)/)[1] + 1}"/>`) : m.replace(/\/?>$/, ` topLeftCell="${let_(+(m.match(/xSplit="(\d+)/) || [0, 0])[1] + 1)}1"/>`)));

  out[sp] = pre + `<sheetData>${head}{{ROWS}}</sheetData>{{TAIL}}</worksheet>`;
  const files = {}, types = new Set(), add = (p) => { if (z[p]) files[p] = z[p]; };
  const rx = (list) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map((r) => `<Relationship Id="${r.id}" Type="${r.type}" Target="${r.t}"/>`).join('')}{{RELS}}</Relationships>`;
  out[sp.replace('worksheets/', 'worksheets/_rels/') + '.rels'] = rx(keep);
  const slicers = [], caches = [];
  for (const r of keep) {
    const p = 'xl/' + r.t.replace(/^\/?(xl\/|\.\.\/)?/, '');
    if (r.ty === 'slicer') { add(p); slicers.push(p); continue; }
    if (r.ty === 'table') {
      let t = g(p); const cs = [...t.matchAll(/<tableColumn [^>]*?name="([^"]*)"[^>]*?(?:\/>|>[\s\S]*?<\/tableColumn>)/g)].map((m) => m[0]);
      const n = cs.length; meta.last = let_(n); while (meta.cols.length < n) meta.cols.push({ c: let_(meta.cols.length + 1), k: '', s: 0, d: 0, p: 0 }); meta.cols.length = Math.max(n, last);
      const open = t.match(/<table [^>]*>/)[0].replace(/ totalsRow(Count|Shown)="[^"]*"/g, '').replace(/ ref="[^"]*"/, ` ref="A${hr}:${let_(n)}{{END}}"`).replace(/ tableType="[^"]*"/, '');
      t = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${open}<autoFilter ref="A${hr}:${let_(n)}{{END}}"/><tableColumns count="${n}">${cs.map((c) => c.match(/<tableColumn [^>]*>/)[0].replace(/ (totalsRow\w+|queryTableFieldId)="[^"]*"/g, '').replace(/\/?>$/, '/>')).join('')}</tableColumns>${(t.match(/<tableStyleInfo[^>]*>/) || [''])[0]}</table>`;
      out[p] = t; meta.table = p;
    } else {
      add(p); const rp = p.replace(/([^/]+)$/, '_rels/$1.rels'); if (!z[rp]) continue;
      const media = rels(rp).filter((q) => !q.ext && q.ty === 'image'); media.forEach((q) => { const mp = 'xl/' + q.t.replace(/^\/?(xl\/|\.\.\/)?/, ''); add(mp); types.add(mp.split('.').pop()); });
      out[rp] = rx(media).replace('{{RELS}}', '');
    }
  }
  // Slicer buttons: the caches that belong to this sheet's table.
  if (slicers.length) { const names = new Set(slicers.flatMap((p) => [...g(p).matchAll(/ cache="([^"]+)"/g)].map((m) => m[1]))); wr.filter((r) => r.ty === 'slicerCache').forEach((r, i) => { const p = full(r.t); if (names.has(g(p).match(/<slicerCacheDefinition [^>]*name="([^"]+)/)?.[1])) { add(p); caches.push({ id: `rId${20 + i}`, type: r.type, t: p.slice(3), n: g(p).match(/<slicerCacheDefinition [^>]*name="([^"]+)/)[1] }); } }); }
  const dn = [...wbx.matchAll(/<definedName [^>]*name="_xlnm\.Print_Titles"[^>]*localSheetId="(\d+)"[^>]*>([\s\S]*?)<\/definedName>/g)].find((m) => +m[1] === si);
  out['xl/workbook.xml'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="15000"/></bookViews><sheets><sheet name="{{SHEET}}" sheetId="1" r:id="rId1"/></sheets>${caches.length || (dn && okF(dn[2].replace(/^'?[^'!]+'?!/, ''))) ? `<definedNames>${dn && okF(dn[2].replace(/^'?[^'!]+'?!/, '')) ? `<definedName name="_xlnm.Print_Titles" localSheetId="0">'{{SHEET}}'!${dn[2].split('!').pop()}</definedName>` : ''}${caches.map((c) => `<definedName name="${c.n}">#N/A</definedName>`).join('')}</definedNames>` : ''}<calcPr calcId="191029" fullCalcOnLoad="1"/>${caches.length ? `<extLst><ext uri="{46BE6895-7355-4a93-B00E-2C351335B9C9}" xmlns:x15="http://schemas.microsoft.com/office/spreadsheetml/2010/11/main"><x15:slicerCaches xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main">${caches.map((c) => `<x14:slicerCache r:id="${c.id}"/>`).join('')}</x15:slicerCaches></ext></extLst>` : ''}</workbook>`;
  const base = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/', theme = wr.find((r) => r.ty === 'theme');
  out['xl/_rels/workbook.xml.rels'] = rx([{ id: 'rId1', type: base + 'worksheet', t: sp.slice(3) }, { id: 'rId2', type: base + 'styles', t: 'styles.xml' }, { id: 'rId3', type: base + 'sharedStrings', t: 'sharedStrings.xml' }, ...(theme ? [{ id: 'rId4', type: base + 'theme', t: full(theme.t).slice(3) }] : []), ...caches]).replace('{{RELS}}', '');
  out['_rels/.rels'] = rx([{ id: 'rId1', type: base + 'officeDocument', t: 'xl/workbook.xml' }]).replace('{{RELS}}', '');
  out['xl/sharedStrings.xml'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">${strings.join('')}</sst>`;
  add('xl/styles.xml'); if (theme) add(full(theme.t));
  const ct = 'application/vnd.openxmlformats-officedocument.', mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', emf: 'image/x-emf', gif: 'image/gif', wmf: 'image/x-wmf' };
  out['[Content_Types].xml'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="vml" ContentType="${ct}vmlDrawing"/>${[...types].map((t) => `<Default Extension="${t}" ContentType="${mime[t] || 'application/octet-stream'}"/>`).join('')}<Override PartName="/xl/workbook.xml" ContentType="${ct}spreadsheetml.sheet.main+xml"/><Override PartName="/${sp}" ContentType="${ct}spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${ct}spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${ct}spreadsheetml.sharedStrings+xml"/>${theme ? `<Override PartName="/${full(theme.t)}" ContentType="${ct}theme+xml"/>` : ''}${meta.table ? `<Override PartName="/${meta.table}" ContentType="${ct}spreadsheetml.table+xml"/>` : ''}${keep.filter((r) => r.ty === 'drawing').map((r) => `<Override PartName="/xl/${r.t.replace(/^\/?(xl\/|\.\.\/)?/, '')}" ContentType="${ct}drawing+xml"/>`).join('')}${slicers.map((p) => `<Override PartName="/${p}" ContentType="application/vnd.ms-excel.slicer+xml"/>`).join('')}${caches.map((c) => `<Override PartName="/xl/${c.t}" ContentType="application/vnd.ms-excel.slicerCache+xml"/>`).join('')}</Types>`;
  out['meta.json'] = JSON.stringify(meta);
  for (const k in out) files[k] = F.strToU8(out[k]);
  const bin = F.zipSync(files, { level: 9 });
  fs.writeFileSync(path.join(__dirname, '../../public/import/forms', code + '.bin'), bin);
  const texts = strings.map((s) => dec([...s.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''))).filter(Boolean);
  console.log(`${code.padEnd(4)} ${(bin.length / 1024).toFixed(0).padStart(5)} KB  row height ${meta.ht || 'auto'}  dates ${meta.cols.filter((c) => c.d).map((c) => c.c).join(',')}  slicers ${caches.length}  images ${types.size}  lists ${dvs.length}  colour rules ${(cf.match(/<cfRule/g) || []).length}  texts ${texts.length}`);
  return texts;
}
if (require.main === module) for (const c of only.length ? only : Object.keys(SRC)) build(c);
