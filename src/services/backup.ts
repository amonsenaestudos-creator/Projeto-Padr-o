import { db, type DbOperation, type SqlParam } from '@/database/database';
import { EXCHANGE_FORMAT, EXCHANGE_SOURCE, EXCHANGE_VERSION, extractJson } from './dataTransfer';

export const BACKUP_TABLES = [
  'settings',
  'routines', 'routine_activities', 'routine_logs',
  'plan_blocks',
  'tasks', 'subtasks',
  'events',
  'subjects', 'grading_rules', 'grades', 'attendance', 'subject_materials',
  'assignments', 'assignment_steps',
  'habits', 'habit_logs',
  'alarms',
  'notes',
  'workouts', 'exercises', 'workout_logs', 'exercise_logs',
  'workout_sessions', 'workout_session_sets',
  'glowup_cuts', 'wardrobe_items', 'outfits', 'outfit_items', 'body_assessments', 'shopping_items',
  'projects', 'project_steps', 'project_notes',
  'inbox_items', 'fixed_blocks', 'activity_log',
  'finance_transactions', 'finance_budgets', 'finance_goals', 'finance_goal_moves',
  'piggy_banks', 'piggy_allocations', 'piggy_transactions',
  'learning_tracks', 'learning_steps', 'learning_sessions', 'skills',
  'leisure_items', 'journal_entries', 'music_playlists', 'music_tracks', 'music_plays', 'focus_sessions',
  'library_items', 'item_links', 'flashcards', 'flashcard_reviews',
  'mind_maps',
] as const;

export type BackupTable = typeof BACKUP_TABLES[number];
export type BackupTables = Partial<Record<BackupTable, Array<Record<string, unknown>>>>;

/** Ordem segura para apagar (filhos antes dos pais). */
const DELETE_ORDER: BackupTable[] = [
  'assignment_steps', 'assignments', 'subtasks', 'tasks', 'project_steps', 'project_notes', 'projects',
  'routine_logs', 'routine_activities', 'routines',
  'habit_logs', 'habits', 'workout_session_sets', 'workout_sessions', 'exercise_logs', 'workout_logs', 'exercises', 'workouts', 'glowup_cuts', 'outfit_items', 'outfits', 'wardrobe_items', 'body_assessments', 'shopping_items', 'subject_materials',
  'grading_rules', 'grades', 'attendance', 'fixed_blocks', 'subjects',
  'events', 'alarms', 'notes', 'plan_blocks', 'inbox_items', 'activity_log', 'settings',
  'finance_goal_moves', 'piggy_transactions', 'piggy_allocations', 'piggy_banks', 'finance_transactions', 'finance_budgets', 'finance_goals',
  'learning_steps', 'learning_sessions', 'learning_tracks', 'skills',
  'leisure_items', 'journal_entries', 'music_tracks', 'music_plays', 'music_playlists', 'focus_sessions', 'item_links', 'library_items', 'flashcard_reviews', 'flashcards', 'mind_maps',
];

const INSERT_ORDER: BackupTable[] = [
  'settings', 'projects', 'subjects', 'grading_rules', 'grades', 'attendance', 'subject_materials', 'fixed_blocks',
  'events', 'tasks', 'subtasks', 'project_steps', 'project_notes',
  'assignments', 'assignment_steps', 'habits', 'habit_logs', 'routines', 'routine_activities', 'routine_logs',
  'workouts', 'exercises', 'workout_logs', 'exercise_logs', 'workout_sessions', 'workout_session_sets', 'glowup_cuts', 'wardrobe_items', 'outfits', 'outfit_items', 'body_assessments', 'shopping_items', 'alarms', 'notes', 'plan_blocks', 'inbox_items', 'activity_log',
  'finance_transactions', 'finance_budgets', 'finance_goals', 'finance_goal_moves', 'piggy_banks', 'piggy_allocations', 'piggy_transactions',
  'learning_tracks', 'learning_steps', 'learning_sessions', 'skills',
  'leisure_items', 'journal_entries', 'music_playlists', 'music_tracks', 'music_plays', 'focus_sessions', 'library_items', 'item_links', 'flashcards', 'flashcard_reviews', 'mind_maps',
];

