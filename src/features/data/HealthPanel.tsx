import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, CalendarPlus, CheckCircle2, Info, Loader2, RefreshCw, ShieldCheck, Undo2, Upload, Wrench, XCircle,
} from 'lucide-react';
import { cn, todayISO } from '@/utils/date';
import { useEventStore } from '@/stores/eventStore';
import { useTaskStore } from '@/stores/taskStore';
import {
  applyIcsImport, loadExistingForIcsImport, planIcsImport, undoIcsImport,
  type IcsImportPlan, type IcsImportResult,
} from '@/services/icsImport';
import {
  SEVERITY_LABEL, fixDiagnosticIssue, runDiagnostic,
  type DiagnosticFixResult, type DiagnosticIssue, type DiagnosticReport, type DiagnosticSeverity,
} from '@/services/diagnostics';

const SEVERITY_STYLE: Record<DiagnosticSeverity, { box: string; icon: typeof Info }> = {
  critical: { box: 'border-[color-mix(in_srgb,var(--danger)_45%,var(--border))] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)]', icon: XCircle },
  warning: { box: 'border-[color-mix(in_srgb,var(--warn,#f59e0b)_45%,var(--border))] bg-[color-mix(in_srgb,var(--warn,#f59e0b)_8%,transparent)]', icon: AlertTriangle },
  info: { box: 'border-[var(--border)] bg-[var(--bg-subtle)]', icon: Info },
};

async function reloadAffected(): Promise<void> {
  const today = todayISO();
  const end = new Date(today + 'T00:00:00');
  end.setDate(end.getDate() + 6);
  const weekEnd = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
  await Promise.allSettled([
    useEventStore.getState().loadRange(today, weekEnd),
    useTaskStore.getState().load(),
  ]);
}

/**
 * Integridade dos dados: importação de calendário .ics e diagnóstico com
 * correções reversíveis. Fica em arquivo próprio para não engordar o DataPage.
 */
export function HealthPanel() {
  return (
    <div className="space-y-4">
      <IcsImportCard />
      <DiagnosticsCard />
    </div>
  );
}

/* ============================ IMPORTAÇÃO .ICS ============================ */

