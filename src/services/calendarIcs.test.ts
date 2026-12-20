import { describe, expect, it } from 'vitest';
import { buildIcs, guessEventType, parseIcs, parseIcsDate } from './calendarIcs';

const SAMPLE = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'BEGIN:VEVENT',
  'UID:abc-1',
  'SUMMARY:Prova de matemática',
  'DTSTART:20260312T080000',
  'DTEND:20260312T100000',
  'LOCATION:Sala 4',
  'DESCRIPTION:Levar calculadora',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:abc-2',
  'SUMMARY:Dia inteiro sem hora',
  'DTSTART;VALUE=DATE:20260313',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

describe('calendário ICS', () => {
  it('lê data com e sem hora', () => {
    expect(parseIcsDate('20260312T080000')).toEqual({ date: '2026-03-12', time: '08:00' });
    expect(parseIcsDate('20260313')).toEqual({ date: '2026-03-13', time: null });
    expect(parseIcsDate('lixo')).toBeNull();
  });

  it('extrai eventos do arquivo', () => {
    const events = parseIcs(SAMPLE);
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ title: 'Prova de matemática', startDate: '2026-03-12', startTime: '08:00', location: 'Sala 4' });
    expect(events[1]).toMatchObject({ startDate: '2026-03-13', startTime: null });
  });

  it('rejeita arquivo que não é calendário', () => {
    expect(() => parseIcs('qualquer coisa')).toThrow();
  });

  it('gera .ics com escape e data correta', () => {
    const ics = buildIcs([{
      id: 'e1', title: 'Aula, cálculo; manhã', startDate: '2026-03-12', startTime: '07:00',
      endDate: null, endTime: '08:00', location: 'IFBA', description: 'Linha 1\nLinha 2',
    }]);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('DTSTART:20260312T070000');
    expect(ics).toContain('DTEND:20260312T080000');
    expect(ics).toContain('SUMMARY:Aula\\, cálculo\\; manhã');
    expect(ics).toContain('DESCRIPTION:Linha 1\\nLinha 2');
  });

  it('sugere tipo pelo título', () => {
    expect(guessEventType('Prova de física')).toBe('exam');
    expect(guessEventType('Aula de história')).toBe('class');
    expect(guessEventType('Treino B')).toBe('workout');
    expect(guessEventType('Dentista')).toBe('appointment');
  });
});
