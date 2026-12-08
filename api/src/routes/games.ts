import { type App, body, pkOf } from '../lib/http';
import { HttpError, bad } from '../lib/util';
import { getItem, putItem, query, tx, T } from '../lib/db';
import { getMembers } from '../lib/settings';
import { notify } from '../lib/push';
import { WYR_COUNT } from '../lib/limits';

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const winnerOf = (b: string) => {
  for (const [a, c, d] of LINES) if (b[a] !== '-' && b[a] === b[c] && b[a] === b[d]) return b[a];
  return b.includes('-') ? '' : 'draw';
};

type Ttt = { pk: string; sk: string; board: string; x: string; o: string; turn: string; result: string; wins: Record<string, number>; draws: number; v: number };

const SK = 'GAME#ttt';

function ttView(g: Ttt, me: string) {
  const mark = g.x === me ? 'X' : 'O';
  const winnerUser = g.result === 'X' ? g.x : g.result === 'O' ? g.o : '';
  return { board: g.board, x: g.x, o: g.o, turn: g.turn, result: g.result, winner: winnerUser, wins: g.wins, draws: g.draws, mark };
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
    return c.json({ items: out });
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
