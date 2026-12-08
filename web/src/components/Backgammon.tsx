import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '../lib/api';
import { useApp } from '../lib/store';
import { ErrorNote, Spinner } from './ui';
import ResetBar, { type ResetReq } from './ResetBar';

type Target = number | 'bar' | 'off';
type Bg = {
  none?: true;
  pts: number[];
  bar: [number, number];
  off: [number, number];
  white: string;
  black: string;
  turn: string;
  dice: number[];
  left: number[];
  rolled: boolean;
  result: string;
  winner: string;
  wins: Record<string, number>;
  note: string;
  mark: 0 | 1;
  legal: { from: Target; to: Target }[];
  reset?: ResetReq;
};

// Board geometry (an SVG that scales to any screen).
const W = 900, H = 520, R = 24;
const PT_H = 204; // point (triangle) height
const TOP = 8, BOT = H - 8;
const colX = (slot: number) => (slot < 6 ? 8 + slot * 64 : 448 + (slot - 6) * 64);
const BAR_X = 420, TRAY_X = 840;

/** Which board point sits in each of the 12 columns of the top and bottom rows, for this player's view. */
const rowPoints = (mark: 0 | 1) => {
  const hi = Array.from({ length: 12 }, (_, i) => 12 + i); // 12..23, left to right
  const lo = Array.from({ length: 12 }, (_, i) => 11 - i); // 11..0, left to right
  return mark === 0 ? { top: hi, bottom: lo } : { top: lo, bottom: hi };
};

