import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { PdfButton, type PdfJob } from '../components/PdfButton';
import { ProofPicker } from '../components/ProofPicker';
import { UpiPay } from '../components/UpiPay';
import { Button, Card, Field, Label, Modal, Notice, PageTitle, Stat, cx, inputCls } from '../components/ui';
import { useReady } from '../data/AppContext';
import { newId } from '../data/store';
import { draftBill, nextBillNo, paydayOf, periodPresets, sortPayments, summarize, unpaidFrom, type BillDraft, type SummaryRow } from '../lib/billing';
import { WEEKDAY_LONG, daysBetween, fmtDay, fmtDayFull, fmtRange } from '../lib/dates';
import { billFileName, makeBillPdf, warmUpPdf, type PdfBill } from '../lib/pdf';
import { CHOICE_LABEL, MEAL_LABEL, type Payment, type Proof, type Settings } from '../lib/types';

const pdfOf = (p: Payment, proofs: Proof[]): PdfBill => ({
  title: `Bill #${p.billNo}`,
  billNo: p.billNo,
  from: p.from,
  to: p.to,
  lines: p.lines,
  mealsTotal: p.mealsTotal,
  adjustment: p.adjustment,
  total: p.amount,
  paidOn: p.paidOn,
  note: p.note,
  proofs,
});

async function job(bill: PdfBill, settings: Settings, fmt: (n: number) => string): Promise<PdfJob> {
  const blob = await makeBillPdf(bill, settings);
  return { blob, filename: billFileName(bill), text: `${bill.title} · ${fmtRange(bill.from, bill.to)} · ${fmt(bill.total)}` };
}

