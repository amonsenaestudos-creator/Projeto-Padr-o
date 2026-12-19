import { describe, expect, it } from 'vitest';
import { describeDayContext, suggestedFlexibleTasks } from './dayContext';

describe('dayContext — contexto do dia', () => {
  it('reconhece dia letivo (segunda, terça, quinta e sexta)', () => {
    // 2026-12-21 é uma segunda-feira
    const ctx = describeDayContext({ date: '2026-12-21', lifeMode: 'letivo' });
    expect(ctx.kind).toBe('aula');
    expect(ctx.capacity).toBe('cheio');
    expect(ctx.priorities.some((p) => p.includes('Aulas'))).toBe(true);
  });

  it('trata quarta-feira como dia mais curto', () => {
    const ctx = describeDayContext({ date: '2026-12-23', lifeMode: 'letivo' });
    expect(ctx.kind).toBe('quarta');
    expect(ctx.capacity).toBe('leve');
    expect(ctx.summary.toLowerCase()).toContain('16h');
  });

  it('trata domingo com prioridade para a igreja', () => {
    const ctx = describeDayContext({ date: '2026-12-20', lifeMode: 'letivo' });
    expect(ctx.kind).toBe('domingo');
    expect(ctx.priorities[0]).toContain('Igreja');
  });

  it('sábado é livre, sem compromisso fixo', () => {
    expect(describeDayContext({ date: '2026-12-26', lifeMode: 'letivo' }).kind).toBe('sabado');
  });

  it('modo férias ignora o dia da semana', () => {
    const ctx = describeDayContext({ date: '2026-12-23', lifeMode: 'ferias' });
    expect(ctx.kind).toBe('ferias');
    expect(ctx.priorities.some((p) => p.toLowerCase().includes('programação'))).toBe(true);
  });

  it('feriado tem prioridade sobre o dia da semana', () => {
    const ctx = describeDayContext({ date: '2026-12-21', lifeMode: 'letivo', holidayName: 'Natal' });
    expect(ctx.kind).toBe('feriado');
    expect(ctx.capacity).toBe('leve');
    expect(ctx.summary).toContain('Natal');
  });

  it('dia de aula aceita menos tarefas flexíveis que um dia leve', () => {
    const aula = describeDayContext({ date: '2026-12-21', lifeMode: 'letivo' });
    const domingo = describeDayContext({ date: '2026-12-20', lifeMode: 'letivo' });
    expect(suggestedFlexibleTasks(aula)).toBeGreaterThan(suggestedFlexibleTasks(domingo));
  });
});
