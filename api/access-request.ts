import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { adminApp, json } from './_lib/admin.js';
import { sendToUser } from './_lib/reminders.js';

/**
 * Called by the app right after a new person signs in and asks for access.
 * Pushes "X is waiting for approval" to every admin's devices. Admins come from
 * the Vercel env var ADMIN_EMAILS (comma-separated), the same list the rules use.
 */
export async function POST(request: Request): Promise<Response> {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Sign in first.' }, 401);
  try {
    const app = adminApp();
    const { uid } = await getAuth(app).verifyIdToken(token);
    const rec = (await getFirestore(app).doc(`access/${uid}`).get()).data() as { status?: string; name?: string; email?: string } | undefined;
    if (rec?.status !== 'pending') return json({ notified: 0 });

    const admins = (process.env.ADMIN_EMAILS ?? '')
      .split(',')
      .map((e) => e.trim())
      .filter(Boolean);
    const appUrl = process.env.APP_URL || new URL(request.url).origin;
    let notified = 0;
    for (const email of admins) {
      const admin = await getAuth(app).getUserByEmail(email).catch(() => null);
      if (!admin) continue;
      notified += (await sendToUser(admin.uid, 'New sign-up waiting', `${rec.name || rec.email} wants to use Tiffin Ledger. Tap to review.`, appUrl, '#settings', 'tl-signup')).sent;
    }
    return json({ notified });
  } catch (e) {
    const msg = (e as Error).message;
    return json({ error: msg }, /id token|auth/i.test(msg) ? 401 : 500);
  }
}
