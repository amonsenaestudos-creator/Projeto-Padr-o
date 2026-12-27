import { useEffect, useMemo, useState } from 'react';
import { Check, Heart, Scissors, Sparkles, Star } from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import { cn, todayISO } from '@/utils/date';
import { PageHeader } from '@/components/ui';
import { HaircutJournal } from '@/features/glowup/HaircutJournal';

interface Cut {
  id: string;
  name: string;
  description: string;
  maintenance: 'baixa' | 'média' | 'alta';
  faceShapes: string[];
  tags: string[];
}

const CUTS: Cut[] = [
  { id: 'social', name: 'Corte social clássico', description: 'Laterais na máquina, topo curto e alinhado. Discreto, limpo e fácil de manter.', maintenance: 'baixa', faceShapes: ['oval', 'quadrado', 'redondo'], tags: ['trabalho', 'escola'] },
  { id: 'degrade', name: 'Degradê baixo', description: 'Transição suave nas laterais, comprimento no topo. Combina com quase todo formato de rosto.', maintenance: 'média', faceShapes: ['oval', 'quadrado', 'triangular'], tags: ['versátil', 'moderno'] },
  { id: 'americano', name: 'Corte americano', description: 'Topo com volume controlado e laterais bem baixas. Pede finalização com pomada.', maintenance: 'alta', faceShapes: ['oval', 'triangular', 'redondo'], tags: ['jovem', 'texturizado'] },
  { id: 'buzz', name: 'Buzz cut', description: 'Máquina uniforme, baixíssima manutenção. Prático para rotina corrida e academia.', maintenance: 'baixa', faceShapes: ['oval', 'quadrado'], tags: ['prático', 'esportivo'] },
  { id: 'franja', name: 'Franja texturizada', description: 'Franja leve com textura no topo. Suaviza a testa e valoriza cabelo liso ou ondulado.', maintenance: 'média', faceShapes: ['oval', 'alongado'], tags: ['estilo', 'suave'] },
  { id: 'medio', name: 'Médio repicado', description: 'Comprimento médio com camadas. Dá movimento e disfarça volume nas laterais.', maintenance: 'alta', faceShapes: ['redondo', 'oval', 'triangular'], tags: ['ondulado', 'volume'] },
];

const FACE_SHAPES = ['oval', 'quadrado', 'redondo', 'triangular', 'alongado'];
const HAIR_TYPES = ['liso', 'ondulado', 'cacheado', 'crespo'];

interface GlowProfile {
  faceShape: string;
  hairType: string;
  selectedCut: string;
  favorites: string[];
  nextDate: string;
  barber: string;
  budget: string;
  notes: string;
  skinRoutine: boolean;
}

const DEFAULT_PROFILE: GlowProfile = {
  faceShape: 'oval', hairType: 'liso', selectedCut: '', favorites: [], nextDate: '', barber: '', budget: '', notes: '', skinRoutine: false,
};

