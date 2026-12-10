import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api, errMsg } from '../lib/api';
import { useApp } from '../lib/store';
import { ymd } from '../lib/dates';
import { ErrorNote, PageHeader, Spinner } from '../components/ui';
import NotifyToggle from '../components/NotifyToggle';
import { usePresence, seenText } from '../lib/presence';
import { uploadBackground } from '../lib/image';

type Msg = {
  id: string;
  from: string;
  text?: string;
  createdAt: string;
  deleted?: boolean;
  reply?: { id: string; from: string; text: string };
};
type Res = { items: Msg[]; more: boolean; partnerRead: string };

const EMOJIS = ['😀', '😊', '😍', '🥰', '😘', '😂', '🤣', '😉', '😌', '🥺', '😭', '😴', '🤗', '😏', '😎', '🤔', '🙈', '😅', '❤️', '💗', '💖', '💕', '💋', '💘', '💞', '🔥', '✨', '🌹', '🌸', '☀️', '🌙', '⭐', '👍', '🙏', '👏', '🎉', '🍕', '☕', '🍷', '🏠', '🚗', '✈️', '🫶', '💪', '🤍', '😋', '😇', '🥳', '😬'];

const hm = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const dayLabel = (iso: string, today: string) => {
  const d = ymd(new Date(iso));
  if (d === today) return 'Today';
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (d === ymd(y)) return 'Yesterday';
  return new Date(iso).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
};

