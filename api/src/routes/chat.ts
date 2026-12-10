import { type App, body, pkOf } from '../lib/http';
import { HttpError, bad, rid, str, strip } from '../lib/util';
import { getItem, putItem, query } from '../lib/db';
import { getMembers } from '../lib/settings';
import { hit } from '../lib/auth';
import { vapid, saveSub, removeSub, hasSub, notify } from '../lib/push';

const PAGE = 80;
// Sortable by time: 9 base-36 digits of the millisecond clock, then 3 random bytes.
const newId = () => Date.now().toString(36).padStart(9, '0') + rid(3);
const ID_RE = /^[0-9a-z]{9}[0-9a-f]{6}$/;

// The open chat polls every 3 s, so anyone checking in this recently is looking at it.
const VIEWING_MS = 10_000;

const view = (m: any) =>
  m.deleted ? { id: m.id, from: m.from, createdAt: m.createdAt, deleted: true } : strip(m);

export function registerChat(app: App) {
  app.get('/chat', async (c) => {
    const pk = pkOf(c);
    const me = c.get('user');
    const before = c.req.query('before');
    if (!before) await putItem({ pk, sk: `VIEW#${me}`, at: Date.now() });
    const r = await query(pk, {
      ...(before && ID_RE.test(before) ? { from: 'MSG#', to: `MSG#${before}` } : { prefix: 'MSG#' }),
      limit: PAGE + 1,
      forward: false,
    });
    const rows = r.items.filter((i) => !before || i.id !== before);
    const more = rows.length > PAGE;
    const items = rows.slice(0, PAGE).reverse().map(view);
    const other = (await getMembers(pk)).find((m) => m.username !== me);
    const partnerRead = other ? (await getItem(pk, `READ#${other.username}`))?.at ?? '' : '';
    return c.json({ items, more, partnerRead });
  });

  // How many messages from my partner I have not seen yet (for the badge).
  app.get('/chat/status', async (c) => {
    const pk = pkOf(c);
    const me = c.get('user');
    const read = (await getItem(pk, `READ#${me}`))?.at ?? '';
    const r = await query(pk, { from: `MSG#${read}0`, to: 'MSG#~', limit: 100 });
    const unread = r.items.filter((i) => i.from !== me && !i.deleted).length;
    return c.json({ unread });
  });

  app.put('/chat/read', async (c) => {
    const b = await body(c);
    if (!ID_RE.test(String(b.at))) throw bad('Bad id');
    await putItem({ pk: pkOf(c), sk: `READ#${c.get('user')}`, at: b.at });
    return c.json({ ok: true });
  });

  // The chat was closed or the app went to the background: notify again straight away.
  app.post('/chat/away', async (c) => {
    await putItem({ pk: pkOf(c), sk: `VIEW#${c.get('user')}`, at: 0 });
    return c.json({ ok: true });
  });

  app.post('/chat', async (c) => {
    const pk = pkOf(c);
    const me = c.get('user');
    const b = await body(c);
    const text = str(b.text, 1000);
    if (!text) throw bad('Write something first');
    await hit(`chat#${me}`, 60, 60);

    let reply: { id: string; from: string; text: string } | undefined;
    if (b.replyTo) {
      if (!ID_RE.test(String(b.replyTo))) throw bad('Bad reply');
      const orig = await getItem(pk, `MSG#${b.replyTo}`);
      if (orig && !orig.deleted) reply = { id: orig.id, from: orig.from, text: String(orig.text).slice(0, 100) };
    }
    const id = newId();
    const msg = { pk, sk: `MSG#${id}`, id, from: me, text, reply, createdAt: new Date().toISOString() };
    await putItem(msg);

    const members = await getMembers(pk);
    const other = members.find((m) => m.username !== me);
    const mine = members.find((m) => m.username === me);
    const viewing = other && Date.now() - ((await getItem(pk, `VIEW#${other.username}`))?.at ?? 0) < VIEWING_MS;
    if (other && !viewing) await notify(pk, other.username, { title: mine?.displayName ?? 'Our Space', body: text.length > 120 ? text.slice(0, 117) + '…' : text, url: '/chat' });
    return c.json(view(msg));
  });

  // Delete my own message (it stays in the thread as "message deleted").
  app.delete('/chat/:id', async (c) => {
    const id = c.req.param('id');
    if (!ID_RE.test(id)) throw bad('Bad id');
    const pk = pkOf(c);
    const m = await getItem(pk, `MSG#${id}`);
    if (!m) throw new HttpError(404, 'Not found');
    if (m.from !== c.get('user')) throw new HttpError(403, 'You can only delete your own messages');
    await putItem({ pk, sk: m.sk, id: m.id, from: m.from, createdAt: m.createdAt, deleted: true });
    return c.json({ ok: true });
  });

  // ---------- push notifications ----------
  app.get('/push/key', async (c) => {
    const k = await vapid();
    return c.json({ key: k.pub, subscribed: await hasSub(pkOf(c), c.get('user')) });
  });
  app.put('/push/sub', async (c) => {
    const b = await body(c);
    if (!(await saveSub(pkOf(c), c.get('user'), b))) throw bad('Could not turn on notifications on this device');
    return c.json({ ok: true });
  });
  app.post('/push/unsub', async (c) => {
    const b = await body(c);
    if (typeof b.endpoint === 'string') await removeSub(pkOf(c), c.get('user'), b.endpoint);
    return c.json({ ok: true });
  });

  // ---------- last seen ----------
  // Each person's app checks in about once a minute while it is open. Either person can hide theirs,
  // and then neither of them sees the other's.
  const presenceFor = async (pk: string, me: string) => {
    const members = await getMembers(pk);
    const other = members.find((m) => m.username !== me);
    const mine = await getItem(pk, `SEEN#${me}`);
    const show = mine?.show !== false;
    if (!other) return { me: { show }, other: null };
    const theirs = await getItem(pk, `SEEN#${other.username}`);
    const hidden = !show || theirs?.show === false;
    const at: string | null = hidden ? null : theirs?.at ?? null;
    const online = !!at && Date.now() - Date.parse(at) < 90_000;
    return { me: { show }, other: { name: other.displayName, hidden, at, online } };
  };
  app.get('/presence', async (c) => c.json(await presenceFor(pkOf(c), c.get('user'))));
  app.put('/presence', async (c) => {
    const pk = pkOf(c);
    const me = c.get('user');
    const b = await body(c);
    const cur = await getItem(pk, `SEEN#${me}`);
    const show = 'show' in b ? !!b.show : cur?.show !== false;
    await putItem({ pk, sk: `SEEN#${me}`, at: new Date().toISOString(), show });
    return c.json(await presenceFor(pk, me));
  });

  // ---------- "missing you" ----------
  app.get('/miss', async (c) => {
    const pk = pkOf(c);
    const me = c.get('user');
    const other = (await getMembers(pk)).find((m) => m.username !== me);
    const theirs = other ? await getItem(pk, `MISS#${other.username}`) : undefined;
    return c.json({ from: theirs ? { name: other!.displayName, at: theirs.at } : null });
  });
  app.post('/miss', async (c) => {
    const pk = pkOf(c);
    const me = c.get('user');
    const members = await getMembers(pk);
    const other = members.find((m) => m.username !== me);
    if (!other) throw bad('Your partner has not joined yet');
    await hit(`miss#${me}`, 20, 3600);
    await putItem({ pk, sk: `MISS#${me}`, at: new Date().toISOString() });
    const name = members.find((m) => m.username === me)?.displayName ?? 'Your partner';
    await notify(pk, other.username, { title: `${name} 💗`, body: `${name} is thinking of you`, url: '/' });
    return c.json({ ok: true });
  });

  // ---------- good morning / good night ----------
  // Each person can send one good morning and one good night per day (day = their local date,
  // night hours after midnight still count for the evening before).
  const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
  const dayOk = (d: string) => DAY_RE.test(d) && Math.abs(Date.parse(d) - Date.now()) < 3 * 86400000;
  app.get('/greet', async (c) => {
    const day = String(c.req.query('day') ?? '');
    if (!dayOk(day)) throw bad('Bad day');
    const pk = pkOf(c);
    const me = c.get('user');
    const [morning, night] = await Promise.all([getItem(pk, `GREET#${me}#${day}#morning`), getItem(pk, `GREET#${me}#${day}#night`)]);
    return c.json({ morning: !!morning, night: !!night });
  });
  app.post('/greet', async (c) => {
    const pk = pkOf(c);
    const me = c.get('user');
    const b = await body(c);
    const kind = b.kind === 'night' ? 'night' : b.kind === 'morning' ? 'morning' : '';
    const day = String(b.day ?? '');
    if (!kind || !dayOk(day)) throw bad('Bad greeting');
    const members = await getMembers(pk);
    const other = members.find((m) => m.username !== me);
    if (!other) throw bad('Your partner has not joined yet');
    const sk = `GREET#${me}#${day}#${kind}`;
    if (await getItem(pk, sk)) return c.json({ ok: true, already: true });
    await hit(`greet#${me}`, 10, 3600);
    await putItem({ pk, sk, at: new Date().toISOString() });
    const name = members.find((m) => m.username === me)?.displayName ?? 'Your partner';
    await notify(pk, other.username, kind === 'morning'
      ? { title: `${name} ☀️`, body: 'Good morning ☀️', url: '/' }
      : { title: `${name} 🌙`, body: 'Good night 🌙', url: '/' });
    return c.json({ ok: true });
  });
}
