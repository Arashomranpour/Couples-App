import { createContext, useContext } from 'react';
import type { Settings, User } from './types';

export type AppCtx = {
  s: Settings;
  today: string;
  reload: () => Promise<void>;
  logout: () => Promise<void>;
  /** The other partner, if they have joined yet. */
  other?: User;
  nameOf: (username: string) => string;
};

export const AppContext = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const c = useContext(AppContext);
  if (!c) throw new Error('No app context');
  return c;
}
