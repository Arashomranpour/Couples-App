import { addDays, diffDays } from './dates';
import type { PeriodLog } from './types';

export type CycleStats = {
  avgCycle: number;
  avgPeriod: number;
  lastStart: string;
  dayOfCycle: number;
  nextStart: string;
  daysUntil: number;
  phase: 'period' | 'follicular' | 'fertile' | 'luteal';
  hasHistory: boolean;
};

const avg = (a: number[], fallback: number) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : fallback);

export function cycleStats(logs: PeriodLog[], today: string): CycleStats | null {
  if (!logs.length) return null;
  const sorted = [...logs].sort((a, b) => a.start.localeCompare(b.start));
  const gaps: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const g = diffDays(sorted[i - 1].start, sorted[i].start);
    if (g >= 15 && g <= 60) gaps.push(g);
  }
  const lens = sorted
    .filter((l) => l.end)
    .map((l) => diffDays(l.start, l.end!) + 1)
    .filter((n) => n >= 1 && n <= 14);
  const avgCycle = avg(gaps.slice(-6), 28);
  const avgPeriod = avg(lens.slice(-6), 5);
  const last = sorted[sorted.length - 1];
  const dayOfCycle = diffDays(last.start, today) + 1;
  const nextStart = addDays(last.start, avgCycle);
  const periodEnd = last.end ?? addDays(last.start, avgPeriod - 1);
  let phase: CycleStats['phase'];
  if (today <= periodEnd) phase = 'period';
  else if (dayOfCycle >= avgCycle - 16 && dayOfCycle <= avgCycle - 12) phase = 'fertile';
  else if (dayOfCycle < avgCycle - 16) phase = 'follicular';
  else phase = 'luteal';
  return { avgCycle, avgPeriod, lastStart: last.start, dayOfCycle, nextStart, daysUntil: diffDays(today, nextStart), phase, hasHistory: gaps.length > 0 };
}

/** What a calendar day is, cycle-wise: logged period, or predicted future period. */
export function dayKind(date: string, logs: PeriodLog[], st: CycleStats | null, today: string): 'period' | 'predicted' | null {
  if (!st) return null;
  for (const l of logs) {
    const end = l.end ?? addDays(l.start, st.avgPeriod - 1);
    if (date >= l.start && date <= end) return 'period';
  }
  if (date > today || date > st.lastStart) {
    for (let k = 1; k <= 6; k++) {
      const s = addDays(st.lastStart, st.avgCycle * k);
      if (date >= s && date <= addDays(s, st.avgPeriod - 1) && date >= today) return 'predicted';
    }
  }
  return null;
}

export const PHASES: Record<CycleStats['phase'], { label: string; emoji: string; blurb: string }> = {
  period: { label: 'Period', emoji: '🌹', blurb: 'Rest, warmth and extra kindness.' },
  follicular: { label: 'Follicular phase', emoji: '🌱', blurb: 'Energy is usually rising.' },
  fertile: { label: 'Fertile window (estimate)', emoji: '🌸', blurb: 'Estimated from your average cycle.' },
  luteal: { label: 'Luteal phase', emoji: '🌙', blurb: 'Mood and energy can dip. Be gentle.' },
};
