import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarPlus, Camera, Check, ChevronDown, ImagePlus, Loader2, Scissors, Star, Trash2, X } from 'lucide-react';
import { cn, todayISO } from '@/utils/date';
import { useTaskStore } from '@/stores/taskStore';
import {
  averagePrice, createCut, daysBetween, listCuts, mostFrequentCut, removeCut, suggestNextCutDate,
  type GlowCut,
} from '@/services/glowup';
import { getPhotoUrl, savePhoto } from '@/services/photoStore';

export interface CutOption {
  id: string;
  name: string;
  maintenance: 'baixa' | 'média' | 'alta';
}

interface Props {
  cuts: CutOption[];
  /** Corte escolhido no perfil (usado para sugerir o intervalo). */
  selectedCut: string | null;
  onUseCut: (cutId: string) => void;
}

const MAINTENANCE_OF: Record<string, 'baixa' | 'media' | 'alta'> = {
  'baixa': 'baixa',
  'média': 'media',
  'alta': 'alta',
};

function brDate(iso: string): string {
  return iso ? iso.split('-').reverse().join('/') : '';
}

function maintenanceKey(cutId: string | null, cuts: CutOption[]): 'baixa' | 'media' | 'alta' {
  const cut = cuts.find((c) => c.id === cutId);
  if (!cut) return 'media';
  return MAINTENANCE_OF[cut.maintenance] ?? 'media';
}

interface FormState {
  date: string;
  cutId: string;
  title: string;
  barber: string;
  price: string;
  rating: number;
  notes: string;
}

const emptyForm = (cuts: CutOption[], selectedCut: string | null): FormState => ({
  date: todayISO(),
  cutId: selectedCut ?? cuts[0]?.id ?? '',
  title: '',
  barber: '',
  price: '',
  rating: 0,
  notes: '',
});

