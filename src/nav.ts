// Side ribbon structure: Home, Insights, six hubs, data and admin.
import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard, Lightbulb, FileBarChart, Briefcase, ClipboardCheck, AlertTriangle, Wrench, MessageSquareHeart, BookOpen,
  Search, FileCheck2, FileSearch, HardHat, Flame, BadgeCheck, Users, Network, GraduationCap, Library, IdCard, FolderOpen, Award,
  Target, RefreshCw, Sparkles, Presentation, ListChecks, Rocket, CalendarDays, Trophy, Star, Images, Upload, Inbox, QrCode, LayoutGrid, ShieldAlert, TrendingUp, Newspaper, Gauge, Megaphone,
} from 'lucide-react';

export interface NavItem { label: string; to: string; module: string; register?: string; icon: LucideIcon; badge?: string }
export interface NavGroup { id: string; label: string; color: string; items: NavItem[] }

const r = (code: string, label: string, module: string, icon: LucideIcon): NavItem => ({ label, to: `/r/${code}`, module, register: code, icon });

export const NAV: NavGroup[] = [
  { id: 'insight', label: 'Monitor & Insights', color: '#7cb4f0', items: [
    { label: 'Command centre', to: '/app/home', module: 'dashboard', icon: LayoutDashboard },
    { label: 'Year in review', to: '/app/reports/year', module: 'dashboard', icon: FileBarChart },
    { label: 'Ask the QMS', to: '/app/search', module: 'dashboard', icon: Search },
    { label: 'Insights & Patterns', to: '/insights', module: 'insights', icon: Lightbulb },
    { label: 'Reports & Exports', to: '/reports', module: 'reports', icon: FileBarChart },
  ] },
  { id: 'h1', label: 'Projects & Work Orders', color: '#7dd3fc', items: [
    { label: 'Projects & Health', to: '/app/wo', module: 'workorders', icon: Briefcase },
  ] },
  { id: 'h2', label: 'Audit & Findings', color: '#fb7185', items: [
    { label: 'Audit & findings dashboards', to: '/app/audit', module: 'audits', icon: LayoutGrid },
    r('AUD', 'Audit Plan', 'audits', ClipboardCheck),
    r('FND', 'Findings (NCR / CAR / OBS)', 'findings', AlertTriangle),
    { label: 'Review queue (raised)', to: '/review', module: 'findings', icon: Inbox, badge: 'review' },
    { label: 'Disposition & RCA', to: '/app/audit/dispo', module: 'findings', icon: Wrench },
    { label: 'Customer feedback dashboard', to: '/app/cust', module: 'feedback', icon: MessageSquareHeart },
    r('CFB', 'Customer Feedback Register', 'feedback', MessageSquareHeart),
    r('LLR', 'Lessons Learnt', 'findings', BookOpen),
    r('CAI', 'Corrective Action Log', 'findings', ListChecks),
  ] },
  { id: 'h3', label: 'Inspection & Welding', color: '#fbbf24', items: [
    { label: 'Inspection & welding dashboards', to: '/app/insp', module: 'inspections', icon: LayoutGrid },
    r('SIP', 'Source Inspection: PO Items', 'inspections', Search),
    r('SRC', 'Source Inspection Reports', 'inspections', Search),
    r('POR', 'PO Review', 'inspections', FileCheck2),
    r('NFI', 'NFI Register', 'inspections', FileSearch),
    r('RFI', 'RFI Register', 'inspections', FileCheck2),
    r('WLD', 'Welders', 'welding', HardHat),
    r('WQT', 'Welder Qualification (WQT)', 'welding', IdCard),
    r('WRR', 'Weld Repair Monitoring', 'welding', Flame),
    r('ASM', 'ASME Capabilities', 'inspections', BadgeCheck),
  ] },
  { id: 'h4', label: 'People & Training', color: '#a78bfa', items: [
    { label: 'People & training dashboards', to: '/app/people', module: 'people', icon: LayoutGrid },
    r('PPL', 'QA/QC Resource List', 'people', Users),
    { label: 'Organization Chart', to: '/app/people/org', module: 'people', icon: Network },
    r('TRN', 'Training Plan & Records', 'training', GraduationCap),
    { label: 'Training Library', to: '/library', module: 'training', icon: Library },
    r('PCR', 'Personnel Certifications', 'people', IdCard),
  ] },
  { id: 'h5', label: 'QMS Documents & Plans', color: '#60a5fa', items: [
    { label: 'Formats & Digital Forms', to: '/formats', module: 'documents', icon: FileBarChart },
    { label: 'Document Library', to: '/documents', module: 'documents', icon: FolderOpen },
    r('CRT', 'Certification Tracker', 'documents', Award),
    r('DOS', 'Dossier Closeout', 'documents', FolderOpen),
    r('KPR', 'KPI Register', 'plans', Target),
    r('SIN', 'Client Instructions (SI)', 'documents', FileCheck2),
    { label: 'Certificates & Expiry', to: '/documents?tab=cert', module: 'documents', icon: FileCheck2 },
    { label: 'Plans & Objectives', to: '/plans', module: 'plans', icon: Target },
    r('RSK', 'Risk Register', 'plans', ShieldAlert),
    r('OPP', 'Opportunity Register', 'plans', TrendingUp),
    r('ITT', 'ISO 9001:2026 Transition', 'plans', RefreshCw),
  ] },
  { id: 'h6', label: 'Quality Culture & Showcase', color: '#f472b6', items: [
    { label: 'Quality culture dashboards', to: '/app/culture', module: 'culture', icon: Sparkles },
    { label: 'Quality Performer', to: '/app/culture/performer', module: 'culture', icon: Gauge },
    { label: 'Quality Initiatives', to: '/initiatives', module: 'culture', icon: Rocket },
    r('MRM', 'Management Review (MRM)', 'culture', Presentation),
    r('MRA', 'MRM Action Tracker', 'culture', ListChecks),
    r('INI', 'Initiative Records', 'culture', ListChecks),
    r('QAM', 'Quality Alerts & Memos', 'culture', Megaphone),
    r('NWS', 'Quality News (TRAGS Times)', 'culture', Newspaper),
    r('EVT', 'Quality Events', 'culture', CalendarDays),
    r('AWD', 'Recognition & Awards', 'culture', Trophy),
    r('SPJ', 'Special Jobs', 'culture', Star),
    { label: 'Photo Library', to: '/app/culture/photos', module: 'culture', icon: Images },
  ] },
  { id: 'data', label: 'Data Input', color: '#93c5fd', items: [
    { label: 'Upload Center', to: '/ingest', module: 'ingest', icon: Upload },
    { label: 'Quick-raise QR codes', to: '/qr', module: 'findings', icon: QrCode },
  ] },
];

