import { describe, expect, it } from 'vitest';
import type { EventItem } from '@/types';
import { answerQuestion, findEventConflicts, planAssistantTurn, suggestFreeSlot, suggestNoteLinks, type AssistantSnapshot } from './assistant';
import type { Note } from '@/types';

const TODAY = '2026-03-10'; // terça-feira

const event = (over: Partial<EventItem> & { id: string; title: string }): EventItem => ({
  description: '', type: 'personal', startDate: TODAY, startTime: null, endDate: null, endTime: null,
  location: '', relatedSubjectId: null, createdAt: TODAY, updatedAt: TODAY, ...over,
});

const snapshot = (events: EventItem[]): AssistantSnapshot => ({
  tasks: [], events, subjects: [], assignments: [], habits: [], notes: [], projects: [],
  finance: [], goals: [], tracks: [], skills: [], leisure: [], journal: [], today: TODAY,
});

const AGENDA: EventItem[] = [
  event({ id: 'aula', title: 'Aula de Cálculo', startDate: '2026-03-11', startTime: '08:00', endTime: '10:00' }),
  event({ id: 'almoco', title: 'Almoço', startDate: '2026-03-11', startTime: '12:00', endTime: '13:00' }),
  event({ id: 'sem-hora', title: 'Aniversário', startDate: '2026-03-11' }),
  event({ id: 'outro-dia', title: 'Dentista', startDate: '2026-03-12', startTime: '09:00', endTime: '10:00' }),
  event({ id: 'aberto', title: 'Reunião', startDate: '2026-03-11', startTime: '14:00' }),
];

describe('assistente — conflitos de horário', () => {
  it('detecta sobreposição no mesmo dia e ignora outro dia, evento sem hora e compromisso de dia inteiro', () => {
    const conflicts = findEventConflicts(AGENDA, { startDate: '2026-03-11', startTime: '09:00' });
    expect(conflicts).toEqual([{ id: 'aula', title: 'Aula de Cálculo', startTime: '08:00', endTime: '10:00' }]);

    // Encostar no fim de um evento não é conflito (10:00 é livre).
    expect(findEventConflicts(AGENDA, { startDate: '2026-03-11', startTime: '10:00' })).toEqual([]);
    // Sem término, presume-se 60 minutos: 13:30–14:30 pega a reunião das 14:00.
    expect(findEventConflicts(AGENDA, { startDate: '2026-03-11', startTime: '13:30' }).map((c) => c.id)).toEqual(['aberto']);
    // 11:00–12:00 encosta no almoço, não sobrepõe.
    expect(findEventConflicts(AGENDA, { startDate: '2026-03-11', startTime: '11:00', endTime: '12:00' })).toEqual([]);
    // Rascunho sem horário não gera conflito de faixa.
    expect(findEventConflicts(AGENDA, { startDate: '2026-03-11', startTime: null })).toEqual([]);
    // Dois compromissos no mesmo horário.
    expect(findEventConflicts(AGENDA, { startDate: '2026-03-11', startTime: '08:30', endTime: '09:00' }).map((c) => c.title)).toEqual(['Aula de Cálculo']);
  });

  it('sugere o primeiro horário livre do dia com a duração pedida', () => {
    expect(suggestFreeSlot(AGENDA, '2026-03-11')).toEqual({ startTime: '10:00', endTime: '11:00' });
    expect(suggestFreeSlot(AGENDA, '2026-03-11', 120)).toEqual({ startTime: '10:00', endTime: '12:00' });
    // 10:00–12:00 cabe; 3h só depois do almoço? 10:00–13:00 esbarra no almoço, então 13:00–16:00 (a reunião das 14h ocupa 14–15h) → 15:00–18:00.
    expect(suggestFreeSlot(AGENDA, '2026-03-11', 180)).toEqual({ startTime: '15:00', endTime: '18:00' });
    // Dia lotado não devolve sugestão falsa.
    const lotado = Array.from({ length: 14 }, (_, i) => event({ id: `e${i}`, title: `Bloco ${i}`, startDate: '2026-03-13', startTime: `${String(8 + i).padStart(2, '0')}:00`, endTime: `${String(9 + i).padStart(2, '0')}:00` }));
    expect(suggestFreeSlot(lotado, '2026-03-13')).toBeNull();
    expect(suggestFreeSlot([], '2026-03-13', 30)).toEqual({ startTime: '08:00', endTime: '08:30' });
  });

  it('a prévia de “agendar” avisa o conflito e sugere horário livre, sem gravar nada', () => {
    const plan = planAssistantTurn('agendar dentista amanhã às 9h', snapshot(AGENDA));
    expect(plan.kind).toBe('confirm');
    if (plan.kind !== 'confirm') return;
    expect(plan.intent).toBe('create_event');
    expect(plan.eventDraft).toMatchObject({ title: 'Dentista', startDate: '2026-03-11', startTime: '09:00' });
    expect(plan.conflicts).toEqual([{ id: 'aula', title: 'Aula de Cálculo', startTime: '08:00', endTime: '10:00' }]);
    expect(plan.detail).toContain('“Aula de Cálculo” (08:00–10:00)');
    expect(plan.detail).toContain('10:00–11:00');
    expect(plan.detail).toMatch(/cancele e diga o novo horário/i);
  });

  it('sem conflito, a prévia não inventa aviso', () => {
    const plan = planAssistantTurn('agendar dentista amanhã às 16h', snapshot(AGENDA));
    expect(plan.kind).toBe('confirm');
    if (plan.kind !== 'confirm') return;
    expect(plan.conflicts).toEqual([]);
    expect(plan.detail).not.toMatch(/Atenção/);
    // Compromisso sem horário não é comparado com a agenda.
    const semHora = planAssistantTurn('agendar dentista amanhã', snapshot(AGENDA));
    expect(semHora.kind).toBe('confirm');
    if (semHora.kind === 'confirm') expect(semHora.conflicts).toEqual([]);
  });
});

