import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BookOpenCheck, CalendarDays, Check, CircleAlert, HeartPulse, Moon, Settings2 } from 'lucide-react';
import { Modal } from '@/components/ui';
import { useTaskStore } from '@/stores/taskStore';
import { useEventStore } from '@/stores/eventStore';
import { useHabitStore } from '@/stores/habitStore';
import { useAssignmentStore } from '@/stores/assignmentStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { badgeLabel, buildNotifications, type AppNotification, type NotificationKind } from '@/services/notifications';
import { parseCustomization, type NotificationCategory } from '@/services/customization';
import { addDaysISO } from '@/services/smartPlanner';
import { todayISO } from '@/utils/date';
import { cn } from '@/utils/date';

const KIND_ICON: Record<NotificationKind, typeof Bell> = {
  task: CircleAlert,
  habit: HeartPulse,
  event: CalendarDays,
  assignment: BookOpenCheck,
  alarm: Bell,
};

const KIND_CATEGORY: Record<NotificationKind, NotificationCategory> = {
  task: 'tarefas',
  habit: 'habitos',
  event: 'eventos',
  assignment: 'tarefas',
  alarm: 'alarmes',
};

/**
 * Central de avisos locais (não é push).
 *
 * Os avisos são calculados com dados reais (atrasos, tarefas de hoje, hábitos,
 * compromissos e entregas próximas) e respeitam as categorias ligadas em
 * Personalizar → Notificações. Nada é enviado para fora.
 */
export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const tasks = useTaskStore((s) => s.tasks);
  const events = useEventStore((s) => s.events);
  const habits = useHabitStore((s) => s.habits);
  const assignments = useAssignmentStore((s) => s.assignments);
  const values = useSettingsStore((s) => s.values);
  const prefs = useMemo(() => parseCustomization(values.customization, values).notifications, [values]);

  useEffect(() => {
    if (!open) return;
    const today = todayISO();
    void Promise.allSettled([
      useTaskStore.getState().load(),
      useEventStore.getState().loadRange(addDaysISO(today, -1), addDaysISO(today, 21)),
      useHabitStore.getState().load(),
      useAssignmentStore.getState().load(),
    ]);
  }, [open]);

  const notifications = useMemo(() => {
    if (!prefs.enabled) return [];
    return buildNotifications({ tasks, events, habits, assignments })
      .filter((item) => prefs.categories[KIND_CATEGORY[item.kind]] !== false);
  }, [tasks, events, habits, assignments, prefs]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-elev)] text-[var(--text-muted)] transition-colors hover:text-[var(--text)]"
        aria-label={notifications.length > 0 ? `Avisos: ${notifications.length}` : 'Avisos'}
        aria-haspopup="dialog"
        title="Avisos"
      >
        <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
        {notifications.length > 0 && (
          <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-bold leading-none text-[var(--accent-contrast)]">
            {badgeLabel(notifications.length)}
          </span>
        )}
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Avisos"
        description="Calculados agora com os dados deste aparelho."
        footer={(
          <>
            <Link to="/configuracoes?aba=aparencia" className="btn-secondary" onClick={() => setOpen(false)}>
              <Settings2 className="h-4 w-4" aria-hidden="true" /> Configurar
            </Link>
            <button type="button" className="btn-primary" onClick={() => setOpen(false)}>
              <Check className="h-4 w-4" aria-hidden="true" /> Entendi
            </button>
          </>
        )}
      >
        {!prefs.enabled ? (
          <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-6 text-center">
            <Moon className="mx-auto h-6 w-6 text-[var(--text-soft)]" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium">Avisos desligados</p>
            <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
              Você desativou os avisos em Personalizar → Notificações. Nada é exibido aqui enquanto estiver assim.
            </p>
          </div>
        ) : notifications.length === 0 ? (
          <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-6 text-center">
            <Check className="mx-auto h-6 w-6 text-[var(--ok)]" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium">Tudo em ordem</p>
            <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">Nada atrasado, nenhum hábito pendente e nenhuma entrega próxima.</p>
          </div>
        ) : (
          <ul className="space-y-1.5">
            {notifications.map((item: AppNotification) => {
              const Icon = KIND_ICON[item.kind];
              return (
                <li key={item.id}>
                  <Link
                    to={item.to}
                    onClick={() => setOpen(false)}
                    className="flex items-start gap-3 rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2.5 transition-colors hover:border-[var(--border-strong)]"
                  >
                    <span
                      className={cn(
                        'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                        item.tone === 'danger' ? 'bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] text-[var(--danger)]'
                          : item.tone === 'warn' ? 'bg-[color-mix(in_srgb,var(--warn)_16%,transparent)] text-[var(--warn)]'
                            : 'bg-[var(--accent-soft)] text-[var(--accent)]',
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium">{item.title}</span>
                      <span className="mt-0.5 block text-[11.5px] leading-4 text-[var(--text-muted)]">{item.body}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-center text-[10.5px] text-[var(--text-soft)]">
          Avisos do app. Lembretes com o app fechado dependem do Android e de permissão do sistema.
        </p>
      </Modal>
    </>
  );
}
