import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Check, CheckCircle2, ClipboardCopy, Database, Download, FileJson, FileSpreadsheet, FolderOpen,
  HardDriveDownload, HardDriveUpload, Info, Loader2, RefreshCw, ShieldCheck, Sparkles, Trash2, Upload, X,
} from 'lucide-react';
import {
  CATEGORY_KEYS, CATEGORY_LABEL, EXCHANGE_FORMAT, EXCHANGE_VERSION, SCOPE_LABEL, applyImport, buildChatGPTPrompt, buildEnvelope,
  buildExportData, collectSnapshot, copyToClipboard, datasetToCsv, downloadTextFile, exportExchange, parseExchange,
  planImport, type CategoryKey, type ExchangeScope, type ImportMode, type ImportPlan, type ParseResult,
} from '@/services/dataTransfer';
import {
  BACKUP_TABLES, TABLE_LABEL, checkIntegrity, exportBackup, getBackupAge, markBackupExported, parseBackup, restoreBackup, describeBackupAge, getLastBackupAt,
  type ParsedBackup, type RestoreResult,
} from '@/services/backup';
import { useTaskStore } from '@/stores/taskStore';
import { HealthPanel } from '@/features/data/HealthPanel';
import { useEventStore } from '@/stores/eventStore';
import { useAssignmentStore } from '@/stores/assignmentStore';
import { useHabitStore } from '@/stores/habitStore';
import { useRoutineStore } from '@/stores/routineStore';
import { useAcademicsStore } from '@/stores/academicsStore';
import { useNoteStore } from '@/stores/noteStore';
import { useWorkoutStore } from '@/stores/workoutStore';
import { useAlarmStore } from '@/stores/alarmStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { buildFullBackupAIPrompt, buildFullGenerationAIPrompt } from '@/services/aiPrompt';
import { listRecentDeletions, removeRecentDeletion, type RecentDeletion } from '@/services/recentDeletions';
import { restoreDeletedTask } from '@/services/tasks';
import { restoreDeletedEvent } from '@/services/events';
import { restoreDeletedNote } from '@/services/notes';
import { cn, formatDateBR, todayISO } from '@/utils/date';
import { PageHeader } from '@/components/ui';

type Tab = 'export' | 'import' | 'backup' | 'trash' | 'health';
const SCOPES: ExchangeScope[] = ['all', 'tasks', 'routines', 'habits', 'events', 'academic', 'period'];
const MODE_LABEL: Record<ImportMode, string> = { add: 'Adicionar', update: 'Atualizar', replace: 'Substituir' };

