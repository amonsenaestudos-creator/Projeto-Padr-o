import { create } from 'zustand';
import type { InboxItem, InboxKind } from '@/types';
import * as service from '@/services/inbox';
import type { InboxTarget } from '@/services/inbox';

interface InboxState {
  items: InboxItem[];
  loading: boolean;
  load: () => Promise<void>;
  add: (content: string, kind?: InboxKind) => Promise<void>;
  update: (id: string, content: string, kind: InboxKind) => Promise<void>;
  setStatus: (id: string, status: InboxItem['status']) => Promise<void>;
  remove: (id: string) => Promise<void>;
  convert: (item: InboxItem, target: InboxTarget) => Promise<void>;
}

export const useInboxStore = create<InboxState>((set, get) => ({
  items: [],
  loading: false,
  load: async () => {
    set({ loading: true });
    try {
      const items = await service.listInbox();
      set({ items, loading: false });
    } catch {
      set({ loading: false });
    }
  },
  add: async (content, kind = 'idea') => {
    await service.addInbox(content, kind);
    await get().load();
  },
  update: async (id, content, kind) => {
    await service.updateInbox(id, content, kind);
    await get().load();
  },
  setStatus: async (id, status) => {
    await service.setInboxStatus(id, status);
    await get().load();
  },
  remove: async (id) => {
    await service.deleteInbox(id);
    set((s) => ({ items: s.items.filter((i) => i.id !== id) }));
  },
  convert: async (item, target) => {
    await service.convertInboxItem(item, target);
    await get().load();
  },
}));
