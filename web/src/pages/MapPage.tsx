import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { api, errMsg } from '../lib/api';
import { useLoad } from '../lib/hooks';
import { fmtDate } from '../lib/dates';
import type { Photo, Place } from '../lib/types';
import { EmojiRow, ErrorNote, Modal, PageHeader } from '../components/ui';
import PhotoViewer from '../components/PhotoViewer';
import UploadButton from '../components/UploadButton';

type Draft = { id?: string; lat: number; lng: number; title: string; emoji: string; date: string; note: string };
type Hit = { display_name: string; lat: string; lon: string };

export default function MapPage() {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const fitted = useRef(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);
  const [err, setErr] = useState('');
  const places = useLoad(() => api.get<{ items: Place[] }>('/places'), []);
  const list = places.data?.items ?? [];

  // keep the click handler pointing at the latest state without re-creating the map
  const openNew = useRef<(lat: number, lng: number) => void>(() => {});
  openNew.current = (lat, lng) => setDraft({ lat, lng, title: '', emoji: '📍', date: '', note: '' });
  const openEdit = useRef<(p: Place) => void>(() => {});
  openEdit.current = (p) => setDraft({ id: p.id, lat: p.lat, lng: p.lng, title: p.title, emoji: p.emoji || '📍', date: p.date || '', note: p.note || '' });

  useEffect(() => {
    const m = L.map(el.current!, { zoomControl: true }).setView([30, 10], 2);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => openNew.current(e.latlng.lat, e.latlng.lng));
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const g = layer.current;
    const m = map.current;
    if (!g || !m) return;
    g.clearLayers();
    list.forEach((p) => {
      const pin = document.createElement('div');
      pin.className = 'pin';
      const s = document.createElement('span');
      s.textContent = p.emoji || '📍';
      pin.appendChild(s);
      L.marker([p.lat, p.lng], { icon: L.divIcon({ html: pin, className: '', iconSize: [34, 34], iconAnchor: [17, 34] }) })
        .on('click', () => openEdit.current(p))
        .addTo(g);
    });
    if (!fitted.current && list.length) {
      fitted.current = true;
      m.fitBounds(L.latLngBounds(list.map((p) => [p.lat, p.lng] as [number, number])).pad(0.3), { maxZoom: 10 });
    }
  }, [list]);

  async function search() {
    if (!q.trim()) return;
    setSearching(true);
    setErr('');
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(q)}`);
      const j = (await r.json()) as Hit[];
      setHits(j);
      if (!j.length) setErr('No place found. Try another name, or tap the map.');
    } catch {
      setErr('Search is unavailable right now. You can still tap the map.');
    } finally {
      setSearching(false);
    }
  }

  function pick(h: Hit) {
    const lat = Number(h.lat);
    const lng = Number(h.lon);
    map.current?.flyTo([lat, lng], 12);
    setHits([]);
    setQ('');
    setDraft({ lat, lng, title: h.display_name.split(',')[0], emoji: '📍', date: '', note: '' });
  }

  return (
    <>
      <PageHeader title="Our places" sub="Tap the map or search to pin somewhere you have been together" />
      <form className="mb-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); search(); }}>
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a city, café, beach…" />
        <button className="btn" disabled={searching}>{searching ? '…' : 'Search'}</button>
      </form>
      <ErrorNote msg={err} />
      {hits.length > 0 && (
        <div className="glass mb-3 divide-y divide-white/10">
          {hits.map((h, i) => (
            <button key={i} className="block w-full px-4 py-2.5 text-left text-sm hover:bg-white/10" onClick={() => pick(h)}>{h.display_name}</button>
          ))}
        </div>
      )}
      <div ref={el} className="h-[60vh] w-full overflow-hidden rounded-[22px] border border-white/20" />
      <div className="muted mt-2 text-center text-xs">{list.length} {list.length === 1 ? 'place' : 'places'} pinned</div>

      {draft && <PlaceModal draft={draft} onClose={() => setDraft(null)} onSaved={() => { setDraft(null); places.reload(); }} />}
    </>
  );
}

function PlaceModal({ draft, onClose, onSaved }: { draft: Draft; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState(draft);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const photos = useLoad(() => (d.id ? api.get<{ items: Photo[] }>(`/photos?placeId=${d.id}`) : Promise.resolve({ items: [] as Photo[] })), [d.id]);
  const P = photos.data?.items ?? [];

  async function save() {
    setErr('');
    try {
      if (d.id) await api.put(`/places/${d.id}`, d);
      else {
        const r = await api.post<Place>('/places', d);
        setD({ ...d, id: r.id });
        // stay open so photos can be added to the brand-new place
        setErr('');
        return;
      }
      onSaved();
    } catch (e) {
      setErr(errMsg(e));
    }
  }
  async function remove() {
    if (!confirm('Remove this place? Its photos stay in your album.')) return;
    try {
      await api.del(`/places/${d.id}`);
      onSaved();
    } catch (e) {
      setErr(errMsg(e));
    }
  }

  return (
    <Modal title={d.id ? 'Place' : 'New place'} onClose={onClose}>
      <ErrorNote msg={err} />
      <label className="label">Name</label>
      <input className="input" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="Our first trip" maxLength={80} />
      <label className="label">Icon</label>
      <EmojiRow value={d.emoji} onChange={(v) => setD({ ...d, emoji: v || '📍' })} />
      <label className="label">When (optional)</label>
      <input className="input" type="date" value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} />
      {d.date && <div className="muted mt-1 text-xs">{fmtDate(d.date)}</div>}
      <label className="label">Memory</label>
      <textarea className="input" value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} maxLength={500} />

      <div className="mt-3 flex gap-2">
        <button className="btn flex-1" disabled={!d.title.trim()} onClick={save}>{d.id ? 'Save' : 'Pin it'}</button>
        {d.id && <button className="btn btn-danger" onClick={remove}>Delete</button>}
      </div>

      {d.id && (
        <div className="mt-4 border-t border-white/15 pt-3">
          <div className="h2 mb-2">Photos from here</div>
          {P.length > 0 && (
            <div className="mb-3 grid grid-cols-3 gap-2">
              {P.map((p, i) => (
                <button key={p.id} className="aspect-square overflow-hidden rounded-2xl" onClick={() => setOpen(i)}>
                  <img src={p.thumb} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
          <UploadButton opts={{ placeId: d.id }} onDone={photos.reload} />
        </div>
      )}
      {open !== null && <PhotoViewer photos={P} index={open} onClose={() => setOpen(null)} onChanged={photos.reload} />}
    </Modal>
  );
}
