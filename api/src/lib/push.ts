import { createHash } from 'node:crypto';
import * as webpush from 'web-push';
import { getItem, putItem, delItem, query } from './db';

// VAPID keys identify this server to the browsers' push services. Created once, kept in the database.
let keys: { pub: string; priv: string } | undefined;
export async function vapid() {
  if (keys) return keys;
  let it = await getItem('CONFIG', 'VAPID');
  if (!it) {
    const k = webpush.generateVAPIDKeys();
    try {
      await putItem({ pk: 'CONFIG', sk: 'VAPID', pub: k.publicKey, priv: k.privateKey }, 'attribute_not_exists(pk)');
    } catch {
      /* another instance won the race */
    }
    it = await getItem('CONFIG', 'VAPID');
  }
  keys = { pub: it!.pub, priv: it!.priv };
  return keys;
}

const subId = (endpoint: string) => createHash('sha256').update(endpoint).digest('hex').slice(0, 16);

export async function saveSub(pk: string, user: string, sub: any) {
  const endpoint = typeof sub?.endpoint === 'string' ? sub.endpoint : '';
  const p256dh = sub?.keys?.p256dh;
  const auth = sub?.keys?.auth;
  if (!/^https:\/\/.{10,600}$/.test(endpoint) || typeof p256dh !== 'string' || typeof auth !== 'string' || p256dh.length > 200 || auth.length > 100) return false;
  const { items } = await query(pk, { prefix: `PUSH#${user}#`, all: true });
  if (items.length >= 6 && !items.some((i) => i.endpoint === endpoint)) return false;
  await putItem({ pk, sk: `PUSH#${user}#${subId(endpoint)}`, endpoint, keys: { p256dh, auth }, user, createdAt: new Date().toISOString() });
  return true;
}

export async function removeSub(pk: string, user: string, endpoint: string) {
  await delItem(pk, `PUSH#${user}#${subId(endpoint)}`);
}

export async function hasSub(pk: string, user: string) {
  const { items } = await query(pk, { prefix: `PUSH#${user}#`, all: true });
  return items.length > 0;
}

/** Send a notification to every device of one person. Never throws: a failed push must not fail the request. */
export async function notify(pk: string, user: string, payload: { title: string; body: string; url?: string }) {
  try {
    const k = await vapid();
    webpush.setVapidDetails(process.env.SITE_URL || 'https://example.com', k.pub, k.priv);
    const { items } = await query(pk, { prefix: `PUSH#${user}#`, all: true });
    const data = JSON.stringify(payload);
    await Promise.all(
      items.map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, data, { TTL: 3600, timeout: 8000 });
        } catch (e: any) {
          if (e?.statusCode === 404 || e?.statusCode === 410) await delItem(pk, s.sk).catch(() => {});
          else console.warn('push failed', e?.statusCode ?? e?.message);
        }
      }),
    );
  } catch (e) {
    console.warn('push error', e);
  }
}
