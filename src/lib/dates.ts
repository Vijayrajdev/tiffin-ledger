// All dates are plain local calendar dates as 'YYYY-MM-DD' strings.
// Working with strings avoids time-zone drift when storing and comparing days.

const pad = (n: number) => String(n).padStart(2, '0');

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12); // noon avoids DST edge cases
}

export function todayISO(now: Date = new Date()): string {
  return toISO(now);
}

export function addDays(iso: string, n: number): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

/** 0 = Sunday … 6 = Saturday */
export function weekday(iso: string): number {
  return parseISO(iso).getDay();
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseISO(to).getTime() - parseISO(from).getTime()) / 86_400_000);
}

export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export const maxISO = (a: string, b: string) => (a > b ? a : b);
export const minISO = (a: string, b: string) => (a < b ? a : b);

/** The given weekday (0 = Sunday … 6 = Saturday) on or after a date. */
export function weekdayOnOrAfter(iso: string, wd: number): string {
  return addDays(iso, (wd - weekday(iso) + 7) % 7);
}

/** The Friday on or after the given date. */
export function fridayOnOrAfter(iso: string): string {
  return weekdayOnOrAfter(iso, 5);
}

export function endOfMonth(iso: string): string {
  const d = parseISO(iso);
  return toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12));
}

export function startOfMonth(iso: string): string {
  return iso.slice(0, 8) + '01';
}

export function addMonths(iso: string, n: number): string {
  const d = parseISO(startOfMonth(iso));
  d.setMonth(d.getMonth() + n);
  return toISO(d);
}

/** 6×7 grid of dates covering the month, weeks starting Monday. */
export function monthGrid(monthISO: string): string[] {
  const first = startOfMonth(monthISO);
  const lead = (weekday(first) + 6) % 7; // Monday = 0
  const start = addDays(first, -lead);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function fmtDay(iso: string): string {
  const d = parseISO(iso);
  return `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
}

export function fmtDayLong(iso: string): string {
  const d = parseISO(iso);
  return `${d.getDate()} ${MONTH_LONG[d.getMonth()]}`;
}

export function fmtDayWithWeekday(iso: string): string {
  return `${WEEKDAY_SHORT[weekday(iso)]} ${fmtDay(iso)}`;
}

export function fmtDayFull(iso: string): string {
  const d = parseISO(iso);
  return `${d.getDate()} ${MONTH_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

export function fmtMonth(iso: string): string {
  const d = parseISO(iso);
  return `${MONTH_LONG[d.getMonth()]} ${d.getFullYear()}`;
}

export function fmtRange(from: string, to: string): string {
  const a = parseISO(from);
  const b = parseISO(to);
  if (a.getFullYear() !== b.getFullYear()) return `${fmtDayFull(from)} – ${fmtDayFull(to)}`;
  if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} ${MONTH_SHORT[b.getMonth()]} ${b.getFullYear()}`;
  return `${fmtDay(from)} – ${fmtDay(to)} ${b.getFullYear()}`;
}
