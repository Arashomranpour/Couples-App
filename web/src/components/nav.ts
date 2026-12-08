import type { Settings } from '../lib/types';

export type NavItem = { to: string; label: string; emoji: string };

export function navItems(s: Settings): { main: NavItem[]; more: NavItem[] } {
  const cycleVisible = !s.periodOwner || s.periodOwner === s.me.username || s.periodShared;
  const main: NavItem[] = [
    { to: '/', label: 'Home', emoji: '🏠' },
    { to: '/calendar', label: 'Calendar', emoji: '📅' },
    { to: '/album', label: 'Album', emoji: '🖼️' },
    { to: '/lists', label: 'Lists', emoji: '✅' },
  ];
  const more: NavItem[] = [
    { to: '/map', label: 'Places', emoji: '🗺️' },
    { to: '/letters', label: 'Love notes', emoji: '💌' },
    ...(cycleVisible ? [{ to: '/cycle', label: 'Cycle', emoji: '🌸' }] : []),
    { to: '/recap', label: 'Month recap', emoji: '✨' },
    ...(s.intimacyEnabled ? [{ to: '/intimacy', label: 'Intimacy', emoji: '🌙' }] : []),
    { to: '/settings', label: 'Settings', emoji: '⚙️' },
  ];
  return { main, more };
}
