/**
 * Diagnóstico de integridade do ORBE.
 *
 * A regra (o que é problema, qual a gravidade e como resolver) fica em funções
 * puras sobre um retrato dos dados; a camada de banco só lê esse retrato e
 * aplica correções reversíveis. O diagnóstico **não** é uma garantia de
 * segurança: ele encontra inconsistências conhecidas, não todas as possíveis.
 */
import { db, type SqlParam } from '@/database/database';
import { nowIso } from '@/utils/date';
import { listAllLinks } from './library';
import { listMindMaps, saveMindMap } from './mindMaps';
import type { MindMap } from './mindMap';

export type DiagnosticSeverity = 'critical' | 'warning' | 'info';

export type DiagnosticCode =
  | 'task-missing-title' | 'task-orphan-project' | 'task-time-without-date'
  | 'assignment-missing-title' | 'assignment-orphan-subject'
  | 'event-missing-title' | 'event-invalid-date' | 'event-end-before-start' | 'event-invalid-time' | 'event-orphan-subject'
  | 'habit-log-orphan' | 'habit-log-duplicate'
  | 'library-missing-title' | 'item-link-orphan'
  | 'note-empty'
  | 'mindmap-broken-edge' | 'mindmap-broken-ref';

export interface DiagnosticIssue {
  id: string;
  code: DiagnosticCode;
  severity: DiagnosticSeverity;
  title: string;
  detail: string;
  solution: string;
  count: number;
  samples: string[];
  fixable: boolean;
}

export interface DiagnosticReport {
  issues: DiagnosticIssue[];
  checkedAt: string;
  totals: Record<DiagnosticSeverity, number>;
  ok: boolean;
}

export interface DiagnosticSnapshot {
  tasks: Array<{ id: string; title: string; status?: string; projectId?: string | null; dueDate?: string | null; dueTime?: string | null }>;
  projects: Array<{ id: string; name: string }>;
  assignments: Array<{ id: string; title: string; subjectId?: string | null; dueDate?: string | null }>;
  subjects: Array<{ id: string; name: string }>;
  events: Array<{ id: string; title: string; startDate: string; startTime?: string | null; endDate?: string | null; endTime?: string | null; relatedSubjectId?: string | null }>;
  notes: Array<{ id: string; title: string; content: string }>;
  habits: Array<{ id: string; name: string }>;
  habitLogs: Array<{ id: string; habitId: string; date: string }>;
  libraryItems: Array<{ id: string; title: string; kind?: string }>;
  itemLinks: Array<{ id: string; itemId: string; itemType: 'library' | 'note'; targetType: string; targetId: string; targetLabel?: string }>;
  mindMaps: MindMap[];
}

export const SEVERITY_LABEL: Record<DiagnosticSeverity, string> = {
  critical: 'Crítico',
  warning: 'Atenção',
  info: 'Informativo',
};

export const SEVERITY_ORDER: DiagnosticSeverity[] = ['critical', 'warning', 'info'];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function label(title: string | undefined, fallback: string): string {
  const clean = (title ?? '').trim();
  return clean || fallback;
}

function sampleList(items: string[], max = 3): string[] {
  const unique = [...new Set(items)];
  return unique.length <= max ? unique : [...unique.slice(0, max), `+${unique.length - max} outro(s)`];
}

const REF_COLLECTION: Record<string, keyof DiagnosticSnapshot> = {
  task: 'tasks', event: 'events', subject: 'subjects', project: 'projects', assignment: 'assignments', note: 'notes',
};

/** Fios cujas pontas não existem mais no mapa. */
export function brokenEdgesOf(map: MindMap): string[] {
  const ids = new Set(map.nodes.map((node) => node.id));
  return map.edges.filter((edge) => !ids.has(edge.from) || !ids.has(edge.to) || edge.from === edge.to).map((edge) => edge.id);
}

/** Nós cujo vínculo aponta para um registro que não existe no retrato atual. */
export function brokenRefNodesOf(map: MindMap, snapshot: DiagnosticSnapshot): string[] {
  return map.nodes
    .filter((node) => {
      if (!node.ref) return false;
      const key = REF_COLLECTION[node.ref.type];
      if (!key) return false; // hábito, biblioteca e lazer não entram nesta checagem
      const list = snapshot[key] as Array<{ id: string }>;
      return !list.some((item) => item.id === node.ref!.id);
    })
    .map((node) => node.id);
}

