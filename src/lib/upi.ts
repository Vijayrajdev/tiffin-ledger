/**
 * UPI payment links (NPCI "upi://pay" deep links). Free: the money goes straight from the
 * payer's bank to the kitchen's. The app never sees money, PINs or bank details.
 */

const VPA = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/;

export function isValidUpiId(id: string): boolean {
  return VPA.test(id.trim());
}

export interface UpiPayment {
  upiId: string;
  payeeName: string;
  amount: number;
  note: string;
}

/** Some UPI apps reject non-ASCII text in the note (e.g. an en dash). */
const ascii = (t: string) => t.replace(/[\u2013\u2014]/g, '-').replace(/[^\x20-\x7E]/g, '');

/** upi://pay?pa=…&pn=…&am=…&cu=INR&tn=… */
export function upiLink({ upiId, payeeName, amount, note }: UpiPayment): string {
  const enc = (v: string) => encodeURIComponent(v);
  // Keep "@" readable in the UPI ID: a few UPI apps don't decode %40.
  const pa = enc(upiId.trim()).replace(/%40/g, '@');
  return (
    `upi://pay?pa=${pa}&pn=${enc(ascii(payeeName).trim().slice(0, 50) || 'Kitchen')}` +
    `&am=${amount.toFixed(2)}&cu=INR&tn=${enc(ascii(note).slice(0, 50))}`
  );
}

/** A QR code for the same link, to scan with a phone when paying from a laptop. */
export async function upiQr(link: string, dark = '#1f2a36', light = '#ffffff'): Promise<string> {
  const QR = await import('qrcode');
  return QR.toDataURL(link, { margin: 1, width: 280, errorCorrectionLevel: 'M', color: { dark, light } });
}
