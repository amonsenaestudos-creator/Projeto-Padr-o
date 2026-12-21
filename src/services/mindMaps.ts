import { db } from '@/database/database';
import { nowIso } from '@/utils/date';
import {
  MIND_MAP_REF_TYPES,
  newMindMap,
  normalizeMindMap,
  type MindMap,
  type MindMapRefType,
} from './mindMap';

/**
 * Persistência dos mapas mentais.
 *
 * Cada mapa é uma linha em `mind_maps`; nós e fios viajam em JSON versionado na
 * coluna `data`. A tabela entra no backup completo automaticamente (é uma das
 * `BACKUP_TABLES`) e não altera nenhuma tabela existente.
 */

type MindMapRow = {
  id: string;
  name: string;
  description: string;
  data: string;
  created_at: string;
  updated_at: string;
};

function rowToMap(row: MindMapRow): MindMap | null {
  let parsed: unknown = {};
  try {
    parsed = JSON.parse(row.data || '{}');
  } catch {
    parsed = {};
  }
  const payload = (parsed && typeof parsed === 'object' ? parsed : {}) as { nodes?: unknown; edges?: unknown };
  return normalizeMindMap({
    id: row.id,
    name: row.name,
    description: row.description,
    nodes: payload.nodes,
    edges: payload.edges,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

export async function listMindMaps(): Promise<MindMap[]> {
  const rows = await db.query<MindMapRow>('SELECT * FROM mind_maps ORDER BY updated_at DESC');
  return rows.map(rowToMap).filter((map): map is MindMap => map !== null);
}

export async function getMindMap(id: string): Promise<MindMap | null> {
  const rows = await db.query<MindMapRow>('SELECT * FROM mind_maps WHERE id = ? LIMIT 1', [id]);
  return rows[0] ? rowToMap(rows[0]) : null;
}

export async function createMindMap(name: string, centralIdea?: string): Promise<MindMap> {
  const map = newMindMap(name, centralIdea);
  await saveMindMap(map);
  return map;
}

export async function saveMindMap(input: MindMap): Promise<MindMap> {
  const map = normalizeMindMap(input);
  if (!map) throw new Error('Mapa mental inválido.');
  const stamp = nowIso();
  map.updatedAt = stamp;
  const data = JSON.stringify({ version: 1, nodes: map.nodes, edges: map.edges });
  await db.run(
    `INSERT INTO mind_maps (id, name, description, data, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description, data = excluded.data, updated_at = excluded.updated_at`,
    [map.id, map.name, map.description, data, map.createdAt, stamp],
  );
  return map;
}

export async function deleteMindMap(id: string): Promise<void> {
  await db.run('DELETE FROM mind_maps WHERE id = ?', [id]);
}

export interface RefCandidate { id: string; label: string }

/** Candidatos para vincular um nó a um registro real do ORBE (lido do banco local). */
export async function loadRefCandidates(type: MindMapRefType): Promise<RefCandidate[]> {
  if (!MIND_MAP_REF_TYPES.includes(type)) return [];
  try {
    switch (type) {
      case 'note': {
        const { listNotes } = await import('./notes');
        return (await listNotes()).map((note) => ({ id: note.id, label: note.title }));
      }
      case 'task': {
        const { listTasks } = await import('./tasks');
        return (await listTasks()).filter((task) => task.status !== 'cancelled').map((task) => ({ id: task.id, label: task.title }));
      }
      case 'project': {
        const { listProjects } = await import('./projects');
        return (await listProjects()).map((project) => ({ id: project.id, label: project.name }));
      }
      case 'subject': {
        const { listSubjects } = await import('./academics');
        return (await listSubjects()).map((subject) => ({ id: subject.id, label: subject.name }));
      }
      case 'assignment': {
        const { listAssignments } = await import('./assignments');
        return (await listAssignments()).map((item) => ({ id: item.id, label: item.title }));
      }
      case 'event': {
        const { listEvents } = await import('./events');
        const year = new Date().getFullYear();
        const events = await listEvents(`${year - 1}-01-01`, `${year + 1}-12-31`);
        return events.map((event) => ({ id: event.id, label: `${event.title} · ${event.startDate.split('-').reverse().join('/')}` }));
      }
      case 'habit': {
        const { listHabits } = await import('./habits');
        return (await listHabits()).map((habit) => ({ id: habit.id, label: habit.name }));
      }
      case 'library': {
        const { listLibrary } = await import('./library');
        return (await listLibrary()).map((item) => ({ id: item.id, label: item.title }));
      }
      default:
        return [];
    }
  } catch {
    return [];
  }
}
