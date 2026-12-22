// The figures of the Monthly QA/QC Report in plain words, for the figure list and for "Changes since this issue".
import type { Fig } from './monthly';

export interface FigureLabel { key: string; group: string; label: string; kind: 'n' | 'n1' | 'pct' | 'pct2' | 'change' }
const list = (group: string, prefix: string, items: [string, string, FigureLabel['kind']?][]): FigureLabel[] => items.map(([k, label, kind = 'n']) => ({ key: `${prefix}.${k}`, group, label, kind }));
export const FIGURES: FigureLabel[] = [
  ...list('Audits', 'audits', [['planned', 'Planned in the month'], ['conducted', 'Conducted in the month'], ['pending', 'Planned, not held'], ['completion', 'Plan completion', 'pct'],
    ['surveillance.planned', 'Surveillances planned'], ['surveillance.conducted', 'Surveillances conducted'], ['audit.planned', 'Audits planned'], ['audit.conducted', 'Audits conducted'], ['qwa.planned', 'QWA planned'], ['qwa.conducted', 'QWA conducted'], ['other.planned', 'Other activities planned'], ['other.conducted', 'Other activities conducted']]),
  ...list('Findings', 'findings', [['total', 'All findings'], ['ncr', 'NCR'], ['obs', 'Observations'], ['afi', 'AFI / OFI'], ['audit', 'From audits'], ['operational', 'Operational'], ['closed', 'Closed at the cut-off'], ['open', 'Open at the cut-off'], ['closure', 'Closure rate', 'pct'], ['change', 'NCR + OBS against last month', 'change'],
    ['high', 'High criticality'], ['medium', 'Medium criticality'], ['low', 'Low criticality'], ['audit.ncr', 'From audits: NCR'], ['audit.obs', 'From audits: observations'], ['audit.afi', 'From audits: AFI'], ['audit.closed', 'From audits: closed'],
    ['operational.ncr', 'Operational: NCR'], ['operational.obs', 'Operational: observations'], ['operational.afi', 'Operational: AFI'], ['operational.closed', 'Operational: closed'], ['ncr.closed', 'NCR closed']]),
  ...list('Training', 'training', [['planned', 'Sessions planned'], ['held', 'Sessions held'], ['pending', 'Planned, not held'], ['completion', 'Plan completion', 'pct'], ['people', 'Participants'], ['average', 'Participants per session', 'n1'], ['recorded', 'Held and marked conducted'], ['delivered', 'Delivered completion', 'pct'], ['functions', 'Functions covered']]),
  ...list('Source inspection (NFI)', 'nfi', [['raised', 'NFIs raised'], ['raised_closed', 'NFIs raised and closed'], ['inspections', 'Inspections'], ['inspected', 'Inspections completed'], ['year_closed', 'Closed this year'], ['year_total', 'Raised this year'], ['closure', 'Closure this year', 'pct']]),
  ...list('RFI', 'rfi', [['ytd', 'RFIs this year'], ['approved', 'Approved', 'pct'], ['rejected', 'Rejected', 'pct2'], ['rejected_count', 'Rejected RFIs']]),
  ...list('Welding', 'weld', [['joints', 'Joints welded'], ['inch', 'Inch-dia', 'n1'], ['rt', "Joints RT'd"], ['accepted', 'Joints accepted'], ['rejected', 'Joints rejected'], ['films', 'Films'], ['films_rejected', 'Films rejected'], ['film_rate', 'Film repair rate', 'pct2'], ['joint_rate', 'Joint repair rate', 'pct2'], ['linear_rate', 'Linear repair rate', 'pct2'], ['repair_length', 'Repair length, mm'], ['circumference', 'Weld length, mm'],
    ['ytd_joints', 'Joints welded this year'], ['ytd_rt', "Joints RT'd this year"], ['ytd_rate', 'Joint repair rate this year', 'pct2']]),
  ...list('Customer feedback', 'feedback', [['month', 'Client achievements'], ['month_all', 'All feedback in the month'], ['positive', 'Positive records this year'], ['surveys', 'Surveys this year'], ['month_surveys', 'Surveys in the month'], ['claims', 'Claims in the month'], ['appreciations', 'Appreciations this year'], ['achievements', 'Achievements this year']]),
  ...list('Awards', 'awards', [['nominated', 'Welders nominated'], ['selected', 'Welders awarded'], ['year_nominated', 'Nominated this year'], ['year_selected', 'Awarded this year'], ['year_share', 'Selection this year', 'pct'], ['other', 'Other trade awards'], ['sites', 'Workshops and sites']]),
  ...list('Lessons learned', 'lessons', [['count', 'Logged in the month'], ['year', 'Logged this year'], ['open', 'Still open'], ['actions', 'With a preventive action']]),
];
export function showFigure(f: FigureLabel, v: number | null | undefined): string {
  if (v === null || v === undefined) return 'n/a';
  if (f.kind === 'pct') return `${(v * 100).toFixed(1)}%`;
  if (f.kind === 'pct2') return `${(v * 100).toFixed(2)}%`;
  if (f.kind === 'change') return `${v < 0 ? '−' : '+'}${Math.abs(v * 100).toFixed(1)}%`;
  return (f.kind === 'n1' ? Math.round(v * 10) / 10 : Math.round(v)).toLocaleString('en-US');
}
export function figureChanges(before: Record<string, Fig>, now: Record<string, Fig>): { key: string; group: string; label: string; before: string; after: string }[] {
  return FIGURES.map((f) => ({ key: f.key, group: f.group, label: f.label, before: showFigure(f, before[f.key]?.value), after: showFigure(f, now[f.key]?.value) })).filter((x) => x.before !== x.after);
}
