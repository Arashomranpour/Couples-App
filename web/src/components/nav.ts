import type { Settings } from '../lib/types';

export type NavItem = { to: string; label: string; emoji: string };

export function navItems(s: Settings): { main: NavItem[]; more: NavItem[] } {
  const main: NavItem[] = [
    { to: '/', label: 'Home', emoji: '🏠' },
    { to: '/chat', label: 'Chat', emoji: '💬' },
    { to: '/calendar', label: 'Calendar', emoji: '📅' },
    { to: '/album', label: 'Album', emoji: '🖼️' },
  ];
  const more: NavItem[] = [
    { to: '/games', label: 'Games', emoji: '🎮' },
    { to: '/lists', label: 'Lists', emoji: '✅' },
    { to: '/map', label: 'Places', emoji: '🗺️' },
    { to: '/letters', label: 'Love notes', emoji: '💌' },
    { to: '/cycle', label: 'Cycle', emoji: '🌸' },
    { to: '/recap', label: 'Month recap', emoji: '✨' },
    ...(s.intimacyEnabled ? [{ to: '/intimacy', label: 'Intimacy', emoji: '🌙' }] : []),
    { to: '/settings', label: 'Settings', emoji: '⚙️' },
  ];
  return { main, more };
}
