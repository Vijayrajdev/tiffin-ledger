import type { jsPDF as JsPDF } from 'jspdf';
import type { CellHookData, RowInput } from 'jspdf-autotable';
import { paydayOf, summarize, type SummaryRow } from './billing';
import { WEEKDAY_LONG, WEEKDAY_SHORT, fmtDay, fmtDayFull, parseISO, weekday } from './dates';
import { money } from './money';
import { CHOICE_LABEL, MEALS, MEAL_LABEL, type BillLine, type MealKey, type Proof, type Settings } from './types';

export interface PdfBill {
  title: string; // "Bill #4" or "Draft bill"
  billNo?: number;
  from: string;
  to: string;
  lines: BillLine[];
  mealsTotal: number;
  adjustment: number;
  total: number;
  paidOn?: string;
  note?: string;
  proofs?: Proof[];
}

type RGB = [number, number, number];
// Brand palette (light theme), matching the app.
const INK: RGB = [34, 97, 146];
const INK_DEEP: RGB = [26, 76, 115];
const INK_SOFT: RGB = [219, 230, 239];
const CORAL: RGB = [239, 133, 87];
const CORAL_DEEP: RGB = [217, 106, 58];
const CORAL_SOFT: RGB = [251, 227, 215];
const CREAM: RGB = [234, 230, 222];
const CREAM_ON_INK: RGB = [174, 190, 199];
const PAPER: RGB = [247, 244, 238];
const SURFACE: RGB = [242, 238, 231];
const LINE: RGB = [207, 200, 187];
const TEXT: RGB = [31, 42, 54];
const MUTED: RGB = [95, 107, 119];
const NIGHT_ON_CORAL: RGB = [93, 69, 64];

const W = 595.28;
const H = 841.89;
const M = 36;

// ---------- fonts ----------

type Face = 'display' | 'body' | 'bold' | 'serif' | 'mono';
const FONT_FILES: [Face, string, string, string][] = [
  ['display', 'archivo-xblack.ttf', 'TLDisplay', 'normal'],
  ['body', 'geist-regular.ttf', 'TLBody', 'normal'],
  ['bold', 'geist-semibold.ttf', 'TLBody', 'bold'],
  ['serif', 'instrument-italic.ttf', 'TLSerif', 'italic'],
  ['mono', 'jetbrains-medium.ttf', 'TLMono', 'normal'],
];
const FALLBACK: Record<Face, [string, string]> = {
  display: ['helvetica', 'bold'],
  body: ['helvetica', 'normal'],
  bold: ['helvetica', 'bold'],
  serif: ['times', 'italic'],
  mono: ['courier', 'normal'],
};

let fontData: Promise<Map<string, string> | null> | null = null;

