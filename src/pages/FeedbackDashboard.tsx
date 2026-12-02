// Customer Feedback Dashboard: the module's front page. The register table stays one click away (/r/CFB).
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Table2 } from 'lucide-react';
import { qs, useSWR } from '../api';
import { useApp } from '../ctx';
import { PageSkeleton, ErrorState } from '../components/ui';
import { FeedbackTab } from './DashSections';
import { FilterBar, useFilters, monthsBetween } from './Dashboard';

export default function FeedbackDashboard() {
  const flt = useFilters();
  const { f } = flt;
  const nav = useNavigate();
  const { can } = useApp();
  const { data: d, error, reload } = useSWR<any>(`/api/stats/dashboard${qs(f)}`);
  const months = useMemo(() => monthsBetween(f.from, f.to), [f.from, f.to]);
  if (!d) return error ? <ErrorState message={error} onRetry={reload} /> : <PageSkeleton />;
  return (
    <div className="page">
      <div className="page-head">
        <div><div className="eyebrow">Audit & Findings</div><h1>Customer Feedback Dashboard</h1><div className="sub">Surveys, appreciation, achievements and complaints.</div></div>
        <div className="row no-print"><button onClick={() => nav('/r/CFB')}><Table2 size={15} /> Register table</button>{can('feedback', 'create') && <button className="primary" onClick={() => nav('/r/CFB?new=1')}>+ New feedback</button>}</div>
      </div>
      <FilterBar {...flt} />
      <FeedbackTab f={f} d={d} months={months} />
    </div>
  );
}
