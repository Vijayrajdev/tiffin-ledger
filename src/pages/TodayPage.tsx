import { useState } from 'react';
import { DayEditor } from '../components/DayEditor';
import { Button, Kicker, Stat } from '../components/ui';
import { useReady } from '../data/AppContext';
import { buildLines, draftBill, paydayOf, sumLines, unpaidFrom } from '../lib/billing';
import { WEEKDAY_LONG, addDays, daysBetween, fmtDay, fmtDayLong, weekday, weekdayOnOrAfter } from '../lib/dates';

export function TodayPage({ go, pendingPeople = 0 }: { go: (tab: string) => void; pendingPeople?: number }) {
  const { data, settings, today, fmt } = useReady();
  const [date, setDate] = useState(today);
  const isToday = date === today;

  const from = unpaidFrom(settings, data.payments);
  const upToToday = today >= from ? draftBill(from, today, data, settings) : null;
  const payday = paydayOf(settings);
  const paydayName = WEEKDAY_LONG[payday];
  const friday = weekdayOnOrAfter(today, payday); // next payday
  const toFriday = sumLines(buildLines(from, friday, data, settings)) + (upToToday?.adjustment ?? 0);
  const daysToFriday = daysBetween(today, friday);

  const relative =
    date === today ? 'Today' : date === addDays(today, -1) ? 'Yesterday' : date === addDays(today, 1) ? 'Tomorrow' : null;

  return (
    <div>
      <header className="mb-6 animate-fade-up">
        <div className="mb-4 flex items-center justify-between gap-3">
          <Kicker>
            {relative ?? 'Day'}
            <span className="hidden min-[420px]:inline"> · Log your meals</span>
          </Kicker>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous day"
              onClick={() => setDate(addDays(date, -1))}
              className="grid h-10 w-10 cursor-pointer place-items-center border border-line text-ink transition-colors hover:border-ink hover:text-coral"
            >
              ←
            </button>
            {!isToday && (
              <Button size="sm" variant="ghost" onClick={() => setDate(today)}>
                Today
              </Button>
            )}
            <button
              type="button"
              aria-label="Next day"
              onClick={() => setDate(addDays(date, 1))}
              className="grid h-10 w-10 cursor-pointer place-items-center border border-line text-ink transition-colors hover:border-ink hover:text-coral"
            >
              →
            </button>
          </div>
        </div>
        <h1 className="text-[clamp(2rem,11cqi,5rem)] leading-[0.86] font-black text-ink uppercase">{WEEKDAY_LONG[weekday(date)]}</h1>
        <div className="mt-2 font-serif text-3xl text-coral italic md:text-4xl">{fmtDayLong(date)}</div>
      </header>

      {pendingPeople > 0 && (
        <button
          type="button"
          onClick={() => go('settings')}
          className="mb-5 flex w-full cursor-pointer items-center justify-between gap-3 border-l-2 border-coral bg-coral-soft px-4 py-3 text-left text-sm"
        >
          <span>
            <b>
              {pendingPeople} {pendingPeople === 1 ? 'person is' : 'people are'}
            </b>{' '}
            waiting for your approval.
          </span>
          <span className="shrink-0 font-semibold text-ink">Review →</span>
        </button>
      )}

      <DayEditor date={date} />

      <div className="mt-8 grid grid-cols-2 border-t border-l border-line @2xl:grid-cols-3">
        <Stat
          label="Unpaid so far"
          value={fmt(upToToday?.total ?? 0)}
          sub={today >= from ? `since ${fmtDay(from)}` : `billing starts ${fmtDay(from)}`}
        />
        <Stat
          accent
          label={daysToFriday === 0 ? `Due today · ${paydayName}` : `Due ${paydayName} ${fmtDay(friday)}`}
          value={fmt(friday >= from ? toFriday : 0)}
          sub={daysToFriday === 0 ? 'Payday' : `in ${daysToFriday} day${daysToFriday === 1 ? '' : 's'}, if meals stay as usual`}
        />
        <button
          type="button"
          onClick={() => go('bills')}
          className="group col-span-2 flex cursor-pointer items-center justify-between border-r border-b border-line p-4 text-left transition-colors duration-500 hover:bg-ink hover:text-on-ink @2xl:col-span-1 md:p-5"
        >
          <div>
            <div className="label text-muted group-hover:text-on-ink/70">Settle up</div>
            <div className="mt-1 text-lg font-semibold">Make a bill →</div>
          </div>
          <span className="font-serif text-3xl text-coral italic">₹</span>
        </button>
      </div>
    </div>
  );
}
