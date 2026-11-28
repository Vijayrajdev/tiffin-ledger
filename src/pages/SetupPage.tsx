import { useState } from 'react';
import { PaydayPicker } from '../components/PaydayPicker';
import { PriceInputs } from '../components/PriceInputs';
import { TemplateEditor } from '../components/TemplateEditor';
import { Button, Card, Field, Kicker, Notice, inputCls } from '../components/ui';
import { useApp } from '../data/AppContext';
import { newId } from '../data/store';
import { defaultTemplate, emptyPriceSet } from '../lib/billing';
import type { PriceSet, Settings } from '../lib/types';

/** First run: who you are, when billing starts, prices and usual meals. */
export function SetupPage() {
  const { store, account, today, data } = useApp();
  const [customerName, setCustomerName] = useState(account?.name && account.name !== 'Preview' ? account.name : '');
  const [kitchenName, setKitchenName] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [currency, setCurrency] = useState('₹');
  const [payday, setPayday] = useState(5);
  const [prices, setPrices] = useState<PriceSet>(emptyPriceSet());
  const [template, setTemplate] = useState(defaultTemplate());
  const [saving, setSaving] = useState(false);

  const hasPrice = Object.values(prices).some((p) => p.plain > 0 || p.egg > 0);
  const ok = customerName.trim() && kitchenName.trim() && startDate && hasPrice;

  async function finish() {
    if (!store || !ok) return;
    setSaving(true);
    try {
      // Prices first, so the app never shows a "set up" state with zero prices.
      if (data.prices.length === 0) await store.savePrice({ id: newId(), effectiveFrom: startDate, prices, createdAt: Date.now() });
      const settings: Settings = {
        customerName: customerName.trim(),
        kitchenName: kitchenName.trim(),
        startDate,
        payday,
        currency: currency.trim() || '₹',
        templates: [{ effectiveFrom: startDate, template }],
        reminderEnabled: false,
        reminderTime: '21:00',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
        theme: 'system',
      };
      await store.saveSettings(settings);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="px-safe mx-auto max-w-3xl pt-[calc(2.5rem+env(safe-area-inset-top))] pb-[calc(2.5rem+env(safe-area-inset-bottom))] md:pt-16">
      <Kicker className="mb-6">Set up · Takes a minute</Kicker>
      <h1 className="text-[clamp(2.4rem,9vw,4.6rem)] leading-[0.88] font-black text-ink uppercase">
        Let's set up
        <br />
        your <span className="font-serif font-normal tracking-normal text-coral normal-case italic [font-stretch:100%]">ledger</span>
      </h1>

      <div className="mt-10 space-y-8">
        <Step n="01" title="You and the kitchen">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Your name">
              <input className={inputCls} value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Shown on the bill" />
            </Field>
            <Field label="Kitchen name">
              <input className={inputCls} value={kitchenName} onChange={(e) => setKitchenName(e.target.value)} placeholder="e.g. Amma's Kitchen" />
            </Field>
            <Field label="Billing starts on" hint="The first day you pay for. Bills run from here to your payday.">
              <input type="date" className={inputCls} value={startDate} onChange={(e) => setStartDate(e.target.value || today)} />
            </Field>
            <Field label="Currency symbol">
              <input className={inputCls} value={currency} maxLength={4} onChange={(e) => setCurrency(e.target.value)} />
            </Field>
            <div className="sm:col-span-2">
              <PaydayPicker value={payday} onChange={setPayday} />
            </div>
          </div>
        </Step>

        <Step n="02" title="Prices">
          <p className="mb-4 text-sm text-muted">The price of each meal, plain or with egg. You can change these later; old days keep their old prices.</p>
          <PriceInputs value={prices} onChange={setPrices} currency={currency || '₹'} />
        </Step>

        <Step n="03" title="Your usual meals">
          <p className="mb-4 text-sm text-muted">
            These are billed every day unless you cancel. Tap a cell to switch between Skip, Plain and Egg. Tap a column heading to set every day at once.
          </p>
          <TemplateEditor value={template} onChange={setTemplate} payday={payday} />
        </Step>

        {!ok && <Notice>Add your name, the kitchen's name and at least one price to continue.</Notice>}
        <div className="flex justify-end">
          <Button variant="coral" size="lg" disabled={!ok || saving} onClick={finish}>
            {saving ? 'Saving…' : 'Start tracking →'}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Step({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <Card className="animate-fade-up p-5 md:p-6">
      <div className="mb-5 flex items-baseline gap-3">
        <span className="font-serif text-3xl text-coral italic">{n}</span>
        <h2 className="text-xl font-black text-ink uppercase">{title}</h2>
      </div>
      {children}
    </Card>
  );
}
