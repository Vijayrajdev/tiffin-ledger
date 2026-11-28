import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { adminApp } from './admin.js';

type MealKey = 'breakfast' | 'lunch' | 'dinner';
type MealChoice = 'none' | 'plain' | 'egg';
type DayMeals = Record<MealKey, MealChoice>;

interface UserSettings {
  reminderEnabled?: boolean;
  reminderTime?: string;
  timezone?: string;
  lastReminderDate?: string;
  startDate?: string;
  templates?: { effectiveFrom: string; template: DayMeals[] }[];
}

/**
 * How late a reminder may still go out. The scheduler (GitHub Actions) can run several
 * minutes late, so anything inside this window after the set time counts as "now".
 */
const WINDOW_MINUTES = 120;

/** Local date, minutes since midnight and weekday (0 = Sunday) in a time zone. */
export function localNow(timeZone: string, now = new Date()) {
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
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday),
  };
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

async function todaysMessage(uid: string, s: UserSettings, date: string, weekday: number) {
  const db = getFirestore(adminApp());
  const day = (await db.doc(`users/${uid}/days/${date}`).get()).data() as { cancelled?: boolean; meals?: Partial<DayMeals> } | undefined;
  const friday = weekday === 5;
  if (day?.cancelled) return { title: 'Today is marked as cancelled', body: 'Tap to check that’s still right.' };
  const versions = [...(s.templates ?? [])].sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1));
  const template = (versions.find((v) => v.effectiveFrom <= date) ?? versions[versions.length - 1])?.template;
  const usual: DayMeals = template?.[weekday] ?? { breakfast: 'none', lunch: 'none', dinner: 'none' };
  const meals: DayMeals = { ...usual, ...(day?.meals ?? {}) };
  const names: Record<MealKey, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' };
  const list = (Object.keys(names) as MealKey[]).filter((k) => meals[k] !== 'none').map((k) => `${names[k]}${meals[k] === 'egg' ? ' (egg)' : ''}`);
  return {
    title: friday ? 'Payday · check today’s meals' : 'Did you have all your meals today?',
    body: `${list.length ? list.join(' · ') : 'No meals'}. Tap to cancel anything you skipped.${friday ? ' Your bill is ready to settle.' : ''}`,
  };
}

export async function sendToUser(uid: string, title: string, body: string, appUrl: string, hash = '#today'): Promise<number> {
  const db = getFirestore(adminApp());
  const snap = await db.collection(`users/${uid}/tokens`).get();
  const tokens = snap.docs.map((d) => d.id);
  if (!tokens.length) return 0;
  const res = await getMessaging(adminApp()).sendEachForMulticast({
    tokens,
    webpush: {
      notification: { title, body, icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', tag: 'daily-reminder' },
      fcmOptions: { link: `${appUrl.replace(/\/$/, '')}/${hash}` },
    },
  });
  // Forget devices that uninstalled the app or turned notifications off.
  const stale = res.responses
    .map((r, i) => (!r.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(r.error?.code ?? '') ? tokens[i] : null))
    .filter((t): t is string => !!t);
  await Promise.all(stale.map((t) => db.doc(`users/${uid}/tokens/${t}`).delete()));
  return res.successCount;
}

/** Send today's reminder to everyone whose reminder time has passed and who hasn't had one today. */
export async function runDueReminders(appUrl: string, now = new Date()) {
  const db = getFirestore(adminApp());
  const users = await db.collection('users').where('reminderEnabled', '==', true).get();
  const results: { uid: string; sent: number }[] = [];
  await Promise.all(
    users.docs.map(async (doc) => {
      const s = doc.data() as UserSettings;
      if (!s.reminderTime) return;
      const local = localNow(s.timezone || 'Asia/Kolkata', now);
      const due = toMinutes(s.reminderTime);
      if (local.minutes < due || local.minutes >= due + WINDOW_MINUTES) return;
      if (s.lastReminderDate === local.date) return;
      if (s.startDate && local.date < s.startDate) return;
      // Only people an admin has approved (and not revoked) get reminders.
      const access = (await db.doc(`access/${doc.id}`).get()).data() as { status?: string } | undefined;
      if (access?.status !== 'approved') return;
      // Claim today's reminder first so overlapping runs can't send it twice.
      const claimed = await db.runTransaction(async (tx) => {
        const fresh = (await tx.get(doc.ref)).data() as UserSettings | undefined;
        if (fresh?.lastReminderDate === local.date) return false;
        tx.update(doc.ref, { lastReminderDate: local.date });
        return true;
      });
      if (!claimed) return;
      const { title, body } = await todaysMessage(doc.id, s, local.date, local.weekday);
      results.push({ uid: doc.id.slice(0, 6), sent: await sendToUser(doc.id, title, body, appUrl) });
    }),
  );
  return { checked: users.size, sent: results };
}
