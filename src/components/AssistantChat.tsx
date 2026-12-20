import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, Check, Loader2, Send, Sparkles, Undo2, X } from 'lucide-react';
import { useTaskStore } from '@/stores/taskStore';
import { useEventStore } from '@/stores/eventStore';
import { useAcademicsStore } from '@/stores/academicsStore';
import { useAssignmentStore } from '@/stores/assignmentStore';
import { useHabitStore } from '@/stores/habitStore';
import { useNoteStore } from '@/stores/noteStore';
import { useProjectStore } from '@/stores/projectStore';
import { useSettingsStore } from '@/stores/settingsStore';
import {
  planAssistantTurn, suggestionsFor,
  type AssistantClarifyPlan, type AssistantConfirmPlan, type AssistantSnapshot, type AssistantTurnPlan,
} from '@/services/assistant';
import { executeAssistantPlan } from '@/services/assistantRunner';
import { expandCustomCommand, parseCustomization } from '@/services/customization';
import { uiFeedback } from '@/services/sound';
import { addDaysISO } from '@/services/smartPlanner';
import { formatDateBR, todayISO } from '@/utils/date';
import {
  listGoals, listJournal, listLeisure, listSkills, listTracks, listTransactions,
  type FinanceGoal, type FinanceTx, type JournalEntry, type LearningTrack, type LeisureItem, type Skill,
} from '@/services/life';

interface Message { id: number; role: 'user' | 'bot'; text: string; undo?: () => Promise<string> }

let messageId = 0;
const nextId = () => ++messageId;

/**
 * Assistente local: lê os dados salvos neste aparelho e também age —
 * criar, concluir e adiar tarefas sempre com prévia, confirmação e desfazer.
 *
 * A lógica fica em `services/assistant.ts`; aqui é só conversa e interface.
 */
