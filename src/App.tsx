import { lazy, Suspense, useEffect, useState } from 'react';
import { cx } from './components/ui';
import { useApp } from './data/AppContext';
import { BillsPage } from './pages/BillsPage';
import { CalendarPage } from './pages/CalendarPage';
import { PricesPage } from './pages/PricesPage';
import { SetupPage } from './pages/SetupPage';
import { SignInPage, Wordmark } from './pages/SignInPage';
import { TodayPage } from './pages/TodayPage';

const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));

const TABS = [
  { id: 'today', label: 'Today', glyph: '✦' },
  { id: 'calendar', label: 'Calendar', glyph: '▦' },
  { id: 'bills', label: 'Bills', glyph: '⁂' },
  { id: 'prices', label: 'Prices', glyph: '⬡' },
  { id: 'settings', label: 'Settings', glyph: '⌘' },
] as const;
type Tab = (typeof TABS)[number]['id'];

const readTab = (): Tab => {
  const h = location.hash.replace('#', '');
  return (TABS.find((t) => t.id === h)?.id ?? 'today') as Tab;
};

export function App() {
  const { phase, data, error, preview, account } = useApp();
  const [tab, setTab] = useState<Tab>(readTab);

  useEffect(() => {
    const onHash = () => setTab(readTab());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useReminderTokenRefresh(phase === 'ready' && !preview && !!data.settings?.reminderEnabled, account?.uid);

  const go = (t: string) => {
    location.hash = t;
    window.scrollTo({ top: 0 });
  };

  if (phase === 'loading') return <Splash />;
  if (phase === 'signed-out') return <SignInPage />;
  if (!data.settings) return <SetupPage />;

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      {/* Side rail on tablet/laptop */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line md:flex">
        <div className="border-b border-line px-5 py-5">
          <Wordmark small />
        </div>
        <nav className="flex-1 py-2" aria-label="Main">
          {TABS.map((t) => (
            <a
              key={t.id}
              href={`#${t.id}`}
              aria-current={tab === t.id ? 'page' : undefined}
              className={cx(
                'group flex items-center gap-3 border-b border-line/60 px-5 py-3.5 transition-colors duration-300',
                tab === t.id ? 'bg-ink text-on-ink' : 'text-text hover:bg-surface',
              )}
            >
              <span className={cx('grid h-8 w-8 place-items-center border text-sm', tab === t.id ? 'border-on-ink/30 text-coral' : 'border-line text-ink group-hover:text-coral')}>
                {t.glyph}
              </span>
              <span className="display text-sm font-extrabold tracking-wide uppercase">{t.label}</span>
            </a>
          ))}
        </nav>
        <div className="border-t border-line px-5 py-4 text-xs text-muted">
          {preview ? 'Preview · this browser only' : `Synced · ${account?.email}`}
        </div>
      </aside>

      <div className="min-w-0">
        {/* Top bar on phone */}
        <header className="pt-safe sticky top-0 z-30 border-b border-line bg-ivory/85 backdrop-blur-md md:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <Wordmark small />
            {preview && <span className="label border border-line px-1.5 text-muted">Preview</span>}
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-4 pt-6 pb-32 md:px-10 md:pt-10 md:pb-16">
          {error && (
            <div className="mb-4 border-l-2 border-coral bg-coral-soft px-4 py-3 text-sm">
              Sync problem: {error}. Your changes are saved on this device and will sync when it's fixed.
            </div>
          )}
          <div key={tab}>
            {tab === 'today' && <TodayPage go={go} />}
            {tab === 'calendar' && <CalendarPage />}
            {tab === 'bills' && <BillsPage />}
            {tab === 'prices' && <PricesPage />}
            {tab === 'settings' && (
              <Suspense fallback={null}>
                <SettingsPage />
              </Suspense>
            )}
          </div>
        </main>

        {/* Bottom tab bar on phone */}
        <nav aria-label="Main" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 backdrop-blur-md md:hidden">
          <div className="grid grid-cols-5">
            {TABS.map((t) => (
              <a
                key={t.id}
                href={`#${t.id}`}
                aria-current={tab === t.id ? 'page' : undefined}
                className={cx('relative flex flex-col items-center gap-0.5 py-2.5 transition-colors', tab === t.id ? 'text-ink' : 'text-muted')}
              >
                <span className={cx('text-lg leading-none transition-transform duration-300 ease-spring', tab === t.id && 'scale-110 text-coral')}>{t.glyph}</span>
                <span className="text-[10px] font-semibold tracking-wide uppercase">{t.label}</span>
                <span className={cx('absolute top-0 h-0.5 bg-coral transition-all duration-500 ease-out-expo', tab === t.id ? 'w-8' : 'w-0')} />
              </a>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}

function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <div className="animate-pulse">
        <Wordmark />
      </div>
    </div>
  );
}

/** Keep this device's push token fresh and show reminders while the app is open. */
function useReminderTokenRefresh(active: boolean, uid?: string) {
  useEffect(() => {
    if (!active || !uid || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    let stop = () => {};
    import('./lib/push').then(async (m) => {
      if ((await m.pushStatus()) !== 'granted') return;
      m.saveToken(uid).catch(() => {});
      stop = await m.listenForeground();
    });
    return () => stop();
  }, [active, uid]);
}
