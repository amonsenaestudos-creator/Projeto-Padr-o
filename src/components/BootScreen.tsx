import { BrandLogo } from '@/components/ui';

const STEPS = ['Banco local', 'Preferências', 'Seus dados'] as const;
const STATUS = [
  'Abrindo o banco local deste aparelho.',
  'Lendo suas preferências e o tema salvo.',
  'Carregando tarefas, projetos e capturas.',
  'Montando o seu dia.',
] as const;

/**
 * Tela de abertura.
 *
 * Sem barra de progresso inventada: cada etapa aparece concluída quando o
 * passo real terminou. O esqueleto abaixo tem o formato do painel, então a
 * troca para o conteúdo não parece um salto.
 */
export function BootScreen({ stage = 0, slow = false }: { stage?: number; slow?: boolean }) {
  const current = Math.max(0, Math.min(STATUS.length - 1, stage));
  const today = new Date();
  const dateLine = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(today);

  return (
    <main className="boot-screen">
      <div className="boot-inner">
        <BrandLogo size="md" subtitle="Organização pessoal" />

        <div className="boot-heading">
          <p className="dash-overline mt-7">{dateLine}</p>
          <h1 className="boot-title">Abrindo o seu dia</h1>
          <p className="boot-status" role="status" aria-live="polite">{STATUS[current]}</p>
        </div>

        <div
          className="boot-progress"
          role="progressbar"
          aria-label="Etapa da abertura"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={current + 1}
        >
          <span style={{ width: `${((current + 1) / STEPS.length) * 100}%` }} />
        </div>
        <p className="boot-progress-label">Etapa {current + 1} de {STEPS.length} · só mostra o que já carregou</p>

        <ol className="boot-steps" aria-label="Etapas de abertura">
          {STEPS.map((step, index) => {
            const state = index < current ? 'done' : index === current ? 'active' : 'idle';
            return (
              <li key={step} className="boot-step" data-state={state}>
                <span className="boot-step-mark" aria-hidden="true">
                  {state === 'done' && (
                    <svg viewBox="0 0 12 12" width="9" height="9" fill="none">
                      <path d="M2.2 6.3 4.8 8.8 9.8 3.4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
                <span className="flex-1">{step}</span>
                <span className="text-[10.5px] uppercase tracking-[0.1em] text-[var(--text-soft)]">
                  {state === 'done' ? 'pronto' : state === 'active' ? 'agora' : ''}
                </span>
              </li>
            );
          })}
        </ol>

        <div className="boot-skeleton" aria-hidden="true">
          <div className="boot-skel-line" style={{ width: '58%' }} />
          <div className="boot-skel-line" style={{ width: '34%' }} />
          <div className="boot-skel-block" />
          <div className="boot-skel-line" style={{ width: '72%' }} />
        </div>

        {slow && (
          <div className="mt-6 border-t border-[var(--border)] pt-4">
            <p className="text-[13px] font-medium">Está demorando mais que o normal</p>
            <p className="mt-1 text-[12.5px] leading-5 text-[var(--text-muted)]">
              O armazenamento local pode estar lento neste navegador. Seus dados não foram apagados.
            </p>
            <button type="button" className="btn-secondary mt-3" onClick={() => window.location.reload()}>
              Recarregar a página
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
