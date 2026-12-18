import { useEffect, useMemo, useState } from 'react';
import { Bus, Check, Church, Clock, Plus, Power, Trash2, X } from 'lucide-react';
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

const PRESETS: Array<{ label: string; icon: typeof Bus; title: string; kind: FixedBlockKind; weekdays: number[]; startTime: string; endTime: string; location?: string }> = [
  { label: 'Aulas IFBA', icon: Clock, title: 'Aulas no IFBA', kind: 'class', weekdays: [1, 2, 3, 4, 5], startTime: '07:30', endTime: '17:00', location: 'IFBA' },
  { label: 'Ônibus ida', icon: Bus, title: 'Ônibus para o IFBA', kind: 'commute', weekdays: [1, 2, 3, 4, 5], startTime: '06:10', endTime: '07:20' },
  { label: 'Ônibus volta', icon: Bus, title: 'Ônibus de volta', kind: 'commute', weekdays: [1, 2, 3, 4, 5], startTime: '17:10', endTime: '18:20' },
  { label: 'Igreja (domingo)', icon: Church, title: 'Igreja', kind: 'commitment', weekdays: [0], startTime: '18:00', endTime: '20:00' },
];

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
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button key={p.label} className="chip !min-h-9" onClick={() => { setForm({ title: p.title, kind: p.kind, weekdays: p.weekdays, startTime: p.startTime, endTime: p.endTime, location: p.location ?? '', subjectId: '' }); setOpen(true); }}>
              <p.icon className="h-3.5 w-3.5" aria-hidden="true" /> {p.label}
            </button>
          ))}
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
