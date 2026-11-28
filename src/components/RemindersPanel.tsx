import { useEffect, useRef, useState } from 'react';
import { REMINDER_INFO, REMINDER_KINDS, messageFor, prefsOf, type ReminderKind, type ReminderPrefs } from '../../api/_lib/plan';
import { useReady } from '../data/AppContext';
import { isFirebaseConfigured } from '../firebase';
import { lineFor } from '../lib/billing';
import { weekday } from '../lib/dates';
import type { PushStatus } from '../lib/push';
import { Button, Card, Label, Notice, Toggle, cx, inputCls } from './ui';

const GLYPH: Record<ReminderKind, string> = { breakfast: '◐', lunch: '●', dinner: '◑', daily: '✦', payday: '⁂' };

/** Settings → Reminders: push on/off, then each reminder with its own time and a preview. */
export function RemindersPanel() {
  const { settings, store, account, preview, data, today } = useReady();
  const prefs = prefsOf(settings);
  const [status, setStatus] = useState<PushStatus | 'loading'>('loading');
  const [msg, setMsg] = useState<string | null>(null);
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
    });
  }, [preview]);

  const pushOn = settings.reminderEnabled && status === 'granted';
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
        if (!granted) {
          setMsg('Notifications are blocked. Allow them for this app in your phone or browser settings, then try again.');
          return;
        }
        await store.saveSettings({ reminderEnabled: true, reminders: prefs, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      } else {
        await m.disablePush(account.uid);
        await store.saveSettings({ reminderEnabled: false });
      }
    } catch (e) {
      setMsg(`Couldn't set up notifications: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setMsg(null);
    setBusy(true);
    try {
      const sent = await push.current!.sendTestReminder();
      setMsg(sent ? `Test sent to ${sent} device${sent === 1 ? '' : 's'}.` : 'No devices registered yet. Turn notifications off and on again.');
    } catch (e) {
      setMsg(`Test failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  /** Show what this reminder would say today, using today's real meals and prices. */
  async function previewOf(kind: ReminderKind) {
    const line = lineFor(today, data, settings);
    const m = messageFor(
      kind,
      {
        cancelled: line.cancelled,
        meals: line.meals,
        price: line.amounts,
        currency: settings.currency,
        weekday: kind === 'payday' ? 5 : weekday(today),
      },
      prefs,
    ) ?? {
      title: `No ${REMINDER_INFO[kind].label.toLowerCase()} reminder today`,
      body: `You're not having ${kind} today, so this one stays quiet.`,
    };
    setShown({ kind, ...m });
    if (pushOn && push.current) await push.current.showLocal(m.title, m.body, `tl-preview-${kind}`).catch(() => {});
  }

  const calendarHref = `/api/calendar?r=${REMINDER_KINDS.filter((k) => prefs[k].on)
    .map((k) => `${k}@${prefs[k].time}`)
    .join(',')}`;

  return (
    <Card className="p-5 md:p-6">
      <div className="mb-5">
        <h2 className="text-xl font-black text-ink uppercase">Reminders</h2>
        <p className="mt-1 text-sm text-muted">A nudge after each meal, so skipped meals get cancelled before they're billed.</p>
      </div>

      {/* Master switch */}
      <div className="flex flex-wrap items-center justify-between gap-4 border border-line bg-paper px-4 py-3">
        <div className="flex items-center gap-3">
          <Toggle checked={pushOn} disabled={!canToggle || busy} onChange={toggle} label="Push notifications" />
          <div>
            <div className="text-sm font-semibold">Push notifications {pushOn ? 'on' : 'off'}</div>
            <div className="text-xs text-muted">On this device · {settings.timezone}</div>
          </div>
        </div>
        {pushOn && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={test}>
            Send a test
          </Button>
        )}
      </div>

      <div className="mt-3 space-y-3">
        {status === 'needs-install' && (
          <Notice>
            On iPhone and iPad, notifications need the app on your Home Screen. In Safari, tap <b>Share</b> then <b>Add to Home Screen</b>, open
            Tiffin Ledger from there, and come back here.
          </Notice>
        )}
        {status === 'no-sw' && <Notice>Notifications work in the installed or deployed app, not the development server.</Notice>}
        {status === 'unsupported' && (
          <Notice>
            {preview || !isFirebaseConfigured
              ? 'Push needs the synced version (Google sign-in). The Calendar option below works anywhere.'
              : "This browser can't receive push notifications. Try Chrome, Edge, Firefox, or Safari on a Mac."}
          </Notice>
        )}
        {status === 'denied' && <Notice tone="coral">Notifications are blocked for this app. Allow them in your phone or browser settings.</Notice>}
        {msg && <Notice tone="coral">{msg}</Notice>}
      </div>

      {/* Each reminder */}
      <div className="mt-5 border-t border-line">
        {REMINDER_KINDS.map((kind) => {
          const rule = prefs[kind];
          const info = REMINDER_INFO[kind];
          return (
            <div key={kind} className={cx('flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-3', !rule.on && 'opacity-60')}>
              <Toggle checked={rule.on} onChange={(on) => save({ ...prefs, [kind]: { ...rule, on } })} label={`${info.label} reminder`} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 font-semibold">
                  <span className="text-ink" aria-hidden>
                    {GLYPH[kind]}
                  </span>
                  {info.label}
                  {kind === 'payday' && <span className="label text-coral-deep">Fri</span>}
                </div>
                <div className="text-xs text-muted">{info.hint}</div>
              </div>
              <input
                type="time"
                aria-label={`${info.label} reminder time`}
                className={`${inputCls} w-32!`}
                value={rule.time}
                disabled={!rule.on}
                onChange={(e) => e.target.value && save({ ...prefs, [kind]: { ...rule, time: e.target.value } }, kind)}
              />
              <Button size="sm" variant="plain" onClick={() => previewOf(kind)}>
                Preview
              </Button>
            </div>
          );
        })}
      </div>

      {shown && (
        <div className="mt-4 flex items-start gap-3 rounded-[20px] border border-line bg-surface p-3 shadow-sm" role="status">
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
              <span className="shrink-0 text-xs text-muted">{prefs[shown.kind].time}</span>
            </div>
            <div className="text-sm">{shown.body}</div>
          </div>
          <button type="button" aria-label="Close preview" className="cursor-pointer text-muted hover:text-coral" onClick={() => setShown(null)}>
            ✕
          </button>
        </div>
      )}
      {shown && (
        <p className="mt-2 text-xs text-muted">
          {pushOn ? 'Also sent to this device as a real notification.' : 'Turn on push notifications to see previews as real notifications.'}
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border border-line px-4 py-3">
        <div className="flex items-center gap-3">
          <Toggle checked={prefs.onlyMeals} onChange={(onlyMeals) => save({ ...prefs, onlyMeals })} label="Only meals I'm having" />
          <div>
            <div className="text-sm font-semibold">Only for meals I'm having</div>
            <div className="text-xs text-muted">No lunch reminder on a day you skipped lunch or cancelled</div>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">Or use your phone's Calendar</div>
          <p className="text-xs text-muted">Adds an alarm for each reminder that's on. Works on any phone, even without notifications.</p>
          <Label className="mt-1">
            {REMINDER_KINDS.filter((k) => prefs[k].on)
              .map((k) => `${REMINDER_INFO[k].label} ${prefs[k].time}`)
              .join(' · ') || 'No reminders on'}
          </Label>
        </div>
        <a
          href={calendarHref}
          target="_blank"
          rel="noopener"
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-line px-5 text-sm font-semibold transition-colors hover:border-ink hover:text-ink"
        >
          ▦ Add to Calendar
        </a>
      </div>
    </Card>
  );
}
