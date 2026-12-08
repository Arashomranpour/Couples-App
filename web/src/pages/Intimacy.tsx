import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMsg } from '../lib/api';
import { useLoad } from '../lib/hooks';
import { useApp } from '../lib/store';
import { ABOUT_KAMA_SUTRA, BEFORE_YOU_BEGIN, COMFORT_TIPS, CONVERSATION_STARTERS, ENTRIES, GROUPS, type Entry } from '../lib/intimacy';
import { Empty, ErrorNote, PageHeader, Spinner } from '../components/ui';

type Vote = { slug: string; mine: string; both: boolean };
const STATUS = [
  { k: 'want', label: '💗 Want to try' },
  { k: 'tried', label: '✅ Tried' },
  { k: 'fav', label: '⭐ Favourite' },
  { k: 'skip', label: '🚫 Not for me' },
] as const;

export default function Intimacy() {
  const { s, other } = useApp();
  const [tab, setTab] = useState<'guide' | 'matches' | 'talk'>('guide');
  const [group, setGroup] = useState<Entry['group'] | 'all'>('all');
  const [err, setErr] = useState('');
  const votes = useLoad(() => api.get<{ items: Vote[] }>('/intimacy'), []);

  if (!s.intimacyEnabled)
    return (
      <Empty emoji="🔒" text="This section is switched off. Both of you can turn it on in Settings." />
    );
  if (votes.loading) return <Spinner />;

  const V = new Map((votes.data?.items ?? []).map((v) => [v.slug, v]));
  const set = async (slug: string, status: string) => {
    setErr('');
    try {
      await api.put(`/intimacy/${slug}`, { status });
      await votes.reload();
    } catch (e) {
      setErr(errMsg(e));
    }
  };

  const shown = ENTRIES.filter((e) => group === 'all' || e.group === group);
  const matches = ENTRIES.filter((e) => V.get(e.slug)?.both);

  return (
    <>
      <PageHeader title="Intimacy" sub="18+ · private to the two of you" />
      <div className="mb-3 flex gap-2">
        <button className={`chip ${tab === 'guide' ? 'on' : ''}`} onClick={() => setTab('guide')}>Guide</button>
        <button className={`chip ${tab === 'matches' ? 'on' : ''}`} onClick={() => setTab('matches')}>💞 Our matches {matches.length > 0 && `(${matches.length})`}</button>
        <button className={`chip ${tab === 'talk' ? 'on' : ''}`} onClick={() => setTab('talk')}>Talk first</button>
      </div>
      <ErrorNote msg={err} />

      {tab === 'guide' && (
        <>
          <div className="glass mb-3 p-4 text-sm">
            The Kama Sutra is an ancient text about love, closeness and connection, much more than positions. This is a gentle, tasteful take on it.
            Mark what you like <b>privately</b>. {other?.displayName ?? 'Your partner'} only sees an item when you <b>both</b> want it.
          </div>
          <div className="mb-3 flex flex-wrap gap-2">
            <button className={`chip ${group === 'all' ? 'on' : ''}`} onClick={() => setGroup('all')}>All</button>
            {(Object.keys(GROUPS) as Entry['group'][]).map((g) => (
              <button key={g} className={`chip ${group === g ? 'on' : ''}`} onClick={() => setGroup(g)}>{GROUPS[g].emoji} {GROUPS[g].title}</button>
            ))}
          </div>
          {group !== 'all' && <p className="muted mb-3 text-sm">{GROUPS[group].intro}</p>}
          <div className="space-y-3">
            {shown.map((e) => {
              const mine = V.get(e.slug)?.mine ?? '';
              return (
                <div key={e.slug} className="glass p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold">{GROUPS[e.group].emoji} {e.name}</div>
                      {e.origin && <div className="muted text-xs italic">{e.origin}</div>}
                    </div>
                    <span className="chip">{e.level}</span>
                  </div>
                  <p className="mt-2 text-sm">{e.blurb}</p>
                  <p className="muted mt-1 text-sm">💡 {e.tip}</p>
                  {V.get(e.slug)?.both && <div className="mt-2 text-sm font-semibold">💞 You both want this</div>}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {STATUS.map((st) => (
                      <button key={st.k} className={`chip ${mine === st.k ? 'on' : ''}`} onClick={() => set(e.slug, mine === st.k ? '' : st.k)}>{st.label}</button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {tab === 'matches' &&
        (matches.length === 0 ? (
          <Empty emoji="💞" text="No matches yet. Mark what you would love to try, and ask your partner to do the same." />
        ) : (
          <div className="space-y-3">
            {matches.map((e) => (
              <div key={e.slug} className="glass p-4">
                <div className="font-semibold">{GROUPS[e.group].emoji} {e.name}</div>
                <p className="mt-1 text-sm">{e.blurb}</p>
                <p className="muted mt-1 text-sm">💡 {e.tip}</p>
              </div>
            ))}
          </div>
        ))}

      {tab === 'talk' && (
        <div className="space-y-4">
          <div className="glass p-4">
            <div className="h2 mb-2">Before you begin</div>
            <ul className="list-disc space-y-1.5 pl-5 text-sm">{BEFORE_YOU_BEGIN.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
          <div className="glass p-4">
            <div className="h2 mb-2">About the Kama Sutra</div>
            <ul className="list-disc space-y-1.5 pl-5 text-sm">{ABOUT_KAMA_SUTRA.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
          <div className="glass p-4">
            <div className="h2 mb-2">Comfort & care</div>
            <ul className="list-disc space-y-1.5 pl-5 text-sm">{COMFORT_TIPS.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
          <div className="glass p-4">
            <div className="h2 mb-2">Conversation starters</div>
            <ul className="list-disc space-y-1.5 pl-5 text-sm">{CONVERSATION_STARTERS.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        </div>
      )}
      <p className="muted mt-6 text-center text-xs">
        For adults only. <Link to="/settings" className="underline">Turn this section off in Settings.</Link>
      </p>
    </>
  );
}
