import type { AppData } from '../lib/types';
import { clean, emptyData, type Store } from './store';

const KEY = 'tl-preview-data';

/** Preview mode: everything lives in this browser's storage. No account, no sync. */
export function createLocalStore(): Store {
  let data: AppData = load();
  const listeners = new Set<(d: AppData) => void>();

  function load(): AppData {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? { ...emptyData(), ...JSON.parse(raw) } : emptyData();
    } catch {
      return emptyData();
    }
  }

  async function commit(next: AppData) {
    data = clean(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      /* storage full or blocked: keep working in memory */
    }
    listeners.forEach((l) => l(data));
  }

  return {
    kind: 'local',
    subscribe(cb) {
      listeners.add(cb);
      cb(data);
      return () => listeners.delete(cb);
    },
    saveSettings: (patch) =>
      commit({ ...data, settings: { ...(data.settings ?? ({} as AppData['settings'])), ...patch } as AppData['settings'] }),
    setDay(date, override) {
      const days = { ...data.days };
      if (override) days[date] = override;
      else delete days[date];
      return commit({ ...data, days });
    },
    savePrice: (v) => commit({ ...data, prices: [...data.prices.filter((p) => p.id !== v.id), v] }),
    deletePrice: (id) => commit({ ...data, prices: data.prices.filter((p) => p.id !== id) }),
    addPayment(payment, settle) {
      const byId = new Map(settle.map((s) => [s.id, s.settledTotal]));
      const payments = data.payments.map((p) => (byId.has(p.id) ? { ...p, settledTotal: byId.get(p.id)! } : p));
      return commit({ ...data, payments: [...payments, payment] });
    },
    deletePayment: (id) => commit({ ...data, payments: data.payments.filter((p) => p.id !== id) }),
    importAll: (next) => commit(next),
  };
}
