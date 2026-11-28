import { useEffect, useRef, useState } from 'react';
import { AdminPanel } from '../components/AdminPanel';
import { PaydayPicker } from '../components/PaydayPicker';
import { RemindersPanel } from '../components/RemindersPanel';
import { TemplateEditor } from '../components/TemplateEditor';
import { Button, Card, Field, Notice, PageTitle, Segmented, inputCls } from '../components/ui';
import { useReady } from '../data/AppContext';
import { PLAN_LABEL } from '../data/access';
import { isFirebaseConfigured } from '../firebase';
import { paydayOf, templateFor, withTemplate } from '../lib/billing';
import { WEEKDAY_LONG, fmtDayFull } from '../lib/dates';
import { downloadBlob } from '../lib/pdf';
import type { AppData, Settings, ThemePref } from '../lib/types';

export function SettingsPage() {
  const app = useReady();
  const { settings, store, data, today, account, preview, access, isAdmin } = app;

  return (
    <div>
      <PageTitle kicker="Settings · Yours to tune" title="Settings" />
      <div className="space-y-6">
        <AdminPanel />
        <RemindersPanel />
        <ProfileSection />
        <UsualMealsSection />

        <Card className="p-5 md:p-6">
          <SectionHead title="Appearance" />
          <Segmented<ThemePref>
            ariaLabel="Theme"
            value={settings.theme ?? 'system'}
            onChange={(theme) => void store.saveSettings({ theme })}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </Card>

        <BackupSection data={data} today={today} />

        <Card className="p-5 md:p-6">
          <SectionHead title="Account" />
          {preview ? (
            <div className="space-y-4">
              <Notice>
                Preview mode: your data stays in this browser only.{' '}
                {isFirebaseConfigured ? 'Sign in with Google to sync.' : 'Connect Firebase to sign in with Google and sync across devices.'}
              </Notice>
              <Button variant="ghost" onClick={app.leavePreview}>
                Leave preview
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {account?.photoURL && <img src={account.photoURL} alt="" className="h-10 w-10 rounded-full border border-line" referrerPolicy="no-referrer" />}
                <div>
                  <div className="font-semibold">{account?.name}</div>
                  <div className="text-sm text-muted">{account?.email} · synced</div>
                  <div className="mt-1 text-xs text-muted">
                    Plan: <b className="text-text">{PLAN_LABEL[access?.plan ?? 'free']}</b>
                    {isAdmin ? ' · Admin' : ''}
                  </div>
                </div>
              </div>
              <Button variant="ghost" onClick={() => import('../data/auth').then((m) => m.signOut())}>
                Sign out
              </Button>
            </div>
          )}
        </Card>
        <p className="pb-4 text-center font-serif text-lg text-muted italic">Tiffin Ledger · every meal, counted.</p>
      </div>
    </div>
  );
}

function SectionHead({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-5">
      <h2 className="text-xl font-black text-ink uppercase">{title}</h2>
      {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
    </div>
  );
}

function ProfileSection() {
  const { settings, store, data } = useReady();
  const save = (patch: Partial<Settings>) => void store.saveSettings(patch);
  return (
    <Card className="p-5 md:p-6">
      <SectionHead title="Bill details" sub="Shown on every PDF." />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name">
          <BlurInput value={settings.customerName} onCommit={(customerName) => save({ customerName })} />
        </Field>
        <Field label="Kitchen name">
          <BlurInput value={settings.kitchenName} onCommit={(kitchenName) => save({ kitchenName })} />
        </Field>
        <Field
          label="Billing starts on"
          hint={data.payments.length ? 'You already have paid bills. Changing this only affects unpaid days.' : 'Days before this are never billed.'}
        >
          <input
            type="date"
            className={inputCls}
            value={settings.startDate}
            onChange={(e) => e.target.value && save({ startDate: e.target.value })}
          />
        </Field>
        <Field label="Currency symbol">
          <BlurInput value={settings.currency} maxLength={4} onCommit={(currency) => save({ currency: currency || '₹' })} />
        </Field>
        <UpiField value={settings.kitchenUpi ?? ''} onCommit={(kitchenUpi) => save({ kitchenUpi })} />
        <div className="sm:col-span-2">
          <PaydayPicker
            value={paydayOf(settings)}
            onChange={(payday) => save({ payday })}
            hint={`You settle the bill every ${WEEKDAY_LONG[paydayOf(settings)]}. Bills already paid stay as they are.`}
          />
        </div>
      </div>
    </Card>
  );
}

function UsualMealsSection() {
  const { settings, store, today } = useReady();
  const current = templateFor(today, settings.templates);
  const [draft, setDraft] = useState(current);
  const [from, setFrom] = useState(today);
  const dirty = JSON.stringify(draft) !== JSON.stringify(current);
  const upcoming = settings.templates.filter((t) => t.effectiveFrom > today);

  useEffect(() => setDraft(templateFor(today, settings.templates)), [settings.templates, today]);

  return (
    <Card className="p-5 md:p-6">
      <SectionHead title="Usual meals" sub="Billed every day unless you cancel. Tap to switch Skip, Plain or Egg." />
      <TemplateEditor value={draft} onChange={setDraft} payday={paydayOf(settings)} />
      {upcoming.map((t) => (
        <div key={t.effectiveFrom} className="mt-3">
          <Notice>Different usual meals start on {fmtDayFull(t.effectiveFrom)}.</Notice>
        </div>
      ))}
      {dirty && (
        <div className="mt-5 flex flex-wrap items-end justify-end gap-3">
          <Field label="Apply from" hint="Earlier days keep the old usual meals.">
            <input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value || today)} />
          </Field>
          <Button variant="ghost" onClick={() => setDraft(current)}>
            Discard
          </Button>
          <Button
            variant="coral"
            onClick={() => void store.saveSettings({ templates: withTemplate(settings.templates, from, draft) })}
          >
            Save usual meals
          </Button>
        </div>
      )}
    </Card>
  );
}


