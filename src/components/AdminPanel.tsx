import { useEffect, useState } from 'react';
import { useApp } from '../data/AppContext';
import { PLAN_LABEL, type AccessRecord, type AccessStatus } from '../data/access';
import { fmtDayFull, toISO } from '../lib/dates';
import { Button, Card, Notice, cx } from './ui';

/** Live list of everyone who has signed in (admins only; the rules refuse anyone else). */
export function useAccessList(enabled: boolean): AccessRecord[] | null {
  const [list, setList] = useState<AccessRecord[] | null>(null);
  useEffect(() => {
    if (!enabled) {
      setList(null);
      return;
    }
    let stop = () => {};
    let live = true;
    import('../data/access').then((a) => {
      if (!live) return;
      stop = a.watchAllAccess(setList, () => setList([]));
    });
    return () => {
      live = false;
      stop();
    };
  }, [enabled]);
  return list;
}

const GROUPS: { status: AccessStatus[]; title: string; accent: string; empty: string }[] = [
  { status: ['pending'], title: 'Waiting', accent: 'for you', empty: 'No one is waiting.' },
  { status: ['approved'], title: 'Approved', accent: 'using the app', empty: 'No approved users yet.' },
  { status: ['rejected', 'revoked'], title: 'Declined', accent: 'or paused', empty: 'Nobody here.' },
];

export function AdminPanel() {
  const { account, isAdmin } = useApp();
  const list = useAccessList(isAdmin);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (!isAdmin) return null;

  async function set(rec: AccessRecord, status: AccessStatus) {
    setError(null);
    setBusy(rec.uid);
    try {
      const { decide } = await import('../data/access');
      await decide(rec.uid, status, account?.email ?? 'admin');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const sorted = [...(list ?? [])].sort((a, b) => b.requestedAt - a.requestedAt);
  const pending = sorted.filter((r) => r.status === 'pending').length;

  return (
    <Card className="p-5 md:p-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-ink uppercase">People &amp; access</h2>
          <p className="mt-1 text-sm text-muted">New sign-ins wait here until you approve them. Approval is enforced by the database rules.</p>
        </div>
        <span className="label border border-coral px-2 py-0.5 text-coral-deep">Admin</span>
      </div>

      {list === null && <p className="text-sm text-muted">Loading…</p>}
      {error && (
        <div className="mb-4">
          <Notice tone="coral">{error}</Notice>
        </div>
      )}
      {pending > 0 && (
        <div className="mb-4">
          <Notice tone="coral">
            {pending} {pending === 1 ? 'person is' : 'people are'} waiting for approval.
          </Notice>
        </div>
      )}

      {list !== null &&
        GROUPS.map((g) => {
          const rows = sorted.filter((r) => g.status.includes(r.status));
          if (!rows.length && g.status[0] !== 'pending') return null;
          return (
            <section key={g.title} className="mb-6 last:mb-0">
              <h3 className="mb-2 text-sm font-black text-ink uppercase">
                {g.title}
                <span className="ml-2 font-serif text-base font-normal tracking-normal text-coral normal-case italic [font-stretch:100%]">
                  {g.accent}
                </span>
                <span className="tabular ml-2 text-xs font-normal text-muted">{rows.length}</span>
              </h3>
              {!rows.length && <p className="border-t border-line py-3 text-sm text-muted">{g.empty}</p>}
              <div className="border-t border-line">
                {rows.map((r) => {
                  const you = r.uid === account?.uid;
                  return (
                    <div key={r.uid} className="flex flex-wrap items-center gap-3 border-b border-line py-3">
                      {r.photoURL ? (
                        <img src={r.photoURL} alt="" referrerPolicy="no-referrer" className="h-10 w-10 shrink-0 rounded-full border border-line" />
                      ) : (
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink font-semibold text-on-ink">
                          {(r.name || r.email)[0]?.toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold">
                          {r.name || r.email}
                          {you && <span className="label ml-2 text-coral-deep">you</span>}
                        </div>
                        <div className="truncate text-xs text-muted">
                          {r.email} · {r.status === 'pending' ? 'asked' : r.status} {fmtDayFull(toISO(new Date(r.decidedAt ?? r.requestedAt)))} ·{' '}
                          {PLAN_LABEL[r.plan ?? 'free']}
                        </div>
                      </div>
                      {!you && (
                        <div className={cx('flex gap-2', busy === r.uid && 'pointer-events-none opacity-50')}>
                          {r.status !== 'approved' && (
                            <Button size="sm" variant="coral" onClick={() => set(r, 'approved')}>
                              ✓ Approve
                            </Button>
                          )}
                          {r.status === 'pending' && (
                            <Button size="sm" variant="ghost" onClick={() => set(r, 'rejected')}>
                              Decline
                            </Button>
                          )}
                          {r.status === 'approved' && (
                            <Button size="sm" variant="danger" onClick={() => set(r, 'revoked')}>
                              Revoke
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
    </Card>
  );
}
