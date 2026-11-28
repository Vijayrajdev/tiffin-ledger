/**
 * Reminder rules and wording, shared by the server (api/_lib/reminders.ts) and the
 * Settings screen (previews). No imports, so both sides can use it as-is.
 */

export type ReminderKind = 'breakfast' | 'lunch' | 'dinner' | 'daily' | 'payday';
export type MealKind = 'breakfast' | 'lunch' | 'dinner';
export type Choice = 'none' | 'plain' | 'egg';

export interface ReminderRule {
  on: boolean;
  time: string; // HH:mm in the person's own time zone
}

export interface ReminderPrefs {
  breakfast: ReminderRule;
  lunch: ReminderRule;
  dinner: ReminderRule;
  /** End-of-day summary of all three meals. */
  daily: ReminderRule;
  /** On your payday only (Friday unless you chose another day). */
  payday: ReminderRule;
  /** Skip a meal's reminder when that meal (or the whole day) is off. */
  onlyMeals: boolean;
}

export const REMINDER_KINDS: ReminderKind[] = ['breakfast', 'lunch', 'dinner', 'daily', 'payday'];
export const MEAL_KINDS: MealKind[] = ['breakfast', 'lunch', 'dinner'];

export const REMINDER_INFO: Record<ReminderKind, { label: string; hint: string }> = {
  breakfast: { label: 'Breakfast', hint: 'After breakfast usually arrives' },
  lunch: { label: 'Lunch', hint: 'After lunch usually arrives' },
  dinner: { label: 'Dinner', hint: 'After dinner usually arrives' },
  daily: { label: 'End of day', hint: 'One summary of all three meals' },
  payday: { label: 'Payday', hint: 'Once a week: time to settle the bill' },
};

export const DEFAULT_PREFS: ReminderPrefs = {
  breakfast: { on: true, time: '09:30' },
  lunch: { on: true, time: '14:00' },
  dinner: { on: true, time: '21:00' },
  daily: { on: false, time: '22:00' },
  payday: { on: true, time: '10:00' },
  onlyMeals: true,
};

/** Fill in defaults. Older accounts only had `reminderTime` (one daily reminder). */
export function prefsOf(s: { reminders?: Partial<ReminderPrefs>; reminderTime?: string } | undefined): ReminderPrefs {
  const r = s?.reminders ?? {};
  const legacyDaily = !s?.reminders && s?.reminderTime ? { on: false, time: s.reminderTime } : undefined;
  return {
    breakfast: { ...DEFAULT_PREFS.breakfast, ...r.breakfast },
    lunch: { ...DEFAULT_PREFS.lunch, ...r.lunch },
    dinner: { ...DEFAULT_PREFS.dinner, ...r.dinner },
    daily: { ...DEFAULT_PREFS.daily, ...legacyDaily, ...r.daily },
    payday: { ...DEFAULT_PREFS.payday, ...r.payday },
    onlyMeals: r.onlyMeals ?? DEFAULT_PREFS.onlyMeals,
  };
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/**
 * Which reminders are due right now. A reminder is due from its time until `windowMin`
 * minutes later (the scheduler can run late), once per day.
 */
export function dueKinds(
  prefs: ReminderPrefs,
  local: { date: string; minutes: number; weekday: number },
  log: Partial<Record<ReminderKind, string>> = {},
  payday = 5,
  windowMin = 90,
): ReminderKind[] {
  return REMINDER_KINDS.filter((k) => {
    const rule = prefs[k];
    if (!rule.on || log[k] === local.date) return false;
    if (k === 'payday' && local.weekday !== payday) return false;
    const due = toMinutes(rule.time);
    return local.minutes >= due && local.minutes < due + windowMin;
  });
}

const MEAL_NAME: Record<MealKind, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' };

export interface DayInfo {
  cancelled: boolean;
  meals: Record<MealKind, Choice>;
  /** Price of each meal today, if known. */
  price?: Partial<Record<MealKind, number>>;
  currency?: string;
  weekday: number;
  /** Payday weekday, 0 = Sunday … 6 = Saturday (Friday if unset). */
  payday?: number;
}

const money = (n: number, cur = '₹') => `${cur}${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(n)}`;

/** The notification for a reminder, or null if it shouldn't be sent today. */
export function messageFor(kind: ReminderKind, day: DayInfo, prefs: ReminderPrefs): { title: string; body: string } | null {
  if (kind === 'payday') {
    return {
      title: 'Payday · settle your tiffin bill',
      body: `It’s ${WEEKDAYS[day.payday ?? 5]}. Tap to make this week’s bill and share the PDF with the kitchen.`,
    };
  }
  if (kind === 'daily') {
    if (day.cancelled) return { title: 'Today is marked as cancelled', body: 'Tap to check that’s still right.' };
    const list = MEAL_KINDS.filter((k) => day.meals[k] !== 'none').map((k) => `${MEAL_NAME[k]}${day.meals[k] === 'egg' ? ' (egg)' : ''}`);
    const isPayday = day.weekday === (day.payday ?? 5);
    return {
      title: isPayday ? 'Payday · check today’s meals' : 'Did you have all your meals today?',
      body: `${list.length ? list.join(' · ') : 'No meals'}. Tap to cancel anything you skipped.${isPayday ? ' Your bill is ready to settle.' : ''}`,
    };
  }
  const choice = day.cancelled ? 'none' : day.meals[kind];
  if (choice === 'none') {
    if (prefs.onlyMeals) return null;
    return {
      title: `${MEAL_NAME[kind]} is off today`,
      body: day.cancelled ? 'The whole day is cancelled. Tap to change that.' : `You skipped ${kind} today. Had it after all? Tap to add it.`,
    };
  }
  const p = day.price?.[kind];
  return {
    title: `${MEAL_NAME[kind]} · did it arrive?`,
    body: `${MEAL_NAME[kind]}${choice === 'egg' ? ' (egg)' : ''}${p ? ` · ${money(p, day.currency)}` : ''} is on today’s bill. Skipped it? Tap to cancel.`,
  };
}