export const TABLE_LABEL: Record<BackupTable, string> = {
  settings: 'Preferências', routines: 'Rotinas', routine_activities: 'Atividades da rotina', routine_logs: 'Registros da rotina',
  plan_blocks: 'Blocos do plano', tasks: 'Tarefas', subtasks: 'Subtarefas', events: 'Eventos', subjects: 'Disciplinas',
  grading_rules: 'Regras de avaliação', grades: 'Notas', attendance: 'Frequência', assignments: 'Trabalhos',
  assignment_steps: 'Etapas de trabalhos', habits: 'Hábitos', habit_logs: 'Registros de hábitos', alarms: 'Alarmes',
  notes: 'Anotações', workouts: 'Treinos', exercises: 'Exercícios', workout_logs: 'Sessões de treino',
  exercise_logs: 'Cargas por exercício', workout_sessions: 'Treinos em andamento', workout_session_sets: 'Séries do treino em andamento', glowup_cuts: 'Cortes de cabelo',
  wardrobe_items: 'Peças do guarda-roupa', outfits: 'Looks', outfit_items: 'Peças dos looks',
  body_assessments: 'Avaliações físicas', shopping_items: 'Lista de compras',
  subject_materials: 'Materiais das disciplinas', projects: 'Projetos', project_steps: 'Etapas de projetos',
  project_notes: 'Anotações de projetos', inbox_items: 'Caixa de entrada', fixed_blocks: 'Bloqueios fixos',
  activity_log: 'Histórico de atividades',
  finance_transactions: 'Movimentações financeiras', finance_budgets: 'Orçamentos', finance_goals: 'Metas financeiras', finance_goal_moves: 'Movimentações das metas',
  piggy_banks: 'Porquinhos', piggy_allocations: 'Fatias dos porquinhos', piggy_transactions: 'Gastos dos porquinhos',
  learning_tracks: 'Trilhas de aprendizado', learning_steps: 'Etapas de aprendizado', learning_sessions: 'Sessões de estudo', skills: 'Habilidades',
  leisure_items: 'Lazer', journal_entries: 'Diário',
  music_playlists: 'Playlists de música', music_tracks: 'Faixas de música',
  music_plays: 'Histórico de música', focus_sessions: 'Sessões de foco',
  library_items: 'Biblioteca', item_links: 'Vínculos da biblioteca',
  flashcards: 'Flashcards', flashcard_reviews: 'Revisões de flashcards',
  mind_maps: 'Mapas mentais',
};

export interface BackupEnvelope {
  format: typeof EXCHANGE_FORMAT;
  version: number;
  type: 'full_backup';
  exportedAt: string;
  source: string;
  data: { tables: BackupTables };
}

export async function exportBackup(now: Date = new Date()): Promise<BackupEnvelope> {
  const tables: BackupTables = {};
  for (const table of BACKUP_TABLES) {
    const rows = await db.query<any>(`SELECT * FROM ${table}`);
    tables[table] = rows as Array<Record<string, unknown>>;
  }
  return {
    format: EXCHANGE_FORMAT, version: EXCHANGE_VERSION, type: 'full_backup',
    exportedAt: now.toISOString(), source: EXCHANGE_SOURCE, data: { tables },
  };
}

const LAST_BACKUP_KEY = 'backup_last_export_at';
export const BACKUP_STALE_DAYS = 30;

export interface BackupAge {
  lastAt: string | null;
  days: number | null;
  stale: boolean;
  label: string;
}

/** Calcula a idade do último backup exportado (função pura, usada também nos testes). */
export function describeBackupAge(lastAt: string | null, now: Date = new Date()): BackupAge {
  if (!lastAt) {
    return { lastAt: null, days: null, stale: true, label: 'Nenhum backup exportado neste aparelho ainda.' };
  }
  const then = Date.parse(lastAt);
  if (!Number.isFinite(then)) {
    return { lastAt: null, days: null, stale: true, label: 'Nenhum backup exportado neste aparelho ainda.' };
  }
  const days = Math.max(0, Math.floor((now.getTime() - then) / 86_400_000));
  const stale = days >= BACKUP_STALE_DAYS;
  const when = days === 0 ? 'hoje' : days === 1 ? 'há 1 dia' : `há ${days} dias`;
  return {
    lastAt, days, stale,
    label: stale
      ? `Último backup ${when}. Exporte outro para não perder dados se este aparelho falhar.`
      : `Último backup ${when}.`,
  };
}

