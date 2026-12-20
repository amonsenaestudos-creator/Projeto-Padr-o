import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAcademicsStore } from '@/stores/academicsStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { academicStatus, computeAttendance, computeAverage } from '@/services/academics';
import type { SubjectWithData, FormulaType, AttendanceRow } from '@/types';
import { cn, todayISO } from '@/utils/date';
import { PageHeader } from '@/components/ui';
import { SkeletonList } from '@/components/ui';
import { LinkedKnowledge } from '@/components/LinkedKnowledge';

const COLORS = ['#63b995', '#7f9fd4', '#c9a45f', '#c47a7a', '#a48fd0', '#8a9aa5'];
const formulaLabel: Record<FormulaType, string> = { arithmetic: 'Média aritmética', weighted: 'Média ponderada', sum: 'Soma de pontos', custom: 'Fórmula personalizada' };
const statusMeta = {
  ok: { label: 'Em dia', cls: 'badge-completed' },
  attention: { label: 'Atenção', cls: 'badge-medium' },
  urgent: { label: 'Urgente', cls: 'badge-danger' },
  insufficient: { label: 'Dados insuficientes', cls: 'badge-neutral' },
} as const;
const gradeTypes = ['prova', 'trabalho', 'atividade', 'participacao', 'outro'];

const schema = z.object({
  name: z.string().min(1, 'Informe o nome da disciplina.').max(120),
  teacherName: z.string().max(120).optional().default(''),
  period: z.string().max(60).optional().default(''),
  workloadHours: z.string().optional().default(''),
  color: z.string().default(COLORS[0]!),
  formulaType: z.enum(['arithmetic', 'weighted', 'sum', 'custom']),
  formulaText: z.string().max(200).optional().default(''),
  minGrade: z.string().default('6'),
  description: z.string().max(600).optional().default(''),
});
type FormValues = z.infer<typeof schema>;