function BackupSection({ data, today }: { data: AppData; today: string }) {
  const { store, preview } = useReady();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);

  function exportJson() {
    const blob = new Blob([JSON.stringify({ app: 'tiffin-ledger', version: 1, exportedAt: new Date().toISOString(), data }, null, 2)], {
      type: 'application/json',
    });
    downloadBlob(blob, `tiffin-ledger-backup-${today}.json`);
  }

  async function importJson(file: File) {
    try {
      const parsed = JSON.parse(await file.text());
      const d = parsed?.data as AppData | undefined;
      if (parsed?.app !== 'tiffin-ledger' || !d || !Array.isArray(d.prices) || !Array.isArray(d.payments)) throw new Error('Not a Tiffin Ledger backup');
      if (!confirm('Replace all your current data with this backup?')) return;
      await store.importAll({ settings: d.settings, prices: d.prices, days: d.days ?? {}, payments: d.payments });
      setMsg('Backup restored.');
    } catch (e) {
      setMsg(`Couldn't restore: ${(e as Error).message}`);
    }
  }

  return (
    <Card className="p-5 md:p-6">
      <SectionHead
        title="Backup"
        sub={preview ? 'Preview data lives only in this browser. Download a backup to keep it safe.' : 'Your data syncs automatically. A backup file is an extra copy you keep.'}
      />
      <div className="flex flex-wrap gap-3">
        <Button variant="ghost" onClick={exportJson}>
          ⇣ Download backup
        </Button>
        <Button variant="ghost" onClick={() => fileRef.current?.click()}>
          ⇡ Restore from file
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void importJson(f);
            e.target.value = '';
          }}
        />
      </div>
      {msg && (
        <div className="mt-3">
          <Notice>{msg}</Notice>
        </div>
      )}
    </Card>
  );
}

function UpiField({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [v, setV] = useState(value);
  const [bad, setBad] = useState(false);
  useEffect(() => setV(value), [value]);
  return (
    <Field
      label="Kitchen UPI ID (optional)"
      hint={
        bad ? (
          <span className="text-coral-deep">That doesn't look like a UPI ID. It should look like name@bank, e.g. ammaskitchen@okaxis.</span>
        ) : (
          'Adds a "Pay with UPI" button to Bills that opens GPay, PhonePe or Paytm with the amount filled in. Free, straight to the kitchen.'
        )
      }
    >
      <input
        className={inputCls}
        value={v}
        inputMode="email"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder="kitchen@okaxis"
        onChange={(e) => {
          setV(e.target.value);
          setBad(false);
        }}
        onBlur={async () => {
          const t = v.trim();
          if (t === value) return;
          const { isValidUpiId } = await import('../lib/upi');
          if (t && !isValidUpiId(t)) return setBad(true);
          onCommit(t);
        }}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
    </Field>
  );
}

function BlurInput({ value, onCommit, maxLength }: { value: string; onCommit: (v: string) => void; maxLength?: number }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <input
      className={inputCls}
      value={v}
      maxLength={maxLength}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v.trim() !== value && onCommit(v.trim())}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}