export const HUBS: Record<string, { title: string; text: string; registers: string[]; links: { label: string; to: string }[] }> = {
  h2: { title: 'Audit & Findings', text: 'Audit programme, NCR / CAR / observation lifecycle from disposition to verified close-out, customer feedback and lessons learnt.', registers: ['AUD', 'FND', 'CFB', 'LLR'], links: [{ label: 'Disposition & RCA tracker', to: '/disposition' }, { label: 'Recurring issues', to: '/insights' }] },
  h3: { title: 'Inspection & Welding', text: 'Source inspection, NFI and RFI control, welder qualification and weld repair performance, ASME scope.', registers: ['SRC', 'NFI', 'RFI', 'WLD', 'WRR', 'ASM'], links: [{ label: 'Weld repair trend', to: '/dashboard' }] },
  h4: { title: 'People & Training', text: 'QA/QC resources, organization chart, training plan and records, training library and personnel certification expiry.', registers: ['PPL', 'TRN', 'TLB', 'PCR'], links: [{ label: 'Organization chart', to: '/orgchart' }, { label: 'Training library', to: '/library' }] },
};

const STANDING = ['RSK', 'OPP', 'CRT', 'PCR', 'PPL', 'TLB', 'WLD', 'ASM', 'ITT'];
/** The year a register opens at: its newest year with records. '' = complete: standing lists (risks, certificates, people) and registers without dates, where one year would hide valid entries. */
export const openingYear = (reg: { code: string; count?: number; latest?: string | null; undated?: number } | undefined, code: string) =>
  STANDING.includes(code) || (!!reg?.count && (reg.undated || 0) * 2 > reg.count) ? '' : reg?.latest || String(new Date().getFullYear());
