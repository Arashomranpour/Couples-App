import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../lib/store';
import { api, errMsg } from '../lib/api';
import { useLoad } from '../lib/hooks';
import { addDays, diffDays, fmtDate, fmtShort, monthOf, nextOccurrence, ymdBetween } from '../lib/dates';
import type { Ach, EventItem, Love, Photo } from '../lib/types';
import { usePresence, seenText } from '../lib/presence';

function MissYou() {
  const { other } = useApp();
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const from = useLoad(() => api.get<{ from: { name: string; at: string } | null }>('/miss'), []);
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === 'visible' && from.reload(), 30000);
    return () => clearInterval(t);
  }, [from.reload]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!other) return null;

  async function send() {
    setErr('');
    setBusy(true);
    try {
      await api.post('/miss');
      setSent(true);
      setTimeout(() => setSent(false), 30000);
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  const m = from.data?.from;
  const hours = m ? (Date.now() - Date.parse(m.at)) / 3600000 : 99;
  const when = m ? (hours < 1 / 60 ? 'just now' : hours < 1 ? `${Math.round(hours * 60)} min ago` : hours < 24 ? `${Math.round(hours)} h ago` : '') : '';
  return (
    <div className="glass p-4 text-center">
      {m && hours < 24 && <div className="mb-3 text-sm">💗 <b>{m.name}</b> is thinking of you <span className="muted">· {when}</span></div>}
      <button className="btn w-full text-base" disabled={busy || sent} onClick={send}>
        {sent ? `Sent to ${other.displayName} 💗` : `💗 I miss ${other.displayName}`}
      </button>
      {err && <div className="mt-2 text-sm text-red-300">{err}</div>}
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
const ymdLocal = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function Greet() {
  const { other } = useApp();
  const [now, setNow] = useState(() => new Date());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);
  const hour = now.getHours();
  const kind = hour >= 5 && hour < 12 ? 'morning' : hour >= 20 || hour < 5 ? 'night' : null;
  // After midnight, still count as the evening before.
  const day = ymdLocal(kind === 'night' && hour < 5 ? new Date(now.getTime() - 86400000) : now);
  const st = useLoad(() => api.get<{ morning: boolean; night: boolean }>(`/greet?day=${day}`), [day]);
  if (!other || !kind) return null;
  const done = !!st.data?.[kind];

  async function send() {
    setErr('');
    setBusy(true);
    try {
      await api.post('/greet', { kind, day });
      st.reload();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="glass p-4 text-center">
      <button className="btn w-full text-base" disabled={busy || done || st.loading} onClick={send}>
        {done ? (kind === 'morning' ? '☀️ Good morning sent ✓' : '🌙 Good night sent ✓') : kind === 'morning' ? '☀️ Good morning' : '🌙 Good night'}
      </button>
      {err && <div className="mt-2 text-sm text-red-300">{err}</div>}
    </div>
  );
}

export default function Home() {
  const { s, today, other, reload } = useApp();
  const { p: presence } = usePresence();
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');
  const events = useLoad(() => api.get<{ items: EventItem[] }>('/events'), []);
  const love = useLoad(() => api.get<{ items: Love[] }>('/love'), []);
  const photos = useLoad(() => api.get<{ items: Photo[] }>('/photos?limit=8'), []);
  const achs = useLoad(() => api.get<{ items: Ach[] }>(`/achievements?month=${monthOf(today)}`), [today]);

  const start = s.startDate;
  const days = start ? diffDays(start, today) : null;
  const ymd = start ? ymdBetween(start, today) : null;

  const milestones: { label: string; date: string; left: number }[] = [];
  if (start && days !== null && days >= 0) {
    const target = days % 100 === 0 && days > 0 ? days : (Math.floor(days / 100) + 1) * 100;
    const d = addDays(start, target);
    milestones.push({ label: `${target} days`, date: d, left: diffDays(today, d) });
    const next = nextOccurrence(start, true, today)!;
    const years = Number(next.slice(0, 4)) - Number(start.slice(0, 4));
    if (years > 0) milestones.push({ label: `${years} ${years === 1 ? 'year' : 'years'}`, date: next, left: diffDays(today, next) });
  }

  const countdowns = (events.data?.items ?? [])
    .filter((e) => e.countdown)
    .map((e) => ({ e, next: nextOccurrence(e.date, e.yearly, today) }))
    .filter((x): x is { e: EventItem; next: string } => !!x.next)
    .sort((a, b) => a.next.localeCompare(b.next))
    .slice(0, 4);

  const unread = (love.data?.items ?? []).filter((l) => !l.mine && (l.unread || (l.locked && false))).length;
  const waiting = (love.data?.items ?? []).filter((l) => !l.mine && l.locked).length;

  async function newCode() {
    setErr('');
    try {
      await api.post('/couple/invite');
      await reload();
    } catch (e) {
      setErr(errMsg(e));
    }
  }

  return (
    <div className="space-y-4">
      <div className="muted text-sm">Hi {s.me.displayName} 👋{seenText(presence?.other ?? null) && ` · ${other?.displayName}: ${seenText(presence?.other ?? null).replace(/^Last seen /, 'last seen ')}`}</div>

      <MissYou />
      <Greet />

      {s.couple.members < 2 && (
        <div className="glass p-5">
          <div className="h2 mb-1">Invite your partner</div>
          <p className="muted mb-3 text-sm">Send them this code. They tap “Join” on the sign-in screen. It works for 7 days.</p>
          {s.couple.invite ? (
            <div className="flex items-center gap-2">
              <div className="input text-center text-2xl font-bold tracking-[0.25em]">{s.couple.invite}</div>
              <button className="btn" onClick={() => { navigator.clipboard?.writeText(s.couple.invite!); setCopied(true); }}>{copied ? 'Copied' : 'Copy'}</button>
            </div>
          ) : (
            <button className="btn" onClick={newCode}>Make a new code</button>
          )}
          {err && <div className="mt-2 text-sm text-red-300">{err}</div>}
        </div>
      )}

      <div className="glass p-6 text-center">
        <div className="muted text-sm">{s.users.map((u) => u.displayName).join(' & ')}</div>
        {days !== null && days >= 0 ? (
          <>
            <div className="my-1 text-6xl font-extrabold tabular-nums sm:text-7xl" style={{ textShadow: '0 2px 18px rgba(0,0,0,.25)' }}>{days.toLocaleString()}</div>
            <div className="text-lg">days together 💗</div>
            {ymd && (ymd.y > 0 || ymd.m > 0) && (
              <div className="muted mt-1 text-sm">
                {[ymd.y && `${ymd.y} ${ymd.y === 1 ? 'year' : 'years'}`, ymd.m && `${ymd.m} ${ymd.m === 1 ? 'month' : 'months'}`, `${ymd.d} ${ymd.d === 1 ? 'day' : 'days'}`].filter(Boolean).join(', ')}
              </div>
            )}
            <div className="muted mt-1 text-xs">since {fmtDate(start!)}</div>
          </>
        ) : (
          <div className="py-4">
            <div className="mb-2 text-4xl">💞</div>
            <p className="mb-3">When did your story begin?</p>
            <Link to="/settings" className="btn">Set our start date</Link>
          </div>
        )}
      </div>

      {milestones.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          {milestones.map((m) => (
            <div key={m.label} className="glass p-4 text-center">
              <div className="muted text-xs">Next milestone</div>
              <div className="text-xl font-bold">{m.label}</div>
              <div className="muted text-sm">{m.left === 0 ? 'Today! 🎉' : `in ${m.left} days`}</div>
              <div className="muted text-xs">{fmtShort(m.date)}</div>
            </div>
          ))}
        </div>
      )}

      {(unread > 0 || waiting > 0) && (
        <Link to="/letters" className="glass flex items-center gap-3 p-4">
          <span className="text-3xl">💌</span>
          <span>
            {unread > 0 ? `${other?.displayName ?? 'Your partner'} left you ${unread === 1 ? 'a love note' : `${unread} love notes`}` : `${waiting} sealed ${waiting === 1 ? 'note is' : 'notes are'} waiting for you`}
          </span>
        </Link>
      )}

      {countdowns.length > 0 && (
        <div className="glass p-4">
          <div className="h2 mb-2">Countdowns</div>
          <div className="space-y-2">
            {countdowns.map(({ e, next }) => {
              const left = diffDays(today, next);
              return (
                <div key={e.id} className="flex items-center justify-between gap-3">
                  <span>{e.emoji || '🎉'} {e.title}</span>
                  <span className="chip">{left === 0 ? 'Today!' : left === 1 ? 'Tomorrow' : `${left} days`}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {(photos.data?.items.length ?? 0) > 0 && (
        <div className="glass p-4">
          <div className="mb-2 flex items-center justify-between">
            <div className="h2">Latest memories</div>
            <Link to="/album" className="muted text-sm">See all</Link>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {photos.data!.items.map((p) => (
              <Link to="/album" key={p.id} className="shrink-0">
                <img src={p.thumb} alt={p.caption || ''} className="h-24 w-24 rounded-2xl object-cover" loading="lazy" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {(achs.data?.items.length ?? 0) > 0 && (
        <div className="glass p-4">
          <div className="mb-2 flex items-center justify-between">
            <div className="h2">This month so far</div>
            <Link to="/recap" className="muted text-sm">Recap</Link>
          </div>
          <div className="space-y-1.5">
            {achs.data!.items.slice(-4).reverse().map((a) => (
              <div key={a.id}>{a.emoji || '✨'} {a.title} <span className="muted text-xs">· {fmtShort(a.date)}</span></div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
