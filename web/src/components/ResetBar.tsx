import { useState } from 'react';
import { api, errMsg } from '../lib/api';
import { useApp } from '../lib/store';

export type ResetReq = { by: string; score: boolean } | null;

/**
 * Resetting a game needs the other person's OK. When they agree, the board starts over,
 * and the abandoned game is not counted as a win, loss or draw.
 */
export default function ResetBar<T>({ game, reset, onState, compact = false, startAsking = false, onClose }: { onClose?: () => void; game: 'ttt' | 'bg' | 'wyr'; reset: ResetReq; onState: (g: T) => void; compact?: boolean; startAsking?: boolean }) {
  const { s, other, nameOf } = useApp();
  const [asking, setAsking] = useState(startAsking);
  const [score, setScore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function call(path: string, b: unknown) {
    setErr('');
    setBusy(true);
    try {
      onState(await api.post<T>(`/games/${game}/${path}`, b));
      setAsking(false);
      setScore(false);
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  const small = compact ? 'btn-sm' : '';
  const mine = reset?.by === s.me.username;
  const wyr = game === 'wyr';

  return (
    <div className={`text-sm ${compact ? 'text-xs' : ''}`}>
      {err && <div className="mb-1 text-red-300">{err}</div>}
      {!reset && !asking && (
        <button className={`btn btn-ghost ${compact ? 'btn-sm' : 'btn-sm'}`} onClick={() => setAsking(true)}>{wyr ? '↺ Start over' : '↺ Reset game'}</button>
      )}
      {!reset && asking && (
        <div className="glass p-3">
          <p className="mb-2">{wyr ? `Ask ${other?.displayName} to clear all your answers and start over? It only happens if they agree.` : `Ask ${other?.displayName} to reset this game? It only resets if they agree, and the unfinished game won’t count for anyone.`}</p>
          {!wyr && (
            <label className="mb-2 flex items-center gap-2">
              <input type="checkbox" checked={score} onChange={(e) => setScore(e.target.checked)} /> Also set the score back to 0
            </label>
          )}
          <div className="flex gap-2">
            <button className={`btn ${small}`} disabled={busy} onClick={() => call('reset-request', { score })}>Ask</button>
            <button className={`btn btn-ghost ${small}`} onClick={() => { setAsking(false); onClose?.(); }}>Never mind</button>
          </div>
        </div>
      )}
      {reset && mine && (
        <div className="glass flex flex-wrap items-center gap-2 p-3">
          <span>Waiting for {other?.displayName} to agree to {wyr ? 'clear the answers' : 'the reset'}{reset.score ? ' (and the score)' : ''}…</span>
          <button className={`btn btn-ghost ${small}`} disabled={busy} onClick={() => call('reset-answer', { cancel: true })}>Cancel</button>
        </div>
      )}
      {reset && !mine && (
        <div className="glass flex flex-wrap items-center gap-2 p-3">
          <span><b>{nameOf(reset.by)}</b> wants to {wyr ? 'clear all your answers and start over' : 'reset the game'}{reset.score ? ' and set the score back to 0' : ''}.{wyr ? '' : ' Nothing from the unfinished game will count.'}</span>
          <button className={`btn ${small}`} disabled={busy} onClick={() => call('reset-answer', { approve: true })}>Agree</button>
          <button className={`btn btn-ghost ${small}`} disabled={busy} onClick={() => call('reset-answer', { approve: false })}>No</button>
        </div>
      )}
    </div>
  );
}
