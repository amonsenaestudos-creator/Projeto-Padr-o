import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  BODY_METRICS, addBodyAssessment, bodyMetricValue, deleteBodyAssessment, listBodyAssessments, metricChange, metricSeries, parseMeasure,
  updateBodyAssessment, validateBodyInput,
  type BodyAssessment, type BodyAssessmentInput, type BodyMetric,
} from '@/services/selfCare';
import { formatDateBR, todayISO } from '@/utils/date';

const FIELDS: Array<{ metric: BodyMetric; key: keyof BodyForm }> = [
  { metric: 'weight', key: 'weight' },
  { metric: 'body_fat', key: 'bodyFat' },
  { metric: 'waist', key: 'waist' },
  { metric: 'hip', key: 'hip' },
  { metric: 'chest', key: 'chest' },
  { metric: 'arm', key: 'arm' },
  { metric: 'thigh', key: 'thigh' },
];

interface BodyForm {
  measuredOn: string;
  weight: string;
  bodyFat: string;
  waist: string;
  hip: string;
  chest: string;
  arm: string;
  thigh: string;
  notes: string;
}

const emptyForm = (): BodyForm => ({
  measuredOn: todayISO(), weight: '', bodyFat: '', waist: '', hip: '', chest: '', arm: '', thigh: '', notes: '',
});

const formFrom = (item: BodyAssessment): BodyForm => ({
  measuredOn: item.measuredOn,
  weight: item.weight != null ? String(item.weight) : '',
  bodyFat: item.bodyFat != null ? String(item.bodyFat) : '',
  waist: item.waist != null ? String(item.waist) : '',
  hip: item.hip != null ? String(item.hip) : '',
  chest: item.chest != null ? String(item.chest) : '',
  arm: item.arm != null ? String(item.arm) : '',
  thigh: item.thigh != null ? String(item.thigh) : '',
  notes: item.notes,
});

const metricInfo = (metric: BodyMetric) => BODY_METRICS.find((m) => m.value === metric)!;