function loadFontData(): Promise<Map<string, string> | null> {
  fontData ??= Promise.all(
    FONT_FILES.map(async ([, file]) => {
      const res = await fetch(`/fonts/pdf/${file}`);
      if (!res.ok) throw new Error(file);
      return [file, toBase64(await res.arrayBuffer())] as const;
    }),
  )
    .then((pairs) => new Map(pairs))
    .catch(() => {
      fontData = null; // try again next time (e.g. offline before the cache filled)
      return null;
    });
  return fontData;
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Start fetching fonts and the PDF library early so the share sheet opens quickly. */
export function warmUpPdf() {
  void loadFontData();
  void import('jspdf');
  void import('jspdf-autotable');
}

// ---------- main ----------

export async function makeBillPdf(bill: PdfBill, settings: Settings): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }, fonts] = await Promise.all([import('jspdf'), import('jspdf-autotable'), loadFontData()]);
  const doc: JsPDF = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  doc.setProperties({ title: `${bill.title} · ${rangeText(bill.from, bill.to)}`, creator: 'Tiffin Ledger', author: settings.customerName });

  if (fonts) {
    for (const [, file, family, style] of FONT_FILES) {
      doc.addFileToVFS(file, fonts.get(file)!);
      doc.addFont(file, family, style);
    }
  }
  const family = (f: Face): [string, string] => (fonts ? (FONT_FILES.find((x) => x[0] === f)!.slice(2) as [string, string]) : FALLBACK[f]);
  const use = (f: Face, size: number, color: RGB) => {
    doc.setFont(...family(f));
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };
  const symbol = settings.currency || '₹';
  const m = (n: number) => (fonts || symbol !== '₹' ? money(n, symbol) : money(n, 'Rs. '));
  const width = (t: string, f: Face, size: number, charSpace = 0) => {
    doc.setFont(...family(f));
    doc.setFontSize(size);
    return doc.getTextWidth(t) + charSpace * Math.max(0, t.length - 1);
  };
  const fit = (t: string, f: Face, max: number, start: number, min = 10) => {
    let s = start;
    while (s > min && width(t, f, s) > max) s -= 1;
    return s;
  };
  const label = (t: string, x: number, y: number, color: RGB = MUTED, align: 'left' | 'right' | 'center' = 'left', size = 6.8) => {
    use('mono', size, color);
    const cs = 1.1;
    const w = width(t.toUpperCase(), 'mono', size, cs);
    const sx = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    doc.text(t.toUpperCase(), sx, y, { charSpace: cs });
  };
  const paintPaper = () => {
    doc.setFillColor(...PAPER);
    doc.rect(0, 0, W, H, 'F');
  };
  const billRef = bill.billNo ? `Bill #${bill.billNo}` : bill.title;
  const contHeader = () => {
    doc.setFillColor(...INK);
    doc.rect(0, 0, W, 30, 'F');
    doc.setFillColor(...CORAL);
    doc.rect(0, 30, W, 2, 'F');
    use('display', 8.5, CREAM);
    doc.text('TIFFIN LEDGER', M, 19.5);
    label(`${billRef} · ${rangeText(bill.from, bill.to)}`, W - M, 19, CREAM_ON_INK, 'right');
  };

  const stats = billStats(bill.lines);
  const rows = summarize(bill.lines);
  const paid = !!bill.paidOn;

  // ===== Page 1 =====
  paintPaper();

  // Header band with a faint ledger grid
  const bandH = 168;
  doc.setFillColor(...INK);
  doc.rect(0, 0, W, bandH, 'F');
  doc.setDrawColor(...INK_DEEP);
  doc.setLineWidth(0.6);
  for (let x = M; x < W; x += 52) doc.line(x, 0, x, bandH);
  doc.setFillColor(...CORAL);
  doc.rect(0, bandH, W, 5, 'F');

  drawLogo(doc, M, 30, 26);
  use('display', 12.5, CREAM);
  doc.text('TIFFIN LEDGER', M + 36, 47.5);
  label(bill.billNo ? `Meal bill · No. ${String(bill.billNo).padStart(4, '0')}` : 'Meal bill · Draft', W - M, 41, CREAM_ON_INK, 'right');
  label(`Issued ${fmtDayFull(bill.paidOn ?? todayStr())}`, W - M, 53, CREAM_ON_INK, 'right');

  const [range, year] = rangeParts(bill.from, bill.to);
  // Headline + year must clear the stamp on the right (~110pt).
  const room = W - 2 * M - 112;
  let rangeSize = 40;
  const lineW = (sz: number) => width(range, 'display', sz) + 10 + width(year, 'serif', sz * 0.82);
  while (rangeSize > 18 && lineW(rangeSize) > room) rangeSize -= 1;
  use('display', rangeSize, CREAM);
  doc.text(range, M, 122);
  const yearX = M + width(range, 'display', rangeSize) + 10; // measure before switching font
  use('serif', rangeSize * 0.82, CORAL);
  doc.text(year, yearX, 122);
  use('body', 10, CREAM_ON_INK);
  doc.text(
    `${stats.days} day${stats.days === 1 ? '' : 's'} · ${WEEKDAY_LONG[weekday(bill.from)]} to ${WEEKDAY_LONG[weekday(bill.to)]}`,
    M,
    146,
  );

  drawStamp(doc, W - M - 46, 112, paid ? 'PAID' : 'DRAFT', paid ? fmtDay(bill.paidOn!).toUpperCase() : 'NOT PAID', paid ? CORAL : CREAM, family);

  // Parties
  let y = bandH + 34;
  const col = (W - 2 * M) / 3;
  const party = (title: string, value: string, i: number) => {
    label(title, M + col * i, y);
    use('bold', 11.5, TEXT);
    doc.text(clip(doc, value || '—', col - 12), M + col * i, y + 16);
  };
  party('Billed to', settings.kitchenName, 0);
  if (settings.kitchenUpi) label(`UPI · ${settings.kitchenUpi}`, M, y + 30, INK);
  party('From', settings.customerName, 1);
  party(paid ? 'Paid on' : 'Status', paid ? fmtDayFull(bill.paidOn!) : 'Awaiting payment', 2);
  y += settings.kitchenUpi ? 46 : 36;

  // Hero: total + quick stats
  const heroH = 96;
  const leftW = 238;
  doc.setFillColor(...CORAL);
  doc.rect(M, y, leftW, heroH, 'F');
  label(paid ? 'Amount paid' : 'Amount due', M + 16, y + 20, NIGHT_ON_CORAL);
  const totalText = m(bill.total);
  const totalSize = fit(totalText, 'display', leftW - 32, 30, 16);
  use('display', totalSize, TEXT);
  doc.text(totalText, M + 16, y + 58);
  use('body', 9, NIGHT_ON_CORAL);
  doc.text(
    bill.adjustment ? `${m(bill.mealsTotal)} meals ${bill.adjustment > 0 ? '+' : '−'} ${m(Math.abs(bill.adjustment))} changes` : `for ${stats.meals} meals`,
    M + 16,
    y + 80,
  );

  const sx = M + leftW;
  const sw = W - M - sx;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.6);
  doc.rect(sx, y, sw, heroH, 'FD');
  doc.line(sx + sw / 2, y, sx + sw / 2, y + heroH);
  doc.line(sx, y + heroH / 2, sx + sw, y + heroH / 2);
  const stat = (t: string, v: string, i: number) => {
    const cx = sx + (i % 2) * (sw / 2) + 14;
    const cy = y + Math.floor(i / 2) * (heroH / 2);
    label(t, cx, cy + 16);
    use('bold', 15, INK);
    doc.text(v, cx, cy + 37);
  };
  stat('Days billed', String(stats.days), 0);
  stat('Meals', String(stats.meals), 1);
  stat('Days cancelled', String(stats.cancelled), 2);
  stat('Per day', stats.days ? m(Math.round((bill.mealsTotal / stats.days) * 100) / 100) : '—', 3);
  y += heroH + 30;

  // Breakdown by meal
  sectionTitle('What you had', 'by meal', y, 'Each day at its own price');
  y += 14;
  const cardW = (W - 2 * M) / 3;
  const byMeal = MEALS.map((meal) => rows.filter((r) => r.meal === meal));
  const maxRows = Math.max(1, ...byMeal.map((r) => r.length));
  const cardH = 36 + maxRows * 19 + 30;
  MEALS.forEach((meal, i) => drawMealCard(meal, byMeal[i], M + i * cardW, y, cardW, cardH));
  y += cardH + 14;

  if (bill.adjustment) {
    doc.setFillColor(...CORAL_SOFT);
    doc.rect(M, y, W - 2 * M, 30, 'F');
    doc.setFillColor(...CORAL);
    doc.rect(M, y, 3, 30, 'F');
    use('body', 9.5, TEXT);
    doc.text('Changes to earlier bills (days edited after they were paid)', M + 14, y + 19);
    use('bold', 10.5, TEXT);
    doc.text(m(bill.adjustment), W - M - 12, y + 19.5, { align: 'right' });
    y += 38;
  }
  if (bill.note) {
    doc.setFillColor(...INK_SOFT);
    doc.rect(M, y, W - 2 * M, 30, 'F');
    doc.setFillColor(...INK);
    doc.rect(M, y, 3, 30, 'F');
    label('Note', M + 14, y + 18.5, INK);
    use('serif', 12, TEXT);
    doc.text(clip(doc, `“${bill.note}”`, W - 2 * M - 70), M + 50, y + 19.5);
    y += 38;
  }
  if (bill.proofs?.length) {
    use('serif', 11, MUTED);
    doc.text(`Payment proof attached — ${bill.proofs.length} screenshot${bill.proofs.length === 1 ? '' : 's'} at the end.`, M, y + 8);
    y += 22;
  }

  // Day by day
  y += 10;
  if (y > H - 160) {
    doc.addPage();
    paintPaper();
    contHeader();
    y = 62;
  }
  sectionTitle('Day by day', 'the full log', y);
  y += 12;

  const body = buildRows(bill.lines);
  const mealCol = (W - 2 * M - 96 - 74) / 3;
  autoTable(doc, {
    startY: y,
    margin: { top: 50, bottom: 52, left: M, right: M },
    head: [['Date', 'Breakfast', 'Lunch', 'Dinner', 'Day total']],
    body,
    foot: [
      [
        { content: 'Total for meals', colSpan: 4, styles: { halign: 'left' } },
        { content: m(bill.mealsTotal), styles: { halign: 'right' } },
      ],
    ],
    showFoot: 'lastPage',
    theme: 'plain',
    styles: {
      font: family('body')[0],
      fontStyle: family('body')[1] as 'normal',
      fontSize: 9,
      textColor: TEXT,
      cellPadding: { top: 6, bottom: 6, left: 6, right: 6 },
      lineColor: LINE,
      lineWidth: { bottom: 0.5 },
      valign: 'middle',
      minCellHeight: 24,
    },
    headStyles: {
      fillColor: TEXT,
      textColor: CREAM,
      font: family('mono')[0],
      fontStyle: family('mono')[1] as 'normal',
      fontSize: 7,
      minCellHeight: 20,
      lineWidth: 0,
    },
    footStyles: {
      fillColor: INK,
      textColor: CREAM,
      font: family('display')[0],
      fontStyle: family('display')[1] as 'normal',
      fontSize: 11,
      minCellHeight: 30,
      lineWidth: 0,
    },
    columnStyles: {
      0: { cellWidth: 96 },
      1: { cellWidth: mealCol },
      2: { cellWidth: mealCol },
      3: { cellWidth: mealCol },
      4: { cellWidth: 74, halign: 'right', font: family('bold')[0], fontStyle: family('bold')[1] as 'normal' },
    },
    willDrawPage: (data) => {
      if (data.pageNumber > 1) {
        paintPaper();
        contHeader();
      }
    },
    didParseCell: (data) => {
      const raw = data.cell.raw as Cell | undefined;
      if (data.section !== 'body' || !raw || typeof raw !== 'object') return;
      if (raw.kind === 'meal') data.cell.text = [''];
      if (raw.kind === 'week') {
        data.cell.styles.fillColor = SURFACE;
        data.cell.styles.textColor = INK;
        data.cell.styles.minCellHeight = 20;
        data.cell.styles.fontSize = 8.5;
        data.cell.styles.font = family('bold')[0];
        data.cell.styles.fontStyle = family('bold')[1] as 'normal';
      }
      if (raw.kind === 'note') {
        data.cell.styles.font = family('serif')[0];
        data.cell.styles.fontStyle = family('serif')[1] as 'normal';
        data.cell.styles.textColor = MUTED;
        data.cell.styles.fontSize = 10;
        data.cell.styles.minCellHeight = 16;
        data.cell.styles.cellPadding = { top: 0, bottom: 6, left: 102, right: 6 };
      }
      if (raw.kind === 'cancelled') {
        data.cell.styles.textColor = MUTED;
        data.cell.styles.font = family('serif')[0];
        data.cell.styles.fontStyle = family('serif')[1] as 'normal';
        data.cell.styles.fontSize = 10.5;
      }
      if (raw.kind === 'date' || raw.kind === 'total') {
        if (raw.muted) data.cell.styles.textColor = MUTED;
      }
    },
    didDrawCell: (data: CellHookData) => {
      const raw = data.cell.raw as Cell | undefined;
      if (data.section !== 'body' || !raw || typeof raw !== 'object' || raw.kind !== 'meal') return;
      const { choice, amount } = raw;
      const cx = data.cell.x + 6;
      const cy = data.cell.y + data.cell.height / 2;
      if (choice === 'none') {
        use('body', 9, LINE);
        doc.text('—', cx + 2, cy + 3);
        return;
      }
      const text = `${CHOICE_LABEL[choice]} · ${m(amount)}`;
      const tw = width(text, 'bold', 8);
      const egg = choice === 'egg';
      doc.setFillColor(...(egg ? CORAL_SOFT : INK_SOFT));
      doc.roundedRect(cx, cy - 7.5, tw + 14, 15, 7.5, 7.5, 'F');
      doc.setFillColor(...(egg ? CORAL : INK));
      doc.circle(cx + 7, cy, 2, 'F');
      use('bold', 8, egg ? CORAL_DEEP : INK);
      doc.text(text, cx + 12, cy + 2.9);
    },
  });

  // Payment proof pages
  if (bill.proofs?.length) {
    doc.addPage();
    paintPaper();
    contHeader();
    let py = 70;
    sectionTitle('Payment proof', 'as shared', py);
    py += 18;
    const gap = 16;
    const many = bill.proofs.length > 1;
    const colW = many ? (W - 2 * M - gap) / 2 : Math.min(W - 2 * M, 340);
    const maxH = H - 52 - 40 - 90;
    let colIdx = 0;
    let rowH = 0;
    bill.proofs.forEach((p, i) => {
      const scale = Math.min((colW - 16) / p.width, maxH / p.height, 1.2);
      const iw = p.width * scale;
      const ih = p.height * scale;
      if (py + ih + 40 > H - 52 || (many && colIdx === 0 && i > 0 && py + ih + 40 > H - 52)) {
        doc.addPage();
        paintPaper();
        contHeader();
        py = 62;
        colIdx = 0;
        rowH = 0;
      }
      const x = many ? M + colIdx * (colW + gap) : (W - colW) / 2;
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...LINE);
      doc.setLineWidth(0.6);
      doc.rect(x, py, colW, ih + 36, 'FD');
      doc.addImage(p.dataUrl, 'JPEG', x + (colW - iw) / 2, py + 8, iw, ih, undefined, 'FAST');
      label(`Screenshot ${i + 1}`, x + 8, py + ih + 26);
      rowH = Math.max(rowH, ih + 36);
      if (many && colIdx === 0) colIdx = 1;
      else {
        colIdx = 0;
        py += rowH + gap;
        rowH = 0;
      }
    });
  }

  // Footer on every page
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.6);
    doc.line(M, H - 38, W - M, H - 38);
    use('serif', 10.5, MUTED);
    doc.text('Tiffin Ledger — every meal, counted.', M, H - 22);
    label(`${billRef} · Page ${i} of ${pages}`, W - M, H - 23, MUTED, 'right');
  }

  return doc.output('blob');

  // ----- helpers that need doc / fonts -----
  function sectionTitle(title: string, accent: string, yy: number, aside?: string) {
    use('display', 11, INK);
    doc.text(title.toUpperCase(), M, yy);
    const ax = M + width(title.toUpperCase(), 'display', 11) + 7; // measure before switching font
    use('serif', 14, CORAL);
    doc.text(accent, ax, yy + 0.5);
    if (aside) label(aside, W - M, yy - 1, MUTED, 'right');
  }

  function drawMealCard(meal: MealKey, list: SummaryRow[], x: number, yy: number, w: number, h: number) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.6);
    doc.rect(x, yy, w, h, 'FD');
    use('display', 9.5, INK);
    doc.text(MEAL_LABEL[meal].toUpperCase(), x + 12, yy + 22);
    let ry = yy + 44;
    if (!list.length) {
      use('serif', 11, MUTED);
      doc.text('Not taken', x + 12, ry);
    }
    for (const r of list) {
      const egg = r.choice === 'egg';
      doc.setFillColor(...(egg ? CORAL : INK));
      doc.circle(x + 15, ry - 3, 2.6, 'F');
      use('body', 9, TEXT);
      doc.text(CHOICE_LABEL[r.choice], x + 23, ry);
      const cx2 = x + 23 + width(CHOICE_LABEL[r.choice], 'body', 9) + 6;
      use('body', 8.5, MUTED);
      doc.text(`${r.count} × ${m(r.unit)}`, cx2, ry);
      use('bold', 9, TEXT);
      doc.text(m(r.subtotal), x + w - 12, ry, { align: 'right' });
      ry += 19;
    }
    const total = list.reduce((s, r) => s + r.subtotal, 0);
    doc.setDrawColor(...LINE);
    doc.line(x + 12, yy + h - 26, x + w - 12, yy + h - 26);
    label('Subtotal', x + 12, yy + h - 10);
    use('bold', 11, INK);
    doc.text(m(Math.round(total * 100) / 100), x + w - 12, yy + h - 9, { align: 'right' });
  }

  function buildRows(lines: BillLine[]): RowInput[] {
    const out: Cell[][] = [];
    const multiWeek = lines.length > 7;
    let weekTotal = 0;
    lines.forEach((l, i) => {
      const date: Cell = { kind: 'date', content: `${WEEKDAY_SHORT[weekday(l.date)]} ${fmtDay(l.date)}`, muted: l.cancelled };
      if (l.cancelled) {
        out.push([date, { kind: 'cancelled', content: 'Cancelled — no meals this day', colSpan: 3 }, { kind: 'total', content: m(0), muted: true }]);
      } else {
        out.push([
          date,
          ...MEALS.map((k): Cell => ({ kind: 'meal', content: '', choice: l.meals[k], amount: l.amounts[k] })),
          { kind: 'total', content: m(l.total) },
        ]);
      }
      if (l.note) out.push([{ kind: 'note', content: `“${l.note}”`, colSpan: 5 }]);
      weekTotal += l.total;
      const last = i === lines.length - 1;
      if (multiWeek && (weekday(l.date) === paydayOf(settings) || last)) {
        out.push([
          { kind: 'week', content: `Week to ${WEEKDAY_SHORT[weekday(l.date)]} ${fmtDay(l.date)}`, colSpan: 4 },
          { kind: 'week', content: m(Math.round(weekTotal * 100) / 100), styles: { halign: 'right' } },
        ]);
        weekTotal = 0;
      }
    });
    // Extra fields (kind, choice…) ride along on each cell and come back as cell.raw in hooks.
    return out as unknown as RowInput[];
  }
}

