import exifr from 'exifr';
import { api, ApiError } from './api';
import { ymd } from './dates';
import type { Photo } from './types';

async function load(file: File): Promise<{ src: CanvasImageSource; w: number; h: number }> {
  if ('createImageBitmap' in window) {
    try {
      const b = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { src: b, w: b.width, h: b.height };
    } catch {
      /* fall back to <img> */
    }
  }
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => res({ src: img, w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => rej(new Error('This photo format is not supported by your browser'));
    img.src = url;
  });
}

function toJpeg(src: CanvasImageSource, w: number, h: number, max: number, q: number): Promise<Blob> {
  const s = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * s));
  canvas.height = Math.max(1, Math.round(h * s));
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not process photo'))), 'image/jpeg', q));
}

/** The day a photo was taken, from its EXIF data (falls back to the file date). */
export async function photoDate(file: File): Promise<string> {
  try {
    const t = await exifr.parse(file, ['DateTimeOriginal', 'CreateDate']);
    const d = t?.DateTimeOriginal ?? t?.CreateDate;
    if (d instanceof Date && !Number.isNaN(+d)) return ymd(d);
  } catch {
    /* no exif */
  }
  return ymd(new Date(file.lastModified));
}

async function put(url: string, blob: Blob) {
  const r = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: blob });
  if (!r.ok) throw new Error('Upload failed');
}

export type UploadOpts = { date?: string; placeId?: string; caption?: string };

/** Shrink, upload straight to private storage, then register. Returns how many failed. */
export async function uploadPhotos(files: File[], opts: UploadOpts, onProgress?: (done: number, total: number) => void) {
  let failed = 0;
  for (let i = 0; i < files.length; i++) {
    try {
      const f = files[i];
      const date = opts.date ?? (await photoDate(f));
      const { src, w, h } = await load(f);
      const [full, thumb] = await Promise.all([toJpeg(src, w, h, 2000, 0.85), toJpeg(src, w, h, 400, 0.8)]);
      const p = await api.post<{ items: { id: string; fullUrl: string; thumbUrl: string }[] }>('/photos/presign', { items: [{ date }] });
      const it = p.items[0];
      await Promise.all([put(it.fullUrl, full), put(it.thumbUrl, thumb)]);
      await api.post<Photo>('/photos', { id: it.id, caption: opts.caption, placeId: opts.placeId });
    } catch (e) {
      failed++;
      if (e instanceof ApiError && (e.status === 413 || e.status === 429)) {
        // Storage full or too many uploads: stop and tell the person why.
        onProgress?.(files.length, files.length);
        throw e;
      }
    }
    onProgress?.(i + 1, files.length);
  }
  return failed;
}

/** Upload a chosen picture as the app background. Returns the key to save in the theme. */
export async function uploadBackground(file: File): Promise<string> {
  const { src, w, h } = await load(file);
  const blob = await toJpeg(src, w, h, 1920, 0.8);
  const r = await api.post<{ key: string; uploadUrl: string }>('/uploads/bg');
  await put(r.uploadUrl, blob);
  return r.key;
}
