import type { Theme } from './types';

export const DEFAULT_THEME: Theme = {
  mode: 'dark',
  colors: ['#ff9a9e', '#a18cd1', '#5b6bd6'],
  angle: 135,
  accent: '#ff7aa8',
  dim: 30,
  blur: 0,
  bgKey: null,
  bgUrl: null,
};

export const PRESETS: { name: string; colors: string[]; accent: string; mode: 'dark' | 'light' }[] = [
  { name: 'Rose dusk', colors: ['#ff9a9e', '#a18cd1', '#5b6bd6'], accent: '#ff7aa8', mode: 'dark' },
  { name: 'Sunset', colors: ['#f6d365', '#fda085', '#f093fb'], accent: '#ff6b81', mode: 'light' },
  { name: 'Ocean', colors: ['#43cea2', '#185a9d'], accent: '#ffd166', mode: 'dark' },
  { name: 'Midnight', colors: ['#232526', '#414345', '#1f1c2c'], accent: '#ff7aa8', mode: 'dark' },
  { name: 'Lavender', colors: ['#e0c3fc', '#8ec5fc'], accent: '#7c5cff', mode: 'light' },
  { name: 'Peach', colors: ['#ffecd2', '#fcb69f'], accent: '#f0547a', mode: 'light' },
];

export const gradientCss = (t: Theme) => `linear-gradient(${t.angle}deg, ${t.colors.join(', ')})`;

export function applyTheme(t: Theme) {
  const r = document.documentElement;
  r.dataset.mode = t.mode;
  r.style.setProperty('--gradient', gradientCss(t));
  r.style.setProperty('--accent', t.accent);
  r.style.setProperty('--dim', String(t.dim / 100));
  r.style.setProperty('--blur', `${t.blur}px`);
  const bg = document.getElementById('bgimg');
  if (bg) {
    bg.style.display = t.bgUrl ? 'block' : 'none';
    bg.style.backgroundImage = t.bgUrl ? `url("${t.bgUrl}")` : 'none';
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.colors[0]);
}

/** Remember the look (without the private photo) so the sign-in screen matches too. */
export function cacheTheme(t: Theme) {
  try {
    localStorage.setItem('theme', JSON.stringify({ ...t, bgUrl: null, bgKey: null }));
  } catch {
    /* storage full or blocked */
  }
}
export function cachedTheme(): Theme {
  try {
    return { ...DEFAULT_THEME, ...JSON.parse(localStorage.getItem('theme') ?? '{}') };
  } catch {
    return DEFAULT_THEME;
  }
}
