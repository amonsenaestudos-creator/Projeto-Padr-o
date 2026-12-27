import { useState } from 'react';
import { Lightbulb, RefreshCw, Save } from 'lucide-react';
import { OUTFIT_OCCASIONS, occasionLabel, suggestOutfit, type OutfitSuggestion as Suggestion, type WardrobeItem } from '@/services/wardrobe';
import { categoryLabel } from '@/services/wardrobe';

/**
 * "Pedir ideia ao assistente": usa uma funcao pura local, sem IA externa.
 * A sugestao e sempre uma previa; salvar como look exige clique da pessoa.
 */
export function OutfitSuggestion({
  items,
  onCreate,
}: {
  items: WardrobeItem[];
  onCreate: (input: { name: string; occasion: string; itemIds: string[] }) => Promise<void>;
}) {
  const [occasion, setOccasion] = useState('dia a dia');
  const [rotation, setRotation] = useState(() => new Date().getDate());
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = (nextRotation: number) => {
    setError(null);
    setSuggestion(suggestOutfit(items, occasion, { rotation: nextRotation }));
    setRotation(nextRotation + 1);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!suggestion || suggestion.itemIds.length === 0) return;
    const trimmed = name.trim();
    if (!trimmed) { setError('Dê um nome ao look antes de salvar.'); return; }
    setSaving(true);
    setError(null);
    try {
      await onCreate({ name: trimmed, occasion: suggestion.occasion, itemIds: suggestion.itemIds });
      setSuggestion(null);
      setName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar o look sugerido.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
      <p className="flex items-center gap-1.5 text-[13px] font-semibold">
        <Lightbulb className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" /> Pedir uma ideia de look
      </p>
      <p className="mt-1 text-[11.5px] leading-5 text-[var(--text-muted)]">
        A sugestão usa só as peças cadastradas aqui. Se faltar alguma categoria, o app diz o que falta em vez de inventar peça.
      </p>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className="min-w-[140px] flex-1">
          <span className="label">Ocasião</span>
          <select
            className="input !min-h-9 text-sm"
            value={occasion}
            aria-label="Ocasião da sugestão"
            onChange={(e) => { setOccasion(e.target.value); setSuggestion(null); }}
          >
            {OUTFIT_OCCASIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        <button
          type="button"
          className="btn-primary !min-h-9 shrink-0 px-3 text-xs"
          onClick={() => ask(rotation)}
          disabled={items.length === 0}
        >
          Sugerir look
        </button>
      </div>

      {suggestion && (
        <div className="mt-3 space-y-2" aria-live="polite">
          <p className="text-xs font-medium">Sugestão para {occasionLabel(suggestion.occasion)}</p>
          {suggestion.items.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5" aria-label="Peças sugeridas">
              {suggestion.items.map((item) => (
                <li key={item.id} className="badge badge-neutral">
                  {item.name} <span className="text-[var(--text-soft)]">· {categoryLabel(item.category)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">Nenhuma das peças necessárias está cadastrada ainda.</p>
          )}
          {suggestion.genericSuggestions.length > 0 && (
            <div className="rounded-[10px] border border-dashed border-[var(--border)] px-2.5 py-2">
              <p className="text-[11px] font-medium text-[var(--warn)]">Falta no seu guarda-roupa — sugestão genérica (não é peça cadastrada):</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11.5px] text-[var(--text-muted)]">
                {suggestion.genericSuggestions.map((text) => <li key={text}>{text}</li>)}
              </ul>
            </div>
          )}
          {suggestion.itemIds.length > 0 && (
            <form onSubmit={(e) => void save(e)} className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <input
                  className="input !min-h-9 min-w-0 flex-1 text-sm"
                  placeholder={`Ex.: Look de ${occasionLabel(suggestion.occasion).toLowerCase()}`}
                  aria-label="Nome do look sugerido"
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <button type="submit" className="btn-secondary !min-h-9 shrink-0 px-3 text-xs" disabled={saving || !name.trim()}>
                  <Save className="h-3.5 w-3.5" aria-hidden="true" /> {saving ? 'Salvando...' : 'Salvar como look'}
                </button>
              </div>
              <button
                type="button"
                className="btn-ghost !min-h-8 px-2 text-[11.5px]"
                onClick={() => ask(rotation)}
                disabled={items.length < 2}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Ver outra combinação
              </button>
            </form>
          )}
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-[var(--danger)]">{error}</p>}
    </div>
  );
}
