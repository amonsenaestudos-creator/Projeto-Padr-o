import { create } from 'zustand';
import type { EventItem } from '@/types';
import * as eventService from '@/services/events';
import type { EventInput } from '@/services/events';

function addDays(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface EventState {
  events: EventItem[];
  loading: boolean;
  loadRange: (from: string, to: string) => Promise<void>;
  create: (input: EventInput) => Promise<void>;
  update: (id: string, input: EventInput) => Promise<void>;
  remove: (id: string) => Promise<void>;
  restoreDeleted: (deletionId: string) => Promise<void>;
}

export const useEventStore = create<EventState>((set, get) => ({
  events: [],
  loading: false,
  loadRange: async (from, to) => {
    set({ loading: true });
    try {
      const events = await eventService.listEvents(from, to);
      set({ events, loading: false });
    } catch {
      set({ loading: false });
    }
  },
  create: async (input) => {
    await eventService.createEvent(input);
    const ev = get().events;
    const from = ev[0]?.startDate ?? input.startDate;
    const to = ev[ev.length - 1]?.startDate ?? input.startDate;
    await get().loadRange(from < input.startDate ? from : input.startDate, to > input.startDate ? to : input.startDate);
  },
  update: async (id, input) => {
    await eventService.updateEvent(id, input);
    const ev = get().events;
    const from = ev[0]?.startDate ?? input.startDate;
    const to = ev[ev.length - 1]?.startDate ?? input.startDate;
    await get().loadRange(from, to);
  },
  remove: async (id) => {
    await eventService.deleteEvent(id);
    set((s) => ({ events: s.events.filter((e) => e.id !== id) }));
  },
  restoreDeleted: async (deletionId) => {
    const event = await eventService.restoreDeletedEvent(deletionId);
    const ev = get().events;
    const dates = ev.map((e) => e.startDate).concat(event.startDate).sort();
    await get().loadRange(dates[0] ?? event.startDate, dates[dates.length - 1] ?? event.startDate);
  },
}));

export { addDays };
