import { create } from 'zustand';
import type { AlarmRow, AlarmInput, ScheduleOutcome } from '@/services/alarms';
import * as svc from '@/services/alarms';

interface AlarmState {
  alarms: AlarmRow[];
  loading: boolean;
  status: Record<string, ScheduleOutcome>;
  lastTest: ScheduleOutcome | null;
  load: () => Promise<void>;
  create: (input: AlarmInput) => Promise<void>;
  update: (id: string, input: AlarmInput) => Promise<void>;
  remove: (id: string) => Promise<void>;
  toggle: (alarm: AlarmRow) => Promise<void>;
  sendTest: () => Promise<void>;
}

export const useAlarmStore = create<AlarmState>((set, get) => ({
  alarms: [], loading: false, status: {}, lastTest: null,
  load: async () => {
    set({ loading: true });
    try { set({ alarms: await svc.listAlarms(), loading: false }); }
    catch { set({ loading: false }); }
  },
  create: async (input) => {
    const alarm = await svc.createAlarm(input);
    const outcome = await svc.scheduleAlarm(alarm);
    set((s) => ({ alarms: [...s.alarms, alarm].sort((a, b) => a.time.localeCompare(b.time)), status: { ...s.status, [alarm.id]: outcome } }));
  },
  update: async (id, input) => {
    const alarm = await svc.updateAlarmRow(id, input);
    const outcome = await svc.scheduleAlarm(alarm);
    set((s) => ({ alarms: s.alarms.map((a) => (a.id === id ? alarm : a)), status: { ...s.status, [id]: outcome } }));
  },
  remove: async (id) => {
    await svc.deleteAlarmRow(id);
    set((s) => ({ alarms: s.alarms.filter((a) => a.id !== id) }));
  },
  toggle: async (alarm) => {
    await get().update(alarm.id, {
      label: alarm.label, time: alarm.time, weekdays: alarm.weekdays, onDate: alarm.onDate, enabled: !alarm.enabled, vibrate: alarm.vibrate, snoozeMinutes: alarm.snoozeMinutes,
    });
  },
  sendTest: async () => {
    const outcome = await svc.sendTestNotification();
    set({ lastTest: outcome });
  },
}));
