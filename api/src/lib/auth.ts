import { scrypt, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';
import { getItem, putItem, delItem } from './db';
import { HttpError } from './util';

const sc = (pw: string, salt: Buffer) =>
  new Promise<Buffer>((res, rej) =>
    scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? rej(e) : res(k))),
  );

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const k = await sc(pw, salt);
  return `s1$${salt.toString('base64')}$${k.toString('base64')}`;
}

export async function verifyPassword(pw: string, stored: string) {
  const [v, s, h] = stored.split('$');
  if (v !== 's1' || !s || !h) return false;
  const want = Buffer.from(h, 'base64');
  const got = await sc(pw, Buffer.from(s, 'base64'));
  return want.length === got.length && timingSafeEqual(want, got);
}

let dummy: string | undefined;
/** Burn the same time as a real check so unknown usernames are not detectable by timing. */
export async function fakeVerify(pw: string) {
  dummy ??= await hashPassword('dummy-password');
  await verifyPassword(pw, dummy);
}

// --- session token (HMAC signed, secret kept in the database, created on first use) ---
let secretCache: Buffer | undefined;
async function secret(): Promise<Buffer> {
  if (secretCache) return secretCache;
  let it = await getItem('CONFIG', 'JWT');
  if (!it) {
    try {
      await putItem({ pk: 'CONFIG', sk: 'JWT', key: randomBytes(32).toString('base64') }, 'attribute_not_exists(pk)');
    } catch {
      /* another instance won the race */
    }
    it = await getItem('CONFIG', 'JWT');
  }
  secretCache = Buffer.from(it!.key, 'base64');
  return secretCache;
}

const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url');

export async function signToken(u: string, c: string, days = 90) {
  const payload = b64(JSON.stringify({ u, c, exp: Date.now() + days * 86400_000 }));
  const sig = createHmac('sha256', await secret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export async function verifyToken(tok: string): Promise<{ u: string; c: string } | null> {
  const [payload, sig] = tok.split('.');
  if (!payload || !sig) return null;
  const want = createHmac('sha256', await secret()).update(payload).digest();
  const got = Buffer.from(sig, 'base64url');
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const d = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (typeof d.u !== 'string' || typeof d.c !== 'string' || d.exp < Date.now()) return null;
    return { u: d.u, c: d.c };
  } catch {
    return null;
  }
}

/** Sign any short string with the server secret (used for sign-up challenges). */
export async function signBlob(payload: string) {
  return createHmac('sha256', await secret()).update(payload).digest('base64url');
}

// --- simple fixed-window rate limiter ---
export async function hit(key: string, max: number, windowSec: number) {
  const now = Math.floor(Date.now() / 1000);
  const pk = 'RATE#' + key;
  const it = await getItem(pk, 'R');
  let count = 1;
  let start = now;
  if (it && now - it.start < windowSec) {
    count = it.count + 1;
    start = it.start;
  }
  await putItem({ pk, sk: 'R', count, start, ttl: now + windowSec + 60 });
  if (count > max) throw new HttpError(429, 'Too many attempts. Please try again in a few minutes.');
}

export const clearHits = (key: string) => delItem('RATE#' + key, 'R');
