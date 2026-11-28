import { describe, expect, it } from 'vitest';
import { isValidUpiId, upiLink } from './upi';

describe('UPI', () => {
  it('validates UPI IDs', () => {
    expect(isValidUpiId('ammaskitchen@okaxis')).toBe(true);
    expect(isValidUpiId('98765.43210@ybl')).toBe(true);
    expect(isValidUpiId('no-at-sign')).toBe(false);
    expect(isValidUpiId('a@1bank')).toBe(false);
  });

  it('builds a payment link with amount and note', () => {
    const link = upiLink({ upiId: 'ammaskitchen@okaxis', payeeName: "Amma's Kitchen", amount: 1260, note: 'Tiffin bill 21-27 Nov' });
    expect(link).toBe("upi://pay?pa=ammaskitchen@okaxis&pn=Amma's%20Kitchen&am=1260.00&cu=INR&tn=Tiffin%20bill%2021-27%20Nov");
  });

  it('keeps the note plain ASCII', () => {
    expect(upiLink({ upiId: 'a@ybl', payeeName: 'K', amount: 5, note: '21 Nov – 4 Dec 2026' })).toContain('tn=21%20Nov%20-%204%20Dec%202026');
  });
});
