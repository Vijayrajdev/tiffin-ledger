import { json } from './_lib/admin.js';
import { runDueReminders } from './_lib/reminders.js';

/**
 * Sends due reminders. Called every 5–10 minutes by a scheduler (cron-job.org, with the
 * GitHub Actions workflow as a backup) using `Authorization: Bearer $CRON_SECRET`
 * or `?key=$CRON_SECRET`. Safe to call often: each reminder goes out at most once a day.
 */
async function handle(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || new URL(request.url).searchParams.get('key');
  if (!secret || given !== secret) return json({ error: 'unauthorized' }, 401);
  try {
    const appUrl = process.env.APP_URL || new URL(request.url).origin;
    const debug = new URL(request.url).searchParams.get('debug') === '1';
    return json(await runDueReminders(appUrl, new Date(), debug));
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
}

export const GET = handle;
export const POST = handle;