function IcsImportCard() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [plan, setPlan] = useState<IcsImportPlan | null>(null);
  const [result, setResult] = useState<IcsImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const onFile = async (file: File | null) => {
    if (!file) return;
    setError(null); setFeedback(null); setResult(null); setPlan(null); setShowAll(false);
    setFileName(file.name);
    setBusy(true);
    try {
      const text = await file.text();
      const existing = await loadExistingForIcsImport();
      setPlan(planIcsImport(text, existing));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível ler o arquivo.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const confirm = async () => {
    if (!plan) return;
    setBusy(true); setError(null);
    try {
      const outcome = await applyIcsImport(plan);
      setResult(outcome);
      setPlan(null);
      await reloadAffected();
      setFeedback(outcome.created > 0
        ? `${outcome.created} compromisso(s) importado(s)${outcome.failed.length ? `; ${outcome.failed.length} falharam` : ''}.`
        : 'Nenhum compromisso novo foi criado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível importar.');
    } finally {
      setBusy(false);
    }
  };

  const undo = async () => {
    if (!result || result.createdIds.length === 0) return;
    setBusy(true);
    try {
      const outcome = await undoIcsImport(result.createdIds);
      await reloadAffected();
      setResult(null);
      setFeedback(outcome.failed > 0
        ? `${outcome.removed} compromisso(s) enviado(s) para a lixeira; ${outcome.failed} não puderam ser removidos.`
        : `${outcome.removed} compromisso(s) criado(s) pela importação foram enviados para a lixeira.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível desfazer.');
    } finally {
      setBusy(false);
    }
  };

  const visible = plan ? (showAll ? plan.candidates : plan.candidates.slice(0, 8)) : [];

  return (
    <section className="card p-4 md:p-5" aria-labelledby="ics-import-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="ics-import-title" className="flex items-center gap-2 text-[15px] font-semibold">
            <CalendarPlus className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" /> Importar calendário (.ics)
          </h2>
          <p className="mt-1 max-w-2xl text-[13px] leading-5 text-[var(--text-muted)]">
            Traga compromissos do Google Agenda, Outlook ou Apple Calendário baixando o arquivo .ics e escolhendo-o aqui. Nada é enviado a servidores: você vê uma prévia, os duplicados são ignorados e só o que você confirmar é salvo.
          </p>
        </div>
        <div>
          <input ref={inputRef} id="ics-file" type="file" accept=".ics,text/calendar" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0] ?? null)} />
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => inputRef.current?.click()}>
            {busy && !plan ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />} Escolher arquivo .ics
          </button>
        </div>
      </div>

      <p className="mt-2 text-[11.5px] leading-5 text-[var(--text-muted)]">
        Limites: recorrências (RRULE) entram só com a primeira ocorrência; fusos horários (VTIMEZONE) são tratados como horário local do aparelho; convites e alarmes (VALARM) são ignorados. No máximo 2.000 compromissos por arquivo.
      </p>

      {error && <p className="mt-3 rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[var(--danger)]" role="alert">{error}</p>}
      {feedback && <p className="mt-3 text-sm text-[var(--ok)]" role="status">{feedback}</p>}

      {result && result.failed.length > 0 && (
        <div className="mt-3 rounded-[12px] border border-[color-mix(in_srgb,var(--danger)_45%,var(--border))] p-3 text-[12.5px]" role="alert">
          <p className="font-medium text-[var(--danger)]">Falhas parciais na importação</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[var(--text-muted)]">
            {result.failed.slice(0, 6).map((item, index) => <li key={`${item.title}-${index}`}>{item.title}: {item.error}</li>)}
          </ul>
        </div>
      )}

      {result && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3 text-[12.5px]">
          <CheckCircle2 className="h-4 w-4 text-[var(--ok)]" aria-hidden="true" />
          <span className="flex-1">{result.created} criado(s){result.failed.length ? ` · ${result.failed.length} falha(s)` : ''}.</span>
          {result.createdIds.length > 0 && (
            <button type="button" className="btn-secondary !min-h-8 !px-2.5 !text-xs" onClick={() => void undo()} disabled={busy}>
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" /> Desfazer importação
            </button>
          )}
        </div>
      )}

      {plan && (
        <div className="mt-4 rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3 md:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">Prévia de “{fileName}”</p>
            <div className="flex flex-wrap gap-1.5 text-[11.5px]">
              <span className="rounded-full border border-[var(--border)] px-2 py-0.5">{plan.summary.newCount} novo(s)</span>
              <span className="rounded-full border border-[var(--border)] px-2 py-0.5">{plan.summary.duplicates} duplicado(s)</span>
              <span className="rounded-full border border-[var(--border)] px-2 py-0.5">{plan.summary.invalid} inválido(s)</span>
            </div>
          </div>

          {plan.warnings.length > 0 && (
            <ul className="mt-2 space-y-1 text-[12px] leading-5 text-[var(--text-muted)]">
              {plan.warnings.map((warning) => <li key={warning} className="flex gap-1.5"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span>{warning}</span></li>)}
            </ul>
          )}

          {plan.candidates.length > 0 && (
            <ul className="mt-3 max-h-72 space-y-1 overflow-y-auto pr-1">
              {visible.map((candidate) => (
                <li key={`${candidate.index}-${candidate.uid}`} className={cn(
                  'flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-[10px] border px-2.5 py-1.5 text-[12.5px]',
                  candidate.status === 'new' && 'border-[var(--border)] bg-[var(--bg-elev)]',
                  candidate.status === 'duplicate' && 'border-[var(--border)] opacity-70',
                  candidate.status === 'invalid' && 'border-[color-mix(in_srgb,var(--danger)_45%,var(--border))]',
                )}>
                  <span className="font-medium">{candidate.title}</span>
                  <span className="text-[var(--text-muted)]">{candidate.startDate.split('-').reverse().join('/')}{candidate.startTime ? ` · ${candidate.startTime}` : ' · dia inteiro'}</span>
                  <span className={cn(
                    'ml-auto rounded-full px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide',
                    candidate.status === 'new' && 'bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--accent)]',
                    candidate.status === 'duplicate' && 'bg-[var(--bg-muted)] text-[var(--text-muted)]',
                    candidate.status === 'invalid' && 'bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] text-[var(--danger)]',
                  )}>
                    {candidate.status === 'new' ? 'Novo' : candidate.status === 'duplicate' ? 'Duplicado' : 'Inválido'}
                  </span>
                  {candidate.reason && <span className="w-full text-[11.5px] leading-4 text-[var(--text-muted)]">{candidate.reason}</span>}
                </li>
              ))}
            </ul>
          )}
          {plan.candidates.length > 8 && (
            <button type="button" className="mt-2 text-[12px] underline decoration-dotted underline-offset-2" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Mostrar menos' : `Mostrar todos os ${plan.candidates.length} itens`}
            </button>
          )}

          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setPlan(null)} disabled={busy}>Cancelar</button>
            <button type="button" className="btn-primary" onClick={() => void confirm()} disabled={busy || plan.summary.newCount === 0}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <CalendarPlus className="h-4 w-4" aria-hidden="true" />}
              Importar {plan.summary.newCount} compromisso(s)
            </button>
          </div>
          {plan.summary.newCount === 0 && <p className="mt-2 text-right text-[11.5px] text-[var(--text-muted)]">Nada novo para importar — duplicados e inválidos não são gravados.</p>}
        </div>
      )}
    </section>
  );
}

/* ============================== DIAGNÓSTICO ============================== */

function DiagnosticsCard() {
  const [report, setReport] = useState<DiagnosticReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [fixBusy, setFixBusy] = useState<string | null>(null);
  const [confirmIssue, setConfirmIssue] = useState<DiagnosticIssue | null>(null);
  const [lastFix, setLastFix] = useState<{ result: DiagnosticFixResult; title: string } | null>(null);

  const run = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      setReport(await runDiagnostic());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível analisar os dados.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void run(); }, [run]);

  const fix = async (issue: DiagnosticIssue) => {
    setConfirmIssue(null);
    setFixBusy(issue.id); setFeedback(null); setError(null);
    try {
      const result = await fixDiagnosticIssue(issue.id);
      setLastFix({ result, title: issue.title });
      setFeedback(result.changed > 0 ? result.description : result.description);
      await reloadAffected();
      await run();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível corrigir.');
    } finally {
      setFixBusy(null);
    }
  };

  const undo = async () => {
    if (!lastFix) return;
    setFixBusy('undo'); setError(null);
    try {
      await lastFix.result.undo();
      setFeedback(`Correção desfeita: “${lastFix.title}” voltou ao estado anterior.`);
      setLastFix(null);
      await reloadAffected();
      await run();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível desfazer a correção.');
    } finally {
      setFixBusy(null);
    }
  };

  return (
    <section className="card p-4 md:p-5" aria-labelledby="diagnostics-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="diagnostics-title" className="flex items-center gap-2 text-[15px] font-semibold">
            <ShieldCheck className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" /> Diagnóstico de integridade
          </h2>
          <p className="mt-1 max-w-2xl text-[13px] leading-5 text-[var(--text-muted)]">
            Procura vínculos quebrados, registros inconsistentes, campos obrigatórios vazios e referências a itens que não existem mais. Cada problema mostra a gravidade e o que fazer. As correções automáticas preservam o conteúdo original e podem ser desfeitas.
          </p>
        </div>
        <button type="button" className="btn-secondary" onClick={() => void run()} disabled={loading || fixBusy !== null}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />} Analisar de novo
        </button>
      </div>

      <p className="mt-2 rounded-[10px] bg-[var(--bg-subtle)] px-3 py-2 text-[11.5px] leading-5 text-[var(--text-muted)]">
        O diagnóstico cobre inconsistências conhecidas dos dados locais. Ele <strong>não</strong> é uma auditoria de segurança nem substitui um backup: mantenha o backup completo em dia.
      </p>

      {error && <p className="mt-3 rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[var(--danger)]" role="alert">{error}</p>}
      {feedback && <p className="mt-3 text-sm text-[var(--ok)]" role="status">{feedback}</p>}

      {lastFix && lastFix.result.changed > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3 text-[12.5px]">
          <Wrench className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          <span className="flex-1">Correção aplicada: {lastFix.result.description}</span>
          <button type="button" className="btn-secondary !min-h-8 !px-2.5 !text-xs" onClick={() => void undo()} disabled={fixBusy !== null}>
            {fixBusy === 'undo' ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />} Desfazer correção
          </button>
        </div>
      )}

      {report && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-[12px]">
            {report.issues.length === 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--ok)_14%,transparent)] px-2.5 py-1 font-medium text-[var(--ok)]">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Nenhum problema conhecido encontrado
              </span>
            ) : (
              <>
                <span className="rounded-full border border-[var(--border)] px-2.5 py-1">{report.totals.critical} crítico(s)</span>
                <span className="rounded-full border border-[var(--border)] px-2.5 py-1">{report.totals.warning} atenção</span>
                <span className="rounded-full border border-[var(--border)] px-2.5 py-1">{report.totals.info} informativo(s)</span>
              </>
            )}
            <span className="ml-auto text-[11px] text-[var(--text-muted)]">Analisado às {new Date(report.checkedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
          </div>

          {report.issues.length > 0 && (
            <ul className="mt-3 space-y-2">
              {report.issues.map((issue) => {
                const style = SEVERITY_STYLE[issue.severity];
                const Icon = style.icon;
                const busyThis = fixBusy === issue.id;
                return (
                  <li key={issue.id} className={cn('rounded-[12px] border p-3', style.box)}>
                    <div className="flex flex-wrap items-start gap-2">
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13.5px] font-semibold">
                          {issue.title} <span className="font-normal text-[var(--text-muted)]">· {issue.count} {issue.count === 1 ? 'ocorrência' : 'ocorrências'}</span>
                        </p>
                        <p className="mt-0.5 text-[12.5px] leading-5 text-[var(--text-muted)]">{issue.detail}</p>
                        {issue.samples.length > 0 && (
                          <p className="mt-1 text-[12px] leading-5">
                            <span className="text-[var(--text-muted)]">Exemplos: </span>{issue.samples.join(', ')}
                          </p>
                        )}
                        <p className="mt-1 text-[12.5px] leading-5"><span className="font-medium">Como resolver: </span>{issue.solution}</p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <span className="rounded-full border border-[var(--border)] bg-[var(--bg-elev)] px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                          {SEVERITY_LABEL[issue.severity]}
                        </span>
                        {issue.fixable && (
                          <button type="button" className="btn-secondary !min-h-8 !px-2.5 !text-xs" onClick={() => setConfirmIssue(issue)} disabled={fixBusy !== null}>
                            {busyThis ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Wrench className="h-3.5 w-3.5" aria-hidden="true" />} Corrigir
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {confirmIssue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="diag-confirm-title">
          <div className="card w-full max-w-md p-5">
            <h3 id="diag-confirm-title" className="text-[15px] font-semibold">Aplicar correção automática?</h3>
            <p className="mt-2 text-[13px] leading-5 text-[var(--text-muted)]">{confirmIssue.solution}</p>
            <p className="mt-2 text-[12.5px] leading-5"><strong>{confirmIssue.count}</strong> ocorrência(s) de “{confirmIssue.title}” serão ajustadas. Você poderá desfazer logo após a correção.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setConfirmIssue(null)}>Cancelar</button>
              <button type="button" className="btn-primary" onClick={() => void fix(confirmIssue)}>
                <Wrench className="h-4 w-4" aria-hidden="true" /> Corrigir agora
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
