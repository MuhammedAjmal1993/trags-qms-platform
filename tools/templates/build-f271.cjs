// Builds the F271 R1 form template (public/import/forms/F271.bin) from the TRAGS workbook: only the "F271" sheet, its
// logo, styles and print setup are kept; formulas become {{field}} marks that src/lib/exactExport.ts fills.
// Signatures, dates of signing and Section C (verification) stay empty: people complete them.
//   node tools/templates/build-f271.cjs "<folder>/F271_R1_Observation_Disposition_1 any.xlsm"
const fs = require('fs'), F = require('fflate');
const z = F.unzipSync(new Uint8Array(fs.readFileSync(process.argv[2]))), g = (p) => (z[p] ? F.strFromU8(z[p]) : '');
const wb = g('xl/workbook.xml'), rel = Object.fromEntries([...g('xl/_rels/workbook.xml.rels').matchAll(/<Relationship [^>]*>/g)].map((m) => [m[0].match(/Id="([^"]+)"/)[1], m[0].match(/Target="([^"]+)"/)[1].replace(/^\/xl\//, '')]));
const path = `xl/${rel[wb.match(/<sheet [^>]*name="F271"[^>]*r:id="([^"]+)"/)[1]]}`;
let x = g(path);
const sis = [...g('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map((m) => m[1] || '');
const FIELD = { S: 'description', T: 'correction', U: 'root_cause', V: 'corrective_action', I: 'finding_no', G: 'issue_date', M: 'report_no', R: 'proposed_by' };
const log = [];
x = x.replace(/<c ([^>]*?)(\/>|>([\s\S]*?)<\/c>)/g, (all, a, _e, body = '') => {
  const ref = a.match(/r="([A-Z]+)(\d+)"/), at = ref[1] + ref[2], row = +ref[2], helper = ref[1].length > 1 || ref[1] === 'Z', st = a.match(/ s="\d+"/)?.[0] || '';
  if (helper) return '';
  const f = body.match(/<f[^>]*>([\s\S]*?)<\/f>/)?.[1];
  if (/<f/.test(body)) {
    let v = '';
    const box = /☐|☑/.test(all) || /☐/.test(f || '');
    if (row >= 24 || row === 17 && ref[1] !== 'A') v = box ? '☐' : '';
    else if (box) v = `{{box:${at}}}`;
    else v = { E3: '{{finding_no}}', L3: '{{issue_date}}', S3: '{{report_no}}', A9: '{{description}}', T11: '{{correction_target}}', A12: '{{correction}}', A14: '{{root_cause}}', T15: '{{ca_target}}', A16: '{{corrective_action}}', A17: '{{actionee}}' }[at] || '';
    log.push(`${at}: ${v || '(blank)'}  ← ${(f || '').slice(0, 110)}`);
    return v ? `<c r="${at}"${st} t="inlineStr"><is><t xml:space="preserve">${v}</t></is></c>` : `<c r="${at}"${st}/>`;
  }
  if (/t="s"/.test(a)) return `<c r="${at}"${st} t="inlineStr"><is>${sis[+body.match(/<v>(\d+)/)[1]]}</is></c>`;
  return all;
});
x = x.replace(/<controls>[\s\S]*?<\/controls>/g, '').replace(/<legacyDrawing [^>]*\/>/g, '').replace(/<mc:AlternateContent[\s\S]*?<\/mc:AlternateContent>/g, '').replace(/<dataValidations[\s\S]*?<\/dataValidations>/g, '').replace(/ codeName="[^"]*"/g, '');
const out = {}, put = (p, s) => { out[p] = F.strToU8(s); };
const rels = g(path.replace(/worksheets\/([^/]+)$/, 'worksheets/_rels/$1.rels')), keep = [];
for (const m of rels.matchAll(/<Relationship [^>]*>/g)) { const t = m[0].match(/Target="([^"]+)"/)[1].replace(/^(\.\.|\/xl)\//, ''); if (!/drawings\/drawing|printerSettings/.test(t)) continue; keep.push(m[0]); out[`xl/${t}`] = z[`xl/${t}`]; if (/drawing/.test(t)) { const r = `xl/drawings/_rels/${t.split('/').pop()}.rels`; if (z[r]) { let d = g(`xl/${t}`).replace(/ macro="[^"]*"/g, ' macro=""'); put(`xl/${t}`, d); out[r] = z[r]; for (const q of g(r).matchAll(/Target="([^"]+)"/g)) { const p = `xl/${q[1].replace(/^(\.\.|\/xl)\//, '')}`; if (z[p]) out[p] = z[p]; } } } }
put('xl/worksheets/sheet1.xml', x); put('xl/worksheets/_rels/sheet1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${keep.join('')}</Relationships>`);
out['xl/styles.xml'] = z['xl/styles.xml']; out['xl/theme/theme1.xml'] = z['xl/theme/theme1.xml'];
const area = wb.match(/<definedName [^>]*_xlnm\.Print_Area[^>]*>F271![^<]*<\/definedName>/)?.[0]?.replace(/localSheetId="\d+"/, 'localSheetId="0"') || '';
put('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="F271" sheetId="1" r:id="rId1"/></sheets>${area ? `<definedNames>${area}</definedNames>` : ''}</workbook>`);
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
put('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/><Relationship Id="rId3" Type="${R}/theme" Target="theme/theme1.xml"/></Relationships>`);
put('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
const dr = Object.keys(out).filter((p) => /drawings\/drawing\d+\.xml$/.test(p));
put('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="svg" ContentType="image/svg+xml"/><Default Extension="bin" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.printerSettings"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${dr.map((p) => `<Override PartName="/${p}" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`).join('')}</Types>`);
fs.writeFileSync('public/import/forms/F271.bin', F.zipSync(out, { level: 9 }));
if (process.argv.includes('-v')) console.log(log.join('\n'));
console.log(Object.keys(out).join(' '));
