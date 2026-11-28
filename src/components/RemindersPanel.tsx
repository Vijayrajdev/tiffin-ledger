import { useEffect, useRef, useState } from 'react';
import { REMINDER_INFO, REMINDER_KINDS, messageFor, prefsOf, type ReminderKind, type ReminderPrefs } from '../../api/_lib/plan';
import { useReady } from '../data/AppContext';
import { isFirebaseConfigured } from '../firebase';
import { lineFor, paydayOf } from '../lib/billing';
import { WEEKDAY_LONG, weekday } from '../lib/dates';
import type { PushStatus } from '../lib/push';
import { Button, Card, Notice, Toggle, cx } from './ui';

const GLYPH: Record<ReminderKind, string> = { breakfast: '◐', lunch: '●', dinner: '◑', daily: '✦', payday: '⁂' };

/** Settings → Reminders: push on/off for this device, then each reminder with its own time. */
export function RemindersPanel() {
  const { settings, store, account, preview, data, today } = useReady();
  const prefs = prefsOf(settings);
  const payday = paydayOf(settings);
  const [status, setStatus] = useState<PushStatus | 'loading'>('loading');
  const [registered, setRegistered] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ink' | 'coral'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<{ kind: ReminderKind; title: string; body: string } | null>(null);
  const push = useRef<typeof import('../lib/push') | null>(null);

  useEffect(() => {
    if (preview || !isFirebaseConfigured) {
      setStatus('unsupported');
      return;
    }
    import('../lib/push').then(async (m) => {
      push.current = m;
      setStatus(await m.pushStatus());
      setRegistered(m.isRegisteredHere());
    });
  }, [preview]);

  const pushOn = settings.reminderEnabled && status === 'granted' && registered;
  const canToggle = status === 'default' || status === 'granted' || (status === 'denied' && settings.reminderEnabled);

  function save(next: ReminderPrefs, resetLog?: ReminderKind) {
    void store.saveSettings({
      reminders: next,
      reminderTime: next.daily.time,
      ...(resetLog ? { reminderLog: { [resetLog]: '' } } : {}),
    });
  }

  async function toggle(on: boolean) {
    setMsg(null);
    const m = push.current;
    if (!m || !account) return;
    setBusy(true);
    try {
      if (on) {
        const granted = await m.enablePush(account.uid);
        setStatus(await m.pushStatus());
        setRegistered(m.isRegisteredHere());
        if (!granted) {
          setMsg({ tone: 'coral', text: 'Notifications are blocked. Allow them for Tiffin Ledger in your phone’s Settings → Notifications, then try again.' });
          return;
        }
        await store.saveSettings({ reminderEnabled: true, reminders: prefs, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
        setMsg({ tone: 'ink', text: 'This device is set up. Tap “Send a test” to check.' });
      } else {
        await m.disablePush(account.uid);
        setRegistered(false);
        await store.saveSettings({ reminderEnabled: false });
      }
    } catch (e) {
      setMsg({ tone: 'coral', text: `Couldn't set up notifications: ${(e as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setMsg(null);
    setBusy(true);
    try {
      // Re-save this device first, in case the browser rotated its push token.
      if (account) await push.current!.saveToken(account.uid).catch(() => {});
      const r = await push.current!.sendTestReminder();
      if (!r.devices) setMsg({ tone: 'coral', text: 'No devices are registered. Turn notifications off and on again on this device.' });
      else if (r.sent === r.devices) setMsg({ tone: 'ink', text: `Sent to ${r.sent} device${r.sent > 1 ? 's' : ''}. It should arrive within a few seconds.` });
      else
        setMsg({
          tone: 'coral',
          text: `Sent to ${r.sent} of ${r.devices} devices. ${r.errors.some((e) => /not-registered|invalid/.test(e)) ? 'Old devices were removed; turn notifications off and on again on this device.' : `Error: ${r.errors[0]}`}`,
        });
    } catch (e) {
      setMsg({ tone: 'coral', text: `Test failed: ${(e as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  /** Show what this reminder would say today, using today's real meals and prices. */
  async function previewOf(kind: ReminderKind) {
    const line = lineFor(today, data, settings);
    const m = messageFor(
      kind,
      { cancelled: line.cancelled, meals: line.meals, price: line.amounts, currency: settings.currency, weekday: kind === 'payday' ? payday : weekday(today), payday },
      prefs,
    ) ?? {
      title: `No ${REMINDER_INFO[kind].label.toLowerCase()} reminder today`,
      body: `You're not having ${kind} today, so this one stays quiet.`,
    };
    setShown({ kind, ...m });
    if (pushOn && push.current) await push.current.showLocal(m.title, m.body, `tl-preview-${kind}`).catch(() => {});
  }

  const onKinds = REMINDER_KINDS.filter((k) => prefs[k].on);
  const calendarHref = `/api/calendar?r=${onKinds.map((k) => `${k}@${prefs[k].time}`).join(',')}&p=${payday}`;

  return (
    <Card className="overflow-hidden">
      <div className="px-4 pt-5 pb-4 sm:px-6">
        <h2 className="text-xl font-black text-ink uppercase">Reminders</h2>
        <p className="mt-1 text-sm text-muted">A nudge after each meal, so a skipped meal gets cancelled before it's billed.</p>
      </div>

      {/* This device */}
      <div className="bg-ink px-4 py-4 text-on-ink sm:px-6">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="label opacity-70">This device</div>
            <div className="text-lg leading-tight font-semibold">Notifications {pushOn ? 'on' : 'off'}</div>
          </div>
          <Toggle checked={pushOn} disabled={!canToggle || busy} onChange={toggle} label="Notifications on this device" />
        </div>
        {pushOn && (
          <button
            type="button"
            disabled={busy}
            onClick={test}
            className="mt-3 inline-flex h-10 cursor-pointer items-center rounded-full border border-on-ink/40 px-4 text-sm font-semibold transition-colors hover:bg-on-ink/10 disabled:opacity-50"
          >
            {busy ? 'Sending…' : 'Send a test'}
          </button>
        )}
      </div>

      <div className="space-y-3 px-4 pt-3 sm:px-6 empty:hidden">
        {status === 'needs-install' && (
          <Notice>
            On iPhone, notifications only work in the Home Screen app. In Safari tap <b>Share → Add to Home Screen</b>, then open Tiffin Ledger from your
            Home Screen and turn them on here.
          </Notice>
        )}
        {status === 'no-sw' && <Notice>Notifications work in the installed app, not the development server.</Notice>}
        {status === 'unsupported' && (
          <Notice>
            {preview || !isFirebaseConfigured
              ? 'Notifications need the synced version (Google sign-in). The Calendar option below works anywhere.'
              : "This browser can't receive notifications. Use the Home Screen app on iPhone, or Chrome on Android."}
          </Notice>
        )}
        {status === 'denied' && (
          <Notice tone="coral">
            Notifications are blocked. On iPhone open <b>Settings → Notifications → Tiffin Ledger</b> and allow them, then come back.
          </Notice>
        )}
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      </div>

      {/* Each reminder */}
      <ul className="mt-3">
        {REMINDER_KINDS.map((kind) => {
          const rule = prefs[kind];
          const info = REMINDER_INFO[kind];
          const sentToday = settings.reminderLog?.[kind] === today;
          return (
            <li key={kind} className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-x-3 gap-y-2 border-t border-line px-4 py-3.5 sm:px-6">
              <span
                aria-hidden
                className={cx(
                  'grid h-10 w-10 place-items-center text-lg transition-colors',
                  rule.on ? (kind === 'payday' ? 'bg-coral text-night' : 'bg-ink text-on-ink') : 'border border-line text-muted',
                )}
              >
                {GLYPH[kind]}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 font-semibold">
                  {info.label}
                  {sentToday && rule.on && <span className="label text-[9.5px] text-ink">✓ sent today</span>}
                </div>
                <div className="text-xs text-pretty text-muted">{kind === 'payday' ? `Every ${WEEKDAY_LONG[payday]}: time to settle the bill` : info.hint}</div>
              </div>
              <Toggle checked={rule.on} onChange={(on) => save({ ...prefs, [kind]: { ...rule, on } })} label={`${info.label} reminder`} />

              <div className={cx('col-start-2 col-end-4 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1', !rule.on && 'pointer-events-none opacity-40')}>
                <label className="relative">
                  <span className="sr-only">{info.label} time</span>
                  <input
                    type="time"
                    value={rule.time}
                    disabled={!rule.on}
                    onChange={(e) => e.target.value && save({ ...prefs, [kind]: { ...rule, time: e.target.value } }, kind)}
                    className="tabular h-10 w-[7.75rem] min-w-0 rounded-full sm:w-[8.75rem] border border-line bg-paper px-3 text-center text-base font-semibold text-ink outline-none focus:border-ink"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => previewOf(kind)}
                  className="ml-auto h-10 cursor-pointer rounded-full px-3 text-sm font-semibold text-ink hover:text-coral-deep"
                >
                  Preview
                </button>
              </div>
            </li>
          );
        })}
        <li className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-x-3 border-t border-line px-4 py-3.5 sm:px-6">
          <span aria-hidden className="grid h-10 w-10 place-items-center border border-line text-muted">
            ⌀
          </span>
          <div className="min-w-0">
            <div className="font-semibold">Only for meals I'm having</div>
            <div className="text-xs text-muted">Stay quiet about skipped meals and cancelled days</div>
          </div>
          <Toggle checked={prefs.onlyMeals} onChange={(onlyMeals) => save({ ...prefs, onlyMeals })} label="Only meals I'm having" />
        </li>
      </ul>

      {shown && (
        <div className="border-t border-line bg-surface px-4 py-4 sm:px-6" role="status">
          <div className="label mb-2 text-muted">Preview · {prefs[shown.kind].time}</div>
          <div className="flex items-start gap-3 rounded-[20px] bg-paper p-3 shadow-[0_6px_20px_-12px_var(--color-ink)]">
            <svg viewBox="0 0 64 64" className="h-9 w-9 shrink-0 rounded-[9px]" aria-hidden>
              <rect width="64" height="64" fill="#226192" />
              <path d="M22 14h20" stroke="#ef8557" strokeWidth="4" strokeLinecap="round" />
              <path d="M26 14v6M38 14v6" stroke="#f7f4ee" strokeWidth="3" />
              <rect x="15" y="21" width="34" height="9" rx="2" fill="#f7f4ee" />
              <rect x="15" y="33" width="34" height="9" rx="2" fill="#f7f4ee" />
              <rect x="15" y="45" width="34" height="9" rx="2" fill="#ef8557" />
            </svg>
            <div className="min-w-0 flex-1">
              <div className="flex justify-between gap-2">
                <span className="font-semibold">{shown.title}</span>
                <span className="shrink-0 text-xs text-muted">now</span>
              </div>
              <div className="text-sm">{shown.body}</div>
            </div>
            <button type="button" aria-label="Close preview" className="cursor-pointer px-1 text-muted hover:text-coral" onClick={() => setShown(null)}>
              ✕
            </button>
          </div>
          <p className="mt-2 text-xs text-muted">{pushOn ? 'Also shown on this device as a real notification.' : 'Turn on notifications above to see previews as real notifications.'}</p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-4 sm:px-6">
        <div className="min-w-0 flex-[1_1_14rem]">
          <div className="text-sm font-semibold">Also add them to your Calendar</div>
          <p className="text-xs text-muted">{onKinds.length ? onKinds.map((k) => `${REMINDER_INFO[k].label} ${prefs[k].time}`).join(' · ') : 'No reminders on'}</p>
        </div>
        <a
          href={calendarHref}
          target="_blank"
          rel="noopener"
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full border border-line px-4 text-sm font-semibold transition-colors hover:border-ink hover:text-ink"
        >
          ▦ Add to Calendar
        </a>
      </div>
      {!pushOn && status === 'granted' && settings.reminderEnabled && (
        <div className="px-4 pb-4 sm:px-6">
          <Button size="sm" variant="ghost" onClick={() => toggle(true)}>
            Register this device again
          </Button>
        </div>
      )}
    </Card>
  );
}
