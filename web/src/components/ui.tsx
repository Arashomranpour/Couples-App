import { useEffect, type ReactNode } from 'react';

export function Modal({ title, onClose, children, wide }: { title?: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', h);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`sheet safe-b flex max-h-[92vh] w-full flex-col rounded-t-3xl sm:rounded-3xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}>
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <div className="h2">{title}</div>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="overflow-y-auto px-5 pb-5">{children}</div>
      </div>
    </div>
  );
}

export function Spinner() {
  return <div className="muted py-10 text-center">Loading…</div>;
}

export function ErrorNote({ msg }: { msg: string }) {
  return msg ? <div className="my-2 rounded-xl bg-red-500/25 px-3 py-2 text-sm">{msg}</div> : null;
}

export function Empty({ emoji, text }: { emoji: string; text: string }) {
  return (
    <div className="muted py-10 text-center">
      <div className="mb-2 text-4xl">{emoji}</div>
      {text}
    </div>
  );
}

export function PageHeader({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div>
        <div className="h1">{title}</div>
        {sub && <div className="muted text-sm">{sub}</div>}
      </div>
      {right}
    </div>
  );
}

const QUICK = ['🎉', '❤️', '✈️', '🍽️', '🎂', '🏆', '🎬', '🌅', '💍', '🎁'];
export function EmojiRow({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {QUICK.map((e) => (
        <button key={e} type="button" className={`chip ${value === e ? 'on' : ''}`} onClick={() => onChange(value === e ? '' : e)}>
          {e}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-2">
      <span>
        <span className="block">{label}</span>
        {hint && <span className="muted block text-sm">{hint}</span>}
      </span>
      <input type="checkbox" className="h-6 w-6 shrink-0" style={{ accentColor: 'var(--accent)' }} checked={on} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}
