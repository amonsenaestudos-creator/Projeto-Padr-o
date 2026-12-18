import { useEffect, useMemo, useState } from 'react';
import { Clock, History, Trash2 } from 'lucide-react';
import { clearActivity, listActivity } from '@/services/history';
import type { ActivityLogEntry } from '@/types';
import { cn } from '@/utils/date';

const ENTITY_LABEL: Record<string, string> = {
  task: 'Tarefas', project: 'Projetos', inbox: 'Caixa de entrada', block: 'Bloqueios fixos', event: 'Agenda',
  note: 'Anotações', routine: 'Rotinas', habit: 'Hábitos', workout: 'Treinos', subject: 'Disciplinas',
  assignment: 'Trabalhos', review: 'Revisões', system: 'Sistema',
};

const ACTION_LABEL: Record<string, string> = {
  created: 'Criado', updated: 'Atualizado', deleted: 'Excluído', completed: 'Concluído', reopened: 'Reaberto',
  postponed: 'Adiado', converted: 'Convertido', daily: 'Revisão diária', weekly: 'Revisão semanal',
};

export function HistoryPage() {
  const [entries, setEntries] = useState<ActivityLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const load = async () => {
    setLoading(true);
    try { setEntries(await listActivity(300)); }
    finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, []);

  const entities = useMemo(() => [...new Set(entries.map((e) => e.entity))], [entries]);
  const visible = useMemo(() => entries.filter((e) => filter === 'all' || e.entity === filter), [entries, filter]);
  const grouped = useMemo(() => {
    const map = new Map<string, ActivityLogEntry[]>();
    for (const e of visible) {
      const day = e.createdAt.slice(0, 10);
      map.set(day, [...(map.get(day) ?? []), e]);
    }
    return [...map.entries()];
  }, [visible]);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="section-title">Histórico</p>
          <h1 className="page-title mt-2">O que mudou</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
            Registro das ações importantes: tarefas criadas, concluídas ou adiadas, projetos, revisões e conversões da caixa de entrada. Ajuda a entender seu padrão real de organização.
          </p>
        </div>
        {confirmClear ? (
          <div className="flex gap-2">
            <button className="btn-danger" onClick={() => void clearActivity().then(load).finally(() => setConfirmClear(false))}><Trash2 className="h-4 w-4" aria-hidden="true" /> Confirmar limpeza</button>
            <button className="btn-secondary" onClick={() => setConfirmClear(false)}>Cancelar</button>
          </div>
        ) : (
          <button className="btn-secondary shrink-0" onClick={() => setConfirmClear(true)} disabled={entries.length === 0}><Trash2 className="h-4 w-4" aria-hidden="true" /> Limpar histórico</button>
        )}
      </header>

      {entities.length > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar histórico por área">
          <button className={cn('chip', filter === 'all' && 'chip-active')} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>Tudo ({entries.length})</button>
          {entities.map((entity) => (
            <button key={entity} className={cn('chip', filter === entity && 'chip-active')} aria-pressed={filter === entity} onClick={() => setFilter(entity)}>
              {ENTITY_LABEL[entity] ?? entity} ({entries.filter((e) => e.entity === entity).length})
            </button>
          ))}
        </div>
      )}

      {loading && <p className="text-sm text-[var(--text-muted)]">Carregando histórico…</p>}

      {!loading && entries.length === 0 && (
        <div className="empty-state">
          <History className="h-5 w-5" aria-hidden="true" />
          <p className="font-medium text-[var(--text)]">Nada registrado ainda</p>
          <p className="max-w-md text-sm text-[var(--text-muted)]">Conforme você usar o aplicativo, as ações importantes aparecem aqui automaticamente.</p>
        </div>
      )}

      {!loading && entries.length > 0 && visible.length === 0 && (
        <p className="text-sm text-[var(--text-muted)]">Nenhum registro nesta área.</p>
      )}

      <div className="space-y-6">
        {grouped.map(([day, dayEntries]) => (
          <section key={day}>
            <h2 className="section-title">{formatDay(day)}</h2>
            <ol className="mt-2 space-y-2">
              {dayEntries.map((e) => (
                <li key={e.id} className="card-flat flex items-start gap-3 p-3.5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--bg-muted)] text-[var(--text-muted)]">
                    <Clock className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm">{e.summary}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                      <span className="badge badge-neutral">{ENTITY_LABEL[e.entity] ?? e.entity}</span>
                      {ACTION_LABEL[e.action] && <span>{ACTION_LABEL[e.action]}</span>}
                      <span className="tabular">{new Date(e.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}

function formatDay(iso: string): string {
  const date = new Date(iso + 'T00:00:00');
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  if (iso === todayIso) return 'Hoje';
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  const yIso = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  if (iso === yIso) return 'Ontem';
  return new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }).format(date);
}
