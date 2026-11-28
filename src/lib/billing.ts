import { WEEKDAY_LONG, addDays, eachDay, endOfMonth, maxISO, weekday, weekdayOnOrAfter } from './dates';
import {
  MEALS,
  type AppData,
  type BillLine,
  type DayMeals,
  type DayOverride,
  type MealChoice,
  type MealKey,
  type Payment,
  type PriceSet,
  type PriceVersion,
  type Settings,
  type TemplateVersion,
  type WeekTemplate,
} from './types';

export const NO_MEALS: DayMeals = { breakfast: 'none', lunch: 'none', dinner: 'none' };
export const ALL_PLAIN: DayMeals = { breakfast: 'plain', lunch: 'plain', dinner: 'plain' };

export function defaultTemplate(): WeekTemplate {
  return Array.from({ length: 7 }, () => ({ ...ALL_PLAIN }));
}

export function emptyPriceSet(): PriceSet {
  return {
    breakfast: { plain: 0, egg: 0 },
    lunch: { plain: 0, egg: 0 },
    dinner: { plain: 0, egg: 0 },
  };
}

/** Versions sorted newest start date first. */
export function sortPrices(versions: PriceVersion[]): PriceVersion[] {
  return [...versions].sort((a, b) =>
    a.effectiveFrom === b.effectiveFrom ? b.createdAt - a.createdAt : a.effectiveFrom < b.effectiveFrom ? 1 : -1,
  );
}

/** The price version in force on a date, or null if none has started yet. */
export function priceVersionFor(date: string, versions: PriceVersion[]): PriceVersion | null {
  return sortPrices(versions).find((v) => v.effectiveFrom <= date) ?? null;
}

export function unitPrice(prices: PriceSet | undefined, meal: MealKey, choice: MealChoice): number {
  if (!prices || choice === 'none') return 0;
  return prices[meal]?.[choice] ?? 0;
}

/** The usual-meals week in force on a date (the earliest version also covers earlier dates). */
export function templateFor(date: string, versions: TemplateVersion[]): WeekTemplate {
  const sorted = [...versions].sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1));
  return (sorted.find((v) => v.effectiveFrom <= date) ?? sorted[sorted.length - 1])?.template ?? defaultTemplate();
}

export function usualMeals(date: string, settings: Settings): DayMeals {
  return templateFor(date, settings.templates)[weekday(date)] ?? { ...NO_MEALS };
}

/** Save new usual meals from a date onward; later versions are replaced by this one. */
export function withTemplate(versions: TemplateVersion[], effectiveFrom: string, template: WeekTemplate): TemplateVersion[] {
  return [...versions.filter((v) => v.effectiveFrom < effectiveFrom), { effectiveFrom, template }].sort((a, b) =>
    a.effectiveFrom < b.effectiveFrom ? -1 : 1,
  );
}

/** The meals that count for a date: usual meals for that weekday, with any changes applied. */
export function mealsForDate(date: string, settings: Settings, override?: DayOverride): DayMeals {
  if (override?.cancelled) return { ...NO_MEALS };
  return { ...usualMeals(date, settings), ...(override?.meals ?? {}) };
}

export function isChangedFromUsual(date: string, settings: Settings, override?: DayOverride): boolean {
  if (!override) return false;
  if (override.cancelled) return true;
  const usual = usualMeals(date, settings);
  return MEALS.some((m) => override.meals?.[m] !== undefined && override.meals[m] !== usual[m]);
}

export function lineFor(date: string, data: Pick<AppData, 'days' | 'prices'>, settings: Settings): BillLine {
  const override = data.days[date];
  const meals = mealsForDate(date, settings, override);
  const prices = priceVersionFor(date, data.prices)?.prices;
  const amounts = {
    breakfast: unitPrice(prices, 'breakfast', meals.breakfast),
    lunch: unitPrice(prices, 'lunch', meals.lunch),
    dinner: unitPrice(prices, 'dinner', meals.dinner),
  };
  return {
    date,
    meals,
    amounts,
    total: amounts.breakfast + amounts.lunch + amounts.dinner,
    cancelled: !!override?.cancelled,
    ...(override?.note ? { note: override.note } : {}),
  };
}

/** Bill lines for every day in [from, to], skipping days before the billing start date. */
export function buildLines(from: string, to: string, data: Pick<AppData, 'days' | 'prices'>, settings: Settings): BillLine[] {
  const start = maxISO(from, settings.startDate);
  if (start > to) return [];
  return eachDay(start, to).map((d) => lineFor(d, data, settings));
}

