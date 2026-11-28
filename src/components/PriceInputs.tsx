import { MEALS, MEAL_LABEL, type PriceSet } from '../lib/types';
import { inputCls } from './ui';

export function PriceInputs({ value, onChange, currency }: { value: PriceSet; onChange: (v: PriceSet) => void; currency: string }) {
  const set = (meal: keyof PriceSet, kind: 'plain' | 'egg', raw: string) => {
    const n = raw === '' ? 0 : Math.max(0, Number(raw));
    onChange({ ...value, [meal]: { ...value[meal], [kind]: Number.isFinite(n) ? n : 0 } });
  };
  return (
    <div className="border-t border-l border-line">
      <div className="grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="label border-r border-b border-line px-2 py-2 text-muted sm:px-3">Meal</div>
        <div className="label border-r border-b border-line px-2 py-2 text-ink sm:px-3">Plain</div>
        <div className="label border-r border-b border-line px-2 py-2 text-coral-deep sm:px-3">Egg</div>
        {MEALS.map((m) => (
          <div key={m} className="contents">
            <div className="display flex min-w-0 items-center border-r border-b border-line px-2 text-[12px] font-extrabold text-ink uppercase sm:px-3 sm:text-sm">
              {MEAL_LABEL[m]}
            </div>
            {(['plain', 'egg'] as const).map((k) => (
              <div key={k} className="relative border-r border-b border-line">
                <span className="tabular pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted">{currency}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  aria-label={`${MEAL_LABEL[m]} ${k === 'egg' ? 'with egg' : 'plain'} price`}
                  className={`${inputCls} tabular min-w-0 border-0 bg-transparent pr-2 pl-7`}
                  value={value[m][k] || ''}
                  placeholder="0"
                  onChange={(e) => set(m, k, e.target.value)}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
