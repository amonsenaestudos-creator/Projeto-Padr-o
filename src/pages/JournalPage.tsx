import { useCallback, useEffect, useState } from 'react';
import { BookHeart, Save, Trash2 } from 'lucide-react';
import { addJournal, deleteJournal, listJournal, MOODS, type JournalEntry } from '@/services/life';
import { cn, formatDateBR, todayISO } from '@/utils/date';

const ENERGY_LABEL: Record<number, string> = { 1: 'Sem energia', 2: 'Baixa', 3: 'Normal', 4: 'Boa', 5: 'Cheio de energia' };

export function JournalPage() {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mood, setMood] = useState('tranquilo');
  const [energy, setEnergy] = useState(3);
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);

  const reload = useCallback(async () => {
    try { setEntries(await listJournal()); }
    catch (err) { setError(err instanceof Error ? err.message : 'Erro ao carregar o diário.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) { setError('Escreva algo antes de salvar.'); return; }
    setSaving(true); setError(null);
    try {
      await addJournal({ date: todayISO(), mood, energy, content });
      setContent(''); setEnergy(3);
      await reload();
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar.'); }
    finally { setSaving(false); }
  };

  return (
    <div className="space-y-6">
      <header>
        <p className="section-title">Registro pessoal</p>
        <h1 className="page-title mt-2">Diário</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
          Um espaço rápido para escrever como foi o dia, sem cobrança e sem certo ou errado. Fica só neste aparelho.
        </p>
      </header>

      {error && <p className="rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[var(--danger)]" role="alert">{error}</p>}

      <form onSubmit={(e) => void save(e)} className="card space-y-4 p-5">
        <div>
          <span className="label">Como você está hoje?</span>
          <div className="flex flex-wrap gap-1.5">
            {MOODS.map((m) => (
              <button key={m} type="button" className={cn('chip !min-h-9 capitalize', mood === m && 'chip-active')} aria-pressed={mood === m} onClick={() => setMood(m)}>{m}</button>
            ))}
          </div>
        </div>
        <div>
          <span className="label">Energia: <span className="font-semibold text-[var(--text)]">{ENERGY_LABEL[energy]}</span></span>
          <div className="flex gap-1.5" role="group" aria-label="Nível de energia">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" className={cn('h-10 flex-1 rounded-[10px] border text-sm font-semibold transition-colors', energy === n ? 'border-[var(--accent)] bg-[var(--accent-muted)] text-[var(--accent)]' : 'border-[var(--border)] bg-[var(--bg-muted)] text-[var(--text-muted)]')} aria-pressed={energy === n} aria-label={`Energia ${n} de 5`} onClick={() => setEnergy(n)}>{n}</button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="label">Como foi o dia?</span>
          <textarea className="input min-h-[110px] resize-y" maxLength={4000} placeholder="Escreva livremente: o que aconteceu, o que sentiu, algo bom, algo para amanhã…" value={content} onChange={(e) => setContent(e.target.value)} />
        </label>
        <button type="submit" className="btn-primary w-full sm:w-auto" disabled={saving || !content.trim()}><Save className="h-4 w-4" aria-hidden="true" /> {saving ? 'Salvando...' : 'Salvar registro de hoje'}</button>
      </form>

      <section>
        <div className="flex items-end justify-between gap-2">
          <h2 className="section-title">Registros anteriores</h2>
          <span className="badge badge-neutral">{entries.length}</span>
        </div>
        {!loading && entries.length === 0 && (
          <div className="empty-state mt-3">
            <BookHeart className="h-5 w-5" aria-hidden="true" />
            <p className="font-medium text-[var(--text)]">Nenhum registro ainda</p>
            <p className="max-w-md text-sm text-[var(--text-muted)]">Escreva a primeira entrada acima. Com o tempo, fica fácil perceber o que ajuda e o que cansa.</p>
          </div>
        )}
        <div className="mt-3 space-y-3">
          {entries.map((entry) => (
            <article key={entry.id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold">{formatDateBR(entry.date)}</p>
                  <span className="badge badge-neutral capitalize">{entry.mood}</span>
                  <span className="badge badge-neutral">Energia {entry.energy}/5</span>
                </div>
                <button className="icon-btn !h-8 !w-8 shrink-0" onClick={() => void deleteJournal(entry.id).then(reload)} aria-label={`Excluir registro de ${entry.date}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
              </div>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[var(--text-muted)]">{entry.content}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
