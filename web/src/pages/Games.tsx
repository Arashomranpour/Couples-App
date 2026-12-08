import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errMsg } from '../lib/api';
import { useApp } from '../lib/store';
import { CATS, WYR, type WyrCat } from '../lib/wyr';
import { Empty, ErrorNote, PageHeader, Spinner } from '../components/ui';
import Backgammon from '../components/Backgammon';
import ResetBar, { type ResetReq } from '../components/ResetBar';

export default function Games() {
  const { other } = useApp();
  const [tab, setTab] = useState<'ttt' | 'wyr' | 'bg'>('wyr');
  return (
    <>
      <PageHeader title="Games" sub="Just the two of you" />
      <div className="mb-3 flex gap-2">
        <button className={`chip ${tab === 'wyr' ? 'on' : ''}`} onClick={() => setTab('wyr')}>🤔 Would you rather</button>
        <button className={`chip ${tab === 'ttt' ? 'on' : ''}`} onClick={() => setTab('ttt')}>⭕ Tic-tac-toe</button>
        <button className={`chip ${tab === 'bg' ? 'on' : ''}`} onClick={() => setTab('bg')}>🎲 Backgammon</button>
      </div>
      {!other ? <Empty emoji="🎮" text="Games are for two. Once your partner joins, you can play here." /> : tab === 'ttt' ? <TicTacToe /> : tab === 'bg' ? <Backgammon /> : <WouldYouRather />}
    </>
  );
}

// ---------------------------------------------------------------- tic-tac-toe

type Ttt = { none?: true; board: string; x: string; o: string; turn: string; result: string; winner: string; wins: Record<string, number>; draws: number; mark: 'X' | 'O'; reset?: ResetReq };

