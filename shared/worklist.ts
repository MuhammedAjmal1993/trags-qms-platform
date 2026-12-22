// Task list, quality calendar and PDCA page: the parts that the worker and the pages share.
import type { Track } from './track';
import type { Step } from './pdca';

export type TaskKind = 'audit' | 'finding' | 'training' | 'mrm' | 'certificate' | 'welder' | 'document' | 'transition' | 'review';
export const TASK_LABEL: Record<TaskKind, string> = { audit: 'Audit', finding: 'Finding', training: 'Training', mrm: 'MRM action', certificate: 'Certificate', welder: 'Welder', document: 'Document review', transition: 'ISO 9001:2026', review: 'Raised, to review' };
/** Days ahead from which a task is listed. */
export const SOON: Record<TaskKind, number> = { audit: 30, finding: 30, training: 30, mrm: 30, certificate: 120, welder: 60, document: 120, transition: 30, review: 30 };
export interface Task { kind: TaskKind; id: number | null; register: string | null; no: string; text: string; due: string | null; days: number | null; won: string | null; track: Track | null; owner: string | null; to: string }
export interface Earlier { register: string; n: number }
export interface TaskAnswer { today: string; tasks: Task[]; earlier: Earlier[] }
export type Counts = Record<TaskKind, { overdue: number; soon: number }>;

export function countTasks(tasks: Task[]): Counts {
  const c = Object.fromEntries(Object.keys(TASK_LABEL).map((k) => [k, { overdue: 0, soon: 0 }])) as Counts;
  for (const t of tasks) if (t.days !== null) c[t.kind][t.days < 0 ? 'overdue' : 'soon']++;
  return c;
}
export function groupTasks(tasks: Task[]): [string, Task[]][] {
  const by = (f: (d: number) => boolean) => tasks.filter((t) => t.days !== null && f(t.days));
  return ([['Overdue', by((d) => d < 0)], ['Next 7 days', by((d) => d >= 0 && d <= 7)], ['Later', by((d) => d > 7)], ['No date', tasks.filter((t) => t.days === null)]] as [string, Task[]][]).filter((g) => g[1].length);
}

export interface PdcaItem { id: number; register: string; no: string; text: string; step: Exclude<Step, 'DONE'>; waits: string; won: string | null; process: string | null; track: Track | null }
export interface PdcaAnswer { today: string; items: PdcaItem[]; earlier: Earlier[] }
export type PdcaRow = { key: string; PLAN: number; DO: number; CHECK: number; ACT: number };
/** Open items for each process or each project. Items without a project stand in no project row. */
export function pdcaRows(items: PdcaItem[], by: 'process' | 'project'): PdcaRow[] {
  const m = new Map<string, PdcaRow>();
  for (const i of items) {
    const key = by === 'process' ? i.process?.trim() || 'No process' : i.won && i.won !== '1010010' ? i.won : '';
    if (!key) continue;
    const r = m.get(key) || { key, PLAN: 0, DO: 0, CHECK: 0, ACT: 0 };
    r[i.step]++; m.set(key, r);
  }
  const sum = (r: PdcaRow) => r.PLAN + r.DO + r.CHECK + r.ACT;
  return [...m.values()].sort((a, b) => sum(b) - sum(a) || (a.key < b.key ? -1 : 1));
}
