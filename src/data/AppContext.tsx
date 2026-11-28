import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { isFirebaseConfigured } from '../firebase';
import { todayISO } from '../lib/dates';
import { money } from '../lib/money';
import type { AppData, Settings, ThemePref } from '../lib/types';
import type { AccessRecord } from './access';
import { createLocalStore } from './localStore';
import { emptyData, type Store } from './store';

export interface Account {
  uid: string;
  name: string;
  email: string;
  photoURL?: string;
}

/** `awaiting-access`: signed in, but an admin hasn't approved this account (or revoked it). */
type Phase = 'loading' | 'signed-out' | 'awaiting-access' | 'ready';

interface AppState {
  phase: Phase;
  account: Account | null;
  preview: boolean;
  store: Store | null;
  data: AppData;
  error: string | null;
  /** This person's access record (null in Preview mode or before it loads). */
  access: AccessRecord | null;
  isAdmin: boolean;
  today: string;
  fmt: (n: number) => string;
  startPreview: () => void;
  leavePreview: () => void;
}

const Ctx = createContext<AppState | null>(null);
const MODE_KEY = 'tl-mode';

export function AppProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [account, setAccount] = useState<Account | null>(null);
  const [preview, setPreview] = useState(() => !isFirebaseConfigured && safeGet(MODE_KEY) === 'preview');
  const [store, setStore] = useState<Store | null>(null);
  const [data, setData] = useState<AppData>(emptyData);
  const [error, setError] = useState<string | null>(null);
  const [access, setAccess] = useState<AccessRecord | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const today = useToday();

  // Pick the store: Preview (this browser) or Firestore (signed in with Google).
  useEffect(() => {
    if (preview) {
      setStore(createLocalStore());
      setAccount({ uid: 'preview', name: 'Preview', email: '' });
      return;
    }
    if (!isFirebaseConfigured) {
      setStore(null);
      setAccount(null);
      setPhase('signed-out');
      return;
    }
    let unsub = () => {};
    let stopAccess = () => {};
    let cancelled = false;
    Promise.all([import('./auth'), import('./firestoreStore'), import('./access')]).then(
      ([{ watchUser }, { createFirestoreStore }, gate]) => {
        if (cancelled) return;
        unsub = watchUser((user) => {
          stopAccess();
          stopAccess = () => {};
          setStore(null);
          setAccess(null);
          setIsAdmin(false);
          setData(emptyData());
          if (!user) {
            setAccount(null);
            setPhase('signed-out');
            return;
          }
          const acc: Account = { uid: user.uid, name: user.displayName ?? '', email: user.email ?? '', photoURL: user.photoURL ?? undefined };
          setAccount(acc);
          setPhase('loading');
          let live = true;
          stopAccess = () => {
            live = false;
          };
          // Approval gate: the ledger opens only once an admin has approved this account.
          gate.checkIsAdmin().then((admin) => {
            if (!live) return;
            setIsAdmin(admin);
            let asked = false;
            const stop = gate.watchAccess(
              user.uid,
              (rec) => {
                if (!rec) {
                  if (asked) return;
                  asked = true;
                  gate.requestAccess(acc, admin).catch((e: Error) => setError(e.message));
                  setPhase('awaiting-access');
                  return;
                }
                setAccess(rec);
                // An admin's own record is always approved (fixes it if a flaky first check filed it as pending).
                if (admin && rec.status !== 'approved') void gate.decide(user.uid, 'approved', acc.email).catch(() => {});
                if (admin || rec.status === 'approved') {
                  setStore((prev) => prev ?? createFirestoreStore(user.uid));
                } else {
                  setStore(null);
                  setData(emptyData());
                  setPhase('awaiting-access');
                }
              },
              (e) => setError(e.message),
            );
            stopAccess = () => {
              live = false;
              stop();
            };
          });
        });
      },
    );
    return () => {
      cancelled = true;
      stopAccess();
      unsub();
    };
  }, [preview]);

  useEffect(() => {
    if (!store) return;
    setPhase('loading');
    return store.subscribe(
      (d) => {
        setData(d);
        setError(null);
        setPhase('ready');
      },
      (e) => setError(e.message),
    );
  }, [store]);

  useTheme(data.settings?.theme);

  const value = useMemo<AppState>(
    () => ({
      phase,
      account,
      preview,
      store,
      data,
      error,
      access,
      isAdmin,
      today,
      fmt: (n: number) => money(n, data.settings?.currency || '₹'),
      startPreview: () => {
        safeSet(MODE_KEY, 'preview');
        setPreview(true);
      },
      leavePreview: () => {
        safeSet(MODE_KEY, null);
        setPreview(false);
      },
    }),
    [phase, account, preview, store, data, error, access, isAdmin, today],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside AppProvider');
  return v;
}

/** For screens that only render once setup is complete. */
export function useReady(): AppState & { store: Store; settings: Settings } {
  const app = useApp();
  if (!app.store || !app.data.settings) throw new Error('App not ready');
  return { ...app, store: app.store, settings: app.data.settings };
}

/** Today's date, refreshed after midnight and when the app comes back to the foreground. */
function useToday(): string {
  const [today, setToday] = useState(todayISO);
  useEffect(() => {
    const tick = () => setToday(todayISO());
    const id = window.setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return today;
}

function useTheme(pref: ThemePref | undefined) {
  useEffect(() => {
    if (!pref) return;
    const root = document.documentElement;
    if (pref === 'system') delete root.dataset.theme;
    else root.dataset.theme = pref;
    safeSet('tl-theme', pref === 'system' ? null : pref);
  }, [pref]);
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
