import { useState } from 'react';
import { api, errMsg } from '../lib/api';
import { useLoad } from '../lib/hooks';
import { useApp } from '../lib/store';
import { cycleStats, PHASES } from '../lib/cycle';
import { addDays, diffDays, fmtDate, fmtShort } from '../lib/dates';
import type { PeriodRes } from '../lib/types';
import { Empty, ErrorNote, PageHeader, Spinner } from '../components/ui';

export default function Cycle() {
  const { s, today, nameOf, reload: reloadApp } = useApp();
  const { data, err: loadErr, loading, reload } = useLoad(() => api.get<PeriodRes>('/period'), []);
  const [err, setErr] = useState('');
  const [date, setDate] = useState(today);

  const run = async (fn: () => Promise<unknown>) => {
    setErr('');
    try {
      await fn();
      await reload();
    } catch (e) {
      setErr(errMsg(e));
    }
  };

  if (loading) return <Spinner />;
  if (loadErr === 'This is private') return <AskToShare />;
  if (loadErr) return <Empty emoji="🔒" text={loadErr} />;
  if (!data) return null;

  // Nobody has claimed the tracker yet: let one of the two take it.
  if (!data.owner) {
    return (
      <>
        <PageHeader title="Cycle" />
        <div className="glass p-5">
          <p className="mb-3">Who is this tracker for? It stays private to them unless they choose to share it.</p>
          <div className="flex flex-wrap gap-2">
            {s.users.map((u) => (
              <button key={u.username} className="btn" onClick={async () => { await api.put('/settings', { periodOwner: u.username }).catch((e) => setErr(errMsg(e))); await reloadApp(); reload(); }}>
                {u.displayName}
              </button>
            ))}
          </div>
          <ErrorNote msg={err} />
        </div>
      </>
    );
  }

  const isOwner = data.owner === s.me.username;
  const logs = [...data.items].sort((a, b) => b.start.localeCompare(a.start));
  const st = cycleStats(data.items, today);
  const open = logs.find((l) => !l.end && diffDays(l.start, today) <= 14);

  return (
    <>
      <PageHeader title="Cycle" sub={isOwner ? 'Private to you unless you share it' : `${nameOf(data.owner)} shares this with you 💗`} />
      <ErrorNote msg={err} />

      {st ? (
        <div className="glass p-6 text-center">
          <div className="text-4xl">{PHASES[st.phase].emoji}</div>
          <div className="muted mt-1 text-sm">Day</div>
          <div className="text-6xl font-extrabold tabular-nums">{st.dayOfCycle}</div>
          <div className="mt-1 text-lg">{PHASES[st.phase].label}</div>
          <div className="muted text-sm">{PHASES[st.phase].blurb}</div>
          <div className="mt-4 rounded-2xl bg-white/10 p-3">
            {st.daysUntil > 0 ? (
              <>Next period in about <b>{st.daysUntil}</b> {st.daysUntil === 1 ? 'day' : 'days'} <span className="muted">· {fmtShort(st.nextStart)}</span></>
            ) : st.daysUntil === 0 ? (
              <>Expected <b>today</b></>
            ) : (
              <>Expected <b>{-st.daysUntil}</b> {st.daysUntil === -1 ? 'day' : 'days'} ago <span className="muted">· cycles vary, it is fine</span></>
            )}
          </div>
          <div className="muted mt-3 text-xs">
            Average cycle {st.avgCycle} days · period {st.avgPeriod} days{!st.hasHistory && ' (typical values until there is more history)'}
          </div>
        </div>
      ) : (
        <Empty emoji="🌸" text="Log the first day of the last period to get started." />
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {open ? (
          <button className="btn flex-1" onClick={() => run(() => api.put(`/period/${open.start}`, { end: today }))}>Period ended today</button>
        ) : (
          <button className="btn flex-1" onClick={() => run(() => api.put(`/period/${today}`, {}))}>Period started today</button>
        )}
      </div>

      <div className="glass mt-4 p-4">
        <div className="h2 mb-2">Add a past period</div>
        <div className="flex gap-2">
          <input className="input" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
          <button className="btn" onClick={() => run(() => api.put(`/period/${date}`, {}))}>Add</button>
        </div>
      </div>

      {logs.length > 0 && (
        <div className="glass mt-4 p-4">
          <div className="h2 mb-2">History</div>
          <div className="space-y-1.5">
            {logs.map((l) => (
              <div key={l.start} className="flex items-center justify-between gap-2">
                <span>
                  {fmtDate(l.start)}
                  {l.end ? <span className="muted"> → {fmtShort(l.end)} · {diffDays(l.start, l.end) + 1} days</span> : <span className="muted"> · ongoing</span>}
                </span>
                <span className="flex gap-1">
                  {!l.end && (
                    <button className="btn btn-ghost btn-sm" onClick={() => { const e = prompt('Last day (YYYY-MM-DD)', addDays(l.start, 4)); if (e) run(() => api.put(`/period/${l.start}`, { end: e })); }}>End</button>
                  )}
                  <button className="btn btn-ghost btn-sm" onClick={() => confirm('Delete this entry?') && run(() => api.del(`/period/${l.start}`))}>🗑</button>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="muted mt-4 text-center text-xs">Predictions are estimates from past cycles, not medical advice.</p>
    </>
  );
}

function AskToShare() {
  const { s, other } = useApp();
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const owner = s.users.find((u) => u.username === s.periodOwner);
  async function ask() {
    setErr('');
    try {
      await api.post('/chat', { text: '💗 Would you like to share your cycle with me? You can switch it on in Settings → Privacy. Totally up to you.' });
      setSent(true);
    } catch (e) {
      setErr(errMsg(e));
    }
  }
  return (
    <>
      <PageHeader title="Cycle" />
      <div className="glass p-5 text-center">
        <div className="mb-2 text-4xl">🔒</div>
        <p className="mb-1">{owner?.displayName ?? other?.displayName ?? 'Your partner'} keeps this private for now.</p>
        <p className="muted mb-4 text-sm">It is their choice. They can share it with you any time in Settings → Privacy. You can send a kind request.</p>
        <ErrorNote msg={err} />
        {sent ? <p className="text-sm">Request sent in your chat 💗</p> : <button className="btn" onClick={ask}>Ask {owner?.displayName ?? 'them'} to share</button>}
      </div>
    </>
  );
}
