import { getItem, putItem, query } from './db';
import { isHex } from './util';

export const DEFAULT_THEME = {
  mode: 'dark' as 'dark' | 'light',
  colors: ['#ff9a9e', '#a18cd1', '#5b6bd6'],
  angle: 135,
  accent: '#ff7aa8',
  dim: 30,
  blur: 0,
  bgKey: null as string | null,
};

export interface Settings {
  title?: string;
  startDate?: string;
  timezone?: string;
  periodOwner: string;
  periodShared: boolean;
  intimacyEnabled: boolean;
  chatBgKey?: string;
  /** Each partner's birthday (YYYY-MM-DD), by username. */
  birthdays?: Record<string, string>;
  theme: typeof DEFAULT_THEME;
}

export async function getSettings(pk: string): Promise<Settings> {
  const it = await getItem(pk, 'SETTINGS');
  const d = it?.data ?? {};
  return {
    periodOwner: '',
    periodShared: false,
    intimacyEnabled: false,
    ...d,
    theme: { ...DEFAULT_THEME, ...(d.theme ?? {}) },
  };
}

export async function saveSettings(pk: string, data: Settings) {
  await putItem({ pk, sk: 'SETTINGS', data });
}

export async function getMembers(pk: string): Promise<{ username: string; displayName: string }[]> {
  const { items } = await query(pk, { prefix: 'MEMBER#', all: true });
  return items.map((m) => ({ username: m.username, displayName: m.displayName }));
}

export function cleanTheme(t: any, current: typeof DEFAULT_THEME): typeof DEFAULT_THEME {
  const out = { ...current };
  if (t?.mode === 'dark' || t?.mode === 'light') out.mode = t.mode;
  if (Array.isArray(t?.colors) && t.colors.length >= 2 && t.colors.length <= 3 && t.colors.every(isHex)) out.colors = t.colors;
  if (typeof t?.angle === 'number') out.angle = Math.max(0, Math.min(360, Math.round(t.angle)));
  if (isHex(t?.accent)) out.accent = t.accent;
  if (typeof t?.dim === 'number') out.dim = Math.max(0, Math.min(90, Math.round(t.dim)));
  if (typeof t?.blur === 'number') out.blur = Math.max(0, Math.min(30, Math.round(t.blur)));
  if (t && 'bgKey' in t) out.bgKey = typeof t.bgKey === 'string' && /^[a-f0-9]{16}$/.test(t.bgKey) ? t.bgKey : null;
  return out;
}
