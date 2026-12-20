import { listTasks } from './tasks';
import { listProjects } from './projects';
import { listSubjects } from './academics';
import { listAssignments } from './assignments';
import { listEvents } from './events';
import { listLeisure } from './life';
import { listNotes } from './notes';
import { formatDateBR, todayISO } from '@/utils/date';
import type { LibraryLinkTarget } from './library';

export interface LinkCandidate {
  id: string;
  label: string;
}

/**
 * Carrega os candidatos para vincular um item da biblioteca ou uma anotação
 * a outra entidade. Lê só o banco local e devolve rótulos legíveis.
 */
export async function loadLinkCandidates(target: LibraryLinkTarget): Promise<LinkCandidate[]> {
  if (target === 'task') return (await listTasks()).map((task) => ({ id: task.id, label: task.title }));
  if (target === 'project') return (await listProjects()).map((project) => ({ id: project.id, label: project.name }));
  if (target === 'subject') return (await listSubjects()).map((subject) => ({ id: subject.id, label: subject.name }));
  if (target === 'assignment') return (await listAssignments()).map((item) => ({ id: item.id, label: item.title }));
  if (target === 'leisure') return (await listLeisure()).map((item) => ({ id: item.id, label: item.title }));
  if (target === 'note') return (await listNotes()).map((note) => ({ id: note.id, label: note.title }));
  const today = todayISO();
  const year = Number(today.slice(0, 4));
  return (await listEvents(`${year - 1}-01-01`, `${year + 1}-12-31`)).map((event) => ({
    id: event.id,
    label: `${event.title} · ${formatDateBR(event.startDate)}`,
  }));
}