const note = (id: string, title: string, tags: string[], content = ''): Note => ({
  id, title, content, category: 'study', tags, pinned: false, createdAt: TODAY, updatedAt: TODAY,
});

describe('assistente — sugestões de relações fundamentadas', () => {
  const notes = [
    note('n1', 'Resumo de Cálculo', ['prova', 'exatas']),
    note('n2', 'Exercícios de Cálculo', ['exatas']),
    note('n3', 'Lista de compras', ['casa']),
    note('n4', 'Cálculo mental', []),
    note('n5', 'Prova de Física', ['prova']),
  ];

  it('prioriza tags em comum e depois palavras do título, sem incluir a própria nota', () => {
    const out = suggestNoteLinks(notes[0]!, notes);
    expect(out.map((s) => s.noteId)).toEqual(['n2', 'n5', 'n4']);
    expect(out[0]).toMatchObject({ noteId: 'n2', reason: 'tag em comum: #exatas', score: 3 });
    expect(out[1]).toMatchObject({ noteId: 'n5', reason: 'tag em comum: #prova', score: 2 });
    expect(out[2]).toMatchObject({ noteId: 'n4', reason: 'palavra em comum no título: calculo', score: 1 });
    expect(out.find((s) => s.noteId === 'n3')).toBeUndefined();
  });

  it('sem relações, devolve lista vazia em vez de inventar', () => {
    expect(suggestNoteLinks(note('x', 'Diário de bordo', ['pessoal']), notes)).toEqual([]);
    expect(suggestNoteLinks(notes[0]!, [notes[0]!])).toEqual([]);
  });

  it('o assistente responde com sugestões e afirma que nada foi gravado', () => {
    const reply = answerQuestion('notas relacionadas', { ...snapshot([]), notes });
    expect(reply.intent).toBe('notes');
    expect(reply.text).toContain('Relações sugeridas para “Resumo de Cálculo”');
    expect(reply.text).toContain('“Exercícios de Cálculo”');
    expect(reply.text).toMatch(/não gravei nada/i);
    expect(reply.text).not.toMatch(/não encontrei/i);
  });
});
