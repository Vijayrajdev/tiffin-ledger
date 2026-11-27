import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { defineString } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import * as logger from 'firebase-functions/logger';

initializeApp();
const db = getFirestore();

/** Keep in sync with FUNCTIONS_REGION in src/firebase.ts. */
const REGION = 'asia-south1';
/** The deployed app's address, e.g. https://your-project.web.app — notifications open it. */
const APP_URL = defineString('APP_URL', { default: '' });

/** A reminder fires on the first run at or after the set time, within this window. */
const WINDOW_MINUTES = 30;

type MealKey = 'breakfast' | 'lunch' | 'dinner';
type MealChoice = 'none' | 'plain' | 'egg';
type DayMeals = Record<MealKey, MealChoice>;

interface UserSettings {
  reminderEnabled?: boolean;
  reminderTime?: string;
  timezone?: string;
  lastReminderDate?: string;
  templates?: { effectiveFrom: string; template: DayMeals[] }[];
  startDate?: string;
}

/** Local date (YYYY-MM-DD), minutes since midnight and weekday in a time zone. */
function localNow(timeZone: string, now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'short',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    weekday,
  };
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

async function todaysMessage(uid: string, s: UserSettings, date: string, weekday: number) {
  const day = (await db.doc(`users/${uid}/days/${date}`).get()).data() as
    | { cancelled?: boolean; meals?: Partial<DayMeals> }
    | undefined;
  const isFriday = weekday === 5;
  if (day?.cancelled) {
    return { title: 'Today is marked as cancelled', body: 'Tap to check if that’s still right.' };
  }
  const versions = [...(s.templates ?? [])].sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1));
  const template = (versions.find((v) => v.effectiveFrom <= date) ?? versions[versions.length - 1])?.template;
  const usual: DayMeals = template?.[weekday] ?? { breakfast: 'none', lunch: 'none', dinner: 'none' };
  const meals: DayMeals = { ...usual, ...(day?.meals ?? {}) };
  const label: Record<MealKey, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' };
  const list = (Object.keys(label) as MealKey[])
    .filter((k) => meals[k] !== 'none')
    .map((k) => `${label[k]}${meals[k] === 'egg' ? ' (egg)' : ''}`);
  const summary = list.length ? list.join(' · ') : 'No meals';
  return {
    title: isFriday ? 'Payday · check today’s meals' : 'Did you have all your meals today?',
    body: `${summary}. Tap to cancel anything you skipped.${isFriday ? ' Your bill is ready to settle.' : ''}`,
  };
}

async function sendToUser(uid: string, title: string, body: string): Promise<number> {
  const tokensSnap = await db.collection(`users/${uid}/tokens`).get();
  const tokens = tokensSnap.docs.map((d) => d.id);
  if (!tokens.length) return 0;
  const base = APP_URL.value().replace(/\/$/, '');
  const res = await getMessaging().sendEachForMulticast({
    tokens,
    webpush: {
      notification: { title, body, icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', tag: 'daily-reminder' },
      ...(base ? { fcmOptions: { link: `${base}/#today` } } : {}),
    },
  });
  // Remove devices that uninstalled the app or revoked permission.
  const stale = res.responses
    .map((r, i) => (!r.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(r.error?.code ?? '') ? tokens[i] : null))
    .filter((t): t is string => !!t);
  await Promise.all(stale.map((t) => db.doc(`users/${uid}/tokens/${t}`).delete()));
  return res.successCount;
}

/** Every 5 minutes: send today's reminder to anyone whose reminder time has just passed. */
export const dailyReminder = onSchedule({ schedule: 'every 5 minutes', region: REGION, timeZone: 'Etc/UTC' }, async () => {
  const users = await db.collection('users').where('reminderEnabled', '==', true).get();
  await Promise.all(
    users.docs.map(async (doc) => {
      const s = doc.data() as UserSettings;
      if (!s.reminderTime) return;
      const now = localNow(s.timezone || 'Asia/Kolkata');
      const due = toMinutes(s.reminderTime);
      const inWindow = now.minutes >= due && now.minutes < due + WINDOW_MINUTES;
      if (!inWindow || s.lastReminderDate === now.date) return;
      if (s.startDate && now.date < s.startDate) return;
      // Mark first so an overlapping run can't send twice.
      await doc.ref.update({ lastReminderDate: now.date });
      const { title, body } = await todaysMessage(doc.id, s, now.date, now.weekday);
      const sent = await sendToUser(doc.id, title, body);
      logger.info('reminder', { uid: doc.id, sent });
    }),
  );
});

/** Called from Settings → "Send a test". */
export const sendTestReminder = onCall({ region: REGION }, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  const sent = await sendToUser(req.auth.uid, 'Tiffin Ledger test', 'Reminders are working. You’ll get one every day at your set time.');
  return { sent };
});
