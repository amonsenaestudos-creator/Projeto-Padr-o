import { describe, expect, it } from 'vitest';
import { classifyCapture, describeCapture } from './capture';

const TODAY = '2026-03-10';

describe('captura universal', () => {
  it('lança gasto com valor e categoria', () => {
    const draft = classifyCapture('Gastei 30 reais com alimentação', TODAY);
    expect(draft.kind).toBe('finance');
    expect(draft.finance?.type).toBe('expense');
    expect(draft.finance?.amount).toBe(30);
    expect(draft.finance?.category).toBe('alimentacao');
    expect(draft.missing).toEqual([]);
    expect(draft.confidence).toBe('alta');
  });

  it('pergunta o valor em vez de adivinhar', () => {
    const draft = classifyCapture('Paguei o lanche', TODAY);
    expect(draft.kind).toBe('finance');
    expect(draft.finance?.amount).toBeNull();
    expect(draft.missing).toContain('valor');
    expect(draft.question).toBeTruthy();
  });

  it('reconhece recebimento', () => {
    const draft = classifyCapture('Recebi 50 reais de mesada', TODAY);
    expect(draft.kind).toBe('finance');
    expect(draft.finance?.type).toBe('income');
    expect(draft.finance?.amount).toBe(50);
  });

  it('não transforma ideia de lazer em tarefa', () => {
    const draft = classifyCapture('Quero assistir a um filme novo', TODAY);
    expect(draft.kind).toBe('leisure');
    expect(draft.leisureKind).toBe('filme');
    expect(draft.dueDate).toBeNull();
  });

  it('reconhece hábito semanal com número escrito', () => {
    const draft = classifyCapture('Treinar três vezes por semana', TODAY);
    expect(draft.kind).toBe('habit');
    expect(draft.habit).toEqual({ frequency: 'weekly', targetPerWeek: 3 });
  });

  it('reconhece hábito diário', () => {
    const draft = classifyCapture('Beber água todos os dias', TODAY);
    expect(draft.kind).toBe('habit');
    expect(draft.habit?.frequency).toBe('daily');
  });

  it('compromisso com data e hora', () => {
    const draft = classifyCapture('Prova de matemática amanhã às 8h', TODAY);
    expect(draft.kind).toBe('event');
    expect(draft.eventType).toBe('exam');
    expect(draft.dueDate).toBe('2026-03-11');
    expect(draft.dueTime).toBe('08:00');
  });

  it('anotação de estudo quando é aprender', () => {
    const draft = classifyCapture('Quero aprender TypeScript', TODAY);
    expect(draft.kind).toBe('note');
    expect(draft.category).toBe('study');
  });

  it('mantém tarefa com prazo', () => {
    const draft = classifyCapture('Comprar material amanhã', TODAY);
    expect(draft.kind).toBe('task');
    expect(draft.dueDate).toBe('2026-03-11');
  });

  it('guarda ideia vaga na caixa de entrada', () => {
    const draft = classifyCapture('Aquela ideia do aplicativo', TODAY);
    expect(draft.kind).toBe('inbox');
    expect(draft.confidence).toBe('baixa');
  });

  it('descreve o rascunho para a prévia', () => {
    expect(describeCapture(classifyCapture('Gastei 30 reais com alimentação', TODAY), TODAY)).toContain('Gasto de R$ 30,00');
    expect(describeCapture(classifyCapture('Treinar três vezes por semana', TODAY), TODAY)).toContain('3x por semana');
  });
});
