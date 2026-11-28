import { WEEKDAY_LONG, WEEKDAY_SHORT } from '../lib/dates';
import { Label, cx } from './ui';

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first

/** Pick the weekday you settle the bill on. */
export function PaydayPicker({ value, onChange, hint }: { value: number; onChange: (d: number) => void; hint?: string }) {
  return (
    <div>
      <Label className="mb-1.5">Payday</Label>
      <div role="radiogroup" aria-label="Payday" className="grid grid-cols-7 border-t border-l border-line">
        {ORDER.map((d) => {
          const on = d === value;
          return (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={WEEKDAY_LONG[d]}
              onClick={() => onChange(d)}
              className={cx(
                'min-h-11 min-w-0 cursor-pointer border-r border-b border-line px-0.5 text-sm font-semibold transition-colors duration-300',
                on ? 'bg-coral text-night' : 'hover:bg-surface',
              )}
            >
              {WEEKDAY_SHORT[d]}
            </button>
          );
        })}
      </div>
      <div className="mt-1.5 text-xs text-muted">{hint ?? `You settle the bill every ${WEEKDAY_LONG[value]}. Bills and the payday reminder follow this day.`}</div>
    </div>
  );
}