function addDays(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function refreshStores(): Promise<void> {
  const today = todayISO();
  const weekEnd = addDays(today, 6);
  await Promise.allSettled([
    useTaskStore.getState().load(),
    useEventStore.getState().loadRange(today, weekEnd),
    useAssignmentStore.getState().load(),
    useHabitStore.getState().load(),
    useRoutineStore.getState().load(today),
    useAcademicsStore.getState().load(),
    useNoteStore.getState().load(),
    useWorkoutStore.getState().load(),
    useAlarmStore.getState().load(),
    useSettingsStore.getState().load(),
  ]);
}

export function DataPage({ embedded = false }: { embedded?: boolean } = {}) {
  const [tab, setTab] = useState<Tab>('export');
  return (
    <div className="space-y-6">
      {!embedded && (
        <PageHeader
          eyebrow="Sistema"
          title="Dados e IA"
          description={<>Exporte sua organização em JSON ou CSV, importe planos gerados com o ChatGPT e faça backup ou restauração completa. Tudo é processado e salvo localmente neste aparelho.</>}
        />
      )}

      <div className="segmented" role="tablist" aria-label="Seções de dados">
        <button role="tab" aria-selected={tab === 'export'} className={tab === 'export' ? 'is-active' : ''} onClick={() => setTab('export')}>
          <Download className="mr-1.5 inline h-4 w-4" aria-hidden="true" /> Exportar e ChatGPT
        </button>
        <button role="tab" aria-selected={tab === 'import'} className={tab === 'import' ? 'is-active' : ''} onClick={() => setTab('import')}>
          <Upload className="mr-1.5 inline h-4 w-4" aria-hidden="true" /> Importar do ChatGPT
        </button>
        <button role="tab" aria-selected={tab === 'backup'} className={tab === 'backup' ? 'is-active' : ''} onClick={() => setTab('backup')}>
          <Database className="mr-1.5 inline h-4 w-4" aria-hidden="true" /> Backup completo
        </button>
        <button role="tab" aria-selected={tab === 'trash'} className={tab === 'trash' ? 'is-active' : ''} onClick={() => setTab('trash')}>
          <Trash2 className="mr-1.5 inline h-4 w-4" aria-hidden="true" /> Lixeira
        </button>
        <button role="tab" aria-selected={tab === 'health'} className={tab === 'health' ? 'is-active' : ''} onClick={() => setTab('health')}>
          <ShieldCheck className="mr-1.5 inline h-4 w-4" aria-hidden="true" /> Importar .ics e diagnóstico
        </button>
      </div>

      {tab === 'export' && <ExportPanel />}
      {tab === 'import' && <ImportPanel />}
      {tab === 'backup' && <BackupPanel />}
      {tab === 'trash' && <TrashPanel />}
      {tab === 'health' && <HealthPanel />}
    </div>
  );
}

/* ================================= LIXEIRA ================================ */

const TRASH_KIND_LABEL: Record<RecentDeletion['kind'], string> = {
  task: 'Tarefa', event: 'Compromisso', note: 'Anotação',
};

/**
 * Lixeira global: reúne tudo o que foi excluído recentemente (tarefas, eventos
 * e anotações) em um só lugar, com restauração ou descarte definitivo.
 */
function TrashPanel() {
  const [entries, setEntries] = useState<RecentDeletion[]>(() => listRecentDeletions());
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'danger'; text: string } | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState<string | null>(null);

  const refresh = () => setEntries(listRecentDeletions());

  const restore = async (entry: RecentDeletion) => {
    setBusy(entry.id);
    setFeedback(null);
    try {
      if (entry.kind === 'task') await restoreDeletedTask(entry.id);
      else if (entry.kind === 'event') await restoreDeletedEvent(entry.id);
      else if (entry.kind === 'note') {
        const ok = await restoreDeletedNote(entry.id);
        if (!ok) throw new Error('A anotação não pôde ser restaurada.');
      }
      await refreshStores();
      setFeedback({ tone: 'ok', text: `${TRASH_KIND_LABEL[entry.kind]} “${entry.label}” restaurada.` });
    } catch (err) {
      setFeedback({ tone: 'danger', text: err instanceof Error ? err.message : 'Não foi possível restaurar.' });
    } finally {
      setBusy(null);
      refresh();
    }
  };

  const discard = (id: string) => {
    removeRecentDeletion(id);
    setConfirmDiscard(null);
    setFeedback({ tone: 'ok', text: 'Item removido da lixeira. Ele não poderá mais ser restaurado por aqui.' });
    refresh();
  };

  return (
    <div className="space-y-4">
      <section className="card p-4 md:p-5">
        <h2 className="text-[15px] font-semibold">Lixeira global</h2>
        <p className="mt-1 text-[13px] leading-5 text-[var(--text-muted)]">
          As últimas exclusões de tarefas, compromissos e anotações ficam guardadas neste aparelho para restauração. Itens mais antigos saem da lista automaticamente.
        </p>
        {feedback && (
          <p className={cn('mt-3 rounded-[12px] px-3 py-2 text-sm', feedback.tone === 'ok' ? 'bg-[color-mix(in_srgb,var(--ok)_10%,transparent)] text-[var(--ok)]' : 'bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-[var(--danger)]')} role="status">
            {feedback.text}
          </p>
        )}
        {entries.length === 0 ? (
          <p className="mt-4 rounded-[13px] border border-dashed border-[var(--border)] px-4 py-6 text-center text-sm text-[var(--text-muted)]">
            Nada na lixeira agora. Tudo o que você excluir recentemente aparece aqui.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-[var(--border)]">
            {entries.map((entry) => (
              <li key={`${entry.kind}:${entry.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge badge-neutral">{TRASH_KIND_LABEL[entry.kind]}</span>
                    <p className="min-w-0 truncate text-sm font-medium">{entry.label}</p>
                  </div>
                  <p className="mt-1 text-[11.5px] text-[var(--text-soft)]">
                    Excluído em {entry.deletedAt ? formatDateBR(entry.deletedAt.slice(0, 10)) : '—'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="btn-secondary !min-h-9 !px-3 text-xs" disabled={busy !== null} onClick={() => void restore(entry)}>
                    {busy === entry.id ? 'Restaurando…' : 'Restaurar'}
                  </button>
                  {confirmDiscard === entry.id ? (
                    <span className="inline-flex items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-2.5 py-1 text-xs">
                      <span>Descartar de vez?</span>
                      <button type="button" className="font-medium text-[var(--danger)] hover:underline" onClick={() => discard(entry.id)}>Sim</button>
                      <button type="button" className="text-[var(--text-muted)] hover:underline" onClick={() => setConfirmDiscard(null)}>Não</button>
                    </span>
                  ) : (
                    <button type="button" className="btn-ghost !min-h-9 !px-3 text-xs text-[var(--danger)]" disabled={busy !== null} onClick={() => setConfirmDiscard(entry.id)}>
                      Descartar
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ================================ EXPORTAR ================================ */

function ExportPanel() {
  const [scope, setScope] = useState<ExchangeScope>('all');
  const [from, setFrom] = useState(addDays(todayISO(), -30));
  const [to, setTo] = useState(addDays(todayISO(), 30));
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'danger'; text: string } | null>(null);
  const [request, setRequest] = useState('');
  const [prompt, setPrompt] = useState<string | null>(null);
  const promptRef = useRef<HTMLTextAreaElement | null>(null);

  const opts = () => ({ scope, from: scope === 'period' ? from : undefined, to: scope === 'period' ? to : undefined });

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key); setMessage(null);
    try { await fn(); } catch (err) { setMessage({ tone: 'danger', text: err instanceof Error ? err.message : 'Não foi possível concluir.' }); }
    finally { setBusy(null); }
  };

  const stamp = () => new Date().toISOString().slice(0, 10);

  const exportJson = () => run('json', async () => {
    const env = await exportExchange(opts());
    const count = Object.values(env.data).reduce((s, arr) => s + arr.length, 0);
    downloadTextFile(`central-rotina-${scope}-${stamp()}.json`, JSON.stringify(env, null, 2), 'application/json');
    setMessage({ tone: 'ok', text: `JSON gerado com ${count} registro(s) no escopo "${SCOPE_LABEL[scope]}".` });
  });

  const exportCsv = () => run('csv', async () => {
    const data = await buildExportData(opts());
    downloadTextFile(`central-rotina-${scope}-${stamp()}.csv`, datasetToCsv(data), 'text/csv;charset=utf-8');
    setMessage({ tone: 'ok', text: `CSV gerado no escopo "${SCOPE_LABEL[scope]}" (separado por ponto e vírgula, com acentos).` });
  });

  const copyJson = () => run('copy', async () => {
    const data = await buildExportData(opts());
    const env = buildEnvelope(data, scope);
    const ok = await copyToClipboard(JSON.stringify(env, null, 2));
    setMessage(ok ? { tone: 'ok', text: 'JSON copiado para a área de transferência.' } : { tone: 'danger', text: 'Não foi possível copiar. Baixe o arquivo JSON.' });
  });

  const buildPrompt = () => run('prompt', async () => {
    const data = await buildExportData({ scope: 'all' });
    const text = buildChatGPTPrompt(data, request, SCOPE_LABEL.all);
    setPrompt(text);
    setMessage({ tone: 'ok', text: 'Prompt pronto. Copie, cole no ChatGPT e traga a resposta de volta em "Importar do ChatGPT".' });
  });

  const buildFullPrompt = () => run('promptFull', async () => {
    const backup = await exportBackup();
    const text = buildFullBackupAIPrompt(backup, request);
    setPrompt(text);
    setMessage({ tone: 'ok', text: 'Prompt completo gerado com todas as tabelas. A resposta da IA vem no formato de backup completo: restaure em "Backup completo" (isso substitui todos os dados atuais).' });
  });

  const buildEverythingPrompt = () => run('promptAll', async () => {
    const backup = await exportBackup();
    const text = buildFullGenerationAIPrompt(backup, request);
    setPrompt(text);
    setMessage({ tone: 'ok', text: 'Prompt mestre "gerar tudo" pronto: a IA vai preencher todas as tabelas com dados coerentes ao seu perfil. A resposta deve ser restaurada em "Backup completo" (substitui os dados atuais).' });
  });

  const copyPrompt = () => run('copyPrompt', async () => {
    if (!prompt) return;
    const ok = await copyToClipboard(prompt);
    setMessage(ok ? { tone: 'ok', text: 'Prompt copiado. Cole no ChatGPT.' } : { tone: 'danger', text: 'Não foi possível copiar automaticamente. Selecione o texto e copie.' });
  });

  return (
    <div className="space-y-5">
      <section className="card p-5 md:p-6">
        <div className="flex items-start gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-[var(--accent-muted)] text-[var(--accent)] sm:flex"><FileJson className="h-5 w-5" aria-hidden="true" /></span>
          <div>
            <p className="section-title">Exportação</p>
            <h2 className="mt-1 text-lg font-semibold tracking-[-0.01em]">Escolha o que exportar</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
              O JSON segue o formato <code className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[12px]">{EXCHANGE_FORMAT}</code> versão {EXCHANGE_VERSION}, com a chave <code className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[12px]">data</code> contendo as listas. O CSV é uma versão plana para planilhas.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Escopo da exportação">
          {SCOPES.map((s) => (
            <button key={s} type="button" className={cn('chip', scope === s && 'chip-active')} aria-pressed={scope === s} onClick={() => setScope(s)}>
              {SCOPE_LABEL[s]}
            </button>
          ))}
        </div>

        {scope === 'period' && (
          <div className="mt-4 grid max-w-md gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="exp-from">De</label>
              <input id="exp-from" type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="exp-to">Até</label>
              <input id="exp-to" type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            {from && to && from > to && <p className="text-xs text-[var(--danger)] sm:col-span-2" role="alert">A data inicial é posterior à final, nenhum registro de período será incluído.</p>}
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => void exportJson()} disabled={busy !== null}>
            {busy === 'json' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />} Baixar JSON
          </button>
          <button className="btn-secondary" onClick={() => void exportCsv()} disabled={busy !== null}>
            {busy === 'csv' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />} Baixar CSV
          </button>
          <button className="btn-secondary" onClick={() => void copyJson()} disabled={busy !== null}>
            <ClipboardCopy className="h-4 w-4" aria-hidden="true" /> Copiar JSON
          </button>
        </div>
        {message && (
          <p className={cn('mt-3 flex items-start gap-2 text-sm', message.tone === 'danger' ? 'text-[var(--danger)]' : 'text-[var(--ok)]')} role="status">
            {message.tone === 'danger' ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
            {message.text}
          </p>
        )}
      </section>

      <section className="card p-5 md:p-6">
        <div className="flex items-start gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-[var(--accent-muted)] text-[var(--accent)] sm:flex"><Sparkles className="h-5 w-5" aria-hidden="true" /></span>
          <div>
            <p className="section-title">Integração manual</p>
            <h2 className="mt-1 text-lg font-semibold tracking-[-0.01em]">Preparar para o ChatGPT</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
              Gera um texto com as instruções do formato e um retrato dos seus dados atuais. Use o <strong>prompt normal</strong> para pedir mudanças pontuais (tarefas, rotinas, hábitos, compromissos, disciplinas, trabalhos, anotações, treinos) e traga o JSON em <strong>Importar do ChatGPT</strong>. Use o <strong>prompt completo</strong> para envolver TODAS as áreas do app, projetos, finanças, desenvolvimento, lazer, diário, blocos fixos, caixa de entrada e preferências, e traga a resposta em <strong>Backup completo</strong>. Nada é enviado automaticamente, você controla cada cópia.
            </p>
          </div>
        </div>

        <div className="mt-4">
          <label className="label" htmlFor="chat-request">O que você quer pedir? (opcional)</label>
          <textarea
            id="chat-request" className="input min-h-[92px] resize-y py-3 text-sm" maxLength={1200}
            placeholder="Ex.: Monte uma rotina de estudos para a semana que vem e distribua minhas tarefas atrasadas em blocos realistas de 30 a 50 minutos. Não mude meus prazos."
            value={request} onChange={(e) => setRequest(e.target.value)}
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => void buildPrompt()} disabled={busy !== null}>
            {busy === 'prompt' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />} {prompt ? 'Gerar novamente' : 'Preparar prompt'}
          </button>
          <button className="btn-secondary" onClick={() => void buildFullPrompt()} disabled={busy !== null}>
            {busy === 'promptFull' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Database className="h-4 w-4" aria-hidden="true" />} Preparar prompt completo (todas as áreas)
          </button>
          <button className="btn-primary" onClick={() => void buildEverythingPrompt()} disabled={busy !== null}>
            {busy === 'promptAll' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />} Gerar tudo com IA (prompt mestre)
          </button>
          {prompt && (
            <>
              <button className="btn-secondary" onClick={() => void copyPrompt()} disabled={busy !== null}><ClipboardCopy className="h-4 w-4" aria-hidden="true" /> Copiar prompt</button>
              <button className="btn-secondary" onClick={() => downloadTextFile(`central-rotina-prompt-${prompt.length > 20000 ? 'completo' : 'chatgpt'}-${stamp()}.txt`, prompt, 'text/plain;charset=utf-8')}><Download className="h-4 w-4" aria-hidden="true" /> Baixar .txt</button>
            </>
          )}
          <a className="btn-ghost" href={`${import.meta.env.BASE_URL}central-rotina-ia.json`} download="central-rotina-ia.json">
            <FileJson className="h-4 w-4" aria-hidden="true" /> Baixar mapa do app (JSON)
          </a>
        </div>
        <p className="mt-2 text-xs leading-5 text-[var(--text-muted)]">
          O <strong>prompt completo</strong> inclui o backup atual de todas as tabelas (tarefas, projetos, finanças, desenvolvimento, lazer, diário, estudos, rotinas, treinos, hábitos, bloqueios fixos, caixa de entrada, configurações…) e pede à IA um JSON no formato <code className="rounded bg-[var(--bg-muted)] px-1 py-0.5 text-[11px]">full_backup</code>. O <strong>prompt mestre “Gerar tudo”</strong> vai além: manda a IA criar registros para absolutamente todas as tabelas (notas, frequência, tarefas, projetos, rotinas, treinos, finanças, trilhas, lazer, diário, histórico etc.) com base no seu perfil e na sua rotina, sem deixar área vazia. As respostas devem ser restauradas em <strong>Backup completo</strong>, que substitui os dados atuais. O arquivo <code className="rounded bg-[var(--bg-muted)] px-1 py-0.5 text-[11px]">central-rotina-ia.json</code> descreve tudo o que o app comporta e recebe.
        </p>

        {prompt && (
          <div className="mt-4">
            <label className="label" htmlFor="chat-prompt">Prompt pronto ({prompt.length.toLocaleString('pt-BR')} caracteres)</label>
            <textarea id="chat-prompt" ref={promptRef} readOnly className="input min-h-[220px] resize-y bg-[var(--bg-subtle)] font-mono text-xs leading-5" value={prompt} onFocus={(e) => e.currentTarget.select()} />
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">Ao focar no campo, todo o texto é selecionado para facilitar a cópia.</p>
          </div>
        )}
      </section>
    </div>
  );
}

/* ================================ IMPORTAR ================================ */

function ImportPanel() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const [sourceName, setSourceName] = useState<string | null>(null);
  const [selected, setSelected] = useState<CategoryKey[]>([]);
  const [mode, setMode] = useState<ImportMode>('add');
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [result, setResult] = useState<{ added: number; updated: number; skipped: number; removed: number; notes: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const recompute = async (nextMode: ImportMode, nextSelected: CategoryKey[], dataset: ParseResult['dataset']) => {
    if (nextSelected.length === 0) { setPlan(null); return; }
    try {
      const snapshot = await collectSnapshot();
      setPlan(planImport(dataset, nextMode, nextSelected, snapshot));
      setConfirming(false);
      setUnderstood(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível calcular a prévia.');
    }
  };

  const analyzeText = async (raw: string, label?: string) => {
    setBusy('analyze'); setError(null); setResult(null); setPlan(null); setConfirming(false); setUnderstood(false);
    try {
      const res = parseExchange(raw);
      setParsed(res);
      setSourceName(label ?? null);
      const preselect = res.dataset.provided.filter((k) => k !== 'settings');
      setSelected(preselect);
      setMode('add');
      if (res.ok) await recompute('add', preselect, res.dataset);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao analisar o conteúdo.');
    } finally { setBusy(null); }
  };

  const analyze = () => {
    if (!text.trim()) { setError('Cole um JSON ou escolha um arquivo .json primeiro.'); return; }
    void analyzeText(text);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setError('Arquivo muito grande (limite de 5 MB).'); return; }
    try {
      const content = await file.text();
      setText(content);
      await analyzeText(content, file.name);
    } catch {
      setError('Não foi possível ler o arquivo.');
    }
  };

  const loadTemplate = async () => {
    setBusy('template'); setError(null); setResult(null);
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}rotinas/rotina-completa.json`, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`Não consegui carregar a rotina completa (HTTP ${res.status}).`);
      const content = await res.text();
      setText(content);
      await analyzeText(content, 'rotina-completa.json');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar a rotina completa.');
    } finally { setBusy(null); }
  };

  const toggleCategory = (k: CategoryKey) => {
    if (!parsed) return;
    const next = selected.includes(k) ? selected.filter((x) => x !== k) : [...selected, k];
    setSelected(next);
    void recompute(mode, next, parsed.dataset);
  };

  const changeMode = (m: ImportMode) => {
    setMode(m);
    if (parsed) void recompute(m, selected, parsed.dataset);
  };

  const apply = async () => {
    if (!parsed || !plan || selected.length === 0) return;
    setBusy('apply'); setError(null);
    try {
      const res = await applyImport(parsed.dataset, plan);
      setResult({ added: res.added, updated: res.updated, skipped: res.skipped, removed: res.removed, notes: res.notes });
      await refreshStores();
      setConfirming(false); setUnderstood(false); setPlan(null);
      await recompute(mode, selected, parsed.dataset);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao aplicar a importação. Nenhuma alteração parcial foi salva.');
    } finally { setBusy(null); }
  };

  const errors = parsed?.issues.filter((i) => i.level === 'error') ?? [];
  const warnings = parsed?.issues.filter((i) => i.level === 'warning') ?? [];
  const provided = parsed?.dataset.provided ?? [];

  return (
    <div className="space-y-5">
      <section className="card p-5 md:p-6">
        <div className="flex items-start gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-[var(--accent-muted)] text-[var(--accent)] sm:flex"><Upload className="h-5 w-5" aria-hidden="true" /></span>
          <div>
            <p className="section-title">Entrada de dados</p>
            <h2 className="mt-1 text-lg font-semibold tracking-[-0.01em]">Cole a resposta do ChatGPT ou envie um arquivo JSON</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
              <strong>Usar rotina completa</strong> carrega o pacote pronto com rotinas (aula, quarta, domingo e férias), bloqueios fixos, treinos A/B/C, hábitos, alarmes, projetos e notas, você confere a prévia antes de aplicar.
            </p>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
              Aceita o JSON no formato <code className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[12px]">{EXCHANGE_FORMAT}</code>, inclusive dentro de um bloco de código markdown, ou um objeto simples com listas como <code className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[12px]">tasks</code>, <code className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[12px]">routines</code> e <code className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[12px]">events</code>. Datas em AAAA-MM-DD e horários em HH:mm.
            </p>
          </div>
        </div>

        <div className="mt-4">
          <label className="label" htmlFor="import-text">JSON para importar</label>
          <textarea
            id="import-text" className="input min-h-[170px] resize-y bg-[var(--bg-subtle)] font-mono text-xs leading-5" spellCheck={false}
            placeholder={'{\n  "format": "central-rotina",\n  "version": 1,\n  "type": "organization_data",\n  "data": { "tasks": [ { "title": "..." } ] }\n}'}
            value={text} onChange={(e) => { setText(e.target.value); setParsed(null); setPlan(null); setResult(null); setError(null); }}
          />
        </div>
        <input ref={fileRef} type="file" accept=".json,application/json,text/plain" className="hidden" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button className="btn-primary" onClick={analyze} disabled={busy !== null}>
            {busy === 'analyze' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="h-4 w-4" aria-hidden="true" />} Analisar prévia
          </button>
          <button className="btn-secondary" onClick={() => fileRef.current?.click()} disabled={busy !== null}><FolderOpen className="h-4 w-4" aria-hidden="true" /> Escolher arquivo .json</button>
          <button className="btn-secondary" onClick={() => void loadTemplate()} disabled={busy !== null}>
            {busy === 'template' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />} Usar rotina completa
          </button>
          {text && <button className="btn-ghost" onClick={() => { setText(''); setParsed(null); setPlan(null); setResult(null); setError(null); setSourceName(null); }} disabled={busy !== null}>Limpar</button>}
          {sourceName && <span className="text-xs text-[var(--text-muted)]">Arquivo: {sourceName}</span>}
        </div>
        {error && <p className="callout callout-danger mt-4 text-sm text-[var(--danger)]" role="alert">{error}</p>}
      </section>

      {result && (
        <section className="callout callout-accent" role="status">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--ok)]" aria-hidden="true" />
            <div>
              <p className="font-semibold">Importação concluída e salva no banco local</p>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                {result.added} adicionado(s) · {result.updated} atualizado(s) · {result.skipped} ignorado(s) como duplicata{result.removed > 0 ? ` · ${result.removed} removido(s) na substituição` : ''}.
              </p>
              {result.notes.map((n, i) => <p key={i} className="mt-1 text-sm text-[var(--text-muted)]">{n}</p>)}
              <p className="mt-1 text-xs text-[var(--text-muted)]">As telas do aplicativo já foram recarregadas com os dados novos.</p>
            </div>
          </div>
        </section>
      )}

      {parsed && (
        <section className="card overflow-hidden">
          <div className="border-b border-[var(--border)] px-5 py-4 md:px-6">
            <div className="flex flex-wrap items-center gap-2">
              <p className="section-title">Prévia</p>
              <span className={cn('badge', parsed.ok ? (warnings.length > 0 ? 'badge-warn' : 'badge-ok') : 'badge-danger')}>
                {parsed.ok ? (warnings.length > 0 ? 'Válido com avisos' : 'Válido') : 'Inválido'}
              </span>
              {parsed.envelopeMeta.scope && <span className="badge badge-neutral">escopo: {parsed.envelopeMeta.scope}</span>}
              {parsed.envelopeMeta.exportedAt && <span className="badge badge-neutral">exportado em {formatStamp(parsed.envelopeMeta.exportedAt)}</span>}
            </div>
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              Formato {parsed.envelopeMeta.format} · versão {parsed.envelopeMeta.version} · tipo {parsed.envelopeMeta.type}
            </p>
          </div>

          {errors.length > 0 && (
            <div className="border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--danger)_6%,transparent)] px-5 py-3 md:px-6">
              <p className="flex items-center gap-2 text-sm font-medium text-[var(--danger)]"><AlertTriangle className="h-4 w-4" aria-hidden="true" /> {errors.length} problema(s) impediram parte dos itens</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5 text-[var(--text-muted)]">
                {errors.slice(0, 20).map((i, idx) => <li key={idx}>{i.category && i.category !== 'file' ? `[${CATEGORY_LABEL[i.category] ?? i.category}${i.index !== undefined ? ` #${i.index + 1}` : ''}] ` : ''}{i.message}</li>)}
                {errors.length > 20 && <li>… e mais {errors.length - 20} erro(s).</li>}
              </ul>
            </div>
          )}
          {warnings.length > 0 && (
            <div className="border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--warn)_7%,transparent)] px-5 py-3 md:px-6">
              <p className="flex items-center gap-2 text-sm font-medium text-[var(--warn)]"><Info className="h-4 w-4" aria-hidden="true" /> {warnings.length} aviso(s), itens ajustados ou ignorados</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5 text-[var(--text-muted)]">
                {warnings.slice(0, 12).map((i, idx) => <li key={idx}>{i.category && i.category !== 'file' ? `[${CATEGORY_LABEL[i.category] ?? i.category}${i.index !== undefined ? ` #${i.index + 1}` : ''}] ` : ''}{i.message}</li>)}
                {warnings.length > 12 && <li>… e mais {warnings.length - 12} aviso(s).</li>}
              </ul>
            </div>
          )}

          {provided.length > 0 && (
            <div className="p-5 md:p-6">
              <p className="text-sm font-medium">1. Escolha as categorias que deseja importar</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {provided.map((k) => {
                  const on = selected.includes(k);
                  return (
                    <button key={k} type="button" aria-pressed={on} onClick={() => toggleCategory(k)} className={cn('chip', on && 'chip-active')}>
                      <span className={cn('flex h-4 w-4 items-center justify-center rounded-[5px] border', on ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]' : 'border-[var(--border-strong)]')}>
                        {on && <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />}
                      </span>
                      {CATEGORY_LABEL[k]} <span className="tabular opacity-70">({(parsed.dataset[k] as unknown[]).length})</span>
                    </button>
                  );
                })}
              </div>
              {provided.includes('settings') && (
                <p className="mt-2 text-xs leading-5 text-[var(--text-muted)]">Preferências importadas: nome, horários do dia, médias mínimas e opções de notificação. O tema não é alterado por importação.</p>
              )}

              <p className="mt-5 text-sm font-medium">2. Escolha o modo de importação</p>
              <div className="segmented mt-2" role="group" aria-label="Modo de importação">
                {(['add', 'update', 'replace'] as ImportMode[]).map((m) => (
                  <button key={m} type="button" aria-pressed={mode === m} className={mode === m ? 'is-active' : ''} onClick={() => changeMode(m)}>{MODE_LABEL[m]}</button>
                ))}
              </div>
              <p className="mt-2 text-xs leading-5 text-[var(--text-muted)]">
                {mode === 'add' && 'Adicionar: inclui somente registros novos. Itens que já existem no aplicativo são ignorados como duplicata, nada é sobrescrito.'}
                {mode === 'update' && 'Atualizar: registros que correspondem a um item existente (mesmo título e data, ou nome) são atualizados com os dados do arquivo; os demais são adicionados.'}
                {mode === 'replace' && 'Substituir: apaga os registros atuais apenas das categorias selecionadas e insere os do arquivo. As demais categorias não são tocadas. Exige confirmação explícita.'}
              </p>

              {mode === 'replace' && (
                <div className="callout callout-warn mt-3 flex items-start gap-2.5 text-sm">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warn)]" aria-hidden="true" />
                  <span>Atenção: em <strong>Substituir</strong>, os registros atuais das categorias selecionadas serão removidos e trocados pelos do arquivo. Se quiser guardar o estado atual, exporte um backup antes.</span>
                </div>
              )}

              {selected.length === 0 ? (
                <p className="mt-5 text-sm text-[var(--text-muted)]">Selecione ao menos uma categoria para ver o que será feito.</p>
              ) : plan && (
                <>
                  <p className="mt-5 text-sm font-medium">3. Revise o que será feito</p>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <PlanStat label="Adicionar" value={plan.totals.add} tone="ok" />
                    <PlanStat label="Atualizar" value={plan.totals.update} tone="info" />
                    <PlanStat label="Ignorar (duplicata)" value={plan.totals.skip} />
                    <PlanStat label="Remover (substituir)" value={plan.totals.remove} tone={plan.totals.remove > 0 ? 'danger' : 'default'} />
                  </div>

                  <div className="mt-4 overflow-hidden rounded-[14px] border border-[var(--border)]">
                    <div className="max-h-[260px] overflow-x-auto overflow-y-auto">
                      <table className="w-full min-w-[520px] text-left text-sm">
                        <thead className="sticky top-0 bg-[var(--bg-muted)] text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                          <tr><th className="px-3 py-2 font-semibold">Categoria</th><th className="px-3 py-2 font-semibold">Item</th><th className="px-3 py-2 font-semibold">Ação</th><th className="hidden px-3 py-2 font-semibold md:table-cell">Motivo</th></tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border)]">
                          {plan.changes.slice(0, 150).map((c, i) => (
                            <tr key={i} className="align-top">
                              <td className="whitespace-nowrap px-3 py-2 text-xs text-[var(--text-muted)]">{CATEGORY_LABEL[c.category]}</td>
                              <td className="px-3 py-2 text-[13px]">{c.label}</td>
                              <td className="px-3 py-2"><span className={cn('badge', c.action === 'add' ? 'badge-ok' : c.action === 'update' ? 'badge-info' : c.action === 'remove' ? 'badge-danger' : 'badge-neutral')}>{c.action === 'add' ? 'Adicionar' : c.action === 'update' ? 'Atualizar' : c.action === 'remove' ? 'Remover' : 'Ignorar'}</span></td>
                              <td className="hidden px-3 py-2 text-xs text-[var(--text-muted)] md:table-cell">{c.reason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  {plan.changes.length > 150 && <p className="mt-1.5 text-xs text-[var(--text-muted)]">Mostrando os primeiros 150 de {plan.changes.length} itens do plano.</p>}

                  <div className="mt-5 border-t border-[var(--border)] pt-4">
                    {!confirming ? (
                      <button className={cn(mode === 'replace' ? 'btn-danger' : 'btn-primary')} onClick={() => setConfirming(true)} disabled={busy !== null || (plan.totals.add + plan.totals.update + plan.totals.remove === 0)}>
                        {mode === 'replace' ? <AlertTriangle className="h-4 w-4" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
                        Revisar e confirmar importação
                      </button>
                    ) : (
                      <div className="callout callout-accent">
                        <p className="font-medium">Confirmar importação no modo {MODE_LABEL[mode]}?</p>
                        <p className="mt-1 text-sm text-[var(--text-muted)]">
                          Serão adicionados {plan.totals.add}, atualizados {plan.totals.update}, ignorados {plan.totals.skip}{plan.totals.remove > 0 ? ` e removidos ${plan.totals.remove}` : ''}. A operação é salva de uma vez no banco local.
                        </p>
                        {mode !== 'add' && (
                          <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-sm">
                            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--accent)]" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
                            <span>{mode === 'replace' ? 'Entendo que os registros atuais das categorias selecionadas serão substituídos pelos do arquivo.' : 'Entendo que registros existentes correspondentes serão atualizados com os dados do arquivo.'}</span>
                          </label>
                        )}
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button className="btn-primary" onClick={() => void apply()} disabled={busy !== null || (mode !== 'add' && !understood)}>
                            {busy === 'apply' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />} Confirmar e importar
                          </button>
                          <button className="btn-secondary" onClick={() => { setConfirming(false); setUnderstood(false); }} disabled={busy !== null}>Cancelar</button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

/* ================================= BACKUP ================================= */

function BackupPanel() {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'danger' | 'info'; text: string } | null>(null);
  const [text, setText] = useState('');
  const [parsed, setParsed] = useState<ParsedBackup | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [restored, setRestored] = useState<RestoreResult | null>(null);
  const [integrity, setIntegrity] = useState<{ ok: boolean; counts: Record<string, number>; orphanRefs: string[] } | null>(null);
  const [age, setAge] = useState<ReturnType<typeof describeBackupAge> | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => { void getBackupAge().then(setAge); }, []);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key); setMessage(null);
    try { await fn(); } catch (err) { setMessage({ tone: 'danger', text: err instanceof Error ? err.message : 'Não foi possível concluir.' }); }
    finally { setBusy(null); }
  };

  const stamp = () => new Date().toISOString().slice(0, 10);

  const doExport = () => run('export', async () => {
    const backup = await exportBackup();
    const rows = Object.values(backup.data.tables).reduce((s, arr) => s + (arr?.length ?? 0), 0);
    downloadTextFile(`central-rotina-backup-${stamp()}.json`, JSON.stringify(backup, null, 2), 'application/json');
    await markBackupExported();
    setAge(await getBackupAge());
    setMessage({ tone: 'ok', text: `Backup completo gerado com ${rows} registro(s) em ${BACKUP_TABLES.length} tabelas, incluindo rotinas, registros e preferências.` });
  });

  const analyzeText = (raw: string) => {
    setMessage(null); setRestored(null); setConfirming(false); setUnderstood(false);
    try {
      const res = parseBackup(raw);
      setParsed(res);
      if (res.ok) setMessage({ tone: res.issues.some((i) => i.level === 'error') ? 'info' : 'ok', text: `Backup lido: ${res.totalRows} registro(s). Revise e confirme para restaurar.` });
    } catch (err) {
      setParsed(null);
      setMessage({ tone: 'danger', text: err instanceof Error ? err.message : 'Backup inválido.' });
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) { setMessage({ tone: 'danger', text: 'Arquivo muito grande (limite de 15 MB).' }); return; }
    try {
      const content = await file.text();
      setText(content);
      analyzeText(content);
    } catch { setMessage({ tone: 'danger', text: 'Não foi possível ler o arquivo.' }); }
  };

  const restore = () => run('restore', async () => {
    if (!parsed || !parsed.ok) return;
    const res = await restoreBackup(parsed);
    setRestored(res);
    setConfirming(false); setUnderstood(false);
    await refreshStores();
    setMessage({
      tone: res.integrityOk ? 'ok' : 'info',
      text: res.integrityOk
        ? `Backup restaurado: ${res.restoredRows} registro(s) recarregados no banco local.`
        : `Backup restaurado (${res.restoredRows} registros), mas ficaram referências órfãs: ${res.orphanRefs.join('; ')}. Revise os módulos afetados.`,
    });
  });

  const verify = () => run('verify', async () => {
    const res = await checkIntegrity();
    setIntegrity(res);
    setMessage({ tone: res.ok ? 'ok' : 'info', text: res.ok ? 'Integridade verificada: nenhuma referência órfã encontrada.' : `Integridade: ${res.orphanRefs.join('; ')}.` });
  });

  const errorCount = parsed?.issues.filter((i) => i.level === 'error').length ?? 0;
  const warningCount = parsed?.issues.filter((i) => i.level === 'warning').length ?? 0;

  return (
    <div className="space-y-5">
      <section className="card p-5 md:p-6">
        <div className="flex items-start gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-[var(--accent-muted)] text-[var(--accent)] sm:flex"><HardDriveDownload className="h-5 w-5" aria-hidden="true" /></span>
          <div>
            <p className="section-title">Cópia de segurança</p>
            <h2 className="mt-1 text-lg font-semibold tracking-[-0.01em]">Exportar backup completo</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
              Arquivo <code className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[12px]">{EXCHANGE_FORMAT}</code> versão {EXCHANGE_VERSION} com <code className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[12px]">type: "full_backup"</code>. Inclui todas as tabelas: tarefas, trabalhos, disciplinas/notas/frequência, eventos, hábitos e registros, rotinas e registros, treinos, anotações, alarmes, plano do dia e preferências. Serve para restaurar o aplicativo por inteiro, para trocar dados com o ChatGPT, use a aba Exportar/Importar. Ficam de fora: fotos do Glow Up, capas de música e arquivos da Biblioteca (IndexedDB).
            </p>
          </div>
        </div>
        {age && (
          <p className={cn('mt-3 flex items-start gap-2 text-xs', age.stale ? 'text-[var(--warn)]' : 'text-[var(--text-muted)]')} role="status">
            {age.stale ? <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            {age.label}
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => void doExport()} disabled={busy !== null}>
            {busy === 'export' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <HardDriveDownload className="h-4 w-4" aria-hidden="true" />} Baixar backup (.json)
          </button>
          <button className="btn-secondary" onClick={() => void verify()} disabled={busy !== null}>
            {busy === 'verify' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="h-4 w-4" aria-hidden="true" />} Verificar integridade do banco
          </button>
        </div>
        {integrity && (
          <div className={cn('callout mt-4', integrity.ok ? 'callout-accent' : 'callout-warn')}>
            <p className="text-sm font-medium">{integrity.ok ? 'Banco local íntegro' : 'Referências órfãs encontradas'}</p>
            {!integrity.ok && <p className="mt-1 text-sm text-[var(--text-muted)]">{integrity.orphanRefs.join(' · ')}</p>}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {Object.entries(integrity.counts).map(([k, v]) => <span key={k} className="badge badge-neutral">{TABLE_LABEL[k as keyof typeof TABLE_LABEL] ?? k}: {v}</span>)}
            </div>
          </div>
        )}
        {message && (
          <p className={cn('mt-3 flex items-start gap-2 text-sm', message.tone === 'danger' ? 'text-[var(--danger)]' : message.tone === 'ok' ? 'text-[var(--ok)]' : 'text-[var(--text-muted)]')} role="status">
            {message.tone === 'danger' ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : message.tone === 'ok' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
            {message.text}
          </p>
        )}
      </section>

      <section className="card p-5 md:p-6">
        <div className="flex items-start gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-[color-mix(in_srgb,var(--warn)_14%,transparent)] text-[var(--warn)] sm:flex"><HardDriveUpload className="h-5 w-5" aria-hidden="true" /></span>
          <div>
            <p className="section-title">Restauração</p>
            <h2 className="mt-1 text-lg font-semibold tracking-[-0.01em]">Restaurar backup completo</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
              A restauração substitui <strong>todos</strong> os dados atuais pelos do arquivo, em uma única operação. O arquivo precisa ter <code className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[12px]">type: "full_backup"</code> e é validado antes de qualquer alteração.
            </p>
          </div>
        </div>

        <div className="mt-4">
          <label className="label" htmlFor="backup-text">Conteúdo do backup</label>
          <textarea
            id="backup-text" className="input min-h-[130px] resize-y bg-[var(--bg-subtle)] font-mono text-xs leading-5" spellCheck={false}
            placeholder="Cole aqui o conteúdo do arquivo central-rotina-backup-AAAA-MM-DD.json"
            value={text} onChange={(e) => { setText(e.target.value); setParsed(null); setRestored(null); setConfirming(false); }} onBlur={() => { if (text.trim() && !parsed) analyzeText(text); }}
          />
        </div>
        <input ref={fileRef} type="file" accept=".json,application/json,text/plain" className="hidden" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn-secondary" onClick={() => fileRef.current?.click()}><FolderOpen className="h-4 w-4" aria-hidden="true" /> Escolher arquivo de backup</button>
          <button className="btn-secondary" onClick={() => analyzeText(text)} disabled={!text.trim()}>Validar conteúdo colado</button>
        </div>

        {parsed && (
          <div className="mt-4 rounded-[16px] border border-[var(--border)] bg-[var(--bg-subtle)] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn('badge', parsed.ok ? (errorCount > 0 ? 'badge-warn' : 'badge-ok') : 'badge-danger')}>
                {parsed.ok ? (errorCount > 0 ? 'Backup com problemas em algumas linhas' : warningCount > 0 ? 'Backup válido com avisos' : 'Backup válido') : 'Backup inválido'}
              </span>
              {parsed.exportedAt && <span className="badge badge-neutral">gerado em {formatStamp(parsed.exportedAt)}</span>}
              <span className="badge badge-neutral">{parsed.totalRows} registro(s)</span>
            </div>
            {parsed.issues.length > 0 && (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-xs leading-5 text-[var(--text-muted)]">
                {parsed.issues.slice(0, 15).map((i, idx) => <li key={idx} className={i.level === 'error' ? 'text-[var(--danger)]' : 'text-[var(--warn)]'}>{i.message}</li>)}
                {parsed.issues.length > 15 && <li>… e mais {parsed.issues.length - 15} aviso(s).</li>}
              </ul>
            )}
            {parsed.ok && (
              <>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {BACKUP_TABLES.filter((t) => (parsed.counts[t] ?? 0) > 0).map((t) => (
                    <span key={t} className="badge badge-neutral">{TABLE_LABEL[t]}: {parsed.counts[t]}</span>
                  ))}
                </div>
                <p className="mt-2 text-[11.5px] leading-5 text-[var(--text-muted)]">
                  Arquivo de outra versão do app ou gerado por IA? Coluna renomeada e data faltando são ajustadas na hora. Só a linha que não der para aproveitar fica de fora, e o motivo aparece depois da restauração.
                </p>
                <div className="mt-4 border-t border-[var(--border)] pt-4">
                  {!confirming ? (
                    <button className="btn-danger" onClick={() => setConfirming(true)} disabled={busy !== null}>
                      <AlertTriangle className="h-4 w-4" aria-hidden="true" /> Restaurar este backup…
                    </button>
                  ) : (
                    <div className="callout callout-danger">
                      <p className="font-semibold text-[var(--danger)]">Substituir todos os dados atuais pelos do backup?</p>
                      <p className="mt-1 text-sm text-[var(--text-muted)]">
                        Todos os registros atuais do aplicativo serão apagados e trocados pelos {parsed.totalRows} registro(s) deste arquivo. Essa ação não pode ser desfeita. Se precisar do estado atual, exporte um backup antes de continuar.
                      </p>
                      <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-sm">
                        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--accent)]" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
                        <span>Entendo que todos os dados atuais serão substituídos.</span>
                      </label>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button className="btn-danger" onClick={() => void restore()} disabled={busy !== null || !understood}>
                          {busy === 'restore' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />} Restaurar e substituir tudo
                        </button>
                        <button className="btn-secondary" onClick={() => void run('safety', async () => {
                          const current = await exportBackup();
                          const rows = Object.values(current.data.tables).reduce((s, arr) => s + (arr?.length ?? 0), 0);
                          downloadTextFile(`central-rotina-backup-antes-de-restaurar-${stamp()}.json`, JSON.stringify(current, null, 2), 'application/json');
                          await markBackupExported();
                          setMessage({ tone: 'ok', text: `Backup do estado atual baixado (${rows} registros). Guarde o arquivo para voltar atrás se precisar.` });
                        })} disabled={busy !== null}>
                          {busy === 'safety' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <HardDriveDownload className="h-4 w-4" aria-hidden="true" />} Baixar backup atual antes
                        </button>
                        <button className="btn-secondary" onClick={() => { setConfirming(false); setUnderstood(false); }} disabled={busy !== null}>Cancelar</button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {restored && (
          <div className="callout callout-accent mt-4" role="status">
            <p className="font-medium">Backup restaurado</p>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              {restored.restoredRows} registro(s) recarregados. As telas já exibem os dados restaurados.
              {restored.skipped.length > 0 ? ` ${restored.skipped.length} linha(s) do arquivo não entraram; o motivo está abaixo.` : ''}
            </p>
            {restored.warnings.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5 text-[var(--text-muted)]">
                {restored.warnings.slice(0, 8).map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            )}
            {restored.skipped.length > 0 && (
              <div className="mt-2.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg-elev)] px-3 py-2">
                <p className="text-xs font-medium">Linhas ignoradas para não derrubar a restauração</p>
                <ul className="mt-1 space-y-0.5 text-[11.5px] leading-5 text-[var(--text-muted)]">
                  {restored.skipped.slice(0, 8).map((item, i) => (
                    <li key={`${item.table}-${item.index}-${i}`}>
                      {TABLE_LABEL[item.table as keyof typeof TABLE_LABEL] ?? item.table}, linha {item.index}: {item.reason}
                    </li>
                  ))}
                  {restored.skipped.length > 8 && <li>e mais {restored.skipped.length - 8} linha(s).</li>}
                </ul>
              </div>
            )}
          </div>
        )}
        {!parsed && message && (
          <p className={cn('mt-3 flex items-start gap-2 text-sm', message.tone === 'danger' ? 'text-[var(--danger)]' : message.tone === 'ok' ? 'text-[var(--ok)]' : 'text-[var(--text-muted)]')} role="status">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {message.text}
          </p>
        )}
      </section>
    </div>
  );
}

/* ------------------------------- auxiliares ------------------------------- */

function PlanStat({ label, value, tone = 'default' }: { label: string; value: number; tone?: 'default' | 'ok' | 'info' | 'danger' }) {
  const cls = tone === 'ok' ? 'text-[var(--ok)]' : tone === 'info' ? 'text-[var(--info)]' : tone === 'danger' ? 'text-[var(--danger)]' : 'text-[var(--text)]';
  return (
    <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2.5">
      <p className={cn('text-xl font-semibold tabular leading-none', cls)}>{value}</p>
      <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">{label}</p>
    </div>
  );
}

function formatStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

void CATEGORY_KEYS;
void useMemo;
void X;
