import { useState } from 'react';
import { Button, Kicker, Notice } from '../components/ui';
import { useApp } from '../data/AppContext';
import { PLAN_LABEL } from '../data/access';
import { fmtDayFull, toISO } from '../lib/dates';
import { Wordmark } from './SignInPage';

/** Signed in, waiting for an admin. Updates live: approval opens the app straight away. */
export function AccessPage() {
  const { account, access, error } = useApp();
  const [busy, setBusy] = useState(false);
  const status = access?.status ?? 'pending';
  const blocked = status === 'rejected' || status === 'revoked';

  return (
    <div className="px-safe pt-safe mx-auto flex min-h-dvh max-w-3xl flex-col md:px-8">
      <div className="flex items-center justify-between py-5">
        <Wordmark />
      </div>

      <main className="flex flex-1 flex-col justify-center py-10">
        <Kicker className="mb-8 animate-fade-up">{blocked ? 'Access · Not active' : 'Access · Waiting for approval'}</Kicker>
        <h1 className="animate-fade-up text-[clamp(2.6rem,11vw,5.4rem)] leading-[0.88] font-black text-ink uppercase">
          {blocked ? (
            <>
              Not
              <br />
              <span className="font-serif font-normal tracking-normal text-coral normal-case italic [font-stretch:100%]">approved</span> yet.
            </>
          ) : (
            <>
              Almost
              <br />
              <span className="font-serif font-normal tracking-normal text-coral normal-case italic [font-stretch:100%]">there.</span>
            </>
          )}
        </h1>

        <p className="mt-6 max-w-xl text-lg text-muted">
          {blocked
            ? status === 'revoked'
              ? 'Your access to Tiffin Ledger has been paused by the admin. Your data is safe and comes back if access is restored.'
              : "The admin hasn't approved this account. If you think that's a mistake, ask them to take another look."
            : 'Tiffin Ledger is invite-only for now. The admin has been told you signed up. This page opens the app by itself the moment you’re approved, so you can leave it open or come back later.'}
        </p>

        <div className="mt-10 grid grid-cols-1 border-t border-l border-line sm:grid-cols-2">
          <div className="flex items-center gap-4 border-r border-b border-line p-5">
            {account?.photoURL ? (
              <img src={account.photoURL} alt="" referrerPolicy="no-referrer" className="h-12 w-12 rounded-full border border-line" />
            ) : (
              <span className="grid h-12 w-12 place-items-center rounded-full bg-ink font-semibold text-on-ink">{account?.name?.[0] ?? '?'}</span>
            )}
            <div className="min-w-0">
              <div className="truncate font-semibold">{account?.name || 'Signed in'}</div>
              <div className="truncate text-sm text-muted">{account?.email}</div>
            </div>
          </div>
          <div className="border-r border-b border-line p-5">
            <div className="label text-muted">Status</div>
            <div className="mt-1 flex items-center gap-2 font-semibold">
              <span className={`h-2.5 w-2.5 rounded-full ${blocked ? 'bg-coral-deep' : 'animate-pulse bg-coral'}`} />
              {status === 'pending' ? 'Waiting for the admin' : status === 'revoked' ? 'Access paused' : status === 'rejected' ? 'Not approved' : 'Approved'}
            </div>
            <div className="mt-1 text-xs text-muted">
              {access?.requestedAt ? `Requested ${fmtDayFull(toISO(new Date(access.requestedAt)))} · ` : ''}
              Plan: {PLAN_LABEL[access?.plan ?? 'free']}
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-4">
            <Notice tone="coral">{error}</Notice>
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Button
            variant="ghost"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const { signOut } = await import('../data/auth');
              await signOut().finally(() => setBusy(false));
            }}
          >
            Use a different account
          </Button>
          <span className="text-sm text-muted">Free during early access. No payment needed.</span>
        </div>
      </main>
      <footer className="pb-safe py-6 font-serif text-muted italic">“Pay for what you ate. Nothing more.”</footer>
    </div>
  );
}
