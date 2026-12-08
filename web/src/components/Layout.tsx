import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { NavLink, useLocation } from 'react-router-dom';
import { useApp } from '../lib/store';
import { navItems } from './nav';
import { usePresence, seenText } from '../lib/presence';

export default function Layout({ children }: { children: ReactNode }) {
  const { s, other } = useApp();
  const { p: presence } = usePresence();
  const { pathname } = useLocation();
  const { main, more } = navItems(s);

  // Unread chat messages: a dot on the Chat tab and on the app icon (where supported).
  const [unread, setUnread] = useState(0);
  const poll = useCallback(() => {
    if (document.visibilityState !== 'visible' || !s.couple || s.couple.members < 2) return;
    api.get<{ unread: number }>('/chat/status').then((r) => setUnread(r.unread)).catch(() => {});
  }, [s.couple]);
  useEffect(() => {
    poll();
    const t = setInterval(poll, 20000);
    window.addEventListener('chat-read', poll);
    document.addEventListener('visibilitychange', poll);
    return () => {
      clearInterval(t);
      window.removeEventListener('chat-read', poll);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [poll, pathname]);
  useEffect(() => {
    const n = navigator as any;
    if (unread > 0) n.setAppBadge?.(unread)?.catch?.(() => {});
    else n.clearAppBadge?.()?.catch?.(() => {});
  }, [unread]);
  const dot = (to: string) => (to === '/chat' && unread > 0 && pathname !== '/chat' ? <span className="ml-auto rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white md:ml-auto">{unread > 9 ? '9+' : unread}</span> : null);
  const moreActive = more.some((m) => m.to === pathname) || pathname === '/more';
  const link = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-2xl px-4 py-2.5 transition ${isActive ? 'bg-white/25 font-semibold' : 'hover:bg-white/10'}`;

  return (
    <div className="min-h-screen md:pl-60">
      <aside className="glass fixed top-3 bottom-3 left-3 z-30 hidden w-52 flex-col p-3 md:flex">
        <div className="px-3 pt-2 pb-4">
          <div className="text-xl font-bold">{s.title} 💗</div>
          <div className="muted text-xs">{s.users.map((u) => u.displayName).join(' & ')}</div>
          {other && seenText(presence?.other ?? null) && <div className="muted mt-1 text-[11px]">{other.displayName}: {seenText(presence?.other ?? null).replace(/^Last seen /, 'last seen ')}</div>}
        </div>
        <nav className="flex flex-col gap-1 overflow-y-auto">
          {[...main, ...more].map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={link}>
              <span>{n.emoji}</span>
              {n.label}
              {dot(n.to)}
            </NavLink>
          ))}
        </nav>
      </aside>

      <main className="safe-t mx-auto max-w-3xl px-4 pt-5 pb-28 md:pb-10">{children}</main>

      <nav className="glass safe-b fixed right-2 bottom-2 left-2 z-30 flex justify-around p-1.5 md:hidden">
        {main.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => `flex flex-1 flex-col items-center rounded-2xl py-1.5 text-[11px] ${isActive ? 'bg-white/25 font-semibold' : ''}`}>
            <span className="relative text-xl leading-6">
              {n.emoji}
              {n.to === '/chat' && unread > 0 && pathname !== '/chat' && <span className="absolute -top-1 -right-2 min-w-4 rounded-full bg-red-500 px-1 text-center text-[10px] leading-4 font-bold text-white">{unread > 9 ? '9+' : unread}</span>}
            </span>
            {n.label}
          </NavLink>
        ))}
        <NavLink to="/more" className={`flex flex-1 flex-col items-center rounded-2xl py-1.5 text-[11px] ${moreActive ? 'bg-white/25 font-semibold' : ''}`}>
          <span className="text-xl leading-6">⋯</span>
          More
        </NavLink>
      </nav>
    </div>
  );
}