export function BillsPage({ go }: { go?: (tab: string) => void }) {
  const { data, settings, store, today, fmt } = useReady();
  const from = unpaidFrom(settings, data.payments);
  const payday = paydayOf(settings);
  const presets = useMemo(() => periodPresets(from, today, payday), [from, today, payday]);
  const [presetId, setPresetId] = useState<string>('payday');
  const [customTo, setCustomTo] = useState('');
  const [paidOn, setPaidOn] = useState(today);
  const [note, setNote] = useState('');
  const [proofs, setProofs] = useState<Proof[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [saved, setSaved] = useState<{ payment: Payment; proofs: Proof[] } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => warmUpPdf(), []);

  const preset = presets.find((p) => p.id === presetId);
  const to = presetId === 'custom' ? customTo : (preset?.to ?? presets[0].to);
  const valid = !!to && to >= from;
  const draft = valid ? draftBill(from, to, data, settings) : null;
  const payments = sortPayments(data.payments).reverse();
  const latest = payments[0];
  const sinceStart = today >= from ? draftBill(from, today, data, settings) : null;
  const opened = payments.find((p) => p.id === openId) ?? null;

  const draftPdf = (d: BillDraft): PdfBill => ({ title: 'Draft bill', ...d, note: note.trim() || undefined, proofs });

  async function confirmPay(d: BillDraft) {
    setError(null);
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
      ...(proofs.length ? { proofIds: proofs.map((p) => p.id) } : {}),
    };
    try {
      // Screenshots first so the bill never points at a missing image. Writes are cached
      // locally right away, so this doesn't wait on the network.
      proofs.forEach((p) => void store.saveProof(p).catch((e) => setError(String(e.message ?? e))));
      void store.addPayment(
        payment,
        d.drifts.map((x) => ({ id: x.payment.id, settledTotal: x.current })),
      );
      setSaved({ payment, proofs });
      setConfirming(false);
      setNote('');
      setProofs([]);
      setPresetId('payday');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div>
      <PageTitle kicker={`Bills · Settle up on ${WEEKDAY_LONG[payday]}`} title="Bills" accent={`${payments.length} paid`} />

      <div className="grid grid-cols-2 border-t border-l border-line @2xl:grid-cols-3">
        <Stat
          label="Unpaid since"
          value={today >= from ? fmtDay(from) : '—'}
          sub={today >= from ? `${daysBetween(from, today) + 1} days` : `Paid up to ${fmtDay(latest?.to ?? from)}`}
        />
        <Stat
          accent
          label="Owed up to today"
          value={fmt(sinceStart?.total ?? 0)}
          sub={sinceStart?.adjustment ? `incl. ${fmt(sinceStart.adjustment)} in changes` : 'Usual meals with your changes'}
        />
        <div className="col-span-2 @2xl:col-span-1">
          <Stat label="Last payment" value={latest ? fmt(latest.amount) : '—'} sub={latest ? `on ${fmtDay(latest.paidOn)}` : 'No bills yet'} />
        </div>
      </div>

      <Card className="mt-8 animate-fade-up">
        <div className="border-b border-line px-4 py-4 sm:px-5">
          <h2 className="text-xl font-black text-ink uppercase">Pay a bill</h2>
          <p className="mt-1 text-sm text-muted">
            Starts on <b className="text-text">{fmtDayFull(from)}</b>, the first unpaid day. Choose how far this payment covers.
          </p>
        </div>
        <div className="space-y-5 p-4 sm:p-5">
          <div className="grid grid-cols-2 border-t border-l border-line sm:grid-cols-3 lg:grid-cols-5">
            {[...presets, { id: 'custom', label: 'Custom date', to: '' }].map((p, i, all) => {
              const active = p.id === presetId;
              const lastAlone = i === all.length - 1 && all.length % 2 === 1; // avoid an empty cell on phones
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPresetId(p.id);
                    if (p.id === 'custom' && !customTo) setCustomTo(presets[0].to);
                  }}
                  className={cx(
                    'cursor-pointer border-r border-b border-line px-3 py-3 text-left transition-colors duration-300 sm:px-4',
                    lastAlone && 'col-span-2 sm:col-span-1',
                    active ? 'bg-ink text-on-ink' : 'hover:bg-surface',
                  )}
                >
                  <div className={cx('label', active ? 'opacity-75' : 'text-muted')}>{p.label}</div>
                  <div className="tabular mt-0.5 text-sm font-semibold">{p.to ? `${fmtDay(p.to)} · ${daysBetween(from, p.to) + 1}d` : 'Pick end date'}</div>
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

          <div>
            <Label className="mb-2">Payment screenshot · optional</Label>
            <ProofPicker proofs={proofs} onAdd={(p) => setProofs((x) => [...x, p])} onRemove={(p) => setProofs((x) => x.filter((y) => y.id !== p.id))} />
            <p className="mt-2 text-xs text-muted">Crop it to the amount and reference. It's added to the PDF.</p>
          </div>

          {!valid && <Notice tone="coral">Pick an end date on or after {fmtDay(from)}.</Notice>}
          {error && <Notice tone="coral">{error}</Notice>}

          {draft && (
            <>
              <BillSummary draft={draft} />
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-start sm:justify-end">
                <PdfButton
                  label="Share draft PDF"
                  version={`${draft.from}|${draft.to}|${draft.total}|${note}|${proofs.map((p) => p.id).join()}`}
                  make={() => job(draftPdf(draft), settings, fmt)}
                />
                <Button
                  variant={settings.kitchenUpi ? 'ink' : 'coral'}
                  size="lg"
                  disabled={draft.lines.length === 0}
                  onClick={() => setConfirming(true)}
                >
                  ✓ Mark {fmt(draft.total)} as paid
                </Button>
                {draft.lines.length > 0 && settings.kitchenUpi && (
                  <UpiPay
                    amount={draft.total}
                    note={`Tiffin bill ${fmtRange(draft.from, draft.to)}`}
                    onPaid={() => {
                      setNote((n) => n || `Paid by UPI to ${settings.kitchenUpi}`);
                      setPaidOn(today);
                      setConfirming(true);
                    }}
                  />
                )}
              </div>
              {!settings.kitchenUpi && (
                <div className="text-right">
                  <UpiPay amount={draft.total} note="" onPaid={() => {}} go={go} />
                </div>
              )}
            </>
          )}
        </div>
      </Card>

      <section className="mt-10">
        <h2 className="mb-4 text-2xl font-black text-ink uppercase">
          Paid bills
          <span className="ml-3 font-serif text-xl font-normal text-coral normal-case italic [font-stretch:100%]">tap to open</span>
        </h2>
        {payments.length === 0 && <p className="text-sm text-muted">Bills you mark as paid appear here, each with its PDF.</p>}
        <div className="border-t border-line">
          {payments.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setOpenId(p.id)}
              className="flex w-full cursor-pointer items-center gap-4 border-b border-line py-4 text-left transition-colors hover:bg-surface sm:gap-6 sm:px-2"
            >
              <div className="w-12 shrink-0 font-serif text-3xl text-coral italic">#{p.billNo}</div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{fmtRange(p.from, p.to)}</div>
                <div className="truncate text-xs text-muted">
                  Paid {fmtDay(p.paidOn)} · {p.lines.length} days
                  {p.proofIds?.length ? ` · ${p.proofIds.length} screenshot${p.proofIds.length > 1 ? 's' : ''}` : ''}
                </div>
              </div>
              <div className="tabular shrink-0 text-lg font-semibold text-ink sm:text-xl">{fmt(p.amount)}</div>
              <span className="shrink-0 text-muted" aria-hidden>
                ›
              </span>
            </button>
          ))}
        </div>
      </section>

      <Modal open={confirming} onClose={() => setConfirming(false)} title="Confirm payment">
        {draft && (
          <div className="space-y-4">
            <p className="text-sm">
              Record a payment of <b className="tabular text-ink">{fmt(draft.total)}</b> for <b>{fmtRange(draft.from, draft.to)}</b>, paid on{' '}
              <b>{fmtDayFull(paidOn)}</b>
              {proofs.length ? `, with ${proofs.length} screenshot${proofs.length > 1 ? 's' : ''}` : ''}?
            </p>
            {draft.to > today && <Notice>This pays ahead to {fmtDay(draft.to)}. If you cancel meals in that time, the difference comes off your next bill.</Notice>}
            <div className="flex justify-end gap-3">
              <Button variant="ghost" onClick={() => setConfirming(false)}>
                Cancel
              </Button>
              <Button variant="coral" onClick={() => confirmPay(draft)}>
                Yes, mark as paid
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!saved} onClose={() => setSaved(null)} title="Payment saved">
        {saved && (
          <div className="space-y-5 text-center">
            <div className="font-serif text-6xl text-coral italic">✓</div>
            <p>
              Bill #{saved.payment.billNo} · {fmtRange(saved.payment.from, saved.payment.to)}
              <br />
              <b className="tabular text-2xl text-ink">{fmt(saved.payment.amount)}</b>
            </p>
            <p className="text-sm text-muted">Send the PDF to the kitchen on WhatsApp, email or any app.</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
              <PdfButton auto variant="coral" size="lg" version={saved.payment.id} make={() => job(pdfOf(saved.payment, saved.proofs), settings, fmt)} />
              <Button variant="ghost" size="lg" onClick={() => setSaved(null)}>
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!opened} onClose={() => setOpenId(null)} title={opened ? `Bill #${opened.billNo}` : ''}>
        {opened && <PaidBill payment={opened} isLatest={opened.id === latest?.id} onClose={() => setOpenId(null)} />}
      </Modal>
    </div>
  );
}

