import { useEffect, useState } from 'react';
import { Button, Kicker, Notice } from '../components/ui';
import { useApp } from '../data/AppContext';
import { isFirebaseConfigured } from '../firebase';

const STEPS = [
  { n: '01', glyph: '✦', title: 'Usual meals, counted', body: 'Set your usual breakfast, lunch and dinner once. Cancel only what you skip.' },
  { n: '02', glyph: '▦', title: 'Every day on a calendar', body: 'See plain, egg, skipped and cancelled days at a glance.' },
  { n: '03', glyph: '⇢', title: 'Settled on payday', body: 'Friday or any day you choose. One week, two, or a month; one tap makes the PDF.' },
];

export function SignInPage() {
  const { startPreview } = useApp();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    import('../data/auth').then(async (m) => {
      const err = await m.redirectError();
      if (err) setError(err);
    });
  }, []);

  async function signIn() {
    setError(null);
    setBusy(true);
    try {
      const { signInWithGoogle } = await import('../data/auth');
      await signInWithGoogle();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="px-safe pt-safe mx-auto flex min-h-dvh max-w-5xl flex-col md:px-8">
      <div className="flex items-center justify-between py-5">
        <Wordmark />
        <span className="label hidden text-muted sm:block">Meal bills · Cloud kitchen</span>
      </div>

      <main className="flex flex-1 flex-col justify-center py-10">
        <Kicker className="mb-8 max-w-[16rem] animate-fade-up">Tiffin Ledger · Your meal bill, kept honest</Kicker>
        <h1 className="animate-fade-up text-[clamp(2.8rem,12vw,6.2rem)] leading-[0.86] font-black text-ink uppercase">
          Every meal,
          <br />
          <span className="font-serif font-normal tracking-normal text-coral normal-case italic [font-stretch:100%]">counted.</span>
          <br />
          Every Friday,
          <br />
          settled.
        </h1>
        <div className="mt-6 label text-muted">Log / Bill / Share</div>

        <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center">
          {isFirebaseConfigured ? (
            <Button variant="coral" size="lg" disabled={busy} onClick={signIn} className="sm:min-w-64">
              <GoogleG /> {busy ? 'Signing in…' : 'Continue with Google'}
            </Button>
          ) : (
            <Button variant="coral" size="lg" onClick={startPreview} className="sm:min-w-64">
              Try it now · Preview →
            </Button>
          )}
          <span className="text-sm text-muted">
            {isFirebaseConfigured ? 'Syncs across your phone, tablet and laptop.' : 'Firebase isn’t connected yet, so data stays in this browser.'}
          </span>
        </div>
        {error && (
          <div className="mt-4 max-w-xl">
            <Notice tone="coral">{error}</Notice>
          </div>
        )}

        <div className="mt-16 grid grid-cols-1 border-t border-l border-line md:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.n} className="border-r border-b border-line p-6">
              <div className="flex items-center justify-between">
                <span className="grid h-9 w-9 place-items-center border border-line text-ink">{s.glyph}</span>
                <span className="label text-muted">{s.n} / 03</span>
              </div>
              <h2 className="mt-6 text-lg leading-tight font-black text-ink uppercase">{s.title}</h2>
              <p className="mt-2 text-sm text-muted">{s.body}</p>
            </div>
          ))}
        </div>
      </main>
      <footer className="pb-safe py-6 font-serif text-muted italic">“Pay for what you ate. Nothing more.”</footer>
    </div>
  );
}

export function Wordmark({ small }: { small?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark className={small ? 'h-7 w-7' : 'h-8 w-8'} />
      <span className={`display font-black text-ink uppercase ${small ? 'text-base' : 'text-lg'} leading-none`}>
        Tiffin<span className="font-serif font-normal tracking-normal text-coral normal-case italic [font-stretch:100%]"> Ledger</span>
      </span>
    </div>
  );
}

/** A three-tier tiffin carrier drawn as stacked ledger lines. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" fill="var(--color-ink)" />
      <path d="M22 14h20" stroke="var(--color-coral)" strokeWidth="4" strokeLinecap="round" />
      <path d="M26 14v6M38 14v6" stroke="var(--color-on-ink)" strokeWidth="3" />
      <rect x="15" y="21" width="34" height="9" rx="2" fill="var(--color-on-ink)" />
      <rect x="15" y="33" width="34" height="9" rx="2" fill="var(--color-on-ink)" />
      <rect x="15" y="45" width="34" height="9" rx="2" fill="var(--color-coral)" />
    </svg>
  );
}

function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
