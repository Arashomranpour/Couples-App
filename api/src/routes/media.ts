import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { type App, type Ctx, body, pkOf } from '../lib/http';
import { HttpError, bad, isDate, isMonth, rid, str, strip } from '../lib/util';
import { getItem, putItem, delItem, query, tx, T } from '../lib/db';
import { hit } from '../lib/auth';
import { DAILY_UPLOADS, MAX_IMAGE_BYTES, MAX_PHOTOS_PER_PRESIGN, STORAGE_LIMIT_BYTES } from '../lib/limits';

const full = () => new HttpError(413, 'Your space has used all its photo storage. Delete some photos to add more.');

const s3 = new S3Client({});
const bucket = () => {
  const b = process.env.BUCKET_NAME;
  if (!b) throw new Error('BUCKET_NAME not set');
  return b;
};
const objKey = (c: Ctx, rel: string) => `c/${c.get('couple')}/${rel}`;
const signPut = (Key: string) =>
  getSignedUrl(s3, new PutObjectCommand({ Bucket: bucket(), Key, ContentType: 'image/jpeg' }), { expiresIn: 900 });

const ID_RE = /^(\d{4}-\d{2}-\d{2})_([a-f0-9]{16})$/;

const view = (it: any) => ({
  ...strip(it),
  url: `/api/media/photos/${it.key}.jpg`,
  thumb: `/api/media/photos/${it.key}_t.jpg`,
});

