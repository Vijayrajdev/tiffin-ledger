import { getAuth } from 'firebase-admin/auth';
import { adminApp, json } from './_lib/admin.js';
import { sendToUser } from './_lib/reminders.js';

/** Settings → "Send a test". The caller proves who they are with their Firebase ID token. */
export async function POST(request: Request): Promise<Response> {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Sign in first.' }, 401);
  try {
    const { uid } = await getAuth(adminApp()).verifyIdToken(token);
    const appUrl = process.env.APP_URL || new URL(request.url).origin;
    const sent = await sendToUser(uid, 'Tiffin Ledger test', 'Reminders are working. You’ll get one every day at your set time.', appUrl);
    return json({ sent });
  } catch (e) {
    const msg = (e as Error).message;
    return json({ error: msg }, /id token|auth/i.test(msg) ? 401 : 500);
  }
}
