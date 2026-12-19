import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, Loader2, Send, Sparkles, X } from 'lucide-react';
import { useTaskStore } from '@/stores/taskStore';
import { useEventStore } from '@/stores/eventStore';
import { useAcademicsStore } from '@/stores/academicsStore';
import { useAssignmentStore } from '@/stores/assignmentStore';
import { useHabitStore } from '@/stores/habitStore';
import { useNoteStore } from '@/stores/noteStore';
import { useProjectStore } from '@/stores/projectStore';
import { useSettingsStore } from '@/stores/settingsStore';
import {
  actionTarget, answerQuestion, describeParsed, detectIntent, findTask, parseTaskText, suggestionsFor,
  type AssistantSnapshot,
} from '@/services/assistant';
import { addDaysISO } from '@/services/smartPlanner';
import { formatDateBR, todayISO } from '@/utils/date';
import {
  listGoals, listJournal, listLeisure, listSkills, listTracks, listTransactions,
  type FinanceGoal, type FinanceTx, type JournalEntry, type LearningTrack, type LeisureItem, type Skill,
} from '@/services/life';

interface Message { id: number; role: 'user' | 'bot'; text: string }

let messageId = 0;
const nextId = () => ++messageId;

/**
 * Assistente local: lê os dados salvos neste aparelho e também age —
 * cria, conclui e adia tarefas a partir de frases naturais.
 *
 * A lógica fica em `services/assistant.ts`; aqui é só conversa e interface.
 */
