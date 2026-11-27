import { useEffect, useMemo, useState } from 'react';
import { Button, Card, Field, Label, Modal, Notice, PageTitle, Stat, cx, inputCls } from '../components/ui';
import { useReady } from '../data/AppContext';
import { newId } from '../data/store';
import { draftBill, nextBillNo, periodPresets, sortPayments, summarize, unpaidFrom, type BillDraft } from '../lib/billing';
import { daysBetween, fmtDay, fmtDayFull, fmtRange } from '../lib/dates';
import { billFileName, makeBillPdf, shareOrDownload, type PdfBill } from '../lib/pdf';
import { CHOICE_LABEL, MEAL_LABEL, type Payment } from '../lib/types';

export function BillsPage() {
  const { data, settings, store, today, fmt } = useReady();
  const from = unpaidFrom(settings, data.payments);
  const presets = useMemo(() => periodPresets(from, today), [from, today]);
  const [presetId, setPresetId] = useState<string>('friday');
  const [customTo, setCustomTo] = useState('');
  const [paidOn, setPaidOn] = useState(today);
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState<{ payment: Payment; blob: Blob | null } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [undo, setUndo] = useState<Payment | null>(null);

  useEffect(() => {
    void import('jspdf'); // warm up so sharing feels instant
  }, []);

  const preset = presets.find((p) => p.id === presetId);
  const to = presetId === 'custom' ? customTo : (preset?.to ?? presets[0].to);
  const valid = !!to && to >= from;
  const draft = valid ? draftBill(from, to, data, settings) : null;
  const payments = sortPayments(data.payments).reverse();
  const latest = payments[0];
  const sinceStart = today >= from ? draftBill(from, today, data, settings) : null;

  const pdfFor = (p: Payment): PdfBill => ({
    title: `Bill #${p.billNo}`,
    from: p.from,
    to: p.to,
    lines: p.lines,
    mealsTotal: p.mealsTotal,
    adjustment: p.adjustment,
    total: p.amount,
    paidOn: p.paidOn,
    note: p.note,
  });

  async function preview(d: BillDraft) {
    setBusy('preview');
    try {
      const bill: PdfBill = { title: 'Draft bill', ...d, note: note.trim() || undefined };
      const blob = await makeBillPdf(bill, settings);
      await shareOrDownload(blob, billFileName(bill), `Meal bill ${fmtRange(d.from, d.to)}`);
    } finally {
      setBusy(null);
    }
  }

  async function confirmPay(d: BillDraft) {
    setBusy('pay');
    try {
      const payment: Payment = {
        id: newId(),
        billNo: nextBillNo(data.payments),
        from: d.from,
        to: d.to,
        paidOn,
        mealsTotal: d.mealsTotal,
        adjustment: d.adjustment,
        amount: d.total,
        settledTotal: d.mealsTotal,
        lines: d.lines,
        createdAt: Date.now(),
        ...(note.trim() ? { note: note.trim() } : {}),
      };
      // Don't wait for the server: with the offline cache the write is safe locally right away.
      void store.addPayment(
        payment,
        d.drifts.map((x) => ({ id: x.payment.id, settledTotal: x.current })),
      );
      setConfirming(false);
      setNote('');
      setPresetId('friday');
      setDone({ payment, blob: null });
      const blob = await makeBillPdf(pdfFor(payment), settings);
      setDone({ payment, blob });
    } finally {
      setBusy(null);
    }
  }

  async function share(p: Payment, blob?: Blob | null) {
    setBusy(p.id);
    try {
      const b = blob ?? (await makeBillPdf(pdfFor(p), settings));
      await shareOrDownload(b, billFileName(pdfFor(p)), `Meal bill #${p.billNo} · ${fmtRange(p.from, p.to)} · ${fmt(p.amount)}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <PageTitle kicker="Bills · Settle up on Friday" title="Bills" accent={`${payments.length} paid`} />

      <div className="grid grid-cols-2 border-t border-l border-line md:grid-cols-3">
        <Stat label="Unpaid since" value={today >= from ? fmtDay(from) : '—'} sub={today >= from ? `${daysBetween(from, today) + 1} days` : `Paid up to ${fmtDay(latest?.to ?? from)}`} />
        <Stat accent label="Owed up to today" value={fmt(sinceStart?.total ?? 0)} sub={sinceStart?.adjustment ? `incl. ${fmt(sinceStart.adjustment)} in changes` : 'Usual meals with your changes'} />
        <Stat label="Last payment" value={latest ? fmt(latest.amount) : '—'} sub={latest ? `on ${fmtDay(latest.paidOn)}` : 'No bills yet'} />
      </div>

      <Card className="mt-8 animate-fade-up">
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-xl font-black text-ink uppercase">Pay a bill</h2>
          <p className="mt-1 text-sm text-muted">
            Starts on <b className="text-text">{fmtDayFull(from)}</b>, the first unpaid day. Choose how far this payment covers.
          </p>
        </div>
        <div className="space-y-5 p-5">
          <div className="grid grid-cols-2 border-t border-l border-line sm:grid-cols-3 lg:grid-cols-5">
            {[...presets, { id: 'custom', label: 'Custom date', to: '' }].map((p) => {
              const active = p.id === presetId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPresetId(p.id);
                    if (p.id === 'custom' && !customTo) setCustomTo(presets[0].to);
                  }}
                  className={cx(
                    'cursor-pointer border-r border-b border-line px-4 py-3 text-left transition-colors duration-300',
                    active ? 'bg-ink text-on-ink' : 'hover:bg-surface',
                  )}
                >
                  <div className={cx('label', active ? 'opacity-75' : 'text-muted')}>{p.label}</div>
                  <div className="tabular mt-0.5 text-sm font-semibold">
                    {p.to ? `${fmtDay(p.to)} · ${daysBetween(from, p.to) + 1}d` : 'Pick end date'}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {presetId === 'custom' && (
              <Field label="Covers up to">
                <input type="date" className={inputCls} value={customTo} min={from} onChange={(e) => setCustomTo(e.target.value)} />
              </Field>
            )}
            <Field label="Paid on">
              <input type="date" className={inputCls} value={paidOn} onChange={(e) => setPaidOn(e.target.value || today)} />
            </Field>
            <Field label="Note (optional)">
              <input className={inputCls} value={note} maxLength={160} placeholder="e.g. paid by UPI" onChange={(e) => setNote(e.target.value)} />
            </Field>
          </div>

          {!valid && <Notice tone="coral">Pick an end date on or after {fmtDay(from)}.</Notice>}

          {draft && (
            <>
              <BillSummary draft={draft} />
              <div className="flex flex-wrap justify-end gap-3">
                <Button variant="ghost" disabled={!!busy} onClick={() => preview(draft)}>
                  {busy === 'preview' ? 'Making PDF…' : '⇢ Preview PDF'}
                </Button>
                <Button variant="coral" size="lg" disabled={!!busy || draft.lines.length === 0} onClick={() => setConfirming(true)}>
                  ✓ Mark {fmt(draft.total)} as paid
                </Button>
              </div>
            </>
          )}
        </div>
      </Card>

      <section className="mt-10">
        <h2 className="mb-4 text-2xl font-black text-ink uppercase">
          Paid bills
          <span className="ml-3 font-serif text-xl font-normal text-coral normal-case italic [font-stretch:100%]">history</span>
        </h2>
        {payments.length === 0 && <p className="text-sm text-muted">Bills you mark as paid appear here, each with its PDF.</p>}
        <div className="border-t border-line">
          {payments.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line py-4">
              <div className="w-14 font-serif text-3xl text-coral italic">#{p.billNo}</div>
              <div className="min-w-40 flex-1">
                <div className="font-semibold">{fmtRange(p.from, p.to)}</div>
                <div className="text-xs text-muted">
                  Paid {fmtDayFull(p.paidOn)} · {p.lines.length} days
                  {p.adjustment ? ` · ${fmt(p.adjustment)} adjustment` : ''}
                  {p.note ? ` · ${p.note}` : ''}
                </div>
              </div>
              <div className="tabular text-xl font-semibold text-ink">{fmt(p.amount)}</div>
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" disabled={busy === p.id} onClick={() => share(p)}>
                  {busy === p.id ? '…' : 'Share PDF'}
                </Button>
                {p.id === latest?.id && (
                  <Button size="sm" variant="plain" onClick={() => setUndo(p)}>
                    Undo
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <Modal open={confirming} onClose={() => setConfirming(false)} title="Confirm payment">
        {draft && (
          <div className="space-y-4">
            <p className="text-sm">
              Record a payment of <b className="tabular text-ink">{fmt(draft.total)}</b> for <b>{fmtRange(draft.from, draft.to)}</b>, paid on{' '}
              <b>{fmtDayFull(paidOn)}</b>?
            </p>
            {draft.to > today && (
              <Notice>
                This pays ahead to {fmtDay(draft.to)}. If you cancel meals in that time, the difference comes off your next bill.
              </Notice>
            )}
            <div className="flex justify-end gap-3">
              <Button variant="ghost" onClick={() => setConfirming(false)}>
                Cancel
              </Button>
              <Button variant="coral" disabled={busy === 'pay'} onClick={() => confirmPay(draft)}>
                Yes, mark as paid
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!done} onClose={() => setDone(null)} title="Payment saved">
        {done && (
          <div className="space-y-5 text-center">
            <div className="font-serif text-6xl text-coral italic">✓</div>
            <p>
              Bill #{done.payment.billNo} · {fmtRange(done.payment.from, done.payment.to)}
              <br />
              <b className="tabular text-2xl text-ink">{fmt(done.payment.amount)}</b>
            </p>
            <p className="text-sm text-muted">Send the PDF to the kitchen on WhatsApp, email or any app.</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Button variant="coral" size="lg" disabled={!done.blob || busy === done.payment.id} onClick={() => share(done.payment, done.blob)}>
                {done.blob ? '⇢ Share PDF' : 'Making PDF…'}
              </Button>
              <Button variant="ghost" size="lg" onClick={() => setDone(null)}>
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!undo} onClose={() => setUndo(null)} title="Undo payment">
        {undo && (
          <div className="space-y-4">
            <p className="text-sm">
              Remove Bill #{undo.billNo} ({fmtRange(undo.from, undo.to)}, {fmt(undo.amount)})? Those days become unpaid again.
            </p>
            {undo.adjustment !== 0 && (
              <Notice tone="coral">This bill included adjustments for earlier bills. They stay settled, so check your next total.</Notice>
            )}
            <div className="flex justify-end gap-3">
              <Button variant="ghost" onClick={() => setUndo(null)}>
                Keep it
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  void store.deletePayment(undo.id);
                  setUndo(null);
                }}
              >
                Remove bill
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function BillSummary({ draft }: { draft: BillDraft }) {
  const { fmt } = useReady();
  const rows = summarize(draft.lines);
  const cancelled = draft.lines.filter((l) => l.cancelled).length;
  return (
    <div className="border border-line">
      <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 text-sm">
        {rows.length === 0 && <div className="col-span-3 px-4 py-3 text-muted">No meals in this period.</div>}
        {rows.map((r) => (
          <div key={`${r.meal}${r.choice}${r.unit}`} className="col-span-3 grid grid-cols-subgrid border-b border-line px-4 py-2.5">
            <span>
              {MEAL_LABEL[r.meal]} <span className="text-muted">· {CHOICE_LABEL[r.choice]}</span>
            </span>
            <span className="tabular text-muted">
              {r.count} × {fmt(r.unit)}
            </span>
            <span className="tabular text-right font-semibold">{fmt(r.subtotal)}</span>
          </div>
        ))}
        {draft.drifts.map((d) => (
          <div key={d.payment.id} className="col-span-3 grid grid-cols-subgrid border-b border-line bg-coral-soft/60 px-4 py-2.5">
            <span>
              Changes to Bill #{d.payment.billNo} <span className="text-muted">· {fmtRange(d.payment.from, d.payment.to)}</span>
            </span>
            <span className="tabular text-muted">
              {fmt(d.payment.settledTotal)} → {fmt(d.current)}
            </span>
            <span className="tabular text-right font-semibold">{fmt(d.diff)}</span>
          </div>
        ))}
      </div>
      <div className="flex items-end justify-between bg-ink px-4 py-3 text-on-ink">
        <div>
          <Label className="text-on-ink/70!">Total · {fmtRange(draft.from, draft.to)}</Label>
          <div className="text-xs opacity-75">
            {draft.lines.length} days{cancelled ? ` · ${cancelled} cancelled` : ''}
          </div>
        </div>
        <div className="tabular text-3xl font-semibold">{fmt(draft.total)}</div>
      </div>
    </div>
  );
}
