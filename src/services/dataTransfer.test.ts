import { describe, expect, it } from 'vitest';
import {
  buildEnvelope, buildChatGPTPrompt, datasetToCsv, emptyDataset, extractJson, parseExchange, planImport,
  type ExistingSnapshot,
} from './dataTransfer';
import { parseBackup, exportBackup } from './backup';

const envelope = (data: Record<string, unknown[]>) => ({ format: 'central-rotina', version: 1, type: 'organization_data', exportedAt: '2026-06-10T12:00:00.000Z', source: 'central-de-rotina', data });
const snapshot = (over: Partial<ExistingSnapshot> = {}): ExistingSnapshot => ({
  tasks: [], assignments: [], events: [], habits: [], routines: [], subjects: [], notes: [], workouts: [], alarms: [],
  planBlocks: [], projects: [], fixedBlocks: [], settings: [], ...over,
});

describe('dataTransfer — parsing e validação', () => {
  it('extrai JSON de bloco markdown com texto ao redor', () => {
    const parsed = extractJson('Claro! Aqui está:\n```json\n{"a": 1}\n```\nEspero que ajude.');
    expect(parsed).toEqual({ a: 1 });
  });

  it('normaliza datas, horários, prioridades e sinônimos em português', () => {
    const res = parseExchange(envelope({
      tasks: [{ titulo: 'Estudar', prazo: '2026-06-15', hora: '8:30', prioridade: 'urgente', categoria: 'estudos', duracaoMinutos: 45, subtasks: ['Ler capítulo 1'] }],
      events: [{ title: 'Prova', startDate: '2026-06-20', startTime: '10:00', endTime: '11:30', type: 'prova' }],
      routines: [{ title: 'Manhã', daysOfWeek: [1, 3, 5], activities: [{ title: 'Acordar', startTime: '7:00', endTime: '7:30', kind: 'pausa' }] }],
    }));
    expect(res.ok).toBe(true);
    expect(res.fatal).toBe(false);
    expect(res.dataset.tasks[0]).toMatchObject({ title: 'Estudar', dueDate: '2026-06-15', dueTime: '08:30', priority: 'urgent', category: 'study', estimatedMinutes: 45 });
    expect(res.dataset.tasks[0]!.subtasks).toEqual([{ title: 'Ler capítulo 1', completed: false }]);
    expect(res.dataset.events[0]).toMatchObject({ type: 'exam', startTime: '10:00', endTime: '11:30' });
    expect(res.dataset.routines[0]).toMatchObject({ daysOfWeek: [1, 3, 5] });
    expect(res.dataset.routines[0]!.activities[0]).toMatchObject({ startTime: '07:00', endTime: '07:30', kind: 'rest' });
    expect(res.dataset.provided.sort()).toEqual(['events', 'routines', 'tasks']);
  });

  it('rejeita formato desconhecido, versão futura e backup completo', () => {
    expect(parseExchange(JSON.stringify({ format: 'outro', data: { tasks: [] } })).fatal).toBe(true);
    expect(parseExchange(JSON.stringify({ format: 'central-rotina', version: 99, data: { tasks: [{ title: 'x' }] } })).fatal).toBe(true);
    expect(parseExchange(JSON.stringify({ format: 'central-rotina', version: 1, type: 'full_backup', data: { tables: {} } })).fatal).toBe(true);
  });

  it('detecta duplicatas dentro do arquivo e itens inválidos sem travar', () => {
    const res = parseExchange(envelope({
      tasks: [
        { title: 'Ler', dueDate: '2026-06-10' },
        { title: 'ler', dueDate: '2026-06-10' }, // duplicada (chave normalizada)
        { title: '', dueDate: '2026-06-10' }, // sem título
        { title: 'Sem data', dueDate: '10/06/2026' }, // data inválida => vira sem prazo
      ],
    }));
    expect(res.ok).toBe(true);
    expect(res.dataset.tasks).toHaveLength(2);
    expect(res.dataset.tasks[1]!.dueDate).toBeNull();
    expect(res.issues.some((i) => i.level === 'warning' && /duplicada/i.test(i.message))).toBe(true);
    expect(res.issues.some((i) => i.level === 'error' && /sem "title"/i.test(i.message))).toBe(true);
    expect(res.issues.some((i) => i.level === 'warning' && /Data inválida/i.test(i.message))).toBe(true);
  });

  it('aceita objeto simples na raiz (sem envelope) e marca aviso', () => {
    const res = parseExchange('{"tasks":[{"title":"Só listas"}]}');
    expect(res.ok).toBe(true);
    expect(res.dataset.tasks).toHaveLength(1);
    expect(res.issues.some((i) => i.level === 'warning' && /format/i.test(i.message))).toBe(true);
  });

  it('falha quando não há nenhum registro válido', () => {
    const res = parseExchange(envelope({ tasks: [{ title: '' }] }));
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.level === 'error')).toBe(true);
  });

  it('ignora chave de tema em preferências importadas', () => {
    const res = parseExchange(envelope({ settings: [{ key: 'theme', value: 'light' }, { key: 'user_name', value: 'Ana' }, { key: 'user_name', value: 'Outra' }] }));
    expect(res.ok).toBe(true);
    expect(res.dataset.settings).toEqual([{ key: 'user_name', value: 'Ana' }]);
  });
});

