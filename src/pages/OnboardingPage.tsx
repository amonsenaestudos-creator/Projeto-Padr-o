import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, BellRing, Check, Compass, Database, Gamepad2, Moon, Palette, Sparkles, Sun, Target, Wand2, X,
} from 'lucide-react';
import { MENU_ITEMS, MENU_SECTIONS } from '@/config/navItems';
import { AvatarMark } from '@/components/AvatarMark';
import { PageHeader } from '@/components/ui';
import { AVATAR_KEYS, type AvatarKey } from '@/services/identity';
import { classifyCapture, describeCapture, CAPTURE_KIND_LABEL, type CaptureKind } from '@/services/capture';
import { saveCapture } from '@/services/captureSave';
import { parseCustomization, serializeCustomization, NOTIFICATION_CATEGORY_LABELS, type NotificationCategory } from '@/services/customization';
import { useSettingsStore } from '@/stores/settingsStore';
import { useAppStore, type ThemePreference } from '@/stores/appStore';
import { useTaskStore } from '@/stores/taskStore';
import { useEventStore } from '@/stores/eventStore';
import { useNoteStore } from '@/stores/noteStore';
import { useInboxStore } from '@/stores/inboxStore';
import { useHabitStore } from '@/stores/habitStore';
import { cn, todayISO } from '@/utils/date';

/**
 * Primeiro acesso guiado.
 *
 * Regras:
 * - toda etapa não essencial pode ser pulada (inclusive o tour inteiro);
 * - nada de dado inventado: a etapa de rotina só explica e aponta o caminho;
 * - a primeira captura usa o mesmo classificador da captura universal;
 * - o tour pode ser refeito em Ajuda → Refazer o tour.
 */

type StepId = 'welcome' | 'goal' | 'identity' | 'look' | 'routine' | 'capture' | 'assistant' | 'notifications';

const STEPS: Array<{ id: StepId; title: string; description: string }> = [
  { id: 'welcome', title: 'Bem-vindo ao ORBE', description: 'Sua vida, conectada. Seis coisas resolvem quase tudo; o resto fica guardado, não na sua cara.' },
  { id: 'goal', title: 'Qual é o seu foco agora?', description: 'Isso só ajusta os atalhos do painel. Não cria tarefas nem compromissos.' },
  { id: 'identity', title: 'Como quer ser chamado?', description: 'Opcional. Nome e avatar aparecem na saudação. Nada sai do aparelho.' },
  { id: 'look', title: 'Um visual que combine com você', description: 'Dá para mudar depois em Temas e Personalizar.' },
  { id: 'routine', title: 'Sua rotina, do seu jeito', description: 'Explicamos como a rotina funciona, quem cadastra os horários é você.' },
  { id: 'capture', title: 'Capture a primeira coisa', description: 'Escreva como falaria. O app identifica se é tarefa, gasto, ideia, hábito ou compromisso.' },
  { id: 'assistant', title: 'Conheça o assistente', description: 'Ele responde e age com prévia de confirmação, usando só os dados deste aparelho.' },
  { id: 'notifications', title: 'Quer ser avisado?', description: 'Avisos do app e lembretes, você decide o que aparece e quando.' },
];

const GOALS = [
  { value: 'estudos', label: 'Estudos e provas', hint: 'Disciplinas, trabalhos e rotina de aula' },
  { value: 'rotina', label: 'Rotina e hábitos', hint: 'Dia a dia, hábitos e treinos' },
  { value: 'projetos', label: 'Projetos e ideias', hint: 'Projetos, anotações e desenvolvimento' },
  { value: 'equilibrio', label: 'Equilíbrio geral', hint: 'Um pouco de tudo, sem sobrecarga' },
  { value: 'leve', label: 'Só o essencial', hint: 'Tarefas do dia e agenda' },
] as const;

const THEMES: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Escuro', icon: Moon },
  { value: 'system', label: 'Sistema', icon: Palette },
];

