import { describe, expect, it } from 'vitest';
import { BACKUP_STALE_DAYS, BACKUP_TABLES, TABLE_LABEL, describeBackupAge, prepareBackupRows } from './backup';

const now = new Date('2026-12-19T12:00:00.000Z');

describe('describeBackupAge', () => {
  it('avisa quando nunca houve backup', () => {
    const age = describeBackupAge(null, now);
    expect(age.stale).toBe(true);
    expect(age.days).toBeNull();
    expect(age.label).toContain('Nenhum backup');
  });

  it('conta dias e não marca como antigo antes do limite', () => {
    const age = describeBackupAge('2026-12-17T12:00:00.000Z', now);
    expect(age.days).toBe(2);
    expect(age.stale).toBe(false);
    expect(age.label).toContain('há 2 dias');
  });

  it('marca como antigo a partir do limite configurado', () => {
    const then = new Date(now.getTime() - BACKUP_STALE_DAYS * 86_400_000).toISOString();
    const age = describeBackupAge(then, now);
    expect(age.days).toBe(BACKUP_STALE_DAYS);
    expect(age.stale).toBe(true);
    expect(age.label).toContain('Exporte outro');
  });

  it('trata data inválida como ausência de backup', () => {
    expect(describeBackupAge('não é data', now).stale).toBe(true);
  });

  it('mostra "hoje" para backup do mesmo dia', () => {
    expect(describeBackupAge(now.toISOString(), now).label).toContain('hoje');
  });
});

describe('backup completo', () => {
  it('inclui flashcards e revisões com rótulo legível', () => {
    expect(BACKUP_TABLES).toContain('flashcards');
    expect(BACKUP_TABLES).toContain('flashcard_reviews');
    expect(TABLE_LABEL.flashcards).toBe('Flashcards');
    expect(TABLE_LABEL.flashcard_reviews).toBe('Revisões de flashcards');
  });

  it('não repete tabelas e mantém todas com rótulo', () => {
    expect(new Set(BACKUP_TABLES).size).toBe(BACKUP_TABLES.length);
    for (const table of BACKUP_TABLES) expect(TABLE_LABEL[table]?.length).toBeGreaterThan(0);
  });
});

describe('prepareBackupRows (arquivo de outra versão)', () => {
  const col = (name: string, extra: Partial<{ notNull: boolean; hasDefault: boolean; primaryKey: boolean }> = {}) => ({
    name, notNull: false, hasDefault: false, primaryKey: false, ...extra,
  });

  const mindMapColumns = [
    col('id', { notNull: true, primaryKey: true }),
    col('name', { notNull: true }),
    col('description', { notNull: true, hasDefault: true }),
    col('data', { notNull: true, hasDefault: true }),
    col('created_at', { notNull: true }),
    col('updated_at', { notNull: true }),
  ];

  it('lê "title" como "name" e descarta coluna que não existe', () => {
    const prepared = prepareBackupRows('mind_maps', [
      { id: 'm1', title: 'Plano 2027', description: 'visão geral', data: '{}', created_at: '2026-12-22T03:47:00.000Z', updated_at: '2026-12-22T03:47:00.000Z', cor: 'azul' },
    ], mindMapColumns);
    expect(prepared.rows).toHaveLength(1);
    expect(prepared.rows[0]?.name).toBe('Plano 2027');
    expect(prepared.rows[0]?.title).toBeUndefined();
    expect(prepared.rows[0]?.cor).toBeUndefined();
    expect(prepared.adapted.join(' ')).toContain('title→name');
    expect(prepared.adapted.join(' ')).toContain('cor');
    expect(prepared.skipped).toEqual([]);
  });

  it('preenche updated_at a partir da data do próprio registro', () => {
    const columns = [
      col('id', { notNull: true, primaryKey: true }),
      col('name', { notNull: true }),
      col('created_at', { notNull: true }),
      col('updated_at', { notNull: true }),
    ];
    const prepared = prepareBackupRows('finance_goals', [
      { id: 'g1', name: 'Reserva', created_at: '2026-12-22T03:44:16.043Z' },
    ], columns);
    expect(prepared.rows[0]?.updated_at).toBe('2026-12-22T03:44:16.043Z');
    expect(prepared.adapted.join(' ')).toContain('updated_at');
  });

  it('usa a data de exportação quando o registro não tem data nenhuma', () => {
    const columns = [col('id', { notNull: true, primaryKey: true }), col('created_at', { notNull: true }), col('updated_at', { notNull: true })];
    const prepared = prepareBackupRows('notes', [{ id: 'n1' }], columns, { exportedAt: '2026-12-20T10:00:00.000Z' });
    expect(prepared.rows[0]).toEqual({ id: 'n1', created_at: '2026-12-20T10:00:00.000Z', updated_at: '2026-12-20T10:00:00.000Z' });
  });

  it('pula só a linha impossível e mantém as outras', () => {
    const columns = [col('id', { notNull: true, primaryKey: true }), col('name', { notNull: true })];
    const prepared = prepareBackupRows('projects', [
      { id: 'p1', name: 'Horta' },
      { id: 'p2' },
      { id: 'p3', name: 'Site' },
    ], columns);
    expect(prepared.rows.map((row) => row.id)).toEqual(['p1', 'p3']);
    expect(prepared.skipped).toEqual([{ index: 2, reason: 'faltou a coluna obrigatória "name"' }]);
  });

  it('converte booleano e objeto aninhado', () => {
    const columns = [col('id', { notNull: true, primaryKey: true }), col('pinned'), col('data')];
    const prepared = prepareBackupRows('notes', [{ id: 'n1', pinned: true, data: { root: 1 } }], columns);
    expect(prepared.rows[0]?.pinned).toBe(1);
    expect(prepared.rows[0]?.data).toBe('{"root":1}');
  });

  it('não exige coluna obrigatória que tem DEFAULT no schema', () => {
    const columns = [col('id', { notNull: true, primaryKey: true }), col('notes', { notNull: true, hasDefault: true })];
    const prepared = prepareBackupRows('music_playlists', [{ id: 'p1', name: 'Foco' }], columns);
    expect(prepared.rows[0]).toEqual({ id: 'p1' });
    expect(prepared.skipped).toEqual([]);
  });
});