/** Vínculos cujo dono (item da Biblioteca ou anotação) ou alvo não existe mais. */
export function orphanLinksOf(snapshot: DiagnosticSnapshot): DiagnosticSnapshot['itemLinks'] {
  const noteIds = new Set(snapshot.notes.map((item) => item.id));
  const libraryIds = new Set(snapshot.libraryItems.map((item) => item.id));
  const targetExists = (link: DiagnosticSnapshot['itemLinks'][number]): boolean => {
    switch (link.targetType) {
      case 'task': return snapshot.tasks.some((item) => item.id === link.targetId);
      case 'event': return snapshot.events.some((item) => item.id === link.targetId);
      case 'subject': return snapshot.subjects.some((item) => item.id === link.targetId);
      case 'project': return snapshot.projects.some((item) => item.id === link.targetId);
      case 'assignment': return snapshot.assignments.some((item) => item.id === link.targetId);
      case 'note': return noteIds.has(link.targetId);
      case 'leisure': return true; // lazer não faz parte deste retrato
      default: return true;
    }
  };
  return snapshot.itemLinks.filter((link) => {
    const ownerExists = link.itemType === 'note' ? noteIds.has(link.itemId) : libraryIds.has(link.itemId);
    return !ownerExists || !targetExists(link);
  });
}

