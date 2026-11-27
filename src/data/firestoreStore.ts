import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { getFirebaseApp } from '../firebase';
import type { AppData, DayOverride, Payment, PriceVersion, Settings } from '../lib/types';
import { clean, emptyData, type Store } from './store';

let db: Firestore | null = null;

function getDb(): Firestore {
  // Offline cache: the app works without signal and syncs when you're back online.
  db ??= initializeFirestore(getFirebaseApp(), {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  return db;
}

/**
 * Layout (one person's data, readable only by them — see firestore.rules):
 *   users/{uid}                    settings
 *   users/{uid}/days/{YYYY-MM-DD}  changes from the usual meals
 *   users/{uid}/prices/{id}        price versions
 *   users/{uid}/payments/{id}      paid bills
 *   users/{uid}/tokens/{token}     devices that get reminders
 */
export function createFirestoreStore(uid: string): Store {
  const fs = getDb();
  const userRef = doc(fs, 'users', uid);
  const col = (name: string) => collection(fs, 'users', uid, name);

  return {
    kind: 'firestore',
    subscribe(cb, onError) {
      const data: AppData = emptyData();
      const loaded = { settings: false, days: false, prices: false, payments: false };
      const emit = () => {
        if (Object.values(loaded).every(Boolean)) cb({ ...data });
      };
      const fail = (e: Error) => onError?.(e);
      const unsubs = [
        onSnapshot(
          userRef,
          (snap) => {
            const s = snap.data() as Settings | undefined;
            data.settings = s?.startDate ? s : null;
            loaded.settings = true;
            emit();
          },
          fail,
        ),
        onSnapshot(
          col('days'),
          (snap) => {
            data.days = Object.fromEntries(snap.docs.map((d) => [d.id, { ...(d.data() as DayOverride), date: d.id }]));
            loaded.days = true;
            emit();
          },
          fail,
        ),
        onSnapshot(
          col('prices'),
          (snap) => {
            data.prices = snap.docs.map((d) => ({ ...(d.data() as PriceVersion), id: d.id }));
            loaded.prices = true;
            emit();
          },
          fail,
        ),
        onSnapshot(
          col('payments'),
          (snap) => {
            data.payments = snap.docs.map((d) => ({ ...(d.data() as Payment), id: d.id }));
            loaded.payments = true;
            emit();
          },
          fail,
        ),
      ];
      return () => unsubs.forEach((u) => u());
    },
    saveSettings: (patch) => setDoc(userRef, clean(patch), { merge: true }),
    setDay: (date, override) =>
      override ? setDoc(doc(col('days'), date), clean(override)) : deleteDoc(doc(col('days'), date)),
    savePrice: (v) => setDoc(doc(col('prices'), v.id), clean(v)),
    deletePrice: (id) => deleteDoc(doc(col('prices'), id)),
    async addPayment(payment, settle) {
      const batch = writeBatch(fs);
      batch.set(doc(col('payments'), payment.id), clean(payment));
      for (const s of settle) batch.update(doc(col('payments'), s.id), { settledTotal: s.settledTotal });
      await batch.commit();
    },
    deletePayment: (id) => deleteDoc(doc(col('payments'), id)),
    async importAll(next) {
      // Clear existing documents, then write the backup, in batches under Firestore's 500-op limit.
      const ops: ((b: ReturnType<typeof writeBatch>) => void)[] = [];
      for (const name of ['days', 'prices', 'payments']) {
        const existing = await getDocs(col(name));
        existing.forEach((d) => ops.push((b) => b.delete(d.ref)));
      }
      if (next.settings) ops.push((b) => b.set(userRef, clean(next.settings!), { merge: true }));
      Object.values(next.days).forEach((d) => ops.push((b) => b.set(doc(col('days'), d.date), clean(d))));
      next.prices.forEach((p) => ops.push((b) => b.set(doc(col('prices'), p.id), clean(p))));
      next.payments.forEach((p) => ops.push((b) => b.set(doc(col('payments'), p.id), clean(p))));
      for (let i = 0; i < ops.length; i += 450) {
        const b = writeBatch(fs);
        ops.slice(i, i + 450).forEach((op) => op(b));
        await b.commit();
      }
    },
  };
}

export function tokenDoc(uid: string, token: string) {
  return doc(getDb(), 'users', uid, 'tokens', token);
}
