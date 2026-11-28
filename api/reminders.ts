import { json } from './_lib/admin.js';
import { runDueReminders } from './_lib/reminders.js';

/**
 * Sends due daily reminders. Called every few minutes by the GitHub Actions workflow
 * (.github/workflows/reminders.yml) with `Authorization: Bearer $CRON_SECRET`.
 */
async function handle(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return json({ error: 'unauthorized' }, 401);
  try {
    const appUrl = process.env.APP_URL || new URL(request.url).origin;
    return json(await runDueReminders(appUrl));
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
}

export const GET = handle;
export const POST = handle;
