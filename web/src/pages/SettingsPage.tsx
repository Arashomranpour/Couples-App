import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMsg } from '../lib/api';
import { useApp } from '../lib/store';
import { applyTheme, cacheTheme, PRESETS } from '../lib/theme';
import { uploadBackground } from '../lib/image';
import { fmtDate } from '../lib/dates';
import type { Theme } from '../lib/types';
import { ErrorNote, PageHeader, Toggle } from '../components/ui';
import NotifyToggle from '../components/NotifyToggle';
import { usePresence } from '../lib/presence';

export default function SettingsPage() {
  const { s, reload, logout } = useApp();
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const flash = (m: string) => {
    setMsg(m);
    setErr('');
    setTimeout(() => setMsg(''), 2500);
  };
  const run = async (fn: () => Promise<unknown>, ok = 'Saved ✓') => {
    setErr('');
    try {
      await fn();
      await reload();
      flash(ok);
    } catch (e) {
      setErr(errMsg(e));
    }
  };

  return (
    <>
      <PageHeader title="Settings" />
      <ErrorNote msg={err} />
      {msg && <div className="sticky top-2 z-20 mb-3 rounded-xl bg-emerald-500/80 px-3 py-2 text-center text-sm">{msg}</div>}
      <div className="space-y-4">
        <Us />
        <ThemeEditor onError={setErr} onSaved={() => flash('Look saved ✓')} />
        <div className="glass p-4">
          <div className="h2 mb-1">Notifications</div>
          <NotifyToggle />
        </div>
        <Privacy run={run} />
        <Invite run={run} />
        <Account onError={setErr} flash={flash} />
        <Storage />
        <div className="glass p-4">
          <div className="h2 mb-2">Your data</div>
          <p className="muted mb-3 text-sm">Download everything you have written as a file you can keep. Photos stay in your space.</p>
          <a className="btn btn-ghost" href="/api/export" download>⬇️ Download backup</a>
        </div>
        <button className="btn btn-ghost w-full" onClick={logout}>Sign out</button>
        <DeleteSpace onError={setErr} />
      </div>
      <p className="muted mt-6 text-center text-xs"><Link to="/terms" className="underline">Terms</Link> · <Link to="/privacy" className="underline">Privacy</Link></p>
      <p className="muted mt-2 text-center text-xs">Our Space · your plan: {s.couple.plan === 'trial' ? `free trial until ${fmtDate(s.couple.trialEndsAt.slice(0, 10))}` : s.couple.plan}</p>
    </>
  );
}

const mb = (n: number) => (n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : `${Math.round(n / 1024 ** 2)} MB`);

function Storage() {
  const { s } = useApp();
  const { used, limit, photos } = s.storage;
  const pct = Math.min(100, Math.round((used / limit) * 100));
  return (
    <div className="glass p-4">
      <div className="h2 mb-1">Photo storage</div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15">
        <div className={`h-full ${pct >= 90 ? 'bg-red-400' : 'bg-white/80'}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="muted mt-2 text-sm">{mb(used)} of {mb(limit)} used · {photos} photo{photos === 1 ? '' : 's'}</p>
      {pct >= 90 && <p className="mt-1 text-sm text-red-300">Almost full. Delete some photos to make room.</p>}
    </div>
  );
}

function Us() {
  const { s, reload } = useApp();
  const [title, setTitle] = useState(s.title);
  const [start, setStart] = useState(s.startDate ?? '');
  const [bd, setBd] = useState<Record<string, string>>(s.birthdays ?? {});
  const [err, setErr] = useState('');
  const [ok, setOk] = useState(false);
  async function save() {
    setErr('');
    try {
      await api.put('/settings', { title, startDate: start, birthdays: bd });
      await reload();
      setOk(true);
      setTimeout(() => setOk(false), 2000);
    } catch (e) {
      setErr(errMsg(e));
    }
  }
  return (
    <div className="glass p-4">
      <div className="h2 mb-1">About us</div>
      <ErrorNote msg={err} />
      <label className="label">What we call our space</label>
      <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Honey" maxLength={40} />
      <label className="label">The day we got together</label>
      <input className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
      {s.users.map((u) => (
        <div key={u.username}>
          <label className="label">{u.username === s.me.username ? 'My birthday' : `${u.displayName}'s birthday`}</label>
          <input className="input" type="date" value={bd[u.username] ?? ''} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setBd({ ...bd, [u.username]: e.target.value })} />
        </div>
      ))}
      <p className="muted mt-2 text-xs">Each of you gets a reminder 1 week before your partner's birthday, and again on the day.</p>
      <button className="btn mt-3" onClick={save}>{ok ? 'Saved ✓' : 'Save'}</button>
    </div>
  );
}

