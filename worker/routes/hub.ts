// Data for the redesigned dashboards (/qms/#app/...). One cached payload per data version.
// SQLite builds each register's rows as one JSON string (json_group_array), so the worker only joins
// strings: no per-row parsing, which keeps the request inside the free plan's CPU limit.
import { Hono } from 'hono';
import { type AppEnv, requirePerm } from '../lib';
import { byParts, cached } from '../cache';
import { TEAMS, IAR_EXAMPLE } from '../hubfixed';

export const hubRoutes = new Hono<AppEnv>();

const J = (k: string) => `json_extract(data,'$.${k}')`;

// [columns, select]. Column names are the short keys the dashboards read.
const Q: Record<string, [string[], string]> = {
  FND: [['uid', 'd', 't', 's', 'c', 'sc', 'e', 'w', 'cl', 'p', 'k', 'cd', 'r', 'fn', 'loc', 'act', 'rec', 'rb', 'ds', 'id'],
    `SELECT uid, substr(plan_date,1,10) d, UPPER(finding_type) t, status s, category c, sub_category sc, ext_int e, won w, client cl, process p, criticality k,
      substr(close_date,1,10) cd, report_no r, ${J('finding_no')} fn, ${J('location')} loc, ${J('actionee')} act, ${J('recipient')} rec, ${J('raised_by')} rb,
      CASE WHEN plan_date >= strftime('%Y','now','-1 year') || '-01-01' THEN substr(${J('description')},1,170) END ds, id
     FROM records WHERE register='FND' AND deleted=0`],
  AUD: [['uid', 'd', 'a', 's', 'c', 'sc', 'e', 'w', 'cl', 'p', 'r', 'pj', 'au', 'ae'],
    `SELECT uid, substr(plan_date,1,10) d, substr(actual_date,1,10) a, status s, category c, sub_category sc, ext_int e, won w, client cl, process p, report_no r,
      ${J('project')} pj, ${J('auditor')} au, ${J('auditee')} ae FROM records WHERE register='AUD' AND deleted=0`],
  TRN: [['uid', 'd', 'a', 's', 'c', 'sc', 'w', 'p', 'sj', 'n', 'h', 'e', 'loc', 'by', 'rs', 'pd'],
    `SELECT uid, substr(plan_date,1,10) d, substr(actual_date,1,10) a, status s, category c, sub_category sc, won w, process p, substr(${J('subject')},1,90) sj, num1 n, num2 h,
      ext_int e, ${J('location')} loc, ${J('conducted_by')} "by", ${J('reason')} rs, substr(${J('plan_doc')},1,60) pd
     FROM records WHERE register='TRN' AND deleted=0`],
  CFB: [['uid', 'd', 's', 'c', 'sc', 'e', 'w', 'cl', 'p', 'r', 'v', 'ds'],
    `SELECT uid, substr(plan_date,1,10) d, status s, category c, sub_category sc, ext_int e, won w, client cl, process p, report_no r, num1 v, substr(${J('description')},1,150) ds
     FROM records WHERE register='CFB' AND deleted=0`],
  NFI: [['d', 'a', 's', 'sc', 'w', 'r', 'ins', 'loc', 'itp', 'tpi', 'po', 'res'],
    `SELECT substr(plan_date,1,10) d, substr(actual_date,1,10) a, status s, sub_category sc, won w, report_no r, ${J('inspector')} ins, substr(${J('location')},1,60) loc,
      substr(${J('itp_desc')},1,60) itp, client tpi, substr(${J('po_no')},1,40) po, finding_type res FROM records WHERE register='NFI' AND deleted=0`],
  RFI: [['m', 'p', 'cl', 'w', 's', 'cu', 'n'],
    `SELECT substr(COALESCE(actual_date,plan_date),1,7) m, process p, client cl, won w, UPPER(COALESCE(status,'')) s, UPPER(TRIM(${J('inspector')})) cu, COUNT(*) n
     FROM records WHERE register='RFI' AND deleted=0 GROUP BY 1,2,3,4,5,6`],
  WRR: [['m', 'st', 'wt', 'w', 'f', 'rj', 'jr', 'jw', 'lm', 'lr', 'wd'],
    `SELECT substr(actual_date,1,7) m, process st, category wt, won w, SUM(COALESCE(num1,0)) f, SUM(COALESCE(num2,0)) rj, SUM(COALESCE(num3,0)) jr,
      SUM(COALESCE(${J('joints_welded')},0)) jw, SUM(COALESCE(${J('lm_welded')},0)) lm, SUM(COALESCE(${J('lm_rej')},0)) lr, COUNT(DISTINCT report_no) wd
     FROM records WHERE register='WRR' AND deleted=0 GROUP BY 1,2,3,4`],
  WRRW: [['y', 'id', 'nm', 'st', 'f', 'rj'],
    `SELECT substr(actual_date,1,4) y, report_no id, MAX(${J('welder_name')}) nm, MAX(process) st, SUM(COALESCE(num1,0)) f, SUM(COALESCE(num2,0)) rj
     FROM records WHERE register='WRR' AND deleted=0 GROUP BY 1,2 HAVING f > 0`],
  LLR: [['uid', 'd', 's', 't', 'p', 'k', 'ds'],
    `SELECT uid, substr(plan_date,1,10) d, status s, finding_type t, process p, criticality k, substr(${J('description')},1,160) ds FROM records WHERE register='LLR' AND deleted=0`],
  AWD: [['d', 's', 'c', 'r', 'wn', 'nm', 'wid', 'pj'],
    `SELECT substr(plan_date,1,10) d, status s, category c, report_no r, ${J('winner')} wn, ${J('name')} nm, ${J('welder_id')} wid, ${J('project')} pj FROM records WHERE register='AWD' AND deleted=0`],
  MRA: [['r', 's', 'dd', 'ac', 'ow'],
    `SELECT report_no r, status s, substr(due_date,1,10) dd, substr(${J('action')},1,120) ac, ${J('owner')} ow FROM records WHERE register='MRA' AND deleted=0`],
  RSK: [['uid', 'd', 's', 'c', 'p', 'k', 'v'],
    `SELECT uid, substr(plan_date,1,10) d, status s, category c, process p, criticality k, num1 v FROM records WHERE register IN ('RSK','OPP') AND deleted=0`],
  WLD: [['s', 'c', 'p', 'dd'],
    `SELECT status s, category c, process p, substr(due_date,1,10) dd FROM records WHERE register='WLD' AND deleted=0`],
};

