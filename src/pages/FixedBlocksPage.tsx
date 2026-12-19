import { useEffect, useMemo, useState } from 'react';
import { Bus, Check, Church, Clock, Moon, Plus, Power, Trash2, X } from 'lucide-react';
import { useFixedBlockStore } from '@/stores/fixedBlockStore';
import { useAcademicsStore } from '@/stores/academicsStore';
import { FIXED_BLOCK_LABEL, FIXED_BLOCK_KINDS } from '@/services/fixedBlocks';
import type { FixedBlockKind } from '@/types';
import { cn } from '@/utils/date';

const WEEKDAYS = [
  { value: 1, short: 'Seg', label: 'segunda' }, { value: 2, short: 'Ter', label: 'terça' },
  { value: 3, short: 'Qua', label: 'quarta' }, { value: 4, short: 'Qui', label: 'quinta' },
  { value: 5, short: 'Sex', label: 'sexta' }, { value: 6, short: 'Sáb', label: 'sábado' }, { value: 0, short: 'Dom', label: 'domingo' },
];

const IFBA_ROUTINE: Array<{ label: string; icon: typeof Bus; title: string; kind: FixedBlockKind; weekdays: number[]; startTime: string; endTime: string; location?: string }> = [
  { label: 'Aulas IFBA', icon: Clock, title: 'Aulas no IFBA', kind: 'class', weekdays: [1, 2, 3, 4, 5], startTime: '07:00', endTime: '12:40', location: 'IFBA Campus Camaçari' },
  { label: 'Saída de casa', icon: Bus, title: 'Saída de casa para o IFBA', kind: 'commute', weekdays: [1, 2, 3, 4, 5], startTime: '05:50', endTime: '07:00' },
  { label: 'Volta seg/ter/qui/sex', icon: Bus, title: 'Volta do IFBA', kind: 'commute', weekdays: [1, 2, 4, 5], startTime: '12:40', endTime: '14:00' },
  { label: 'Volta quarta', icon: Bus, title: 'Volta do IFBA (quarta)', kind: 'commute', weekdays: [3], startTime: '12:40', endTime: '16:00' },
  { label: 'Igreja (domingo)', icon: Church, title: 'Igreja', kind: 'commitment', weekdays: [0], startTime: '09:00', endTime: '12:00' },
  { label: 'Sono (21h30–23h59)', icon: Moon, title: 'Dormir', kind: 'rest', weekdays: [0, 1, 2, 3, 4, 5, 6], startTime: '21:30', endTime: '23:59' },
  { label: 'Sono (00h–05h)', icon: Moon, title: 'Dormir (madrugada)', kind: 'rest', weekdays: [0, 1, 2, 3, 4, 5, 6], startTime: '00:00', endTime: '05:00' },
];
const PRESETS = IFBA_ROUTINE;

interface FormState { title: string; kind: FixedBlockKind; weekdays: number[]; startTime: string; endTime: string; location: string; subjectId: string }

const emptyForm: FormState = { title: '', kind: 'commitment', weekdays: [1, 2, 3, 4, 5], startTime: '08:00', endTime: '09:00', location: '', subjectId: '' };