export function GlowUpPage({ embedded = false }: { embedded?: boolean } = {}) {
  const values = useSettingsStore((s) => s.values);
  const load = useSettingsStore((s) => s.load);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const [profile, setProfile] = useState<GlowProfile>(DEFAULT_PROFILE);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (Object.keys(values).length === 0) void load();
  }, [values, load]);

  useEffect(() => {
    const raw = values.glowup_profile;
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Partial<GlowProfile>;
      setProfile({ ...DEFAULT_PROFILE, ...parsed, favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [] });
    } catch { /* mantém padrão */ }
  }, [values.glowup_profile]);

  const save = async (next: GlowProfile) => {
    setProfile(next);
    await setSetting('glowup_profile', JSON.stringify(next));
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1600);
  };

  const recommended = useMemo(
    () => CUTS.filter((c) => c.faceShapes.includes(profile.faceShape)).slice(0, 4),
    [profile.faceShape],
  );

  const toggleFavorite = (id: string) => {
    const favorites = profile.favorites.includes(id) ? profile.favorites.filter((f) => f !== id) : [...profile.favorites, id];
    void save({ ...profile, favorites });
  };

  const nextIsSoon = profile.nextDate && profile.nextDate >= todayISO() && profile.nextDate <= addDays(todayISO(), 7);

  return (
    <div className="space-y-6">
      {!embedded && (
        <PageHeader
          eyebrow="Autocuidado"
          title="Seu plano de cuidado"
          description="Organize corte de cabelo, rotina de pele e pequenos cuidados pessoais. Escolha um visual, salve favoritos e planeje a próxima visita, sem exageros e no seu ritmo."
        />
      )}
      {embedded && (
        <div>
          <h2 className="text-lg font-semibold">Glow Up</h2>
          <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">Corte de cabelo, rotina de pele e pequenos cuidados pessoais, no seu ritmo e sem exageros.</p>
        </div>
      )}

      <section className="grid gap-4 lg:grid-cols-[1.15fr_.85fr]">
        <div className="card p-5">
          <div className="flex items-center gap-2">
            <Scissors className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Meu perfil</h2>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="label">Formato do rosto</span>
              <select className="input" value={profile.faceShape} onChange={(e) => void save({ ...profile, faceShape: e.target.value })}>
                {FACE_SHAPES.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="label">Tipo de cabelo</span>
              <select className="input" value={profile.hairType} onChange={(e) => void save({ ...profile, hairType: e.target.value })}>
                {HAIR_TYPES.map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="label">Próximo corte</span>
              <input type="date" className="input" value={profile.nextDate} onChange={(e) => void save({ ...profile, nextDate: e.target.value })} />
            </label>
            <label className="block">
              <span className="label">Barbeiro / salão</span>
              <input className="input" maxLength={80} value={profile.barber} placeholder="Onde você costuma cortar" onChange={(e) => void save({ ...profile, barber: e.target.value })} />
            </label>
            <label className="block">
              <span className="label">Orçamento (R$)</span>
              <input className="input" inputMode="decimal" maxLength={12} value={profile.budget} placeholder="Ex.: 40" onChange={(e) => void save({ ...profile, budget: e.target.value })} />
            </label>
            <label className="flex items-center gap-2 self-end rounded-xl border border-[var(--border)] bg-[var(--bg-muted)] px-3 py-2.5 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={profile.skinRoutine} onChange={(e) => void save({ ...profile, skinRoutine: e.target.checked })} />
              Manter rotina de pele simples
            </label>
          </div>
          <label className="mt-3 block">
            <span className="label">Observações</span>
            <textarea className="input min-h-[76px] resize-y" maxLength={500} placeholder="Ex.: evitar máquina muito baixa; prefiro horário de manhã…" value={profile.notes} onChange={(e) => void save({ ...profile, notes: e.target.value })} />
          </label>
          {saved && <p className="mt-2 text-xs text-[var(--ok)]" role="status">Salvo automaticamente.</p>}
        </div>

        <aside className="card p-5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Próximo cuidado</h2>
          </div>
          {profile.nextDate ? (
            <div className="mt-4 rounded-[16px] border border-[var(--border)] bg-[var(--bg-muted)] p-4">
              <p className="text-xs uppercase tracking-[0.12em] text-[var(--text-soft)]">Corte agendado</p>
              <p className="mt-1 text-xl font-semibold tabular">{profile.nextDate.split('-').reverse().join('/')}</p>
              {nextIsSoon && <p className="mt-1 text-xs font-medium text-[var(--accent)]">Esta semana, confirme o horário.</p>}
              {profile.barber && <p className="mt-2 text-sm text-[var(--text-muted)]">{profile.barber}{profile.budget ? ` • até R$ ${profile.budget}` : ''}</p>}
            </div>
          ) : (
            <p className="mt-3 text-sm text-[var(--text-muted)]">Sem data marcada. Defina ao lado para lembrar de agendar.</p>
          )}
          <div className="mt-4 space-y-2">
            {[
              profile.skinRoutine ? { label: 'Limpar + hidratar + protetor solar', done: true } : { label: 'Definir rotina de pele (3 passos)', done: false },
              { label: profile.selectedCut ? `Visual escolhido: ${CUTS.find((c) => c.id === profile.selectedCut)?.name ?? profile.selectedCut}` : 'Escolher um corte', done: !!profile.selectedCut },
              { label: profile.barber ? 'Contato do barbeiro salvo' : 'Salvar barbeiro de confiança', done: !!profile.barber },
            ].map((item) => (
              <div key={item.label} className="flex items-start gap-2 text-sm">
                <span className={cn('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border', item.done ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]' : 'border-[var(--border-strong)]')}>
                  {item.done && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />}
                </span>
                <span className={item.done ? 'text-[var(--text-muted)]' : ''}>{item.label}</span>
              </div>
            ))}
          </div>
        </aside>
      </section>

      <HaircutJournal
        cuts={CUTS.map((c) => ({ id: c.id, name: c.name, maintenance: c.maintenance }))}
        selectedCut={profile.selectedCut || null}
        onUseCut={(cutId) => void save({ ...profile, selectedCut: cutId })}
      />

      <section>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="section-title">Cortes para o seu rosto</h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">Sugestões para rosto {profile.faceShape} e cabelo {profile.hairType}. Use como referência ao conversar com o barbeiro.</p>
          </div>
          <span className="badge badge-neutral">{recommended.length} sugestões</span>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {recommended.map((cut) => (
            <article key={cut.id} className={cn('card flex flex-col p-4 transition', profile.selectedCut === cut.id && 'ring-2 ring-[var(--accent)]')}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold leading-5">{cut.name}</h3>
                <button
                  className={cn('icon-btn !h-8 !w-8 shrink-0', profile.favorites.includes(cut.id) && 'text-[var(--accent)]')}
                  onClick={() => toggleFavorite(cut.id)}
                  aria-label={profile.favorites.includes(cut.id) ? `Remover ${cut.name} dos favoritos` : `Favoritar ${cut.name}`}
                  title="Favoritar"
                >
                  <Heart className={cn('h-4 w-4', profile.favorites.includes(cut.id) && 'fill-current')} aria-hidden="true" />
                </button>
              </div>
              <p className="mt-2 flex-1 text-xs leading-5 text-[var(--text-muted)]">{cut.description}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <span className="badge badge-neutral">manutenção {cut.maintenance}</span>
                {cut.tags.slice(0, 2).map((t) => <span key={t} className="badge badge-neutral">{t}</span>)}
              </div>
              <button
                className={cn('mt-3 w-full', profile.selectedCut === cut.id ? 'btn-secondary' : 'btn-primary')}
                onClick={() => void save({ ...profile, selectedCut: cut.id })}
              >
                {profile.selectedCut === cut.id ? <><Check className="h-4 w-4" aria-hidden="true" /> Escolhido</> : <><Star className="h-4 w-4" aria-hidden="true" /> Escolher visual</>}
              </button>
            </article>
          ))}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="text-sm font-semibold">Rotina mínima de glow up</h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">Pequenos hábitos consistentes valem mais que mudanças radicais. Marque no seu ritmo.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Sono', '7–9h por noite, horário regular'],
            ['Pele', 'Limpeza, hidratação e protetor solar'],
            ['Cabelo', 'Lavar 2–3x por semana + corte a cada 3–5 semanas'],
            ['Movimento', 'Caminhada ou treino que você goste'],
          ].map(([title, text]) => (
            <div key={title} className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-3">
              <p className="text-sm font-medium">{title}</p>
              <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">{text}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-[var(--text-soft)]">Estas são sugestões gerais de autocuidado, não orientação médica ou dermatológica.</p>
      </section>
    </div>
  );
}

function addDays(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