function ThemeEditor({ onError, onSaved }: { onError: (m: string) => void; onSaved: () => void }) {
  const { s, reload } = useApp();
  const [t, setT] = useState<Theme>(s.theme);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const update = (p: Partial<Theme>) => {
    const n = { ...t, ...p };
    setT(n);
    applyTheme(n);
  };
  const setColor = (i: number, v: string) => update({ colors: t.colors.map((c, j) => (j === i ? v : c)) });

  async function save() {
    setBusy(true);
    try {
      await api.put('/settings', { theme: { mode: t.mode, colors: t.colors, angle: t.angle, accent: t.accent, dim: t.dim, blur: t.blur, bgKey: t.bgKey ?? null } });
      cacheTheme(t);
      await reload();
      onSaved();
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }
  async function pickBg(f?: File) {
    if (!f) return;
    setBusy(true);
    try {
      const key = await uploadBackground(f);
      update({ bgKey: key, bgUrl: `/api/media/bg/${key}.jpg` });
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(false);
      if (file.current) file.current.value = '';
    }
  }

  return (
    <div className="glass p-4">
      <div className="h2 mb-1">Look and feel</div>
      <p className="muted mb-3 text-sm">Changes preview instantly. Save to keep them for both of you.</p>

      <div className="mb-3 flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button key={p.name} className="chip" onClick={() => update({ colors: p.colors, accent: p.accent, mode: p.mode })}>
            <span className="inline-block h-3 w-3 rounded-full" style={{ background: `linear-gradient(135deg, ${p.colors.join(',')})` }} />
            {p.name}
          </button>
        ))}
      </div>

      <label className="label">Gradient colours</label>
      <div className="flex items-center gap-2">
        {t.colors.map((c, i) => <input key={i} type="color" value={c} onChange={(e) => setColor(i, e.target.value)} />)}
        {t.colors.length < 3 && <button className="chip" onClick={() => update({ colors: [...t.colors, '#5b6bd6'] })}>＋</button>}
        {t.colors.length > 2 && <button className="chip" onClick={() => update({ colors: t.colors.slice(0, -1) })}>－</button>}
        <span className="ml-auto muted text-sm">Accent</span>
        <input type="color" value={t.accent} onChange={(e) => update({ accent: e.target.value })} />
      </div>

      <label className="label">Angle · {t.angle}°</label>
      <input type="range" min={0} max={360} value={t.angle} onChange={(e) => update({ angle: Number(e.target.value) })} />

      <label className="label">Mode</label>
      <div className="flex gap-2">
        <button className={`chip ${t.mode === 'dark' ? 'on' : ''}`} onClick={() => update({ mode: 'dark' })}>🌙 Dark</button>
        <button className={`chip ${t.mode === 'light' ? 'on' : ''}`} onClick={() => update({ mode: 'light' })}>☀️ Light</button>
      </div>

      <label className="label">Background photo</label>
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => pickBg(e.target.files?.[0])} />
      <div className="flex gap-2">
        <button className="btn btn-ghost" disabled={busy} onClick={() => file.current?.click()}>🖼️ {t.bgUrl ? 'Change photo' : 'Choose a photo'}</button>
        {t.bgUrl && <button className="btn btn-ghost" onClick={() => update({ bgKey: null, bgUrl: null })}>Remove</button>}
      </div>
      {t.bgUrl && (
        <>
          <label className="label">Blur · {t.blur}px</label>
          <input type="range" min={0} max={30} value={t.blur} onChange={(e) => update({ blur: Number(e.target.value) })} />
        </>
      )}
      <label className="label">{t.mode === 'dark' ? 'Darken' : 'Lighten'} background · {t.dim}% (helps text stand out)</label>
      <input type="range" min={0} max={80} value={t.dim} onChange={(e) => update({ dim: Number(e.target.value) })} />

      <div className="mt-4 flex gap-2">
        <button className="btn flex-1" disabled={busy} onClick={save}>{busy ? 'Working…' : 'Save look'}</button>
        <button className="btn btn-ghost" onClick={() => { setT(s.theme); applyTheme(s.theme); }}>Undo</button>
      </div>
    </div>
  );
}

