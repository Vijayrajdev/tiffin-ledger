import { REMINDER_INFO, REMINDER_KINDS, type ReminderKind } from './_lib/plan.js';

/**
 * A calendar file with one alarm per reminder (daily meals, end of day, weekly payday).
 * Works with no push server at all: the phone's Calendar app does the reminding.
 *   GET /api/calendar?r=breakfast@09:30,lunch@14:00,dinner@21:00,payday@10:00&p=5   (p = payday weekday, 0 = Sun)
 *   GET /api/calendar?time=21:00   (older links: one daily alarm + payday)
 */
export function GET(request: Request): Response {
  const url = new URL(request.url);
  const valid = (t: string | null | undefined) => !!t && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  let rules: [ReminderKind, string][] = (url.searchParams.get('r') ?? '')
    .split(',')
    .map((x) => x.split('@') as [ReminderKind, string])
    .filter(([k, t]) => REMINDER_KINDS.includes(k) && valid(t));
  if (!rules.length) {
    const t = valid(url.searchParams.get('time')) ? url.searchParams.get('time')! : '21:00';
    rules = [
      ['daily', t],
      ['payday', t],
    ];
  }
  const app = process.env.APP_URL || url.origin;
  const now = new Date();
  const ymd = (d: Date) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  const pd = Number(url.searchParams.get('p'));
  const payday = Number.isInteger(pd) && pd >= 0 && pd <= 6 ? pd : 5;
  const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][payday];
  const firstPayday = new Date(now);
  firstPayday.setUTCDate(now.getUTCDate() + ((payday - now.getUTCDay() + 7) % 7));
  const stamp = `${ymd(now)}T000000Z`;
  const host = url.host;
  const summary: Record<ReminderKind, string> = {
    breakfast: 'Tiffin · did breakfast arrive?',
    lunch: 'Tiffin · did lunch arrive?',
    dinner: 'Tiffin · did dinner arrive?',
    daily: 'Tiffin Ledger · check today’s meals',
    payday: 'Tiffin Ledger · payday',
  };

  // Floating times (no time zone) fire at the same clock time wherever the phone is.
  const event = ([kind, time]: [ReminderKind, string]) => {
    const [hh, mm] = time.split(':');
    const weekly = kind === 'payday';
    return [
      'BEGIN:VEVENT',
      `UID:tl-${kind}@${host}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${weekly ? ymd(firstPayday) : ymd(now)}T${hh}${mm}00`,
      'DURATION:PT10M',
      `RRULE:${weekly ? `FREQ=WEEKLY;BYDAY=${BYDAY}` : 'FREQ=DAILY'}`,
      `SUMMARY:${summary[kind]}`,
      `DESCRIPTION:${REMINDER_INFO[kind].hint}. Cancel anything you skipped: ${app}`,
      `URL:${app}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${summary[kind]}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    ].join('\r\n');
  };

  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tiffin Ledger//Reminders//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Tiffin Ledger', ...rules.map(event), 'END:VCALENDAR', ''].join('\r\n');

  return new Response(ics, {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': 'inline; filename="tiffin-ledger-reminders.ics"',
      'cache-control': 'no-store',
    },
  });
}