export default function Chat() {
  const { s, other, nameOf, today, reload } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [bgBusy, setBgBusy] = useState(false);
  const { p: presence } = usePresence();
  const [data, setData] = useState<Res | null>(null);
  const [err, setErr] = useState('');
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [emoji, setEmoji] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const lastSeen = useRef('');
  const stick = useRef(true);

  const load = useCallback(async () => {
    try {
      const d = await api.get<Res>('/chat');
      setData((old) => (old && JSON.stringify(old) === JSON.stringify(d) ? old : d));
      setErr('');
    } catch (e) {
      setErr(errMsg(e));
    }
  }, []);

  // Fetch now, then every few seconds while the page is open and visible.
  // While we are fetching, the server sends no chat notifications to us.
  useEffect(() => {
    const away = () => void api.post('/chat/away', {}).catch(() => {});
    const onVisibility = () => (document.visibilityState === 'visible' ? load() : away());
    load();
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 3000);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVisibility);
      away();
    };
  }, [load]);

  // Stay at the bottom when new messages arrive, unless the person scrolled up to read.
  useLayoutEffect(() => {
    const el = box.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [data]);

  // Tell the server (and the badge) that everything so far has been seen.
  useEffect(() => {
    const last = data?.items[data.items.length - 1]?.id;
    if (last && last !== lastSeen.current && document.visibilityState === 'visible') {
      lastSeen.current = last;
      api.put('/chat/read', { at: last }).then(() => window.dispatchEvent(new Event('chat-read'))).catch(() => {});
    }
  }, [data]);

  async function send(t = text) {
    const msg = t.trim();
    if (!msg || busy) return;
    setBusy(true);
    setErr('');
    try {
      await api.post('/chat', { text: msg, replyTo: replyTo?.id });
      setText('');
      setReplyTo(null);
      setEmoji(false);
      stick.current = true;
      await load();
      input.current?.focus();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function pickBg(f?: File) {
    if (!f) return;
    setErr('');
    setBgBusy(true);
    try {
      const key = await uploadBackground(f);
      await api.put('/settings', { chatBgKey: key });
      await reload();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBgBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }
  async function removeBg() {
    setErr('');
    try {
      await api.put('/settings', { chatBgKey: null });
      await reload();
    } catch (e) {
      setErr(errMsg(e));
    }
  }

  async function del(m: Msg) {
    if (!confirm('Delete this message for both of you?')) return;
    setPicked(null);
    try {
      await api.del(`/chat/${m.id}`);
      await load();
    } catch (e) {
      setErr(errMsg(e));
    }
  }

  if (!other)
    return (
      <>
        <PageHeader title="Chat" />
        <div className="glass p-4 text-sm">Your partner hasn’t joined yet. Once they do, you can chat here.</div>
      </>
    );
  if (!data) return err ? <ErrorNote msg={err} /> : <Spinner />;

  const items = data.items;
  const bg = s.chatBgUrl ?? null;
  const lastMine = [...items].reverse().find((m) => m.from === s.me.username && !m.deleted);
  const nameFor = (u: string) => (u === s.me.username ? 'You' : nameOf(u));

  // The chat fills the screen and never scrolls as a page: only the message list scrolls, so a background
  // photo behind it stays perfectly still.
  const bgStyle = bg
    ? { backgroundImage: `linear-gradient(rgba(0,0,0,.4), rgba(0,0,0,.4)), url(${bg})`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }
    : undefined;

  return (
    <div className="fixed inset-x-0 top-0 bottom-0 z-20 md:left-60" style={bgStyle}>
      <div className="safe-t mx-auto flex h-full min-h-0 w-full max-w-3xl flex-col px-4 pt-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-4">
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => pickBg(e.target.files?.[0])} />
      <PageHeader
        title={other.displayName}
        sub={seenText(presence?.other ?? null) || 'Just the two of you'}
        right={
          <div className="flex gap-1.5">
            <button className="chip" disabled={bgBusy} onClick={() => fileRef.current?.click()}>{bgBusy ? '…' : '🖼️ Chat photo'}</button>
            {s.chatBgUrl && <button className="chip" onClick={removeBg}>✕</button>}
          </div>
        }
      />
      <NotifyToggle compact />
      <ErrorNote msg={err} />
      <div
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className={`relative mb-3 min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-2xl p-3 ${bg ? '' : 'glass'}`}
      >
        {items.length === 0 && <div className="muted grid h-full place-items-center text-center text-sm">Say hi to {other.displayName} 💗</div>}
        {items.map((m, i) => {
          const mine = m.from === s.me.username;
          const showDay = i === 0 || ymd(new Date(items[i - 1].createdAt)) !== ymd(new Date(m.createdAt));
          return (
            <div key={m.id}>
              {showDay && <div className="muted my-3 text-center text-xs">{dayLabel(m.createdAt, today)}</div>}
              <div className={`mb-1.5 flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div className="max-w-[80%]">
                  <button
                    type="button"
                    disabled={m.deleted}
                    onClick={() => setPicked(picked === m.id ? null : m.id)}
                    className={`block w-full rounded-2xl px-3 py-2 text-left text-[15px] leading-snug break-words whitespace-pre-wrap ${m.deleted ? 'border border-white/20 italic opacity-60' : mine ? 'bg-[var(--accent)] text-white' : bg ? 'bg-black/55 text-white' : 'bg-white/20'}`}
                  >
                    {m.deleted ? 'Message deleted' : (
                      <>
                        {m.reply && (
                          <span className="mb-1 block rounded-lg border-l-2 border-white/60 bg-black/15 px-2 py-1 text-xs opacity-90">
                            <b>{nameFor(m.reply.from)}</b>
                            <br />
                            {m.reply.text}
                          </span>
                        )}
                        {m.text}
                      </>
                    )}
                  </button>
                  <div className={`muted mt-0.5 flex gap-2 text-[11px] ${mine ? 'justify-end' : ''}`}>
                    <span>{hm(m.createdAt)}</span>
                    {mine && lastMine?.id === m.id && data.partnerRead >= m.id && <span>Seen ✓</span>}
                  </div>
                  {picked === m.id && (
                    <div className={`mt-1 flex gap-1.5 ${mine ? 'justify-end' : ''}`}>
                      <button className="chip" onClick={() => { setReplyTo(m); setPicked(null); input.current?.focus(); }}>↩︎ Reply</button>
                      {mine && <button className="chip" onClick={() => del(m)}>🗑 Delete</button>}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {replyTo && (
        <div className="glass mb-2 flex items-center gap-2 px-3 py-2 text-xs">
          <div className="min-w-0 flex-1 truncate">↩︎ Replying to <b>{nameFor(replyTo.from)}</b>: {replyTo.text}</div>
          <button className="chip" onClick={() => setReplyTo(null)}>✕</button>
        </div>
      )}
      {emoji && (
        <div className="glass mb-2 grid grid-cols-8 gap-1 p-2 text-2xl">
          {EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              className="rounded-lg py-1 hover:bg-white/15"
              onClick={() => {
                setText((t) => t + e);
                input.current?.focus();
              }}
            >
              {e}
            </button>
          ))}
        </div>
      )}
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <button type="button" className="btn btn-ghost text-xl" aria-label="Emoji" onClick={() => setEmoji((v) => !v)}>😊</button>
        <textarea
          ref={input}
          className="input !mt-0 max-h-32 flex-1 resize-none"
          rows={1}
          maxLength={1000}
          placeholder="Message…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(hover: hover)').matches) {
              e.preventDefault();
              send();
            }
          }}
        />
        <button className="btn" disabled={!text.trim() || busy}>Send</button>
      </form>
      </div>
    </div>
  );
}