/** Marca que um arquivo de backup completo foi baixado agora. */
export async function markBackupExported(at: Date = new Date()): Promise<void> {
  const iso = at.toISOString();
  await db.run(
    'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
    [LAST_BACKUP_KEY, iso, iso],
  );
}

export async function getLastBackupAt(): Promise<string | null> {
  try {
    const rows = await db.query<{ value: string }>('SELECT value FROM settings WHERE key = ? LIMIT 1', [LAST_BACKUP_KEY]);
    return rows[0]?.value ?? null;
  } catch { return null; }
}

export async function getBackupAge(now: Date = new Date()): Promise<BackupAge> {
  return describeBackupAge(await getLastBackupAt(), now);
}

export interface BackupIssue { level: 'error' | 'warning'; message: string }

export interface ParsedBackup {
  ok: boolean;
  fatal: boolean;
  exportedAt: string | null;
  tables: BackupTables;
  counts: Record<string, number>;
  totalRows: number;
  issues: BackupIssue[];
}

export function parseBackup(input: string | unknown): ParsedBackup {
  const issues: BackupIssue[] = [];
  const empty: ParsedBackup = { ok: false, fatal: true, exportedAt: null, tables: {}, counts: {}, totalRows: 0, issues };
  let raw: unknown;
  if (typeof input === 'string') {
    try { raw = extractJson(input); }
    catch (err) {
      return { ...empty, issues: [{ level: 'error', message: err instanceof Error ? err.message : 'JSON inválido.' }] };
    }
  } else raw = input;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...empty, issues: [{ level: 'error', message: 'O backup precisa ser um objeto JSON.' }] };
  }
  const root = raw as Record<string, unknown>;
  if (root.format !== undefined && root.format !== EXCHANGE_FORMAT) {
    return { ...empty, issues: [{ level: 'error', message: `Formato não reconhecido: "${String(root.format)}".` }] };
  }
  const version = Number(root.version ?? EXCHANGE_VERSION);
  if (!Number.isFinite(version) || version < 1 || version > EXCHANGE_VERSION) {
    return { ...empty, issues: [{ level: 'error', message: `Versão de backup não suportada: ${String(root.version)}.` }] };
  }
  if (root.type !== 'full_backup') {
    return { ...empty, issues: [{ level: 'error', message: 'Este arquivo não é um backup completo (type deve ser "full_backup"). Para importar dados de organização, use "Importar do ChatGPT".' }] };
  }
  const data = root.data as Record<string, unknown> | undefined;
  const rawTables = data && typeof data === 'object' ? (data.tables as Record<string, unknown> | undefined) : undefined;
  if (!rawTables || typeof rawTables !== 'object' || Array.isArray(rawTables)) {
    return { ...empty, issues: [{ level: 'error', message: 'Backup sem "data.tables".' }] };
  }
  const tables: BackupTables = {};
  const counts: Record<string, number> = {};
  let totalRows = 0;
  let knownTables = 0;
  for (const key of Object.keys(rawTables)) {
    if (!(BACKUP_TABLES as readonly string[]).includes(key)) {
      issues.push({ level: 'warning', message: `Tabela desconhecida "${key}" foi ignorada.` });
      continue;
    }
    knownTables++;
    const value = rawTables[key];
    if (!Array.isArray(value)) {
      issues.push({ level: 'error', message: `"${key}" deveria ser uma lista; foi ignorada.` });
      continue;
    }
    const table = key as BackupTable;
    const validRows: Array<Record<string, unknown>> = [];
    const pk = table === 'settings' ? 'key' : 'id';
    const seenKeys = new Set<string>();
    value.forEach((row, i) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        issues.push({ level: 'warning', message: `Linha inválida em ${key} (#${i + 1}) foi ignorada.` });
        return;
      }
      const clean: Record<string, unknown> = {};
      for (const [col, val] of Object.entries(row as Record<string, unknown>)) {
        if (!/^[a-z_][a-z0-9_]*$/i.test(col)) continue;
        clean[col] = typeof val === 'boolean' ? (val ? 1 : 0) : val;
      }
      const pkValue = clean[pk];
      if ((typeof pkValue !== 'string' && typeof pkValue !== 'number') || String(pkValue).trim() === '') {
        issues.push({ level: 'warning', message: `Linha sem "${pk}" em ${key} (#${i + 1}) foi ignorada.` });
        return;
      }
      const identity = String(pkValue);
      if (seenKeys.has(identity)) {
        issues.push({ level: 'warning', message: `Registro duplicado (${pk}=${identity}) em ${key} (#${i + 1}) foi ignorado.` });
        return;
      }
      seenKeys.add(identity);
      validRows.push(clean);
    });
    tables[table] = validRows;
    counts[table] = validRows.length;
    totalRows += validRows.length;
  }
  if (knownTables === 0) {
    return { ...empty, issues: [...issues, { level: 'error', message: 'Nenhuma tabela conhecida encontrada no backup.' }] };
  }
  return {
    ok: true, fatal: false, exportedAt: typeof root.exportedAt === 'string' ? root.exportedAt : null,
    tables, counts, totalRows, issues,
  };
}