// Findings for the controlled-form previews (F21 / F271 / F257): records with a disposition first, then the latest.
const FORMS = `SELECT json_group_array(json_object('id',id,'uid',uid,'no',fn,'cat',cat,'crit',crit,'type',type,'won',won,'client',client,'date',d,'ref',ref,'by',rb,'proc',proc,
    'loc',loc,'rec',rec,'act',act,'desc',ds,'corr',corr,'rc',rc,'ca',ca,'tgt',tgt,'appr',appr,'status',status)) AS j FROM (
  SELECT id, uid, ${J('finding_no')} fn, UPPER(finding_type) cat, criticality crit, ext_int type, won, client, substr(plan_date,1,10) d, report_no ref, ${J('raised_by')} rb,
    process proc, ${J('location')} loc, ${J('recipient')} rec, ${J('actionee')} act, substr(${J('description')},1,1200) ds, substr(${J('correction')},1,800) corr,
    substr(${J('root_cause')},1,800) rc, substr(${J('corrective_action')},1,800) ca, substr(COALESCE(${J('ca_target')},${J('correction_target')}),1,10) tgt,
    substr(due_date,1,10) appr, status
  FROM records WHERE register='FND' AND deleted=0 AND ${J('description')} IS NOT NULL AND ${J('finding_no')} IS NOT NULL
  ORDER BY (${J('root_cause')} IS NOT NULL AND ${J('root_cause')} <> '') DESC, plan_date DESC LIMIT 40)`;

// ISO 9001:2026 transition tracker (register ITT).
const ITT = `SELECT json_group_array(json_array(ref, clause, chg, s, t)) AS j FROM (
  SELECT report_no ref, category clause, substr(${J('change')},1,160) chg, status s, substr(due_date,1,10) t FROM records WHERE register='ITT' AND deleted=0 ORDER BY report_no)`;

// Exported for the offline check script.
export const HUB_SQL = { Q, FORMS, ITT };

hubRoutes.get('/data', async (c) => {
  requirePerm(c, 'dashboard', 'view');
  return cached(c.env, 'hub:data2', async (env) => {
    const keys = Object.keys(Q);
    // "by" is a reserved word in SQL, so column names are quoted.
    const stmts = keys.map((k) => env.DB.prepare(`SELECT json_group_array(json_array(${Q[k][0].map((c) => `"${c}"`).join(',')})) AS j FROM (${Q[k][1]})`));
    stmts.push(env.DB.prepare(FORMS), env.DB.prepare(ITT));
    const res = await env.DB.batch<{ j?: string; at?: string }>(stmts);
    const part = (i: number) => (res[i].results[0]?.j as string) || '[]';
    const data = keys.map((k, i) => `${JSON.stringify(k)}:{"c":${JSON.stringify(Q[k][0])},"r":${part(i)}}`).join(',');
    const at = (await byParts(env, 'SELECT substr(MAX(updated_at),1,10) AS at FROM records <where>')).map((r) => r.at as string).filter(Boolean).sort().at(-1) || new Date().toISOString().slice(0, 10);
    return `{"at":${JSON.stringify(at)},"data":{${data}},"forms":${part(keys.length)},"itt":${part(keys.length + 1)},"teams":${JSON.stringify(TEAMS)},"iar":${JSON.stringify(IAR_EXAMPLE)}}`;
  }, { parts: true });
});