/** Analisa o retrato e devolve os problemas agrupados por tipo, mais graves primeiro. */
export function analyzeSnapshot(snapshot: DiagnosticSnapshot, now: Date = new Date()): DiagnosticReport {
  const issues: DiagnosticIssue[] = [];
  const push = (issue: Omit<DiagnosticIssue, 'id'>) => {
    if (issue.count > 0) issues.push({ ...issue, id: `diag:${issue.code}` });
  };

  const projectIds = new Set(snapshot.projects.map((item) => item.id));
  const subjectIds = new Set(snapshot.subjects.map((item) => item.id));
  const habitIds = new Set(snapshot.habits.map((item) => item.id));

  /* ------------------------------------------------------------- tarefas -- */
  const tasksNoTitle = snapshot.tasks.filter((task) => !task.title.trim());
  push({
    code: 'task-missing-title', severity: 'warning', title: 'Tarefas sem título', count: tasksNoTitle.length,
    samples: sampleList(tasksNoTitle.map((task) => `Tarefa ${task.id.slice(0, 6)}`)),
    detail: 'Tarefas sem título ficam difíceis de identificar nas listas e no planejador.',
    solution: 'Abra a tarefa e dê um título, ou exclua-a pela lixeira se não for mais necessária.', fixable: false,
  });
  const tasksOrphanProject = snapshot.tasks.filter((task) => task.projectId && !projectIds.has(task.projectId));
  push({
    code: 'task-orphan-project', severity: 'warning', title: 'Tarefas ligadas a projetos que não existem', count: tasksOrphanProject.length,
    samples: sampleList(tasksOrphanProject.map((task) => label(task.title, 'Tarefa sem título'))),
    detail: 'O projeto referenciado foi removido ou não veio na importação. A tarefa continua existindo, mas o vínculo não leva a lugar nenhum.',
    solution: 'Corrigir desfaz o vínculo (a tarefa não é apagada) e permite ligá-la a um projeto válido depois.', fixable: true,
  });
  const tasksTimeNoDate = snapshot.tasks.filter((task) => !task.dueDate && task.dueTime);
  push({
    code: 'task-time-without-date', severity: 'info', title: 'Tarefas com horário, mas sem data', count: tasksTimeNoDate.length,
    samples: sampleList(tasksTimeNoDate.map((task) => label(task.title, 'Tarefa sem título'))),
    detail: 'O horário preferido existe, mas não há data de prazo — o planejador não consegue encaixar a tarefa num dia.',
    solution: 'Corrigir remove o horário solto; se quiser mantê-lo, defina antes uma data de prazo.', fixable: true,
  });

  /* ---------------------------------------------------------- trabalhos -- */
  const assignmentsNoTitle = snapshot.assignments.filter((item) => !item.title.trim());
  push({
    code: 'assignment-missing-title', severity: 'warning', title: 'Trabalhos sem título', count: assignmentsNoTitle.length,
    samples: sampleList(assignmentsNoTitle.map((item) => `Trabalho ${item.id.slice(0, 6)}`)),
    detail: 'Trabalhos sem título não podem ser identificados na lista nem nos avisos de prazo.',
    solution: 'Abra o trabalho e preencha o título, ou exclua-o se for um registro vazio.', fixable: false,
  });
  const assignmentsOrphanSubject = snapshot.assignments.filter((item) => item.subjectId && !subjectIds.has(item.subjectId));
  push({
    code: 'assignment-orphan-subject', severity: 'warning', title: 'Trabalhos ligados a disciplinas que não existem', count: assignmentsOrphanSubject.length,
    samples: sampleList(assignmentsOrphanSubject.map((item) => label(item.title, 'Trabalho sem título'))),
    detail: 'A disciplina vinculada não existe mais; o trabalho não entra no cálculo de notas nem nos filtros por matéria.',
    solution: 'Corrigir desfaz o vínculo com a disciplina inexistente, preservando o trabalho.', fixable: true,
  });

  /* -------------------------------------------------------- compromissos -- */
  const eventsNoTitle = snapshot.events.filter((item) => !item.title.trim());
  push({
    code: 'event-missing-title', severity: 'warning', title: 'Compromissos sem título', count: eventsNoTitle.length,
    samples: sampleList(eventsNoTitle.map((item) => `Compromisso em ${item.startDate || 'data inválida'}`)),
    detail: 'Compromissos sem título aparecem em branco na agenda e no Meu Dia.',
    solution: 'Abra o compromisso e dê um título, ou exclua-o se não fizer mais sentido.', fixable: false,
  });
  const eventsInvalidDate = snapshot.events.filter((item) => !isValidDate(item.startDate ?? ''));
  push({
    code: 'event-invalid-date', severity: 'critical', title: 'Compromissos com data inválida', count: eventsInvalidDate.length,
    samples: sampleList(eventsInvalidDate.map((item) => label(item.title, 'Compromisso sem título'))),
    detail: 'A data de início está vazia ou fora do formato AAAA-MM-DD. Esses compromissos podem sumir da agenda ou aparecer no dia errado.',
    solution: 'Abra cada compromisso e corrija a data manualmente — o ORBE não adivinha a data pretendida.', fixable: false,
  });
  const eventsBadRange = snapshot.events.filter((item) => {
    if (!isValidDate(item.startDate ?? '') || !item.endDate) return false;
    if (!isValidDate(item.endDate)) return true;
    const start = `${item.startDate}T${TIME_RE.test(item.startTime ?? '') ? item.startTime : '00:00'}`;
    const end = `${item.endDate}T${TIME_RE.test(item.endTime ?? '') ? item.endTime : '23:59'}`;
    return end < start;
  });
  push({
    code: 'event-end-before-start', severity: 'warning', title: 'Compromissos terminando antes de começar', count: eventsBadRange.length,
    samples: sampleList(eventsBadRange.map((item) => label(item.title, 'Compromisso sem título'))),
    detail: 'A data/hora final é anterior à inicial, ou a data final é inválida. Isso quebra a visualização por período.',
    solution: 'Abra o compromisso e ajuste o término (ou remova a data final, se for um evento de um dia).', fixable: false,
  });
  const eventsBadTime = snapshot.events.filter((item) =>
    (item.startTime && !TIME_RE.test(item.startTime)) || (item.endTime && !TIME_RE.test(item.endTime)));
  push({
    code: 'event-invalid-time', severity: 'warning', title: 'Compromissos com horário inválido', count: eventsBadTime.length,
    samples: sampleList(eventsBadTime.map((item) => label(item.title, 'Compromisso sem título'))),
    detail: 'O horário não está no formato HH:MM (24 horas).',
    solution: 'Abra o compromisso e corrija o horário manualmente.', fixable: false,
  });
  const eventsOrphanSubject = snapshot.events.filter((item) => item.relatedSubjectId && !subjectIds.has(item.relatedSubjectId));
  push({
    code: 'event-orphan-subject', severity: 'warning', title: 'Compromissos ligados a disciplinas que não existem', count: eventsOrphanSubject.length,
    samples: sampleList(eventsOrphanSubject.map((item) => label(item.title, 'Compromisso sem título'))),
    detail: 'A disciplina vinculada ao compromisso foi removida.',
    solution: 'Corrigir desfaz o vínculo com a disciplina inexistente, preservando o compromisso.', fixable: true,
  });

  /* ------------------------------------------------------------- hábitos -- */
  const orphanLogs = snapshot.habitLogs.filter((log) => !habitIds.has(log.habitId));
  push({
    code: 'habit-log-orphan', severity: 'warning', title: 'Registros de hábito sem hábito', count: orphanLogs.length,
    samples: sampleList(orphanLogs.map((log) => `${log.date}`)),
    detail: 'Marcações de dias que apontam para hábitos que não existem mais. Não aparecem em lugar nenhum, mas ocupam espaço.',
    solution: 'Corrigir remove esses registros órfãos; a ação pode ser desfeita logo após a correção.', fixable: true,
  });
  const seenHabitDay = new Map<string, number>();
  for (const log of snapshot.habitLogs) {
    const key = `${log.habitId}|${log.date}`;
    seenHabitDay.set(key, (seenHabitDay.get(key) ?? 0) + 1);
  }
  const duplicateLogCount = [...seenHabitDay.values()].reduce((acc, n) => acc + Math.max(0, n - 1), 0);
  push({
    code: 'habit-log-duplicate', severity: 'warning', title: 'Registros de hábito repetidos no mesmo dia', count: duplicateLogCount,
    samples: sampleList([...seenHabitDay.entries()].filter(([, n]) => n > 1).map(([key]) => key.split('|')[1] ?? key)),
    detail: 'Há mais de uma marcação para o mesmo hábito no mesmo dia, o que distorce sequências e consistência.',
    solution: 'Corrigir mantém a marcação mais antiga de cada dia e remove as repetidas; a ação pode ser desfeita.', fixable: true,
  });

  /* ---------------------------------------------------------- biblioteca -- */
  const libraryNoTitle = snapshot.libraryItems.filter((item) => !item.title.trim());
  push({
    code: 'library-missing-title', severity: 'info', title: 'Itens da Biblioteca sem título', count: libraryNoTitle.length,
    samples: sampleList(libraryNoTitle.map((item) => `Item ${item.id.slice(0, 6)}`)),
    detail: 'Itens sem título ficam como “Sem título” na listagem e na busca.',
    solution: 'Corrigir aplica o título “Sem título”; você pode renomear depois.', fixable: true,
  });
  const orphanLinks = orphanLinksOf(snapshot);
  push({
    code: 'item-link-orphan', severity: 'warning', title: 'Vínculos da Biblioteca apontando para itens inexistentes', count: orphanLinks.length,
    samples: sampleList(orphanLinks.map((link) => link.targetLabel || link.targetType)),
    detail: 'Um item da Biblioteca ou uma anotação foi vinculado a um registro que não existe mais. O vínculo aparece quebrado nas duas pontas.',
    solution: 'Corrigir remove apenas os vínculos quebrados; os registros ligados a eles não são alterados. A ação pode ser desfeita.', fixable: true,
  });

  /* ---------------------------------------------------------- anotações -- */
  const emptyNotes = snapshot.notes.filter((note) => !note.title.trim() && !note.content.trim());
  push({
    code: 'note-empty', severity: 'info', title: 'Anotações vazias', count: emptyNotes.length,
    samples: sampleList(emptyNotes.map((note) => `Anotação ${note.id.slice(0, 6)}`)),
    detail: 'Anotações sem título e sem conteúdo não guardam informação alguma.',
    solution: 'Revise e exclua as que não usar — o ORBE não apaga anotações automaticamente.', fixable: false,
  });

  /* ------------------------------------------------------- mapas mentais -- */
  const maps = snapshot.mindMaps ?? [];
  const brokenEdgeMaps = maps.filter((map) => brokenEdgesOf(map).length > 0);
  const brokenEdgeCount = brokenEdgeMaps.reduce((acc, map) => acc + brokenEdgesOf(map).length, 0);
  push({
    code: 'mindmap-broken-edge', severity: 'warning', title: 'Mapas mentais com ligações quebradas', count: brokenEdgeCount,
    samples: sampleList(brokenEdgeMaps.map((map) => map.name)),
    detail: 'Há fios ligando nós que não existem mais no mapa (por exemplo, vindos de uma importação ou edição manual do backup).',
    solution: 'Corrigir remove só os fios quebrados; nós e demais fios ficam intactos. A ação pode ser desfeita.', fixable: true,
  });
  const brokenRefMaps = maps.filter((map) => brokenRefNodesOf(map, snapshot).length > 0);
  const brokenRefCount = brokenRefMaps.reduce((acc, map) => acc + brokenRefNodesOf(map, snapshot).length, 0);
  push({
    code: 'mindmap-broken-ref', severity: 'info', title: 'Nós de mapa mental apontando para registros inexistentes', count: brokenRefCount,
    samples: sampleList(brokenRefMaps.map((map) => map.name)),
    detail: 'O nó continua no mapa, mas o registro vinculado (nota, tarefa, projeto…) foi excluído ou não existe.',
    solution: 'Corrigir desvincula apenas o nó; o texto e o restante do mapa não mudam. A ação pode ser desfeita.', fixable: true,
  });

  const totals: Record<DiagnosticSeverity, number> = { critical: 0, warning: 0, info: 0 };
  for (const issue of issues) totals[issue.severity] += 1;
  issues.sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) || b.count - a.count);
  return { issues, checkedAt: now.toISOString(), totals, ok: totals.critical === 0 && totals.warning === 0 };
}

