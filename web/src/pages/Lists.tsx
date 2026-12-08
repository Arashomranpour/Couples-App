import { useEffect, useState } from 'react';
import { api, errMsg } from '../lib/api';
import { useLoad } from '../lib/hooks';
import type { ListT, Note } from '../lib/types';
import { Empty, ErrorNote, PageHeader, Spinner } from '../components/ui';

export default function Lists() {
  const { data, loading, reload } = useLoad(() => api.get<{ lists: ListT[]; notes: Note[] }>('/lists'), []);
  const [sel, setSel] = useState('');
  const [text, setText] = useState('');
  const [newList, setNewList] = useState('');
  const [adding, setAdding] = useState(false);
  const [editId, setEditId] = useState('');
  const [editText, setEditText] = useState('');
  const [err, setErr] = useState('');

  const lists = data?.lists ?? [];
  const notes = data?.notes ?? [];

  useEffect(() => {
    if (!loading && data && lists.length === 0) {
      api.post('/lists', { name: 'Our list' }).then(reload).catch((e) => setErr(errMsg(e)));
    }
  }, [loading]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (lists.length && !lists.some((l) => l.id === sel)) setSel(lists[0].id);
  }, [lists, sel]);

  const run = async (fn: () => Promise<unknown>) => {
    setErr('');
    try {
      await fn();
      await reload();
    } catch (e) {
      setErr(errMsg(e));
    }
  };

  const cur = lists.find((l) => l.id === sel);
  const items = notes.filter((n) => n.listId === sel).sort((a, b) => Number(a.done) - Number(b.done) || a.createdAt.localeCompare(b.createdAt));

  if (loading) return <Spinner />;

  return (
    <>
      <PageHeader title="Lists" sub="Things to do, watch, buy or dream about" />
      <ErrorNote msg={err} />
      <div className="mb-3 flex flex-wrap gap-2">
        {lists.map((l) => (
          <button key={l.id} className={`chip ${l.id === sel ? 'on' : ''}`} onClick={() => setSel(l.id)}>{l.name}</button>
        ))}
        {adding ? (
          <form
            className="flex gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newList.trim()) return;
              run(async () => {
                const l = await api.post<ListT>('/lists', { name: newList });
                setSel(l.id);
                setNewList('');
                setAdding(false);
              });
            }}
          >
            <input className="input !w-40 !py-1" autoFocus value={newList} onChange={(e) => setNewList(e.target.value)} placeholder="List name" maxLength={40} />
            <button className="btn btn-sm">Add</button>
          </form>
        ) : (
          <button className="chip" onClick={() => setAdding(true)}>＋ New list</button>
        )}
      </div>

      {cur && (
        <div className="glass p-4">
          <form
            className="mb-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!text.trim()) return;
              run(async () => {
                await api.post(`/lists/${sel}/notes`, { text });
                setText('');
              });
            }}
          >
            <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add something…" maxLength={500} />
            <button className="btn">Add</button>
          </form>

          {items.length === 0 && <Empty emoji="📝" text="Nothing here yet." />}
          <div className="space-y-1">
            {items.map((n) => (
              <div key={n.id} className="flex items-center gap-3 rounded-2xl px-2 py-2 hover:bg-white/10">
                <input type="checkbox" className="h-5 w-5 shrink-0" style={{ accentColor: 'var(--accent)' }} checked={n.done} onChange={() => run(() => api.put(`/lists/${sel}/notes/${n.id}`, { done: !n.done }))} />
                {editId === n.id ? (
                  <form
                    className="flex flex-1 gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      run(async () => {
                        await api.put(`/lists/${sel}/notes/${n.id}`, { text: editText });
                        setEditId('');
                      });
                    }}
                  >
                    <input className="input !py-1" autoFocus value={editText} onChange={(e) => setEditText(e.target.value)} maxLength={500} />
                    <button className="btn btn-sm">Save</button>
                  </form>
                ) : (
                  <>
                    <span className={`flex-1 break-words ${n.done ? 'muted line-through' : ''}`}>{n.text}</span>
                    <button className="btn btn-ghost btn-sm" onClick={() => { setEditId(n.id); setEditText(n.text); }} aria-label="Edit">✎</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => run(() => api.del(`/lists/${sel}/notes/${n.id}`))} aria-label="Delete">🗑</button>
                  </>
                )}
              </div>
            ))}
          </div>

          <div className="mt-4 flex gap-2 border-t border-white/15 pt-3">
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                const name = prompt('Rename list', cur.name);
                if (name?.trim()) run(() => api.put(`/lists/${cur.id}`, { name }));
              }}
            >
              Rename list
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                if (confirm(`Delete “${cur.name}” and everything in it?`)) run(() => api.del(`/lists/${cur.id}`));
              }}
            >
              Delete list
            </button>
          </div>
        </div>
      )}
    </>
  );
}
