import type { AppData, Proof } from '../lib/types';
import { clean, emptyData, type Store } from './store';

const KEY = 'tl-preview-data';
const PROOF_KEY = 'tl-preview-proofs';

function loadProofs(): Record<string, Proof> {
  try {
    return JSON.parse(localStorage.getItem(PROOF_KEY) ?? '{}');
  } catch {
    return {};
  }
}
function storeProofs(p: Record<string, Proof>) {
  try {
    localStorage.setItem(PROOF_KEY, JSON.stringify(p));
  } catch {
    throw new Error('Browser storage is full. Remove some screenshots or use the synced version.');
  }
}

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
    deletePayment(id) {
      const gone = data.payments.find((p) => p.id === id);
      const proofs = loadProofs();
      gone?.proofIds?.forEach((pid) => delete proofs[pid]);
      storeProofs(proofs);
      return commit({ ...data, payments: data.payments.filter((p) => p.id !== id) });
    },
    updatePayment: (id, patch) => commit({ ...data, payments: data.payments.map((p) => (p.id === id ? { ...p, ...patch } : p)) }),
    async saveProof(proof) {
      storeProofs({ ...loadProofs(), [proof.id]: proof });
    },
    async getProofs(ids) {
      const all = loadProofs();
      return ids.map((id) => all[id]).filter(Boolean);
    },
    async deleteProof(id) {
      const all = loadProofs();
      delete all[id];
      storeProofs(all);
    },
    importAll: (next) => commit(next),
  };
}
