import { lazy, useEffect, useRef, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AppLayout } from '@/layouts/AppLayout';
const DashboardPage = lazy(() => import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const TasksPage = lazy(() => import('@/pages/TasksPage').then((m) => ({ default: m.TasksPage })));
const AgendaPage = lazy(() => import('@/pages/AgendaPage').then((m) => ({ default: m.AgendaPage })));
const StudiesPage = lazy(() => import('@/pages/StudiesPage').then((m) => ({ default: m.StudiesPage })));
const FlashcardsPage = lazy(() => import('@/pages/FlashcardsPage').then((m) => ({ default: m.FlashcardsPage })));
const MenuPage = lazy(() => import('@/pages/MenuPage').then((m) => ({ default: m.MenuPage })));
const SettingsPage = lazy(() => import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const MySpacePage = lazy(() => import('@/pages/MySpacePage').then((m) => ({ default: m.MySpacePage })));
const HabitsPage = lazy(() => import('@/pages/HabitsPage').then((m) => ({ default: m.HabitsPage })));
const WorkoutsPage = lazy(() => import('@/pages/WorkoutsPage').then((m) => ({ default: m.WorkoutsPage })));
const NotesPage = lazy(() => import('@/pages/NotesPage').then((m) => ({ default: m.NotesPage })));
const AlarmsPage = lazy(() => import('@/pages/AlarmsPage').then((m) => ({ default: m.AlarmsPage })));
const AssignmentsPage = lazy(() => import('@/pages/AssignmentsPage').then((m) => ({ default: m.AssignmentsPage })));
const ReportsPage = lazy(() => import('@/pages/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const PlanningPage = lazy(() => import('@/pages/PlanningPage').then((m) => ({ default: m.PlanningPage })));
const DataPage = lazy(() => import('@/pages/DataPage').then((m) => ({ default: m.DataPage })));
const InboxPage = lazy(() => import('@/pages/InboxPage').then((m) => ({ default: m.InboxPage })));
const ProjectsPage = lazy(() => import('@/pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage })));
const ReviewPage = lazy(() => import('@/pages/ReviewPage').then((m) => ({ default: m.ReviewPage })));
const HistoryPage = lazy(() => import('@/pages/HistoryPage').then((m) => ({ default: m.HistoryPage })));
const GlowUpPage = lazy(() => import('@/pages/GlowUpPage').then((m) => ({ default: m.GlowUpPage })));
const FixedBlocksPage = lazy(() => import('@/pages/FixedBlocksPage').then((m) => ({ default: m.FixedBlocksPage })));
const FinancePage = lazy(() => import('@/pages/FinancePage').then((m) => ({ default: m.FinancePage })));
const LearningPage = lazy(() => import('@/pages/LearningPage').then((m) => ({ default: m.LearningPage })));
const LeisurePage = lazy(() => import('@/pages/LeisurePage').then((m) => ({ default: m.LeisurePage })));
const MusicPage = lazy(() => import('@/pages/MusicPage').then((m) => ({ default: m.MusicPage })));
const JournalPage = lazy(() => import('@/pages/JournalPage').then((m) => ({ default: m.JournalPage })));
const CustomizePage = lazy(() => import('@/pages/CustomizePage').then((m) => ({ default: m.CustomizePage })));
const ThemesPage = lazy(() => import('@/pages/ThemesPage').then((m) => ({ default: m.ThemesPage })));
const HelpPage = lazy(() => import('@/pages/HelpPage').then((m) => ({ default: m.HelpPage })));
const OnboardingPage = lazy(() => import('@/pages/OnboardingPage').then((m) => ({ default: m.OnboardingPage })));
const LibraryPage = lazy(() => import('@/pages/LibraryPage').then((m) => ({ default: m.LibraryPage })));
const IntegrationsPage = lazy(() => import('@/pages/IntegrationsPage').then((m) => ({ default: m.IntegrationsPage })));
const CreditsPage = lazy(() => import('@/pages/CreditsPage').then((m) => ({ default: m.CreditsPage })));
import { db, STORAGE_WARNING_EVENT } from '@/database/database';
import { applyCustomization, parseCustomization } from '@/services/customization';
import { useAppStore } from '@/stores/appStore';
import { applyAccent } from '@/utils/accent';
import { applyBackground, applyDensity, applyUiStyle, parseIdentity } from '@/services/identity';
import { useSettingsStore } from '@/stores/settingsStore';
import { useTaskStore } from '@/stores/taskStore';
import { useFixedBlockStore } from '@/stores/fixedBlockStore';
import { useProjectStore } from '@/stores/projectStore';
import { useInboxStore } from '@/stores/inboxStore';
import { useRoutineStore } from '@/stores/routineStore';
import { runAutoDone } from '@/services/autoDone';
import { todayISO } from '@/utils/date';

export function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const landedRef = useRef(false);
  const theme = useAppStore((s) => s.theme);
  const setReady = useAppStore((s) => s.setReady);
  const setDbError = useAppStore((s) => s.setDbError);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const ready = useAppStore((s) => s.ready);
  const dbError = useAppStore((s) => s.dbError);
  const loadSettings = useSettingsStore((s) => s.load);
  const loadTasks = useTaskStore((s) => s.load);
  const accentColor = useSettingsStore((s) => s.values.accent_color);
  const background = useSettingsStore((s) => s.values.ui_bg);
  const density = useSettingsStore((s) => s.values.ui_density);
  const uiStyle = useSettingsStore((s) => s.values.ui_style);
  const customizationRaw = useSettingsStore((s) => s.values.customization);
  const settingsValues = useSettingsStore((s) => s.values);
  const [slowInit, setSlowInit] = useState(false);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  useEffect(() => {
    const onWarning = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      setStorageWarning(detail || 'Seus dados podem não estar sendo salvos neste navegador.');
    };
    window.addEventListener(STORAGE_WARNING_EVENT, onWarning);
    return () => window.removeEventListener(STORAGE_WARNING_EVENT, onWarning);
  }, []);

  useEffect(() => {
    applyAccent(accentColor);
  }, [accentColor]);

  useEffect(() => {
    const identity = parseIdentity({ ui_density: density, ui_style: uiStyle });
    applyDensity(identity.density);
    applyUiStyle(identity.style);
  }, [density, uiStyle]);

  useEffect(() => {
    applyBackground(parseIdentity({ ui_bg: background }).background);
  }, [background]);

  useEffect(() => {
    document.documentElement.dataset.discreet = settingsValues.discreet_mode === 'true' ? 'true' : 'false';
  }, [settingsValues.discreet_mode]);

  useEffect(() => {
    // Personalização avançada + tema ativo (inclui overrides de aparência).
    applyCustomization(parseCustomization(customizationRaw, settingsValues));
  }, [customizationRaw, settingsValues]);

  useEffect(() => {
    useAppStore.getState().setTheme(theme);
    if (theme !== 'system') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => useAppStore.getState().setTheme('system');
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [theme]);

  const onboardingDone = settingsValues.onboarding_done === 'true' || settingsValues.profile_onboarded === 'true';

  // Primeiro acesso de verdade: banco sem tarefas e sem tour concluído abre o guia.
  useEffect(() => {
    if (!ready || onboardingDone) return;
    if (location.pathname !== '/' && location.pathname !== import.meta.env.BASE_URL) return;
    if (useTaskStore.getState().tasks.length > 0) return;
    navigate('/boas-vindas', { replace: true });
  }, [ready, onboardingDone, location.pathname, navigate]);

  // Guarda a data da visita anterior (para o painel reconhecer quem ficou dias fora).
  useEffect(() => {
    if (!ready) return;
    const values = useSettingsStore.getState().values;
    const previous = values.last_seen_at;
    const today = todayISO();
    if (previous && previous !== today) void setSetting('last_seen_prev', previous);
    void setSetting('last_seen_at', today);
  }, [ready, setSetting]);

  useEffect(() => {
    // Em React StrictMode (dev) o efeito roda duas vezes: cada execução mantém o próprio
    // controle de montagem, e db.init() é idempotente (promessa compartilhada).
    let mounted = true;
    let cleanupMaintenance: (() => void) | null = null;
    const slowTimer = window.setTimeout(() => {
      if (mounted) setSlowInit(true);
    }, 5000);

    (async () => {
      try {
        await db.init();
        await loadSettings();
        // Apply persisted theme preference if present
        const savedTheme = useSettingsStore.getState().values.theme;
        if (savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system') {
          useAppStore.getState().setTheme(savedTheme);
        }
        // Personalização: página inicial escolhida (apenas na primeira abertura da aba).
        if (!landedRef.current) {
          landedRef.current = true;
          const landing = parseCustomization(
            useSettingsStore.getState().values.customization,
            useSettingsStore.getState().values,
          ).behavior.defaultLanding;
          const path = window.location.pathname;
          if (landing !== '/' && (path === '/' || path === import.meta.env.BASE_URL)) {
            navigate(landing, { replace: true });
          }
        }
        // Conclui tarefas recorrentes/atividades de rotina que passaram do horário há muito tempo.
        const runMaintenance = async () => {
          const res = await runAutoDone();
          if (res.tasks > 0) await useTaskStore.getState().load();
          if (res.routines > 0 && useRoutineStore.getState().routines.length > 0) {
            await useRoutineStore.getState().load(useRoutineStore.getState().date);
          }
        };
        await runMaintenance().catch(() => undefined);
        await loadTasks();
        void Promise.allSettled([
          useFixedBlockStore.getState().load(),
          useProjectStore.getState().load(),
          useInboxStore.getState().load(),
        ]);
        if (mounted) setReady(true);

        // Enquanto o app estiver aberto, reavalia a cada 5 minutos e ao voltar para a aba.
        const timer = window.setInterval(() => { void runMaintenance().catch(() => undefined); }, 5 * 60 * 1000);
        const onVisible = () => {
          if (document.visibilityState === 'visible') void runMaintenance().catch(() => undefined);
        };
        document.addEventListener('visibilitychange', onVisible);
        cleanupMaintenance = () => {
          window.clearInterval(timer);
          document.removeEventListener('visibilitychange', onVisible);
        };
      } catch (err) {
        console.error('Erro ao inicializar app:', err);
        if (mounted) {
          setDbError(err instanceof Error ? err.message : 'Falha ao inicializar o banco de dados local.');
          setReady(true);
        }
      } finally {
        window.clearTimeout(slowTimer);
      }
    })();

    return () => {
      mounted = false;
      cleanupMaintenance?.();
      window.clearTimeout(slowTimer);
    };
  }, [loadSettings, loadTasks, setDbError, setReady]);

  if (!ready) {
    return (
      <div className="app-shell flex min-h-screen items-center justify-center bg-[var(--bg)] px-6 text-[var(--text)]">
        <div className="w-full max-w-md text-center">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--bg-elev)] shadow-soft">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)]">
              <span className="text-sm font-bold tracking-tight">CR</span>
            </div>
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">Central de Rotina</p>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight">Preparando seu espaço</h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">Carregando banco de dados local e preferências.</p>

          <div className="mx-auto mt-6 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-[var(--bg-muted)]">
            <div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--accent)]" />
          </div>

          {slowInit && (
            <div className="mt-6 card-flat p-4 text-left">
              <p className="text-sm font-medium">Isso está demorando mais que o esperado</p>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                O armazenamento local pode estar inicializando lentamente no navegador. Se continuar travado, tente recarregar a página.
              </p>
              <button className="btn-secondary mt-3" onClick={() => window.location.reload()}>
                Recarregar
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (dbError) {
    return (
      <div className="app-shell flex min-h-screen items-center justify-center bg-[var(--bg)] px-6 text-[var(--text)]">
        <div className="card w-full max-w-lg p-6">
          <p className="section-title">Inicialização</p>
          <h1 className="mt-2 text-xl font-semibold">Não foi possível iniciar o banco local</h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            O aplicativo precisa do armazenamento local para funcionar. Nenhum dado foi apagado intencionalmente.
          </p>
          <pre className="callout callout-danger mt-4 overflow-auto whitespace-pre-wrap break-words text-xs text-[var(--danger)]">{dbError}</pre>
          <div className="mt-4 flex gap-2">
            <button className="btn-primary" onClick={() => window.location.reload()}>
              Tentar novamente
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {storageWarning && (
        <div className="fixed inset-x-0 top-0 z-50 border-b border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_12%,var(--bg-elev))] px-4 py-2 text-xs text-[var(--text)]">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2">
            <TriangleAlert className="h-4 w-4 shrink-0 text-[var(--danger)]" aria-hidden="true" />
            <span className="min-w-0 flex-1 leading-5">{storageWarning}</span>
            <Link to="/dados" className="shrink-0 font-medium text-[var(--accent)] underline" onClick={() => setStorageWarning(null)}>Abrir Dados</Link>
            <button className="shrink-0 text-[var(--text-muted)] underline" onClick={() => setStorageWarning(null)}>Fechar</button>
          </div>
        </div>
      )}
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/tarefas" element={<TasksPage />} />
        <Route path="/agenda" element={<AgendaPage />} />
        <Route path="/estudos" element={<StudiesPage />} />
        <Route path="/flashcards" element={<FlashcardsPage />} />
        <Route path="/menu" element={<MenuPage />} />
        <Route path="/planejamento" element={<PlanningPage />} />
        <Route path="/dados" element={<DataPage />} />
        <Route path="/meu-espaco" element={<MySpacePage />} />
        <Route path="/configuracoes" element={<SettingsPage />} />
        <Route path="/personalizar" element={<CustomizePage />} />
        <Route path="/temas" element={<ThemesPage />} />
        <Route path="/ajuda" element={<HelpPage />} />
        <Route path="/boas-vindas" element={<OnboardingPage />} />
        <Route path="/habitos" element={<HabitsPage />} />
        <Route path="/treinos" element={<WorkoutsPage />} />
        <Route path="/anotacoes" element={<NotesPage />} />
        <Route path="/alarmes" element={<AlarmsPage />} />
        <Route path="/trabalhos" element={<AssignmentsPage />} />
        <Route path="/relatorios" element={<ReportsPage />} />
        <Route path="/caixa" element={<InboxPage />} />
        <Route path="/projetos" element={<ProjectsPage />} />
        <Route path="/revisao" element={<ReviewPage />} />
        <Route path="/historico" element={<HistoryPage />} />
        <Route path="/glowup" element={<GlowUpPage />} />
        <Route path="/bloqueios" element={<FixedBlocksPage />} />
        <Route path="/financas" element={<FinancePage />} />
        <Route path="/desenvolvimento" element={<LearningPage />} />
        <Route path="/lazer" element={<LeisurePage />} />
        <Route path="/musica" element={<MusicPage />} />
        <Route path="/biblioteca" element={<LibraryPage />} />
        <Route path="/integracoes" element={<IntegrationsPage />} />
        <Route path="/creditos" element={<CreditsPage />} />
        <Route path="/diario" element={<JournalPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
    </>
  );
}
