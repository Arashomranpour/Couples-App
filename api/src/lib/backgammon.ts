/**
 * Backgammon rules (no doubling cube). Pure functions, so the server can check every move.
 *
 * Board: 24 points, index 0..23. Player 0 is "white": positive counts, moves from 23 down to 0, home is 0..5.
 * Player 1 is "black": negative counts, moves from 0 up to 23, home is 18..23.
 */
export type BG = { pts: number[]; bar: [number, number]; off: [number, number] };
export type Move = { from: number | 'bar'; to: number | 'off'; die: number };

export const initial = (): BG => {
  const pts = Array(24).fill(0);
  pts[23] = 2; pts[12] = 5; pts[7] = 3; pts[5] = 5;
  pts[0] = -2; pts[11] = -5; pts[16] = -3; pts[18] = -5;
  return { pts, bar: [0, 0], off: [0, 0] };
};

const sgn = (p: number) => (p === 0 ? 1 : -1);
const own = (b: BG, p: number, i: number) => b.pts[i] * sgn(p); // >0 mine, <0 opponent's

function allHome(b: BG, p: number) {
  if (b.bar[p] > 0) return false;
  for (let i = 0; i < 24; i++) {
    if (own(b, p, i) > 0 && !(p === 0 ? i <= 5 : i >= 18)) return false;
  }
  return true;
}

/** Every single-die move that is allowed right now for the dice values in `dice` (no "use both dice" rule yet). */
function steps(b: BG, p: number, dice: number[]): Move[] {
  const out: Move[] = [];
  for (const d of new Set(dice)) {
    if (b.bar[p] > 0) {
      const to = p === 0 ? 24 - d : d - 1;
      if (own(b, p, to) > -2) out.push({ from: 'bar', to, die: d });
      continue;
    }
    const home = allHome(b, p);
    for (let i = 0; i < 24; i++) {
      if (own(b, p, i) <= 0) continue;
      const to = p === 0 ? i - d : i + d;
      if (to >= 0 && to <= 23) {
        if (own(b, p, to) > -2) out.push({ from: i, to, die: d });
      } else if (home) {
        const dist = p === 0 ? i + 1 : 24 - i;
        let ok = d === dist;
        if (!ok && d > dist) {
          ok = true;
          for (let j = 0; j < 24; j++) {
            const farther = p === 0 ? j > i : j < i;
            if (farther && own(b, p, j) > 0) {
              ok = false;
              break;
            }
          }
        }
        if (ok) out.push({ from: i, to: 'off', die: d });
      }
    }
  }
  return out;
}

export function apply(b: BG, p: number, m: Move): BG {
  const n: BG = { pts: [...b.pts], bar: [...b.bar] as [number, number], off: [...b.off] as [number, number] };
  const s = sgn(p);
  const q = 1 - p;
  if (m.from === 'bar') n.bar[p]--;
  else n.pts[m.from] -= s;
  if (m.to === 'off') n.off[p]++;
  else {
    if (own(n, p, m.to) === -1) {
      n.pts[m.to] = 0; // hit a lone checker: it goes to the bar
      n.bar[q]++;
    }
    n.pts[m.to] += s;
  }
  return n;
}

const without = (dice: number[], d: number) => {
  const i = dice.indexOf(d);
  return [...dice.slice(0, i), ...dice.slice(i + 1)];
};

const key = (b: BG, p: number, dice: number[]) => `${p}|${b.pts.join(',')}|${b.bar}|${b.off}|${[...dice].sort()}`;

function maxDepth(b: BG, p: number, dice: number[], memo: Map<string, number>): number {
  if (dice.length === 0) return 0;
  const k = key(b, p, dice);
  const hit = memo.get(k);
  if (hit !== undefined) return hit;
  let best = 0;
  for (const m of steps(b, p, dice)) {
    best = Math.max(best, 1 + maxDepth(apply(b, p, m), p, without(dice, m.die), memo));
    if (best === dice.length) break;
  }
  memo.set(k, best);
  return best;
}

/** The moves a player may start with, obeying "play as many dice as you can" and "if only one, the larger". */
export function legalMoves(b: BG, p: number, dice: number[]): Move[] {
  if (dice.length === 0) return [];
  const memo = new Map<string, number>();
  const best = maxDepth(b, p, dice, memo);
  if (best === 0) return [];
  let moves = steps(b, p, dice).filter((m) => 1 + maxDepth(apply(b, p, m), p, without(dice, m.die), memo) === best);
  if (best === 1 && new Set(dice).size === 2) {
    const big = Math.max(...dice);
    const bigMoves = moves.filter((m) => m.die === big);
    if (bigMoves.length) moves = bigMoves;
  }
  return moves;
}

/** Pick the move for a from/to pair. If two dice give the same move, the smaller die is used. */
export function findMove(moves: Move[], from: number | 'bar', to: number | 'off'): Move | undefined {
  return moves.filter((m) => m.from === from && m.to === to).sort((a, c) => a.die - c.die)[0];
}

export const rollDice = (rnd: () => number): { dice: number[]; left: number[] } => {
  const a = rnd();
  const c = rnd();
  return { dice: a === c ? [a, a, a, a] : [a, c], left: a === c ? [a, a, a, a] : [a, c] };
};
