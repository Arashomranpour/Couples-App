export const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const utc = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

export function todayIn(tz?: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return ymd(new Date());
  }
}

export const diffDays = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 86400000);
export const addDays = (s: string, n: number) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
export const addMonths = (m: string, n: number) => {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
export const monthOf = (s: string) => s.slice(0, 7);

/** 42 cells, weeks start on Monday. */
export function monthGrid(m: string): { date: string; inMonth: boolean }[] {
  const [y, mo] = m.split('-').map(Number);
  const start = (new Date(y, mo - 1, 1).getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(y, mo - 1, 1 - start + i);
    return { date: ymd(d), inMonth: d.getMonth() === mo - 1 };
  });
}

export const fmtDate = (s: string) => parse(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
export const fmtShort = (s: string) => parse(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const fmtLong = (s: string) => parse(s).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
export const fmtMonth = (m: string) => parse(m + '-01').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

/** Whole years / months / days from a to b. */
export function ymdBetween(a: string, b: string) {
  const [aY, aM, aD] = a.split('-').map(Number);
  const [bY, bM, bD] = b.split('-').map(Number);
  let y = bY - aY;
  let m = bM - aM;
  let d = bD - aD;
  if (d < 0) {
    m--;
    d += new Date(bY, bM - 1, 0).getDate();
  }
  if (m < 0) {
    y--;
    m += 12;
  }
  return { y, m, d };
}

/** Next date on/after `today` that this event falls on (yearly events repeat every year). */
export function nextOccurrence(date: string, yearly: boolean | undefined, today: string): string | null {
  if (!yearly) return date >= today ? date : null;
  const [, mo, d] = date.split('-');
  const y = Number(today.slice(0, 4));
  let cand = `${y}-${mo}-${d}`;
  if (cand < today) cand = `${y + 1}-${mo}-${d}`;
  return cand;
}

export const onDay = (e: { date: string; yearly?: boolean }, day: string) =>
  e.date === day || (!!e.yearly && e.date.slice(5) === day.slice(5) && e.date <= day);
