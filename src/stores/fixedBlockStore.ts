import { create } from 'zustand';
import type { FixedBlock } from '@/types';
import * as service from '@/services/fixedBlocks';
import type { FixedBlockInput } from '@/services/fixedBlocks';

interface FixedBlockState {
  blocks: FixedBlock[];
  loading: boolean;
  load: () => Promise<void>;
  create: (input: FixedBlockInput) => Promise<void>;
  update: (id: string, input: FixedBlockInput) => Promise<void>;
  setActive: (id: string, active: boolean) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

export const useFixedBlockStore = create<FixedBlockState>((set, get) => ({
  blocks: [],
  loading: false,
  load: async () => {
    set({ loading: true });
    try {
      const blocks = await service.listFixedBlocks();
      set({ blocks, loading: false });
    } catch {
      set({ loading: false });
    }
  },
  create: async (input) => {
    await service.createFixedBlock(input);
    await get().load();
  },
  update: async (id, input) => {
    await service.updateFixedBlock(id, input);
    await get().load();
  },
  setActive: async (id, active) => {
    await service.setFixedBlockActive(id, active);
    await get().load();
  },
  remove: async (id) => {
    await service.deleteFixedBlock(id);
    await get().load();
  },
}));