export function registerMedia(app: App) {
  // Photos and backgrounds are only ever read through here, so a couple can only reach its own files.
  app.get('/media/*', async (c) => {
    const rel = c.req.path.slice('/api/media/'.length);
    if (!/^(photos|bg)\/[a-f0-9]{16}(_t)?\.jpg$/.test(rel)) throw new HttpError(404, 'Not found');
    try {
      const r = await s3.send(new GetObjectCommand({ Bucket: bucket(), Key: objKey(c, rel) }));
      const bytes = await r.Body!.transformToByteArray();
      return c.body(bytes as any, 200, {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'private, max-age=31536000, immutable',
      });
    } catch (e: any) {
      if (e?.name === 'NoSuchKey') throw new HttpError(404, 'Not found');
      throw e;
    }
  });

  app.post('/uploads/bg', async (c) => {
    await hit('upl#' + c.get('couple'), DAILY_UPLOADS, 86400);
    const key = rid(8);
    return c.json({ key, uploadUrl: await signPut(objKey(c, `bg/${key}.jpg`)) });
  });

  app.post('/photos/presign', async (c) => {
    const b = await body(c);
    const items: any[] = Array.isArray(b.items) ? b.items.slice(0, MAX_PHOTOS_PER_PRESIGN) : [];
    const meta = await getItem(pkOf(c), 'META');
    if ((meta?.storageBytes ?? 0) >= STORAGE_LIMIT_BYTES) throw full();
    await hit('upl#' + c.get('couple'), DAILY_UPLOADS, 86400);
    const out = [];
    for (const i of items) {
      if (!isDate(i?.date)) throw bad('Bad date');
      const key = rid(8);
      out.push({
        id: `${i.date}_${key}`,
        fullUrl: await signPut(objKey(c, `photos/${key}.jpg`)),
        thumbUrl: await signPut(objKey(c, `photos/${key}_t.jpg`)),
      });
    }
    return c.json({ items: out });
  });

  app.post('/photos', async (c) => {
    const b = await body(c);
    const m = ID_RE.exec(String(b.id));
    if (!m) throw bad('Bad id');
    const [, date, key] = m;
    const pk = pkOf(c);
    if (await getItem(pk, `PHOTO#${date}#${key}`)) throw bad('Already added');
    const keys = [objKey(c, `photos/${key}.jpg`), objKey(c, `photos/${key}_t.jpg`)];
    let bytes = 0;
    try {
      for (const Key of keys) {
        const h = await s3.send(new HeadObjectCommand({ Bucket: bucket(), Key }));
        bytes += h.ContentLength ?? 0;
        if ((h.ContentLength ?? 0) > MAX_IMAGE_BYTES) throw new HttpError(413, 'That photo is too large');
      }
    } catch (e) {
      if (e instanceof HttpError) {
        for (const Key of keys) await s3.send(new DeleteObjectCommand({ Bucket: bucket(), Key })).catch(() => {});
        throw e;
      }
      throw bad('Upload not found');
    }
    const item = {
      pk: pkOf(c),
      sk: `PHOTO#${date}#${key}`,
      id: b.id,
      key,
      date,
      caption: str(b.caption, 300),
      placeId: str(b.placeId, 40) || undefined,
      bytes,
      by: c.get('user'),
      createdAt: new Date().toISOString(),
    };
    // Add the photo and count its bytes in one step; refuse if it would go over the couple's limit.
    try {
      await tx([
        { Put: { TableName: T(), Item: item } },
        {
          Update: {
            TableName: T(),
            Key: { pk, sk: 'META' },
            UpdateExpression: 'ADD storageBytes :b, photoCount :one',
            ConditionExpression: 'attribute_exists(pk) AND (attribute_not_exists(storageBytes) OR storageBytes <= :room)',
            ExpressionAttributeValues: { ':b': bytes, ':one': 1, ':room': STORAGE_LIMIT_BYTES - bytes },
          },
        },
      ]);
    } catch (e: any) {
      if (e?.name === 'TransactionCanceledException') {
        for (const Key of keys) await s3.send(new DeleteObjectCommand({ Bucket: bucket(), Key })).catch(() => {});
        throw full();
      }
      throw e;
    }
    return c.json(view(item));
  });

  app.get('/photos', async (c) => {
    const pk = pkOf(c);
    const month = c.req.query('month');
    const placeId = c.req.query('placeId');
    if (isMonth(month)) {
      const r = await query(pk, { from: `PHOTO#${month}-00`, to: `PHOTO#${month}-99~`, all: true });
      return c.json({ items: r.items.map(view) });
    }
    if (placeId) {
      const r = await query(pk, { prefix: 'PHOTO#', all: true, forward: false });
      return c.json({ items: r.items.filter((i) => i.placeId === placeId).map(view) });
    }
    const limit = Math.min(Number(c.req.query('limit')) || 60, 120);
    const cur = c.req.query('cursor');
    let startKey: any;
    if (cur) {
      try {
        startKey = JSON.parse(Buffer.from(cur, 'base64url').toString());
        if (startKey.pk !== pk) startKey = undefined;
      } catch {
        startKey = undefined;
      }
    }
    const r = await query(pk, { prefix: 'PHOTO#', limit, forward: false, startKey });
    return c.json({
      items: r.items.map(view),
      next: r.next ? Buffer.from(JSON.stringify(r.next)).toString('base64url') : null,
    });
  });

  app.put('/photos/:id', async (c) => {
    const m = ID_RE.exec(c.req.param('id'));
    if (!m) throw bad('Bad id');
    const pk = pkOf(c);
    const [, date, key] = m;
    const it = await getItem(pk, `PHOTO#${date}#${key}`);
    if (!it) throw new HttpError(404, 'Not found');
    const b = await body(c);
    const next = { ...it };
    if ('caption' in b) next.caption = str(b.caption, 300);
    if ('placeId' in b) next.placeId = str(b.placeId, 40) || undefined;
    if (isDate(b.date) && b.date !== date) {
      await delItem(pk, it.sk);
      next.date = b.date;
      next.id = `${b.date}_${key}`;
      next.sk = `PHOTO#${b.date}#${key}`;
    }
    await putItem(next as any);
    return c.json(view(next));
  });

  app.delete('/photos/:id', async (c) => {
    const m = ID_RE.exec(c.req.param('id'));
    if (!m) throw bad('Bad id');
    const [, date, key] = m;
    const pk = pkOf(c);
    const it = await getItem(pk, `PHOTO#${date}#${key}`);
    if (!it) throw new HttpError(404, 'Not found');
    await tx([
      { Delete: { TableName: T(), Key: { pk, sk: it.sk } } },
      { Update: { TableName: T(), Key: { pk, sk: 'META' }, UpdateExpression: 'ADD storageBytes :b, photoCount :one', ExpressionAttributeValues: { ':b': -(it.bytes ?? 0), ':one': -1 } } },
    ]);
    for (const k of [`photos/${key}.jpg`, `photos/${key}_t.jpg`]) {
      await s3.send(new DeleteObjectCommand({ Bucket: bucket(), Key: objKey(c, k) }));
    }
    return c.json({ ok: true });
  });
}
