import { WEEKDAY_LONG, WEEKDAY_SHORT } from '../lib/dates';
import { CHOICE_LABEL, MEALS, MEAL_LABEL, type MealChoice, type WeekTemplate } from '../lib/types';
import { cx } from './ui';

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const NEXT: Record<MealChoice, MealChoice> = { none: 'plain', plain: 'egg', egg: 'none' };

/** Tap a cell to cycle Skip → Plain → Egg. */
export function TemplateEditor({ value, onChange, payday = 5 }: { value: WeekTemplate; onChange: (v: WeekTemplate) => void; payday?: number }) {
  const set = (day: number, meal: (typeof MEALS)[number], choice: MealChoice) =>
    onChange(value.map((d, i) => (i === day ? { ...d, [meal]: choice } : d)));

  const setColumn = (meal: (typeof MEALS)[number]) => {
    const first = value[1][meal];
    const allSame = value.every((d) => d[meal] === first);
    const choice = allSame ? NEXT[first] : first;
    onChange(value.map((d) => ({ ...d, [meal]: choice })));
  };

  return (
    <div className="border-t border-l border-line">
      <div className="grid grid-cols-[2.75rem_repeat(3,minmax(0,1fr))] sm:grid-cols-[minmax(3.5rem,1fr)_repeat(3,minmax(0,1.3fr))]">
        <div className="label border-r border-b border-line px-3 py-2 text-muted">Day</div>
        {MEALS.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setColumn(m)}
            title={`Set ${MEAL_LABEL[m]} for every day`}
            className="label min-h-11 min-w-0 cursor-pointer overflow-hidden border-r border-b border-line px-1 py-2 text-left text-[9.5px] tracking-[0.05em] whitespace-nowrap text-ink hover:text-coral-deep sm:px-2 sm:text-[10.5px] sm:tracking-[0.22em]"
          >
            {MEAL_LABEL[m]}
            <span className="hidden sm:inline"> ↓</span>
          </button>
        ))}
        {ORDER.map((day) => (
          <div key={day} className="contents">
            <div className={cx('flex items-center border-r border-b border-line px-2 text-sm font-semibold sm:px-3', day === payday && 'text-coral-deep')}>
              <span className="sm:hidden">{WEEKDAY_SHORT[day]}</span>
              <span className="hidden sm:inline">{WEEKDAY_LONG[day]}</span>
            </div>
            {MEALS.map((m) => {
              const c = value[day][m];
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => set(day, m, NEXT[c])}
                  aria-label={`${WEEKDAY_LONG[day]} ${MEAL_LABEL[m]}: ${CHOICE_LABEL[c]}. Tap to change.`}
                  className={cx(
                    'min-h-11 cursor-pointer border-r border-b border-line px-2 text-sm font-semibold transition-colors duration-300',
                    c === 'plain' && 'bg-ink text-on-ink',
                    c === 'egg' && 'bg-coral text-night',
                    c === 'none' && 'text-muted line-through decoration-coral/60 hover:bg-surface',
                  )}
                >
                  {CHOICE_LABEL[c]}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
