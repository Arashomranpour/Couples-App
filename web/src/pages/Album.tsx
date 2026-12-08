import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '../lib/api';
import { fmtMonth } from '../lib/dates';
import type { Photo } from '../lib/types';
import PhotoViewer from '../components/PhotoViewer';
import UploadButton from '../components/UploadButton';
import { Empty, ErrorNote, PageHeader, Spinner } from '../components/ui';

type Page = { items: Photo[]; next: string | null };

export default function Album() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<number | null>(null);

  const first = useCallback(async () => {
    try {
      const r = await api.get<Page>('/photos?limit=60');
      setPhotos(r.items);
      setNext(r.next);
      setErr('');
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    first();
  }, [first]);

  async function loadMore() {
    if (!next) return;
    setMore(true);
    try {
      const r = await api.get<Page>(`/photos?limit=60&cursor=${encodeURIComponent(next)}`);
      setPhotos((p) => [...p, ...r.items]);
      setNext(r.next);
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setMore(false);
    }
  }

  const groups: { month: string; items: { p: Photo; idx: number }[] }[] = [];
  photos.forEach((p, idx) => {
    const m = p.date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.month === m) last.items.push({ p, idx });
    else groups.push({ month: m, items: [{ p, idx }] });
  });

  return (
    <>
      <PageHeader title="Album" sub="Every photo, sorted by the day it was taken" right={<UploadButton opts={{}} onDone={first} label="📷 Add" />} />
      <ErrorNote msg={err} />
      {loading ? (
        <Spinner />
      ) : photos.length === 0 ? (
        <Empty emoji="🖼️" text="No photos yet. Add some. Each one lands on the day it was taken." />
      ) : (
        <div className="space-y-5">
          {groups.map((g) => (
            <section key={g.month}>
              <div className="h2 mb-2">{fmtMonth(g.month)}</div>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                {g.items.map(({ p, idx }) => (
                  <button key={p.id} className="aspect-square overflow-hidden rounded-2xl" onClick={() => setOpen(idx)}>
                    <img src={p.thumb} alt={p.caption || ''} className="h-full w-full object-cover" loading="lazy" />
                  </button>
                ))}
              </div>
            </section>
          ))}
          {next && (
            <button className="btn btn-ghost w-full" onClick={loadMore} disabled={more}>
              {more ? 'Loading…' : 'Load older photos'}
            </button>
          )}
        </div>
      )}
      {open !== null && <PhotoViewer photos={photos} index={open} onClose={() => setOpen(null)} onChanged={first} />}
    </>
  );
}
