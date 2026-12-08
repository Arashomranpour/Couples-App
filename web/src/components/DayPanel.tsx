import { useState } from 'react';
import { api, errMsg } from '../lib/api';
import { fmtLong, onDay } from '../lib/dates';
import { useApp } from '../lib/store';
import type { Ach, EventItem, Photo } from '../lib/types';
import { specialsOn } from '../lib/holidays';
import { EmojiRow, ErrorNote, Modal } from './ui';
import UploadButton from './UploadButton';

type Props = {
  date: string;
  photos: Photo[];
  events: EventItem[];
  achs: Ach[];
  onClose: () => void;
  onChanged: () => void;
  openPhoto: (p: Photo) => void;
};

export default function DayPanel({ date, photos, events, achs, onClose, onChanged, openPhoto }: Props) {
  const { nameOf } = useApp();
  const [tab, setTab] = useState<'photos' | 'events' | 'ach'>('photos');
  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState('');
  const [countdown, setCountdown] = useState(false);
  const [yearly, setYearly] = useState(false);
  const [type, setType] = useState<'' | 'birthday' | 'anniversary'>('');
  const [remind, setRemind] = useState(false);
  const [err, setErr] = useState('');

  const dayPhotos = photos.filter((p) => p.date === date);
  const dayEvents = events.filter((e) => onDay(e, date));
  const dayAchs = achs.filter((a) => a.date === date);
  const specials = specialsOn(date);

  async function add() {
    setErr('');
    try {
      if (tab === 'events') await api.post('/events', { title, date, emoji, countdown, yearly, type, remind });
      else await api.post('/achievements', { title, date, emoji });
      setTitle('');
      setEmoji('');
      setCountdown(false);
      setYearly(false);
      setType('');
      setRemind(false);
      onChanged();
    } catch (e) {
      setErr(errMsg(e));
    }
  }
  async function remove(path: string) {
    if (!confirm('Delete this?')) return;
    try {
      await api.del(path);
      onChanged();
    } catch (e) {
      setErr(errMsg(e));
    }
  }

  const tabBtn = (t: typeof tab, label: string, n: number) => (
    <button className={`chip flex-1 justify-center py-1.5 ${tab === t ? 'on' : ''}`} onClick={() => { setTab(t); setErr(''); }}>
      {label} {n > 0 && `(${n})`}
    </button>
  );

  return (
    <Modal title={fmtLong(date)} onClose={onClose} wide>
      <div className="mb-3 flex gap-2">
        {tabBtn('photos', '📷 Photos', dayPhotos.length)}
        {tabBtn('events', '🎉 Events', dayEvents.length)}
        {tabBtn('ach', '✨ Wins', dayAchs.length)}
      </div>
      {specials.length > 0 && (
        <div className="mb-3 space-y-1">
          {specials.map((s) => (
            <div key={s.name} className="rounded-2xl bg-white/10 px-3 py-2 text-sm">{s.emoji} {s.name}</div>
          ))}
        </div>
      )}
      <ErrorNote msg={err} />

      {tab === 'photos' && (
        <>
          {dayPhotos.length > 0 && (
            <div className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {dayPhotos.map((p) => (
                <button key={p.id} onClick={() => openPhoto(p)} className="aspect-square overflow-hidden rounded-2xl">
                  <img src={p.thumb} alt={p.caption || ''} className="h-full w-full object-cover" loading="lazy" />
                </button>
              ))}
            </div>
          )}
          <UploadButton opts={{ date }} onDone={onChanged} label="📷 Add photos to this day" />
          <p className="muted mt-2 text-xs">Photos you add here are filed under this day.</p>
        </>
      )}

      {tab !== 'photos' && (
        <>
          <div className="mb-3 space-y-2">
            {(tab === 'events' ? dayEvents : dayAchs).map((it) => (
              <div key={it.id} className="flex items-center justify-between gap-2 rounded-2xl bg-white/10 px-3 py-2">
                <div className="min-w-0">
                  <div className="truncate">{it.emoji || (tab === 'events' ? '🎉' : '✨')} {it.title}</div>
                  <div className="muted text-xs">
                    {nameOf(it.by)}
                    {tab === 'events' && (it as EventItem).countdown && ' · countdown'}
                    {tab === 'events' && (it as EventItem).yearly && ' · every year'}
                    {tab === 'events' && (it as EventItem).remind && ' · 🔔'}
                  </div>
                </div>
                <button className="btn btn-ghost btn-sm" onClick={() => remove(`/${tab === 'events' ? 'events' : 'achievements'}/${it.id}`)}>🗑</button>
              </div>
            ))}
            {(tab === 'events' ? dayEvents : dayAchs).length === 0 && <div className="muted text-sm">Nothing yet.</div>}
          </div>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tab === 'events' ? 'Dinner, trip, birthday…' : 'What did we do or achieve?'} maxLength={120} onKeyDown={(e) => e.key === 'Enter' && title.trim() && add()} />
          <div className="mt-2"><EmojiRow value={emoji} onChange={setEmoji} /></div>
          {tab === 'events' && (
            <>
            <div className="mt-2 flex gap-2">
              {([['', '🎉 Event'], ['birthday', '🎂 Birthday'], ['anniversary', '💍 Anniversary']] as const).map(([v, l]) => (
                <button key={v} type="button" className={`chip flex-1 justify-center py-1.5 ${type === v ? 'on' : ''}`}
                  onClick={() => { setType(v); if (v) { setYearly(true); setRemind(true); if (!emoji) setEmoji(v === 'birthday' ? '🎂' : '💍'); } }}>{l}</button>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={remind} onChange={(e) => setRemind(e.target.checked)} style={{ accentColor: 'var(--accent)' }} /> Remind us (day before + on the day)</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={countdown} onChange={(e) => setCountdown(e.target.checked)} style={{ accentColor: 'var(--accent)' }} /> Show countdown on Home</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={yearly} onChange={(e) => setYearly(e.target.checked)} style={{ accentColor: 'var(--accent)' }} /> Repeats every year</label>
            </div>
            </>
          )}
          <button className="btn mt-3 w-full" disabled={!title.trim()} onClick={add}>Add</button>
        </>
      )}
    </Modal>
  );
}
