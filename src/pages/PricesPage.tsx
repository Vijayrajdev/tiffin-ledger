import { useState } from 'react';
import { PriceInputs } from '../components/PriceInputs';
import { Button, Field, Modal, Notice, PageTitle, cx, inputCls } from '../components/ui';
import { useReady } from '../data/AppContext';
import { newId } from '../data/store';
import { emptyPriceSet, priceVersionFor, sortPrices } from '../lib/billing';
import { addDays, fmtDay, fmtDayFull } from '../lib/dates';
import { MEALS, MEAL_LABEL, type PriceSet, type PriceVersion } from '../lib/types';

export function PricesPage() {
  const { data, settings, store, today, fmt } = useReady();
  const versions = sortPrices(data.prices);
  const current = priceVersionFor(today, data.prices);
  const upcoming = versions.filter((v) => v.effectiveFrom > today).reverse();
  const [editing, setEditing] = useState(false);
  const [from, setFrom] = useState(today);
  const [draft, setDraft] = useState<PriceSet>(current?.prices ?? emptyPriceSet());
  const [remove, setRemove] = useState<PriceVersion | null>(null);
  const lastPaidTo = data.payments.reduce<string | null>((m, p) => (!m || p.to > m ? p.to : m), null);

  function openEditor() {
    setFrom(today);
    setDraft((versions[0] ?? current)?.prices ?? emptyPriceSet());
    setEditing(true);
  }

  function save() {
    const same = data.prices.find((v) => v.effectiveFrom === from);
    void store.savePrice({ id: same?.id ?? newId(), effectiveFrom: from, prices: draft, createdAt: Date.now() });
    setEditing(false);
  }

  return (
    <div>
      <PageTitle kicker="Prices · Set once, change any time" title="Prices" accent={current ? `since ${fmtDay(current.effectiveFrom)}` : 'not set'}>
        <Button variant="coral" onClick={openEditor}>
          ✦ Change prices
        </Button>
      </PageTitle>

      <div className="grid animate-fade-up grid-cols-1 border-t border-l border-line sm:grid-cols-3">
        {MEALS.map((m) => (
          <div key={m} className="border-r border-b border-line p-5">
            <div className="display text-lg font-black text-ink uppercase">{MEAL_LABEL[m]}</div>
            <div className="mt-3 flex items-end justify-between gap-4">
              <div>
                <div className="label text-muted">Plain</div>
                <div className="tabular text-2xl font-semibold">{fmt(current?.prices[m].plain ?? 0)}</div>
              </div>
              <div className="text-right">
                <div className="label text-coral-deep">With egg</div>
                <div className="tabular text-2xl font-semibold">{fmt(current?.prices[m].egg ?? 0)}</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {upcoming.length > 0 && (
        <div className="mt-4">
          <Notice>
            New prices start on {fmtDayFull(upcoming[0].effectiveFrom)}. Days before that keep today's prices.
          </Notice>
        </div>
      )}

      <section className="mt-10">
        <h2 className="mb-4 text-2xl font-black text-ink uppercase">
          History
          <span className="ml-3 font-serif text-xl font-normal text-coral normal-case italic [font-stretch:100%]">each day uses its own price</span>
        </h2>
        <div className="border-t border-line">
          {versions.map((v, i) => {
            const until = i > 0 ? addDays(versions[i - 1].effectiveFrom, -1) : null;
            const active = v.id === current?.id;
            return (
              <div key={v.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line py-4">
                <div className="min-w-44">
                  <div className={cx('font-semibold', active && 'text-ink')}>
                    {fmtDayFull(v.effectiveFrom)} → {until ? fmtDayFull(until) : 'now'}
                  </div>
                  <div className="label text-muted">{active ? 'In use today' : v.effectiveFrom > today ? 'Upcoming' : 'Earlier'}</div>
                </div>
                <div className="tabular flex flex-1 flex-wrap gap-x-5 gap-y-1 text-sm">
                  {MEALS.map((m) => (
                    <span key={m}>
                      <span className="text-muted">{MEAL_LABEL[m]}</span> {fmt(v.prices[m].plain)} / <span className="text-coral-deep">{fmt(v.prices[m].egg)}</span>
                    </span>
                  ))}
                </div>
                {versions.length > 1 && (
                  <Button size="sm" variant="plain" onClick={() => setRemove(v)}>
                    Delete
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <Modal open={editing} onClose={() => setEditing(false)} title="Change prices">
        <div className="space-y-5">
          <Field label="New prices start on" hint="Days before this date keep their old prices.">
            <input type="date" className={inputCls} value={from} min={settings.startDate} onChange={(e) => setFrom(e.target.value || today)} />
          </Field>
          <PriceInputs value={draft} onChange={setDraft} currency={settings.currency} />
          {lastPaidTo && from <= lastPaidTo && (
            <Notice tone="coral">
              Days up to {fmtDay(lastPaidTo)} are already paid. Any difference for those days is added to your next bill.
            </Notice>
          )}
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button variant="coral" onClick={save}>
              Save prices
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!remove} onClose={() => setRemove(null)} title="Delete prices">
        {remove && (
          <div className="space-y-4">
            <p className="text-sm">
              Delete the prices starting {fmtDayFull(remove.effectiveFrom)}? Those days will use the previous prices instead.
            </p>
            <div className="flex justify-end gap-3">
              <Button variant="ghost" onClick={() => setRemove(null)}>
                Keep
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  void store.deletePrice(remove.id);
                  setRemove(null);
                }}
              >
                Delete
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
