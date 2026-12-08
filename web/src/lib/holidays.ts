import { pad } from './dates';

export type Special = { emoji: string; name: string; kind: 'holiday' | 'special' };

/** Easter Sunday (Gregorian), as [month, day]. */
function easter(y: number): [number, number] {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return [mo, day];
}

const key = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const shift = (y: number, m: number, d: number, n: number) => {
  const dt = new Date(y, m - 1, d + n);
  return key(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
};

const cache = new Map<number, Record<string, Special[]>>();

/** Spanish national holidays plus a few days couples care about, for one year. */
export function specialsFor(y: number): Record<string, Special[]> {
  const hit = cache.get(y);
  if (hit) return hit;
  const out: Record<string, Special[]> = {};
  const add = (date: string, s: Special) => (out[date] ??= []).push(s);
  const H = (m: number, d: number, name: string) => add(key(y, m, d), { emoji: '🇪🇸', name, kind: 'holiday' });

  H(1, 1, 'Año Nuevo (New Year)');
  H(1, 6, 'Epifanía (Three Kings)');
  H(5, 1, 'Día del Trabajo (Labour Day)');
  H(8, 15, 'Asunción (Assumption)');
  H(10, 12, 'Fiesta Nacional de España');
  H(11, 1, 'Todos los Santos');
  H(12, 6, 'Día de la Constitución');
  H(12, 8, 'Inmaculada Concepción');
  H(12, 25, 'Navidad (Christmas)');

  const [em, ed] = easter(y);
  add(shift(y, em, ed, -3), { emoji: '🇪🇸', name: 'Jueves Santo (Holy Thursday, most regions)', kind: 'holiday' });
  add(shift(y, em, ed, -2), { emoji: '🇪🇸', name: 'Viernes Santo (Good Friday)', kind: 'holiday' });
  add(shift(y, em, ed, 1), { emoji: '🇪🇸', name: 'Lunes de Pascua (Easter Monday, some regions)', kind: 'holiday' });
  add(key(y, em, ed), { emoji: '🐣', name: 'Easter Sunday', kind: 'special' });

  add(key(y, 2, 14), { emoji: '💘', name: 'Valentine’s Day', kind: 'special' });
  add(key(y, 3, 19), { emoji: '👔', name: 'Día del Padre (Father’s Day)', kind: 'special' });
  add(key(y, 12, 24), { emoji: '🎄', name: 'Nochebuena', kind: 'special' });
  add(key(y, 12, 31), { emoji: '🥂', name: 'Nochevieja (New Year’s Eve)', kind: 'special' });
  // Mother's Day in Spain: first Sunday of May.
  const may1 = new Date(y, 4, 1).getDay();
  add(key(y, 5, 1 + ((7 - may1) % 7)), { emoji: '💐', name: 'Día de la Madre (Mother’s Day)', kind: 'special' });

  cache.set(y, out);
  return out;
}

export const specialsOn = (date: string): Special[] => specialsFor(Number(date.slice(0, 4)))[date] ?? [];
