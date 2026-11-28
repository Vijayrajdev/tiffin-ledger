export type MealKey = 'breakfast' | 'lunch' | 'dinner';
export type MealChoice = 'none' | 'plain' | 'egg';

export const MEALS: MealKey[] = ['breakfast', 'lunch', 'dinner'];
export const MEAL_LABEL: Record<MealKey, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
};
export const CHOICE_LABEL: Record<MealChoice, string> = {
  none: 'Skip',
  plain: 'Plain',
  egg: 'Egg',
};

export type DayMeals = Record<MealKey, MealChoice>;

/** Usual meals for each weekday. Index 0 = Sunday … 6 = Saturday. */
export type WeekTemplate = DayMeals[];

/** Usual meals that apply from `effectiveFrom` until the next version starts. */
export interface TemplateVersion {
  effectiveFrom: string;
  template: WeekTemplate;
}

export type PriceSet = Record<MealKey, { plain: number; egg: number }>;

/** A set of prices that applies from `effectiveFrom` until the next version starts. */
export interface PriceVersion {
  id: string;
  effectiveFrom: string; // YYYY-MM-DD
  prices: PriceSet;
  createdAt: number;
}

/** A change from the usual meals for one date. Absent = usual meals. */
export interface DayOverride {
  date: string; // YYYY-MM-DD, also the document id
  cancelled?: boolean;
  meals?: Partial<DayMeals>;
  note?: string;
}

import type { ReminderKind, ReminderPrefs } from '../../api/_lib/plan';

export type ThemePref = 'system' | 'light' | 'dark';

export interface Settings {
  customerName: string;
  kitchenName: string;
  /** Kitchen's UPI ID (VPA), for "Pay with UPI". Optional. */
  kitchenUpi?: string;
  startDate: string; // first billable day
  /** Weekday you pay on: 0 = Sunday … 6 = Saturday. Friday (5) if unset. */
  payday?: number;
  currency: string;
  templates: TemplateVersion[];
  reminderEnabled: boolean;
  reminderTime: string; // HH:mm, local to `timezone`
  timezone: string; // IANA, e.g. Asia/Kolkata
  theme: ThemePref;
  lastReminderDate?: string; // legacy
  /** Which reminders to send and when (see api/_lib/plan.ts). */
  reminders?: ReminderPrefs;
  /** Date each reminder was last sent, written by the server. */
  reminderLog?: Partial<Record<ReminderKind, string>>;
}

export interface BillLine {
  date: string;
  meals: DayMeals;
  amounts: Record<MealKey, number>;
  total: number;
  cancelled: boolean;
  note?: string;
}

export interface Payment {
  id: string;
  billNo: number;
  from: string;
  to: string;
  paidOn: string;
  /** Sum of the meal lines at the time of payment. */
  mealsTotal: number;
  /** Corrections carried in from earlier bills whose days changed after payment. */
  adjustment: number;
  /** What was actually paid: mealsTotal + adjustment. */
  amount: number;
  /**
   * The total this bill's date range is currently settled at. Starts as mealsTotal;
   * raised or lowered when a later bill absorbs an adjustment for this range.
   */
  settledTotal: number;
  lines: BillLine[];
  note?: string;
  /** Payment screenshots, stored separately (see Proof). */
  proofIds?: string[];
  createdAt: number;
}

/** A cropped, compressed screenshot of a payment (UPI receipt etc.). */
export interface Proof {
  id: string;
  dataUrl: string; // image/jpeg data URL, kept well under Firestore's 1 MB document limit
  width: number;
  height: number;
  createdAt: number;
}

export interface AppData {
  settings: Settings | null;
  prices: PriceVersion[];
  days: Record<string, DayOverride>;
  payments: Payment[];
}
