import type { jsPDF as JsPDF } from 'jspdf';
import { summarize } from './billing';
import { fmtDayFull, fmtDayWithWeekday, fmtRange } from './dates';
import { pdfMoney } from './money';
import { CHOICE_LABEL, MEALS, MEAL_LABEL, type BillLine, type Settings } from './types';

export interface PdfBill {
  title: string; // e.g. "Bill #4" or "Draft bill"
  from: string;
  to: string;
  lines: BillLine[];
  mealsTotal: number;
  adjustment: number;
  total: number;
  paidOn?: string;
  note?: string;
}

// Brand colours (light theme) as RGB.
const INK: [number, number, number] = [34, 97, 146];
const CORAL: [number, number, number] = [239, 133, 87];
const TEXT: [number, number, number] = [31, 42, 54];
const MUTED: [number, number, number] = [95, 107, 119];
const LINE: [number, number, number] = [207, 200, 187];
const PAPER: [number, number, number] = [247, 244, 238];

export async function makeBillPdf(bill: PdfBill, settings: Settings): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc: JsPDF = new jsPDF({ unit: 'pt', format: 'a4' });
  const cur = settings.currency || '₹';
  const m = (n: number) => pdfMoney(n, cur);
  const W = doc.internal.pageSize.getWidth();
  const X = 40;

  // Header band
  doc.setFillColor(...INK);
  doc.rect(0, 0, W, 92, 'F');
  doc.setFillColor(...CORAL);
  doc.rect(0, 92, W, 4, 'F');
  doc.setTextColor(234, 230, 222);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(24);
  doc.text('TIFFIN LEDGER', X, 46);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setCharSpace(1.6);
  doc.text('MEAL BILL', X, 66);
  doc.setCharSpace(0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(bill.title, W - X, 46, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(fmtRange(bill.from, bill.to), W - X, 66, { align: 'right' });

  // Parties
  let y = 130;
  const label = (t: string, x: number, yy: number) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.setCharSpace(1.2);
    doc.text(t.toUpperCase(), x, yy);
    doc.setCharSpace(0);
  };
  const value = (t: string, x: number, yy: number) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(...TEXT);
    doc.text(t || '—', x, yy);
  };
  label('To', X, y);
  value(settings.kitchenName, X, y + 16);
  label('From', X + 190, y);
  value(settings.customerName, X + 190, y + 16);
  label(bill.paidOn ? 'Paid on' : 'Status', X + 380, y);
  value(bill.paidOn ? fmtDayFull(bill.paidOn) : 'Not paid yet', X + 380, y + 16);
  y += 44;

  // Daily table
  const cell = (line: BillLine, meal: (typeof MEALS)[number]) => {
    const c = line.meals[meal];
    if (line.cancelled) return '—';
    return c === 'none' ? '—' : `${CHOICE_LABEL[c]} · ${m(line.amounts[meal])}`;
  };
  autoTable(doc, {
    startY: y,
    margin: { left: X, right: X },
    head: [['Date', ...MEALS.map((k) => MEAL_LABEL[k]), 'Day total']],
    body: bill.lines.map((l) => [
      fmtDayWithWeekday(l.date) + (l.cancelled ? '  (cancelled)' : '') + (l.note ? `\n${l.note}` : ''),
      cell(l, 'breakfast'),
      cell(l, 'lunch'),
      cell(l, 'dinner'),
      m(l.total),
    ]),
    styles: { font: 'helvetica', fontSize: 9, textColor: TEXT, lineColor: LINE, lineWidth: 0.5, cellPadding: 5 },
    headStyles: { fillColor: PAPER, textColor: INK, fontStyle: 'bold', fontSize: 8 },
    alternateRowStyles: { fillColor: [251, 249, 245] },
    columnStyles: { 4: { halign: 'right', fontStyle: 'bold' } },
    didParseCell: (h) => {
      if (h.section === 'body' && bill.lines[h.row.index]?.cancelled) h.cell.styles.textColor = MUTED;
    },
  });
  y = (doc as JsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 24;

  // Summary
  const rows = summarize(bill.lines);
  const summaryBody: string[][] = rows.map((r) => [
    `${MEAL_LABEL[r.meal]} · ${CHOICE_LABEL[r.choice]}`,
    `${r.count} × ${m(r.unit)}`,
    m(r.subtotal),
  ]);
  summaryBody.push(['Meals total', '', m(bill.mealsTotal)]);
  if (bill.adjustment) summaryBody.push(['Changes to earlier bills', '', m(bill.adjustment)]);
  if (y > doc.internal.pageSize.getHeight() - 200) {
    doc.addPage();
    y = 50;
  }
  autoTable(doc, {
    startY: y,
    margin: { left: W / 2 - 10, right: X },
    head: [['Summary', '', '']],
    body: summaryBody,
    foot: [['Total', '', m(bill.total)]],
    styles: { font: 'helvetica', fontSize: 9, textColor: TEXT, lineColor: LINE, lineWidth: 0.5, cellPadding: 5 },
    headStyles: { fillColor: PAPER, textColor: INK, fontStyle: 'bold', fontSize: 8 },
    footStyles: { fillColor: INK, textColor: [234, 230, 222], fontStyle: 'bold', fontSize: 12 },
    columnStyles: { 1: { textColor: MUTED }, 2: { halign: 'right' } },
    didParseCell: (h) => {
      if (h.column.index === 2 && h.section === 'foot') h.cell.styles.halign = 'right';
    },
  });

  if (bill.note) {
    const fy = (doc as JsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 24;
    label('Note', X, fy);
    value(bill.note, X, fy + 16);
  }

  // Footer on every page
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    const h = doc.internal.pageSize.getHeight();
    doc.setDrawColor(...LINE);
    doc.line(X, h - 40, W - X, h - 40);
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text('Made with Tiffin Ledger', X, h - 26);
    doc.text(`Page ${i} of ${pages}`, W - X, h - 26, { align: 'right' });
  }

  return doc.output('blob');
}

export function billFileName(bill: PdfBill): string {
  return `Tiffin-Ledger_${bill.title.replace(/[^A-Za-z0-9]+/g, '-')}_${bill.from}_to_${bill.to}.pdf`.replace(/-+_/g, '_');
}

/** Opens the share sheet (WhatsApp, email…) where supported; otherwise downloads the file. */
export async function shareOrDownload(blob: Blob, filename: string, text: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: 'application/pdf' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: filename, text });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'shared';
    }
  }
  downloadBlob(blob, filename);
  return 'downloaded';
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
