import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, FileText, Link2, Plus, X } from 'lucide-react';
import {
  LINKS_CHANGED_EVENT, LINK_TARGET_PT, addLink, linksForTarget, listLibrary, listLinks, removeLink,
  type ItemLink, type LibraryItem, type LibraryLinkTarget,
} from '@/services/library';
import { loadLinkCandidates, type LinkCandidate } from '@/services/links';
import { listNotes } from '@/services/notes';
import type { Note } from '@/types';

const RELATION_TARGETS: LibraryLinkTarget[] = ['project', 'subject', 'assignment', 'task', 'event', 'leisure'];

/**
 * Vínculos de uma anotação com o resto do ORBE (projetos, disciplinas,
 * trabalhos, tarefas, compromissos e lazer). A relação é a mesma registrada em
 * `item_links`, então aparece também do outro lado (ver `LinkedKnowledge`).
 */
export function NoteRelations({ noteId }: { noteId: string }) {
  const [links, setLinks] = useState<ItemLink[]>([]);
  const [targetType, setTargetType] = useState<LibraryLinkTarget>('project');
  const [candidates, setCandidates] = useState<LinkCandidate[]>([]);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    void listLinks(noteId, 'note').then(setLinks).catch(() => setLinks([]));
  }, [noteId]);

  useEffect(() => {
    reload();
    const onChange = () => reload();
    window.addEventListener(LINKS_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(LINKS_CHANGED_EVENT, onChange);
  }, [reload]);

  useEffect(() => {
    let alive = true;
    setQuery('');
    void loadLinkCandidates(targetType).then((list) => { if (alive) setCandidates(list); }).catch(() => { if (alive) setCandidates([]); });
    return () => { alive = false; };
  }, [targetType]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    const linked = new Set(links.map((link) => `${link.targetType}:${link.targetId}`));
    return candidates
      .filter((candidate) => !linked.has(`${targetType}:${candidate.id}`))
      .filter((candidate) => !term || candidate.label.toLowerCase().includes(term))
      .slice(0, 8);
  }, [candidates, query, links, targetType]);

  const link = async (candidate: LinkCandidate) => {
    setBusy(true);
    setError(null);
    try {
      await addLink({ itemId: noteId, itemType: 'note', targetType, targetId: candidate.id, targetLabel: candidate.label });
      reload();
      setQuery('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível vincular.');
    } finally {
      setBusy(false);
    }
  };

  const unlink = async (id: string) => {
    setBusy(true);
    try { await removeLink(id); reload(); } finally { setBusy(false); }
  };

  return (
    <section className="mt-5 border-t border-[var(--border)] pt-4" aria-label="Relações da anotação">
      <div className="flex items-center gap-1.5">
        <Link2 className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
        <h3 className="text-sm font-semibold">Relações</h3>
      </div>
      <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
        Conecte esta anotação a um projeto, disciplina ou tarefa. Ela também aparece no outro lado, sem duplicar nada.
      </p>

      {links.length > 0 ? (
        <ul className="mt-2.5 flex flex-wrap gap-1.5">
          {links.map((item) => (
            <li key={item.id} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-muted)] py-1 pl-2.5 pr-1 text-xs">
              <span className="text-[var(--text-muted)]">{LINK_TARGET_PT[item.targetType]}:</span>
              <span className="max-w-[220px] truncate font-medium">{item.targetLabel}</span>
              <button
                type="button"
                className="icon-btn !h-6 !w-6 border-0 bg-transparent"
                onClick={() => void unlink(item.id)}
                disabled={busy}
                aria-label={`Desvincular ${item.targetLabel}`}
                title="Desvincular"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-[var(--text-soft)]">Nenhuma relação ainda.</p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <select
          className="input !w-auto !min-h-9 !py-1.5 text-xs"
          value={targetType}
          onChange={(e) => setTargetType(e.target.value as LibraryLinkTarget)}
          aria-label="Tipo de relação"
        >
          {RELATION_TARGETS.map((target) => <option key={target} value={target}>{LINK_TARGET_PT[target]}</option>)}
        </select>
        <input
          className="input !min-h-9 flex-1 !py-1.5 text-xs"
          placeholder={`Buscar ${LINK_TARGET_PT[targetType].toLowerCase()}…`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Buscar entidade para relacionar"
        />
      </div>
      {visible.length > 0 && (
        <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto">
          {visible.map((candidate) => (
            <li key={candidate.id}>
              <button
                type="button"
                className="flex w-full items-center gap-1.5 truncate rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-left text-xs hover:border-[var(--border-strong)] disabled:opacity-60"
                onClick={() => void link(candidate)}
                disabled={busy}
              >
                <Plus className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                <span className="truncate">{candidate.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-2 text-xs text-[var(--danger)]" role="alert">{error}</p>}
    </section>
  );
}

/**
 * Lado reverso das relações: mostra as anotações e os itens da Biblioteca
 * ligados a uma entidade (projeto, disciplina, tarefa…). Atualiza sozinho
 * quando um vínculo muda em outra tela.
 */
export function LinkedKnowledge({ targetType, targetId }: { targetType: LibraryLinkTarget; targetId: string }) {
  const [links, setLinks] = useState<ItemLink[] | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [library, setLibrary] = useState<LibraryItem[]>([]);

  const reload = useCallback(() => {
    void Promise.all([linksForTarget(targetType, targetId), listNotes(), listLibrary()])
      .then(([linkList, noteList, libraryList]) => { setLinks(linkList); setNotes(noteList); setLibrary(libraryList); })
      .catch(() => setLinks([]));
  }, [targetType, targetId]);

  useEffect(() => {
    reload();
    window.addEventListener(LINKS_CHANGED_EVENT, reload);
    return () => window.removeEventListener(LINKS_CHANGED_EVENT, reload);
  }, [reload]);

  const linkedNotes = (links ?? []).flatMap((link) => {
    if (link.itemType !== 'note') return [];
    const note = notes.find((n) => n.id === link.itemId);
    return note ? [note] : [];
  });
  const linkedLibrary = (links ?? []).flatMap((link) => {
    if (link.itemType !== 'library') return [];
    const item = library.find((entry) => entry.id === link.itemId);
    return item ? [item] : [];
  });

  return (
    <section aria-label="Conhecimento vinculado">
      <p className="section-title">Conhecimento vinculado</p>
      {links === null ? (
        <p className="mt-1.5 text-xs text-[var(--text-muted)]">Carregando vínculos…</p>
      ) : linkedNotes.length === 0 && linkedLibrary.length === 0 ? (
        <p className="mt-1.5 text-sm text-[var(--text-muted)]">
          Nenhuma anotação ou material vinculado ainda. Em Anotações ou na Biblioteca, relacione um item a este registro.
        </p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {linkedNotes.map((note) => (
            <li key={`note:${note.id}`}>
              <Link
                to={`/anotacoes?note=${encodeURIComponent(note.id)}`}
                className="card-flat flex items-start gap-2 p-2.5 text-sm transition-colors hover:border-[var(--border-strong)]"
              >
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{note.title}</span>
                  <span className="block truncate text-xs text-[var(--text-muted)]">{note.content.slice(0, 100) || 'Anotação'}</span>
                </span>
              </Link>
            </li>
          ))}
          {linkedLibrary.map((item) => (
            <li key={`library:${item.id}`}>
              <Link
                to={`/biblioteca?item=${encodeURIComponent(item.id)}`}
                className="card-flat flex items-start gap-2 p-2.5 text-sm transition-colors hover:border-[var(--border-strong)]"
              >
                <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{item.title}</span>
                  <span className="block truncate text-xs text-[var(--text-muted)]">
                    Biblioteca · {item.kind === 'note' ? 'Anotação' : item.kind === 'link' ? 'Link' : item.kind === 'image' ? 'Imagem' : item.kind === 'pdf' ? 'PDF' : 'Arquivo'}
                    {item.folder ? ` · ${item.folder}` : ''}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
