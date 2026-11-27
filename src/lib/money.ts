const nf = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

export function money(amount: number, symbol = '₹'): string {
  const sign = amount < 0 ? '−' : '';
  return `${sign}${symbol}${nf.format(Math.abs(amount))}`;
}

/** Standard PDF fonts can't draw ₹, so the PDF writes "Rs." instead. */
export function pdfMoney(amount: number, symbol = '₹'): string {
  const s = symbol === '₹' ? 'Rs. ' : symbol;
  const sign = amount < 0 ? '-' : '';
  return `${sign}${s}${nf.format(Math.abs(amount))}`;
}