export const sumLines = (lines: BillLine[]) => round2(lines.reduce((s, l) => s + l.total, 0));

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface SummaryRow {
  meal: MealKey;
  choice: Exclude<MealChoice, 'none'>;
  unit: number;
  count: number;
  subtotal: number;
}

/** Grouped counts, e.g. "Lunch · Egg × 5 @ 80". A price change mid-period gives separate rows. */
export function summarize(lines: BillLine[]): SummaryRow[] {
  const map = new Map<string, SummaryRow>();
  for (const line of lines) {
    for (const meal of MEALS) {
      const choice = line.meals[meal];
      if (choice === 'none') continue;
      const unit = line.amounts[meal];
      const key = `${meal}|${choice}|${unit}`;
      const row = map.get(key) ?? { meal, choice, unit, count: 0, subtotal: 0 };
      row.count += 1;
      row.subtotal = round2(row.subtotal + unit);
      map.set(key, row);
    }
  }
  const order = (r: SummaryRow) => MEALS.indexOf(r.meal) * 10 + (r.choice === 'plain' ? 0 : 1);
  return [...map.values()].sort((a, b) => order(a) - order(b) || a.unit - b.unit);
}

export function sortPayments(payments: Payment[]): Payment[] {
  return [...payments].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.createdAt - b.createdAt));
}

/** First day not covered by any payment. */
export function unpaidFrom(settings: Settings, payments: Payment[]): string {
  const lastTo = payments.reduce<string | null>((max, p) => (!max || p.to > max ? p.to : max), null);
  return lastTo ? maxISO(settings.startDate, addDays(lastTo, 1)) : settings.startDate;
}

export function paymentCovering(date: string, payments: Payment[]): Payment | undefined {
  return payments.find((p) => p.from <= date && date <= p.to);
}

export interface PaymentDrift {
  payment: Payment;
  current: number;
  /** current − settledTotal. Positive means you owe more; negative is a credit. */
  diff: number;
}

/**
 * Days inside paid bills can still be edited (a cancelled meal you forgot, a price fixed
 * after the fact). Instead of rewriting history, the difference is carried to the next bill.
 */
export function paymentDrifts(data: AppData, settings: Settings): PaymentDrift[] {
  return sortPayments(data.payments)
    .map((payment) => {
      const current = sumLines(buildLines(payment.from, payment.to, data, settings));
      return { payment, current, diff: round2(current - payment.settledTotal) };
    })
    .filter((d) => Math.abs(d.diff) >= 0.005);
}

export interface BillDraft {
  from: string;
  to: string;
  lines: BillLine[];
  mealsTotal: number;
  adjustment: number;
  drifts: PaymentDrift[];
  total: number;
}

export function draftBill(from: string, to: string, data: AppData, settings: Settings): BillDraft {
  const lines = buildLines(from, to, data, settings);
  const mealsTotal = sumLines(lines);
  const drifts = paymentDrifts(data, settings);
  const adjustment = round2(drifts.reduce((s, d) => s + d.diff, 0));
  return { from, to, lines, mealsTotal, adjustment, drifts, total: round2(mealsTotal + adjustment) };
}

/** Your payday weekday (0 = Sunday … 6 = Saturday). Friday unless you chose another day. */
export function paydayOf(settings: Pick<Settings, 'payday'> | null | undefined): number {
  const d = settings?.payday;
  return typeof d === 'number' && d >= 0 && d <= 6 ? d : 5;
}

export interface PeriodPreset {
  id: string;
  label: string;
  to: string;
}

/**
 * Suggested end dates for the next payment. The start is always the first unpaid day,
 * so there are never gaps; you only choose how far ahead the payment reaches.
 */
export function periodPresets(from: string, today: string, payday = 5): PeriodPreset[] {
  const base = maxISO(from, today);
  const thisPayday = weekdayOnOrAfter(base, payday);
  const nextPayday = addDays(thisPayday, 7);
  const monthEnd = endOfMonth(base);
  const name = WEEKDAY_LONG[payday];
  const presets: PeriodPreset[] = [
    { id: 'payday', label: `To this ${name}`, to: thisPayday },
    { id: 'two-weeks', label: `To next ${name}`, to: nextPayday },
    { id: 'month', label: 'To month end', to: monthEnd },
  ];
  if (today >= from && today !== thisPayday) presets.unshift({ id: 'today', label: 'To today', to: today });
  return presets;
}

export function nextBillNo(payments: Payment[]): number {
  return payments.reduce((m, p) => Math.max(m, p.billNo ?? 0), 0) + 1;
}
