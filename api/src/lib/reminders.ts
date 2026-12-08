import { getItem, putItem, query } from './db';
import { getMembers, getSettings } from './settings';
import { notify } from './push';
import { addDays, diffDays, todayIn } from './util';

export const REG_PK = 'REG';
const DEFAULT_TZ = 'Europe/Madrid';
const SEND_HOUR = 9;

/** Add a couple to the list the reminder job walks through. Safe to call repeatedly. */
export async function register(coupleId: string) {
  await putItem({ pk: REG_PK, sk: coupleId, id: coupleId });
}

function hourIn(tz: string): number {
  try {
    return Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(new Date())) % 24;
  } catch {
    return new Date().getUTCHours();
  }
}

const onDay = (e: { date: string; yearly?: boolean }, day: string) =>
  e.date === day || (!!e.yearly && e.date.slice(5) === day.slice(5) && e.date <= day);

type Reminder = { key: string; title: string; body: string };

/** Everything worth a nudge today (offset 0) or tomorrow (offset 1). */
export function remindersFor(today: string, events: any[], startDate?: string): Reminder[] {
  const out: Reminder[] = [];
  const tomorrow = addDays(today, 1);
  const days: [string, 0 | 1][] = [[today, 0], [tomorrow, 1]];

  for (const [day, off] of days) {
    for (const e of events) {
      if (e.remind === false || !e.remind) continue;
      if (!onDay(e, day)) continue;
      const years = Number(day.slice(0, 4)) - Number(e.date.slice(0, 4));
      const emoji = e.emoji || (e.type === 'birthday' ? '🎂' : e.type === 'anniversary' ? '💍' : '🎉');
      const age = e.yearly && years > 0 ? ` (${years})` : '';
      out.push({
        key: `ev-${e.id}-${day}`,
        title: `${emoji} ${e.title}${age}`,
        body: off === 0 ? 'Today is the day! 💕' : 'Tomorrow — get something ready 😉',
      });
    }

    if (startDate && startDate < day) {
      if (startDate.slice(5) === day.slice(5)) {
        const y = Number(day.slice(0, 4)) - Number(startDate.slice(0, 4));
        out.push({
          key: `anniv-${day}`,
          title: `💞 ${y} ${y === 1 ? 'year' : 'years'} together`,
          body: off === 0 ? 'Happy anniversary, my love!' : 'Your anniversary is tomorrow 💕',
        });
      }
      const n = diffDays(startDate, day);
      if (n % 100 === 0 && n > 0 && n % 365 !== 0) {
        out.push({
          key: `d${n}`,
          title: `✨ ${n} days together`,
          body: off === 0 ? 'Another milestone today 💕' : 'A milestone is coming tomorrow',
        });
      }
    }

    if (day.slice(5) === '02-14') {
      out.push({
        key: `val-${day}`,
        title: '💘 Valentine’s Day',
        body: off === 0 ? 'Happy Valentine’s Day! Tell them how much they mean to you.' : 'Valentine’s Day is tomorrow — plan something sweet.',
      });
    }
  }
  return out;
}

async function runCouple(coupleId: string) {
  const pk = 'C#' + coupleId;
  const meta = await getItem(pk, 'META');
  if (!meta) return 0;
  const s = await getSettings(pk);
  const tz = s.timezone || DEFAULT_TZ;
  if (hourIn(tz) < SEND_HOUR) return 0;
  const today = todayIn(tz);
  const { items } = await query(pk, { prefix: 'EVENT#', all: true });
  const list = remindersFor(today, items, s.startDate);
  const members = await getMembers(pk);
  let sent = 0;
  for (const r of list) {
    try {
      // Claim it first so two overlapping runs never send twice.
      await putItem(
        { pk, sk: `SENT#${r.key}`, ttl: Math.floor(Date.now() / 1000) + 4 * 86400 },
        'attribute_not_exists(pk)',
      );
    } catch {
      continue;
    }
    await Promise.all(members.map((m) => notify(pk, m.username, { title: r.title, body: r.body, url: '/' })));
    sent++;
  }
  return sent;
}

/** Called by the hourly schedule. */
export async function runReminders() {
  const { items } = await query(REG_PK, { all: true });
  let sent = 0;
  for (const it of items) {
    try {
      sent += await runCouple(it.sk);
    } catch (e) {
      console.warn('reminder failed', it.sk, e);
    }
  }
  console.log('reminders sent', sent, 'couples', items.length);
  return sent;
}