function MetricChart({ assessments, metric }: { assessments: BodyAssessment[]; metric: BodyMetric }) {
  const info = metricInfo(metric);
  const series = useMemo(() => metricSeries(assessments, metric), [assessments, metric]);
  if (series.length === 0) {
    return <p className="rounded-[12px] border border-dashed border-[var(--border)] px-3 py-6 text-center text-xs text-[var(--text-muted)]">Sem registros de {info.label.toLowerCase()} ainda.</p>;
  }
  const W = 320; const H = 120; const PAD = 14;
  const values = series.map((p) => p.value);
  const min = Math.min(...values); const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) => (series.length === 1 ? W / 2 : PAD + (i * (W - PAD * 2)) / (series.length - 1));
  const y = (v: number) => H - PAD - ((v - min) / span) * (H - PAD * 2);
  const points = series.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const first = series[0]!; const last = series[series.length - 1]!;
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Evolução de ${info.label}: de ${first.value} para ${last.value} ${info.unit}`} className="h-32 w-full">
        <line x1={PAD} y1={H - PAD} x2={W - PAD} y2={H - PAD} stroke="var(--border)" strokeWidth="1" />
        {series.length > 1 && <polyline points={points} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
        {series.map((p, i) => <circle key={`${p.date}-${i}`} cx={x(i)} cy={y(p.value)} r="3.5" fill="var(--accent)" />)}
        <text x={PAD} y={11} fontSize="10" fill="var(--text-muted)">{max} {info.unit}</text>
        <text x={PAD} y={H - 3} fontSize="10" fill="var(--text-muted)">{min} {info.unit}</text>
      </svg>
      <figcaption className="mt-1 flex flex-wrap justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <span>{formatDateBR(first.date)}</span>
        <span>{formatDateBR(last.date)} · último: <strong className="text-[var(--text)]">{last.value} {info.unit}</strong></span>
      </figcaption>
    </figure>
  );
}

export function BodyAssessmentsPanel() {
  const [items, setItems] = useState<BodyAssessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState<BodyForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [chartMetric, setChartMetric] = useState<BodyMetric>('weight');

  const reload = useCallback(async () => {
    setItems(await listBodyAssessments());
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const list = await listBodyAssessments();
        if (alive) setItems(list);
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : 'Não foi possível carregar as avaliações.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const update = (key: keyof BodyForm, value: string) => { setForm((prev) => ({ ...prev, [key]: value })); setNotice(null); };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const input: BodyAssessmentInput = { measuredOn: form.measuredOn, notes: form.notes };
    for (const field of FIELDS) {
      const parsed = parseMeasure(form[field.key]);
      if (Number.isNaN(parsed)) { setError(`${metricInfo(field.metric).label}: informe um número válido.`); return; }
      input[field.metric] = parsed;
    }
    const validation = validateBodyInput(input);
    if (validation) { setError(validation); return; }
    setSaving(true);
    try {
      if (editingId) {
        await updateBodyAssessment(editingId, input);
        setNotice('Avaliação atualizada.');
      } else {
        await addBodyAssessment(input);
        setNotice('Avaliação registrada.');
      }
      setForm(emptyForm());
      setEditingId(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a avaliação.');
    } finally {
      setSaving(false);
    }
  };

  const edit = (item: BodyAssessment) => {
    setEditingId(item.id);
    setForm(formFrom(item));
    setError(null);
    setNotice(null);
  };

  const remove = async (id: string) => {
    setError(null);
    try {
      await deleteBodyAssessment(id);
      setConfirmId(null);
      if (editingId === id) { setEditingId(null); setForm(emptyForm()); }
      setNotice('Registro excluído.');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir o registro.');
    }
  };

  const change = useMemo(() => metricChange(items, chartMetric), [items, chartMetric]);
  const info = metricInfo(chartMetric);

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
      <section className="card p-5">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="text-base font-semibold">{editingId ? 'Editar avaliação' : 'Nova avaliação física'}</h2>
        </div>
        <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
          Acompanhamento pessoal, sem diagnóstico nem meta automática. Preencha só o que você mediu.
        </p>
        <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-3">
          <label className="block sm:max-w-[200px]">
            <span className="label">Data *</span>
            <input type="date" className="input" value={form.measuredOn} onChange={(e) => update('measuredOn', e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {FIELDS.map((field) => {
              const m = metricInfo(field.metric);
              return (
                <label key={field.metric} className="block">
                  <span className="label">{m.label} ({m.unit})</span>
                  <input
                    className="input"
                    inputMode="decimal"
                    placeholder="—"
                    aria-label={`${m.label} em ${m.unit}`}
                    value={form[field.key]}
                    onChange={(e) => update(field.key, e.target.value)}
                  />
                </label>
              );
            })}
          </div>
          <label className="block">
            <span className="label">Observações</span>
            <textarea className="input min-h-[64px] resize-y" maxLength={400} placeholder="Ex.: medido em jejum, mesma fita" value={form.notes} onChange={(e) => update('notes', e.target.value)} />
          </label>
          {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
          {notice && <p role="status" className="text-sm text-[var(--ok)]">{notice}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn-primary" disabled={saving}>
              <Plus className="h-4 w-4" aria-hidden="true" /> {saving ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Registrar avaliação'}
            </button>
            {editingId && (
              <button type="button" className="btn-secondary" onClick={() => { setEditingId(null); setForm(emptyForm()); }}>
                <X className="h-4 w-4" aria-hidden="true" /> Cancelar edição
              </button>
            )}
          </div>
        </form>
      </section>

      <div className="space-y-5">
        <section className="card p-5" aria-label="Evolução das medidas">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">Evolução</h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">Gráfico simples só com os seus registros.</p>
            </div>
            <label className="min-w-[150px]">
              <span className="label">Medida</span>
              <select className="input !min-h-9 text-sm" value={chartMetric} aria-label="Medida do gráfico" onChange={(e) => setChartMetric(e.target.value as BodyMetric)}>
                {BODY_METRICS.map((m) => <option key={m.value} value={m.value}>{m.label} ({m.unit})</option>)}
              </select>
            </label>
          </div>
          <div className="mt-3"><MetricChart assessments={items} metric={chartMetric} /></div>
          {change && (
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              {change.delta === 0
                ? `Sem variação de ${info.label.toLowerCase()} entre o primeiro e o último registro.`
                : `${info.label}: ${change.delta > 0 ? '+' : ''}${change.delta} ${info.unit} desde o primeiro registro (${change.first} → ${change.last} ${info.unit}).`}
            </p>
          )}
        </section>

        <section className="card p-5" aria-label="Histórico de avaliações">
          <h2 className="text-base font-semibold">Histórico ({items.length})</h2>
          {loading && <p className="mt-3 flex items-center gap-2 text-sm text-[var(--text-muted)]"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Carregando…</p>}
          {!loading && items.length === 0 && (
            <p className="mt-3 rounded-[12px] border border-dashed border-[var(--border)] px-3 py-4 text-sm text-[var(--text-muted)]">Nenhum registro ainda. A primeira avaliação pode ter só o peso ou uma medida.</p>
          )}
          <ul className="mt-3 space-y-2">
            {items.map((item) => {
              const measures = BODY_METRICS.filter((m) => bodyMetricValue(item, m.value) != null);
              return (
                <li key={item.id} className="rounded-[13px] border border-[var(--border)] bg-[var(--bg-muted)] p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{formatDateBR(item.measuredOn)}</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {measures.map((m) => <span key={m.value} className="badge badge-neutral">{m.label}: {bodyMetricValue(item, m.value)} {m.unit}</span>)}
                      </div>
                      {item.notes && <p className="mt-1.5 text-xs leading-5 text-[var(--text-muted)]">{item.notes}</p>}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button type="button" className="icon-btn !h-8 !w-8" onClick={() => edit(item)} aria-label={`Editar avaliação de ${formatDateBR(item.measuredOn)}`} title="Editar"><Pencil className="h-3.5 w-3.5" aria-hidden="true" /></button>
                      <button type="button" className="icon-btn !h-8 !w-8 text-[var(--danger)]" onClick={() => setConfirmId(item.id)} aria-label={`Excluir avaliação de ${formatDateBR(item.measuredOn)}`} title="Excluir"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
                    </div>
                  </div>
                  {confirmId === item.id && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-[10px] border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-2.5 py-2 text-xs">
                      <span>Excluir este registro? Não dá para desfazer.</span>
                      <button type="button" className="btn-secondary !min-h-7 !px-2 !text-[11px]" onClick={() => void remove(item.id)}>Confirmar exclusão</button>
                      <button type="button" className="btn-ghost !min-h-7 !px-2 !text-[11px]" onClick={() => setConfirmId(null)}>Cancelar</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
