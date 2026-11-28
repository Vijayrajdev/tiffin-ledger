import { useEffect, useRef, useState } from 'react';
import { useReady } from '../data/AppContext';
import { upiLink, upiQr } from '../lib/upi';
import { Button, Modal, Notice } from './ui';

const touch = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

/**
 * "Pay ₹X with UPI": opens GPay / PhonePe / Paytm with the amount filled in (phones),
 * or shows a QR code to scan (computers). When you come back, it asks whether it went
 * through, so the bill can be marked paid in one tap.
 */
export function UpiPay({ amount, note, onPaid, go }: { amount: number; note: string; onPaid: () => void; go?: (tab: string) => void }) {
  const { settings, fmt } = useReady();
  const upiId = settings.kitchenUpi?.trim();
  const [asking, setAsking] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const left = useRef<number | null>(null);

  const link = upiId ? upiLink({ upiId, payeeName: settings.kitchenName, amount, note }) : '';

  // Back from the UPI app? Ask how it went.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && left.current && Date.now() - left.current > 1500) {
        left.current = null;
        setAsking(true);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  useEffect(() => {
    if (!showQr || !link) return;
    let live = true;
    upiQr(link).then((d) => live && setQr(d));
    return () => {
      live = false;
    };
  }, [showQr, link]);

  if (!upiId) {
    return (
      <p className="text-xs text-muted">
        Want to pay from here?{' '}
        {go ? (
          <button type="button" className="cursor-pointer font-semibold text-ink underline underline-offset-2" onClick={() => go('settings')}>
            Add the kitchen's UPI ID
          </button>
        ) : (
          "Add the kitchen's UPI ID"
        )}{' '}
        in Settings. It's free.
      </p>
    );
  }

  if (amount <= 0) return null;

  return (
    <>
      {touch() ? (
        <div className="flex flex-col items-stretch gap-1 sm:items-end">
          <a
            href={link}
            onClick={() => {
              left.current = Date.now();
            }}
            className="inline-flex h-13 items-center justify-center gap-2 rounded-full bg-coral px-7 text-[15px] font-semibold text-night transition-all hover:bg-coral-deep active:scale-[0.97]"
          >
            ₹ Pay {fmt(amount)} with UPI
          </a>
          <button type="button" className="h-10 cursor-pointer text-sm text-muted underline underline-offset-2" onClick={() => setShowQr(true)}>
            Paying from another phone? Show QR
          </button>
        </div>
      ) : (
        <Button variant="coral" size="lg" onClick={() => setShowQr(true)}>
          ₹ Pay {fmt(amount)} with UPI
        </Button>
      )}

      <Modal open={showQr} onClose={() => setShowQr(false)} title="Pay with UPI">
        <div className="space-y-4 text-center">
          <p className="text-sm text-muted">Scan with GPay, PhonePe, Paytm or any UPI app. The amount is filled in.</p>
          <div className="mx-auto grid h-[280px] w-[280px] max-w-full place-items-center border border-line bg-white p-2">
            {qr ? <img src={qr} alt={`UPI QR code to pay ${fmt(amount)} to ${upiId}`} className="h-full w-full" /> : <span className="text-sm text-muted">Making QR…</span>}
          </div>
          <div>
            <div className="tabular text-3xl font-semibold text-ink">{fmt(amount)}</div>
            <div className="text-sm">
              to <b>{settings.kitchenName}</b> · <span className="tabular select-all">{upiId}</span>
            </div>
            <div className="text-xs text-muted">{note}</div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button
              variant="coral"
              onClick={() => {
                setShowQr(false);
                onPaid();
              }}
            >
              ✓ I've paid
            </Button>
            <Button variant="ghost" onClick={() => setShowQr(false)}>
              Not now
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={asking} onClose={() => setAsking(false)} title="Did it go through?">
        <div className="space-y-4">
          <p>
            Did your UPI payment of <b className="tabular text-ink">{fmt(amount)}</b> to {settings.kitchenName} succeed?
          </p>
          <Notice>Tip: take a screenshot of the success screen and add it to the bill as proof.</Notice>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setAsking(false)}>
              No, it didn't
            </Button>
            <Button
              variant="coral"
              onClick={() => {
                setAsking(false);
                onPaid();
              }}
            >
              ✓ Yes, mark as paid
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
