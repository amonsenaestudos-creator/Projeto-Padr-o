import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, Send, Sparkles, X } from 'lucide-react';
import { useTaskStore } from '@/stores/taskStore';
import { useEventStore } from '@/stores/eventStore';
import { useAcademicsStore } from '@/stores/academicsStore';
import { useAssignmentStore } from '@/stores/assignmentStore';
import { useHabitStore } from '@/stores/habitStore';
import { useNoteStore } from '@/stores/noteStore';
import { useProjectStore } from '@/stores/projectStore';
import { computeAverage } from '@/services/academics';
import { isAssignmentDone } from '@/services/assignments';
import { isTaskOverdue, isTaskPending } from '@/services/priorities';
import { isScheduledOn } from '@/services/habits';
import { formatDateBR, todayISO } from '@/utils/date';
import { addDaysISO } from '@/services/smartPlanner';

interface Message { role: 'user' | 'bot'; text: string }

const SUGGESTIONS = ['O que tenho hoje?', 'Tarefas atrasadas', 'Como estão minhas notas?', 'Próximos trabalhos', 'Hábitos de hoje'];

export function AssistantChat() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([
    { role: 'bot', text: 'Oi! Sou o assistente local da sua rotina. Posso responder sobre tarefas, compromissos, notas, trabalhos, hábitos, projetos e anotações — usando só os dados salvos aqui.' },
  ]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const tasks = useTaskStore((s) => s.tasks);
  const events = useEventStore((s) => s.events);
  const subjects = useAcademicsStore((s) => s.subjects);
  const assignments = useAssignmentStore((s) => s.assignments);
  const habits = useHabitStore((s) => s.habits);
  const notes = useNoteStore((s) => s.notes);
  const projects = useProjectStore((s) => s.projects);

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
    ]);
  }, [open]);

  useEffect(() => {
    if (open) scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, open]);

  const answer = useMemo(() => (question: string): string => {
    const q = question.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const today = todayISO();
    const pending = tasks.filter(isTaskPending);
    const todayTasks = pending.filter((t) => t.dueDate === today);
    const overdue = pending.filter((t) => isTaskOverdue(t, today));
    const todayEvents = events.filter((e) => e.startDate === today).sort((a, b) => (a.startTime ?? '99').localeCompare(b.startTime ?? '99'));
    const nextEvents = [...events].filter((e) => e.startDate >= today).sort((a, b) => (a.startDate + (a.startTime ?? '')).localeCompare(b.startDate + (b.startTime ?? ''))).slice(0, 4);
    const openAssignments = assignments.filter((a) => !isAssignmentDone(a));
    const dueSoon = openAssignments.filter((a) => a.dueDate && a.dueDate >= today && a.dueDate <= addDaysISO(today, 7)).sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
    const list = (items: string[], max = 5) => items.slice(0, max).join('; ') + (items.length > max ? `; e mais ${items.length - max}.` : '.');

    if (/^(oi|ola|bom dia|boa tarde|boa noite|eai|e ai)/.test(q)) {
      return `Oi! Hoje é ${formatDateBR(today)}. Você tem ${pending.length} tarefa(s) pendente(s), ${todayEvents.length} compromisso(s) hoje e ${openAssignments.length} trabalho(s) em aberto. Quer saber o que priorizar?`;
    }
    if (/atrasad|vencid|esquec/.test(q)) {
      if (overdue.length === 0) return 'Nenhuma tarefa atrasada agora. Sua lista está em dia — bom momento para adiantar algo leve ou descansar.';
      return `Você tem ${overdue.length} tarefa(s) atrasada(s): ${list(overdue.map((t) => `${t.title} (prazo ${t.dueDate ? formatDateBR(t.dueDate) : 'sem data'})`))} Abra Tarefas para concluir ou adiar com consciência.`;
    }
    if (/nota|media|boletim|suap|unidade|prova|avaliac/.test(q) && !/trabalho/.test(q)) {
      if (subjects.length === 0) return 'Ainda não há disciplinas cadastradas. Em Estudos você pode lançar as 3 unidades, 3 avaliações por unidade e acompanhar a média.';
      const rows = subjects.filter((s) => s.status !== 'archived').map((s) => {
        const avg = computeAverage(s);
        return `${s.name}: ${avg.value === null ? 'sem notas' : avg.label}`;
      });
      return `Suas médias atuais: ${list(rows, 6)} O cálculo segue a regra de cada disciplina. As notas oficiais continuam no SUAP.`;
    }
    if (/trabalho|entrega|assignment|prazo/.test(q)) {
      if (openAssignments.length === 0) return 'Nenhum trabalho em aberto. Se tiver algo novo, cadastre em Trabalhos ou capture na Caixa de entrada.';
      return `Trabalhos em aberto: ${list(openAssignments.map((a) => `${a.title}${a.dueDate ? ` (${formatDateBR(a.dueDate)})` : ''}`))}${dueSoon.length ? ` Destaque: ${dueSoon.length} entrega(s) nos próximos 7 dias.` : ''}`;
    }
    if (/habito|rotina diaria|streak|sequencia/.test(q)) {
      const todayHabits = habits.filter((h) => h.active && isScheduledOn(h, today));
      const done = todayHabits.filter((h) => h.logs.some((l) => l.completed && l.date === today));
      if (todayHabits.length === 0) return 'Nenhum hábito programado para hoje. Você pode criar ou ajustar hábitos em Hábitos.';
      return `Hábitos de hoje: ${done.length}/${todayHabits.length} concluído(s). ${todayHabits.map((h) => `${h.name}${done.some((d) => d.id === h.id) ? ' ✓' : ''}`).join(' • ')}. Sem cobrança: o importante é retomar.`;
    }
    if (/compromisso|agenda|evento|aula|hoje|amanha|semana/.test(q)) {
      const parts: string[] = [];
      if (todayEvents.length) parts.push(`Hoje: ${todayEvents.map((e) => `${e.title}${e.startTime ? ` às ${e.startTime.slice(0, 5)}` : ''}`).join(' • ')}.`);
      else parts.push('Hoje não há compromissos registrados.');
      if (nextEvents.length) parts.push(`Próximos: ${nextEvents.map((e) => `${e.title} (${formatDateBR(e.startDate)})`).join(' • ')}.`);
      if (todayTasks.length) parts.push(`Tarefas para hoje: ${todayTasks.map((t) => t.title).join(' • ')}.`);
      return parts.join(' ');
    }
    if (/anotac|nota de|resumo|ideia/.test(q)) {
      if (notes.length === 0) return 'Nenhuma anotação salva ainda. A Caixa de entrada é ótima para guardar ideias rapidamente.';
      return `Você tem ${notes.length} anotação(ões). Recentes: ${list(notes.slice(0, 4).map((n) => n.title))}`;
    }
    if (/projeto/.test(q)) {
      const active = projects.filter((p) => p.status === 'active');
      if (active.length === 0) return 'Nenhum projeto ativo no momento. Em Projetos você transforma objetivos em etapas e tarefas.';
      return `Projetos ativos: ${list(active.map((p) => `${p.name} (${p.steps.filter((s) => s.completed).length}/${p.steps.length} etapas)`))}`;
    }
    if (/treino|academia|exercicio/.test(q)) return 'Seus treinos ficam em Treinos, com exercícios e histórico de sessões. O app não recomenda aumentar carga automaticamente — registre o que você fez e evolua com segurança.';
    if (/corte|cabelo|glow|estetica|pele/.test(q)) return 'A área Glow Up organiza cortes de cabelo, formato do rosto, rotina de pele e próximos cuidados. Toque em Glow Up no menu para montar seu plano.';
    if (/prioriza|foco|comecar|primeiro/.test(q)) {
      const ranked = pending.filter((t) => t.dueDate && t.dueDate <= addDaysISO(today, 1)).sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
      if (ranked.length === 0) return 'Sem prazos imediatos. Sugestão: escolha uma tarefa pequena (até 15 min) e comece por ela para criar embalo.';
      return `Sugestão de foco: ${ranked.slice(0, 3).map((t, i) => `${i + 1}. ${t.title}${t.dueDate === today ? ' (hoje)' : ''}`).join(' • ')}. Comece pela mais curta se estiver sem energia.`;
    }
    return `Não entendi como pergunta de organização, mas posso ajudar com: tarefas e atrasos, o que tenho hoje, notas e unidades, trabalhos, hábitos, projetos, anotações e Glow Up. Exemplo: “o que tenho amanhã?” ou “como estão minhas médias?”.`;
  }, [tasks, events, subjects, assignments, habits, notes, projects]);

  const send = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setMessages((m) => [...m, { role: 'user', text: clean }, { role: 'bot', text: answer(clean) }]);
    setInput('');
  };

  return (
    <>
      <button
        onClick={() => setOpen((v) => !v)}
        className="fixed bottom-24 right-4 z-[55] flex h-12 items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-[var(--accent-contrast)] shadow-[0_12px_32px_-10px_color-mix(in_srgb,var(--accent)_75%,transparent)] transition hover:brightness-105 active:scale-95 md:bottom-6 md:right-6"
        aria-label={open ? 'Fechar assistente' : 'Abrir assistente da rotina'}
        title="Assistente da rotina"
      >
        {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Sparkles className="h-5 w-5" aria-hidden="true" />}
        <span className="hidden sm:inline">{open ? 'Fechar' : 'Perguntar'}</span>
      </button>

      {open && (
        <section
          className="fixed bottom-[148px] right-3 z-[56] flex max-h-[70vh] w-[calc(100vw-24px)] max-w-sm flex-col overflow-hidden rounded-[20px] border border-[var(--border)] bg-[var(--bg-elev)] shadow-[0_24px_70px_-20px_rgba(0,0,0,0.5)] md:bottom-24 md:right-6"
          aria-label="Assistente da rotina"
        >
          <header className="flex items-center gap-2.5 border-b border-[var(--border)] px-4 py-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-muted)] text-[var(--accent)]"><Bot className="h-5 w-5" aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Assistente da rotina</p>
              <p className="text-[11px] text-[var(--text-muted)]">Local, privado e baseado nos seus dados</p>
            </div>
            <button className="icon-btn !h-8 !w-8" onClick={() => setOpen(false)} aria-label="Fechar assistente"><X className="h-4 w-4" aria-hidden="true" /></button>
          </header>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-3.5">
            {messages.map((m, i) => (
              <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                <p className={`max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-[13px] leading-5 ${m.role === 'user' ? 'rounded-br-md bg-[var(--accent)] text-[var(--accent-contrast)]' : 'rounded-bl-md bg-[var(--bg-muted)] text-[var(--text)]'}`}>{m.text}</p>
              </div>
            ))}
          </div>

          <div className="border-t border-[var(--border)] p-2.5">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {SUGGESTIONS.map((s) => (
                <button key={s} className="chip !min-h-7 !px-2.5 !text-[11px]" onClick={() => send(s)}>{s}</button>
              ))}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2">
              <input className="input !min-h-10 text-sm" placeholder="Pergunte sobre sua rotina…" value={input} onChange={(e) => setInput(e.target.value)} aria-label="Pergunta para o assistente" />
              <button type="submit" className="btn-primary !min-h-10 !px-3" disabled={!input.trim()} aria-label="Enviar pergunta"><Send className="h-4 w-4" aria-hidden="true" /></button>
            </form>
            <p className="mt-1.5 text-center text-[10px] text-[var(--text-soft)]">
              Não substitui o SUAP. <Link to="/dados" className="underline" onClick={() => setOpen(false)}>Dados e backup</Link>
            </p>
          </div>
        </section>
      )}
    </>
  );
}
