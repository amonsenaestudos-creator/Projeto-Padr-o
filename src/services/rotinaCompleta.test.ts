import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseExchange } from './dataTransfer';

/**
 * O arquivo public/rotinas/rotina-completa.json é o pacote completo gerado a
 * partir do que se sabe do usuário. O teste garante que continua importável e
 * que nada foi inventado (sem disciplinas, notas ou trabalhos).
 */

const caminho = resolve(process.cwd(), 'public/rotinas/rotina-completa.json');
const texto = readFileSync(caminho, 'utf8');

describe('rotina completa (pacote importável)', () => {
  const res = parseExchange(texto);

  it('é JSON válido no formato central-rotina v1', () => {
    const raw = JSON.parse(texto);
    expect(raw.format).toBe('central-rotina');
    expect(raw.version).toBe(1);
    expect(raw.type).toBe('organization_data');
    expect(res.ok).toBe(true);
    expect(res.fatal).toBe(false);
  });

  it('não gera erro de validação em nenhuma categoria', () => {
    expect(res.issues.filter((i) => i.level === 'error')).toEqual([]);
  });

  it('traz todas as áreas preenchidas', () => {
    const { dataset } = res;
    expect(dataset.routines.length).toBeGreaterThanOrEqual(5);
    expect(dataset.tasks.length).toBeGreaterThanOrEqual(12);
    expect(dataset.habits.length).toBeGreaterThanOrEqual(12);
    expect(dataset.alarms.length).toBeGreaterThanOrEqual(6);
    expect(dataset.workouts).toHaveLength(3);
    expect(dataset.projects.length).toBeGreaterThanOrEqual(4);
    expect(dataset.fixedBlocks.length).toBeGreaterThanOrEqual(7);
    expect(dataset.settings.length).toBeGreaterThanOrEqual(10);
  });

  it('cobre aula, quarta, domingo e férias', () => {
    const titulos = res.dataset.routines.map((r) => r.title.toLowerCase()).join(' | ');
    expect(titulos).toContain('letivo');
    expect(titulos).toContain('quarta');
    expect(titulos).toContain('domingo');
    expect(titulos).toContain('férias');
    const dias = new Set(res.dataset.routines.flatMap((r) => r.daysOfWeek));
    for (const dia of [0, 1, 2, 3, 4, 5]) expect(dias.has(dia)).toBe(true);
  });

  it('não inventa disciplinas, notas, trabalhos nem eventos', () => {
    expect(res.dataset.subjects).toHaveLength(0);
    expect(res.dataset.assignments).toHaveLength(0);
    expect(res.dataset.events).toHaveLength(0);
    expect(res.dataset.planBlocks).toHaveLength(0);
  });

  it('mantém as conexões externas desligadas por padrão', () => {
    const settings = new Map(res.dataset.settings.map((s) => [s.key, s.value]));
    expect(settings.get('integration_weather')).toBe('false');
    expect(settings.get('integration_holidays')).toBe('false');
    expect(settings.get('life_mode')).toBe('letivo');
    expect(settings.get('day_start')).toBe('05:00');
    expect(settings.get('sleep_time')).toBe('21:30');
  });

  it('não define carga de treino (carga é do usuário)', () => {
    for (const workout of res.dataset.workouts) {
      for (const exercise of workout.exercises) expect(exercise.weight).toBe('');
    }
  });
});
