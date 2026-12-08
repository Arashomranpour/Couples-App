import { useEffect, useState } from 'react';
import { disablePush, enablePush, pushState, type PushState } from '../lib/push';
import { errMsg } from '../lib/api';

export default function NotifyToggle({ compact = false }: { compact?: boolean }) {
  const [st, setSt] = useState<PushState | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    pushState().then(setSt).catch(() => setSt('unsupported'));
  }, []);
  if (!st) return null;
  if (compact && (st === 'on' || st === 'unsupported')) return null;

  async function toggle() {
    setErr('');
    setBusy(true);
    try {
      if (st === 'on') await disablePush();
      else await enablePush();
      setSt(await pushState());
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  const text: Record<PushState, string> = {
    unsupported: 'This browser cannot show notifications.',
    'needs-install': 'On iPhone, first tap Share, then “Add to Home Screen”, and open the app from there. Then you can turn notifications on.',
    blocked: 'Notifications are blocked for this app. Allow them in your phone or browser settings.',
    off: 'Get a notification when your partner writes to you.',
    on: 'Notifications are on for this device.',
  };
  return (
    <div className={compact ? 'glass mb-3 p-3 text-sm' : ''}>
      <p className={compact ? '' : 'muted mb-3 text-sm'}>{text[st]}</p>
      {(st === 'off' || st === 'on') && (
        <button className={`btn ${st === 'on' ? 'btn-ghost' : ''} ${compact ? 'btn-sm mt-2' : ''}`} disabled={busy} onClick={toggle}>
          {st === 'on' ? 'Turn off on this device' : '🔔 Turn on notifications'}
        </button>
      )}
      {err && <div className="mt-2 text-sm text-red-300">{err}</div>}
    </div>
  );
}
