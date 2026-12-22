// Work order list with its linked records. One pass over the records: four separate searches per work order read
// 1.3 million rows for one page, a quarter of the free plan's daily allowance.
const OPEN = "NOT (LOWER(COALESCE(r.status,'')) IN ('closed','cancelled') OR (r.plan_date IS NOT NULL AND r.plan_date < strftime('%Y','now') || '-01-01'))";
export const WORK_ORDERS_SQL = `WITH a AS (
    SELECT r.won, COUNT(*) AS linked,
      SUM(CASE WHEN r.register='FND' AND ${OPEN} THEN 1 ELSE 0 END) AS open_findings,
      SUM(CASE WHEN r.register='FND' AND UPPER(COALESCE(r.finding_type,''))='NCR' AND ${OPEN} THEN 1 ELSE 0 END) AS open_ncr,
      MAX(COALESCE(r.actual_date, r.plan_date)) AS last_activity
    FROM records r WHERE r.deleted=0 AND r.won IS NOT NULL GROUP BY r.won)
  SELECT w.*, COALESCE(a.linked,0) AS linked, COALESCE(a.open_findings,0) AS open_findings, COALESCE(a.open_ncr,0) AS open_ncr, a.last_activity AS last_activity
  FROM work_orders w LEFT JOIN a ON a.won=w.won ORDER BY last_activity DESC NULLS LAST, w.won`;
