import { deleteDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { deleteToken, getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { FUNCTIONS_REGION, VAPID_KEY, getFirebaseApp, isFirebaseConfigured } from '../firebase';
import { tokenDoc } from '../data/firestoreStore';
import { isIOS, isStandalone } from './platform';

export type PushStatus =
  | 'unsupported' // browser can't do web push, or Preview mode
  | 'needs-install' // iPhone/iPad: must be added to the Home Screen first
  | 'no-sw' // service worker not active (dev server)
  | 'default' // not asked yet
  | 'denied'
  | 'granted';

const TOKEN_KEY = 'tl-push-token';

export async function pushStatus(): Promise<PushStatus> {
  if (!isFirebaseConfigured || !VAPID_KEY) return 'unsupported';
  if (isIOS() && !isStandalone()) return 'needs-install';
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return 'unsupported';
  if (!(await isSupported().catch(() => false))) return 'unsupported';
  if (!navigator.serviceWorker.controller && !(await navigator.serviceWorker.getRegistration())) return 'no-sw';
  return Notification.permission === 'default' ? 'default' : Notification.permission;
}

async function currentToken(): Promise<string> {
  const registration = await navigator.serviceWorker.ready;
  return getToken(getMessaging(getFirebaseApp()), { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration });
}

/** Ask permission (if needed) and register this device for reminders. Must be called from a tap. */
export async function enablePush(uid: string): Promise<boolean> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return false;
  await saveToken(uid);
  return true;
}

/** Re-save the token on launch — browsers rotate them occasionally. */
export async function saveToken(uid: string): Promise<void> {
  const token = await currentToken();
  const previous = safeGet(TOKEN_KEY);
  if (previous && previous !== token) await deleteDoc(tokenDoc(uid, previous)).catch(() => {});
  await setDoc(tokenDoc(uid, token), {
    createdAt: serverTimestamp(),
    userAgent: navigator.userAgent.slice(0, 200),
  });
  safeSet(TOKEN_KEY, token);
}

export async function disablePush(uid: string): Promise<void> {
  const token = safeGet(TOKEN_KEY);
  if (token) await deleteDoc(tokenDoc(uid, token)).catch(() => {});
  await deleteToken(getMessaging(getFirebaseApp())).catch(() => {});
  safeSet(TOKEN_KEY, null);
}

export async function sendTestReminder(): Promise<number> {
  const fn = httpsCallable<void, { sent: number }>(getFunctions(getFirebaseApp(), FUNCTIONS_REGION), 'sendTestReminder');
  return (await fn()).data.sent;
}

/** While the app is open, show reminders as normal notifications too. */
export async function listenForeground(): Promise<() => void> {
  if (!(await isSupported().catch(() => false))) return () => {};
  return onMessage(getMessaging(getFirebaseApp()), async (payload) => {
    const reg = await navigator.serviceWorker.ready;
    const n = payload.notification;
    if (n?.title) reg.showNotification(n.title, { body: n.body, icon: '/icons/icon-192.png', tag: 'daily-reminder' });
  });
}

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}
