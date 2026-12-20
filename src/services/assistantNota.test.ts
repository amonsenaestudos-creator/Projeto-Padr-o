import { describe, expect, it } from 'vitest';
import { detectIntent, planAssistantTurn, type AssistantSnapshot } from './assistant';
import type { Note } from '@/types';

const TODAY = '2026-03-10';

const note = (over: Partial<Note> = {}): Note => ({
  id: over.id ?? 'n1', title: over.title ?? 'Montar portfólio', content: over.content ?? 'juntar os projetos do ano',
  category: 'ideas', tags: [], pinned: false, createdAt: TODAY, updatedAt: TODAY, ...over,
});

const snapshot = (notes: Note[]): AssistantSnapshot => ({
  tasks: [], events: [], subjects: [], assignments: [], habits: [], notes, projects: [],
  finance: [], goals: [], tracks: [], skills: [], leisure: [], journal: [], today: TODAY,
});

describe('transformar anotação em tarefa (assistente local)', () => {
  it('reconhece a intenção sem confundir com criar tarefa comum', () => {
    expect(detectIntent('transformar a anotação Montar portfólio em tarefa')).toBe('note_to_task');
    expect(detectIntent('converter nota ideias em tarefa')).toBe('note_to_task');
    expect(detectIntent('criar tarefa da anotação Montar portfólio')).toBe('note_to_task');
    expect(detectIntent('adicionar estudar matemática amanhã')).toBe('create_task');
  });

  it('devolve prévia para confirmar, sem alterar nada, e avisa que a anotação fica intacta', () => {
    const snap = snapshot([note()]);
    const plan = planAssistantTurn('transformar a anotação montar portfólio em tarefa', snap);
    expect(plan.kind).toBe('confirm');
    if (plan.kind !== 'confirm') return;
    expect(plan.intent).toBe('note_to_task');
    expect(plan.note?.id).toBe('n1');
    expect(plan.preview).toContain('Montar portfólio');
    expect(plan.detail).toContain('anotação continua intacta');
    expect(snap.notes).toHaveLength(1);
  });

  it('pede esclarecimento quando a anotação não existe ou o nome é ambíguo', () => {
    const missing = planAssistantTurn('transformar a anotação viagem em tarefa', snapshot([note()]));
    expect(missing.kind).toBe('clarify');
    if (missing.kind === 'clarify') {
      expect(missing.intent).toBe('note_to_task');
      expect(missing.message).toContain('Montar portfólio');
      expect(missing.options).toEqual([]);
    }
    const ambiguous = planAssistantTurn('transformar a anotação estudo em tarefa', snapshot([
      note({ id: 'a', title: 'Estudo de biologia' }), note({ id: 'b', title: 'Estudo de física' }),
    ]));
    expect(ambiguous.kind).toBe('clarify');
  });
});
