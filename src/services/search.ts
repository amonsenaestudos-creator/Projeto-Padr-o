import type {
  AssignmentWithSteps, EventItem, HabitWithLogs, Note, ProjectWithDetails, RoutineWithActivities, SubjectWithData, TaskWithSubtasks,
} from '@/types';
import {
  catLabel, LEISURE_KIND_PT, TRACK_STATUS_PT,
  type FinanceTx, type JournalEntry, type LearningTrack, type LeisureItem, type Skill,
} from '@/services/life';
import { LIBRARY_KIND_PT, type LibraryItem } from '@/services/library';

export interface SearchSources {
  tasks: TaskWithSubtasks[];
  notes: Note[];
  events: EventItem[];
  assignments: AssignmentWithSteps[];
  subjects: SubjectWithData[];
  habits: HabitWithLogs[];
  projects: ProjectWithDetails[];
  routines: RoutineWithActivities[];
  finance?: FinanceTx[];
  tracks?: LearningTrack[];
  skills?: Skill[];
  leisure?: LeisureItem[];
  journal?: JournalEntry[];
  /** Itens da Biblioteca: links, anotações, arquivos, PDFs e imagens. */
  library?: LibraryItem[];
}

export type SearchGroup = 'Tarefas' | 'Anotações' | 'Biblioteca' | 'Compromissos' | 'Trabalhos' | 'Disciplinas' | 'Hábitos' | 'Projetos' | 'Rotinas' | 'Finanças' | 'Desenvolvimento' | 'Lazer' | 'Diário';

export interface SearchResult {
  group: SearchGroup;
  id: string;
  title: string;
  subtitle: string;
  to: string;
}