export function FixedBlocksPage() {
  const blocks = useFixedBlockStore((s) => s.blocks);
  const loading = useFixedBlockStore((s) => s.loading);
  const load = useFixedBlockStore((s) => s.load);
  const create = useFixedBlockStore((s) => s.create);
  const setActive = useFixedBlockStore((s) => s.setActive);
  const remove = useFixedBlockStore((s) => s.remove);
  const subjects = useAcademicsStore((s) => s.subjects);

  const [form, setForm] = useState<FormState>(emptyForm);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const applyIfbaRoutine = async () => {
    setApplying(true); setError(null); setNotice(null);
    try {
      const existing = new Set(blocks.map((b) => b.title));
      let added = 0;
      for (const p of IFBA_ROUTINE) {
        if (existing.has(p.title)) continue;
        await create({ title: p.title, kind: p.kind, weekdays: p.weekdays, startTime: p.startTime, endTime: p.endTime, location: p.location ?? '', subjectId: null });
        added++;
      }
      setNotice(added === 0 ? 'Os bloqueios da rotina do IFBA já estão cadastrados.' : `${added} bloqueio(s) da rotina do IFBA adicionados. Ajuste os horários se algo mudar.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível aplicar a rotina.');
    } finally { setApplying(false); }
  };

  useEffect(() => {
    void load();
    void useAcademicsStore.getState().load();
  }, [load]);

  const byDay = useMemo(() => WEEKDAYS.map((d) => ({ ...d, blocks: blocks.filter((b) => b.weekdays.includes(d.value)).sort((a, b) => a.startTime.localeCompare(b.startTime)) })), [blocks]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await create({ ...form, subjectId: form.subjectId || null, location: form.location });
      setForm(emptyForm); setOpen(false);
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar.'); }
    finally { setBusy(false); }
  };

  const toggleDay = (day: number) => setForm((f) => ({ ...f, weekdays: f.weekdays.includes(day) ? f.weekdays.filter((d) => d !== day) : [...f.weekdays, day] }));

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="section-title">Agenda fixa</p>
          <h1 className="page-title mt-2">Bloqueios de horário</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
            Aulas, ônibus, igreja, descanso e períodos indisponíveis. O planejador nunca coloca tarefas nesses horários. Diferente de tarefas: aqui é compromisso fixo da semana.
          </p>
        </div>
        <button className="btn-primary shrink-0" onClick={() => { setForm(emptyForm); setOpen(true); }}><Plus className="h-4 w-4" aria-hidden="true" /> Novo bloqueio</button>
      </header>

      {!open && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-primary !min-h-9" onClick={() => void applyIfbaRoutine()} disabled={applying}>
              <Clock className="h-4 w-4" aria-hidden="true" /> {applying ? 'Aplicando...' : 'Aplicar rotina do IFBA (aulas, ônibus, igreja e sono)'}
            </button>
            {PRESETS.map((p) => (
              <button key={p.label} className="chip !min-h-9" onClick={() => { setForm({ title: p.title, kind: p.kind, weekdays: p.weekdays, startTime: p.startTime, endTime: p.endTime, location: p.location ?? '', subjectId: '' }); setOpen(true); }}>
                <p.icon className="h-3.5 w-3.5" aria-hidden="true" /> {p.label}
              </button>
            ))}
          </div>
          <p className="text-xs leading-5 text-[var(--text-muted)]">
            Rotina base: aulas seg–sex 07h–12h40, saída 05h50, volta 14h (quarta 16h), igreja domingo 09h–12h e sono a partir das 21h30. O botão adiciona só o que ainda não existe; você pode editar ou desativar cada bloqueio depois.
          </p>
          {notice && <p className="text-sm text-[var(--ok)]" role="status">{notice}</p>}
        </div>
      )}

      {open && (
        <form onSubmit={(e) => void submit(e)} className="card space-y-4 p-5 md:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Novo bloqueio fixo</h2>
            <button type="button" className="icon-btn !h-9 !w-9" onClick={() => setOpen(false)} aria-label="Fechar"><X className="h-4 w-4" aria-hidden="true" /></button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2"><span className="label">Nome *</span><input className="input" maxLength={100} required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ex.: Aulas no IFBA" autoFocus /></label>
            <label className="block"><span className="label">Tipo</span><select className="input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as FixedBlockKind })}>{FIXED_BLOCK_KINDS.map((k) => <option key={k} value={k}>{FIXED_BLOCK_LABEL[k]}</option>)}</select></label>
            <label className="block"><span className="label">Local (opcional)</span><input className="input" maxLength={120} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></label>
            <label className="block"><span className="label">Início *</span><input type="time" className="input" required value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} /></label>
            <label className="block"><span className="label">Fim *</span><input type="time" className="input" required value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} /></label>
            <label className="block sm:col-span-2"><span className="label">Disciplina vinculada (opcional)</span>
              <select className="input" value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })}>
                <option value="">Nenhuma</option>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
          </div>
          <div>
            <span className="label">Dias da semana *</span>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((d) => (
                <button key={d.value} type="button" className={cn('chip !min-h-9 !px-3', form.weekdays.includes(d.value) && 'chip-active')} aria-pressed={form.weekdays.includes(d.value)} onClick={() => toggleDay(d.value)}>{d.short}</button>
              ))}
            </div>
          </div>
          {error && <p className="text-sm text-[var(--danger)]" role="alert">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" className="btn-primary" disabled={busy || !form.title.trim() || form.weekdays.length === 0}><Check className="h-4 w-4" aria-hidden="true" /> Salvar bloqueio</button>
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancelar</button>
          </div>
        </form>
      )}

      {!loading && blocks.length === 0 && (
        <div className="empty-state">
          <Clock className="h-5 w-5" aria-hidden="true" />
          <p className="font-medium text-[var(--text)]">Nenhum bloqueio fixo</p>
          <p className="max-w-md text-sm text-[var(--text-muted)]">Cadastre aulas, deslocamento e compromissos fixos para o planejador respeitar automaticamente.</p>
          <button className="btn-primary mt-1" onClick={() => setOpen(true)}><Plus className="h-4 w-4" aria-hidden="true" /> Criar primeiro bloqueio</button>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {byDay.filter((d) => d.blocks.length > 0 || blocks.length > 0).map((d) => (
          <section key={d.value} className="card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold capitalize">{d.label}</h2>
              <span className="badge badge-neutral">{d.blocks.length}</span>
            </div>
            <div className="mt-2.5 space-y-2">
              {d.blocks.length === 0 && <p className="text-xs text-[var(--text-muted)]">Livre.</p>}
              {d.blocks.map((b) => (
                <div key={b.id} className={cn('rounded-[13px] border border-[var(--border)] bg-[var(--bg-muted)] p-2.5', !b.active && 'opacity-55')}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{b.title}</p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">{b.startTime.slice(0, 5)}–{b.endTime.slice(0, 5)} • {FIXED_BLOCK_LABEL[b.kind]}{b.location ? ` • ${b.location}` : ''}</p>
                    </div>
                    <div className="flex shrink-0 gap-0.5">
                      <button className="icon-btn !h-8 !w-8" onClick={() => void setActive(b.id, !b.active)} aria-label={b.active ? `Desativar ${b.title}` : `Ativar ${b.title}`} title={b.active ? 'Desativar' : 'Ativar'}><Power className="h-3.5 w-3.5" aria-hidden="true" /></button>
                      {confirmId === b.id
                        ? <button className="btn-danger !min-h-8 !px-2 text-[11px]" onClick={() => void remove(b.id).then(() => setConfirmId(null))}>Excluir?</button>
                        : <button className="icon-btn !h-8 !w-8" onClick={() => setConfirmId(b.id)} aria-label={`Excluir ${b.title}`} title="Excluir"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
