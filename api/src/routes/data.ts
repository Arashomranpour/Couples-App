import { type App, type Ctx, body, pkOf } from '../lib/http';
import { HttpError, bad, isDate, isMonth, rid, str, strip, todayIn } from '../lib/util';
import { getItem, putItem, delItem, query } from '../lib/db';
import { getSettings, getMembers } from '../lib/settings';

const now = () => new Date().toISOString();
const idOk = (s: string) => /^[\w-]{1,40}$/.test(s);

/** Generic list/create/update/delete for simple records stored as `<PREFIX>#...`. */
function crud(app: App, route: string, prefix: string, clean: (b: any) => Record<string, any>, dateKeyed = false) {
  const skFor = (id: string) => {
    if (!dateKeyed) return idOk(id) ? `${prefix}#${id}` : null;
    const m = /^(\d{4}-\d{2}-\d{2})_([a-f0-9]{8})$/.exec(id);
    return m ? `${prefix}#${m[1]}#${m[2]}` : null;
  };

  app.get(`/${route}`, async (c) => {
    const month = c.req.query('month');
    const r =
      dateKeyed && isMonth(month)
        ? await query(pkOf(c), { from: `${prefix}#${month}-00`, to: `${prefix}#${month}-99~`, all: true })
        : await query(pkOf(c), { prefix: `${prefix}#`, all: true });
    return c.json({ items: r.items.map(strip) });
  });

  app.post(`/${route}`, async (c) => {
    const data = clean(await body(c));
    const rand = dateKeyed ? rid(4) : rid(5);
    const id = dateKeyed ? `${data.date}_${rand}` : rand;
    const item = { pk: pkOf(c), sk: skFor(id)!, id, ...data, by: c.get('user'), createdAt: now() };
    await putItem(item);
    return c.json(strip(item));
  });

  app.put(`/${route}/:id`, async (c) => {
    const sk = skFor(c.req.param('id'));
    if (!sk) throw bad('Bad id');
    const old = await getItem(pkOf(c), sk);
    if (!old) throw new HttpError(404, 'Not found');
    const data = clean({ ...strip(old), ...(await body(c)) });
    if (dateKeyed) data.date = old.date;
    const item = { ...old, ...data };
    await putItem(item);
    return c.json(strip(item));
  });

  app.delete(`/${route}/:id`, async (c) => {
    const sk = skFor(c.req.param('id'));
    if (!sk) throw bad('Bad id');
    await delItem(pkOf(c), sk);
    return c.json({ ok: true });
  });
}

const needTitle = (b: any, max = 80) => {
  const t = str(b.title, max);
  if (!t) throw bad('Please enter a title');
  return t;
};
const needDate = (b: any) => {
  if (!isDate(b.date)) throw bad('Please pick a date');
  return b.date as string;
};

// ---------- period access ----------
async function periodGate(c: Ctx) {
  const s = await getSettings(pkOf(c));
  if (s.periodOwner && s.periodOwner !== c.get('user') && !s.periodShared) {
    throw new HttpError(403, 'This is private');
  }
  return s;
}

// ---------- love notes ----------
async function otherMember(c: Ctx) {
  const members = await getMembers(pkOf(c));
  return members.find((m) => m.username !== c.get('user'));
}

function loveView(it: any, me: string, today: string) {
  const { pk, sk, body: text, ...rest } = it;
  if (it.from === me) return { ...rest, body: text, locked: false, mine: true };
  const locked = it.openWhen ? !it.openedAt : !!it.unlockDate && it.unlockDate > today;
  return { ...rest, body: locked ? undefined : text, locked, unread: !locked && !it.openedAt, mine: false };
}

