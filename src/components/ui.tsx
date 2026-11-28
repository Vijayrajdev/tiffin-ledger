import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type Variant = 'coral' | 'ink' | 'ghost' | 'danger' | 'plain';

export function Button({
  variant = 'ink',
  size = 'md',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all duration-300 ease-out-expo active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 cursor-pointer',
        size === 'sm' && 'h-9 px-4 text-[13px]',
        size === 'md' && 'h-11 px-5 text-sm',
        size === 'lg' && 'h-13 px-7 text-[15px]',
        variant === 'coral' && 'bg-coral text-night hover:bg-coral-deep',
        variant === 'ink' && 'bg-ink text-on-ink hover:bg-ink-deep',
        variant === 'ghost' && 'border border-line text-text hover:border-ink hover:text-ink',
        variant === 'danger' && 'border border-coral-deep/50 text-coral-deep hover:bg-coral-soft',
        variant === 'plain' && 'text-ink hover:text-coral-deep px-2',
        className,
      )}
    />
  );
}

export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('label text-muted', className)}>{children}</div>;
}

/** Section kicker with the left rule, as on the original site. */
export function Kicker({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('label border-l border-ink/60 pl-3 text-ink', className)}>{children}</div>;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx('paper border border-line', className)}>{children}</section>;
}

export function PageTitle({ kicker, title, accent, children }: { kicker: string; title: string; accent?: string; children?: ReactNode }) {
  return (
    <header className="mb-6 animate-fade-up md:mb-8">
      <Kicker className="mb-4">{kicker}</Kicker>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[clamp(1.9rem,8.5cqi,3.4rem)] leading-[0.9] font-black text-balance text-ink uppercase">
          {title}
          {accent && (
            <span className="ml-3 font-serif text-[0.62em] font-normal tracking-normal text-coral normal-case italic [font-stretch:100%]">
              {accent}
            </span>
          )}
        </h1>
        {children}
      </div>
    </header>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  disabled,
  ariaLabel,
}: {
  value: T;
  options: { value: T; label: ReactNode; sub?: ReactNode }[];
  onChange: (v: T) => void;
  disabled?: boolean;
  ariaLabel: string;
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="grid auto-cols-fr grid-flow-col border border-line">
      {options.map((o, i) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={cx(
              'flex min-h-12 cursor-pointer flex-col items-center justify-center px-2 py-1.5 text-sm font-semibold transition-colors duration-300 disabled:cursor-not-allowed disabled:opacity-50',
              i > 0 && 'border-l border-line',
              active
                ? o.value === 'egg'
                  ? 'bg-coral text-night'
                  : o.value === 'none'
                    ? 'bg-surface text-muted line-through decoration-coral/70'
                    : 'bg-ink text-on-ink'
                : 'text-text hover:bg-surface',
            )}
          >
            <span>{o.label}</span>
            {o.sub && <span className={cx('tabular text-[11px] font-normal', active ? 'opacity-80' : 'text-muted')}>{o.sub}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        "relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-300 after:absolute after:-inset-2 after:content-[''] disabled:opacity-45",
        checked ? 'border-coral bg-coral' : 'border-line bg-surface',
      )}
    >
      <span
        className={cx(
          'inline-block h-5 w-5 rounded-full shadow transition-transform duration-300 ease-spring',
          checked ? 'translate-x-6 bg-night' : 'translate-x-1 bg-muted',
        )}
      />
    </button>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <Label className="mb-1.5">{label}</Label>
      {children}
      {hint && <div className="mt-1.5 text-xs text-muted">{hint}</div>}
    </label>
  );
}

export const inputCls =
  'w-full min-h-11 border border-line bg-paper px-3 py-2 text-base outline-none transition-colors focus:border-ink focus:ring-2 focus:ring-ink/15';

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className={cx(
        // Phones: a bottom sheet. Larger screens: a centred card.
        'mx-0 mt-auto mb-0 max-h-[94dvh] w-full max-w-none overflow-visible bg-transparent p-0 text-text backdrop:bg-night/55 backdrop:backdrop-blur-sm sm:m-auto sm:max-h-[90dvh] sm:w-[calc(100%-1.5rem)]',
        wide ? 'sm:max-w-2xl' : 'sm:max-w-lg',
      )}
    >
      {open && (
        <div
          // Focus the sheet, not the close button, so no focus ring flashes when it opens.
          tabIndex={-1}
          autoFocus
          className="paper flex max-h-[94dvh] animate-sheet flex-col outline-none border-t border-line shadow-[0_-20px_60px_-30px_var(--color-ink)] sm:max-h-[90dvh] sm:animate-pop sm:border sm:shadow-[0_30px_60px_-30px_var(--color-ink)]"
        >
          <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-line sm:hidden" aria-hidden />
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
            <h2 className="min-w-0 truncate text-lg font-black text-ink uppercase">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center border border-line text-ink hover:text-coral"
            >
              ✕
            </button>
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}

export function Notice({ tone = 'ink', children }: { tone?: 'ink' | 'coral'; children: ReactNode }) {
  return (
    <div
      className={cx(
        'border-l-2 px-4 py-3 text-sm',
        tone === 'ink' ? 'border-ink bg-ink-soft text-text' : 'border-coral bg-coral-soft text-text',
      )}
    >
      {children}
    </div>
  );
}

export function Stat({ label, value, sub, accent }: { label: string; value: ReactNode; sub?: ReactNode; accent?: boolean }) {
  return (
    <div className={cx('border-r border-b border-line p-4 md:p-5', accent && 'bg-coral text-night')}>
      <div className={cx('label', accent ? 'text-night/70' : 'text-muted')}>{label}</div>
      <div className={cx('tabular mt-1 text-2xl font-semibold md:text-3xl', !accent && 'text-ink')}>{value}</div>
      {sub && <div className={cx('mt-1 text-xs', accent ? 'text-night/75' : 'text-muted')}>{sub}</div>}
    </div>
  );
}
