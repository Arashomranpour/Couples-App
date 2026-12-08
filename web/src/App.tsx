import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { api, ApiError } from './lib/api';
import { applyTheme, cacheTheme } from './lib/theme';
import { todayIn } from './lib/dates';
import { AppContext, type AppCtx } from './lib/store';
import type { Settings } from './lib/types';
import Layout from './components/Layout';
import Auth from './pages/Auth';
import Home from './pages/Home';
import CalendarPage from './pages/Calendar';
import Album from './pages/Album';
import Lists from './pages/Lists';
const MapPage = lazy(() => import('./pages/MapPage'));
import Letters from './pages/Letters';
import Cycle from './pages/Cycle';
import Recap from './pages/Recap';
import Intimacy from './pages/Intimacy';
import Chat from './pages/Chat';
import Games from './pages/Games';
import SettingsPage from './pages/SettingsPage';
import More from './pages/More';
import { Privacy, Terms } from './pages/Legal';
import { PresenceProvider } from './lib/presence';

type State = 'loading' | 'out' | 'in' | 'error';

export default function App() {
  const [s, setS] = useState<Settings | null>(null);
  const [state, setState] = useState<State>('loading');

  const load = useCallback(async () => {
    try {
      const d = await api.get<Settings>('/settings');
      setS(d);
      applyTheme(d.theme);
      cacheTheme(d.theme);
      setState('in');
      if (!d.timezone) {
        api.put('/settings', { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }).catch(() => {});
      }
    } catch (e) {
      setState(e instanceof ApiError && e.status === 401 ? 'out' : 'error');
    }
  }, []);

  useEffect(() => {
    load();
    const h = () => setState('out');
    window.addEventListener('unauthorized', h);
    return () => window.removeEventListener('unauthorized', h);
  }, [load]);

  const logout = useCallback(async () => {
    await api.post('/auth/logout').catch(() => {});
    setS(null);
    setState('out');
  }, []);

  const ctx = useMemo<AppCtx | null>(() => {
    if (!s) return null;
    return {
      s,
      today: todayIn(s.timezone),
      reload: load,
      logout,
      other: s.users.find((u) => u.username !== s.me.username),
      nameOf: (u: string) => s.users.find((x) => x.username === u)?.displayName ?? u,
    };
  }, [s, load, logout]);

  if (state === 'loading') return <div className="grid min-h-screen place-items-center text-4xl">💗</div>;
  if (state === 'error')
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div>
          <div className="mb-3 text-4xl">📡</div>
          <div className="mb-4">Can’t reach the server. Check your connection.</div>
          <button className="btn" onClick={() => location.reload()}>Try again</button>
        </div>
      </div>
    );
  if (state === 'out' || !ctx)
    return (
      <Routes>
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="*" element={<Auth onDone={load} />} />
      </Routes>
    );

  return (
    <AppContext.Provider value={ctx}>
      <PresenceProvider>
      <Layout>
        <Routes>
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/" element={<Home />} />
          <Route path="/chat" element={<Chat />} />
          <Route path="/games" element={<Games />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/album" element={<Album />} />
          <Route path="/lists" element={<Lists />} />
          <Route path="/map" element={<Suspense fallback={<div className="muted py-10 text-center">Loading…</div>}><MapPage /></Suspense>} />
          <Route path="/letters" element={<Letters />} />
          <Route path="/cycle" element={<Cycle />} />
          <Route path="/recap" element={<Recap />} />
          <Route path="/intimacy" element={<Intimacy />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/more" element={<More />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </Layout>
      </PresenceProvider>
    </AppContext.Provider>
  );
}
