import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { adminApp } from './admin.js';
import { MEAL_KINDS, dueKinds, messageFor, prefsOf, type Choice, type DayInfo, type MealKind, type ReminderKind, type ReminderPrefs } from './plan.js';

type DayMeals = Record<MealKind, Choice>;

interface UserSettings {
  reminderEnabled?: boolean;
  reminderTime?: string;
  reminders?: Partial<ReminderPrefs>;
  reminderLog?: Partial<Record<ReminderKind, string>>;
  timezone?: string;
  startDate?: string;
  currency?: string;
  payday?: number;
  templates?: { effectiveFrom: string; template: DayMeals[] }[];
}

interface PriceVersion {
  effectiveFrom: string;
  createdAt?: number;
  prices: Record<MealKind, { plain: number; egg: number }>;
}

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

const paydayOf = (s: UserSettings) => (typeof s.payday === 'number' && s.payday >= 0 && s.payday <= 6 ? s.payday : 5);

/** Today's meals and prices for one person, as the reminder wording needs them. */
async function dayInfo(uid: string, s: UserSettings, date: string, weekday: number, needPrices: boolean): Promise<DayInfo> {
  const db = getFirestore(adminApp());
  const day = (await db.doc(`users/${uid}/days/${date}`).get()).data() as { cancelled?: boolean; meals?: Partial<DayMeals> } | undefined;
  const versions = [...(s.templates ?? [])].sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1));
  const template = (versions.find((v) => v.effectiveFrom <= date) ?? versions[versions.length - 1])?.template;
  const usual: DayMeals = template?.[weekday] ?? { breakfast: 'none', lunch: 'none', dinner: 'none' };
  const meals: DayMeals = { ...usual, ...(day?.meals ?? {}) };
  let price: DayInfo['price'];
  if (needPrices) {
    const snap = await db.collection(`users/${uid}/prices`).get();
    const v = snap.docs
      .map((d) => d.data() as PriceVersion)
      .filter((p) => p.effectiveFrom <= date)
      .sort((a, b) => (a.effectiveFrom === b.effectiveFrom ? (b.createdAt ?? 0) - (a.createdAt ?? 0) : a.effectiveFrom < b.effectiveFrom ? 1 : -1))[0];
    if (v) price = Object.fromEntries(MEAL_KINDS.map((k) => [k, meals[k] === 'none' ? 0 : v.prices[k]?.[meals[k] as 'plain' | 'egg'] ?? 0]));
  }
  return { cancelled: !!day?.cancelled, meals, price, currency: s.currency || '₹', weekday, payday: paydayOf(s) };
}

export interface SendResult {
  devices: number;
  sent: number;
  /** FCM error codes for devices that failed, e.g. "messaging/registration-token-not-registered". */
  errors: string[];
}

export async function sendToUser(uid: string, title: string, body: string, appUrl: string, hash = '#today', tag = 'tiffin-ledger'): Promise<SendResult> {
  const db = getFirestore(adminApp());
  const snap = await db.collection(`users/${uid}/tokens`).get();
  const tokens = snap.docs.map((d) => d.id);
  if (!tokens.length) return { devices: 0, sent: 0, errors: [] };
  const res = await getMessaging(adminApp()).sendEachForMulticast({
    tokens,
    webpush: {
      headers: { Urgency: 'high', TTL: '3600' },
      notification: { title, body, icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', tag },
      fcmOptions: { link: `${appUrl.replace(/\/$/, '')}/${hash}` },
    },
  });
  const errors = res.responses.filter((r) => !r.success).map((r) => r.error?.code ?? 'unknown');
  // Forget devices that uninstalled the app or turned notifications off.
  const stale = res.responses
    .map((r, i) => (!r.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(r.error?.code ?? '') ? tokens[i] : null))
    .filter((t): t is string => !!t);
  await Promise.all(stale.map((t) => db.doc(`users/${uid}/tokens/${t}`).delete()));
  return { devices: tokens.length, sent: res.successCount, errors };
}

/** Send every reminder that's due right now (breakfast, lunch, dinner, end of day, payday). */
export async function runDueReminders(appUrl: string, now = new Date(), debug = false) {
  const db = getFirestore(adminApp());
  const users = await db.collection('users').where('reminderEnabled', '==', true).get();
  const results: { uid: string; kind: ReminderKind; sent: number; devices: number; errors?: string[] }[] = [];
  const diagnostics: Record<string, unknown>[] = [];
  await Promise.all(
    users.docs.map(async (doc) => {
      const s = doc.data() as UserSettings;
      const local = localNow(s.timezone || 'Asia/Kolkata', now);
      if (s.startDate && local.date < s.startDate) return;
      const prefs = prefsOf(s);
      const due = dueKinds(prefs, local, s.reminderLog, paydayOf(s));
      if (debug) {
        const devices = (await db.collection(`users/${doc.id}/tokens`).get()).size;
        diagnostics.push({
          uid: doc.id.slice(0, 6),
          localTime: `${local.date} ${String(Math.floor(local.minutes / 60)).padStart(2, '0')}:${String(local.minutes % 60).padStart(2, '0')}`,
          timezone: s.timezone,
          devices,
          on: Object.fromEntries(['breakfast', 'lunch', 'dinner', 'daily', 'payday'].map((k) => [k, prefs[k as ReminderKind].on ? prefs[k as ReminderKind].time : 'off'])),
          sentToday: Object.entries(s.reminderLog ?? {}).filter(([, d]) => d === local.date).map(([k]) => k),
          dueNow: due,
        });
      }
      if (!due.length) return;
      // Only people an admin has approved (and not revoked) get reminders.
      const access = (await db.doc(`access/${doc.id}`).get()).data() as { status?: string } | undefined;
      if (access?.status !== 'approved') return;

      // Claim these reminders first so overlapping runs can't send them twice.
      const claimed = await db.runTransaction(async (tx) => {
        const fresh = (await tx.get(doc.ref)).data() as UserSettings | undefined;
        const mine = due.filter((k) => fresh?.reminderLog?.[k] !== local.date);
        if (mine.length) tx.update(doc.ref, Object.fromEntries(mine.map((k) => [`reminderLog.${k}`, local.date])));
        return mine;
      });
      if (!claimed.length) return;

      const info = await dayInfo(doc.id, s, local.date, local.weekday, claimed.some((k) => (MEAL_KINDS as string[]).includes(k)));
      for (const kind of claimed) {
        const msg = messageFor(kind, info, prefs);
        if (!msg) continue; // e.g. a meal you're not having today
        const r = await sendToUser(doc.id, msg.title, msg.body, appUrl, '#today', `tl-${kind}`);
        results.push({ uid: doc.id.slice(0, 6), kind, sent: r.sent, devices: r.devices, ...(r.errors.length ? { errors: r.errors } : {}) });
      }
    }),
  );
  return { checked: users.size, sent: results, ...(debug ? { diagnostics } : {}) };
}
