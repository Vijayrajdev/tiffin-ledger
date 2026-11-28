import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';

/**
 * Firebase Admin, authorised with a service-account key stored in the Vercel env var
 * FIREBASE_SERVICE_ACCOUNT (the downloaded JSON, pasted as-is, or base64 of it).
 * FCM push and Firestore reads both work on Firebase's free Spark plan.
 */
export function adminApp(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set in Vercel');
  const json = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
  return initializeApp({ credential: cert(json) });
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
