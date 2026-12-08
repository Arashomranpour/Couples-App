import { useEffect, useRef, useState } from 'react';
import { api, errMsg } from '../lib/api';
import { fmtDate } from '../lib/dates';
import type { Photo } from '../lib/types';
import { useApp } from '../lib/store';
import { ErrorNote } from './ui';

export default function PhotoViewer({ photos, index, onClose, onChanged }: { photos: Photo[]; index: number; onClose: () => void; onChanged: () => void }) {
  const { nameOf } = useApp();
  const [i, setI] = useState(index);
  const [edit, setEdit] = useState(false);
  const [caption, setCaption] = useState('');
  const [date, setDate] = useState('');
  const [err, setErr] = useState('');
  const touch = useRef<number | null>(null);
  const p = photos[i];

  useEffect(() => {
    if (i >= photos.length) {
      if (photos.length === 0) onClose();
      else setI(photos.length - 1);
    }
  }, [photos.length, i, onClose]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
      if (e.key === 'ArrowRight') setI((x) => Math.min(photos.length - 1, x + 1));
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [photos.length, onClose]);

  useEffect(() => {
    if (p) {
      setCaption(p.caption ?? '');
      setDate(p.date);
      setEdit(false);
      setErr('');
    }
  }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!p) return null;

  async function save() {
    try {
      await api.put(`/photos/${p.id}`, { caption, date });
      setEdit(false);
      onChanged();
    } catch (e) {
      setErr(errMsg(e));
    }
  }
  async function remove() {
    if (!confirm('Delete this photo for good?')) return;
    try {
      await api.del(`/photos/${p.id}`);
      onChanged();
    } catch (e) {
      setErr(errMsg(e));
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col bg-black/90"
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        if (dx > 60) setI((x) => Math.max(0, x - 1));
        if (dx < -60) setI((x) => Math.min(photos.length - 1, x + 1));
        touch.current = null;
      }}
    >
      <div className="safe-t flex items-center justify-between p-3 text-white">
        <div>
          <div className="font-semibold">{fmtDate(p.date)}</div>
          <div className="text-xs opacity-70">added by {nameOf(p.by)} · {i + 1} / {photos.length}</div>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={onClose}>✕</button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        <img src={p.url} alt={p.caption || ''} className="max-h-full max-w-full object-contain" />
        {i > 0 && <button className="btn btn-ghost absolute left-2 hidden sm:flex" onClick={() => setI(i - 1)}>‹</button>}
        {i < photos.length - 1 && <button className="btn btn-ghost absolute right-2 hidden sm:flex" onClick={() => setI(i + 1)}>›</button>}
      </div>
      <div className="safe-b p-3 text-white">
        <ErrorNote msg={err} />
        {edit ? (
          <div className="mx-auto max-w-md space-y-2">
            <input className="input" value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Caption" maxLength={300} />
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <div className="flex gap-2">
              <button className="btn flex-1" onClick={save}>Save</button>
              <button className="btn btn-ghost" onClick={() => setEdit(false)}>Cancel</button>
            </div>
          </div>
        ) : (
          <div className="mx-auto flex max-w-md items-center justify-between gap-3">
            <div className="min-w-0 flex-1 truncate">{p.caption || <span className="opacity-60">No caption</span>}</div>
            <button className="btn btn-ghost btn-sm" onClick={() => setEdit(true)}>Edit</button>
            <button className="btn btn-danger btn-sm" onClick={remove}>Delete</button>
          </div>
        )}
      </div>
    </div>
  );
}