export function AssistantChat({ initialOpen = false }: { initialOpen?: boolean } = {}) {
  const [open, setOpen] = useState(initialOpen);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [pending, setPending] = useState<AssistantConfirmPlan | AssistantClarifyPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<Message[]>(() => [
    { id: nextId(), role: 'bot', text: 'Oi! Sou seu assistente local. Leio tarefas, compromissos, notas, trabalhos, hábitos, projetos e finanças deste aparelho. Posso organizar o seu dia em sugestões e criar, concluir ou adiar tarefas com prévia antes de executar.' },
  ]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const sendRef = useRef<(text: string) => void>(() => undefined);

  const tasks = useTaskStore((s) => s.tasks);
  const events = useEventStore((s) => s.events);
  const subjects = useAcademicsStore((s) => s.subjects);
  const assignments = useAssignmentStore((s) => s.assignments);
  const habits = useHabitStore((s) => s.habits);
  const notes = useNoteStore((s) => s.notes);
  const projects = useProjectStore((s) => s.projects);
  const settingsValues = useSettingsStore((s) => s.values);
  const assistantName = useMemo(() => parseCustomization(settingsValues.customization, settingsValues).assistant.name || 'Assistente', [settingsValues]);
  const [finance, setFinance] = useState<FinanceTx[]>([]);
  const [goals, setGoals] = useState<FinanceGoal[]>([]);
  const [tracks, setTracks] = useState<LearningTrack[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [leisure, setLeisure] = useState<LeisureItem[]>([]);
  const [journal, setJournal] = useState<JournalEntry[]>([]);

  useEffect(() => {
    if (!open) return;
    const today = todayISO();
    void Promise.allSettled([
      useTaskStore.getState().load(),
      useEventStore.getState().loadRange(addDaysISO(today, -7), addDaysISO(today, 30)),
      useAcademicsStore.getState().load(),
      useAssignmentStore.getState().load(),
      useHabitStore.getState().load(),
      useNoteStore.getState().load(),
      useProjectStore.getState().load(),
      listTransactions().then(setFinance),
      listGoals().then(setGoals),
      listTracks().then(setTracks),
      listSkills().then(setSkills),
      listLeisure().then(setLeisure),
      listJournal().then(setJournal),
    ]);
  }, [open]);

  useEffect(() => {
    if (open) scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, pending, open, thinking]);

  // A barra superior do desktop abre o assistente por aqui.
  useEffect(() => {
    const openAssistant = () => setOpen(true);
    window.addEventListener('assistant:open', openAssistant);
    return () => window.removeEventListener('assistant:open', openAssistant);
  }, []);

  // Botões "Pedir" do painel: abrem o chat e já enviam a frase sugerida.
  useEffect(() => {
    const onAsk = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      const text = typeof detail === 'string' ? detail.trim() : '';
      if (!text) return;
      setOpen(true);
      window.setTimeout(() => sendRef.current(text), 180);
    };
    window.addEventListener('assistant:ask', onAsk);
    return () => window.removeEventListener('assistant:ask', onAsk);
  }, []);

  const snapshot: AssistantSnapshot = useMemo(() => ({
    tasks, events, subjects, assignments, habits, notes, projects,
    finance, goals, tracks, skills, leisure, journal,
  }), [tasks, events, subjects, assignments, habits, notes, projects, finance, goals, tracks, skills, leisure, journal]);

  const chips = useMemo(() => suggestionsFor(snapshot), [snapshot]);

  const pushBot = (text: string, undo?: () => Promise<string>) =>
    setMessages((m) => [...m, { id: nextId(), role: 'bot', text, undo }]);

  const send = async (text: string) => {
    const rawText = text.trim();
    if (!rawText || thinking || busy) return;
    const custom = parseCustomization(useSettingsStore.getState().values.customization, useSettingsStore.getState().values);
    const clean = expandCustomCommand(rawText, custom.assistant.commands).text;
    setInput('');
    setMessages((m) => [...m, { id: nextId(), role: 'user', text: clean }]);
    setPending(null);
    setThinking(true);
    let plan: AssistantTurnPlan;
    try {
      plan = planAssistantTurn(clean, snapshot);
    } catch (err) {
      setThinking(false);
      pushBot(err instanceof Error ? `Não consegui entender: ${err.message}` : 'Não consegui entender isso agora. Tente de novo.');
      return;
    }
    setThinking(false);
    if (plan.kind === 'answer') {
      pushBot(plan.reply.text);
      return;
    }
    if (plan.kind === 'clarify') {
      if (plan.options.length === 0) {
        pushBot(plan.message);
        return;
      }
      pushBot(plan.message);
      setPending(plan);
      return;
    }
    pushBot(`Prévia: ${plan.preview}. Nada foi alterado ainda, confirme abaixo.`);
    setPending(plan);
  };
  sendRef.current = (text: string) => { void send(text); };

  const confirmPending = async () => {
    if (!pending || pending.kind !== 'confirm' || busy) return;
    setBusy(true);
    try {
      const result = await executeAssistantPlan(pending);
      await useTaskStore.getState().load();
      setPending(null);
      uiFeedback('success', useSettingsStore.getState().values);
      pushBot(result.message, result.undo);
    } catch (err) {
      setPending(null);
      uiFeedback('error', useSettingsStore.getState().values);
      pushBot(err instanceof Error ? `Não consegui concluir: ${err.message}` : 'Não consegui concluir isso agora. Tente de novo.');
    } finally {
      setBusy(false);
    }
  };

  const pickClarifyOption = (title: string) => {
    if (!pending || pending.kind !== 'clarify') return;
    const verb = pending.intent === 'complete_task' ? 'concluir' : pending.intent === 'postpone_task' ? 'adiar' : 'adicionar';
    void send(`${verb} ${title}`);
  };

  const cancelPending = () => {
    setPending(null);
    pushBot('Tudo bem, nada foi alterado.');
  };

  const runUndo = async (message: Message) => {
    if (!message.undo || busy) return;
    setBusy(true);
    try {
      const result = await message.undo();
      await useTaskStore.getState().load();
      setMessages((list) => list.map((m) => (m.id === message.id ? { ...m, undo: undefined } : m)));
      uiFeedback('success', useSettingsStore.getState().values);
      pushBot(result);
    } catch (err) {
      pushBot(err instanceof Error ? `Não consegui desfazer: ${err.message}` : 'Não consegui desfazer isso agora.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen((v) => !v)}
        className="fixed bottom-24 right-4 z-[55] flex h-12 items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-[var(--accent-contrast)] shadow-[0_12px_32px_-10px_color-mix(in_srgb,var(--accent)_75%,transparent)] transition hover:brightness-105 active:scale-95 md:bottom-6 md:right-6"
        aria-label={open ? 'Fechar assistente' : 'Abrir assistente da rotina'}
        title={`${assistantName}, seu assistente local`}
      >
        {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Sparkles className="h-5 w-5" aria-hidden="true" />}
        <span className="hidden sm:inline">{open ? 'Fechar' : 'Perguntar'}</span>
      </button>

      {open && (
        <section
          className="fixed bottom-[148px] right-3 z-[56] flex max-h-[70vh] w-[calc(100vw-24px)] max-w-sm flex-col overflow-hidden rounded-[20px] border border-[var(--border)] bg-[var(--bg-elev)] shadow-[0_24px_70px_-20px_rgba(0,0,0,0.5)] md:bottom-24 md:right-6 md:max-h-[min(74vh,660px)] md:w-[420px] md:max-w-none lg:w-[460px]"
          aria-label="Assistente da rotina"
        >
          <header className="flex items-center gap-2.5 border-b border-[var(--border)] px-4 py-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-muted)] text-[var(--accent)]"><Bot className="h-5 w-5" aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{assistantName}</p>
              <p className="truncate text-[11px] text-[var(--text-muted)]">Local, privado e baseado nos seus dados</p>
            </div>
            <button className="icon-btn !h-8 !w-8" onClick={() => setOpen(false)} aria-label="Fechar assistente"><X className="h-4 w-4" aria-hidden="true" /></button>
          </header>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-3.5" aria-live="polite">
            {messages.map((m) => (
              <div key={m.id} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-5 ${m.role === 'user' ? 'rounded-br-md bg-[var(--accent)] text-[var(--accent-contrast)]' : 'rounded-bl-md bg-[var(--bg-muted)] text-[var(--text)]'}`}>
                  <p className="whitespace-pre-wrap break-words">{m.text}</p>
                  {m.undo && (
                    <button
                      type="button"
                      className="mt-1.5 inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-elev)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent)] disabled:opacity-60"
                      onClick={() => void runUndo(m)}
                      disabled={busy}
                    >
                      <Undo2 className="h-3.5 w-3.5" aria-hidden="true" /> Desfazer
                    </button>
                  )}
                </div>
              </div>
            ))}
            {thinking && (
              <div className="flex justify-start" aria-live="polite">
                <span className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md bg-[var(--bg-muted)] px-3.5 py-2.5 text-[13px] text-[var(--text-muted)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> pensando…
                </span>
              </div>
            )}
          </div>

          {pending && (
            <div className="border-t border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2.5" role="group" aria-label={pending.kind === 'confirm' ? 'Confirmar ação do assistente' : 'Escolher tarefa'}>
              {pending.kind === 'confirm' ? (
                <>
                  <p className="text-[12.5px] font-semibold">{pending.preview}</p>
                  {pending.detail && <p className="mt-0.5 text-[11.5px] leading-4 text-[var(--text-muted)]">{pending.detail}</p>}
                  <div className="mt-2 flex gap-2">
                    <button type="button" className="btn-primary !min-h-9 flex-1 text-xs" onClick={() => void confirmPending()} disabled={busy}>
                      {busy ? 'Executando…' : 'Confirmar'}
                    </button>
                    <button type="button" className="btn-secondary !min-h-9 text-xs" onClick={cancelPending} disabled={busy}>Cancelar</button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {pending.options.map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        className="chip !min-h-9 max-w-full !justify-start !text-[11.5px]"
                        onClick={() => pickClarifyOption(task.title)}
                        disabled={busy}
                        title={task.title}
                      >
                        <span className="truncate">{task.title}</span>
                        {task.dueDate && <span className="shrink-0 text-[10px] text-[var(--text-soft)]">{formatDateBR(task.dueDate)}</span>}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 flex gap-2">
                    <button type="button" className="btn-ghost !min-h-8 text-xs" onClick={cancelPending} disabled={busy}>Cancelar</button>
                  </div>
                </>
              )}
            </div>
          )}

          <div className="border-t border-[var(--border)] p-2.5">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {chips.map((s) => (
                <button key={s} className="chip !min-h-7 !px-2.5 !text-[11px]" onClick={() => void send(s)} disabled={thinking || busy}>{s}</button>
              ))}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); void send(input); }} className="flex gap-2">
              <input
                className="input !min-h-10 text-sm"
                placeholder="Pergunte ou peça: “estudar amanhã 15h”…"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                aria-label="Pergunta para o assistente"
              />
              <button type="submit" className="btn-primary !min-h-10 !px-3" disabled={!input.trim() || thinking || busy} aria-label="Enviar pergunta">
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
            <p className="mt-1.5 text-center text-[10px] text-[var(--text-soft)]">
              <Check className="mr-0.5 inline h-3 w-3" aria-hidden="true" />
              Mostra a prévia antes de agir e permite desfazer. Não substitui o SUAP.{' '}
              <Link to="/dados" className="underline" onClick={() => setOpen(false)}>Dados e backup</Link>
            </p>
          </div>
        </section>
      )}
    </>
  );
}
