import { initializeApp, type FirebaseApp } from 'firebase/app';

const env = import.meta.env;

/**
 * Sign-in runs on the app's own domain in production: vercel.json proxies /__/auth to
 * Firebase. Same-origin sign-in is what makes Google login work in the iPhone Home Screen
 * app, and it means no per-domain setting is needed. Locally, use the env value.
 */
function authDomain(): string | undefined {
  const host = typeof location !== 'undefined' ? location.host : '';
  const local = !host || /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  return env.PROD && !local ? host : (env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined);
}

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: authDomain(),
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
};

export const VAPID_KEY = env.VITE_FIREBASE_VAPID_KEY as string | undefined;

/** Cloud Functions region. Keep in sync with functions/src/index.ts. */
export const FUNCTIONS_REGION = 'asia-south1';

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);

let app: FirebaseApp | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (!isFirebaseConfigured) throw new Error('Firebase is not configured');
  app ??= initializeApp(firebaseConfig);
  return app;
}
