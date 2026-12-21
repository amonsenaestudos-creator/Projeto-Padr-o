/**
 * Operações em lote — regra pura, sem React nem banco.
 *
 * A ideia central é honestidade: cada item é tentado individualmente e o
 * resultado diz quantos foram alterados e quais falharam, com o motivo. Nada
 * é declarado concluído se só parte dos itens mudou.
 */
import { buildEnvelope, buildExportData, taskKey } from './dataTransfer';

export interface BatchFailure {
  id: string;
  error: string;
}

export interface BatchOutcome {
  total: number;
  succeeded: string[];
  failed: BatchFailure[];
}

/** Alterna um id na seleção, devolvendo um novo conjunto. */
export function toggleId(selection: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(selection);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/**
 * Seleção com Shift: marca o intervalo entre a âncora e o alvo na ordem visível.
 * Sem âncora (ou âncora fora da lista), marca só o alvo.
 */
export function selectRange(
  orderedIds: readonly string[],
  anchor: string | null,
  target: string,
  current: ReadonlySet<string>,
): Set<string> {
  const next = new Set(current);
  const from = anchor ? orderedIds.indexOf(anchor) : -1;
  const to = orderedIds.indexOf(target);
  if (to < 0) return next;
  if (from < 0) { next.add(target); return next; }
  const [start, end] = from <= to ? [from, to] : [to, from];
  for (let i = start; i <= end; i += 1) {
    const id = orderedIds[i];
    if (id) next.add(id);
  }
  return next;
}

/** Remove da seleção ids que não existem mais (itens excluídos, filtro novo etc.). */
export function pruneSelection(selection: ReadonlySet<string>, validIds: Iterable<string>): Set<string> {
  const valid = validIds instanceof Set ? (validIds as Set<string>) : new Set(validIds);
  const next = new Set<string>();
  for (const id of selection) if (valid.has(id)) next.add(id);
  return next;
}

/** Executa a ação para cada id, isolando falhas: uma exceção não interrompe as demais. */
export async function runBatch(ids: readonly string[], action: (id: string) => Promise<void>): Promise<BatchOutcome> {
  const succeeded: string[] = [];
  const failed: BatchFailure[] = [];
  for (const id of ids) {
    try {
      await action(id);
      succeeded.push(id);
    } catch (err) {
      failed.push({ id, error: err instanceof Error ? err.message : 'Falha desconhecida' });
    }
  }
  return { total: ids.length, succeeded, failed };
}

export function isBatchComplete(outcome: BatchOutcome): boolean {
  return outcome.total > 0 && outcome.failed.length === 0 && outcome.succeeded.length === outcome.total;
}

/** Frase honesta sobre o resultado: separa sucesso total, parcial e falha completa. */
export function describeBatchOutcome(
  outcome: BatchOutcome,
  verb: string,
  participle: string,
  singular: string,
  plural: string,
): string {
  const ok = outcome.succeeded.length;
  const bad = outcome.failed.length;
  const noun = (n: number) => (n === 1 ? singular : plural);
  if (outcome.total === 0) return `Nenhum item selecionado para ${verb}.`;
  if (bad === 0) return `${ok} ${noun(ok)} ${participle}.`;
  if (ok === 0) return `Nada foi alterado: ${bad} ${noun(bad)} falharam ao ${verb}.`;
  return `Parcial: ${ok} de ${outcome.total} ${plural} ${participle}; ${bad} falharam e continuam como estavam.`;
}

/** Nome de arquivo seguro para exportações de seleção. */
export function batchFileName(prefix: string, extension: string, now: Date = new Date()): string {
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return `orbe-${prefix}-${date}.${extension}`;
}

/** Converte anotações selecionadas em um único Markdown legível e reimportável como texto. */
export function notesToMarkdown(notes: Array<{ title: string; content: string; tags: string[]; category: string; updatedAt?: string }>): string {
  const parts = notes.map((note) => {
    const meta = [`Categoria: ${note.category}`, note.tags.length ? `Tags: ${note.tags.map((t) => `#${t}`).join(' ')}` : '', note.updatedAt ? `Atualizada: ${note.updatedAt.slice(0, 10)}` : '']
      .filter(Boolean).join(' · ');
    return `# ${note.title}\n\n_${meta}_\n\n${note.content.trim() || '_(sem conteúdo)_'}\n`;
  });
  return `${parts.join('\n---\n\n')}\n`;
}

export interface SelectedLibraryExport {
  filenameJson: string;
  filenameMarkdown: string;
  json: string;
  markdown: string;
  count: number;
}

/** Exporta itens da biblioteca selecionados em JSON e Markdown, sem incluir bytes de arquivos. */
export function exportSelectedLibrary(
  items: Array<{ id: string; title: string; kind: string; url: string; note: string; description: string; folder: string; tags: string[]; fileName?: string }>,
  now: Date = new Date(),
): SelectedLibraryExport {
  const json = JSON.stringify({ kind: 'central-rotina-library', version: 1, exportedAt: now.toISOString(), items }, null, 2);
  const lines = items.map((item) => {
    const meta = [item.kind, item.folder ? `pasta: ${item.folder}` : '', item.tags.length ? item.tags.map((t) => `#${t}`).join(' ') : ''].filter(Boolean).join(' · ');
    const body = [item.description, item.url, item.note].filter(Boolean).join('\n\n');
    return `## ${item.title}\n\n_${meta}_\n\n${body || '_(sem descrição)_'}\n`;
  });
  return {
    filenameJson: batchFileName('biblioteca-selecionada', 'json', now),
    filenameMarkdown: batchFileName('biblioteca-selecionada', 'md', now),
    json,
    markdown: `${lines.join('\n')}\n`,
    count: items.length,
  };
}

export interface SelectedTasksExport {
  filename: string;
  json: string;
  count: number;
  missing: number;
}

/**
 * Exporta só as tarefas selecionadas no mesmo envelope `central-rotina` da
 * exportação completa, para poderem ser reimportadas sem tratamento especial.
 */
export async function exportSelectedTasks(
  tasks: Array<{ id: string; title: string; dueDate: string | null }>,
  now: Date = new Date(),
): Promise<SelectedTasksExport> {
  const data = await buildExportData({ scope: 'tasks' });
  const rows = (data.tasks ?? []) as Array<{ ref?: string; title?: string; dueDate?: string | null }>;
  const wantedIds = new Set(tasks.map((task) => task.id));
  const wantedKeys = new Set(tasks.map((task) => taskKey(task.title, task.dueDate)));
  const byId = new Map(rows.map((row) => [String(row.ref ?? ''), row]));
  const picked: unknown[] = [];
  const usedRefs = new Set<string>();
  for (const task of tasks) {
    const row = byId.get(task.id);
    if (row) { picked.push(row); usedRefs.add(task.id); }
  }
  // Fallback por chave (título + prazo) se o id não bater com o `ref` exportado.
  for (const row of rows) {
    const ref = String(row.ref ?? '');
    if (usedRefs.has(ref)) continue;
    if (wantedKeys.has(taskKey(String(row.title ?? ''), row.dueDate ?? null))) picked.push(row);
  }
  const envelope = buildEnvelope({ tasks: picked }, 'tasks', now);
  return {
    filename: batchFileName('tarefas-selecionadas', 'json', now),
    json: JSON.stringify(envelope, null, 2),
    count: picked.length,
    missing: Math.max(0, tasks.length - picked.length),
  };
}
