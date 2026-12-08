import { type App, body, pkOf } from '../lib/http';
import { HttpError, bad } from '../lib/util';
import { getItem, putItem, delItem, query, tx, T, deletePrefix } from '../lib/db';
import { getMembers } from '../lib/settings';
import { notify } from '../lib/push';
import { WYR_COUNT } from '../lib/limits';
import { randomInt } from 'node:crypto';
import { initial, legalMoves, apply, findMove, rollDice, type BG } from '../lib/backgammon';

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const winnerOf = (b: string) => {
  for (const [a, c, d] of LINES) if (b[a] !== '-' && b[a] === b[c] && b[a] === b[d]) return b[a];
  return b.includes('-') ? '' : 'draw';
};

type Reset = { by: string; score: boolean };
type Ttt = { reset?: Reset; pk: string; sk: string; board: string; x: string; o: string; turn: string; result: string; wins: Record<string, number>; draws: number; v: number };

const SK = 'GAME#ttt';
const TTT_SK = SK;

function ttView(g: Ttt, me: string) {
  const mark = g.x === me ? 'X' : 'O';
  const winnerUser = g.result === 'X' ? g.x : g.result === 'O' ? g.o : '';
  return { board: g.board, x: g.x, o: g.o, turn: g.turn, result: g.result, winner: winnerUser, wins: g.wins, draws: g.draws, mark, reset: g.reset ?? null };
}


// ---------- backgammon ----------
type Bg = {
  pk: string; sk: string; bg: BG; white: string; black: string; turn: string;
  dice: number[]; left: number[]; rolled: boolean; result: string;
  wins: Record<string, number>; note: string; v: number; reset?: Reset;
};
const BG_SK = 'GAME#bg';
const sideOf = (g: Bg, u: string) => (g.white === u ? 0 : 1);

function bgView(g: Bg, me: string) {
  const mine = g.turn === me && g.rolled && !g.result;
  const legal = mine ? legalMoves(g.bg, sideOf(g, me), g.left).map((m) => ({ from: m.from, to: m.to })) : [];
  const winner = g.result === 'white' ? g.white : g.result === 'black' ? g.black : '';
  return { pts: g.bg.pts, bar: g.bg.bar, off: g.bg.off, white: g.white, black: g.black, turn: g.turn, dice: g.dice, left: g.left, rolled: g.rolled, result: g.result, winner, wins: g.wins, note: g.note, mark: sideOf(g, me), legal, reset: g.reset ?? null };
}

async function saveBg(next: Bg, prevV: number | null) {
  try {
    await tx([{ Put: { TableName: T(), Item: next, ...(prevV === null ? {} : { ConditionExpression: '#v = :v', ExpressionAttributeNames: { '#v': 'v' }, ExpressionAttributeValues: { ':v': prevV } }) } }]);
  } catch (e: any) {
    if (e?.name === 'TransactionCanceledException') throw new HttpError(409, 'The board changed. Try again.');
    throw e;
  }
}

/** Pass the turn to the other player and let them know. */
async function passTurn(g: Bg, pk: string, from: string, why: string) {
  const members = await getMembers(pk);
  const to = from === g.white ? g.black : g.white;
  g.turn = to;
  g.rolled = false;
  g.left = [];
  const name = members.find((m) => m.username === from)?.displayName ?? 'Your partner';
  await notify(pk, to, { title: 'Backgammon', body: why || `${name} played. Your turn!`, url: '/games' });
}

