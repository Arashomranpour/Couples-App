import { createHash, timingSafeEqual } from 'node:crypto';
import { HttpError, rid } from './util';
import { hit, signBlob } from './auth';

/**
 * Bot protection for account creation, with no third-party service:
 *  1. a proof-of-work puzzle the browser solves in the background (cheap for one person, costly in bulk),
 *  2. a hidden "honeypot" field that real people never fill in,
 *  3. a minimum time between loading the form and sending it,
 *  4. each puzzle works once and expires,
 *  5. per-address and global daily limits.
 */
export const POW_BITS = 18;
const MIN_AGE_MS = 2500;
const MAX_AGE_MS = 30 * 60_000;
const DAILY_SIGNUPS = Number(process.env.DAILY_SIGNUP_LIMIT) || 300;

export async function issueChallenge() {
  const payload = Buffer.from(JSON.stringify({ n: rid(8), t: Date.now() })).toString('base64url');
  return { token: `${payload}.${await signBlob(payload)}`, bits: POW_BITS };
}

export function leadingZeroBits(buf: Buffer) {
  let n = 0;
  for (const byte of buf) {
    if (byte === 0) {
      n += 8;
      continue;
    }
    n += Math.clz32(byte) - 24;
    break;
  }
  return n;
}

const refuse = (msg = 'We could not verify you are a person. Please reload the page and try again.') => new HttpError(400, msg);

/** Throws unless the request carries a fresh, unused, correctly solved puzzle and an empty honeypot. */
export async function requireHuman(b: any, ip: string) {
  if (typeof b.website === 'string' && b.website !== '') throw refuse();
  const pow = b.pow;
  if (!pow || typeof pow.token !== 'string' || typeof pow.counter !== 'string' || pow.counter.length > 20) throw refuse();
  const [payload, sig] = pow.token.split('.');
  if (!payload || !sig) throw refuse();
  const real = await signBlob(payload);
  if (real.length !== sig.length || !timingSafeEqual(Buffer.from(real), Buffer.from(sig))) throw refuse();

  let d: { n: string; t: number };
  try {
    d = JSON.parse(Buffer.from(payload, 'base64url').toString());
  } catch {
    throw refuse();
  }
  const age = Date.now() - d.t;
  if (!(age >= MIN_AGE_MS)) throw refuse('That was too fast. Please try again.');
  if (age > MAX_AGE_MS) throw refuse('The page was open too long. Please reload and try again.');
  const h = createHash('sha256').update(`${pow.token}:${pow.counter}`).digest();
  if (leadingZeroBits(h) < POW_BITS) throw refuse();

  await hit('pow#' + d.n, 1, 3600); // single use
  await hit('newacct#' + ip, 12, 3600);
  await hit('newacct#global', DAILY_SIGNUPS, 86400);
}
