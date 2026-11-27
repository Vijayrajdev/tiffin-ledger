import type { AppData, DayOverride, Payment, PriceVersion, Settings } from '../lib/types';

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
  deletePayment(id: string): Promise<void>;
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
