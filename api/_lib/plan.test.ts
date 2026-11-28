import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, dueKinds, messageFor, prefsOf, type DayInfo } from './plan';

const at = (hhmm: string, weekday = 3, date = '2026-12-02') => {
  const [h, m] = hhmm.split(':').map(Number);
  return { date, minutes: h * 60 + m, weekday };
};
const day: DayInfo = {
  cancelled: false,
  meals: { breakfast: 'plain', lunch: 'egg', dinner: 'none' },
  price: { breakfast: 40, lunch: 100, dinner: 0 },
  currency: '₹',
  weekday: 3,
};

describe('reminder schedule', () => {
  it('fires each meal reminder from its time, once a day', () => {
    const p = DEFAULT_PREFS; // 09:30, 14:00, 21:00 + Friday 10:00
    expect(dueKinds(p, at('09:20'))).toEqual([]);
    expect(dueKinds(p, at('09:35'))).toEqual(['breakfast']);
    expect(dueKinds(p, at('09:35'), { breakfast: '2026-12-02' })).toEqual([]);
    expect(dueKinds(p, at('14:10'))).toEqual(['lunch']);
    expect(dueKinds(p, at('11:30'))).toEqual([]); // breakfast window (90 min) has passed
  });

  it('sends payday only on your payday (Friday by default)', () => {
    expect(dueKinds(DEFAULT_PREFS, at('10:05', 3))).toEqual(['breakfast']);
    expect(dueKinds(DEFAULT_PREFS, at('10:05', 5))).toEqual(['breakfast', 'payday']);
    expect(dueKinds(DEFAULT_PREFS, at('10:05', 5), {}, 1)).toEqual(['breakfast']);
    expect(dueKinds(DEFAULT_PREFS, at('10:05', 1), {}, 1)).toEqual(['breakfast', 'payday']);
    expect(messageFor('payday', { ...day, payday: 1 }, DEFAULT_PREFS)?.body).toMatch(/^It’s Monday\./);
  });

  it('keeps an old single daily reminder time', () => {
    expect(prefsOf({ reminderTime: '20:30' }).daily.time).toBe('20:30');
    expect(prefsOf({ reminders: { ...DEFAULT_PREFS, lunch: { on: false, time: '13:00' } } }).lunch).toEqual({ on: false, time: '13:00' });
  });
});

describe('reminder wording', () => {
  it('names the meal, choice and price', () => {
    expect(messageFor('lunch', day, DEFAULT_PREFS)).toEqual({
      title: 'Lunch · did it arrive?',
      body: 'Lunch (egg) · ₹100 is on today’s bill. Skipped it? Tap to cancel.',
    });
  });

  it('stays quiet about meals you are not having, unless asked', () => {
    expect(messageFor('dinner', day, DEFAULT_PREFS)).toBeNull();
    expect(messageFor('dinner', day, { ...DEFAULT_PREFS, onlyMeals: false })?.title).toBe('Dinner is off today');
    expect(messageFor('breakfast', { ...day, cancelled: true }, DEFAULT_PREFS)).toBeNull();
  });

  it('summarises the day', () => {
    expect(messageFor('daily', day, DEFAULT_PREFS)?.body).toBe('Breakfast · Lunch (egg). Tap to cancel anything you skipped.');
  });
});