export function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** Busca global textual em todos os módulos. Junta tokens (E lógico) e ignora acentos/maiúsculas. */
export function globalSearch(query: string, sources: SearchSources, limitPerGroup = 5): SearchResult[] {
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];
  const matches = (text: string) => {
    const hay = normalizeSearch(text);
    return terms.every((t) => hay.includes(t));
  };
  const results: SearchResult[] = [];
  const push = (group: SearchResult['group'], id: string, title: string, subtitle: string, to: string, haystack: string, max = limitPerGroup) => {
    if (results.filter((r) => r.group === group).length >= max) return;
    if (matches(haystack)) results.push({ group, id, title, subtitle, to });
  };

  for (const t of sources.tasks) push('Tarefas', t.id, t.title, [t.dueDate ? `prazo ${t.dueDate.split('-').reverse().join('/')}` : 'sem prazo', t.status].filter(Boolean).join(' • '), '/tarefas', `${t.title} ${t.description}`);
  for (const n of sources.notes) {
    const tags = n.tags.length > 0 ? ` • ${n.tags.map((tag) => `#${tag}`).join(' ')}` : '';
    push('Anotações', n.id, n.title, `${n.content.replace(/\s+/g, ' ').slice(0, 90) || 'Anotação'}${tags}`.slice(0, 160), '/anotacoes', `${n.title} ${n.content} ${n.tags.join(' ')} anotacao nota`);
  }
  for (const item of sources.library ?? []) {
    const kindLabel = LIBRARY_KIND_PT[item.kind];
    const meta = [
      kindLabel,
      item.folder ? `pasta ${item.folder}` : '',
      item.fileName ? `arquivo ${item.fileName}` : '',
      item.tags.length > 0 ? item.tags.map((tag) => `#${tag}`).join(' ') : '',
    ].filter(Boolean).join(' • ');
    const summary = item.description || item.note.replace(/\s+/g, ' ').slice(0, 70);
    push(
      'Biblioteca', item.id, item.title,
      `${meta}${summary ? ` — ${summary.slice(0, 80)}` : ''}`.slice(0, 180),
      '/biblioteca',
      `${item.title} ${kindLabel} ${item.description} ${item.note} ${item.url} ${item.folder} ${item.tags.join(' ')} ${item.fileName ?? ''} ${item.fileType ?? ''}`,
    );
  }
  for (const e of sources.events) push('Compromissos', e.id, e.title, `${e.startDate.split('-').reverse().join('/')}${e.startTime ? ` ${e.startTime.slice(0, 5)}` : ''}${e.location ? ` • ${e.location}` : ''}`, '/agenda', `${e.title} ${e.description} ${e.location}`);
  const subjectName = (id: string | null) => sources.subjects.find((s) => s.id === id)?.name ?? '';
  for (const a of sources.assignments) push('Trabalhos', a.id, a.title, [a.dueDate ? `entrega ${a.dueDate.split('-').reverse().join('/')}` : 'sem prazo', subjectName(a.subjectId)].filter(Boolean).join(' • '), '/trabalhos', `${a.title} ${a.description} ${a.notes} ${subjectName(a.subjectId)}`);
  for (const s of sources.subjects) push('Disciplinas', s.id, s.name, [s.teacherName, `${s.grades.length} nota(s)`].filter(Boolean).join(' • '), '/estudos', `${s.name} ${s.teacherName} ${s.description}`);
  for (const h of sources.habits) push('Hábitos', h.id, h.name, `${h.frequency === 'daily' ? 'diário' : 'semanal'}${h.active ? '' : ' • pausado'}`, '/habitos', `${h.name} ${h.category}`);
  for (const p of sources.projects) push('Projetos', p.id, p.name, [p.status === 'active' ? 'ativo' : p.status === 'paused' ? 'pausado' : 'concluído', p.objective].filter(Boolean).join(' • '), '/projetos', `${p.name} ${p.description} ${p.objective} ${p.notes.map((n) => n.content).join(' ')} ${p.steps.map((s) => s.title).join(' ')}`);
  for (const r of sources.routines) push('Rotinas', r.id, r.title, r.activities.map((a) => a.title).join(', ') || r.description || 'Rotina', '/planejamento', `${r.title} ${r.description} ${r.activities.map((a) => `${a.title} ${a.notes}`).join(' ')}`);
  const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  for (const f of sources.finance ?? []) push('Finanças', f.id, f.description || catLabel(f.category), `${f.type === 'income' ? 'Receita' : 'Gasto'} • ${brl(f.amount)} • ${f.date.split('-').reverse().join('/')}`, '/financas', `${f.description} ${catLabel(f.category)} ${f.category} ${f.notes} ${f.method} ${f.type === 'income' ? 'receita entrada' : 'gasto despesa'} ${f.date}`);
  for (const t of sources.tracks ?? []) push('Desenvolvimento', t.id, t.title, `${t.area} • ${TRACK_STATUS_PT[t.status]} • ${t.steps.filter((s) => s.completed).length}/${t.steps.length} etapas`, '/desenvolvimento', `${t.title} ${t.area} ${t.notes} ${t.steps.map((s) => s.title).join(' ')} trilha`);
  for (const s of sources.skills ?? []) push('Desenvolvimento', s.id, s.name, `Habilidade • nível ${s.level}/5`, '/desenvolvimento', `${s.name} ${s.notes} habilidade`);
  for (const l of sources.leisure ?? []) push('Lazer', l.id, l.title, `${LEISURE_KIND_PT[l.kind]}${l.notes ? ` • ${l.notes.slice(0, 60)}` : ''}`, '/lazer', `${l.title} ${LEISURE_KIND_PT[l.kind]} ${l.notes} ${l.link} ${l.status === 'done' ? 'feito' : l.status === 'doing' ? 'fazendo' : 'quero fazer'}`);
  for (const j of sources.journal ?? []) push('Diário', j.id, j.content.slice(0, 60) || `Diário de ${j.date}`, `${j.date.split('-').reverse().join('/')} • ${j.mood} • energia ${j.energy}/5`, '/diario', `${j.content} ${j.mood} diario`);

  return results;
}
