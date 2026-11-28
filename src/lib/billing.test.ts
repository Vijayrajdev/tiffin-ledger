import { describe, expect, it } from 'vitest';
import {
  ALL_PLAIN,
  NO_MEALS,
  buildLines,
  defaultTemplate,
  draftBill,
  mealsForDate,
  paydayOf,
  periodPresets,
  priceVersionFor,
  summarize,
  unpaidFrom,
  withTemplate,
} from './billing';
import { endOfMonth, fridayOnOrAfter, monthGrid, weekday } from './dates';
import type { AppData, Payment, PriceSet, PriceVersion, Settings } from './types';

const P1: PriceSet = {
  breakfast: { plain: 40, egg: 55 },
  lunch: { plain: 80, egg: 100 },
  dinner: { plain: 70, egg: 90 },
};
const P2: PriceSet = {
  breakfast: { plain: 45, egg: 60 },
  lunch: { plain: 90, egg: 110 },
  dinner: { plain: 75, egg: 95 },
};

// 2026-11-21 is a Saturday.
const settings: Settings = {
  customerName: 'Test',
  kitchenName: 'Kitchen',
  startDate: '2026-11-21',
  currency: '₹',
  templates: [{ effectiveFrom: '2026-11-21', template: defaultTemplate() }],
  reminderEnabled: false,
  reminderTime: '21:00',
  timezone: 'Asia/Kolkata',
  theme: 'system',
};

const price = (id: string, effectiveFrom: string, prices: PriceSet, createdAt = 1): PriceVersion => ({
  id,
  effectiveFrom,
  prices,
  createdAt,
});

function data(partial: Partial<AppData> = {}): AppData {
  return { settings, prices: [price('a', '2026-11-01', P1)], days: {}, payments: [], ...partial };
}

describe('dates', () => {
  it('finds the Friday on or after a date', () => {
    expect(fridayOnOrAfter('2026-11-21')).toBe('2026-11-27'); // Sat → Fri
    expect(fridayOnOrAfter('2026-11-27')).toBe('2026-11-27'); // Fri stays
    expect(weekday('2026-11-27')).toBe(5);
  });
  it('handles month ends and grids', () => {
    expect(endOfMonth('2026-02-10')).toBe('2026-02-28');
    expect(endOfMonth('2028-02-10')).toBe('2028-02-29');
    const grid = monthGrid('2026-11-15');
    expect(grid).toHaveLength(42);
    expect(grid[0]).toBe('2026-10-26'); // Monday before 1 Nov (a Sunday)
  });
});

describe('meals and prices', () => {
  it('uses usual meals and applies day changes', () => {
    expect(mealsForDate('2026-11-22', settings)).toEqual(ALL_PLAIN);
    expect(mealsForDate('2026-11-22', settings, { date: '2026-11-22', meals: { lunch: 'egg' } })).toEqual({
      ...ALL_PLAIN,
      lunch: 'egg',
    });
    expect(mealsForDate('2026-11-22', settings, { date: '2026-11-22', cancelled: true, meals: { lunch: 'egg' } })).toEqual(
      NO_MEALS,
    );
  });

  it('keeps old usual meals for days before a template change', () => {
    const noDinner = defaultTemplate().map((d) => ({ ...d, dinner: 'none' as const }));
    const s: Settings = { ...settings, templates: withTemplate(settings.templates, '2026-11-25', noDinner) };
    expect(mealsForDate('2026-11-24', s).dinner).toBe('plain');
    expect(mealsForDate('2026-11-25', s).dinner).toBe('none');
  });

  it('picks the price in force on each date', () => {
    const versions = [price('a', '2026-11-01', P1), price('b', '2026-11-25', P2)];
    expect(priceVersionFor('2026-11-24', versions)?.id).toBe('a');
    expect(priceVersionFor('2026-11-25', versions)?.id).toBe('b');
    expect(priceVersionFor('2026-10-31', versions)).toBeNull();
  });

  it('bills each day at its own price and groups the summary by price', () => {
    const d = data({ prices: [price('a', '2026-11-01', P1), price('b', '2026-11-25', P2)] });
    const lines = buildLines('2026-11-23', '2026-11-26', d, settings);
    expect(lines.map((l) => l.total)).toEqual([190, 190, 210, 210]);
    const lunch = summarize(lines).filter((r) => r.meal === 'lunch');
    expect(lunch).toEqual([
      { meal: 'lunch', choice: 'plain', unit: 80, count: 2, subtotal: 160 },
      { meal: 'lunch', choice: 'plain', unit: 90, count: 2, subtotal: 180 },
    ]);
  });

  it('does not bill days before the start date', () => {
    expect(buildLines('2026-11-18', '2026-11-22', data(), settings).map((l) => l.date)).toEqual([
      '2026-11-21',
      '2026-11-22',
    ]);
  });
});

describe('payments', () => {
  const firstWeek = (d: AppData): Payment => {
    const draft = draftBill('2026-11-21', '2026-11-27', d, settings);
    return {
      id: 'p1',
      billNo: 1,
      from: draft.from,
      to: draft.to,
      paidOn: '2026-11-27',
      mealsTotal: draft.mealsTotal,
      adjustment: 0,
      amount: draft.total,
      settledTotal: draft.mealsTotal,
      lines: draft.lines,
      createdAt: 1,
    };
  };

  it('bills a week, then starts the next bill the day after', () => {
    const d = data({ days: { '2026-11-23': { date: '2026-11-23', cancelled: true } } });
    const p = firstWeek(d);
    expect(p.mealsTotal).toBe(190 * 6);
    expect(unpaidFrom(settings, [p])).toBe('2026-11-28');
  });

  it('carries changes to already-paid days into the next bill', () => {
    const before = data();
    const p = firstWeek(before);
    // After paying, you realise you skipped dinner on the 24th.
    const after = data({ payments: [p], days: { '2026-11-24': { date: '2026-11-24', meals: { dinner: 'none' } } } });
    const next = draftBill('2026-11-28', '2026-12-04', after, settings);
    expect(next.adjustment).toBe(-70);
    expect(next.total).toBe(next.mealsTotal - 70);
    // Once the adjustment is absorbed (settledTotal updated), it disappears.
    const settled = { ...p, settledTotal: next.drifts[0].current };
    expect(draftBill('2026-11-28', '2026-12-04', { ...after, payments: [settled] }, settings).adjustment).toBe(0);
  });

  it('suggests this payday, next payday and month-end periods', () => {
    const presets = periodPresets('2026-11-21', '2026-11-25');
    expect(presets.map((p) => [p.id, p.to])).toEqual([
      ['today', '2026-11-25'],
      ['payday', '2026-11-27'],
      ['two-weeks', '2026-12-04'],
      ['month', '2026-11-30'],
    ]);
    expect(presets[1].label).toBe('To this Friday');
  });

  it('follows a payday you choose', () => {
    // 2026-11-25 is a Wednesday; payday Monday → 30 Nov, then 7 Dec.
    const presets = periodPresets('2026-11-21', '2026-11-25', 1);
    expect(presets.map((p) => [p.label, p.to])).toEqual([
      ['To today', '2026-11-25'],
      ['To this Monday', '2026-11-30'],
      ['To next Monday', '2026-12-07'],
      ['To month end', '2026-11-30'],
    ]);
    expect(paydayOf({})).toBe(5);
    expect(paydayOf({ payday: 0 })).toBe(0);
  });
});
