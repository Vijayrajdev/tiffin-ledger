import type { AppData, DayOverride, Payment, PriceVersion, Proof, Settings } from '../lib/types';

/** Everything the screens can do to your data. Firestore and Preview mode both implement it. */
export interface Store {
  readonly kind: 'firestore' | 'local';
  subscribe(cb: (data: AppData) => void, onError?: (e: Error) => void): () => void;
  saveSettings(patch: Partial<Settings>): Promise<void>;
  /** Pass null to go back to the usual meals for that date. */
  setDay(date: string, override: DayOverride | null): Promise<void>;
  savePrice(version: PriceVersion): Promise<void>;
  deletePrice(id: string): Promise<void>;
  /** Records a payment and marks earlier bills' adjustments as absorbed. */
  addPayment(payment: Payment, settle: { id: string; settledTotal: number }[]): Promise<void>;
  /** Removes the payment and its screenshots. */
  deletePayment(id: string): Promise<void>;
  /** Update a paid bill's screenshots or note. */
  updatePayment(id: string, patch: Pick<Partial<Payment>, 'proofIds' | 'note'>): Promise<void>;
  saveProof(proof: Proof): Promise<void>;
  getProofs(ids: string[]): Promise<Proof[]>;
  deleteProof(id: string): Promise<void>;
  /** Replace all data (used by backup restore). */
  importAll(data: AppData): Promise<void>;
}

export const emptyData = (): AppData => ({ settings: null, prices: [], days: {}, payments: [] });

export function newId(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 20);
}

/** Firestore rejects `undefined`; strip it recursively before writing. */
export function clean<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