export default function Backgammon() {
  const { s, other, nameOf } = useApp();
  const [g, setG] = useState<Bg | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [askReset, setAskReset] = useState(false);
  const [sel, setSel] = useState<Target | null>(null);
  const [portrait, setPortrait] = useState(window.matchMedia('(orientation: portrait)').matches);

  const load = useCallback(async () => {
    try {
      const d = await api.get<Bg>('/games/bg');
      setG((old) => (JSON.stringify(old) === JSON.stringify(d) ? old : d));
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setLoaded(true);
    }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 2500);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => {
    const mq = window.matchMedia('(orientation: portrait)');
    const h = () => setPortrait(mq.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, []);

  async function act(path: string, b?: unknown) {
    setErr('');
    setBusy(true);
    try {
      setG(await api.post<Bg>(path, b));
      setSel(null);
    } catch (e) {
      setErr(errMsg(e));
      load();
    } finally {
      setBusy(false);
    }
  }

  // Full screen + landscape where the phone or browser allows it (iPhone Safari does not, so rotate by hand).
  function enter() {
    setOpen(true);
    const el = document.documentElement as any;
    Promise.resolve(el.requestFullscreen?.())
      .then(() => (screen.orientation as any)?.lock?.('landscape'))
      .catch(() => {});
  }
  function leave() {
    setOpen(false);
    try {
      (screen.orientation as any)?.unlock?.();
      if (document.fullscreenElement) document.exitFullscreen();
    } catch {
      /* ignore */
    }
  }

  if (!loaded) return <Spinner />;
  if (!other) return null;

  const me = s.me.username;
  const play = g && !g.none ? g : null;
  const myTurn = !!play && play.turn === me && !play.result;

  const card = (
    <div className="glass p-4 text-center">
      <ErrorNote msg={err} />
      <div className="mb-2 text-5xl">🎲</div>
      <p className="muted mb-3 text-sm">Backgammon is best in landscape. Turn your phone sideways when you open the board.</p>
      {!play ? (
        <button className="btn" disabled={busy} onClick={() => act('/games/bg/new').then(enter)}>Start a game</button>
      ) : (
        <>
          <p className="mb-2 font-semibold">
            {play.result ? (play.winner === me ? 'You won! 🎉' : `${nameOf(play.winner)} won 💗`) : myTurn ? 'Your turn' : `Waiting for ${nameOf(play.turn)}…`}
          </p>
          <p className="muted mb-3 text-xs">Wins: you {play.wins?.[me] ?? 0} · {other.displayName} {play.wins?.[other.username] ?? 0}</p>
          <button className="btn" onClick={enter}>Open the board</button>
          {play.result && <button className="btn btn-ghost ml-2" disabled={busy} onClick={() => act('/games/bg/new')}>Play again</button>}
          <div className="mt-4 text-left"><ResetBar<Bg> game="bg" reset={play.reset ?? null} onState={setG} /></div>
        </>
      )}
    </div>
  );

  if (!open || !play) return card;

  const rows = rowPoints(play.mark);
  const legal = play.legal ?? [];
  const sources = new Set(legal.map((m) => String(m.from)));
  const dests = new Set(sel === null ? [] : legal.filter((m) => String(m.from) === String(sel)).map((m) => String(m.to)));
  const myColor = play.mark; // 0 = white, 1 = black

  function click(t: Target) {
    if (!myTurn || busy) return;
    if (sel !== null && dests.has(String(t))) {
      act('/games/bg/move', { from: sel, to: t });
    } else if (sources.has(String(t))) {
      setSel(String(sel) === String(t) ? null : t);
    } else setSel(null);
  }

  const checker = (cx: number, cy: number, color: 0 | 1, key: string, label?: number) => (
    <g key={key}>
      <circle cx={cx} cy={cy} r={R} fill={color === 0 ? '#f6efe3' : '#2a2030'} stroke={color === 0 ? '#b9ab94' : '#0d0912'} strokeWidth={3} />
      <circle cx={cx} cy={cy} r={R - 8} fill="none" stroke={color === 0 ? '#d8cbb4' : '#443a50'} strokeWidth={2} />
      {label && <text x={cx} y={cy + 7} textAnchor="middle" fontSize={22} fontWeight={700} fill={color === 0 ? '#333' : '#fff'}>{label}</text>}
    </g>
  );

  const stack = (cx: number, edgeY: number, down: boolean, n: number, color: 0 | 1, key: string) => {
    const shown = Math.min(n, 5);
    const step = Math.min(R * 2 - 2, shown > 1 ? (PT_H - R * 2) / (shown - 1) : 0);
    return Array.from({ length: shown }, (_, k) => {
      const y = down ? edgeY + R + k * step : edgeY - R - k * step;
      return checker(cx, y, color, `${key}-${k}`, n > 5 && k === shown - 1 ? n : undefined);
    });
  };

  const point = (idx: number, slot: number, topRow: boolean) => {
    const x = colX(slot);
    const cx = x + 32;
    const v = play.pts[idx];
    const n = Math.abs(v);
    const color: 0 | 1 = v > 0 ? 0 : 1;
    const edge = topRow ? TOP : BOT;
    const tipY = topRow ? TOP + PT_H : BOT - PT_H;
    const isSel = sel !== null && String(sel) === String(idx);
    const isDest = dests.has(String(idx));
    const isSrc = myTurn && sources.has(String(idx));
    return (
      <g key={idx} onClick={() => click(idx)} style={{ cursor: myTurn ? 'pointer' : 'default' }}>
        <polygon points={`${x + 2},${edge} ${x + 62},${edge} ${cx},${tipY}`} fill={slot % 2 === 0 ? '#c9a46a' : '#7d4e3a'} />
        {isDest && <polygon points={`${x + 2},${edge} ${x + 62},${edge} ${cx},${tipY}`} fill="#37d67a" opacity={0.55} />}
        {isSel && <polygon points={`${x + 2},${edge} ${x + 62},${edge} ${cx},${tipY}`} fill="none" stroke="#ffe066" strokeWidth={4} />}
        {n > 0 && stack(cx, edge, topRow, n, color, `p${idx}`)}
        {isSrc && !isSel && n > 0 && <circle cx={cx} cy={topRow ? TOP + 10 : BOT - 10} r={5} fill="#ffe066" />}
        <rect x={x} y={topRow ? TOP : BOT - PT_H} width={64} height={PT_H} fill="transparent" />
        {isDest && <circle cx={cx} cy={topRow ? tipY - 14 : tipY + 14} r={9} fill="#37d67a" stroke="#fff" strokeWidth={2} />}
      </g>
    );
  };

  const oppColor = (1 - myColor) as 0 | 1;
  const barMine = play.bar[myColor];
  const barOpp = play.bar[oppColor];
  const offMine = play.off[myColor];
  const offOpp = play.off[oppColor];
  // Dimmed dice are already used. Doubles show four dice, used from the left.
  const used = (i: number) => (play.dice.length === 4 ? i >= play.left.length : !play.left.includes(play.dice[i]));

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center bg-[#160f24]/95 text-white backdrop-blur">
      <div className="flex h-9 w-full items-center justify-between gap-2 px-3 text-xs">
        <div className="flex items-center gap-2">
          <span className={`inline-block h-3 w-3 rounded-full border ${myColor === 0 ? 'border-gray-400 bg-[#f6efe3]' : 'border-gray-500 bg-[#2a2030]'}`} /> You
          <span className="muted">vs</span>
          <span className={`inline-block h-3 w-3 rounded-full border ${oppColor === 0 ? 'border-gray-400 bg-[#f6efe3]' : 'border-gray-500 bg-[#2a2030]'}`} /> {other.displayName}
          <span className="muted">· wins {play.wins?.[me] ?? 0}–{play.wins?.[other.username] ?? 0}</span>
        </div>
        <div className="flex items-center gap-2">
          {!play.reset && <button className="chip" onClick={() => setAskReset(true)}>↺ Reset</button>}
          <button className="chip" onClick={leave}>✕ Close</button>
        </div>
      </div>
      {(play.reset || askReset) && (
        <div className="absolute top-10 right-2 left-2 z-10 mx-auto max-w-xl" onClick={(e) => e.stopPropagation()}>
          <ResetBar<Bg> game="bg" reset={play.reset ?? null} onState={(x) => { setG(x); setAskReset(false); }} compact startAsking={askReset} onClose={() => setAskReset(false)} />
        </div>
      )}
      {portrait && <div className="muted -mt-1 mb-1 text-center text-xs">📱↻ Turn your phone sideways for a bigger board</div>}
      <div className="relative" style={{ aspectRatio: `${W}/${H}`, width: 'min(100vw, calc((100dvh - 2.25rem) * 900 / 520))' }}>
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full select-none">
          <rect x={0} y={0} width={W} height={H} rx={14} fill="#3a2a24" />
          <rect x={BAR_X - 28} y={0} width={56} height={H} fill="#2a1d19" />
          <rect x={TRAY_X} y={0} width={60} height={H} fill="#2a1d19" />
          {rows.top.map((idx, slot) => point(idx, slot, true))}
          {rows.bottom.map((idx, slot) => point(idx, slot, false))}

          {/* the bar */}
          {barOpp > 0 && Array.from({ length: Math.min(barOpp, 4) }, (_, k) => checker(BAR_X, 228 - R - k * 52, oppColor, `bo${k}`, barOpp > 4 && k === 3 ? barOpp : undefined))}
          {barMine > 0 && (
            <g onClick={() => click('bar')} style={{ cursor: 'pointer' }}>
              <rect x={BAR_X - 28} y={290} width={56} height={200} fill={sel === 'bar' ? '#ffe06655' : 'transparent'} />
              {Array.from({ length: Math.min(barMine, 4) }, (_, k) => checker(BAR_X, 292 + R + k * 52, myColor, `bm${k}`, barMine > 4 && k === 3 ? barMine : undefined))}
              {myTurn && sources.has('bar') && sel !== 'bar' && <circle cx={BAR_X + 22} cy={296} r={6} fill="#ffe066" />}
            </g>
          )}

          {/* bearing off */}
          <g onClick={() => click('off')} style={{ cursor: myTurn ? 'pointer' : 'default' }}>
            <rect x={TRAY_X + 4} y={290} width={52} height={222} rx={8} fill={dests.has('off') ? '#37d67a' : 'transparent'} opacity={0.5} stroke={dests.has('off') ? '#fff' : 'none'} strokeWidth={2} />
            {Array.from({ length: offMine }, (_, k) => <rect key={`om${k}`} x={TRAY_X + 8} y={BOT - 14 - k * 14} width={44} height={11} rx={3} fill={myColor === 0 ? '#f6efe3' : '#2a2030'} stroke={myColor === 0 ? '#b9ab94' : '#0d0912'} />)}
          </g>
          {Array.from({ length: offOpp }, (_, k) => <rect key={`oo${k}`} x={TRAY_X + 8} y={TOP + 3 + k * 14} width={44} height={11} rx={3} fill={oppColor === 0 ? '#f6efe3' : '#2a2030'} stroke={oppColor === 0 ? '#b9ab94' : '#0d0912'} />)}
        </svg>

        {/* The strip in the middle: status, dice (no animation) and the roll button. */}
        <div className="absolute flex items-center justify-center gap-3 text-center" style={{ left: '1%', right: '8.5%', top: `${(228 / H) * 100}%`, height: `${(64 / H) * 100}%` }}>
          {play.result ? (
            <>
              <b className="text-sm sm:text-base">{play.winner === me ? 'You won! 🎉' : `${nameOf(play.winner)} won 💗`}</b>
              <button className="btn btn-sm" disabled={busy} onClick={() => act('/games/bg/new')}>Play again</button>
            </>
          ) : (
            <>
              <span className="text-xs sm:text-sm">{myTurn ? (play.rolled ? (sel === null ? 'Tap a checker' : 'Tap where to move') : 'Your turn') : `${nameOf(play.turn)}’s turn`}</span>
              {play.rolled && play.dice.map((d, i) => (
                <span key={i} className={`grid h-8 w-8 place-items-center rounded-lg bg-white text-lg font-bold text-black sm:h-10 sm:w-10 ${used(i) ? 'opacity-30' : ''}`}>{d}</span>
              ))}
              {myTurn && !play.rolled && <button className="btn btn-sm" disabled={busy} onClick={() => act('/games/bg/roll')}>🎲 Roll</button>}
              {play.note && <span className="muted max-w-[40%] text-[11px] leading-tight">{play.note}</span>}
            </>
          )}
        </div>
      </div>
      {err && <div className="mt-1 text-xs text-red-300">{err}</div>}
    </div>
  );
}