function Privacy({ run }: { run: (fn: () => Promise<unknown>, ok?: string) => Promise<void> }) {
  const { s } = useApp();
  const { p: presence, setShow } = usePresence();
  const owner = s.periodOwner;
  const mine = !owner || owner === s.me.username;
  return (
    <div className="glass p-4">
      <div className="h2 mb-1">Privacy</div>

      <div className="mt-2 mb-1 text-sm font-semibold">Cycle tracker</div>
      <label className="label">Who is it for?</label>
      <select className="input" disabled={!mine} value={owner} onChange={(e) => run(() => api.put('/settings', { periodOwner: e.target.value }))}>
        <option value="">Not set up</option>
        {s.users.map((u) => <option key={u.username} value={u.username}>{u.displayName}</option>)}
      </select>
      {owner && mine && <Toggle on={s.periodShared} onChange={(v) => run(() => api.put('/settings', { periodShared: v }))} label="Share with my partner" hint="Off keeps it fully private to you." />}
      {owner && !mine && <p className="muted mt-2 text-sm">Only the owner can change this.</p>}

      <div className="mt-4 text-sm font-semibold">Last seen</div>
      <Toggle
        on={presence?.me.show ?? true}
        label="Show when I was last online"
        hint="Your partner sees it, and you see theirs. If you turn it off, neither of you sees it."
        onChange={(v) => run(() => setShow(v))}
      />

      <div className="mt-4 text-sm font-semibold">Intimacy section (18+)</div>
      <Toggle
        on={s.intimacyEnabled}
        label="Show the Intimacy section"
        hint="Adults only. A gentle guide inspired by the Kama Sutra. It is on for both of you or off for both."
        onChange={(v) => {
          if (v && !confirm('This section is for adults (18+) and is shown to both of you. Turn it on?')) return;
          run(() => api.put('/settings', { intimacyEnabled: v }));
        }}
      />
    </div>
  );
}

function Invite({ run }: { run: (fn: () => Promise<unknown>, ok?: string) => Promise<void> }) {
  const { s } = useApp();
  if (s.couple.members >= 2)
    return (
      <div className="glass p-4">
        <div className="h2 mb-1">Our space</div>
        <p className="muted text-sm">{s.users.map((u) => u.displayName).join(' & ')} are both in. 💗</p>
      </div>
    );
  return (
    <div className="glass p-4">
      <div className="h2 mb-1">Invite your partner</div>
      {s.couple.invite ? (
        <div className="input mt-2 text-center text-2xl font-bold tracking-[0.25em]">{s.couple.invite}</div>
      ) : (
        <p className="muted text-sm">The last code expired.</p>
      )}
      <button className="btn btn-ghost mt-3" onClick={() => run(() => api.post('/couple/invite'), 'New code ready ✓')}>Make a new code</button>
    </div>
  );
}

function Account({ onError, flash }: { onError: (m: string) => void; flash: (m: string) => void }) {
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  async function change() {
    try {
      await api.post('/auth/password', { current: cur, next });
      setCur('');
      setNext('');
      flash('Password changed ✓');
    } catch (e) {
      onError(errMsg(e));
    }
  }
  return (
    <div className="glass p-4">
      <div className="h2 mb-1">Change my password</div>
      <label className="label">Current password</label>
      <input className="input" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} />
      <label className="label">New password (at least 8 characters)</label>
      <input className="input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
      <button className="btn mt-3" disabled={!cur || next.length < 8} onClick={change}>Change password</button>
    </div>
  );
}

function DeleteSpace({ onError }: { onError: (m: string) => void }) {
  const { logout } = useApp();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  async function del() {
    if (!confirm('This deletes everything for BOTH of you, forever: photos, notes, accounts. This cannot be undone. Continue?')) return;
    try {
      await api.del('/couple', { password: pw });
      await logout();
    } catch (e) {
      onError(errMsg(e));
    }
  }
  return (
    <div className="glass p-4">
      <div className="h2 mb-1 text-red-300">Delete our space</div>
      {!open ? (
        <button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>I want to delete everything</button>
      ) : (
        <>
          <p className="muted mb-2 text-sm">This permanently erases all photos, notes and both accounts. Download a backup first.</p>
          <input className="input" type="password" placeholder="Your password" value={pw} onChange={(e) => setPw(e.target.value)} />
          <button className="btn btn-danger mt-3" disabled={!pw} onClick={del}>Delete everything forever</button>
        </>
      )}
    </div>
  );
}