function TicTacToe() {
  const { s, other, nameOf } = useApp();
  const [g, setG] = useState<Ttt | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api.get<Ttt>('/games/ttt');
      setG((old) => (JSON.stringify(old) === JSON.stringify(d) ? old : d));
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setLoaded(true);
    }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 3000);
    return () => clearInterval(t);
  }, [load]);

  async function act(path: string, b?: unknown) {
    setErr('');
    setBusy(true);
    try {
      setG(await api.post<Ttt>(path, b));
    } catch (e) {
      setErr(errMsg(e));
      load();
    } finally {
      setBusy(false);
    }
  }

  if (!loaded) return <Spinner />;
  const me = s.me.username;
  const score = (u: string) => g?.wins?.[u] ?? 0;
  const play = g && !g.none ? g : null;

  return (
    <div className="glass p-4">
      <ErrorNote msg={err} />
      <div className="mb-3 grid grid-cols-3 text-center text-sm">
        <div><div className="text-2xl font-bold">{score(me)}</div>You</div>
        <div><div className="text-2xl font-bold">{play?.draws ?? 0}</div>Draws</div>
        <div><div className="text-2xl font-bold">{score(other!.username)}</div>{other!.displayName}</div>
      </div>

      {!play ? (
        <div className="py-6 text-center">
          <div className="mb-3 text-5xl">⭕❌</div>
          <button className="btn" disabled={busy} onClick={() => act('/games/ttt/new')}>Start a game</button>
        </div>
      ) : (
        <>
          <p className="mb-3 text-center font-semibold">
            {play.result === 'draw' ? 'It’s a draw 🤝' : play.result ? (play.winner === me ? 'You won! 🎉' : `${nameOf(play.winner)} won 💗`) : play.turn === me ? `Your turn (${play.mark})` : `Waiting for ${nameOf(play.turn)}…`}
          </p>
          <div className="mx-auto grid max-w-[18rem] grid-cols-3 gap-2">
            {play.board.split('').map((ch, i) => (
              <button
                key={i}
                disabled={busy || ch !== '-' || !!play.result || play.turn !== me}
                onClick={() => act('/games/ttt/move', { cell: i })}
                className={`grid aspect-square place-items-center rounded-2xl bg-white/15 text-4xl font-bold transition ${ch === '-' && !play.result && play.turn === me ? 'hover:bg-white/30' : ''} ${ch === 'X' ? 'text-[var(--accent)]' : ''}`}
              >
                {ch === 'X' ? '✕' : ch === 'O' ? '◯' : ''}
              </button>
            ))}
          </div>
          <p className="muted mt-2 text-center text-xs">You are {play.mark === 'X' ? '✕' : '◯'} · {nameOf(play.mark === 'X' ? play.o : play.x)} is {play.mark === 'X' ? '◯' : '✕'}</p>
          {play.result && <div className="mt-4 text-center"><button className="btn" disabled={busy} onClick={() => act('/games/ttt/new')}>Play again</button></div>}
          <div className="mt-4"><ResetBar<Ttt> game="ttt" reset={play.reset ?? null} onState={setG} /></div>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- would you rather

type Votes = Record<string, { me?: string; other?: string }>;

// The same shuffled order for both of you, so you tend to meet the same questions.
function order(seed: string): number[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rnd = () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const a = WYR.map((w) => w.id);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function WouldYouRather() {
  const { s, other } = useApp();
  const [votes, setVotes] = useState<Votes | null>(null);
  const [resetReq, setResetReq] = useState<ResetReq>(null);
  const [err, setErr] = useState('');
  const [cats, setCats] = useState<WyrCat[]>(['fun', 'romantic', 'deep']);
  const [current, setCurrent] = useState<number | null>(null);
  const [view, setView] = useState<'play' | 'ours'>('play');
  const seq = useMemo(() => order(s.couple.id), [s.couple.id]);
  const available = (['fun', 'romantic', 'deep', ...(s.intimacyEnabled ? ['spicy'] : [])] as WyrCat[]);
  const active = cats.filter((c) => available.includes(c));

  const load = useCallback(async () => {
    try {
      const d = await api.get<{ items: Votes; reset: ResetReq }>('/wyr');
      setVotes(d.items);
      setResetReq(d.reset ?? null);
    } catch (e) {
      setErr(errMsg(e));
    }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 5000);
    return () => clearInterval(t);
  }, [load]);

  // Pick the next question I have not answered yet, from the chosen categories.
  const next = useCallback(
    (v: Votes | null) => {
      const id = seq.find((q) => !v?.[q]?.me && active.includes(WYR[q].cat));
      setCurrent(id ?? -1);
    },
    [seq, active.join(',')], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => {
    if (votes && current === null) next(votes);
  }, [votes, current, next]);
  useEffect(() => {
    if (votes) next(votes);
  }, [active.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!votes) return err ? <ErrorNote msg={err} /> : <Spinner />;

  async function answer(q: number, choice: 'a' | 'b') {
    setErr('');
    try {
      await api.put(`/wyr/${q}`, { choice });
      await load();
    } catch (e) {
      setErr(errMsg(e));
    }
  }

  const done = Object.entries(votes).filter(([id, v]) => v.me && v.other && v.other !== 'hidden' && WYR[Number(id)] && available.includes(WYR[Number(id)].cat));
  const same = done.filter(([, v]) => v.me === v.other).length;
  const answered = Object.values(votes).filter((v) => v.me).length;
  const q = current !== null && current >= 0 ? WYR[current] : null;
  const v = q ? votes[q.id] : undefined;
  const label = (w: typeof WYR[number], c?: string) => (c === 'a' ? w.a : c === 'b' ? w.b : '');

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {available.map((c) => (
          <button key={c} className={`chip ${active.includes(c) ? 'on' : ''}`} onClick={() => setCats(active.includes(c) ? active.filter((x) => x !== c) : [...active, c])}>
            {CATS[c].emoji} {CATS[c].label}
          </button>
        ))}
      </div>
      {!s.intimacyEnabled && <p className="muted mb-3 text-xs">Spicy questions (18+) appear when you both switch on the Intimacy section in Settings → Privacy.</p>}
      <div className="mb-3 flex gap-2">
        <button className={`chip ${view === 'play' ? 'on' : ''}`} onClick={() => setView('play')}>Play</button>
        <button className={`chip ${view === 'ours' ? 'on' : ''}`} onClick={() => setView('ours')}>Our answers {done.length > 0 && `(${same}/${done.length} the same)`}</button>
      </div>
      <ErrorNote msg={err} />
      <div className="mb-3"><ResetBar<{ reset: ResetReq }> game="wyr" reset={resetReq} onState={() => { setCurrent(null); load(); }} /></div>

      {view === 'play' &&
        (active.length === 0 ? (
          <Empty emoji="🤔" text="Pick at least one category." />
        ) : !q ? (
          <Empty emoji="🎉" text="You have answered every question in these categories!" />
        ) : (
          <div className="glass p-4">
            <div className="muted mb-2 text-center text-xs">{CATS[q.cat].emoji} {CATS[q.cat].label} · you have answered {answered} of {WYR.length}</div>
            <div className="mb-3 text-center text-lg font-semibold">Would you rather…</div>
            <div className="space-y-2">
              {(['a', 'b'] as const).map((k) => {
                const mine = v?.me === k;
                const theirs = v?.me && v?.other === k;
                return (
                  <button
                    key={k}
                    disabled={!!v?.me}
                    onClick={() => answer(q.id, k)}
                    className={`block w-full rounded-2xl border p-4 text-left ${mine ? 'border-[var(--accent)] bg-[var(--accent)]/30' : 'border-white/20 bg-white/10'} ${v?.me ? '' : 'hover:bg-white/20'}`}
                  >
                    {k === 'a' ? q.a : q.b}
                    {mine && <span className="ml-2 text-xs">· you</span>}
                    {theirs && <span className="ml-2 text-xs">· {other?.displayName}</span>}
                  </button>
                );
              })}
            </div>
            {v?.me && (
              <div className="mt-3 text-center text-sm">
                {v.other === 'hidden' || !v.other ? (
                  <span className="muted">Waiting for {other?.displayName} to answer… 💭</span>
                ) : v.other === v.me ? (
                  <b>You chose the same! 💞</b>
                ) : (
                  <b>You chose differently. Ask them why 😄</b>
                )}
              </div>
            )}
            {v?.me && <div className="mt-3 text-center"><button className="btn" onClick={() => next(votes)}>Next question</button></div>}
          </div>
        ))}

      {view === 'ours' &&
        (done.length === 0 ? (
          <Empty emoji="💭" text="Answers show up here once you have both answered the same question." />
        ) : (
          <div className="space-y-2">
            {done
              .sort((a, b) => Number(b[0]) - Number(a[0]))
              .map(([id, vv]) => {
                const w = WYR[Number(id)];
                if (!w) return null;
                return (
                  <div key={id} className="glass p-3 text-sm">
                    <div className="mb-1 font-semibold">{vv.me === vv.other ? '💞' : '↔️'} {w.a} <span className="muted">or</span> {w.b}</div>
                    <div className="muted">You: {label(w, vv.me)}</div>
                    <div className="muted">{other?.displayName}: {label(w, vv.other)}</div>
                  </div>
                );
              })}
          </div>
        ))}
    </>
  );
}