/* ================================ CAMADA DE BANCO ================================ */

export async function buildDiagnosticSnapshot(): Promise<DiagnosticSnapshot> {
  const [tasks, projects, assignments, subjects, events, notes, habits, habitLogs, libraryItems, itemLinks, mindMaps] = await Promise.all([
    db.query<{ id: string; title: string; status: string; project_id: string | null; due_date: string | null; due_time: string | null }>('SELECT id, title, status, project_id, due_date, due_time FROM tasks'),
    db.query<{ id: string; name: string }>('SELECT id, name FROM projects'),
    db.query<{ id: string; title: string; subject_id: string | null; due_date: string | null }>('SELECT id, title, subject_id, due_date FROM assignments'),
    db.query<{ id: string; name: string }>('SELECT id, name FROM subjects'),
    db.query<{ id: string; title: string; start_date: string; start_time: string | null; end_date: string | null; end_time: string | null; related_subject_id: string | null }>('SELECT id, title, start_date, start_time, end_date, end_time, related_subject_id FROM events'),
    db.query<{ id: string; title: string; content: string }>('SELECT id, title, content FROM notes'),
    db.query<{ id: string; name: string }>('SELECT id, name FROM habits'),
    db.query<{ id: string; habit_id: string; date: string }>('SELECT id, habit_id, date FROM habit_logs'),
    db.query<{ id: string; title: string; kind: string }>('SELECT id, title, kind FROM library_items'),
    listAllLinks(),
    listMindMaps(),
  ]);
  return {
    tasks: tasks.map((row) => ({ id: row.id, title: row.title ?? '', status: row.status, projectId: row.project_id, dueDate: row.due_date, dueTime: row.due_time })),
    projects: projects.map((row) => ({ id: row.id, name: row.name ?? '' })),
    assignments: assignments.map((row) => ({ id: row.id, title: row.title ?? '', subjectId: row.subject_id, dueDate: row.due_date })),
    subjects: subjects.map((row) => ({ id: row.id, name: row.name ?? '' })),
    events: events.map((row) => ({
      id: row.id, title: row.title ?? '', startDate: row.start_date ?? '', startTime: row.start_time,
      endDate: row.end_date, endTime: row.end_time, relatedSubjectId: row.related_subject_id,
    })),
    notes: notes.map((row) => ({ id: row.id, title: row.title ?? '', content: row.content ?? '' })),
    habits: habits.map((row) => ({ id: row.id, name: row.name ?? '' })),
    habitLogs: habitLogs.map((row) => ({ id: row.id, habitId: row.habit_id, date: row.date })),
    libraryItems: libraryItems.map((row) => ({ id: row.id, title: row.title ?? '', kind: row.kind })),
    itemLinks: itemLinks.map((link) => ({ id: link.id, itemId: link.itemId, itemType: link.itemType, targetType: link.targetType, targetId: link.targetId, targetLabel: link.targetLabel })),
    mindMaps,
  };
}