const STYLES = [
  { value: 'aurora', label: 'Aurora', hint: 'Gradientes suaves (padrão)' },
  { value: 'calm', label: 'Sereno', hint: 'Superfícies lisas, mais sóbrio' },
] as const;

const ASSISTANT_EXAMPLES = [
  'O que eu tenho para hoje?',
  'Adicionar pagar boleto amanhã às 9h',
  'Como está meu equilíbrio nesta semana?',
];

export function OnboardingPage() {
  const navigate = useNavigate();
  const values = useSettingsStore((s) => s.values);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);

  const [stepIndex, setStepIndex] = useState(0);
  const step = STEPS[stepIndex]!;
  const [goal, setGoal] = useState(values.onboarding_goal ?? 'equilibrio');
  const [name, setName] = useState(values.user_name ?? '');
  const [avatar, setAvatar] = useState<AvatarKey>((values.user_avatar as AvatarKey) || 'leaf');
  const [style, setStyle] = useState<'aurora' | 'calm'>(values.ui_style === 'calm' ? 'calm' : 'aurora');
  const [capture, setCapture] = useState('');
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const notifications = useMemo(() => parseCustomization(values.customization, values).notifications, [values]);
  const [notifyOn, setNotifyOn] = useState(notifications.enabled);
  const draft = useMemo(() => (capture.trim() ? classifyCapture(capture) : null), [capture]);

  const persistLook = async (): Promise<void> => {
    await Promise.all([
      setSetting('theme', theme),
      setSetting('ui_style', style),
    ]);
  };

  const understandNotifications = async (enabled: boolean): Promise<void> => {
    setNotifyOn(enabled);
    const base = parseCustomization(values.customization, values);
    const categories = { ...base.notifications.categories } as Record<NotificationCategory, boolean>;
    await setSetting('customization', serializeCustomization({
      ...base,
      notifications: { ...base.notifications, enabled, categories },
    }));
  };

  const finish = async (skipped = false): Promise<void> => {
    setSaving(true);
    setError(null);
    try {
      await Promise.all([
        setSetting('onboarding_done', 'true'),
        setSetting('onboarding_goal', goal),
        setSetting('profile_onboarded', 'true'),
        setSetting('onboarding_last_run', todayISO()),
        ...(skipped ? [setSetting('onboarding_skipped', 'true')] : []),
        setSetting('last_seen_at', todayISO()),
      ]);
      navigate('/', { replace: true });
    } catch {
      setError('Não foi possível salvar suas escolhas. Nada foi perdido, tente de novo.');
    } finally {
      setSaving(false);
    }
  };

  const saveFirstCapture = async (): Promise<void> => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const result = await saveCapture(draft);
      setSavedMessage(result.message);
      setCapture('');
      const kind: CaptureKind = result.kind;
      if (kind === 'task') await useTaskStore.getState().load();
      if (kind === 'event') await useEventStore.getState().loadRange(todayISO(), todayISO());
      if (kind === 'note') await useNoteStore.getState().load();
      if (kind === 'inbox') await useInboxStore.getState().load();
      if (kind === 'habit') await useHabitStore.getState().load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  };

  const next = async () => {
    if (step.id === 'identity') {
      await Promise.all([setSetting('user_name', name.trim()), setSetting('user_avatar', avatar)]);
    }
    if (step.id === 'look') await persistLook();
    if (stepIndex === STEPS.length - 1) { await finish(); return; }
    setStepIndex((i) => Math.min(STEPS.length - 1, i + 1));
  };

  const prev = () => setStepIndex((i) => Math.max(0, i - 1));

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      <PageHeader
        eyebrow="Primeiros passos"
        title="Vamos deixar o app com a sua cara"
        description="Oito passos curtos. Você pode pular qualquer um e refazer depois em Ajuda → Refazer o tour."
        actions={(
          <button className="btn-secondary" onClick={() => void finish(true)} disabled={saving}>
            <X className="h-4 w-4" aria-hidden="true" /> Pular por agora
          </button>
        )}
      />

      <div className="card overflow-hidden">
        <div className="border-b border-[var(--border)] bg-[var(--bg-subtle)] px-5 py-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">
              Passo {stepIndex + 1} de {STEPS.length}
            </p>
            <div className="flex gap-1" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={stepIndex + 1} aria-label="Progresso do tour">
              {STEPS.map((item, index) => (
                <span
                  key={item.id}
                  className={cn('h-1.5 w-5 rounded-full transition-colors', index <= stepIndex ? 'bg-[var(--accent)]' : 'bg-[var(--bg-muted)]')}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-4 p-5 md:p-6">
          <div>
            <h2 className="text-lg font-semibold leading-6">{step.title}</h2>
            <p className="mt-1 text-[13px] leading-5 text-[var(--text-muted)]">{step.description}</p>
          </div>

          {step.id === 'welcome' && (
            <div className="space-y-2">
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { icon: Wand2, title: 'Capture em uma frase', text: 'Tarefa, gasto, ideia ou compromisso: escreva como fala, o app classifica.' },
                  { icon: Target, title: 'Meu dia decidido', text: 'Um próximo passo por vez, com o que atrasou e o que é de hoje.' },
                  { icon: Compass, title: 'Se organiza com você', text: 'Ritual de 2 minutos, plano do dia e revisão do fechamento.' },
                  { icon: Sparkles, title: 'Assistente local', text: 'Entende gíria, responde e age com prévia e desfazer.' },
                  { icon: Gamepad2, title: 'Pausa de verdade', text: 'Seis jogos curtos, sem conta e sem internet.' },
                  { icon: Database, title: 'Tudo no aparelho', text: 'Sem login, sem nuvem. Backup em um arquivo quando quiser.' },
                ].map((item) => (
                  <div key={item.title} className="flex items-start gap-2 rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                    <item.icon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-medium">{item.title}</p>
                      <p className="mt-0.5 text-[11.5px] leading-4 text-[var(--text-muted)]">{item.text}</p>
                    </div>
                  </div>
                ))}
              </div>
              <details className="rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2">
                <summary className="cursor-pointer text-[12px] font-medium">
                  Ver todos os módulos ({MENU_ITEMS.length})
                </summary>
                <div className="mt-2 space-y-2">
                  {MENU_SECTIONS.map((section) => (
                    <div key={section}>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">{section}</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {MENU_ITEMS.filter((item) => item.section === section).map((item) => (
                          <span key={item.to} className="chip !min-h-6 !px-2 !text-[10.5px]">{item.title}</span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </details>
            </div>
          )}

          {step.id === 'goal' && (
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Foco principal">
              {GOALS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  role="radio"
                  aria-checked={goal === item.value}
                  onClick={() => setGoal(item.value)}
                  className={cn(
                    'rounded-[13px] border px-3 py-3 text-left transition-colors',
                    goal === item.value ? 'border-[var(--accent)] bg-[var(--accent-muted)]' : 'border-[var(--border)] hover:border-[var(--border-strong)]',
                  )}
                >
                  <span className="block text-[13px] font-medium">{item.label}</span>
                  <span className="mt-0.5 block text-[11.5px] text-[var(--text-muted)]">{item.hint}</span>
                </button>
              ))}
            </div>
          )}

          {step.id === 'identity' && (
            <div className="space-y-3">
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Nome (opcional)</span>
                <input className="input" value={name} maxLength={40} placeholder="Como quer ser chamado?" onChange={(e) => setName(e.target.value)} />
              </label>
              <div>
                <p className="mb-1.5 text-sm font-medium">Avatar</p>
                <div className="grid grid-cols-10 gap-1.5" role="radiogroup" aria-label="Avatar">
                  {AVATAR_KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={avatar === key}
                      aria-label={`Avatar ${key}`}
                      onClick={() => setAvatar(key)}
                      className={cn(
                        'flex aspect-square items-center justify-center rounded-lg border transition-colors',
                        avatar === key ? 'border-[var(--accent)] bg-[var(--accent-muted)] text-[var(--accent)]' : 'border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--border-strong)]',
                      )}
                    >
                      <AvatarMark value={key} size={18} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step.id === 'look' && (
            <div className="space-y-3">
              <div>
                <p className="mb-1.5 text-sm font-medium">Tema</p>
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tema">
                  {THEMES.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      role="radio"
                      aria-checked={theme === item.value}
                      onClick={() => { setTheme(item.value); void setSetting('theme', item.value); }}
                      className={cn('chip !min-h-9 !px-3 !text-xs', theme === item.value && 'chip-active')}
                    >
                      <item.icon className="h-3.5 w-3.5" aria-hidden="true" /> {item.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-sm font-medium">Estilo do painel</p>
                <div className="flex flex-wrap gap-1.5">
                  {STYLES.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      aria-pressed={style === item.value}
                      onClick={() => setStyle(item.value)}
                      className={cn('chip !min-h-9 !px-3 !text-xs', style === item.value && 'chip-active')}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[11.5px] text-[var(--text-muted)]">Mais estilos e cores em Temas.</p>
              </div>
            </div>
          )}

          {step.id === 'routine' && (
            <div className="space-y-2 text-[13px] leading-5 text-[var(--text-muted)]">
              <p>A rotina junta o que acontece sempre no mesmo horário: aulas, ônibus, igreja, treino, sono. O planejador usa isso para não sugerir tarefa em cima de um compromisso.</p>
              <div className="rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                <p className="text-[12.5px] font-medium text-[var(--text)]">O app se organiza junto com você</p>
                <ul className="mt-1.5 space-y-1 text-[11.5px]">
                  <li><span className="font-medium text-[var(--text)]">Ritual de 2 minutos:</span> escreva o que está solto, escolha uma coisa para hoje e confirme. As tarefas nascem prontas.</li>
                  <li><span className="font-medium text-[var(--text)]">Plano do dia:</span> o painel cruza rotina, prazos e carga e sugere por onde começar.</li>
                  <li><span className="font-medium text-[var(--text)]">Revisão:</span> no fim do dia você fecha o que saiu e deixa o amanhã encaminhado.</li>
                </ul>
                <p className="mt-1.5 text-[11px]">Nada é inventado: toda sugestão vem do que você cadastrou e pode ser ignorada.</p>
              </div>
              <div className="rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                <p className="text-[12.5px] font-medium text-[var(--text)]">Nada é criado automaticamente aqui.</p>
                <p className="mt-1 text-[11.5px]">Quando quiser, abra Bloqueios fixos ou importe a rotina base em Dados → Importar.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className="btn-secondary !min-h-8 !px-3 !text-xs" onClick={() => navigate('/bloqueios')}>Abrir bloqueios</button>
                  <button type="button" className="btn-secondary !min-h-8 !px-3 !text-xs" onClick={() => navigate('/dados')}>Ver rotina base</button>
                </div>
              </div>
            </div>
          )}

          {step.id === 'capture' && (
            <div className="space-y-2">
              <label className="block text-sm">
                <span className="mb-1 block font-medium">O que você quer guardar?</span>
                <input
                  className="input"
                  value={capture}
                  maxLength={400}
                  placeholder="Ex.: prova de matemática na próxima semana / gastei 20 reais no lanche"
                  onChange={(e) => { setCapture(e.target.value); setSavedMessage(null); }}
                />
              </label>
              {draft && (
                <div className="rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">Prévia</p>
                  <p className="mt-1 text-[13px] font-medium">{CAPTURE_KIND_LABEL[draft.kind]} · {draft.title}</p>
                  <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                    {describeCapture(draft) || 'Sem data, o destino decide o resto.'}
                  </p>
                  {draft.question && <p className="mt-1 text-[11.5px] text-[var(--warn)]">{draft.question}</p>}
                  <button type="button" className="btn-primary mt-2 !min-h-8 !px-3 !text-xs" onClick={() => void saveFirstCapture()} disabled={saving}>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" /> Salvar como {CAPTURE_KIND_LABEL[draft.kind].toLowerCase()}
                  </button>
                </div>
              )}
              {savedMessage && <p className="text-[12.5px] text-[var(--ok)]" role="status">{savedMessage}</p>}
              <p className="text-[11.5px] text-[var(--text-muted)]">Dá para pular: a captura rápida continua no botão + de qualquer tela.</p>
            </div>
          )}

          {step.id === 'assistant' && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {ASSISTANT_EXAMPLES.map((example) => (
                  <span key={example} className="chip !min-h-8 !px-2.5 !text-[11.5px]">{example}</span>
                ))}
              </div>
              <p className="text-[12.5px] leading-5 text-[var(--text-muted)]">
                O assistente só altera algo depois da sua confirmação e oferece desfazer. Ele não usa IA externa nem envia seus dados.
              </p>
              <button
                type="button"
                className="btn-secondary !min-h-9 !px-3 !text-xs"
                onClick={() => window.dispatchEvent(new CustomEvent('assistant:open'))}
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" /> Abrir o assistente
              </button>
            </div>
          )}

          {step.id === 'notifications' && (
            <div className="space-y-3">
              <div className="flex items-start gap-3 rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium">Avisos dentro do app</p>
                  <p className="mt-0.5 text-[11.5px] leading-4 text-[var(--text-muted)]">
                    Atrasos, tarefas de hoje, hábitos pendentes e entregas próximas. Sem push: com o app fechado, quem avisa são os alarmes do Android.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={notifyOn}
                  aria-label="Ativar avisos no app"
                  onClick={() => void understandNotifications(!notifyOn)}
                  className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors', notifyOn ? 'bg-[var(--accent)]' : 'bg-[var(--bg-muted)]')}
                >
                  <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', notifyOn ? 'left-[22px]' : 'left-0.5')} />
                </button>
              </div>
              <div>
                <p className="mb-1 text-[12.5px] font-medium">Categorias ligadas</p>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(NOTIFICATION_CATEGORY_LABELS).map(([key, label]) => (
                    <span key={key} className={cn('chip !min-h-7 !px-2 !text-[11px]', notifications.categories[key as NotificationCategory] ? 'chip-active' : '')}>
                      {label}
                    </span>
                  ))}
                </div>
                <p className="mt-1 text-[11.5px] text-[var(--text-muted)]">Ajuste fino (silêncio, antecedência) em Personalizar → Notificações.</p>
              </div>
            </div>
          )}

          {error && <p className="text-sm text-[var(--danger)]" role="alert">{error}</p>}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--bg-subtle)] px-5 py-3">
          <button className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={prev} disabled={stepIndex === 0 || saving}>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Voltar
          </button>
          <div className="flex items-center gap-2">
            <button
              className="text-xs text-[var(--text-muted)] underline decoration-dotted"
              onClick={() => setStepIndex((i) => Math.min(STEPS.length - 1, i + 1))}
              disabled={saving}
            >
              Pular esta etapa
            </button>
            <button className="btn-primary !min-h-9 !px-3.5 !text-xs" onClick={() => void next()} disabled={saving}>
              {stepIndex === STEPS.length - 1 ? 'Concluir e abrir o painel' : 'Continuar'}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <p className="text-center text-[11px] text-[var(--text-soft)]">
        Você pode refazer este tour em Ajuda → Refazer o tour. Dicas já vistas não voltam a aparecer.
      </p>
    </div>
  );
}
