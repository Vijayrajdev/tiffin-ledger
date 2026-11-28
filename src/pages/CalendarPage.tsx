import { useState } from 'react';
import { DayEditor } from '../components/DayEditor';
import { Modal, PageTitle, cx } from '../components/ui';
import { useReady } from '../data/AppContext';
import { buildLines, isChangedFromUsual, lineFor, paydayOf, paymentCovering, sumLines, summarize } from '../lib/billing';
import { addMonths, endOfMonth, fmtDayWithWeekday, fmtMonth, monthGrid, startOfMonth } from '../lib/dates';
import { CHOICE_LABEL, MEALS, MEAL_LABEL, type MealChoice } from '../lib/types';

const WEEK_HEAD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function Dot({ choice }: { choice: MealChoice }) {
  return (
    <span
      className={cx(
        'inline-block h-1.5 w-1.5 rounded-full sm:h-2 sm:w-2',
        choice === 'plain' && 'bg-ink',
        choice === 'egg' && 'bg-coral',
        choice === 'none' && 'border border-line',
      )}
    />
  );
}

export function CalendarPage() {
  const { data, settings, today, fmt } = useReady();
  const [month, setMonth] = useState(startOfMonth(today));
  const [open, setOpen] = useState<string | null>(null);
  const grid = monthGrid(month);
  const monthKey = month.slice(0, 7);

  const monthLines = buildLines(month, endOfMonth(month), data, settings);
  const monthTotal = sumLines(monthLines);
  const counts = summarize(monthLines);
  const cancelledDays = monthLines.filter((l) => l.cancelled).length;

  return (
    <div>
      <PageTitle kicker="Calendar · Tap a day to change it" title={fmtMonth(month).split(' ')[0]} accent={month.slice(0, 4)}>
        <div className="flex items-center gap-1">
          <NavBtn label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
            ←
          </NavBtn>
          <button
            type="button"
            onClick={() => setMonth(startOfMonth(today))}
            className="h-10 cursor-pointer border border-line px-3 text-sm font-semibold text-ink hover:border-ink"
          >
            This month
          </button>
          <NavBtn label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
            →
          </NavBtn>
        </div>
      </PageTitle>

      <div className="animate-fade-up border-t border-l border-line">
        <div className="grid grid-cols-7">
          {WEEK_HEAD.map((d, i) => (
            <div key={d} className={cx('label min-w-0 overflow-hidden border-r border-b border-line px-0.5 py-2 text-center tracking-[0.12em] text-muted sm:tracking-[0.22em]', i === (paydayOf(settings) + 6) % 7 && 'text-coral-deep')}>
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {grid.map((date) => {
            const inMonth = date.slice(0, 7) === monthKey;
            const billable = date >= settings.startDate;
            const line = lineFor(date, data, settings);
            const override = data.days[date];
            const changed = isChangedFromUsual(date, settings, override);
            const paid = !!paymentCovering(date, data.payments);
            const isToday = date === today;
            return (
              <button
                key={date}
                type="button"
                onClick={() => setOpen(date)}
                aria-label={`${fmtDayWithWeekday(date)}: ${line.cancelled ? 'cancelled' : fmt(line.total)}${paid ? ', paid' : ''}`}
                className={cx(
                  'group relative flex aspect-square min-w-0 cursor-pointer flex-col justify-between overflow-hidden border-r border-b border-line p-1 text-left transition-colors duration-300 sm:aspect-[1.15] sm:p-2',
                  inMonth ? 'bg-paper/60 hover:bg-ink-soft' : 'bg-transparent opacity-45 hover:opacity-80',
                  line.cancelled && billable && 'bg-[repeating-linear-gradient(135deg,transparent_0_6px,var(--color-line)_6px_7px)]',
                )}
              >
                <div className="flex items-start justify-between">
                  <span
                    className={cx(
                      'tabular grid h-6 min-w-6 place-items-center text-xs font-semibold sm:text-sm',
                      isToday && 'rounded-full bg-coral px-1 text-night',
                    )}
                  >
                    {Number(date.slice(8))}
                  </span>
                  {paid && billable && (
                    <span className="text-[10px] text-ink sm:text-xs" title="Paid">
                      ✓
                    </span>
                  )}
                  {!paid && changed && billable && <span className="h-1.5 w-1.5 rounded-full bg-coral-deep" title="Changed" />}
                </div>
                {billable ? (
                  <div>
                    <div className="flex gap-0.5 sm:gap-1">
                      {MEALS.map((m) => (
                        <Dot key={m} choice={line.meals[m]} />
                      ))}
                    </div>
                    <div className={cx('tabular mt-0.5 hidden text-[11px] sm:block', line.cancelled ? 'text-muted' : 'text-text')}>
                      {line.cancelled ? 'Cancelled' : fmt(line.total)}
                    </div>
                  </div>
                ) : (
                  <span className="text-[10px] text-muted">—</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <Dot choice="plain" /> Plain
        </span>
        <span className="flex items-center gap-1.5">
          <Dot choice="egg" /> Egg
        </span>
        <span className="flex items-center gap-1.5">
          <Dot choice="none" /> Skipped
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-4 bg-[repeating-linear-gradient(135deg,transparent_0_3px,var(--color-line)_3px_4px)]" /> Cancelled
        </span>
        <span className="flex items-center gap-1.5">
          <span className="text-ink">✓</span> Paid
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-coral-deep" /> Changed from usual
        </span>
        <span>Dots: breakfast · lunch · dinner</span>
      </div>

      <section className="mt-8 grid grid-cols-1 border-t border-l border-line @2xl:grid-cols-[1fr_2fr]">
        <div className="border-r border-b border-line bg-ink p-5 text-on-ink">
          <div className="label opacity-70">{fmtMonth(month)} total</div>
          <div className="tabular mt-1 text-4xl font-semibold">{fmt(monthTotal)}</div>
          <div className="mt-1 text-xs opacity-75">
            {monthLines.length} billable days · {cancelledDays} cancelled
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3">
          {counts.length === 0 && <div className="col-span-full border-r border-b border-line p-5 text-sm text-muted">No meals this month.</div>}
          {counts.map((r) => (
            <div key={`${r.meal}${r.choice}${r.unit}`} className="border-r border-b border-line p-4">
              <div className="label text-muted">
                {MEAL_LABEL[r.meal]} · {CHOICE_LABEL[r.choice]}
              </div>
              <div className="tabular mt-1 text-lg font-semibold text-ink">× {r.count}</div>
              <div className="tabular text-xs text-muted">{fmt(r.subtotal)}</div>
            </div>
          ))}
        </div>
      </section>

      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? fmtDayWithWeekday(open) : ''} wide>
        {open && <DayEditor date={open} compact />}
      </Modal>
    </div>
  );
}

function NavBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid h-10 w-10 cursor-pointer place-items-center border border-line text-ink transition-colors hover:border-ink hover:text-coral"
    >
      {children}
    </button>
  );
}
