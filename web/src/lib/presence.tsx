import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';

export type Presence = {
  me: { show: boolean };
  other: { name: string; hidden: boolean; at: string | null; online: boolean } | null;
};
type Ctx = { p: Presence | null; setShow: (v: boolean) => Promise<void> };
const PresenceContext = createContext<Ctx>({ p: null, setShow: async () => {} });
export const usePresence = () => useContext(PresenceContext);

/** Checks in every minute while the app is open and keeps the partner's "last seen" fresh. */
export function PresenceProvider({ children }: { children: ReactNode }) {
  const [p, setP] = useState<Presence | null>(null);
  const ping = useCallback(() => {
    if (document.visibilityState !== 'visible') return;
    api.put<Presence>('/presence', {}).then(setP).catch(() => {});
  }, []);
  useEffect(() => {
    ping();
    const t = setInterval(ping, 45_000);
    document.addEventListener('visibilitychange', ping);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', ping);
    };
  }, [ping]);
  const setShow = useCallback(async (show: boolean) => setP(await api.put<Presence>('/presence', { show })), []);
  return <PresenceContext.Provider value={{ p, setShow }}>{children}</PresenceContext.Provider>;
}

const hm = (d: Date) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** "Online", "Last seen 5 min ago", "Last seen yesterday at 21:40"... or '' when it is hidden. */
export function seenText(o: Presence['other']): string {
  if (!o || o.hidden) return '';
  if (o.online) return 'Online';
  if (!o.at) return 'Not seen yet';
  const d = new Date(o.at);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'Last seen just now';
  if (mins < 60) return `Last seen ${mins} min ago`;
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (d.toDateString() === new Date().toDateString()) return `Last seen today at ${hm(d)}`;
  if (d.toDateString() === y.toDateString()) return `Last seen yesterday at ${hm(d)}`;
  return `Last seen ${d.toLocaleDateString([], { day: 'numeric', month: 'short' })} at ${hm(d)}`;
}
