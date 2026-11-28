import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { Button, Label } from './ui';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
} // fractions of the image, 0..1

type Handle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';

export interface CroppedImage {
  dataUrl: string;
  width: number;
  height: number;
}

const MIN = 0.06;
const MAX_W = 900;
const MAX_H = 1600;
const MAX_CHARS = 650_000; // ≈ 480 KB of JPEG, comfortably under Firestore's 1 MB document limit

/** Crop a payment screenshot down to the part that matters. Touch and mouse friendly. */
export function ImageCropper({ file, onDone, onCancel }: { file: File; onDone: (img: CroppedImage) => void; onCancel: () => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [url, setUrl] = useState<string>('');
  const [rect, setRect] = useState<Rect>({ x: 0, y: 0, w: 1, h: 1 });
  const [auto, setAuto] = useState<Rect | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ handle: Handle; start: Rect; px: number; py: number } | null>(null);

  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    const el = new Image();
    el.onload = () => {
      // Safari can fire onload before the pixels are decoded; drawing it then gives a blank canvas.
      el.decode()
        .catch(() => {})
        .then(() => {
          setImg(el);
          const r = autoTrim(el);
          setAuto(r);
          setRect(r);
        });
    };
    el.onerror = () => setError("This image can't be opened. Try a screenshot (PNG or JPEG).");
    el.src = u;
    return () => URL.revokeObjectURL(u);
  }, [file]);

  function onDown(handle: Handle) {
    return (e: RPointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      drag.current = { handle, start: rect, px: e.clientX, py: e.clientY };
    };
  }

  function onMove(e: RPointerEvent) {
    const d = drag.current;
    const b = box.current?.getBoundingClientRect();
    if (!d || !b) return;
    const dx = (e.clientX - d.px) / b.width;
    const dy = (e.clientY - d.py) / b.height;
    const s = d.start;
    let { x, y, w, h } = s;
    if (d.handle === 'move') {
      x = clamp(s.x + dx, 0, 1 - s.w);
      y = clamp(s.y + dy, 0, 1 - s.h);
    } else {
      if (d.handle.includes('w')) {
        x = clamp(s.x + dx, 0, s.x + s.w - MIN);
        w = s.x + s.w - x;
      }
      if (d.handle.includes('e')) w = clamp(s.w + dx, MIN, 1 - s.x);
      if (d.handle.includes('n')) {
        y = clamp(s.y + dy, 0, s.y + s.h - MIN);
        h = s.y + s.h - y;
      }
      if (d.handle.includes('s')) h = clamp(s.h + dy, MIN, 1 - s.y);
    }
    setRect({ x, y, w, h });
  }

  function onUp() {
    drag.current = null;
  }

  async function done() {
    if (!img) return;
    setBusy(true);
    try {
      onDone(await crop(img, rect));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const pct = (n: number) => `${n * 100}%`;
  const handles: Handle[] = ['nw', 'ne', 'sw', 'se', 'n', 's', 'e', 'w'];

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Drag the corners to keep just the payment details: amount, date, UPI ID or reference number.</p>
      {error && <p className="text-sm text-coral-deep">{error}</p>}
      <div className="flex justify-center bg-night/90 p-3">
        {url && (
          <div ref={box} className="relative inline-block touch-none select-none" onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
            <img src={url} alt="Payment screenshot" draggable={false} className="block max-h-[44dvh] max-w-full select-none" />
            {img && (
              <div
                className="absolute cursor-move border border-white/80 shadow-[0_0_0_9999px_rgba(14,22,32,0.6)]"
                style={{ left: pct(rect.x), top: pct(rect.y), width: pct(rect.w), height: pct(rect.h) }}
                onPointerDown={onDown('move')}
              >
                {/* rule of thirds */}
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                  {Array.from({ length: 9 }, (_, i) => (
                    <div key={i} className="border-[0.5px] border-white/25" />
                  ))}
                </div>
                {handles.map((h) => (
                  <span
                    key={h}
                    onPointerDown={onDown(h)}
                    className="absolute grid h-9 w-9 place-items-center"
                    style={handleStyle(h)}
                    aria-hidden
                  >
                    <span className={handleLook(h)} />
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" disabled={!auto} onClick={() => auto && setRect(auto)}>
            ✦ Auto trim
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setRect({ x: 0, y: 0, w: 1, h: 1 })}>
            Whole image
          </Button>
        </div>
        {img && (
          <Label>
            {Math.round(rect.w * img.naturalWidth)} × {Math.round(rect.h * img.naturalHeight)} px
          </Label>
        )}
      </div>
      <div className="flex justify-end gap-3">
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="coral" disabled={!img || busy} onClick={done}>
          {busy ? 'Saving…' : 'Use this crop'}
        </Button>
      </div>
    </div>
  );
}

/** iOS-style marks: L-shaped corner brackets on the crop edge, thin bars mid-edge. */
function handleLook(h: Handle): string {
  const bracket = 'block h-4 w-4 border-coral';
  switch (h) {
    case 'nw':
      return `${bracket} translate-x-[7px] translate-y-[7px] border-t-[3px] border-l-[3px]`;
    case 'ne':
      return `${bracket} -translate-x-[7px] translate-y-[7px] border-t-[3px] border-r-[3px]`;
    case 'sw':
      return `${bracket} translate-x-[7px] -translate-y-[7px] border-b-[3px] border-l-[3px]`;
    case 'se':
      return `${bracket} -translate-x-[7px] -translate-y-[7px] border-r-[3px] border-b-[3px]`;
    case 'n':
      return 'block h-[3px] w-5 translate-y-[1.5px] rounded-full bg-coral';
    case 's':
      return 'block h-[3px] w-5 -translate-y-[1.5px] rounded-full bg-coral';
    case 'e':
      return 'block h-5 w-[3px] -translate-x-[1.5px] rounded-full bg-coral';
    default:
      return 'block h-5 w-[3px] translate-x-[1.5px] rounded-full bg-coral';
  }
}

function handleStyle(h: Handle): CSSProperties {
  const s: CSSProperties = { transform: 'translate(-50%, -50%)' };
  if (h.includes('n')) s.top = '0%';
  if (h.includes('s')) s.top = '100%';
  if (h.includes('w')) s.left = '0%';
  if (h.includes('e')) s.left = '100%';
  if (h === 'n' || h === 's') s.left = '50%';
  if (h === 'e' || h === 'w') s.top = '50%';
  s.cursor = h === 'n' || h === 's' ? 'ns-resize' : h === 'e' || h === 'w' ? 'ew-resize' : h === 'nw' || h === 'se' ? 'nwse-resize' : 'nesw-resize';
  return s;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * Suggest a crop: trims plain borders and the phone's status bar so the receipt fills the frame.
 */
function autoTrim(img: HTMLImageElement): Rect {
  const scale = Math.min(1, 240 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { x: 0, y: 0, w: 1, h: 1 };
  ctx.drawImage(img, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const at = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return [px[i], px[i + 1], px[i + 2]];
  };
  // The left edge, halfway down, is almost always plain background in a receipt screenshot.
  const ref = at(1, Math.floor(h / 2));
  const plain = (vals: number[][]) => vals.every((v) => Math.abs(v[0] - ref[0]) + Math.abs(v[1] - ref[1]) + Math.abs(v[2] - ref[2]) < 36);
  const row = (y: number) => plain(Array.from({ length: w }, (_, x) => at(x, y)));
  const colAt = (x: number, y0: number, y1: number) => plain(Array.from({ length: y1 - y0 }, (_, i) => at(x, y0 + i)));

  // Tall phone screenshots: skip the status bar (top ~5%).
  let top = h / w > 1.6 ? Math.round(h * 0.055) : 0;
  let bottom = h - 1;
  while (top < bottom && row(top)) top++;
  while (bottom > top && row(bottom)) bottom--;
  let left = 0;
  let right = w - 1;
  while (left < right && colAt(left, top, bottom)) left++;
  while (right > left && colAt(right, top, bottom)) right--;
  const pad = 0.015;
  const r = {
    x: clamp(left / w - pad, 0, 1),
    y: clamp(top / h - pad, 0, 1),
    w: 0,
    h: 0,
  };
  r.w = clamp((right + 1) / w + pad - r.x, MIN, 1 - r.x);
  r.h = clamp((bottom + 1) / h + pad - r.y, MIN, 1 - r.y);
  // If trimming found almost nothing to keep, fall back to the whole image.
  return r.w < 0.2 || r.h < 0.1 ? { x: 0, y: 0, w: 1, h: 1 } : r;
}

async function crop(img: HTMLImageElement, r: Rect): Promise<CroppedImage> {
  const sx = Math.round(r.x * img.naturalWidth);
  const sy = Math.round(r.y * img.naturalHeight);
  const sw = Math.max(1, Math.round(r.w * img.naturalWidth));
  const sh = Math.max(1, Math.round(r.h * img.naturalHeight));
  let scale = Math.min(1, MAX_W / sw, MAX_H / sh);
  for (let attempt = 0; attempt < 6; attempt++) {
    const w = Math.max(1, Math.round(sw * scale));
    const h = Math.max(1, Math.round(sh * scale));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Could not process the image.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    for (const q of [0.82, 0.7, 0.58]) {
      const dataUrl = c.toDataURL('image/jpeg', q);
      if (dataUrl.length <= MAX_CHARS) return { dataUrl, width: w, height: h };
    }
    scale *= 0.75;
  }
  throw new Error('The image is too large even after compressing. Try cropping tighter.');
}