export function registerData(app: App) {
  crud(app, 'events', 'EVENT', (b) => ({
    title: needTitle(b),
    date: needDate(b),
    emoji: str(b.emoji, 8),
    countdown: !!b.countdown,
    yearly: !!b.yearly,
    type: ['birthday', 'anniversary'].includes(b.type) ? b.type : '',
    remind: !!b.remind,
  }));

  crud(
    app,
    'achievements',
    'ACH',
    (b) => ({ title: needTitle(b, 120), date: needDate(b), emoji: str(b.emoji, 8), note: str(b.note, 300) }),
    true,
  );

  crud(app, 'places', 'PLACE', (b) => {
    const lat = Number(b.lat);
    const lng = Number(b.lng);
    if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180)) throw bad('Bad location');
    return {
      title: needTitle(b, 80),
      lat,
      lng,
      date: isDate(b.date) ? b.date : '',
      note: str(b.note, 500),
      emoji: str(b.emoji, 8),
    };
  });

  // ---------- lists and notes ----------
  app.get('/lists', async (c) => {
    const pk = pkOf(c);
    const lists = (await query(pk, { prefix: 'LIST#', all: true })).items.map(strip);
    const notes = (await query(pk, { prefix: 'NOTE#', all: true })).items.map(strip);
    return c.json({ lists, notes });
  });
  app.post('/lists', async (c) => {
    const name = str((await body(c)).name, 40);
    if (!name) throw bad('Please enter a name');
    const id = rid(5);
    const item = { pk: pkOf(c), sk: `LIST#${id}`, id, name, createdAt: now() };
    await putItem(item);
    return c.json(strip(item));
  });
  app.put('/lists/:id', async (c) => {
    const id = c.req.param('id');
    if (!idOk(id)) throw bad();
    const old = await getItem(pkOf(c), `LIST#${id}`);
    if (!old) throw new HttpError(404, 'Not found');
    const name = str((await body(c)).name, 40);
    if (!name) throw bad('Please enter a name');
    await putItem({ ...old, name });
    return c.json({ ok: true });
  });
  app.delete('/lists/:id', async (c) => {
    const id = c.req.param('id');
    if (!idOk(id)) throw bad();
    const pk = pkOf(c);
    const notes = await query(pk, { prefix: `NOTE#${id}#`, all: true });
    for (const n of notes.items) await delItem(pk, n.sk);
    await delItem(pk, `LIST#${id}`);
    return c.json({ ok: true });
  });
  app.post('/lists/:id/notes', async (c) => {
    const listId = c.req.param('id');
    if (!idOk(listId)) throw bad();
    const pk = pkOf(c);
    if (!(await getItem(pk, `LIST#${listId}`))) throw new HttpError(404, 'List not found');
    const text = str((await body(c)).text, 500);
    if (!text) throw bad('Write something first');
    const id = rid(5);
    const item = { pk, sk: `NOTE#${listId}#${id}`, id, listId, text, done: false, by: c.get('user'), createdAt: now() };
    await putItem(item);
    return c.json(strip(item));
  });
  app.put('/lists/:id/notes/:nid', async (c) => {
    const { id, nid } = c.req.param();
    if (!idOk(id) || !idOk(nid)) throw bad();
    const old = await getItem(pkOf(c), `NOTE#${id}#${nid}`);
    if (!old) throw new HttpError(404, 'Not found');
    const b = await body(c);
    const next = { ...old };
    if ('text' in b) next.text = str(b.text, 500) || old.text;
    if ('done' in b) next.done = !!b.done;
    await putItem(next);
    return c.json(strip(next));
  });
  app.delete('/lists/:id/notes/:nid', async (c) => {
    const { id, nid } = c.req.param();
    if (!idOk(id) || !idOk(nid)) throw bad();
    await delItem(pkOf(c), `NOTE#${id}#${nid}`);
    return c.json({ ok: true });
  });

  // ---------- period tracker ----------
  app.get('/period', async (c) => {
    const s = await periodGate(c);
    const r = await query(pkOf(c), { prefix: 'PERIOD#', all: true });
    return c.json({ owner: s.periodOwner, shared: s.periodShared, items: r.items.map((i) => ({ start: i.start, end: i.end })) });
  });
  app.put('/period/:start', async (c) => {
    await periodGate(c);
    const start = c.req.param('start');
    if (!isDate(start)) throw bad('Bad date');
    const b = await body(c);
    const end = isDate(b.end) && b.end >= start ? b.end : undefined;
    await putItem({ pk: pkOf(c), sk: `PERIOD#${start}`, start, end });
    return c.json({ start, end });
  });
  app.delete('/period/:start', async (c) => {
    await periodGate(c);
    const start = c.req.param('start');
    if (!isDate(start)) throw bad('Bad date');
    await delItem(pkOf(c), `PERIOD#${start}`);
    return c.json({ ok: true });
  });

  // ---------- love notes ----------
  app.get('/love', async (c) => {
    const pk = pkOf(c);
    const s = await getSettings(pk);
    const today = todayIn(s.timezone);
    const r = await query(pk, { prefix: 'LOVE#', all: true, forward: false });
    const me = c.get('user');
    // A note that vanishes after being read is gone for the person it was written to.
    const items = r.items.filter((i) => (i.from === me) || (i.to === me && !i.vanished)).map((i) => loveView(i, me, today));
    return c.json({ items });
  });
  app.post('/love', async (c) => {
    const b = await body(c);
    const other = await otherMember(c);
    if (!other) throw bad('Your partner has not joined yet');
    const title = needTitle(b, 80);
    const text = str(b.body, 4000);
    if (!text) throw bad('Write your note first');
    const unlockDate = isDate(b.unlockDate) ? b.unlockDate : undefined;
    const openWhen = str(b.openWhen, 80) || undefined;
    const id = rid(5);
    const item = { pk: pkOf(c), sk: `LOVE#${id}`, id, from: c.get('user'), to: other.username, title, body: text, unlockDate: openWhen ? undefined : unlockDate, openWhen, vanish: b.vanish !== false, createdAt: now() };
    await putItem(item);
    return c.json({ id });
  });
  app.post('/love/:id/open', async (c) => {
    const id = c.req.param('id');
    if (!idOk(id)) throw bad();
    const pk = pkOf(c);
    const it = await getItem(pk, `LOVE#${id}`);
    const me = c.get('user');
    if (!it || it.to !== me) throw new HttpError(404, 'Not found');
    const today = todayIn((await getSettings(pk)).timezone);
    if (!it.openWhen && it.unlockDate && it.unlockDate > today) throw new HttpError(403, `Not yet — it opens on ${it.unlockDate}`);
    if (it.vanished) throw new HttpError(410, 'This note was read and has disappeared');
    const next = it.openedAt ? it : { ...it, openedAt: now() };
    const out = loveView(next, me, today);
    if (it.vanish) {
      // Read once, then gone: keep only a receipt for the sender (no text).
      const { body: _gone, ...receipt } = next;
      await putItem({ ...receipt, vanished: true } as any);
    } else if (!it.openedAt) await putItem(next);
    return c.json(out);
  });
  app.delete('/love/:id', async (c) => {
    const id = c.req.param('id');
    if (!idOk(id)) throw bad();
    const it = await getItem(pkOf(c), `LOVE#${id}`);
    if (!it || it.from !== c.get('user')) throw new HttpError(404, 'Not found');
    await delItem(pkOf(c), it.sk);
    return c.json({ ok: true });
  });

  // ---------- intimacy: each partner's private vote, shared only where it matches ----------
  const VOTES = ['want', 'tried', 'fav', 'skip'];
  app.get('/intimacy', async (c) => {
    const s = await getSettings(pkOf(c));
    if (!s.intimacyEnabled) throw new HttpError(403, 'Turned off');
    const me = c.get('user');
    const r = await query(pkOf(c), { prefix: 'INTI#', all: true });
    const items = r.items.map((it) => {
      const votes: Record<string, string> = it.votes ?? {};
      const mine = votes[me] ?? '';
      const theirs = Object.entries(votes).find(([u]) => u !== me)?.[1] ?? '';
      const pos = (v: string) => v === 'want' || v === 'fav';
      // Only reveal the partner's answer when both are interested; "skip" is never revealed.
      return { slug: it.slug, mine, both: pos(mine) && pos(theirs), theirsTried: mine && theirs === 'tried' ? true : undefined };
    });
    return c.json({ items });
  });
  app.put('/intimacy/:slug', async (c) => {
    const s = await getSettings(pkOf(c));
    if (!s.intimacyEnabled) throw new HttpError(403, 'Turned off');
    const slug = c.req.param('slug');
    if (!/^[a-z0-9-]{2,40}$/.test(slug)) throw bad();
    const v = String((await body(c)).status ?? '');
    if (v && !VOTES.includes(v)) throw bad();
    const pk = pkOf(c);
    const old = await getItem(pk, `INTI#${slug}`);
    const votes = { ...(old?.votes ?? {}) };
    if (v) votes[c.get('user')] = v;
    else delete votes[c.get('user')];
    await putItem({ pk, sk: `INTI#${slug}`, slug, votes });
    return c.json({ ok: true });
  });

  // ---------- export everything this person is allowed to see ----------
  app.get('/export', async (c) => {
    const pk = pkOf(c);
    const me = c.get('user');
    const s = await getSettings(pk);
    const r = await query(pk, { all: true });
    const items = r.items
      .filter((i) => !i.sk.startsWith('PERIOD#') || !s.periodOwner || s.periodOwner === me || s.periodShared)
      .filter((i) => !i.sk.startsWith('LOVE#') || i.from === me)
      .filter((i) => !i.sk.startsWith('INTI#'))
      .map(strip);
    c.header('Content-Disposition', 'attachment; filename="our-space-backup.json"');
    return c.json({ exportedAt: now(), items });
  });
}
