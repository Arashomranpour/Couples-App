import { useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useLoad } from '../lib/hooks';
import { useApp } from '../lib/store';
import { addMonths, fmtMonth, monthGrid, monthOf, onDay } from '../lib/dates';
import { cycleStats, dayKind } from '../lib/cycle';
import type { Ach, EventItem, Photo, PeriodRes } from '../lib/types';
import { specialsOn } from '../lib/holidays';
import DayPanel from '../components/DayPanel';
import PhotoViewer from '../components/PhotoViewer';
import { PageHeader } from '../components/ui';

const LAYERS = [
  { k: 'photos', label: '📷 Photos' },
  { k: 'events', label: '🎉 Events' },
  { k: 'ach', label: '✨ Wins' },
  { k: 'hol', label: '🇪🇸 Holidays' },
  { k: 'cycle', label: '🌸 Cycle' },
] as const;
type Layers = Record<(typeof LAYERS)[number]['k'], boolean>;

export default function CalendarPage() {
  const { today } = useApp();
  const [month, setMonth] = useState(monthOf(today));
  const [sel, setSel] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{ list: Photo[]; i: number } | null>(null);
  const [layers, setLayers] = useState<Layers>(() => {
    try {
      return { photos: true, events: true, ach: true, hol: true, cycle: true, ...JSON.parse(localStorage.getItem('layers') ?? '{}') };
    } catch {
      return { photos: true, events: true, ach: true, hol: true, cycle: true };
    }
  });

  const photos = useLoad(() => api.get<{ items: Photo[] }>(`/photos?month=${month}`), [month]);
  const events = useLoad(() => api.get<{ items: EventItem[] }>('/events'), []);
  const achs = useLoad(() => api.get<{ items: Ach[] }>(`/achievements?month=${month}`), [month]);
  const period = useLoad(() => api.get<PeriodRes>('/period').catch(() => null), []);

  const cells = useMemo(() => monthGrid(month), [month]);
  const logs = period.data?.items ?? [];
  const stats = useMemo(() => cycleStats(logs, today), [logs, today]);

  const toggle = (k: keyof Layers) => {
    const n = { ...layers, [k]: !layers[k] };
    setLayers(n);
    localStorage.setItem('layers', JSON.stringify(n));
  };
  const reloadAll = () => {
    photos.reload();
    events.reload();
    achs.reload();
  };

  const P = photos.data?.items ?? [];
  const E = events.data?.items ?? [];
  const A = achs.data?.items ?? [];

  return (
    <>
      <PageHeader
        title={fmtMonth(month)}
        right={
          <div className="flex gap-2">
            <button className="btn btn-ghost btn-sm" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month">‹</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setMonth(monthOf(today))}>Today</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">›</button>
          </div>
        }
      />
      <div className="mb-3 flex flex-wrap gap-2">
        {LAYERS.filter((l) => l.k !== 'cycle' || period.data).map((l) => (
          <button key={l.k} className={`chip ${layers[l.k] ? 'on' : ''}`} onClick={() => toggle(l.k)}>{l.label}</button>
        ))}
      </div>

      <div className="glass p-2 sm:p-3">
        <div className="muted grid grid-cols-7 pb-1 text-center text-xs">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d}>{d}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map(({ date, inMonth }) => {
            const dp = layers.photos ? P.filter((p) => p.date === date) : [];
            const de = layers.events ? E.filter((e) => onDay(e, date)) : [];
            const da = layers.ach ? A.filter((a) => a.date === date) : [];
            const kind = layers.cycle && period.data ? dayKind(date, logs, stats, today) : null;
            const sp = layers.hol ? specialsOn(date) : [];
            const isToday = date === today;
            return (
              <button
                key={date}
                onClick={() => setSel(date)}
                className={`relative aspect-square overflow-hidden rounded-xl text-left ${inMonth ? '' : 'opacity-35'} ${isToday ? 'ring-2 ring-white' : ''}`}
                style={{
                  background: kind === 'period' ? 'rgba(229,72,77,.55)' : kind === 'predicted' ? 'rgba(229,72,77,.22)' : sp.some((x) => x.kind === 'holiday') ? 'rgba(255,200,80,.2)' : 'rgba(255,255,255,.1)',
                  border: kind === 'predicted' ? '1px dashed rgba(255,255,255,.5)' : undefined,
                }}
              >
                {dp[0] && <img src={dp[0].thumb} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />}
                {dp[0] && <span className="absolute inset-0 bg-black/25" />}
                <span className="absolute top-0.5 left-1 text-[11px] font-semibold drop-shadow sm:text-xs">{Number(date.slice(8))}</span>
                {dp.length > 1 && <span className="absolute top-0.5 right-1 rounded-full bg-black/50 px-1 text-[9px]">{dp.length}</span>}
                <span className="absolute right-0.5 bottom-0 left-1 flex gap-0.5 text-[11px] leading-4 drop-shadow">
                  {sp.length > 0 && <span>{sp[0].emoji}</span>}
                  {de.length > 0 && <span>{de[0].emoji || (de[0].type === 'birthday' ? '🎂' : de[0].type === 'anniversary' ? '💍' : '🎉')}</span>}
                  {da.length > 0 && <span>{da.length > 1 ? `✨${da.length}` : '✨'}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="muted mt-3 text-center text-xs">Tap a day to add photos, events or wins. 🇪🇸 marks Spanish public holidays (some are regional).</p>

      {sel && (
        <DayPanel
          date={sel}
          photos={P}
          events={E}
          achs={A}
          onClose={() => setSel(null)}
          onChanged={reloadAll}
          openPhoto={(p) => {
            const list = P.filter((x) => x.date === p.date);
            setViewer({ list, i: Math.max(0, list.findIndex((x) => x.id === p.id)) });
          }}
        />
      )}
      {viewer && (
        <PhotoViewer
          photos={viewer.list.filter((p) => P.some((x) => x.id === p.id)).map((p) => P.find((x) => x.id === p.id)!)}
          index={viewer.i}
          onClose={() => setViewer(null)}
          onChanged={reloadAll}
        />
      )}
    </>
  );
}