function PaidBill({ payment, isLatest, onClose }: { payment: Payment; isLatest: boolean; onClose: () => void }) {
  const { store, settings, fmt } = useReady();
  const [proofs, setProofs] = useState<Proof[] | null>(null);
  const [confirmUndo, setConfirmUndo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = payment.proofIds ?? [];

  useEffect(() => {
    let live = true;
    store
      .getProofs(payment.proofIds ?? [])
      .then((p) => live && setProofs(p))
      .catch((e) => live && (setProofs([]), setError(String(e.message ?? e))));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payment.id, ids.join()]);

  async function add(p: Proof) {
    setError(null);
    try {
      setProofs((x) => [...(x ?? []), p]);
      await Promise.race([store.saveProof(p), new Promise((r) => setTimeout(r, 300))]);
      await store.updatePayment(payment.id, { proofIds: [...ids, p.id] });
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function remove(p: Proof) {
    setProofs((x) => (x ?? []).filter((y) => y.id !== p.id));
    void store.updatePayment(payment.id, { proofIds: ids.filter((id) => id !== p.id) });
    void store.deleteProof(p.id);
  }

  const rows = summarize(payment.lines);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 bg-ink px-4 py-3 text-on-ink">
        <div className="min-w-0 flex-[1_1_11rem]">
          <div className="label opacity-70">{fmtRange(payment.from, payment.to)}</div>
          <div className="text-xs opacity-80">
            Paid {fmtDayFull(payment.paidOn)} · {payment.lines.length} days
          </div>
        </div>
        <div className="tabular text-3xl font-semibold">{fmt(payment.amount)}</div>
      </div>
      <div className="-mx-4 border-t border-line text-sm sm:mx-0 sm:border-x">
        {rows.map((r) => (
          <LineRow key={`${r.meal}${r.choice}${r.unit}`} title={<MealTitle meal={r.meal} choice={r.choice} />} sub={`${r.count} × ${fmt(r.unit)}`} amount={fmt(r.subtotal)} />
        ))}
        {payment.adjustment !== 0 && <LineRow tone="coral" title="Changes to earlier bills" amount={fmt(payment.adjustment)} />}
      </div>
      {payment.note && <p className="font-serif text-lg text-muted italic">“{payment.note}”</p>}

      <div>
        <Label className="mb-2">Payment screenshots</Label>
        {proofs === null ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : (
          <ProofPicker proofs={proofs} onAdd={add} onRemove={remove} />
        )}
      </div>
      {error && <Notice tone="coral">{error}</Notice>}

      <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
        {isLatest ? (
          <Button variant="plain" onClick={() => setConfirmUndo(true)}>
            Undo this payment
          </Button>
        ) : (
          <span />
        )}
        {proofs !== null && (
          <PdfButton auto variant="coral" version={`${payment.id}|${proofs.map((p) => p.id).join()}`} make={() => job(pdfOf(payment, proofs), settings, fmt)} />
        )}
      </div>

      {confirmUndo && (
        <div className="space-y-3 border border-coral-deep/40 bg-coral-soft/50 p-4">
          <p className="text-sm">Remove Bill #{payment.billNo}? Those days become unpaid again, and its screenshots are deleted.</p>
          {payment.adjustment !== 0 && <p className="text-xs text-muted">Adjustments it absorbed for earlier bills stay settled. Check your next total.</p>}
          <div className="flex justify-end gap-3">
            <Button size="sm" variant="ghost" onClick={() => setConfirmUndo(false)}>
              Keep it
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                void store.deletePayment(payment.id);
                onClose();
              }}
            >
              Remove bill
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function LineRow({ title, sub, amount, tone }: { title: ReactNode; sub?: ReactNode; amount: string; tone?: 'coral' }) {
  return (
    <div className={cx('flex items-center gap-3 border-b border-line px-3 py-2.5 sm:px-4', tone === 'coral' && 'bg-coral-soft/60')}>
      <div className="min-w-0 flex-1">
        <div className="font-medium">{title}</div>
        {sub && <div className="tabular text-xs text-muted">{sub}</div>}
      </div>
      <div className="tabular shrink-0 text-right font-semibold">{amount}</div>
    </div>
  );
}

function MealTitle({ meal, choice }: { meal: SummaryRow['meal']; choice: SummaryRow['choice'] }) {
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden className={cx('h-2 w-2 shrink-0 rounded-full', choice === 'egg' ? 'bg-coral' : 'bg-ink')} />
      <span>
        {MEAL_LABEL[meal]} <span className="text-muted">· {CHOICE_LABEL[choice]}</span>
      </span>
    </span>
  );
}

function BillSummary({ draft }: { draft: BillDraft }) {
  const { fmt } = useReady();
  const rows = summarize(draft.lines);
  const cancelled = draft.lines.filter((l) => l.cancelled).length;
  return (
    <div className="border border-line">
      <div className="text-sm">
        {rows.length === 0 && <div className="px-4 py-3 text-muted">No meals in this period.</div>}
        {rows.map((r) => (
          <LineRow
            key={`${r.meal}${r.choice}${r.unit}`}
            title={<MealTitle meal={r.meal} choice={r.choice} />}
            sub={`${r.count} × ${fmt(r.unit)}`}
            amount={fmt(r.subtotal)}
          />
        ))}
        {draft.drifts.map((d) => (
          <LineRow
            key={d.payment.id}
            tone="coral"
            title={`Changes to Bill #${d.payment.billNo}`}
            sub={`${fmtRange(d.payment.from, d.payment.to)} · was ${fmt(d.payment.settledTotal)}, now ${fmt(d.current)}`}
            amount={fmt(d.diff)}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1 bg-ink px-4 py-3 text-on-ink">
        <div className="min-w-0 flex-[1_1_11rem]">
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
