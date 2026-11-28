import { collection, doc, getDocsFromServer, limit, onSnapshot, query, setDoc, updateDoc, type Firestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { getFirebaseApp } from '../firebase';
import { getDb } from './firestoreStore';

/**
 * Who may use the app. Every Google account gets an access/{uid} record; an admin approves it.
 * Firestore rules enforce this: a ledger can't be read or written until its owner is approved.
 */
export type AccessStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

/** Everyone is on Free during early access. Paid plans can be added later without migrating data. */
export type Plan = 'free' | 'pro';
export const PLAN_LABEL: Record<Plan, string> = { free: 'Free · early access', pro: 'Pro' };

export interface AccessRecord {
  uid: string;
  email: string;
  name: string;
  photoURL?: string;
  status: AccessStatus;
  plan: Plan;
  requestedAt: number;
  decidedAt?: number;
  decidedBy?: string;
}

const db = (): Firestore => getDb();

/**
 * Admins can list the access collection; everyone else is refused by the rules.
 * Asks the server (not the offline cache), so nobody looks like an admin while offline.
 */
export async function checkIsAdmin(): Promise<boolean> {
  try {
    await getDocsFromServer(query(collection(db(), 'access'), limit(1)));
    return true;
  } catch {
    return false;
  }
}

export function watchAccess(uid: string, cb: (rec: AccessRecord | null) => void, onError: (e: Error) => void): () => void {
  return onSnapshot(
    doc(db(), 'access', uid),
    (snap) => cb(snap.exists() ? ({ ...(snap.data() as AccessRecord), uid }) : null),
    onError,
  );
}

/** First sign-in: ask for access (admins approve themselves). Then let the admin know. */
export async function requestAccess(user: { uid: string; email: string; name: string; photoURL?: string }, isAdmin: boolean) {
  const base = {
    email: user.email,
    name: user.name || user.email.split('@')[0],
    ...(user.photoURL ? { photoURL: user.photoURL } : {}),
    plan: 'free' as Plan,
    requestedAt: Date.now(),
  };
  if (isAdmin) {
    await setDoc(doc(db(), 'access', user.uid), { ...base, status: 'approved', decidedAt: Date.now(), decidedBy: user.email });
    return;
  }
  await setDoc(doc(db(), 'access', user.uid), { ...base, status: 'pending' });
  void notifyAdmin();
}

/** Best effort: a push to the admin's devices (api/access-request.ts). */
async function notifyAdmin() {
  try {
    const token = await getAuth(getFirebaseApp()).currentUser?.getIdToken();
    if (token) await fetch('/api/access-request', { method: 'POST', headers: { authorization: `Bearer ${token}` } });
  } catch {
    /* the request still shows up in the admin's list */
  }
}

export function watchAllAccess(cb: (list: AccessRecord[]) => void, onError: (e: Error) => void): () => void {
  return onSnapshot(
    collection(db(), 'access'),
    (snap) => cb(snap.docs.map((d) => ({ ...(d.data() as AccessRecord), uid: d.id }))),
    onError,
  );
}

export function decide(uid: string, status: AccessStatus, adminEmail: string) {
  return updateDoc(doc(db(), 'access', uid), { status, decidedAt: Date.now(), decidedBy: adminEmail });
}
