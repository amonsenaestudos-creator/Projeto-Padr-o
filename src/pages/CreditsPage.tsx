import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Check, CircleHelp, Heart, Lock, MoonStar, ShieldCheck, Sparkles, Terminal } from 'lucide-react';
import { BrandMark, PageHeader } from '@/components/ui';
import { SeasonalMascot } from '@/components/SeasonalMascot';
import { loadAchievementStats, evaluateAchievements, type Achievement } from '@/services/achievements';
import { hasFound1400 } from '@/services/retroTerminal';
import { cn } from '@/utils/date';

const TECH = [
  'React 18 + TypeScript', 'Vite 6', 'Tailwind CSS', 'Zustand', 'sql.js + IndexedDB',
  'lucide-react', 'Capacitor (Android)', 'Vitest + Testing Library',
];

export function CreditsPage() {
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [foundSecret, setFoundSecret] = useState(false);
  const [found1400, setFound1400] = useState(() => hasFound1400());

  useEffect(() => {
    const onSecret = () => setFound1400(hasFound1400());
    window.addEventListener('orbe:secret', onSecret);
    return () => window.removeEventListener('orbe:secret', onSecret);
  }, []);

  useEffect(() => {
    let alive = true;
    void loadAchievementStats()
      .then((stats) => { if (alive) setAchievements(evaluateAchievements(stats)); })
      .catch(() => { if (alive) setAchievements([]); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const visible = achievements.filter((item) => !item.secret || item.unlocked);
  const unlocked = achievements.filter((item) => item.unlocked).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sobre"
        title="Créditos"
        description="Quem fez, com o que foi feito e o que o app promete (e não promete). Conquistas são só um registro discreto do que você já construiu."
      />

      <section className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)]">
          <BrandMark size="md" />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">ORBE <span className="text-[12px] font-normal text-[var(--text-muted)]">Sua vida, conectada.</span></h2>
          <p className="mt-1 text-[13px] leading-5 text-[var(--text-muted)]">
            Ambiente pessoal offline-first que conecta planejamento, execução, conhecimento e memória. Feito para uso diário, com cuidado para TDAH: uma coisa de cada vez, sem cobrança e sem números inventados.
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-[11.5px] text-[var(--text-soft)]">
            <span className="inline-flex items-center gap-1"><Heart className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" /> Feito para uso pessoal</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5 text-[var(--ok)]" aria-hidden="true" /> Sem anúncios, sem telemetria</span>
            <span aria-hidden="true">·</span>
            <span>Dados no seu aparelho</span>
          </p>
        </div>
      </section>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title !m-0 flex items-center gap-2"><Award className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" /> Conquistas</h2>
          <p className="text-[11.5px] text-[var(--text-muted)]">{loading ? 'Calculando…' : `${unlocked} de ${achievements.length} desbloqueadas`}</p>
        </div>
        <p className="text-[11.5px] leading-4 text-[var(--text-soft)]">
          Calculadas a partir dos dados deste aparelho. Nada é enviado, nada expira e perder o backup não apaga o que você fez.
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((item) => (
            <article key={item.id} className={cn('rounded-[13px] border p-3', item.unlocked ? 'border-[color-mix(in_srgb,var(--accent)_28%,var(--border))] bg-[var(--accent-muted)]' : 'border-[var(--border)] bg-[var(--bg-subtle)]')}>
              <div className="flex items-start justify-between gap-2">
                <p className="text-[12.5px] font-medium">{item.title}</p>
                {item.unlocked ? <Check className="h-4 w-4 shrink-0 text-[var(--ok)]" aria-hidden="true" /> : <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--text-soft)]" aria-hidden="true" />}
              </div>
              <p className="mt-0.5 text-[11px] leading-4 text-[var(--text-muted)]">{item.unlocked ? item.description : item.hint}</p>
              <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]" role="progressbar" aria-valuemin={0} aria-valuemax={item.target} aria-valuenow={item.current} aria-label={`${item.title}: ${item.current} de ${item.target}`}>
                <div className={cn('h-full rounded-full', item.unlocked ? 'bg-[var(--ok)]' : 'bg-[var(--accent)]')} style={{ width: `${Math.round((item.current / item.target) * 100)}%` }} />
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="card space-y-3 p-4">
        <SeasonalMascot />
        <div className="border-t border-[var(--border)] pt-3">
          <p className="flex items-center gap-1.5 text-[13px] font-medium"><Sparkles className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" /> Um detalhe escondido</p>
          <p className="mt-1 text-[12.5px] leading-5 text-[var(--text-muted)]">
            Existe uma conquista que não aparece na lista até ser encontrada. Ela não muda nada no app, é só um aceno para quem gosta de procurar.
            Há também um terminal retrô escondido: tente o código Konami (↑↑↓↓←→←→BA) em qualquer tela, ou abra pelo botão abaixo. Ele só lê os seus dados.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              className="btn-ghost !min-h-8 !px-3 !text-[11.5px]"
              onClick={() => setFoundSecret(true)}
              aria-pressed={foundSecret}
            >
              <MoonStar className="h-3.5 w-3.5" aria-hidden="true" /> {foundSecret ? 'Você já esteve aqui.' : 'Procurar'}
            </button>
            <button
              type="button"
              className="btn-secondary !min-h-8 !px-3 !text-[11.5px]"
              onClick={() => window.dispatchEvent(new CustomEvent('terminal:open'))}
            >
              <Terminal className="h-3.5 w-3.5" aria-hidden="true" /> Abrir terminal retrô
            </button>
          </div>
          {foundSecret && (
            <p className="mt-2 text-[12px] text-[var(--accent)]" role="status">
              Coruja desbloqueada: quem lê os créditos também cuida dos detalhes.
            </p>
          )}
          {found1400 && (
            <p className="mt-2 text-[12px] text-[var(--accent)]" role="status">
              Sala 1400 encontrada: digite <code className="md-inline-code">1400</code> no terminal para revisitar. O registro fica só neste aparelho.
            </p>
          )}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="section-title">Feito com</h2>
        <div className="flex flex-wrap gap-1.5">
          {TECH.map((item) => <span key={item} className="badge badge-neutral">{item}</span>)}
        </div>
        <p className="text-[11.5px] leading-4 text-[var(--text-soft)]">
          Bibliotecas de código aberto com suas licenças originais. Ícones de traço para não depender de emoji do sistema.
        </p>
      </section>

      <section className="card p-4">
        <p className="flex items-center gap-1.5 text-[13px] font-medium"><CircleHelp className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" /> O que este app não faz</p>
        <ul className="mt-1 space-y-1 text-[12px] leading-5 text-[var(--text-muted)]">
          <li>· Não sincroniza sozinho entre aparelhos (use o backup).</li>
          <li>· Não conecta com Google/Spotify/Notion por OAuth (exigiria backend).</li>
          <li>· Não garante notificação com o app fechado fora do Android com permissão.</li>
          <li>· Não baixa música protegida e não contorna DRM.</li>
        </ul>
        <div className="mt-2 flex flex-wrap gap-2">
          <Link to="/ajuda" className="btn-secondary !min-h-8 !px-3 !text-xs">Central de ajuda</Link>
          <Link to="/configuracoes" className="btn-ghost !min-h-8 !px-3 !text-xs">Configurações</Link>
        </div>
      </section>
    </div>
  );
}