describe('dataTransfer — plano de importação', () => {
  const res = parseExchange(envelope({
    tasks: [
      { title: 'Existente', dueDate: '2026-06-10' },
      { title: 'Nova', dueDate: '2026-06-11' },
      { title: 'Nova', dueDate: '2026-06-11' }, // duplicada no arquivo
    ],
    habits: [{ name: 'Água' }],
  }));
  const snap = snapshot({ tasks: [{ key: 'existente|2026-06-10', id: 't1' }], habits: [{ key: 'água', id: 'h1' }] });

  it('modo Adicionar ignora registros que já existem', () => {
    const plan = planImport(res.dataset, 'add', ['tasks', 'habits'], snap);
    expect(plan.summary.tasks).toMatchObject({ add: 1, update: 0, skip: 1, remove: 0 });
    expect(plan.summary.habits).toMatchObject({ add: 0, skip: 1 });
    expect(plan.totals).toMatchObject({ add: 1, update: 0, skip: 2, remove: 0 });
  });

  it('modo Atualizar atualiza existentes e adiciona novos', () => {
    const plan = planImport(res.dataset, 'update', ['tasks', 'habits'], snap);
    expect(plan.summary.tasks).toMatchObject({ add: 1, update: 1, skip: 0 });
    expect(plan.summary.habits).toMatchObject({ update: 1 });
  });

  it('modo Substituir só remove categorias selecionadas e reporta a remoção', () => {
    const plan = planImport(res.dataset, 'replace', ['tasks'], snap);
    expect(plan.summary.tasks.remove).toBe(1);
    // após limpar a categoria, os dois registros válidos do arquivo entram como novos
    expect(plan.summary.tasks.add).toBe(2);
    expect(plan.summary.habits).toMatchObject({ add: 0, update: 0, remove: 0 });
  });
});

describe('dataTransfer — exportação', () => {
  it('monta envelope padrão', () => {
    const env = buildEnvelope({ tasks: [{ title: 'x' }] }, 'tasks', new Date('2026-06-10T12:00:00.000Z'));
    expect(env).toMatchObject({ format: 'central-rotina', version: 1, type: 'organization_data', scope: 'tasks', exportedAt: '2026-06-10T12:00:00.000Z' });
  });

  it('gera CSV com cabeçalho, BOM e escape de ponto e vírgula', () => {
    const csv = datasetToCsv({ tasks: [{ title: 'Ler; resumir "cap 1"', dueDate: '2026-06-10', priority: 'high', status: 'pending', category: 'study', estimatedMinutes: 30 }] });
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('categoria;titulo;data');
    expect(csv).toContain('Tarefa;"Ler; resumir ""cap 1""";2026-06-10');
    expect(csv).toContain('30 min');
  });

  it('prompt do ChatGPT inclui formato, dados e pedido', () => {
    const prompt = buildChatGPTPrompt({ tasks: [{ title: 'x' }] }, 'Organize minha semana', 'Tudo');
    expect(prompt).toContain('"format": "central-rotina"');
    expect(prompt).toContain('Organize minha semana');
    expect(prompt).toContain('"title": "x"');
  });
});

describe('backup', () => {
  it('parseBackup valida estrutura e rejeita arquivo de organização', () => {
    expect(parseBackup(JSON.stringify(envelope({ tasks: [] }))).ok).toBe(false);
    const valid = parseBackup(JSON.stringify({ format: 'central-rotina', version: 1, type: 'full_backup', exportedAt: '2026-06-10T12:00:00.000Z', data: { tables: { tasks: [{ id: 't1', title: 'x', done: true }], unknown_table: [] } } }));
    expect(valid.ok).toBe(true);
    expect(valid.counts.tasks).toBe(1);
    expect(valid.tables.tasks![0]!.done).toBe(1);
    expect(valid.issues.some((i) => /desconhecida/i.test(i.message))).toBe(true);
  });

  it('exportBackup está exportado como função', () => {
    expect(typeof exportBackup).toBe('function');
    expect(emptyDataset().tasks).toEqual([]);
  });

  it('parseBackup ignora linhas inválidas, sem id e duplicadas com aviso', () => {
    const res = parseBackup(JSON.stringify({
      format: 'central-rotina', version: 1, type: 'full_backup', exportedAt: '2026-06-10T12:00:00.000Z',
      data: { tables: { tasks: [
        { id: 't1', title: 'ok', done: true },
        { id: 't1', title: 'duplicada' },
        { title: 'sem id' },
        'texto solto',
        { id: 't2', title: 'outra', __proto__x: 1, 'bad col': 'x' },
      ] } },
    }));
    expect(res.ok).toBe(true);
    expect(res.counts.tasks).toBe(2);
    expect(res.tables.tasks!.map((r) => r.id)).toEqual(['t1', 't2']);
    expect(Object.keys(res.tables.tasks![1]!)).not.toContain('bad col');
    expect(res.issues.filter((i) => /ignorad/i.test(i.message)).length).toBeGreaterThanOrEqual(3);
  });
});
