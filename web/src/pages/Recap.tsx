import { useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useLoad } from '../lib/hooks';
import { useApp } from '../lib/store';
import { addMonths, fmtLong, fmtMonth, fmtShort, monthGrid, monthOf, onDay } from '../lib/dates';
import type { Ach, EventItem, Photo } from '../lib/types';
import { Empty, PageHeader, Spinner } from '../components/ui';
import PhotoViewer from '../components/PhotoViewer';

export default function Recap() {
  const { today, nameOf } = useApp();
  const [month, setMonth] = useState(monthOf(today));
  const [open, setOpen] = useState<number | null>(null);
  const achs = useLoad(() => api.get<{ items: Ach[] }>(`/achievements?month=${month}`), [month]);
  const photos = useLoad(() => api.get<{ items: Photo[] }>(`/photos?month=${month}`), [month]);
  const events = useLoad(() => api.get<{ items: EventItem[] }>('/events'), []);

  const A = achs.data?.items ?? [];
  const P = photos.data?.items ?? [];
  const cells = useMemo(() => monthGrid(month), [month]);
  const monthEvents = (events.data?.items ?? []).filter((e) => cells.some((c) => c.inMonth && onDay(e, c.date)));

  // The best day is the one with the most things in it.
  const score: Record<string, number> = {};
  A.forEach((a) => (score[a.date] = (score[a.date] ?? 0) + 2));
  P.forEach((p) => (score[p.date] = (score[p.date] ?? 0) + 1));
  const best = Object.entries(score).sort((a, b) => b[1] - a[1])[0]?.[0];

  const byDay = new Map<string, Ach[]>();
  A.forEach((a) => byDay.set(a.date, [...(byDay.get(a.date) ?? []), a]));
  const days = [...byDay.keys()].sort();
  const isFuture = month > monthOf(today);

  return (
    <>
      <PageHeader
        title={`${fmtMonth(month)} in review`}
        right={
          <div className="flex gap-2">
            <button className="btn btn-ghost btn-sm" onClick={() => setMonth(addMonths(month, -1))}>‹</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setMonth(addMonths(month, 1))} disabled={month >= monthOf(today)}>›</button>
          </div>
        }
      />
      {achs.loading || photos.loading ? (
        <Spinner />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3 text-center">
            <Stat n={A.length} label="wins" emoji="✨" />
            <Stat n={P.length} label="photos" emoji="📷" />
            <Stat n={monthEvents.length} label="events" emoji="🎉" />
          </div>

          <div className="glass p-3">
            <div className="muted grid grid-cols-7 pb-1 text-center text-xs">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <div key={i}>{d}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {cells.map(({ date, inMonth }) => {
                const n = byDay.get(date)?.length ?? 0;
                return (
                  <div key={date} className={`relative grid aspect-square place-items-center rounded-lg text-xs ${inMonth ? '' : 'opacity-25'} ${date === best ? 'ring-2 ring-yellow-300' : ''}`} style={{ background: n ? 'var(--accent)' : 'rgba(255,255,255,.1)' }}>
                    {Number(date.slice(8))}
                    {n > 0 && <span className="absolute -top-1 -right-1 text-[10px]">✨</span>}
                  </div>
                );
              })}
            </div>
          </div>

          {best && (
            <div className="glass p-4 text-center">
              <div className="muted text-xs">Best day</div>
              <div className="text-lg font-bold">🌟 {fmtLong(best)}</div>
            </div>
          )}

          {P.length > 0 && (
            <div className="glass p-3">
              <div className="h2 mb-2 px-1">Photos of the month</div>
              <div className="grid grid-cols-4 gap-1.5">
                {P.slice(0, 12).map((p, i) => (
                  <button key={p.id} className="aspect-square overflow-hidden rounded-xl" onClick={() => setOpen(i)}>
                    <img src={p.thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
                  </button>
                ))}
              </div>
              {P.length > 12 && <div className="muted mt-2 text-center text-xs">+{P.length - 12} more in the album</div>}
            </div>
          )}

          <div className="glass p-4">
            <div className="h2 mb-2">What we did</div>
            {days.length === 0 ? (
              <Empty emoji="✨" text={isFuture ? 'This month has not happened yet.' : 'No wins logged this month. Add them from the calendar: tap a day, then “Wins”.'} />
            ) : (
              <div className="space-y-3">
                {days.map((d) => (
                  <div key={d}>
                    <div className="muted text-xs">{fmtShort(d)}</div>
                    {byDay.get(d)!.map((a) => (
                      <div key={a.id}>{a.emoji || '✨'} {a.title} <span className="muted text-xs">· {nameOf(a.by)}</span></div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>

          {monthEvents.length > 0 && (
            <div className="glass p-4">
              <div className="h2 mb-2">Events</div>
              {monthEvents.map((e) => <div key={e.id}>{e.emoji || '🎉'} {e.title}</div>)}
            </div>
          )}
        </div>
      )}
      {open !== null && <PhotoViewer photos={P} index={open} onClose={() => setOpen(null)} onChanged={photos.reload} />}
    </>
  );
}

function Stat({ n, label, emoji }: { n: number; label: string; emoji: string }) {
  return (
    <div className="glass p-3">
      <div className="text-xl">{emoji}</div>
      <div className="text-2xl font-bold">{n}</div>
      <div className="muted text-xs">{label}</div>
    </div>
  );
}
