// Signed-in quality pages: the Audit & Findings hub overview (current year only), the QMS performance
// monitoring mechanism, the Quality Performer Award plaque and the automation showcase.
// Internal text and names are served from here (not bundled into the public web app), so only signed-in
// users with permission can read them.
import { Hono } from 'hono';
import { cached } from '../cache';
import { type AppEnv, HttpError, requirePerm, can } from '../lib';

export const qualityRoutes = new Hono<AppEnv>();

const CLOSED = "LOWER(COALESCE(status,'')) IN ('closed','cancelled')";
const DROPPED = "COALESCE(status,'') IN ('Cancelled','Postponed')";
const TARGETS: Record<string, number> = { audit_completion: 0.9, ncr_closure: 0.9, repair_rate: 0.015, rfi_rejection: 0.02, training_completion: 0.95, customer_satisfaction: 0.95, nfi_closure: 0.9 };

async function kpiTargets(db: D1Database) {
  const r = await db.prepare("SELECT value FROM settings WHERE key='kpi_targets'").first<{ value: string }>();
  try { return { ...TARGETS, ...(r?.value ? JSON.parse(r.value) : {}) }; } catch { return TARGETS; }
}

// ---------- Audit & Findings hub: this calendar year only ----------
qualityRoutes.get('/audit-hub', async (c) => {
  const user = c.get('user');
  const may = { audits: can(user, 'audits', 'view'), findings: can(user, 'findings', 'view'), feedback: can(user, 'feedback', 'view') };
  if (!may.audits && !may.findings) throw new HttpError(403, 'You do not have access to Audit & Findings.');
  const year = String(new Date().getUTCFullYear());
  const key = `audit-hub:${year}:${new Date().toISOString().slice(0, 10)}:${Number(may.audits)}${Number(may.findings)}${Number(may.feedback)}`;
  return cached(c.env, key, async () => {
    const db = c.env.DB;
    // Every query filters on the record's own year (plan / issue date), so no earlier year is counted.
    const Y = (sql: string) => db.prepare(sql).bind(year);
    const FND = "FROM records WHERE register='FND' AND deleted=0 AND substr(plan_date,1,4) = ?";
    const AUD = "FROM records WHERE register='AUD' AND deleted=0 AND substr(plan_date,1,4) = ?";
    const DUE = `actual_date IS NULL AND plan_date < date('now') AND NOT ${DROPPED}`;
    const res = await db.batch([
      Y(`SELECT substr(plan_date,1,7) AS m, COUNT(*) AS planned, SUM(CASE WHEN actual_date IS NOT NULL THEN 1 ELSE 0 END) AS conducted ${AUD} GROUP BY m ORDER BY m`),
      Y(`SELECT COALESCE(sub_category,'(blank)') AS k, COUNT(*) AS planned, SUM(CASE WHEN actual_date IS NOT NULL THEN 1 ELSE 0 END) AS conducted,
         SUM(CASE WHEN ${DUE} THEN 1 ELSE 0 END) AS overdue ${AUD} GROUP BY k ORDER BY planned DESC`),
      Y(`SELECT substr(plan_date,1,7) AS m, UPPER(COALESCE(finding_type,'')) AS t, COUNT(*) AS n ${FND} GROUP BY m, t ORDER BY m`),
      Y(`SELECT UPPER(COALESCE(finding_type,'')) AS t, COUNT(*) AS n, SUM(CASE WHEN ${CLOSED} THEN 1 ELSE 0 END) AS closed,
         SUM(CASE WHEN NOT ${CLOSED} AND julianday('now') - julianday(plan_date) > 90 THEN 1 ELSE 0 END) AS over90 ${FND} GROUP BY t ORDER BY n DESC`),
      Y(`SELECT COALESCE(json_extract(data,'$.issue_category'),'Not classified') AS k, COUNT(*) AS n, SUM(CASE WHEN ${CLOSED} THEN 0 ELSE 1 END) AS open ${FND} GROUP BY k ORDER BY n DESC, k LIMIT 8`),
      Y(`SELECT id, uid, report_no, json_extract(data,'$.finding_no') AS finding_no, finding_type AS t, sub_category AS source, plan_date AS date,
         CAST(julianday(date('now')) - julianday(plan_date) AS INTEGER) AS age, json_extract(data,'$.actionee') AS actionee ${FND} AND NOT ${CLOSED} ORDER BY plan_date LIMIT 8`),
      Y(`SELECT COALESCE(sub_category,'(blank)') AS k, COUNT(*) AS n, AVG(num1) AS score, SUM(CASE WHEN ${CLOSED} THEN 0 ELSE 1 END) AS open
         FROM records WHERE register='CFB' AND deleted=0 AND substr(plan_date,1,4) = ? GROUP BY k ORDER BY n DESC`),
      Y(`SELECT COALESCE(status,'(blank)') AS k, COUNT(*) AS n FROM records WHERE register='LLR' AND deleted=0 AND substr(plan_date,1,4) = ? GROUP BY k ORDER BY n DESC`),
    ]);
    const rows = (i: number) => res[i].results as any[];
    return JSON.stringify({
      year,
      targets: await kpiTargets(db),
      audits: may.audits ? { byMonth: rows(0), byType: rows(1) } : null,
      findings: may.findings ? { byMonth: rows(2), byType: rows(3), categories: rows(4), open: rows(5) } : null,
      feedback: may.feedback ? rows(6) : null,
      lessons: may.findings ? rows(7) : null,
    });
  });
});