export interface SkippedRow {
  table: string;
  /** Posição da linha no arquivo, começando em 1. */
  index: number;
  reason: string;
}

export interface RestoreResult {
  restoredRows: number;
  tables: Record<string, number>;
  /** Ajustes feitos para o arquivo caber no schema atual (coluna renomeada, data preenchida). */
  warnings: string[];
  /** Linhas que não puderam entrar, com o motivo, em vez de derrubar a restauração inteira. */
  skipped: SkippedRow[];
  /** Checagem referencial feita logo após a restauração. */
  integrityOk: boolean;
  orphanRefs: string[];
}

/* ------------------------- Preparo das linhas --------------------------- */

export interface TableColumn {
  name: string;
  notNull: boolean;
  /** Tem DEFAULT no schema: não precisa vir no arquivo. */
  hasDefault: boolean;
  primaryKey: boolean;
}

/**
 * Nomes que mudaram entre versões (ou que a importação do ChatGPT inventou).
 * O valor da coluna antiga é lido como se fosse a nova.
 */
export const COLUMN_ALIASES: Partial<Record<BackupTable, Record<string, string>>> = {
  mind_maps: { title: 'name' },
};

export interface PreparedRows {
  rows: Array<Record<string, unknown>>;
  /** Ajustes aplicados, em texto pronto para a tela. */
  adapted: string[];
  skipped: Array<{ index: number; reason: string }>;
}

const TIMESTAMP_COLUMNS = new Set(['created_at', 'updated_at']);

/**
 * Deixa as linhas do arquivo no formato que o banco atual aceita.
 *
 * Existe porque backup gerado por versão antiga ou por IA costuma trazer coluna
 * renomeada (`title` em vez de `name`) ou faltando (`updated_at`). Antes disso,
 * uma única linha assim derrubava a restauração inteira e nada era carregado,
 * mesmo com o arquivo sendo considerado válido.
 */