export function AssistantChat() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [messages, setMessages] = useState<Message[]>(() => [
    { id: nextId(), role: 'bot', text: 'Oi! Sou seu assistente local. Posso responder sobre tarefas, compromissos, notas, trabalhos, hábitos, projetos e finanças — e criar, concluir ou adiar tarefas se você pedir.' },
  ]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const tasks = useTaskStore((s) => s.tasks);
  const events = useEventStore((s) => s.events);
  const subjects = useAcademicsStore((s) => s.subjects);
  const assignments = useAssignmentStore((s) => s.assignments);
  const habits = useHabitStore((s) => s.habits);
  const notes = useNoteStore((s) => s.notes);
  const projects = useProjectStore((s) => s.projects);
  const assistantName = useSettingsStore((s) => s.values.assistant_name || 'Assistente');
  const userName = useSettingsStore((s) => s.values.user_name || '');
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
  }, [messages, open, thinking]);

  // A barra superior do desktop abre o assistente por aqui.
  useEffect(() => {
    const openAssistant = () => setOpen(true);
    window.addEventListener('assistant:open', openAssistant);
    return () => window.removeEventListener('assistant:open', openAssistant);
  }, []);

  const snapshot: AssistantSnapshot = useMemo(() => ({
    tasks, events, subjects, assignments, habits, notes, projects,
    finance, goals, tracks, skills, leisure, journal,
  }), [tasks, events, subjects, assignments, habits, notes, projects, finance, goals, tracks, skills, leisure, journal]);

  const chips = useMemo(() => suggestionsFor(snapshot), [snapshot]);

  const pushBot = (text: string) => setMessages((m) => [...m, { id: nextId(), role: 'bot', text }]);

  const runAction = async (text: string, intent: 'create_task' | 'complete_task' | 'postpone_task'): Promise<string> => {
    const target = actionTarget(text);
    if (!target) {
      return intent === 'create_task'
        ? 'Escreva o que precisa ser feito. Exemplo: “adicionar pagar boleto amanhã às 9h”.'
        : 'Diga qual tarefa. Exemplo: “concluir lavar louça” ou “adiar resumo de biologia”.';
    }

    if (intent === 'create_task') {
      const parsed = parseTaskText(target);
      await useTaskStore.getState().create({
        title: parsed.title,
        dueDate: parsed.dueDate,
        dueTime: parsed.dueTime,
        priority: parsed.priority,
        category: parsed.category,
        estimatedMinutes: parsed.estimatedMinutes,
        status: 'pending',
      });
      const when = describeParsed(parsed);
      return `Anotado: “${parsed.title}”${when ? ` — ${when}` : ' — sem prazo, aparece em Tarefas'}. ${parsed.dueDate ? '' : 'Diga “adiar” ou ajuste a data em Tarefas se precisar.'}`.trim();
    }

    const match = findTask(useTaskStore.getState().tasks, target);
    if (!match) {
      const pending = useTaskStore.getState().tasks.filter((t) => t.status === 'pending' || t.status === 'in_progress');
      const near = pending.slice(0, 3).map((t) => t.title);
      return near.length
        ? `Não achei “${target}” nas pendentes. Você tem: ${near.join(' • ')}.`
        : `Não achei “${target}” e não há tarefas pendentes agora.`;
    }

    if (intent === 'complete_task') {
      await useTaskStore.getState().toggle(match.id);
      return `Concluí “${match.title}”. ${userName ? `${userName.split(/\s+/)[0]}, ` : ''}uma a menos. Quer ver o que ficou para hoje?`;
    }

    await useTaskStore.getState().postpone(match.id, 1);
    const nextDate = addDaysISO(todayISO(), 1);
    return `Adiei “${match.title}” para amanhã (${formatDateBR(nextDate)}). Se preferir outro dia, ajuste em Tarefas.`;
  };

  const send = async (text: string) => {
    const clean = text.trim();
    if (!clean || thinking) return;
    setInput('');
    setMessages((m) => [...m, { id: nextId(), role: 'user', text: clean }]);
    setThinking(true);
    const intent = detectIntent(clean);
    let replyText: string;
    try {
      if (intent === 'create_task' || intent === 'complete_task' || intent === 'postpone_task') {
        replyText = await runAction(clean, intent);
      } else {
        replyText = answerQuestion(clean, snapshot).text;
      }
    } catch (err) {
      replyText = err instanceof Error ? `Não consegui concluir: ${err.message}` : 'Não consegui concluir isso agora. Tente de novo.';
    } finally {
      setThinking(false);
    }
    // Pequena pausa para a resposta não aparecer "colada" na pergunta.
    window.setTimeout(() => pushBot(replyText), 220);
  };

  return (
    <>
      <button
        onClick={() => setOpen((v) => !v)}
        className="fixed bottom-24 right-4 z-[55] flex h-12 items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-[var(--accent-contrast)] shadow-[0_12px_32px_-10px_color-mix(in_srgb,var(--accent)_75%,transparent)] transition hover:brightness-105 active:scale-95 md:bottom-6 md:right-6"
        aria-label={open ? 'Fechar assistente' : 'Abrir assistente da rotina'}
        title={`${assistantName} — seu assistente local`}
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

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-3.5">
            {messages.map((m) => (
              <div key={m.id} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                <p className={`max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-[13px] leading-5 ${m.role === 'user' ? 'rounded-br-md bg-[var(--accent)] text-[var(--accent-contrast)]' : 'rounded-bl-md bg-[var(--bg-muted)] text-[var(--text)]'}`}>{m.text}</p>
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

          <div className="border-t border-[var(--border)] p-2.5">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {chips.map((s) => (
                <button key={s} className="chip !min-h-7 !px-2.5 !text-[11px]" onClick={() => void send(s)} disabled={thinking}>{s}</button>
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
              <button type="submit" className="btn-primary !min-h-10 !px-3" disabled={!input.trim() || thinking} aria-label="Enviar pergunta">
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
            <p className="mt-1.5 text-center text-[10px] text-[var(--text-soft)]">
              Cria, conclui e adia tarefas. Não substitui o SUAP.{' '}
              <Link to="/dados" className="underline" onClick={() => setOpen(false)}>Dados e backup</Link>
            </p>
          </div>
        </section>
      )}
    </>
  );
}