export function HaircutJournal({ cuts: cutOptions, selectedCut, onUseCut }: Props) {
  const createTask = useTaskStore((s) => s.create);
  const [cuts, setCuts] = useState<GlowCut[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(() => emptyForm(cutOptions, selectedCut));
  const [photo, setPhoto] = useState<{ id: string; thumb: string } | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [lightbox, setLightbox] = useState<{ url: string; title: string; date: string } | null>(null);
  const [compare, setCompare] = useState<{ current: string; previous: string | null } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = async () => {
    setLoading(true);
    try { setCuts(await listCuts()); } catch { setError('Não foi possível carregar seus cortes.'); }
    finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, []);

  const last = cuts[0] ?? null;
  const daysSinceLast = last ? daysBetween(last.date, todayISO()) : null;
  const suggested = useMemo(
    () => suggestNextCutDate(last?.date ?? null, maintenanceKey(last?.cutId ?? selectedCut, cutOptions)),
    [last?.date, last?.cutId, selectedCut, cutOptions],
  );
  const overdue = suggested ? todayISO() > suggested : false;
  const avgPrice = averagePrice(cuts);
  const favourite = mostFrequentCut(cuts);

  const resetForm = () => {
    setForm(emptyForm(cutOptions, selectedCut));
    setPhoto(null);
  };

  const onPickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoBusy(true);
    setError(null);
    try {
      const saved = await savePhoto(file);
      setPhoto({ id: saved.id, thumb: saved.thumb });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível usar essa foto.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await createCut({
        date: form.date,
        cutId: form.cutId,
        title: form.title.trim() || cutOptions.find((c) => c.id === form.cutId)?.name || '',
        barber: form.barber,
        price: form.price ? Number(form.price.replace(',', '.')) : null,
        rating: form.rating > 0 ? form.rating : null,
        notes: form.notes,
        photoId: photo?.id ?? null,
        thumb: photo?.thumb ?? '',
      });
      resetForm();
      setOpen(false);
      setNotice('Corte registrado. Use "repetir este corte" quando quiser voltar ao visual.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar o corte.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await removeCut(id);
      setConfirmDelete(null);
      await load();
    } catch {
      setError('Não foi possível excluir o registro.');
    }
  };

  const openPhoto = async (cut: GlowCut, previous: GlowCut | null) => {
    if (!cut.photoId) return;
    const url = await getPhotoUrl(cut.photoId);
    if (!url) { setError('A foto não está mais disponível neste aparelho.'); return; }
    setLightbox({ url, title: cut.title || 'Corte', date: cut.date });
    if (previous?.photoId) {
      const prevUrl = await getPhotoUrl(previous.photoId);
      if (prevUrl) setCompare({ current: url, previous: prevUrl });
    } else {
      setCompare({ current: url, previous: null });
    }
  };

  const scheduleNext = async () => {
    if (!suggested) return;
    try {
      await createTask({
        title: 'Cortar o cabelo',
        description: last
          ? `Último corte em ${brDate(last.date)}${last.cutId ? ` (${cutOptions.find((c) => c.id === last.cutId)?.name ?? last.cutId})` : ''}. Intervalo sugerido para este visual: ~${cutOptions.find((c) => c.id === (last.cutId || selectedCut))?.maintenance ?? 'média'} manutenção.`
          : 'Primeiro corte registrado no Glow Up.',
        dueDate: suggested,
        category: 'personal',
        priority: 'low',
        estimatedMinutes: 60,
      });
      setNotice(`Tarefa "Cortar o cabelo" criada para ${brDate(suggested)}.`);
    } catch {
      setError('Não foi possível criar a tarefa.');
    }
  };

  return (
    <section className="card p-5" aria-label="Diário de cortes">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Scissors className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Meus cortes</h2>
          </div>
          <p className="mt-1 max-w-xl text-xs leading-5 text-[var(--text-muted)]">
            Registre data, visual e foto para lembrar como ficou e repetir o que funcionou. As fotos ficam só neste aparelho.
          </p>
        </div>
        <button className="btn-primary" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? <X className="h-4 w-4" aria-hidden="true" /> : <Camera className="h-4 w-4" aria-hidden="true" />}
          {open ? 'Fechar' : 'Registrar corte'}
        </button>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-3">
          <dt className="text-[11px] uppercase tracking-[0.1em] text-[var(--text-soft)]">Último corte</dt>
          <dd className="mt-1 text-sm font-medium tabular">{last ? brDate(last.date) : '—'}</dd>
          <dd className="text-xs text-[var(--text-muted)]">{daysSinceLast === null ? 'nenhum registro' : `há ${daysSinceLast} dia${daysSinceLast === 1 ? '' : 's'}`}</dd>
        </div>
        <div className={cn('rounded-[14px] border p-3', overdue ? 'border-[var(--warn)] bg-[color-mix(in_srgb,var(--warn)_10%,transparent)]' : 'border-[var(--border)] bg-[var(--bg-muted)]')}>
          <dt className="text-[11px] uppercase tracking-[0.1em] text-[var(--text-soft)]">Próximo sugerido</dt>
          <dd className="mt-1 text-sm font-medium tabular">{suggested ? brDate(suggested) : '—'}</dd>
          <dd className="text-xs text-[var(--text-muted)]">{overdue ? 'já passou do intervalo' : 'baseado no visual'}</dd>
        </div>
        <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-3">
          <dt className="text-[11px] uppercase tracking-[0.1em] text-[var(--text-soft)]">Média gasta</dt>
          <dd className="mt-1 text-sm font-medium tabular">{avgPrice ? avgPrice.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—'}</dd>
          <dd className="text-xs text-[var(--text-muted)]">{cuts.filter((c) => c.price).length} com preço</dd>
        </div>
        <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-3">
          <dt className="text-[11px] uppercase tracking-[0.1em] text-[var(--text-soft)]">Seu corte de sempre</dt>
          <dd className="mt-1 text-sm font-medium">{favourite ? cutOptions.find((c) => c.id === favourite)?.name ?? favourite : '—'}</dd>
          <dd className="text-xs text-[var(--text-muted)]">{cuts.length} registro{cuts.length === 1 ? '' : 's'}</dd>
        </div>
      </dl>

      {suggested && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button className="btn-secondary !min-h-8 text-xs" onClick={() => void scheduleNext()}>
            <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" /> Criar tarefa "Cortar o cabelo" ({brDate(suggested)})
          </button>
          {overdue && <span className="badge badge-warn">Passou do intervalo sugerido ({daysSinceLast} dias)</span>}
        </div>
      )}

      {notice && <p className="mt-3 text-xs text-[var(--ok)]" role="status">{notice}</p>}
      {error && <p className="callout callout-danger mt-3 text-sm text-[var(--danger)]" role="alert">{error}</p>}

      {open && (
        <div className="mt-4 rounded-[18px] border border-[var(--border)] bg-[var(--bg-subtle)] p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="label">Data do corte *</span>
              <input type="date" className="input" max={todayISO()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </label>
            <label className="block">
              <span className="label">Qual corte</span>
              <select className="input" value={form.cutId} onChange={(e) => setForm({ ...form, cutId: e.target.value })}>
                <option value="">Outro / não sei o nome</option>
                {cutOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="label">Nome livre (opcional)</span>
              <input className="input" maxLength={80} placeholder="Ex.: degradê na máquina 1" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </label>
            <label className="block">
              <span className="label">Barbeiro / salão</span>
              <input className="input" maxLength={80} value={form.barber} onChange={(e) => setForm({ ...form, barber: e.target.value })} />
            </label>
            <label className="block">
              <span className="label">Quanto pagou (R$)</span>
              <input className="input" inputMode="decimal" maxLength={10} placeholder="Ex.: 35" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </label>
            <div>
              <span className="label">Como ficou</span>
              <div className="flex items-center gap-1" role="group" aria-label="Nota do corte">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n} type="button" className="icon-btn !h-9 !w-9"
                    aria-pressed={form.rating >= n} aria-label={`${n} de 5`}
                    onClick={() => setForm({ ...form, rating: form.rating === n ? 0 : n })}
                  >
                    <Star className={cn('h-4 w-4', form.rating >= n ? 'fill-current text-[var(--accent)]' : 'text-[var(--text-soft)]')} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <label className="mt-3 block">
            <span className="label">Observações</span>
            <textarea className="input min-h-[64px] resize-y" maxLength={400} placeholder="Ex.: gostei da lateral; não repetir a franja curta" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </label>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <input
              ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden"
              onChange={(e) => { void onPickPhoto(e.target.files?.[0]); e.target.value = ''; }}
            />
            {photo ? (
              <div className="flex items-center gap-2">
                <img src={photo.thumb} alt="Prévia da foto do corte" className="h-16 w-16 rounded-[12px] object-cover" />
                <button className="btn-ghost !min-h-8 text-xs" onClick={() => setPhoto(null)}><X className="h-3.5 w-3.5" aria-hidden="true" /> Trocar foto</button>
              </div>
            ) : (
              <button className="btn-secondary" onClick={() => fileRef.current?.click()} disabled={photoBusy}>
                {photoBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-4 w-4" aria-hidden="true" />}
                {photoBusy ? 'Preparando foto…' : 'Tirar / escolher foto'}
              </button>
            )}
            <span className="text-[11px] text-[var(--text-soft)]">A foto é reduzida e guardada só neste aparelho.</span>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn-primary" onClick={() => void submit()} disabled={saving || photoBusy}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />} Salvar corte
            </button>
            <button className="btn-ghost" onClick={() => { setOpen(false); resetForm(); }}>Cancelar</button>
          </div>
        </div>
      )}

      {loading ? (
        <p className="mt-4 text-sm text-[var(--text-muted)]">Carregando…</p>
      ) : cuts.length === 0 ? (
        <p className="mt-4 rounded-[14px] border border-dashed border-[var(--border-strong)] p-4 text-sm text-[var(--text-muted)]">
          Nenhum corte registrado ainda. Registre o próximo para começar a linha do tempo — foto é opcional.
        </p>
      ) : (
        <ol className="mt-4 space-y-2">
          {cuts.map((cut, index) => {
            const previous = cuts[index + 1] ?? null;
            const cutName = cut.title || cutOptions.find((c) => c.id === cut.cutId)?.name || 'Corte';
            return (
              <li key={cut.id} className="flex flex-wrap items-center gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                {cut.thumb ? (
                  <button className="shrink-0" onClick={() => void openPhoto(cut, previous)} aria-label={`Ver foto do corte de ${brDate(cut.date)}`}>
                    <img src={cut.thumb} alt="" className="h-14 w-14 rounded-[12px] object-cover" />
                  </button>
                ) : (
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[12px] border border-dashed border-[var(--border-strong)] text-[var(--text-soft)]">
                    <Scissors className="h-5 w-5" aria-hidden="true" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 text-sm font-medium">
                    {cutName}
                    <span className="text-xs font-normal text-[var(--text-muted)] tabular">{brDate(cut.date)}</span>
                    {cutDateHint(cut.date) && <span className="badge badge-neutral">{cutDateHint(cut.date)}</span>}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[var(--text-muted)]">
                    {cut.rating ? (
                      <span className="inline-flex items-center gap-0.5" aria-label={`Nota ${cut.rating} de 5`}>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star
                            key={n}
                            className={cn('h-3 w-3', n <= cut.rating! ? 'fill-current text-[var(--accent)]' : 'text-[var(--text-soft)]')}
                            aria-hidden="true"
                          />
                        ))}
                      </span>
                    ) : null}
                    {cut.barber && <span>{cut.barber}</span>}
                    {cut.price ? <span className="tabular">R$ {cut.price.toLocaleString('pt-BR')}</span> : null}
                  </p>
                  {cut.notes && <p className="mt-1 line-clamp-2 text-xs leading-5 text-[var(--text-muted)]">{cut.notes}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {cut.cutId && (
                    <button className="btn-ghost !min-h-8 text-xs" onClick={() => onUseCut(cut.cutId)} title="Marcar este visual como o escolhido">
                      Repetir este
                    </button>
                  )}
                  {confirmDelete === cut.id ? (
                    <>
                      <button className="btn-danger !min-h-8 text-xs" onClick={() => void remove(cut.id)}>Excluir</button>
                      <button className="btn-ghost !min-h-8 text-xs" onClick={() => setConfirmDelete(null)}>Não</button>
                    </>
                  ) : (
                    <button className="icon-btn !h-8 !w-8" onClick={() => setConfirmDelete(cut.id)} aria-label={`Excluir registro de ${brDate(cut.date)}`} title="Excluir registro">
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {cuts.length > 3 && (
        <details className="mt-3">
          <summary className="flex cursor-pointer items-center gap-1 text-xs text-[var(--text-muted)]">
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /> Histórico completo ({cuts.length})
          </summary>
          <ul className="mt-2 space-y-1 text-xs text-[var(--text-muted)]">
            {cuts.map((cut) => (
              <li key={`h-${cut.id}`} className="flex justify-between gap-2 tabular">
                <span>{brDate(cut.date)}</span>
                <span className="text-right">{cut.title || cutOptions.find((c) => c.id === cut.cutId)?.name || 'Corte'}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {lightbox && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label="Foto do corte">
          <div className="max-h-full w-full max-w-3xl overflow-auto rounded-[18px] bg-[var(--bg-elev)] p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold">{lightbox.title}</p>
                <p className="text-xs text-[var(--text-muted)] tabular">{brDate(lightbox.date)}</p>
              </div>
              <button className="icon-btn" onClick={() => { setLightbox(null); setCompare(null); }} aria-label="Fechar foto"><X className="h-4 w-4" aria-hidden="true" /></button>
            </div>
            <div className={cn('mt-3 grid gap-3', compare?.previous && 'sm:grid-cols-2')}>
              <figure>
                <img src={lightbox.url} alt="Foto do corte" className="w-full rounded-[14px] object-contain" />
                <figcaption className="mt-1 text-center text-xs text-[var(--text-muted)]">Este corte</figcaption>
              </figure>
              {compare?.previous && (
                <figure>
                  <img src={compare.previous} alt="Foto do corte anterior" className="w-full rounded-[14px] object-contain" />
                  <figcaption className="mt-1 text-center text-xs text-[var(--text-muted)]">Anterior</figcaption>
                </figure>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function cutDateHint(date: string): string {
  const days = daysBetween(date, todayISO());
  if (days <= 7) return 'recente';
  if (days >= 35) return 'faz tempo';
  return '';
}