export function prepareBackupRows(
  table: BackupTable,
  rows: Array<Record<string, unknown>>,
  columns: TableColumn[],
  options: { exportedAt?: string | null; fallbackTimestamp?: string } = {},
): PreparedRows {
  const allowed = new Map(columns.map((column) => [column.name, column]));
  const aliases = COLUMN_ALIASES[table] ?? {};
  const required = columns.filter((column) => column.notNull && !column.hasDefault && !column.primaryKey);
  const fallbackTimestamp = options.fallbackTimestamp ?? options.exportedAt ?? new Date().toISOString();
  const unknownColumns = new Set<string>();
  const filledTimestamps = new Set<string>();
  const aliasUsed = new Set<string>();
  const out: Array<Record<string, unknown>> = [];
  const skipped: Array<{ index: number; reason: string }> = [];

  rows.forEach((raw, position) => {
    const index = position + 1;
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(raw)) {
      if (!/^[a-z_][a-z0-9_]*$/i.test(key)) continue;
      const target = allowed.has(key) ? key : aliases[key];
      if (!target || !allowed.has(target)) {
        unknownColumns.add(key);
        continue;
      }
      if (target !== key) aliasUsed.add(`${key}→${target}`);
      clean[target] = typeof value === 'boolean' ? (value ? 1 : 0) : value;
    }
    // "title" também serve para "name" mesmo em tabela sem alias declarado.
    if (clean.name === undefined && typeof clean.title === 'string' && allowed.has('name')) {
      clean.name = clean.title;
      delete clean.title;
      aliasUsed.add('title→name');
    }

    const timestamp = (column: string): string => {
      const created = clean.created_at;
      const updated = clean.updated_at;
      if (column === 'created_at') {
        if (typeof created === 'string' && created) return created;
        if (typeof updated === 'string' && updated) return updated;
      } else {
        if (typeof updated === 'string' && updated) return updated;
        if (typeof created === 'string' && created) return created;
      }
      return fallbackTimestamp;
    };

    for (const column of required) {
      if (clean[column.name] !== undefined && clean[column.name] !== null) continue;
      if (TIMESTAMP_COLUMNS.has(column.name)) {
        clean[column.name] = timestamp(column.name);
        filledTimestamps.add(column.name);
      }
    }

    const missing = required.filter((column) => clean[column.name] === undefined || clean[column.name] === null);
    if (missing.length > 0) {
      skipped.push({
        index,
        reason: `faltou a coluna obrigatória ${missing.map((column) => `"${column.name}"`).join(', ')}`,
      });
      return;
    }

    const final: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(clean)) {
      if (value === undefined) { final[key] = null; continue; }
      if (typeof value === 'object' && value !== null) { final[key] = JSON.stringify(value); continue; }
      final[key] = value;
    }
    if (Object.keys(final).length === 0) {
      skipped.push({ index, reason: 'nenhuma coluna conhecida' });
      return;
    }
    out.push(final);
  });

  const adapted: string[] = [];
  if (aliasUsed.size > 0) adapted.push(`${table}: coluna renomeada lida como atual (${[...aliasUsed].join(', ')}).`);
  if (filledTimestamps.size > 0) adapted.push(`${table}: ${[...filledTimestamps].join(' e ')} preenchido(s) a partir da data do próprio registro.`);
  if (unknownColumns.size > 0) adapted.push(`${table}: coluna(s) desconhecida(s) ignorada(s): ${[...unknownColumns].join(', ')}.`);
  if (skipped.length > 0) adapted.push(`${table}: ${skipped.length} linha(s) não puderam ser restauradas.`);
  return { rows: out, adapted, skipped };
}

/**
 * Restaura um backup completo: limpa as tabelas do app e reinsere os dados do arquivo.
 * Só deve ser chamado após confirmação explícita do usuário.
 * Tudo acontece em uma única transação: se qualquer INSERT falhar, nada é alterado.
 */