export function registerGames(app: App) {
  // ---------- tic-tac-toe ----------
  app.get('/games/ttt', async (c) => {
    const g = (await getItem(pkOf(c), SK)) as Ttt | undefined;
    return c.json(g ? ttView(g, c.get('user')) : { none: true });
  });

  // Start a new game (or a rematch: the other person goes first and the score carries on).
  app.post('/games/ttt/new', async (c) => {
    const pk = pkOf(c);
    const me = c.get('user');
    const members = await getMembers(pk);
    const other = members.find((m) => m.username !== me);
    if (!other) throw bad('Your partner has not joined yet');
    const old = (await getItem(pk, SK)) as Ttt | undefined;
    if (old && !old.result && old.board.includes('X') ) {
      // A game in progress is only replaced once it is over.
      throw bad('Finish the current game first');
    }
    const first = old ? (old.x === me ? other.username : me) : me;
    const second = first === me ? other.username : me;
    const g: Ttt = { pk, sk: SK, board: '---------', x: first, o: second, turn: first, result: '', wins: old?.wins ?? {}, draws: old?.draws ?? 0, v: (old?.v ?? 0) + 1 };
    await putItem(g);
    if (first !== me) await notify(pk, first, { title: 'Tic-tac-toe', body: 'A new game is waiting. You go first!', url: '/games' });
    return c.json(ttView(g, me));
  });

  app.post('/games/ttt/move', async (c) => {
    const pk = pkOf(c);
    const me = c.get('user');
    const b = await body(c);
    const cell = Number(b.cell);
    if (!Number.isInteger(cell) || cell < 0 || cell > 8) throw bad('Bad cell');
    const g = (await getItem(pk, SK)) as Ttt | undefined;
    if (!g) throw bad('No game yet');
    if (g.result) throw bad('This game is over');
    if (g.turn !== me) throw new HttpError(409, 'Not your turn');
    if (g.board[cell] !== '-') throw new HttpError(409, 'That square is taken');
    const mark = g.x === me ? 'X' : 'O';
    const board = g.board.slice(0, cell) + mark + g.board.slice(cell + 1);
    const result = winnerOf(board);
    const other = me === g.x ? g.o : g.x;
    const next: Ttt = { ...g, board, result, turn: result ? '' : other, v: g.v + 1 };
    if (result === 'draw') next.draws = (g.draws ?? 0) + 1;
    else if (result) next.wins = { ...g.wins, [me]: (g.wins?.[me] ?? 0) + 1 };
    try {
      await tx([{ Put: { TableName: T(), Item: next, ConditionExpression: '#v = :v', ExpressionAttributeNames: { '#v': 'v' }, ExpressionAttributeValues: { ':v': g.v } } }]);
    } catch (e: any) {
      if (e?.name === 'TransactionCanceledException') throw new HttpError(409, 'The board changed. Try again.');
      throw e;
    }
    const members = await getMembers(pk);
    const name = members.find((m) => m.username === me)?.displayName ?? 'Your partner';
    await notify(pk, other, {
      title: 'Tic-tac-toe',
      body: result === 'draw' ? `It’s a draw with ${name}.` : result ? `${name} won this round.` : `${name} played. Your turn!`,
      url: '/games',
    });
    return c.json(ttView(next, me));
  });


  app.get('/games/bg', async (c) => {
    const g = (await getItem(pkOf(c), BG_SK)) as Bg | undefined;
    return c.json(g ? bgView(g, c.get('user')) : { none: true });
  });

  app.post('/games/bg/new', async (c) => {
    const pk = pkOf(c);
    const me = c.get('user');
    const other = (await getMembers(pk)).find((m) => m.username !== me);
    if (!other) throw bad('Your partner has not joined yet');
    const old = (await getItem(pk, BG_SK)) as Bg | undefined;
    if (old && !old.result) throw bad('Finish the current game first');
    const first = old ? (old.white === me ? other.username : me) : me;
    const second = first === me ? other.username : me;
    const g: Bg = { pk, sk: BG_SK, bg: initial(), white: first, black: second, turn: first, dice: [], left: [], rolled: false, result: '', wins: old?.wins ?? {}, note: '', v: (old?.v ?? 0) + 1 };
    await putItem(g);
    if (first !== me) await notify(pk, first, { title: 'Backgammon', body: 'A new game is waiting. You go first!', url: '/games' });
    return c.json(bgView(g, me));
  });

  // Roll the dice (instantly). If nothing can be played the turn passes by itself.
  app.post('/games/bg/roll', async (c) => {
    const pk = pkOf(c);
    const me = c.get('user');
    const g = (await getItem(pk, BG_SK)) as Bg | undefined;
    if (!g) throw bad('No game yet');
    if (g.result) throw bad('This game is over');
    if (g.turn !== me) throw new HttpError(409, 'Not your turn');
    if (g.rolled) throw new HttpError(409, 'You already rolled');
    const prev = g.v;
    const r = rollDice(() => randomInt(1, 7));
    const next: Bg = { ...g, dice: r.dice, left: r.left, rolled: true, note: '', v: g.v + 1 };
    const members = await getMembers(pk);
    const name = members.find((m) => m.username === me)?.displayName ?? 'Your partner';
    if (legalMoves(next.bg, sideOf(next, me), next.left).length === 0) {
      next.note = `${name} rolled ${r.dice.slice(0, 2).join(' and ')} and had no moves.`;
      await passTurn(next, pk, me, `${name} could not move. Your turn!`);
    }
    await saveBg(next, prev);
    return c.json(bgView(next, me));
  });

  app.post('/games/bg/move', async (c) => {
    const pk = pkOf(c);
    const me = c.get('user');
    const b = await body(c);
    const from = b.from === 'bar' ? 'bar' : Number(b.from);
    const to = b.to === 'off' ? 'off' : Number(b.to);
    if ((from !== 'bar' && !(Number.isInteger(from) && from >= 0 && from < 24)) || (to !== 'off' && !(Number.isInteger(to) && to >= 0 && to < 24))) throw bad('Bad move');
    const g = (await getItem(pk, BG_SK)) as Bg | undefined;
    if (!g) throw bad('No game yet');
    if (g.result) throw bad('This game is over');
    if (g.turn !== me || !g.rolled) throw new HttpError(409, 'Roll first, on your turn');
    const side = sideOf(g, me);
    const m = findMove(legalMoves(g.bg, side, g.left), from, to);
    if (!m) throw new HttpError(409, 'That move is not allowed');
    const i = g.left.indexOf(m.die);
    const next: Bg = { ...g, bg: apply(g.bg, side, m), left: [...g.left.slice(0, i), ...g.left.slice(i + 1)], note: '', v: g.v + 1 };
    if (next.bg.off[side] === 15) {
      next.result = side === 0 ? 'white' : 'black';
      next.wins = { ...g.wins, [me]: (g.wins?.[me] ?? 0) + 1 };
      next.turn = '';
      next.rolled = false;
      next.left = [];
      const other = me === g.white ? g.black : g.white;
      const members = await getMembers(pk);
      await notify(pk, other, { title: 'Backgammon', body: `${members.find((x) => x.username === me)?.displayName ?? 'Your partner'} won the game.`, url: '/games' });
    } else if (next.left.length === 0 || legalMoves(next.bg, side, next.left).length === 0) {
      await passTurn(next, pk, me, '');
    }
    await saveBg(next, g.v);
    return c.json(bgView(next, me));
  });



  // ---------- would you rather: clearing all answers also needs the other person's OK ----------
  const WYR_RESET = 'WYRRESET';
  app.post('/games/wyr/reset-request', async (c) => {
    const pk = pkOf(c);
    const me = c.get('user');
    const other = (await getMembers(pk)).find((m) => m.username !== me);
    if (!other) throw bad('Your partner has not joined yet');
    const cur = await getItem(pk, WYR_RESET);
    if (cur) throw new HttpError(409, cur.by === me ? 'You already asked' : 'Your partner already asked. Answer their request first.');
    await putItem({ pk, sk: WYR_RESET, by: me, score: false });
    const mine = (await getMembers(pk)).find((m) => m.username === me)?.displayName ?? 'Your partner';
    await notify(pk, other.username, { title: 'Would you rather', body: `${mine} would like to clear all your answers and start over. Open Games to answer.`, url: '/games' });
    return c.json({ reset: { by: me, score: false } });
  });
  app.post('/games/wyr/reset-answer', async (c) => {
    const pk = pkOf(c);
    const me = c.get('user');
    const b = await body(c);
    const cur = await getItem(pk, WYR_RESET);
    if (!cur) throw bad('There is no reset request');
    if (b.cancel) {
      if (cur.by !== me) throw new HttpError(403, 'Only the person who asked can cancel');
      await delItem(pk, WYR_RESET);
      return c.json({ reset: null });
    }
    if (cur.by === me) throw new HttpError(403, 'The other person has to answer');
    if (b.approve) await deletePrefix(pk, 'WYR#');
    await delItem(pk, WYR_RESET);
    const name = (await getMembers(pk)).find((m) => m.username === me)?.displayName ?? 'Your partner';
    await notify(pk, cur.by, { title: 'Would you rather', body: `${name} ${b.approve ? 'agreed. All answers were cleared.' : 'said no to starting over.'}`, url: '/games' });
    return c.json({ reset: null });
  });

  // ---------- resetting a game needs the other person's OK ----------
  // An approved reset starts the board over. The abandoned game is never counted as a win, loss or draw.
  // The person asking can also choose to set the score back to 0 (still only if the other approves).
  const kinds = { ttt: TTT_SK, bg: BG_SK } as const;
  const gameKind = (c: any) => {
    const k = c.req.param('g') as keyof typeof kinds;
    if (!(k in kinds)) throw new HttpError(404, 'Not found');
    return k;
  };
  const freshGame = (k: 'ttt' | 'bg', g: any, score: boolean) => {
    const base = { ...g, reset: undefined, wins: score ? {} : g.wins, v: g.v + 1 };
    if (k === 'ttt') return { ...base, board: '---------', turn: g.x, result: '', draws: score ? 0 : g.draws };
    return { ...base, bg: initial(), turn: g.white, dice: [], left: [], rolled: false, result: '', note: '' };
  };
  const viewOf = (k: 'ttt' | 'bg', g: any, me: string) => (k === 'ttt' ? ttView(g, me) : bgView(g, me));
  const cas = async (next: any, prevV: number) => {
    try {
      await tx([{ Put: { TableName: T(), Item: next, ConditionExpression: '#v = :v', ExpressionAttributeNames: { '#v': 'v' }, ExpressionAttributeValues: { ':v': prevV } } }]);
    } catch (e: any) {
      if (e?.name === 'TransactionCanceledException') throw new HttpError(409, 'The game changed. Try again.');
      throw e;
    }
  };
  const nameOfUser = async (pk: string, u: string) => (await getMembers(pk)).find((m) => m.username === u)?.displayName ?? 'Your partner';

  app.post('/games/:g/reset-request', async (c) => {
    const k = gameKind(c);
    const pk = pkOf(c);
    const me = c.get('user');
    const b = await body(c);
    const g = (await getItem(pk, kinds[k])) as any;
    if (!g) throw bad('No game to reset');
    if (g.reset) throw new HttpError(409, g.reset.by === me ? 'You already asked' : 'Your partner already asked. Answer their request first.');
    const other = g.x === me ? g.o : g.o === me ? g.x : g.white === me ? g.black : g.white;
    const next = { ...g, reset: { by: me, score: !!b.score }, v: g.v + 1 };
    await cas(next, g.v);
    await notify(pk, other, { title: k === 'ttt' ? 'Tic-tac-toe' : 'Backgammon', body: `${await nameOfUser(pk, me)} would like to reset the game${b.score ? ' and the score' : ''}. Open Games to answer.`, url: '/games' });
    return c.json(viewOf(k, next, me));
  });

  app.post('/games/:g/reset-answer', async (c) => {
    const k = gameKind(c);
    const pk = pkOf(c);
    const me = c.get('user');
    const b = await body(c);
    const g = (await getItem(pk, kinds[k])) as any;
    if (!g?.reset) throw bad('There is no reset request');
    const asker = g.reset.by;
    const label = k === 'ttt' ? 'Tic-tac-toe' : 'Backgammon';
    if (b.cancel) {
      if (asker !== me) throw new HttpError(403, 'Only the person who asked can cancel');
      const next = { ...g, reset: undefined, v: g.v + 1 };
      await cas(next, g.v);
      return c.json(viewOf(k, next, me));
    }
    if (asker === me) throw new HttpError(403, 'The other person has to answer');
    const next = b.approve ? freshGame(k, g, !!g.reset.score) : { ...g, reset: undefined, v: g.v + 1 };
    await cas(next, g.v);
    await notify(pk, asker, { title: label, body: `${await nameOfUser(pk, me)} ${b.approve ? 'agreed. The game was reset.' : 'said no to the reset.'}`, url: '/games' });
    return c.json(viewOf(k, next, me));
  });

  // ---------- would you rather ----------
  // Each person's answer is private until they have answered the same question themselves.
  app.get('/wyr', async (c) => {
    const pk = pkOf(c);
    const me = c.get('user');
    const r = await query(pk, { prefix: 'WYR#', all: true });
    const out: Record<string, { me?: string; other?: string }> = {};
    for (const it of r.items) {
      const mine = it.votes?.[me];
      const theirs = Object.entries(it.votes ?? {}).find(([u]) => u !== me)?.[1] as string | undefined;
      out[it.q] = { me: mine, other: mine ? theirs : theirs ? 'hidden' : undefined };
    }
    const reset = await getItem(pk, 'WYRRESET');
    return c.json({ items: out, reset: reset ? { by: reset.by, score: false } : null });
  });

  app.put('/wyr/:q', async (c) => {
    const q = Number(c.req.param('q'));
    if (!Number.isInteger(q) || q < 0 || q >= WYR_COUNT) throw bad('Bad question');
    const b = await body(c);
    if (b.choice !== 'a' && b.choice !== 'b') throw bad('Pick A or B');
    const pk = pkOf(c);
    const me = c.get('user');
    const sk = `WYR#${String(q).padStart(4, '0')}`;
    const cur = await getItem(pk, sk);
    if (cur?.votes?.[me]) throw new HttpError(409, 'You already answered this one');
    await putItem({ pk, sk, q, votes: { ...(cur?.votes ?? {}), [me]: b.choice } });
    const other = Object.entries(cur?.votes ?? {}).find(([u]) => u !== me)?.[1] as string | undefined;
    return c.json({ me: b.choice, other });
  });
}
