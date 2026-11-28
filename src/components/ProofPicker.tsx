import { useRef, useState } from 'react';
import { newId } from '../data/store';
import type { Proof } from '../lib/types';
import { ImageCropper } from './ImageCropper';
import { Button, Modal, cx } from './ui';

export const MAX_PROOFS = 3;

/** Optional payment screenshots: pick, crop, preview, remove. */
export function ProofPicker({
  proofs,
  onAdd,
  onRemove,
  disabled,
  compact,
}: {
  proofs: Proof[];
  onAdd: (p: Proof) => void | Promise<void>;
  onRemove: (p: Proof) => void | Promise<void>;
  disabled?: boolean;
  compact?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [view, setView] = useState<Proof | null>(null);

  return (
    <div>
      <div className={cx('flex flex-wrap gap-3', compact && 'gap-2')}>
        {proofs.map((p, i) => (
          <div key={p.id} className="group relative">
            <button
              type="button"
              onClick={() => setView(p)}
              className={cx('block cursor-pointer overflow-hidden border border-line bg-paper', compact ? 'h-20 w-16' : 'h-28 w-22')}
              aria-label={`View screenshot ${i + 1}`}
            >
              <img src={p.dataUrl} alt="" className="h-full w-full object-cover object-top" />
            </button>
            {!disabled && (
              <button
                type="button"
                onClick={() => onRemove(p)}
                aria-label={`Remove screenshot ${i + 1}`}
                className="absolute -top-2 -right-2 grid h-7 w-7 cursor-pointer place-items-center rounded-full border border-line bg-paper text-xs text-coral-deep shadow"
              >
                ✕
              </button>
            )}
          </div>
        ))}
        {!disabled && proofs.length < MAX_PROOFS && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className={cx(
              'flex cursor-pointer flex-col items-center justify-center gap-1 border border-dashed border-line text-ink transition-colors hover:border-ink hover:bg-ink-soft',
              compact ? 'h-20 w-16' : 'h-28 w-22',
            )}
          >
            <span className="text-xl leading-none">＋</span>
            <span className="text-[10px] font-semibold tracking-wide uppercase">Screenshot</span>
          </button>
        )}
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setFile(f);
            e.target.value = '';
          }}
        />
      </div>

      <Modal open={!!file} onClose={() => setFile(null)} title="Crop screenshot" wide>
        {file && (
          <ImageCropper
            file={file}
            onCancel={() => setFile(null)}
            onDone={(img) => {
              setFile(null);
              void onAdd({ id: newId(), ...img, createdAt: Date.now() });
            }}
          />
        )}
      </Modal>

      <Modal open={!!view} onClose={() => setView(null)} title="Payment screenshot">
        {view && (
          <div className="space-y-4">
            <img src={view.dataUrl} alt="Payment screenshot" className="mx-auto max-h-[65dvh] border border-line" />
            {!disabled && (
              <div className="flex justify-end">
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    void onRemove(view);
                    setView(null);
                  }}
                >
                  Remove
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
