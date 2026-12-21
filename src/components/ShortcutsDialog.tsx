import { Modal } from '@/components/ui';
import { SHORTCUT_GROUPS, shortcutsByGroup } from '@/services/shortcuts';

/** Diálogo “Atalhos de teclado” (tecla ? ou paleta de comandos). */
export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Atalhos de teclado"
      description="Pensados para o computador: menos cliques, mais tempo para organizar com calma. No celular, tudo continua acessível pelos botões."
      wide
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SHORTCUT_GROUPS.map((group) => (
          <section key={group} aria-label={`Atalhos: ${group}`}>
            <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">{group}</h3>
            <ul className="mt-2 space-y-2">
              {shortcutsByGroup(group).map((item) => (
                <li key={`${group}:${item.label}`} className="flex items-start justify-between gap-3 text-[12.5px] leading-5">
                  <span className="min-w-0 flex-1 text-[var(--text-muted)]">{item.label}</span>
                  <span className="flex shrink-0 flex-wrap justify-end gap-1">
                    {item.keys.map((key, index) => (
                      <kbd
                        key={`${key}:${index}`}
                        className="rounded-md border border-[var(--border)] bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--text)]"
                      >
                        {key}
                      </kbd>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-4 rounded-[12px] border border-dashed border-[var(--border)] px-3 py-2.5 text-[11.5px] leading-5 text-[var(--text-muted)]">
        Na paleta (<kbd className="rounded border border-[var(--border)] px-1 text-[10px]">Ctrl</kbd>+<kbd className="rounded border border-[var(--border)] px-1 text-[10px]">K</kbd>), comece com{' '}
        <code className="md-inline-code">&gt;</code> para rodar comandos como “modo foco”, “terminal retrô” ou “atalhos”.
        O modo foco esconde a barra lateral e deixa o conteúdo respirar; pressione <kbd className="rounded border border-[var(--border)] px-1 text-[10px]">F</kbd> de novo para voltar.
      </p>
    </Modal>
  );
}