export function StudiesPage() {
  const subjects = useAcademicsStore((s) => s.subjects);
  const loading = useAcademicsStore((s) => s.loading);
  const createSubject = useAcademicsStore((s) => s.createSubject);
  const updateSubject = useAcademicsStore((s) => s.updateSubject);
  const deleteSubject = useAcademicsStore((s) => s.deleteSubject);
  const addGrade = useAcademicsStore((s) => s.addGrade);
  const deleteGrade = useAcademicsStore((s) => s.deleteGrade);
  const addAttendance = useAcademicsStore((s) => s.addAttendance);
  const minAttendance = Number(useSettingsStore((s) => s.values.attendance_min_percent ?? '75')) || 75;

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SubjectWithData | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [periodFilter, setPeriodFilter] = useState<string>('all');

  const periods = useMemo(() => {
    const set = new Set<string>();
    for (const s of subjects) if (s.period.trim()) set.add(s.period.trim());
    return Array.from(set).sort((a, b) => b.localeCompare(a, 'pt-BR', { numeric: true }));
  }, [subjects]);
  const visibleSubjects = useMemo(
    () => (periodFilter === 'all' ? subjects : subjects.filter((s) => s.period.trim() === periodFilter)),
    [subjects, periodFilter],
  );

  const summary = useMemo(() => {
    let ok = 0, attention = 0, insufficient = 0;
    for (const s of visibleSubjects) {
      const st = academicStatus(computeAverage(s).value, s.minGrade);
      if (st === 'ok') ok++;
      else if (st === 'insufficient') insufficient++;
      else attention++;
    }
    return { ok, attention, insufficient };
  }, [visibleSubjects]);

  const closeForm = () => { setFormOpen(false); setEditing(null); };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Acadêmico"
        title="Estudos"
        description={(
          <>
            Disciplinas, notas e frequência, sem inventar resultados.{' '}
            <span className="text-[var(--text-soft)]">Começando um novo período (ex.: 2º ano)? Crie as disciplinas com o novo período no campo “Período”. As anteriores continuam guardadas, use o filtro para alternar entre elas.</span>
          </>
        )}
        actions={(
          <button type="button" className="btn-primary" onClick={() => { setEditing(null); setFormOpen(true); }} aria-expanded={formOpen || !!editing}>
            Nova disciplina
          </button>
        )}
      />

      {periods.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar por período acadêmico">
          <span className="text-xs font-medium text-[var(--text-muted)]">Período:</span>
          <button type="button" className={cn('chip !min-h-8 !px-3 !text-xs', periodFilter === 'all' && 'chip-active')} aria-pressed={periodFilter === 'all'} onClick={() => setPeriodFilter('all')}>
            Todos ({subjects.length})
          </button>
          {periods.map((p) => (
            <button key={p} type="button" className={cn('chip !min-h-8 !px-3 !text-xs', periodFilter === p && 'chip-active')} aria-pressed={periodFilter === p} onClick={() => setPeriodFilter(p)}>
              {p} ({subjects.filter((s) => s.period.trim() === p).length})
            </button>
          ))}
        </div>
      )}

      {subjects.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          <MiniStat label="Em dia" value={summary.ok} tone="ok" />
          <MiniStat label="Precisam de atenção" value={summary.attention} tone="warn" />
          <MiniStat label="Sem dados suficientes" value={summary.insufficient} />
        </div>
      )}

      {(formOpen || editing) && (
        <div className="card p-5 md:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="section-title">{editing ? 'Edição' : 'Cadastro'}</p>
              <h2 className="mt-1.5 text-lg font-semibold">{editing ? 'Editar disciplina' : 'Nova disciplina'}</h2>
            </div>
            <button className="btn-ghost text-xs" onClick={closeForm}>Fechar</button>
          </div>
          <SubjectForm
            initial={editing}
            onCancel={closeForm}
            onSubmit={async (v) => {
              const input = {
                name: v.name, teacherName: v.teacherName, description: v.description, period: v.period,
                workloadHours: v.workloadHours.trim() ? Number(v.workloadHours) : null,
                color: v.color, formulaType: v.formulaType, formulaText: v.formulaText,
                minGrade: Number(v.minGrade.replace(',', '.')) || 6,
              };
              if (editing) { await updateSubject(editing.id, input); closeForm(); }
              else { await createSubject(input); closeForm(); }
            }}
          />
        </div>
      )}

      <div className="space-y-3">
        {loading && <div role="status" aria-label="Carregando"><SkeletonList rows={2} /></div>}

        {!loading && subjects.length === 0 && (
          <div className="card p-8 text-center">
            <p className="text-base font-semibold">Nenhuma disciplina cadastrada</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-[var(--text-muted)]">
              Cadastre suas matérias, escolha como a média é calculada e registre avaliações e presenças.
            </p>
            <button className="btn-primary mt-4" onClick={() => { setEditing(null); setFormOpen(true); }}>Cadastrar primeira disciplina</button>
          </div>
        )}

        {!loading && visibleSubjects.map((s) => (
          <SubjectCard
            key={s.id}
            subject={s}
            open={openId === s.id}
            minAttendance={minAttendance}
            confirmId={confirmId}
            onToggle={() => setOpenId(openId === s.id ? null : s.id)}
            onEdit={() => { setEditing(s); setFormOpen(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
            onDelete={() => setConfirmId(s.id)}
            onCancelDelete={() => setConfirmId(null)}
            onConfirmDelete={async () => { await deleteSubject(s.id); setConfirmId(null); }}
            onAddGrade={(g) => addGrade(s.id, g)}
            onDeleteGrade={deleteGrade}
            onAttendance={(date, status) => addAttendance(s.id, date, status)}
          />
        ))}
      </div>
    </div>
  );
}

function SubjectCard({ subject: s, open, minAttendance, confirmId, onToggle, onEdit, onDelete, onCancelDelete, onConfirmDelete, onAddGrade, onDeleteGrade, onAttendance }: {
  subject: SubjectWithData;
  open: boolean;
  minAttendance: number;
  confirmId: string | null;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onAddGrade: (g: { name: string; score: number | null; maxScore: number; weight: number; date: string | null; type: string }) => Promise<void>;
  onDeleteGrade: (id: string) => Promise<void>;
  onAttendance: (date: string, status: AttendanceRow['status']) => Promise<void>;
}) {
  const avg = computeAverage(s);
  const status = academicStatus(avg.value, s.minGrade);
  const sm = statusMeta[status];
  const att = computeAttendance(s);
  const attLow = att.pct !== null && att.pct < minAttendance;

  return (
    <article className="card p-4 md:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden="true" />
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold">{s.name}</h3>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {[s.teacherName, s.period, s.workloadHours ? `${s.workloadHours}h` : ''].filter(Boolean).join(' • ') || 'Sem detalhes adicionais'}
            </p>
            <p className="mt-1 text-xs text-[var(--text-soft)]">{formulaLabel[s.rule?.formulaType ?? 'weighted']} • mínima {s.minGrade.toFixed(1).replace('.', ',')}</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-[11px] text-[var(--text-muted)]">Média</p>
            <p className="text-2xl font-semibold tracking-tight">{avg.label}</p>
          </div>
          <span className={cn('badge', sm.cls)}>{sm.label}</span>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[var(--text-muted)]">
        <span>Frequência: {att.pct === null ? 'sem registros' : `${att.pct}%`}{att.pct !== null && <span className={cn('ml-1', attLow ? 'text-[var(--danger)]' : 'text-[var(--ok)]')}>({attLow ? `abaixo de ${minAttendance}%` : 'ok'})</span>}</span>
        <span>{s.grades.length} {s.grades.length === 1 ? 'avaliação' : 'avaliações'}</span>
        <span>{att.present} P • {att.absent} F{att.justified > 0 ? ` • ${att.justified} J` : ''}</span>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button className="btn-secondary px-3 py-1.5 text-xs" onClick={onToggle}>{open ? 'Fechar detalhes' : 'Notas e frequência'}</button>
        <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={onEdit}>Editar</button>
        {confirmId === s.id ? (
          <span className="inline-flex items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-2.5 py-1 text-xs">
            <span>Excluir disciplina e notas?</span>
            <button className="font-medium text-[var(--danger)] hover:underline" onClick={onConfirmDelete}>Sim</button>
            <button className="text-[var(--text-muted)] hover:underline" onClick={onCancelDelete}>Não</button>
          </span>
        ) : (
          <button className="btn-ghost ml-auto px-2.5 py-1.5 text-xs text-[var(--danger)]" onClick={onDelete}>Excluir</button>
        )}
      </div>

      {open && (
        <>
          <div className="mt-5 grid gap-5 border-t border-[var(--border)] pt-5 lg:grid-cols-2">
            <GradeSection subject={s} onAddGrade={onAddGrade} onDeleteGrade={onDeleteGrade} />
            <AttendanceSection subject={s} onAttendance={onAttendance} />
          </div>
          <div className="mt-5 border-t border-[var(--border)] pt-4">
            <LinkedKnowledge targetType="subject" targetId={s.id} />
          </div>
        </>
      )}
    </article>
  );
}

function GradeSection({ subject, onAddGrade, onDeleteGrade }: {
  subject: SubjectWithData;
  onAddGrade: (g: { name: string; score: number | null; maxScore: number; weight: number; date: string | null; type: string; unit?: string }) => Promise<void>;
  onDeleteGrade: (id: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [score, setScore] = useState('');
  const [maxScore, setMaxScore] = useState('10');
  const [weight, setWeight] = useState('1');
  const [date, setDate] = useState('');
  const [type, setType] = useState('prova');
  const [unit, setUnit] = useState('1ª Unidade');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const units = ['1ª Unidade', '2ª Unidade', '3ª Unidade'];
  const unitAverage = (u: string) => {
    const grades = subject.grades.filter((g) => (g.unit || 'Sem unidade') === u && g.score !== null);
    if (grades.length === 0) return null;
    const total = grades.reduce((sum, g) => sum + (g.score! / g.maxScore) * 10 * g.weight, 0);
    const weights = grades.reduce((sum, g) => sum + g.weight, 0);
    return weights > 0 ? total / weights : null;
  };

  const submit = async () => {
    if (!name.trim()) { setError('Informe o nome da avaliação.'); return; }
    const max = Number(maxScore.replace(',', '.')) || 10;
    const w = Number(weight.replace(',', '.')) || 1;
    const sc = score.trim() === '' ? null : Number(score.replace(',', '.'));
    if (sc !== null && (Number.isNaN(sc) || sc < 0)) { setError('Nota inválida.'); return; }
    if (w <= 0 || max <= 0) { setError('Nota máxima e peso devem ser maiores que zero.'); return; }
    setError(null); setBusy(true);
    try {
      await onAddGrade({ name: name.trim(), score: sc, maxScore: max, weight: w, date: date || null, type, unit });
      setName(''); setScore(''); setMaxScore('10'); setWeight('1'); setDate('');
    } finally { setBusy(false); }
  };

  const quickAdd = (u: string) => {
    setUnit(u);
    const count = subject.grades.filter((g) => (g.unit || 'Sem unidade') === u).length;
    setName(`${u} • Avaliação ${count + 1}`);
  };

  const grouped = units.map((u) => ({ unit: u, grades: subject.grades.filter((g) => (g.unit || 'Sem unidade') === u) }));
  const loose = subject.grades.filter((g) => !units.includes(g.unit || 'Sem unidade'));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold">Notas por unidade (SUAP)</h4>
          <p className="mt-1 text-xs text-[var(--text-muted)]">Padrão: 3 unidades × 3 avaliações de 10,0. Uma avaliação pode ser subdividida em mais lançamentos com o mesmo nome.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {units.map((u) => (
            <button key={u} type="button" className="chip !min-h-8 !px-2.5 text-[11px]" onClick={() => quickAdd(u)} title={`Lançar avaliação na ${u}`}>
              + {u.replace(' Unidade', 'ª')}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {grouped.map(({ unit: u, grades }) => {
          const avg = unitAverage(u);
          return (
            <div key={u} className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-3">
              <p className="text-xs font-semibold">{u}</p>
              <p className="mt-1 text-lg font-semibold tabular">{avg === null ? '—' : avg.toFixed(1).replace('.', ',')}</p>
              <div className="mt-2 space-y-1">
                {[0, 1, 2].map((i) => {
                  const g = grades[i];
                  return (
                    <p key={i} className="truncate text-[11px] text-[var(--text-muted)]">
                      {g ? `${g.name.replace(`${u} • `, '')}: ${g.score === null ? '—' : g.score.toFixed(1).replace('.', ',')}` : `Avaliação ${i + 1}: não lançada`}
                    </p>
                  );
                })}
                {grades.length > 3 && <p className="text-[11px] font-medium text-[var(--accent)]">+{grades.length - 3} subdivisão(ões)</p>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 space-y-1.5">
        {loose.length > 0 && (
          <>
            <p className="text-xs font-semibold text-[var(--text-muted)]">Sem unidade definida</p>
            {loose.map((g) => (
              <div key={g.id} className="flex items-center justify-between gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] px-3 py-2">
                <p className="min-w-0 truncate text-xs">{g.name}, {g.score === null ? 'não avaliada' : `${g.score}/${g.maxScore}`}</p>
                <button className="shrink-0 text-xs text-[var(--danger)] hover:underline" onClick={() => onDeleteGrade(g.id)}>Remover</button>
              </div>
            ))}
          </>
        )}
        {subject.grades.length === 0 && (
          <p className="rounded-[14px] border border-dashed border-[var(--border)] px-3 py-3 text-sm text-[var(--text-muted)]">Nenhuma avaliação lançada. Use os atalhos de unidade acima.</p>
        )}
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <select className="input sm:col-span-2" value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Unidade">
          {units.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
        <input className="input sm:col-span-2" placeholder="Nome da avaliação (ex.: Prova 1)" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome da avaliação" />
        <input className="input" placeholder="Nota (vazio = não avaliada)" inputMode="decimal" value={score} onChange={(e) => setScore(e.target.value)} aria-label="Nota" />
        <input className="input" placeholder="Nota máxima" inputMode="decimal" value={maxScore} onChange={(e) => setMaxScore(e.target.value)} aria-label="Nota máxima" />
        <input className="input" placeholder="Peso" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} aria-label="Peso" />
        <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Data da avaliação" />
        <select className="input" value={type} onChange={(e) => setType(e.target.value)} aria-label="Tipo de avaliação">
          {gradeTypes.map((t) => <option key={t} value={t}>{t === 'prova' ? 'Prova' : t === 'trabalho' ? 'Trabalho' : t === 'atividade' ? 'Atividade' : t === 'participacao' ? 'Participação' : 'Outro'}</option>)}
        </select>
        <button className="btn-secondary" onClick={submit} disabled={busy}>{busy ? 'Salvando...' : 'Adicionar nota'}</button>
      </div>
      {error && <p className="mt-2 text-xs text-[var(--danger)]">{error}</p>}
    </div>
  );
}

function AttendanceSection({ subject, onAttendance }: { subject: SubjectWithData; onAttendance: (date: string, status: AttendanceRow['status']) => Promise<void> }) {
  const [date, setDate] = useState(todayISO());
  const [busy, setBusy] = useState(false);
  const att = computeAttendance(subject);
  const register = async (status: AttendanceRow['status']) => {
    if (!date) return;
    setBusy(true);
    try { await onAttendance(date, status); } finally { setBusy(false); }
  };
  return (
    <div>
      <h4 className="text-sm font-semibold">Frequência</h4>
      <p className="mt-1 text-xs text-[var(--text-muted)]">Presenças divididas por presenças + faltas. Justificadas ficam fora do cálculo.</p>

      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--bg-muted)]">
        <div className="h-full rounded-full bg-[var(--accent)] transition-all duration-300" style={{ width: `${att.pct ?? 0}%` }} />
      </div>
      <p className="mt-2 text-xs text-[var(--text-muted)]">
        {att.pct === null ? 'Sem registros de presença.' : `${att.pct}% de presença • ${att.present} presentes, ${att.absent} faltas, ${att.justified} justificadas`}
      </p>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Data da aula" />
        <div className="flex gap-2">
          <button className="btn-secondary flex-1 px-3 text-xs" disabled={busy} onClick={() => register('present')}>Presente</button>
          <button className="btn-secondary flex-1 px-3 text-xs" disabled={busy} onClick={() => register('absent')}>Falta</button>
          <button className="btn-secondary flex-1 px-3 text-xs" disabled={busy} onClick={() => register('justified')}>Justificada</button>
        </div>
      </div>

      {subject.attendance.length > 0 && (
        <div className="mt-3 max-h-44 space-y-1.5 overflow-y-auto pr-1">
          {subject.attendance.slice(0, 12).map((a) => (
            <div key={a.id} className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg-muted)] px-3 py-1.5 text-xs">
              <span>{a.date.split('-').reverse().join('/')}</span>
              <span className={a.status === 'present' ? 'text-[var(--ok)]' : a.status === 'absent' ? 'text-[var(--danger)]' : 'text-[var(--warn)]'}>
                {a.status === 'present' ? 'Presente' : a.status === 'absent' ? 'Falta' : 'Justificada'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SubjectForm({ initial, onCancel, onSubmit }: {
  initial: SubjectWithData | null;
  onCancel: () => void;
  onSubmit: (v: FormValues) => Promise<void>;
}) {
  const [submitting, setSubmitting] = useState(false);
  const { register, handleSubmit, watch, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: initial ? {
      name: initial.name, teacherName: initial.teacherName, period: initial.period,
      workloadHours: initial.workloadHours == null ? '' : String(initial.workloadHours),
      color: initial.color, formulaType: initial.rule?.formulaType ?? 'weighted',
      formulaText: initial.rule?.formulaText ?? '', minGrade: String(initial.minGrade), description: initial.description,
    } : { name: '', teacherName: '', period: '', workloadHours: '', color: COLORS[0]!, formulaType: 'weighted', formulaText: '', minGrade: '6', description: '' },
  });
  const formulaType = watch('formulaType');

  return (
    <form className="space-y-4" onSubmit={handleSubmit(async (v) => { setSubmitting(true); try { await onSubmit(v); } finally { setSubmitting(false); } })}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="sub-name">Nome *</label>
          <input id="sub-name" className="input" placeholder="Ex.: Matemática" {...register('name')} />
          {errors.name && <p className="mt-1 text-xs text-[var(--danger)]">{errors.name.message}</p>}
        </div>
        <div>
          <label className="label" htmlFor="sub-teacher">Professor(a)</label>
          <input id="sub-teacher" className="input" placeholder="Opcional" {...register('teacherName')} />
        </div>
        <div>
          <label className="label" htmlFor="sub-period">Período / unidade</label>
          <input id="sub-period" className="input" placeholder="Ex.: 1º bimestre" {...register('period')} />
        </div>
        <div>
          <label className="label" htmlFor="sub-workload">Carga horária (h)</label>
          <input id="sub-workload" className="input" inputMode="numeric" placeholder="Opcional" {...register('workloadHours')} />
        </div>
        <div>
          <label className="label" htmlFor="sub-color">Cor de identificação</label>
          <select id="sub-color" className="input" {...register('color')}>
            <option value={COLORS[0]}>Verde-sálvia</option>
            <option value={COLORS[1]}>Azul sereno</option>
            <option value={COLORS[2]}>Âmbar suave</option>
            <option value={COLORS[3]}>Rosa suave</option>
            <option value={COLORS[4]}>Lilás suave</option>
            <option value={COLORS[5]}>Cinza azulado</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="sub-min">Média mínima</label>
          <input id="sub-min" className="input" inputMode="decimal" {...register('minGrade')} />
        </div>
        <div>
          <label className="label" htmlFor="sub-formula">Cálculo da média</label>
          <select id="sub-formula" className="input" {...register('formulaType')}>
            <option value="weighted">Média ponderada</option>
            <option value="arithmetic">Média aritmética</option>
            <option value="sum">Soma de pontos</option>
            <option value="custom">Fórmula personalizada</option>
          </select>
        </div>
        {formulaType === 'custom' && (
          <div>
            <label className="label" htmlFor="sub-expr">Fórmula (n1, n2… = notas na escala 0–10)</label>
            <input id="sub-expr" className="input" placeholder="Ex.: (n1 + 2*n2) / 3" {...register('formulaText')} />
          </div>
        )}
      </div>
      <div>
        <label className="label" htmlFor="sub-desc">Descrição</label>
        <textarea id="sub-desc" className="input min-h-[70px] resize-y py-3" placeholder="Opcional" {...register('description')} />
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary" disabled={submitting}>{submitting ? 'Salvando...' : initial ? 'Salvar alterações' : 'Criar disciplina'}</button>
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={submitting}>Cancelar</button>
      </div>
    </form>
  );
}

function MiniStat({ label, value, tone = 'default' }: { label: string; value: number; tone?: 'default' | 'ok' | 'warn' }) {
  const cls = tone === 'ok' ? 'text-[var(--ok)]' : tone === 'warn' ? 'text-[var(--warn)]' : 'text-[var(--text)]';
  return (
    <div className="panel px-4 py-4">
      <p className="text-xs text-[var(--text-muted)]">{label}</p>
      <p className={cn('mt-2 text-2xl font-semibold tracking-tight', cls)}>{value}</p>
    </div>
  );
}