type Cell =
  | { kind: 'date' | 'total'; content: string; muted?: boolean; styles?: object }
  | { kind: 'meal'; content: ''; choice: BillLine['meals'][MealKey]; amount: number }
  | { kind: 'cancelled' | 'note' | 'week'; content: string; colSpan?: number; styles?: object };

function billStats(lines: BillLine[]) {
  return {
    days: lines.length,
    cancelled: lines.filter((l) => l.cancelled).length,
    meals: lines.reduce((s, l) => s + MEALS.filter((k) => l.meals[k] !== 'none').length, 0),
  };
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** "14–27 NOV" + "2026", or "28 NOV – 4 DEC" + "2026", or "29 DEC – 4 JAN" + "2026–27". */
function rangeParts(from: string, to: string): [string, string] {
  const a = parseISO(from);
  const b = parseISO(to);
  const sameYear = a.getFullYear() === b.getFullYear();
  const year = sameYear ? String(b.getFullYear()) : `${a.getFullYear()}–${String(b.getFullYear()).slice(2)}`;
  if (from === to) return [`${b.getDate()} ${MONTHS[b.getMonth()]}`, year];
  if (sameYear && a.getMonth() === b.getMonth()) return [`${a.getDate()}–${b.getDate()} ${MONTHS[b.getMonth()]}`, year];
  return [`${a.getDate()} ${MONTHS[a.getMonth()]} – ${b.getDate()} ${MONTHS[b.getMonth()]}`, year];
}

function rangeText(from: string, to: string) {
  const [r, y] = rangeParts(from, to);
  return `${r} ${y}`;
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function clip(doc: JsPDF, text: string, max: number): string {
  if (doc.getTextWidth(text) <= max) return text;
  let t = text;
  while (t.length > 1 && doc.getTextWidth(`${t}…`) > max) t = t.slice(0, -1);
  return `${t}…`;
}

function drawLogo(doc: JsPDF, x: number, y: number, s: number) {
  const k = s / 64;
  doc.setFillColor(...CREAM);
  doc.roundedRect(x, y, s, s, 3, 3, 'F');
  doc.setFillColor(...INK);
  doc.roundedRect(x + 15 * k, y + 21 * k, 34 * k, 9 * k, 1, 1, 'F');
  doc.roundedRect(x + 15 * k, y + 33 * k, 34 * k, 9 * k, 1, 1, 'F');
  doc.setFillColor(...CORAL);
  doc.roundedRect(x + 15 * k, y + 45 * k, 34 * k, 9 * k, 1, 1, 'F');
  doc.roundedRect(x + 20 * k, y + 12 * k, 24 * k, 4 * k, 1, 1, 'F');
  doc.setFillColor(...INK);
  doc.rect(x + 25 * k, y + 15 * k, 3 * k, 6 * k, 'F');
  doc.rect(x + 36 * k, y + 15 * k, 3 * k, 6 * k, 'F');
}

/** A round rubber stamp, rotated like it was pressed by hand. */
function drawStamp(
  doc: JsPDF,
  cx: number,
  cy: number,
  word: string,
  sub: string,
  color: RGB,
  family: (f: Face) => [string, string],
) {
  doc.setDrawColor(...color);
  doc.setLineWidth(1.8);
  doc.circle(cx, cy, 36, 'S');
  doc.setLineWidth(0.7);
  doc.circle(cx, cy, 31, 'S');
  const angle = 14;
  const rad = (angle * Math.PI) / 180;
  const put = (t: string, f: Face, size: number, dy: number) => {
    doc.setFont(...family(f));
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const w = doc.getTextWidth(t);
    // centre the rotated text on (cx, cy + dy along the rotated vertical)
    const ox = cx + dy * Math.sin(rad);
    const oy = cy + dy * Math.cos(rad);
    doc.text(t, ox - (w / 2) * Math.cos(rad), oy + (w / 2) * Math.sin(rad), { angle });
  };
  put(word, 'display', word.length > 4 ? 11.5 : 14, 4);
  put(sub, 'mono', 6.2, 15);
}

// ---------- sharing ----------

export function billFileName(bill: Pick<PdfBill, 'title' | 'from' | 'to'>): string {
  return `Tiffin-Ledger_${bill.title.replace(/[^A-Za-z0-9]+/g, '-')}_${bill.from}_to_${bill.to}.pdf`.replace(/-+_/g, '_');
}

/** Touch devices share (WhatsApp, Mail…); computers download. */
export function prefersShare(): boolean {
  if (typeof navigator === 'undefined' || !navigator.canShare) return false;
  try {
    const probe = new File([new Blob(['x'], { type: 'application/pdf' })], 'x.pdf', { type: 'application/pdf' });
    return navigator.canShare({ files: [probe] }) && !window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  } catch {
    return false;
  }
}

/**
 * Must be called directly inside a tap handler (no awaits before it), or iOS refuses to
 * open the share sheet. Prepare the file first, then call this on the next tap.
 */
export function shareFile(file: File, text: string): Promise<void> {
  return navigator.share({ files: [file], title: file.name, text }).catch((e: Error) => {
    if (e.name !== 'AbortError') throw e;
  });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
