import { register } from './lib/reminders';
import { Hono } from 'hono';
import { type Env, type App, type Ctx, pkOf, body } from './lib/http';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { S3Client, ListObjectsV2Command, DeleteObjectsCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { HttpError, bad, str, isDate, makeCode, rid } from './lib/util';
import { getItem, putItem, delItem, tx, T, deleteAll } from './lib/db';
import { hashPassword, verifyPassword, fakeVerify, signToken, verifyToken, hit, clearHits } from './lib/auth';
import { getSettings, saveSettings, getMembers, cleanTheme } from './lib/settings';
import { issueChallenge, requireHuman } from './lib/guard';
import { STORAGE_LIMIT_BYTES, TERMS_VERSION } from './lib/limits';
import { registerMedia } from './routes/media';
import { registerData } from './routes/data';
import { registerChat } from './routes/chat';
import { registerGames } from './routes/games';

const COOKIE = 'os_session';
const TRIAL_DAYS = 14;

const ipOf = (c: Ctx) => c.req.header('x-forwarded-for')?.split(',')[0].trim() || 'unknown';

async function issue(c: Ctx, user: string, couple: string) {
  setCookie(c, COOKIE, await signToken(user, couple), {
    httpOnly: true,
    secure: process.env.LOCAL !== '1',
    sameSite: 'Lax',
    path: '/',
    maxAge: 90 * 86400,
  });
}

function checkNewAccount(b: any) {
  const username = str(b.username, 24).toLowerCase();
  const displayName = str(b.displayName, 40);
  const password = typeof b.password === 'string' ? b.password : '';
  if (!/^[a-z0-9_.-]{3,24}$/.test(username)) throw bad('Username: 3–24 letters, numbers, . _ -');
  if (!displayName) throw bad('Please enter your name');
  if (password.length < 8 || password.length > 100) throw bad('Password must be at least 8 characters');
  if (b.agree !== true) throw bad('Please confirm you are 18 or older and accept the Terms and Privacy Policy');
  return { username, displayName, password };
}

const isTxCancel = (e: any) => e?.name === 'TransactionCanceledException';

export function buildApp(): App {
  const app = new Hono<Env>().basePath('/api') as unknown as App;

  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.message }, err.status as any);
    console.error(err);
    return c.json({ error: 'Something went wrong' }, 500);
  });

  // ---------- public auth routes ----------
  app.post('/auth/login', async (c) => {
    const b = await body(c);
    const username = str(b.username, 40).toLowerCase();
    const pw = typeof b.password === 'string' ? b.password : '';
    await hit('loginip#' + ipOf(c), 60, 900);
    await hit('login#' + username, 8, 900);
    const u = await getItem('USER#' + username, 'PROFILE');
    let ok = false;
    if (u) ok = await verifyPassword(pw, u.passHash);
    else await fakeVerify(pw);
    if (!u || !ok) throw new HttpError(401, 'Wrong username or password');
    await clearHits('login#' + username);
    await issue(c, u.username, u.coupleId);
    return c.json({ ok: true });
  });

  // A fresh puzzle for the sign-up / join forms (see lib/guard.ts).
  app.get('/auth/challenge', async (c) => {
    await hit('chal#' + ipOf(c), 60, 3600);
    return c.json(await issueChallenge());
  });

  // A new couple space: the first partner creates it and gets an invite code for the other.
  app.post('/auth/signup', async (c) => {
    const b = await body(c);
    const { username, displayName, password } = checkNewAccount(b);
    const spaceName = str(b.spaceName, 40);
    await hit('signup#' + ipOf(c), 5, 3600);
    await requireHuman(b, ipOf(c));
    const coupleId = rid(8);
    const pk = 'C#' + coupleId;
    const invite = makeCode();
    const now = new Date();
    const passHash = await hashPassword(password);
    try {
      await tx([
        { Put: { TableName: T(), ConditionExpression: 'attribute_not_exists(pk)', Item: { pk: 'USER#' + username, sk: 'PROFILE', username, displayName, passHash, coupleId, createdAt: now.toISOString(), termsVersion: TERMS_VERSION, termsAt: now.toISOString() } } },
        { Put: { TableName: T(), Item: { pk, sk: 'META', id: coupleId, name: spaceName, members: 1, invite, plan: 'trial', trialEndsAt: new Date(now.getTime() + TRIAL_DAYS * 86400_000).toISOString(), createdAt: now.toISOString() } } },
        { Put: { TableName: T(), Item: { pk, sk: 'MEMBER#' + username, username, displayName } } },
        { Put: { TableName: T(), Item: { pk: 'INVITE#' + invite, sk: 'I', coupleId, ttl: Math.floor(now.getTime() / 1000) + 7 * 86400 } } },
      ]);
    } catch (e) {
      if (isTxCancel(e)) throw new HttpError(409, 'That username is already taken');
      throw e;
    }
    await register(coupleId);
    await saveSettings(pk, { ...(await getSettings(pk)), title: spaceName || undefined, periodOwner: '' });
    await issue(c, username, coupleId);
    return c.json({ ok: true });
  });

  // The second partner joins an existing space with the invite code.
  app.post('/auth/join', async (c) => {
    const b = await body(c);
    const { username, displayName, password } = checkNewAccount(b);
    const code = str(b.code, 20).toUpperCase().replace(/[^A-Z0-9]/g, '');
    await hit('join#' + ipOf(c), 10, 3600);
    await requireHuman(b, ipOf(c));
    const inv = await getItem('INVITE#' + code, 'I');
    if (!inv || inv.ttl < Date.now() / 1000) throw new HttpError(404, 'Invite code not found or expired');
    const pk = 'C#' + inv.coupleId;
    const passHash = await hashPassword(password);
    try {
      await tx([
        { Put: { TableName: T(), ConditionExpression: 'attribute_not_exists(pk)', Item: { pk: 'USER#' + username, sk: 'PROFILE', username, displayName, passHash, coupleId: inv.coupleId, createdAt: new Date().toISOString(), termsVersion: TERMS_VERSION, termsAt: new Date().toISOString() } } },
        { Update: { TableName: T(), Key: { pk, sk: 'META' }, UpdateExpression: 'SET members = members + :one REMOVE invite', ConditionExpression: 'members < :two', ExpressionAttributeValues: { ':one': 1, ':two': 2 } } },
        { Put: { TableName: T(), Item: { pk, sk: 'MEMBER#' + username, username, displayName } } },
        { Delete: { TableName: T(), Key: { pk: 'INVITE#' + code, sk: 'I' } } },
      ]);
    } catch (e) {
      if (isTxCancel(e)) throw new HttpError(409, 'That username is taken, or this space already has two people');
      throw e;
    }
    await issue(c, username, inv.coupleId);
    return c.json({ ok: true });
  });

  app.post('/auth/logout', (c) => {
    deleteCookie(c, COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  // ---------- everything below needs a session ----------
  app.use('*', async (c, next) => {
    const tok = getCookie(c, COOKIE);
    const s = tok ? await verifyToken(tok) : null;
    if (!s) return c.json({ error: 'Please sign in' }, 401);
    c.set('user', s.u);
    c.set('couple', s.c);
    await next();
    if (!c.req.path.startsWith('/api/media/')) c.header('Cache-Control', 'no-store');
  });

  app.post('/auth/password', async (c) => {
    const b = await body(c);
    const u = await getItem('USER#' + c.get('user'), 'PROFILE');
    if (!u || !(await verifyPassword(String(b.current ?? ''), u.passHash))) throw new HttpError(403, 'Current password is wrong');
    const next = typeof b.next === 'string' ? b.next : '';
    if (next.length < 8 || next.length > 100) throw bad('New password must be at least 8 characters');
    await putItem({ ...u, passHash: await hashPassword(next) });
    return c.json({ ok: true });
  });

  app.get('/settings', async (c) => {
    const pk = pkOf(c);
    const meta = await getItem(pk, 'META');
    if (!meta) {
      deleteCookie(c, COOKIE, { path: '/' });
      throw new HttpError(401, 'Please sign in');
    }
    if (!meta.reg) {
      await register(meta.id);
      await putItem({ ...meta, reg: true });
    }
    const s = await getSettings(pk);
    const users = await getMembers(pk);
    const me = users.find((u) => u.username === c.get('user')) ?? { username: c.get('user'), displayName: c.get('user') };
    const { bgKey, ...theme } = s.theme;
    return c.json({
      ...s,
      title: s.title || meta.name || 'Our Space',
      theme: { ...theme, bgKey, bgUrl: bgKey ? `/api/media/bg/${bgKey}.jpg` : null },
      chatBgUrl: s.chatBgKey ? `/api/media/bg/${s.chatBgKey}.jpg` : null,
      me,
      users,
      couple: { id: meta.id, members: meta.members, invite: meta.invite ?? null, plan: meta.plan, trialEndsAt: meta.trialEndsAt },
      storage: { used: Math.max(0, meta.storageBytes ?? 0), limit: STORAGE_LIMIT_BYTES, photos: Math.max(0, meta.photoCount ?? 0) },
    });
  });

  app.put('/settings', async (c) => {
    const pk = pkOf(c);
    const b = await body(c);
    const cur = await getSettings(pk);
    const users = await getMembers(pk);
    const next = { ...cur };
    if ('title' in b) next.title = str(b.title, 40) || undefined;
    if ('startDate' in b) next.startDate = isDate(b.startDate) ? b.startDate : undefined;
    if ('timezone' in b) next.timezone = str(b.timezone, 60) || undefined;
    if (b.birthdays && typeof b.birthdays === 'object') {
      const out: Record<string, string> = {};
      for (const u of users) {
        const v = b.birthdays[u.username];
        if (isDate(v) && v <= new Date().toISOString().slice(0, 10)) out[u.username] = v;
      }
      next.birthdays = out;
    }
    if ('periodOwner' in b && (b.periodOwner === '' || users.some((u) => u.username === b.periodOwner))) {
      if (!cur.periodOwner || cur.periodOwner === c.get('user')) next.periodOwner = b.periodOwner;
    }
    if ('periodShared' in b && (!cur.periodOwner || cur.periodOwner === c.get('user'))) next.periodShared = !!b.periodShared;
    if ('intimacyEnabled' in b) next.intimacyEnabled = !!b.intimacyEnabled;
    // The chat background is shared: either of you can change it, and it only shows in Chat.
    if ('chatBgKey' in b) {
      const key = typeof b.chatBgKey === 'string' && /^[a-f0-9]{16}$/.test(b.chatBgKey) ? b.chatBgKey : undefined;
      const old = cur.chatBgKey;
      next.chatBgKey = key;
      if (old && old !== key && process.env.BUCKET_NAME && old !== cur.theme.bgKey) {
        await new S3Client({}).send(new DeleteObjectCommand({ Bucket: process.env.BUCKET_NAME, Key: `c/${c.get('couple')}/bg/${old}.jpg` })).catch(() => {});
      }
    }
    if ('theme' in b) next.theme = cleanTheme(b.theme, cur.theme);
    await saveSettings(pk, next);
    return c.json({ ok: true });
  });

  app.post('/couple/invite', async (c) => {
    const pk = pkOf(c);
    const meta = await getItem(pk, 'META');
    if (!meta || meta.members >= 2) throw bad('This space is already full');
    const code = makeCode();
    await tx([
      { Put: { TableName: T(), Item: { pk: 'INVITE#' + code, sk: 'I', coupleId: meta.id, ttl: Math.floor(Date.now() / 1000) + 7 * 86400 } } },
      { Update: { TableName: T(), Key: { pk, sk: 'META' }, UpdateExpression: 'SET invite = :c', ExpressionAttributeValues: { ':c': code } } },
    ]);
    if (meta.invite) await delItem('INVITE#' + meta.invite, 'I');
    return c.json({ invite: code });
  });

  // Permanently delete the whole space: data, photos and both accounts.
  app.delete('/couple', async (c) => {
    const b = await body(c);
    const u = await getItem('USER#' + c.get('user'), 'PROFILE');
    if (!u || !(await verifyPassword(String(b.password ?? ''), u.passHash))) throw new HttpError(403, 'Password is wrong');
    const pk = pkOf(c);
    const meta = await getItem(pk, 'META');
    const members = await getMembers(pk);
    const bucket = process.env.BUCKET_NAME;
    if (bucket) {
      const s3 = new S3Client({});
      let token: string | undefined;
      do {
        const l = await s3.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: `c/${c.get('couple')}/`, ContinuationToken: token }));
        const keys = (l.Contents ?? []).map((o) => ({ Key: o.Key! }));
        if (keys.length) await s3.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: keys } }));
        token = l.NextContinuationToken;
      } while (token);
    }
    await deleteAll(pk);
    for (const m of members) await delItem('USER#' + m.username, 'PROFILE');
    if (meta?.invite) await delItem('INVITE#' + meta.invite, 'I');
    deleteCookie(c, COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  registerMedia(app);
  registerData(app);
  registerChat(app);
  registerGames(app);
  return app;
}
