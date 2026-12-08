import type { ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useApp } from '../lib/store';
import { navItems } from './nav';

export default function Layout({ children }: { children: ReactNode }) {
  const { s } = useApp();
  const { pathname } = useLocation();
  const { main, more } = navItems(s);
  const moreActive = more.some((m) => m.to === pathname) || pathname === '/more';
  const link = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-2xl px-4 py-2.5 transition ${isActive ? 'bg-white/25 font-semibold' : 'hover:bg-white/10'}`;

  return (
    <div className="min-h-screen md:pl-60">
      <aside className="glass fixed top-3 bottom-3 left-3 z-30 hidden w-52 flex-col p-3 md:flex">
        <div className="px-3 pt-2 pb-4">
          <div className="text-xl font-bold">{s.title} 💗</div>
          <div className="muted text-xs">{s.users.map((u) => u.displayName).join(' & ')}</div>
        </div>
        <nav className="flex flex-col gap-1 overflow-y-auto">
          {[...main, ...more].map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={link}>
              <span>{n.emoji}</span>
              {n.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <main className="safe-t mx-auto max-w-3xl px-4 pt-5 pb-28 md:pb-10">{children}</main>

      <nav className="glass safe-b fixed right-2 bottom-2 left-2 z-30 flex justify-around p-1.5 md:hidden">
        {main.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => `flex flex-1 flex-col items-center rounded-2xl py-1.5 text-[11px] ${isActive ? 'bg-white/25 font-semibold' : ''}`}>
            <span className="text-xl leading-6">{n.emoji}</span>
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
