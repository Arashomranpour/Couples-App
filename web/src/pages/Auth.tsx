import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, errMsg } from '../lib/api';
import { solvePow, type Pow } from '../lib/pow';
import { ErrorNote } from '../components/ui';

type Mode = 'login' | 'create' | 'join';

export default function Auth({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<Mode>('login');
  const [f, setF] = useState({ username: '', displayName: '', password: '', spaceName: '', code: '', website: '' });
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  // Solve the anti-bot puzzle in the background while the person fills in the form.
  const pow = useRef<Promise<Pow> | null>(null);
  const prepare = () => {
    pow.current = solvePow();
    pow.current.catch(() => {});
  };
  useEffect(() => {
    if (mode !== 'login') prepare();
  }, [mode]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr('');
    if (mode !== 'login' && !agree) return setErr('Please confirm you are 18 or older and accept the Terms and Privacy Policy.');
    setBusy(true);
    try {
      if (mode === 'login') await api.post('/auth/login', { username: f.username, password: f.password });
      else {
        const p = await (pow.current ?? solvePow());
        const common = { username: f.username, displayName: f.displayName, password: f.password, agree: true, website: f.website, pow: p };
        if (mode === 'create') await api.post('/auth/signup', { ...common, spaceName: f.spaceName });
        else await api.post('/auth/join', { ...common, code: f.code });
      }
      onDone();
    } catch (e) {
      setErr(errMsg(e));
      if (mode !== 'login') prepare(); // each puzzle can only be used once
    } finally {
      setBusy(false);
    }
  }

  const tab = (m: Mode, label: string) => (
    <button type="button" className={`chip flex-1 justify-center py-2 ${mode === m ? 'on' : ''}`} onClick={() => { setMode(m); setErr(''); }}>
      {label}
    </button>
  );

  return (
    <div className="safe-t grid min-h-screen place-items-center p-4">
      <form onSubmit={submit} className="glass w-full max-w-sm p-6">
        <div className="mb-1 text-center text-5xl">💗</div>
        <h1 className="mb-1 text-center text-2xl font-bold">Our Space</h1>
        <p className="muted mb-4 text-center text-sm">A private little world for two.</p>

        <div className="mb-3 flex gap-2">
          {tab('login', 'Sign in')}
          {tab('create', 'New space')}
          {tab('join', 'Join')}
        </div>

        {mode === 'join' && (
          <>
            <label className="label">Invite code from your partner</label>
            <input className="input tracking-widest uppercase" value={f.code} onChange={set('code')} placeholder="ABCD2345" autoCapitalize="characters" required />
          </>
        )}
        {mode !== 'login' && (
          <>
            <label className="label">Your name</label>
            <input className="input" value={f.displayName} onChange={set('displayName')} placeholder="Arash" required maxLength={40} />
          </>
        )}
        <label className="label">Username</label>
        <input className="input" value={f.username} onChange={set('username')} autoCapitalize="none" autoCorrect="off" autoComplete="username" required />
        <label className="label">Password{mode !== 'login' && ' (at least 8 characters)'}</label>
        <input className="input" type="password" value={f.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required />
        {mode === 'create' && (
          <>
            <label className="label">What should the app call you two? (optional)</label>
            <input className="input" value={f.spaceName} onChange={set('spaceName')} placeholder="Honey" maxLength={40} />
          </>
        )}

        {mode !== 'login' && (
          <>
            {/* Honeypot: invisible to people, tempting to bots. */}
            <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, overflow: 'hidden' }}>
              <label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} /></label>
            </div>
            <label className="mt-4 flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>
                I am 18 or older and I accept the <Link to="/terms" target="_blank" className="underline">Terms</Link> and{' '}
                <Link to="/privacy" target="_blank" className="underline">Privacy Policy</Link>.
              </span>
            </label>
          </>
        )}

        <ErrorNote msg={err} />
        <button className="btn mt-5 w-full" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : mode === 'create' ? 'Create our space' : 'Join our space'}
        </button>
        {mode === 'create' && <p className="muted mt-3 text-center text-xs">You’ll get a code to invite your partner. Only the two of you can ever see what’s inside.</p>}
        <p className="muted mt-3 text-center text-xs">
          <Link to="/terms" className="underline">Terms</Link> · <Link to="/privacy" className="underline">Privacy</Link>
        </p>
      </form>
    </div>
  );
}
