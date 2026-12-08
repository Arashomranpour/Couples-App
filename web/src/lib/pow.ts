import { api } from './api';

export type Pow = { token: string; counter: string };

function zeroBits(h: Uint8Array) {
  let n = 0;
  for (const b of h) {
    if (b === 0) {
      n += 8;
      continue;
    }
    n += Math.clz32(b) - 24;
    break;
  }
  return n;
}

/**
 * Sign-up puzzle: ask the server for a challenge, then find a number that makes
 * SHA-256(token:number) start with enough zero bits. Takes a second or two in the background,
 * which is nothing for one person but expensive for a bot creating thousands of accounts.
 */
export async function solvePow(): Promise<Pow> {
  const { token, bits } = await api.get<{ token: string; bits: number }>('/auth/challenge');
  const enc = new TextEncoder();
  const issued = Date.now();
  for (let i = 0; ; i++) {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`${token}:${i}`)));
    if (zeroBits(h) >= bits) {
      // The server refuses answers that arrive implausibly fast, so never hand one back too early.
      const wait = 3000 - (Date.now() - issued);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      return { token, counter: String(i) };
    }
    if (i % 2000 === 1999) await new Promise((r) => setTimeout(r, 0)); // keep the page responsive
  }
}