// Evaluation methodology for the Quality Performer of the Year, as supplied by QA/QC (sections A to F).
// Keep the wording to that document; do not add criteria that are not in it.
const ELEMENTS = [
  { name: 'Objectives', expect: ['To be complied 100% as per assigned objective (if not specifically assigned, HOD/PM shall establish the objective at the start of the year to meet company goals).'] },
  { name: 'Trainings', expect: ['To be carried out on time as per the approved training plan or to be identified by the HOD (if not specifically assigned, HOD/PM shall establish the training plan).'] },
  { name: 'Providing the disposition to NCR/deviation of QMS', expect: ['Within 7 days of receipt.'] },
  { name: 'Corrective Action Adherence', expect: ['Implementation of the action plan in the system within the agreed timeframe with the auditor.'] },
  { name: 'Internal NCR raised within department/Projects', expect: ['Identifying non-compliance within the department or operation and getting it corrected internally.'] },
  { name: 'Risk (Montecarlo)', expect: ['Complying with risk review cycles and closing the open mitigation action within the agreed time.'] },
  { name: 'Significant Lesson Learnt Identification', expect: ['Identifying and recording lessons learnt within the department, and/or', 'Identifying and recording lessons learnt on completion of each project (WON).'] },
];
const lead = (department: string, name: string) => ({ department, lead: name });
const METHODOLOGY = {
  award: 'Quality Performer of the Year',
  statement: 'The best complier (Department / Project) to the established elements will be honored as',
  elements: ELEMENTS,
  scoring: [
    { outcome: 'Full Compliance', distribution: '100%', score: 4 },
    { outcome: 'Near to Full Compliance', distribution: '80% to below 100%', score: 3 },
    { outcome: 'Partial Compliance', distribution: '50% to below 80%', score: 2 },
    { outcome: 'Minimal Compliance', distribution: 'Above 0% to below 50%', score: 1 },
    { outcome: 'No Action Taken', distribution: '0%', score: 0 },
  ],
  measuring: 'At the end of each year the data is to be filled by the Department / Project Head and provided to the QA/QC Manager.',
  evaluation: {
    note: 'Summarized by the QA/QC Manager for GM review.',
    year: '2024',
    participants: [
      lead('Estimation', 'Faheem Anjum'), lead('HR', 'Elie Azzi'), lead('Planning', 'Manoj Thoppil'), lead('Plant', 'Kishore Prakashan'),
      lead('Procurement', 'Mohamed Aznaz'), lead('Proposals & Contracts', 'Anthony Philips & Muhammed Ibrahim'), lead('Quality', 'Rajesh Verma'),
      lead('ROADS', 'Samir Sayed'), lead('SAFETY/HSE', 'Shaju Joseph'), lead('Store', 'Shekar A'), lead('TSS', 'Philip Jreije'),
      lead('Fabrication Shop', 'A.K. Nayak'), lead('Projects', 'A.K. Nayak'), lead('Projects', 'Ahmad Abdallah'), lead('Projects', 'Ashok Kumar'),
      lead('Projects', 'Devarajan Rajendran'), lead('Projects', 'Jad Azar'), lead('Projects', 'M.S. Rao'), lead('Projects', 'Naresh'), lead('Projects', 'Nshaat Hafez'),
      lead('Projects', 'Romeo Dele Rosa'), lead('Projects', 'Sanoj Varghese'),
      lead('Projects – NOC', 'Rohit Radhamohanan'),
    ],
  },
  // Project-level roles added by QA/QC. They take part as project leads only, never as a department head.
  projectManagers: [
    { name: 'Rohit Radhamohanan', role: 'NOC Project Manager', scope: 'Project level' },
    { name: 'Jad Azar', role: 'Project Manager', scope: 'Project level only' },
  ],
  nomination: 'By the General Manager.',
  announcement: [
    'Names of achievers and their Department / Project will be displayed in the Main Office on a plaque.',
    'Names of achievers and their Department / Project will be circulated within the organization.',
  ],
};

