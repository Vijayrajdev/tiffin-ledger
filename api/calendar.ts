/**
 * A calendar file with a daily "check your meals" alarm and a Friday payday alarm.
 * Works with no push server at all: the phone's Calendar app does the reminding.
 *   GET /api/calendar?time=21:00
 */
export function GET(request: Request): Response {
  const url = new URL(request.url);
  const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(url.searchParams.get('time') ?? '') ? url.searchParams.get('time')! : '21:00';
  const app = process.env.APP_URL || url.origin;
  const [hh, mm] = time.split(':');
  const now = new Date();
  const ymd = (d: Date) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  const start = ymd(now);
  const friday = new Date(now);
  friday.setUTCDate(now.getUTCDate() + ((5 - now.getUTCDay() + 7) % 7));
  const stamp = `${ymd(now)}T000000Z`;
  const host = url.host;

  // Floating times (no time zone) fire at the same clock time wherever the phone is.
  const event = (uid: string, date: string, rule: string, summary: string, body: string) =>
    [
      'BEGIN:VEVENT',
      `UID:${uid}@${host}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${date}T${hh}${mm}00`,
      'DURATION:PT10M',
      `RRULE:${rule}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${body} ${app}`,
      `URL:${app}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${summary}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    ].join('\r\n');

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tiffin Ledger//Reminders//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Tiffin Ledger',
    event('tl-daily', start, 'FREQ=DAILY', 'Tiffin Ledger · check today’s meals', 'Cancel anything you skipped:'),
    event('tl-payday', ymd(friday), 'FREQ=WEEKLY;BYDAY=FR', 'Tiffin Ledger · payday', 'Settle this week’s tiffin bill:'),
    'END:VCALENDAR',
    '',
  ].join('\r\n');

  return new Response(ics, {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': 'inline; filename="tiffin-ledger-reminders.ics"',
      'cache-control': 'no-store',
    },
  });
}
