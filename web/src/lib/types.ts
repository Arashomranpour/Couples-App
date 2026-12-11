export type User = { username: string; displayName: string };

export type Theme = {
  mode: 'dark' | 'light';
  colors: string[];
  angle: number;
  accent: string;
  dim: number;
  blur: number;
  bgKey?: string | null;
  bgUrl?: string | null;
};

export type Settings = {
  title: string;
  startDate?: string;
  birthdays?: Record<string, string>;
  timezone?: string;
  periodOwner: string;
  periodShared: boolean;
  intimacyEnabled: boolean;
  theme: Theme;
  chatBgUrl?: string | null;
  me: User;
  users: User[];
  couple: { id: string; members: number; invite: string | null; plan: string; trialEndsAt: string };
  storage: { used: number; limit: number; photos: number };
};

export type Photo = {
  id: string;
  key: string;
  date: string;
  caption?: string;
  placeId?: string;
  by: string;
  url: string;
  thumb: string;
};
export type EventItem = { id: string; date: string; title: string; emoji?: string; countdown?: boolean; yearly?: boolean; type?: '' | 'birthday' | 'anniversary'; remind?: boolean; by: string };
export type Ach = { id: string; date: string; title: string; emoji?: string; note?: string; by: string };
export type Place = { id: string; title: string; lat: number; lng: number; date?: string; note?: string; emoji?: string };
export type ListT = { id: string; name: string };
export type Note = { id: string; listId: string; text: string; done: boolean; createdAt: string; by: string };
export type Love = {
  id: string;
  from: string;
  to: string;
  title: string;
  body?: string;
  unlockDate?: string;
  openWhen?: string;
  openedAt?: string;
  vanish?: boolean;
  vanished?: boolean;
  createdAt: string;
  locked: boolean;
  mine: boolean;
  unread?: boolean;
};
export type PeriodLog = { start: string; end?: string };
export type PeriodRes = { owner: string; shared: boolean; items: PeriodLog[] };
