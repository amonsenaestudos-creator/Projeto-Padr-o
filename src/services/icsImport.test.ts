import { describe, expect, it } from 'vitest';
import { icsEventKey, planIcsImport } from './icsImport';
import { buildIcs, parseIcs } from './calendarIcs';

const ICS = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'BEGIN:VEVENT',
  'UID:1',
  'SUMMARY:Prova de Cálculo',
  'DTSTART:20261215T080000',
  'DTEND:20261215T100000',
  'LOCATION:Sala 12',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:2',
  'SUMMARY:Reunião de equipe',
  'DTSTART:20261216T140000',
  'DTEND:20261216T130000',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:3',
  'SUMMARY:Aniversário',
  'DTSTART:20261220',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:4',
  'SUMMARY:Aniversário',
  'DTSTART:20261220',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:5',
  'SUMMARY:Prova de Cálculo',
  'DTSTART:20261215T080000',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

describe('importação de calendário .ics — plano', () => {
  it('classifica novos, duplicados contra o ORBE, repetidos no arquivo e inválidos', () => {
    const existing = [{ id: 'ev1', title: 'Aniversário', startDate: '2026-12-20', startTime: null }];
    const plan = planIcsImport(ICS, existing);
    expect(plan.summary).toEqual({ total: 5, newCount: 1, duplicates: 3, invalid: 1 });
    const [prova, reuniao, aniversario, repetidoNoOrbe, repetido] = plan.candidates;
    expect(prova).toMatchObject({ title: 'Prova de Cálculo', status: 'new', type: 'exam', startDate: '2026-12-15', startTime: '08:00' });
    expect(reuniao).toMatchObject({ status: 'invalid' });
    expect(reuniao?.reason).toMatch(/anterior ao início/i);
    expect(aniversario).toMatchObject({ status: 'duplicate', duplicateOf: 'ev1' });
    expect(repetidoNoOrbe).toMatchObject({ status: 'duplicate', duplicateOf: 'ev1' });
    expect(repetido).toMatchObject({ status: 'duplicate' });
    expect(repetido?.reason).toMatch(/próprio arquivo/i);
    expect(plan.warnings).toEqual([]);
  });

  it('avisa sobre recorrência, fuso horário e arquivo sem compromissos', () => {
    const recurring = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VTIMEZONE', 'TZID:America/Bahia', 'END:VTIMEZONE',
      'BEGIN:VEVENT', 'SUMMARY:Aula semanal', 'DTSTART:20261201T190000', 'RRULE:FREQ=WEEKLY;COUNT=4', 'END:VEVENT', 'END:VCALENDAR',
    ].join('\n');
    const plan = planIcsImport(recurring, []);
    expect(plan.summary.newCount).toBe(1);
    expect(plan.warnings.some((text) => /RRULE|recorrência/i.test(text))).toBe(true);
    expect(plan.warnings.some((text) => /fuso horário/i.test(text))).toBe(true);

    const empty = planIcsImport('BEGIN:VCALENDAR\nVERSION:2.0\nEND:VCALENDAR', []);
    expect(empty.summary.total).toBe(0);
    expect(empty.warnings).toHaveLength(1);
  });

  it('recusa arquivo que não é calendário e aceita de volta o .ics exportado pelo ORBE', () => {
    expect(() => planIcsImport('qualquer coisa', [])).toThrow(/calendário/i);
    const events = [{ id: 'e1', title: 'Consulta', startDate: '2026-12-22', startTime: '09:30', endDate: '2026-12-22', endTime: '10:30', location: 'Clínica', description: 'Levar exames' }];
    const text = buildIcs(events, new Date('2026-12-20T12:00:00Z'));
    const parsed = parseIcs(text);
    expect(parsed).toHaveLength(1);
    const plan = planIcsImport(text, []);
    expect(plan.summary.newCount).toBe(1);
    expect(plan.candidates[0]).toMatchObject({ title: 'Consulta', startDate: '2026-12-22', startTime: '09:30', location: 'Clínica', status: 'new' });
    expect(icsEventKey(' Consulta ', '2026-12-22', '09:30')).toBe('consulta|2026-12-22|09:30');
  });
});
