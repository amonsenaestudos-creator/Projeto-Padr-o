import { create } from 'zustand';
import { db } from '@/database/database';
import { nowIso } from '@/utils/date';

interface SettingsState {
  values: Record<string, string>;
  loading: boolean;
  load: () => Promise<void>;
  get: (key: string, fallback?: string) => string;
  setSetting: (key: string, value: string) => Promise<void>;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  values: {},
  loading: false,
  load: async () => {
    set({ loading: true });
    try {
      const rows = await db.query<{ key: string; value: string }>('SELECT key, value FROM settings');
      const values: Record<string, string> = {};
      for (const r of rows) values[r.key] = r.value;
      set({ values, loading: false });
    } catch {
      // Keep UI usable even if settings table read fails; defaults will be used.
      set({ loading: false });
    }
  },
  get: (key, fallback = '') => get().values[key] ?? fallback,
  setSetting: async (key, value) => {
    await db.run(
      'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
      [key, value, nowIso()],
    );
    set((s) => ({ values: { ...s.values, [key]: value } }));
  },
}));
