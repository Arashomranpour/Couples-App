import { useState } from 'react';
import { api, errMsg } from '../lib/api';
import { useLoad } from '../lib/hooks';
import { useApp } from '../lib/store';
import { fmtDate } from '../lib/dates';
import type { Love } from '../lib/types';
import { Empty, ErrorNote, Modal, PageHeader, Spinner } from '../components/ui';

const IDEAS = ['you’re sad', 'you miss me', 'you can’t sleep', 'you need a smile', 'you did something great'];

export default function Letters() {
  const { other, nameOf, today } = useApp();
  const { data, loading, reload } = useLoad(() => api.get<{ items: Love[] }>('/love'), []);
  const [tab, setTab] = useState<'in' | 'out'>('in');
  const [writing, setWriting] = useState(false);
  const [reading, setReading] = useState<Love | null>(null);
  const [err, setErr] = useState('');

  const items = data?.items ?? [];
  const list = items.filter((l) => (tab === 'in' ? !l.mine : l.mine));

  async function open(l: Love) {
    setErr('');
    if (l.vanish && !confirm('This note disappears once you have read it, and cannot be opened again. Read it now?')) return;
    try {
      const full = await api.post<Love>(`/love/${l.id}/open`);
      setReading(full);
      reload();
    } catch (e) {
      setErr(errMsg(e));
    }
  }

  return (
    <>
      <PageHeader title="Love notes" sub="Write something now, and let it open later" right={other && <button className="btn" onClick={() => setWriting(true)}>✍️ Write</button>} />
      <div className="mb-3 flex gap-2">
        <button className={`chip ${tab === 'in' ? 'on' : ''}`} onClick={() => setTab('in')}>For me</button>
        <button className={`chip ${tab === 'out' ? 'on' : ''}`} onClick={() => setTab('out')}>I wrote</button>
      </div>
      <ErrorNote msg={err} />
      {!other && <div className="glass mb-3 p-4 text-sm">Your partner hasn’t joined yet. Once they do, you can leave each other notes here.</div>}
      {loading ? (
        <Spinner />
      ) : list.length === 0 ? (
        <Empty emoji="💌" text={tab === 'in' ? 'Nothing yet. Soon, maybe.' : 'Write the first one.'} />
      ) : (
        <div className="space-y-3">
          {list.map((l) => (
            <div key={l.id} className="glass flex items-center gap-3 p-4">
              <div className="text-3xl">{l.mine ? '📤' : l.locked ? '🔒' : l.unread ? '💌' : '📖'}</div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{l.title}</div>
                <div className="muted text-xs">
                  {l.mine ? `to ${nameOf(l.to)}` : `from ${nameOf(l.from)}`}
                  {l.openWhen && ` · open when ${l.openWhen}`}
                  {!l.openWhen && l.unlockDate && ` · ${l.unlockDate > today ? `opens ${fmtDate(l.unlockDate)}` : `opened ${fmtDate(l.unlockDate)}`}`}
                  {l.mine && l.openedAt && (l.vanished ? ' · read ✓ and disappeared' : ' · read ✓')}
                  {!l.mine && l.vanish && ' · disappears after reading'}
                </div>
              </div>
              {l.mine ? (
                <div className="flex gap-1">
                  {!l.vanished && <button className="btn btn-ghost btn-sm" onClick={() => setReading(l)}>View</button>}
                  <button className="btn btn-ghost btn-sm" onClick={async () => { if (confirm('Delete this note?')) { await api.del(`/love/${l.id}`).catch((e) => setErr(errMsg(e))); reload(); } }}>🗑</button>
                </div>
              ) : l.locked && !l.openWhen ? (
                <span className="chip">Sealed</span>
              ) : (
                <button className="btn btn-sm" onClick={() => open(l)}>{l.locked ? 'Open it' : 'Read'}</button>
              )}
            </div>
          ))}
        </div>
      )}

      {reading && (
        <Modal title={reading.title} onClose={() => setReading(null)}>
          <div className="muted mb-3 text-xs">{reading.mine ? `to ${nameOf(reading.to)}` : `from ${nameOf(reading.from)}`}</div>
          <div className="whitespace-pre-wrap text-lg leading-relaxed">{reading.body}</div>
          {reading.vanish && !reading.mine && <p className="muted mt-4 text-xs">✨ This note will be gone when you close it.</p>}
        </Modal>
      )}
      {writing && <Write onClose={() => setWriting(false)} onSent={() => { setWriting(false); setTab('out'); reload(); }} />}
    </>
  );
}

function Write({ onClose, onSent }: { onClose: () => void; onSent: () => void }) {
  const { other, today } = useApp();
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [when, setWhen] = useState<'now' | 'date' | 'open'>('now');
  const [date, setDate] = useState('');
  const [openWhen, setOpenWhen] = useState('');
  const [vanish, setVanish] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function send() {
    setErr('');
    setBusy(true);
    try {
      await api.post('/love', { title, body: text, unlockDate: when === 'date' ? date : undefined, openWhen: when === 'open' ? openWhen : undefined, vanish });
      onSent();
    } catch (e) {
      setErr(errMsg(e));
      setBusy(false);
    }
  }

  const ok = title.trim() && text.trim() && (when !== 'date' || date) && (when !== 'open' || openWhen.trim());
  return (
    <Modal title={`A note for ${other?.displayName ?? 'you'}`} onClose={onClose}>
      <ErrorNote msg={err} />
      <label className="label">Title</label>
      <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Read me when…" maxLength={80} />
      <label className="label">Your note</label>
      <textarea className="input" rows={6} value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} />
      <label className="label">When can they read it?</label>
      <div className="flex flex-wrap gap-2">
        <button className={`chip ${when === 'now' ? 'on' : ''}`} onClick={() => setWhen('now')}>Right away</button>
        <button className={`chip ${when === 'date' ? 'on' : ''}`} onClick={() => setWhen('date')}>On a date</button>
        <button className={`chip ${when === 'open' ? 'on' : ''}`} onClick={() => setWhen('open')}>“Open when…”</button>
      </div>
      {when === 'date' && <input className="input mt-2" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />}
      {when === 'open' && (
        <div className="mt-2">
          <input className="input" value={openWhen} onChange={(e) => setOpenWhen(e.target.value)} placeholder="you’re sad" maxLength={80} />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {IDEAS.map((i) => <button key={i} className="chip" onClick={() => setOpenWhen(i)}>{i}</button>)}
          </div>
          <p className="muted mt-1 text-xs">It stays sealed until they decide the moment has come.</p>
        </div>
      )}
      <label className="mt-4 flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={vanish} onChange={(e) => setVanish(e.target.checked)} />
        <span>Disappear after they read it. They can read it once, then it is gone for good.</span>
      </label>
      <button className="btn mt-4 w-full" disabled={!ok || busy} onClick={send}>{busy ? 'Sending…' : 'Send with love 💌'}</button>
    </Modal>
  );
}
