import { describe, expect, it } from 'vitest';
import { alarmDateTime, nextTriggerFor, validateAlarmOnDate } from './alarms';

describe('Alarme de data única — regras puras', () => {
  it('monta a data/hora local e recusa datas inexistentes', () => {
    const at = alarmDateTime('2027-01-14', '15:00');
    expect(at).not.toBeNull();
    expect(at!.getFullYear()).toBe(2027);
    expect(at!.getMonth()).toBe(0);
    expect(at!.getDate()).toBe(14);
    expect(at!.getHours()).toBe(15);
    expect(at!.getMinutes()).toBe(0);
    expect(alarmDateTime('2027-02-31', '15:00')).toBeNull();
    expect(alarmDateTime('14/01/2027', '15:00')).toBeNull();
  });

  it('aceita data futura e recusa passado, hoje já passado e formato inválido', () => {
    const now = new Date(2026, 11, 27, 10, 0, 0);
    expect(validateAlarmOnDate('2027-01-14', '15:00', now)).toBeNull();
    expect(validateAlarmOnDate('2026-12-27', '15:00', now)).toBeNull();
    expect(validateAlarmOnDate('2026-12-27', '09:59', now)).toMatch(/futuro/);
    expect(validateAlarmOnDate('2026-12-26', '15:00', now)).toMatch(/futuro/);
    expect(validateAlarmOnDate('', '15:00', now)).toMatch(/data/);
    expect(validateAlarmOnDate('31/12/2026', '15:00', now)).toMatch(/data/);
  });

  it('calcula o próximo disparo de data única, semanal e única', () => {
    const now = new Date(2026, 11, 27, 10, 0, 0); // domingo
    const future = nextTriggerFor({ time: '15:00', weekdays: null, onDate: '2027-01-14' }, now);
    expect(future?.getTime()).toBe(new Date(2027, 0, 14, 15, 0, 0).getTime());
    expect(nextTriggerFor({ time: '09:00', weekdays: null, onDate: '2026-12-27' }, now)).toBeNull();
    // Próxima ocorrência sem data: hoje mais tarde ou amanhã.
    expect(nextTriggerFor({ time: '15:00', weekdays: null, onDate: null }, now)?.getDate()).toBe(27);
    expect(nextTriggerFor({ time: '09:00', weekdays: null, onDate: null }, now)?.getDate()).toBe(28);
    // Semanal: segunda-feira.
    const monday = nextTriggerFor({ time: '07:00', weekdays: [1], onDate: null }, now);
    expect(monday?.getDay()).toBe(1);
    expect(monday?.getDate()).toBe(28);
  });
});
