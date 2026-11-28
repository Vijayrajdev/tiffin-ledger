import { useEffect, useState } from 'react';
import { useReady } from '../data/AppContext';
import { isChangedFromUsual, lineFor, mealsForDate, paymentCovering, priceVersionFor, usualMeals } from '../lib/billing';
import { fmtRange } from '../lib/dates';
import { CHOICE_LABEL, MEALS, MEAL_LABEL, type DayMeals, type DayOverride, type MealChoice, type MealKey } from '../lib/types';
import { Button, Label, Notice, Segmented, Toggle, cx, inputCls } from './ui';

const MEAL_GLYPH: Record<MealKey, string> = { breakfast: '◐', lunch: '●', dinner: '◑' };

/** Edit one day: cancel it, or change any meal from the usual. Saves immediately. */
export function DayEditor({ date, compact }: { date: string; compact?: boolean }) {
  const { data, settings, store, fmt } = useReady();
  const override = data.days[date];
  const usual = usualMeals(date, settings);
  const meals = mealsForDate(date, settings, { ...override, cancelled: false } as DayOverride);
  const cancelled = !!override?.cancelled;
  const line = lineFor(date, data, settings);
  const prices = priceVersionFor(date, data.prices)?.prices;
  const paid = paymentCovering(date, data.payments);
  const beforeStart = date < settings.startDate;
  const changed = isChangedFromUsual(date, settings, override) || !!override?.note;

  const [note, setNote] = useState(override?.note ?? '');
  useEffect(() => setNote(override?.note ?? ''), [override?.note, date]);

  function save(next: { meals?: DayMeals; cancelled?: boolean; note?: string }) {
    const m = next.meals ?? meals;
    const diff: Partial<DayMeals> = {};
    for (const k of MEALS) if (m[k] !== usual[k]) diff[k] = m[k];
    const c = next.cancelled ?? cancelled;
    const n = (next.note ?? note).trim();
    const o: DayOverride = { date };
    if (c) o.cancelled = true;
    if (Object.keys(diff).length) o.meals = diff;
    if (n) o.note = n;
    store.setDay(date, o.cancelled || o.meals || o.note ? o : null);
  }

  const setMeal = (k: MealKey, v: MealChoice) => save({ meals: { ...meals, [k]: v }, cancelled: false });

  return (
    <div className="space-y-4">
      {beforeStart && <Notice>This day is before your billing start date, so it isn't billed.</Notice>}
      {paid && (
        <Notice tone="coral">
          Already paid in Bill #{paid.billNo} ({fmtRange(paid.from, paid.to)}). If you change this day, the difference is added to
          or taken off your next bill.
        </Notice>
      )}
      {!prices && !beforeStart && <Notice tone="coral">No prices are set for this date yet. Add them on the Prices screen.</Notice>}

      <div className={cx('grid gap-3', !compact && '@3xl:grid-cols-3')}>
        {MEALS.map((k) => (
          <div key={k} className={cx('border border-line bg-paper p-3 transition-opacity', cancelled && 'opacity-40')}>
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-ink" aria-hidden>
                  {MEAL_GLYPH[k]}
                </span>
                <span className="display text-sm font-extrabold tracking-wide text-ink uppercase">{MEAL_LABEL[k]}</span>
              </div>
              {meals[k] !== usual[k] && !cancelled && (
                <span className="label text-coral-deep">usual: {CHOICE_LABEL[usual[k]]}</span>
              )}
            </div>
            <Segmented<MealChoice>
              ariaLabel={`${MEAL_LABEL[k]} for this day`}
              value={cancelled ? 'none' : meals[k]}
              disabled={cancelled}
              onChange={(v) => setMeal(k, v)}
              options={(['none', 'plain', 'egg'] as MealChoice[]).map((c) => ({
                value: c,
                label: CHOICE_LABEL[c],
                sub: c === 'none' ? '—' : prices ? fmt(prices[k][c]) : '',
              }))}
            />
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border border-line bg-paper px-4 py-3">
        <div className="flex items-center gap-3">
          <Toggle checked={cancelled} onChange={(v) => save({ cancelled: v })} label="Cancel the whole day" />
          <div>
            <div className="text-sm font-semibold">Cancel whole day</div>
            <div className="text-xs text-muted">Kitchen closed, away, or no meals today</div>
          </div>
        </div>
        <div className="text-right">
          <Label>Day total</Label>
          <div className={cx('tabular text-2xl font-semibold', cancelled ? 'text-muted line-through' : 'text-ink')}>
            {fmt(beforeStart ? 0 : line.total)}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1">
          <Label className="mb-1.5">Note (shows on the bill)</Label>
          <input
            className={inputCls}
            value={note}
            maxLength={120}
            placeholder="e.g. extra chapati, late delivery"
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => note.trim() !== (override?.note ?? '') && save({ note })}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
        </label>
        {changed && (
          <Button variant="ghost" size="md" onClick={() => store.setDay(date, null)}>
            ↺ Back to usual
          </Button>
        )}
      </div>
    </div>
  );
}
