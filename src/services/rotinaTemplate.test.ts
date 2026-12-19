import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseExchange } from './dataTransfer';

/**
 * Garante que o arquivo de rotina base (public/rotinas/rotina-pessoal-base.json)
 * continua importável: sem erros de validação e com as áreas esperadas.
 */

const caminho = resolve(process.cwd(), 'public/rotinas/rotina-pessoal-base.json');
const texto = readFileSync(caminho, 'utf8');

describe('rotina base (modelo importável)', () => {
  const res = parseExchange(texto);

  it('é um JSON válido no formato central-rotina', () => {
    expect(res.ok).toBe(true);
    expect(res.fatal).toBe(false);
    expect(res.envelopeMeta.format).toBe('central-rotina');
    expect(res.envelopeMeta.type).toBe('organization_data');
  });

  it('não gera nenhum erro de validação', () => {
    const erros = res.issues.filter((i) => i.level === 'error');
    expect(erros).toEqual([]);
  });

  it('traz rotina, treino, hábitos, agenda e projetos preenchidos', () => {
    const { dataset } = res;
    expect(dataset.routines.length).toBeGreaterThanOrEqual(4);
    expect(dataset.workouts).toHaveLength(3);
    expect(dataset.habits.length).toBeGreaterThanOrEqual(8);
    expect(dataset.fixedBlocks.length).toBeGreaterThanOrEqual(4);
    expect(dataset.projects.length).toBeGreaterThanOrEqual(3);
    expect(dataset.tasks.length).toBeGreaterThanOrEqual(6);
  });

  it('cobre os dias de aula, a quarta, o domingo e as férias', () => {
    const dias = new Set(res.dataset.routines.flatMap((r) => r.daysOfWeek));
    for (const dia of [0, 1, 2, 3, 4, 5]) expect(dias.has(dia)).toBe(true);
    const titulos = res.dataset.routines.map((r) => r.title.toLowerCase()).join(' ');
    expect(titulos).toContain('quarta');
    expect(titulos).toContain('domingo');
    expect(titulos).toContain('férias');
  });

  it('não inventa notas nem disciplinas', () => {
    expect(res.dataset.subjects).toHaveLength(0);
    expect(res.dataset.assignments).toHaveLength(0);
  });
});