// ---------- Welder award and lessons wording (Quality Initiatives page) ----------
// Wording is taken from the controlled source named in `source`; do not add steps that are not in it.
const MECHANISM = {
  welderAward: {
    source: 'MRM 26/02 (13-Oct-2026), slide "TRAGS Monthly Welder Award"',
    criteria: [
      { t: 'Productivity', d: 'Inch-dia / linear metre output against the target.' },
      { t: 'Quality', d: 'Workmanship, specification compliance and low weld repair / rejection rate.' },
      { t: 'Safety & Behaviour', d: 'Safety compliance, process discipline, teamwork and housekeeping.' },
    ],
    steps: [
      { t: 'Nomination', d: 'Project and site leadership nominate eligible welders by the 30th of each month.' },
      { t: 'Consolidation & review', d: 'QA/QC consolidates nominations and reviews performance against the selection criteria.' },
      { t: 'Selection', d: 'Five welders are selected from the monthly nominations based on overall performance.' },
      { t: 'Eligibility control', d: 'The same welder cannot receive the award again. QA/QC keeps a Trade Award Register to prevent repeat selection.' },
      { t: 'Recognition', d: 'Each selected welder receives a Certificate of Appreciation and a cash voucher from Top Management.' },
    ],
    communication: ['Nominations are received from multiple project sites and workshops of Trading and Agency Services Limited Company W.L.L.', 'Award recipients and award details are communicated through TRAGS Times and site notice boards.'],
  },
  lessons: {
    source: 'MRM 26/02 (13-Oct-2026), "Changes that could affect the QMS", item 04',
    text: 'All departments to maintain and periodically review Lessons Learned records and communicate relevant learning outcomes to management for record and amendment into procedures and work practices.',
  },
};

// ---------- Quality Performer of the Year ----------
// Winners as shown on the award plaque supplied by QA/QC. Photos come from the Photo Library: an album
// titled "Quality Performer of the Year <year> …" appears automatically under that year.
const PERFORMER = {
  source: 'Award plaque and 2024 award presentation supplied by QA/QC; 2025 presentation date from the October 2026 quality input',
  presentedBy: { name: 'Mr. Ivan Morgan', role: 'General Manager, Trading and Agency Services Limited Company W.L.L.' },
  editions: [
    { year: '2024', edition: 'First edition', presented: '2025-02-21', winners: [
      { category: 'Project category', name: 'Mr. M. S. Rao', detail: 'PM – Tank Project, Mesaieed' },
      { category: 'Process category', name: 'Mr. Samir Sayed', detail: 'Road Services Division' },
    ] },
    { year: '2025', edition: 'Second edition', presented: '2026-10-13', winners: [{ category: null, name: 'The Combined Project Team', detail: 'Led by Mr. Jad Azar, Project Manager' }] },
  ],
};

qualityRoutes.get('/monitoring', async (c) => {
  requirePerm(c, 'culture', 'view');
  const db = c.env.DB;
  const res = await db.batch([
    db.prepare(`SELECT a.id, a.r2_key, json_extract(r.data,'$.title') AS title FROM attachments a JOIN records r ON r.id = a.record_id
      WHERE r.register='PHO' AND r.deleted=0 AND a.mime LIKE 'image/%' AND json_extract(r.data,'$.title') LIKE 'Quality Performer of the Year %' ORDER BY r.id, a.id`),
  ]);
  const photos = res[0].results as { id: number; r2_key: string; title: string }[];
  return c.json({
    mechanism: MECHANISM,
    methodology: METHODOLOGY,
    performer: { ...PERFORMER, editions: PERFORMER.editions.map((e) => ({ ...e, photos: photos.filter((p) => p.title.startsWith(`Quality Performer of the Year ${e.year}`)) })) },
  });
});

// ---------- Quality automation & dashboards ----------
qualityRoutes.get('/dashboards', (c) => {
  requirePerm(c, 'culture', 'view');
  // Looker Studio link from "02 Dashboards (Looker links + local dashboard)/link for studio.txt".
  return c.json({ looker: can(c.get('user'), 'dashboard', 'view') ? 'https://datastudio.google.com/reporting/110aa4b9-5ee9-49fa-9aac-10a43edc2b6d' : null });
});