export async function runDiagnostic(now: Date = new Date()): Promise<DiagnosticReport> {
  const snapshot = await buildDiagnosticSnapshot();
  return analyzeSnapshot(snapshot, now);
}

export interface DiagnosticFixResult {
  changed: number;
  description: string;
  /** Desfaz exatamente o que foi alterado, recriando ou restaurando as linhas originais. */
  undo: () => Promise<void>;
}

type RawRow = Record<string, SqlParam>;

async function reinsertRows(table: string, rows: RawRow[]): Promise<void> {
  for (const row of rows) {
    const cols = Object.keys(row);
    if (!cols.length) continue;
    await db.run(
      `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
      cols.map((col) => row[col] ?? null),
    );
  }
}

async function deleteRowsByIds(table: string, ids: string[]): Promise<void> {
  for (const id of ids) await db.run(`DELETE FROM ${table} WHERE id = ?`, [id]);
}

async function restoreColumn(table: string, rows: Array<{ id: string; value: SqlParam }>, column: string): Promise<() => Promise<void>> {
  return async () => {
    for (const row of rows) await db.run(`UPDATE ${table} SET ${column} = ? WHERE id = ?`, [row.value, row.id]);
  };
}

/** Aplica uma correção automática segura para o problema indicado. */
export async function fixDiagnosticIssue(issueId: string): Promise<DiagnosticFixResult> {
  const code = issueId.replace(/^diag:/, '') as DiagnosticCode;
  const stamp = nowIso();

  switch (code) {
    case 'task-orphan-project': {
      const rows = await db.query<{ id: string; project_id: string }>('SELECT id, project_id FROM tasks WHERE project_id IS NOT NULL AND project_id NOT IN (SELECT id FROM projects)');
      if (!rows.length) return { changed: 0, description: 'Nada a corrigir: o problema já não existe.', undo: async () => undefined };
      await db.run('UPDATE tasks SET project_id = NULL, updated_at = ? WHERE project_id IS NOT NULL AND project_id NOT IN (SELECT id FROM projects)', [stamp]);
      const undo = await restoreColumn('tasks', rows.map((row) => ({ id: row.id, value: row.project_id })), 'project_id');
      return { changed: rows.length, description: `${rows.length} tarefa(s) desvinculada(s) de projetos inexistentes.`, undo };
    }
    case 'assignment-orphan-subject': {
      const rows = await db.query<{ id: string; subject_id: string }>('SELECT id, subject_id FROM assignments WHERE subject_id IS NOT NULL AND subject_id NOT IN (SELECT id FROM subjects)');
      if (!rows.length) return { changed: 0, description: 'Nada a corrigir: o problema já não existe.', undo: async () => undefined };
      await db.run('UPDATE assignments SET subject_id = NULL, updated_at = ? WHERE subject_id IS NOT NULL AND subject_id NOT IN (SELECT id FROM subjects)', [stamp]);
      const undo = await restoreColumn('assignments', rows.map((row) => ({ id: row.id, value: row.subject_id })), 'subject_id');
      return { changed: rows.length, description: `${rows.length} trabalho(s) desvinculado(s) de disciplinas inexistentes.`, undo };
    }
    case 'event-orphan-subject': {
      const rows = await db.query<{ id: string; related_subject_id: string }>('SELECT id, related_subject_id FROM events WHERE related_subject_id IS NOT NULL AND related_subject_id NOT IN (SELECT id FROM subjects)');
      if (!rows.length) return { changed: 0, description: 'Nada a corrigir: o problema já não existe.', undo: async () => undefined };
      await db.run('UPDATE events SET related_subject_id = NULL, updated_at = ? WHERE related_subject_id IS NOT NULL AND related_subject_id NOT IN (SELECT id FROM subjects)', [stamp]);
      const undo = await restoreColumn('events', rows.map((row) => ({ id: row.id, value: row.related_subject_id })), 'related_subject_id');
      return { changed: rows.length, description: `${rows.length} compromisso(s) desvinculado(s) de disciplinas inexistentes.`, undo };
    }
    case 'task-time-without-date': {
      const rows = await db.query<{ id: string; due_time: string }>('SELECT id, due_time FROM tasks WHERE due_date IS NULL AND due_time IS NOT NULL');
      if (!rows.length) return { changed: 0, description: 'Nada a corrigir: o problema já não existe.', undo: async () => undefined };
      await db.run('UPDATE tasks SET due_time = NULL, updated_at = ? WHERE due_date IS NULL AND due_time IS NOT NULL', [stamp]);
      const undo = await restoreColumn('tasks', rows.map((row) => ({ id: row.id, value: row.due_time })), 'due_time');
      return { changed: rows.length, description: `${rows.length} horário(s) solto(s) removido(s) de tarefas sem data.`, undo };
    }
    case 'habit-log-orphan': {
      const rows = await db.query<RawRow>('SELECT * FROM habit_logs WHERE habit_id NOT IN (SELECT id FROM habits)');
      if (!rows.length) return { changed: 0, description: 'Nada a corrigir: o problema já não existe.', undo: async () => undefined };
      await deleteRowsByIds('habit_logs', rows.map((row) => String(row.id)));
      return { changed: rows.length, description: `${rows.length} registro(s) de hábito órfão(ãos) removido(s).`, undo: () => reinsertRows('habit_logs', rows) };
    }
    case 'habit-log-duplicate': {
      const rows = await db.query<RawRow>('SELECT * FROM habit_logs ORDER BY created_at ASC, id ASC');
      const seen = new Set<string>();
      const duplicates: RawRow[] = [];
      for (const row of rows) {
        const key = `${String(row.habit_id)}|${String(row.date)}`;
        if (seen.has(key)) duplicates.push(row);
        else seen.add(key);
      }
      if (!duplicates.length) return { changed: 0, description: 'Nada a corrigir: o problema já não existe.', undo: async () => undefined };
      await deleteRowsByIds('habit_logs', duplicates.map((row) => String(row.id)));
      return { changed: duplicates.length, description: `${duplicates.length} marcação(ões) repetida(s) removida(s); a mais antiga de cada dia foi mantida.`, undo: () => reinsertRows('habit_logs', duplicates) };
    }
    case 'library-missing-title': {
      const rows = await db.query<{ id: string; title: string }>("SELECT id, title FROM library_items WHERE TRIM(COALESCE(title, '')) = ''");
      if (!rows.length) return { changed: 0, description: 'Nada a corrigir: o problema já não existe.', undo: async () => undefined };
      await db.run("UPDATE library_items SET title = 'Sem título', updated_at = ? WHERE TRIM(COALESCE(title, '')) = ''", [stamp]);
      const undo = await restoreColumn('library_items', rows.map((row) => ({ id: row.id, value: row.title })), 'title');
      return { changed: rows.length, description: `${rows.length} item(ns) da Biblioteca receberam o título “Sem título”.`, undo };
    }
    case 'item-link-orphan': {
      const snapshot = await buildDiagnosticSnapshot();
      const orphanIds = new Set(orphanLinksOf(snapshot).map((link) => link.id));
      const rows = (await db.query<RawRow>('SELECT * FROM item_links')).filter((row) => orphanIds.has(String(row.id)));
      if (!rows.length) return { changed: 0, description: 'Nada a corrigir: o problema já não existe.', undo: async () => undefined };
      await deleteRowsByIds('item_links', rows.map((row) => String(row.id)));
      return { changed: rows.length, description: `${rows.length} vínculo(s) quebrado(s) removido(s) da Biblioteca.`, undo: () => reinsertRows('item_links', rows) };
    }
    case 'mindmap-broken-edge':
    case 'mindmap-broken-ref': {
      const snapshot = await buildDiagnosticSnapshot();
      const previous: MindMap[] = [];
      const next: MindMap[] = [];
      for (const map of snapshot.mindMaps) {
        if (code === 'mindmap-broken-edge') {
          const broken = new Set(brokenEdgesOf(map));
          if (!broken.size) continue;
          previous.push(map);
          next.push({ ...map, edges: map.edges.filter((edge) => !broken.has(edge.id)) });
        } else {
          const broken = new Set(brokenRefNodesOf(map, snapshot));
          if (!broken.size) continue;
          previous.push(map);
          next.push({ ...map, nodes: map.nodes.map((node) => (broken.has(node.id) ? { ...node, ref: null } : node)) });
        }
      }
      if (!previous.length) return { changed: 0, description: 'Nada a corrigir: o problema já não existe.', undo: async () => undefined };
      for (const map of next) await saveMindMap(map);
      const changed = code === 'mindmap-broken-edge'
        ? previous.reduce((acc, map) => acc + brokenEdgesOf(map).length, 0)
        : previous.reduce((acc, map) => acc + brokenRefNodesOf(map, snapshot).length, 0);
      return {
        changed,
        description: code === 'mindmap-broken-edge'
          ? `${changed} fio(s) quebrado(s) removido(s) de ${next.length} mapa(s).`
          : `${changed} nó(s) desvinculado(s) de registros inexistentes em ${next.length} mapa(s).`,
        undo: async () => { for (const map of previous) await saveMindMap(map); },
      };
    }
    default:
      throw new Error('Este problema precisa ser corrigido manualmente — abra o registro indicado.');
  }
}

