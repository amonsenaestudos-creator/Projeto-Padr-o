import { useSearchParams } from 'react-router-dom';
import { Activity, Shirt, ShoppingBasket, Sparkles } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { PageHeader } from '@/components/ui';
import { GlowUpPage } from '@/pages/GlowUpPage';
import { WardrobePanel } from '@/components/WardrobePanel';
import { BodyAssessmentsPanel } from '@/features/selfcare/BodyAssessmentsPanel';
import { ShoppingListPanel } from '@/features/selfcare/ShoppingListPanel';
import { cn } from '@/utils/date';

type SelfCareTab = 'glowup' | 'guarda-roupa' | 'corpo' | 'compras';

const TABS: Array<{ id: SelfCareTab; label: string; icon: LucideIcon; hint: string }> = [
  { id: 'glowup', label: 'Glow Up', icon: Sparkles, hint: 'Corte, pele e cuidados' },
  { id: 'guarda-roupa', label: 'Guarda-roupa e looks', icon: Shirt, hint: 'Peças, looks e sugestões' },
  { id: 'corpo', label: 'Avaliação física', icon: Activity, hint: 'Medidas ao longo do tempo' },
  { id: 'compras', label: 'Compras', icon: ShoppingBasket, hint: 'Lista com prioridade e preço' },
];

function parseTab(raw: string | null): SelfCareTab {
  return raw === 'guarda-roupa' || raw === 'looks' || raw === 'corpo' || raw === 'compras' || raw === 'glowup' ? (raw === 'looks' ? 'guarda-roupa' : raw) : 'glowup';
}

export function SelfCarePage() {
  const [params, setParams] = useSearchParams();
  const tab = parseTab(params.get('aba'));

  const select = (next: SelfCareTab) => {
    const nextParams = new URLSearchParams(params);
    nextParams.set('aba', next);
    setParams(nextParams, { replace: true });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Vida"
        title="Autocuidado"
        description="Glow Up, guarda-roupa, avaliação física e lista de compras num só lugar. Tudo fica neste aparelho e nada é diagnóstico ou meta automática."
      />

      <nav className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Seções do Autocuidado">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => select(item.id)}
              className={cn(
                'flex min-h-[56px] items-center gap-2.5 rounded-[14px] border px-3 py-2.5 text-left transition',
                active
                  ? 'border-[color-mix(in_srgb,var(--accent)_45%,var(--border))] bg-[var(--accent-muted)] text-[var(--text)]'
                  : 'border-[var(--border)] bg-[var(--bg-elev)] text-[var(--text-muted)] hover:border-[var(--border-strong)]',
              )}
            >
              <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-[var(--accent)]' : 'text-[var(--text-soft)]')} aria-hidden="true" />
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold">{item.label}</span>
                <span className="block truncate text-[11px] text-[var(--text-soft)]">{item.hint}</span>
              </span>
            </button>
          );
        })}
      </nav>

      <div>
        {tab === 'glowup' && <GlowUpPage embedded />}
        {tab === 'guarda-roupa' && <WardrobePanel />}
        {tab === 'corpo' && <BodyAssessmentsPanel />}
        {tab === 'compras' && <ShoppingListPanel />}
      </div>
    </div>
  );
}