export async function restoreBackup(parsed: ParsedBackup): Promise<RestoreResult> {
  if (!parsed.ok) throw new Error('Backup inválido.');
  const ops: DbOperation[] = [];
  const warnings: string[] = [];
  const skipped: SkippedRow[] = [];
  for (const table of DELETE_ORDER) ops.push({ sql: `DELETE FROM ${table}` });
  for (const table of INSERT_ORDER) {
    const rows = parsed.tables[table];
    if (!rows || rows.length === 0) continue;
    const info = await db.query<{ name: string; notnull: number; dflt_value: string | null; pk: number }>(`PRAGMA table_info(${table})`);
    if (info.length === 0) throw new Error(`Tabela "${table}" não existe neste banco.`);
    const columns: TableColumn[] = info.map((column) => ({
      name: String(column.name),
      notNull: Number(column.notnull) === 1,
      hasDefault: column.dflt_value !== null && column.dflt_value !== undefined,
      primaryKey: Number(column.pk) > 0,
    }));
    const prepared = prepareBackupRows(table, rows, columns, { exportedAt: parsed.exportedAt });
    warnings.push(...prepared.adapted);
    for (const item of prepared.skipped) skipped.push({ table, index: item.index, reason: item.reason });
    for (const row of prepared.rows) {
      const cols = Object.keys(row);
      if (cols.length === 0) continue;
      ops.push({
        sql: `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
        params: cols.map((c) => {
          const v = row[c];
          if (v === undefined) return null;
          if (typeof v === 'number' || typeof v === 'string' || v === null) return v as SqlParam;
          if (typeof v === 'boolean') return v ? 1 : 0;
          return JSON.stringify(v);
        }),
      });
    }
  }
  try {
    await db.batch(ops);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`A restauração foi interrompida e nada foi alterado (${detail}). Se o arquivo veio de outra versão do app, exporte de novo no aparelho de origem ou use Importar do ChatGPT.`);
  }
  const tables: Record<string, number> = {};
  for (const [table, count] of Object.entries(parsed.counts)) {
    const restored = skipped.filter((item) => item.table === table).length;
    tables[table] = Math.max(0, count - restored);
  }
  const total = Object.values(tables).reduce((sum, value) => sum + value, 0);
  const integrity = await checkIntegrity();
  return {
    restoredRows: total,
    tables,
    warnings,
    skipped,
    integrityOk: integrity.ok,
    orphanRefs: integrity.orphanRefs,
  };
}

/** Validação de integridade básica do banco local (contagens + checagem referencial). */
export async function checkIntegrity(): Promise<{ ok: boolean; counts: Record<string, number>; orphanRefs: string[] }> {
  const counts: Record<string, number> = {};
  for (const table of BACKUP_TABLES) {
    const rows = await db.query<{ c: number }>(`SELECT COUNT(*) AS c FROM ${table}`);
    counts[table] = Number(rows[0]?.c ?? 0);
  }
  const orphanRefs: string[] = [];
  const checks: Array<[string, string]> = [
    ['subtarefas sem tarefa', 'SELECT COUNT(*) AS c FROM subtasks WHERE task_id NOT IN (SELECT id FROM tasks)'],
    ['etapas sem trabalho', 'SELECT COUNT(*) AS c FROM assignment_steps WHERE assignment_id NOT IN (SELECT id FROM assignments)'],
    ['atividades sem rotina', 'SELECT COUNT(*) AS c FROM routine_activities WHERE routine_id NOT IN (SELECT id FROM routines)'],
    ['cargas sem treino', 'SELECT COUNT(*) AS c FROM exercise_logs WHERE workout_id NOT IN (SELECT id FROM workouts)'],
    ['sessoes de treino sem treino', 'SELECT COUNT(*) AS c FROM workout_sessions WHERE workout_id NOT IN (SELECT id FROM workouts)'],
    ['series sem sessao de treino', 'SELECT COUNT(*) AS c FROM workout_session_sets WHERE session_id NOT IN (SELECT id FROM workout_sessions)'],
    ['notas sem disciplina', 'SELECT COUNT(*) AS c FROM grades WHERE subject_id NOT IN (SELECT id FROM subjects)'],
    ['registros de hábito sem hábito', 'SELECT COUNT(*) AS c FROM habit_logs WHERE habit_id NOT IN (SELECT id FROM habits)'],
    ['etapas sem projeto', 'SELECT COUNT(*) AS c FROM project_steps WHERE project_id NOT IN (SELECT id FROM projects)'],
    ['anotações sem projeto', 'SELECT COUNT(*) AS c FROM project_notes WHERE project_id NOT IN (SELECT id FROM projects)'],
    ['materiais sem disciplina', 'SELECT COUNT(*) AS c FROM subject_materials WHERE subject_id NOT IN (SELECT id FROM subjects)'],
    ['tarefas com projeto inexistente', 'SELECT COUNT(*) AS c FROM tasks WHERE project_id IS NOT NULL AND project_id NOT IN (SELECT id FROM projects)'],
    ['peças de look sem look', 'SELECT COUNT(*) AS c FROM outfit_items WHERE outfit_id NOT IN (SELECT id FROM outfits)'],
    ['peças de look sem peça', 'SELECT COUNT(*) AS c FROM outfit_items WHERE item_id NOT IN (SELECT id FROM wardrobe_items)'],
    ['movimentações de meta sem meta', 'SELECT COUNT(*) AS c FROM finance_goal_moves WHERE goal_id NOT IN (SELECT id FROM finance_goals)'],
  ];
  for (const [label, sql] of checks) {
    const rows = await db.query<{ c: number }>(sql);
    if (Number(rows[0]?.c ?? 0) > 0) orphanRefs.push(label);
  }
  return { ok: orphanRefs.length === 0, counts, orphanRefs };
}
