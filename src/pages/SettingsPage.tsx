import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Database, Palette, Settings2, SlidersHorizontal, UserRound } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/utils/date';
import { SkeletonList } from '@/components/ui';
import { useAppStore, type ThemePreference } from '@/stores/appStore';
import { ACCENTS, normalizeAccent } from '@/utils/accent';
import { PageHeader } from '@/components/ui';
import { useSettingsStore } from '@/stores/settingsStore';
import { exportBackup, markBackupExported } from '@/services/backup';
import { THEME_BY_ID, parseCustomization, serializeCustomization } from '@/services/customization';
import { downloadTextFile } from '@/services/dataTransfer';
import { ConnectionsSection } from '@/features/settings/ConnectionsSection';
import { ComfortSection } from '@/features/settings/ComfortSection';
import { IdentityCard } from '@/features/profile/IdentityCard';
import { StorageMeter } from '@/components/StorageMeter';
import { cleanName } from '@/services/identity';

// Abas pesadas carregam sob demanda: abrir Configurações não baixa temas/dados até precisar.
const ThemesPage = lazy(() => import('@/pages/ThemesPage').then((m) => ({ default: m.ThemesPage })));
const CustomizePage = lazy(() => import('@/pages/CustomizePage').then((m) => ({ default: m.CustomizePage })));
const DataPage = lazy(() => import('@/pages/DataPage').then((m) => ({ default: m.DataPage })));
const MySpacePage = lazy(() => import('@/pages/MySpacePage').then((m) => ({ default: m.MySpacePage })));

type SettingsTab = 'geral' | 'temas' | 'aparencia' | 'dados' | 'espaco';

const SETTINGS_TABS: Array<{ id: SettingsTab; label: string; hint: string; icon: LucideIcon }> = [
  { id: 'geral', label: 'Geral', hint: 'Preferências e atalhos', icon: Settings2 },
  { id: 'temas', label: 'Temas', hint: 'Galeria e temas próprios', icon: Palette },
  { id: 'aparencia', label: 'Aparência', hint: 'Painéis, módulos e perfil', icon: SlidersHorizontal },
  { id: 'dados', label: 'Dados', hint: 'Backup, importação e lixeira', icon: Database },
  { id: 'espaco', label: 'Meu Espaço', hint: 'Perfil, metas e atalhos', icon: UserRound },
];

const TAB_ALIASES: Record<string, SettingsTab> = {
  geral: 'geral', preferencias: 'geral', temas: 'temas', aparencia: 'aparencia', personalizar: 'aparencia',
  dados: 'dados', backup: 'dados', espaco: 'espaco', 'meu-espaco': 'espaco',
};

function parseSettingsTab(raw: string | null): SettingsTab {
  return (raw && TAB_ALIASES[raw]) || 'geral';
}

interface PrefForm {
  userName: string;
  dayStart: string;
  sleepTime: string;
  minGrade: string;
  attendance: string;
  notifications: boolean;
  sound: boolean;
  vibration: boolean;
  autoDone: boolean;
  autoDoneMinutes: string;
  workoutMusicMode: 'ask' | 'open' | 'off';
}

const fromValues = (v: Record<string, string>): PrefForm => ({
  userName: v.user_name ?? '',
  dayStart: v.day_start || '05:00',
  sleepTime: v.sleep_time || '21:30',
  minGrade: v.academic_min_grade || '6',
  attendance: v.attendance_min_percent || '75',
  notifications: v.notifications_enabled !== 'false',
  sound: v.sound_enabled !== 'false',
  vibration: v.vibration_enabled !== 'false',
  autoDone: v.auto_done_enabled !== 'false',
  autoDoneMinutes: v.auto_done_after_minutes || '180',
  workoutMusicMode: v.workout_music_mode === 'open' || v.workout_music_mode === 'off' ? v.workout_music_mode : 'ask',
});

export function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const tab = parseSettingsTab(params.get('aba'));
  const selectTab = (next: SettingsTab) => {
    const nextParams = new URLSearchParams(params);
    if (next === 'geral') nextParams.delete('aba'); else nextParams.set('aba', next);
    setParams(nextParams, { replace: true });
  };

  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const values = useSettingsStore((s) => s.values);
  const setSetting = useSettingsStore((s) => s.setSetting);

  const [form, setForm] = useState<PrefForm>(() => fromValues(values));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Nome digitado aqui não pode ser apagado quando outra preferência (tema, identidade) é salva.
  const nameDirty = useRef(false);

  useEffect(() => {
    setForm((prev) => ({ ...fromValues(values), userName: nameDirty.current ? prev.userName : (values.user_name ?? '') }));
  }, [values]);

  const update = <K extends keyof PrefForm>(key: K, value: PrefForm[K]) => {
    if (key === 'userName') nameDirty.current = true;
    setForm((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
    setError(null);
  };

  const handleTheme = async (next: ThemePreference) => {
    setTheme(next);
    await setSetting('theme', next);
    const current = parseCustomization(values.customization, values);
    const active = THEME_BY_ID(current.activeThemeId, current.customThemes);
    const targetId = next === 'system' ? 'aurora' : next;
    // Só troca o tema quando o seletor antigo muda a base claro/escuro; temas com identidade própria (Kawaii etc.) ficam.
    const needsBase = next === 'system' ? active.mode !== 'auto' : active.mode !== next;
    if (needsBase) {
      await setSetting('customization', serializeCustomization({ ...current, activeThemeId: targetId, appearance: { ...current.appearance, overrideThemeStyle: false } }));
    }
  };

  const handleAccent = async (hex: string) => {
    const current = parseCustomization(values.customization, values);
    await setSetting('customization', serializeCustomization({ ...current, appearance: { ...current.appearance, accentColor: normalizeAccent(hex), palettes: null, overrideThemeStyle: true } }));
    await setSetting('accent_color', hex);
  };

  const savePreferences = async () => {
    const grade = Number(form.minGrade.replace(',', '.'));
    const attendance = Number(form.attendance);
    if (!form.dayStart || !form.sleepTime) { setError('Informe o início do dia e a hora de dormir.'); return; }
    if (form.dayStart >= form.sleepTime) { setError('O início do dia precisa ser antes da hora de dormir.'); return; }
    if (Number.isNaN(grade) || grade < 0 || grade > 10) { setError('A média mínima deve estar entre 0 e 10.'); return; }
    if (Number.isNaN(attendance) || attendance < 0 || attendance > 100) { setError('A frequência mínima deve estar entre 0 e 100%.'); return; }
    const autoDoneMinutes = Number(form.autoDoneMinutes);
    if (!Number.isFinite(autoDoneMinutes) || autoDoneMinutes < 0 || autoDoneMinutes > 1440) { setError('O tempo para conclusão automática deve estar entre 0 e 1440 minutos (24h).'); return; }
    setError(null); setSaving(true);
    try {
      await setSetting('user_name', cleanName(form.userName, 60));
      await setSetting('profile_onboarded', 'true');
      nameDirty.current = false;
      await setSetting('day_start', form.dayStart);
      await setSetting('sleep_time', form.sleepTime);
      await setSetting('academic_min_grade', String(grade));
      await setSetting('attendance_min_percent', String(Math.round(attendance)));
      await setSetting('notifications_enabled', form.notifications ? 'true' : 'false');
      await setSetting('sound_enabled', form.sound ? 'true' : 'false');
      await setSetting('vibration_enabled', form.vibration ? 'true' : 'false');
      await setSetting('auto_done_enabled', form.autoDone ? 'true' : 'false');
      await setSetting('auto_done_after_minutes', String(Math.round(autoDoneMinutes)));
      await setSetting('workout_music_mode', form.workoutMusicMode);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar as preferências.');
    } finally { setSaving(false); }
  };

  const [backupBusy, setBackupBusy] = useState(false);
  const [backupDone, setBackupDone] = useState<string | null>(null);

  const exportBackupFile = async () => {
    setBackupBusy(true); setBackupDone(null);
    try {
      const backup = await exportBackup();
      const rows = Object.values(backup.data.tables).reduce((s, arr) => s + (arr?.length ?? 0), 0);
      downloadTextFile(`central-rotina-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(backup, null, 2), 'application/json');
      await markBackupExported();
      setBackupDone(`Backup gerado com ${rows} registro(s).`);
    } catch (err) {
      setBackupDone(err instanceof Error ? err.message : 'Não foi possível exportar o backup.');
    } finally { setBackupBusy(false); }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sistema"
        title="Configurações"
        description="Preferências, temas, aparência, dados e seu espaço reunidos num só lugar. Tudo fica neste aparelho."
      />

      <nav className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" aria-label="Seções das Configurações">
        {SETTINGS_TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => selectTab(item.id)}
              className={cn(
                'flex min-h-[54px] items-center gap-2.5 rounded-[14px] border px-3 py-2 text-left transition',
                active
                  ? 'border-[color-mix(in_srgb,var(--accent)_45%,var(--border))] bg-[var(--accent-muted)] text-[var(--text)]'
                  : 'border-[var(--border)] bg-[var(--bg-elev)] text-[var(--text-muted)] hover:border-[var(--border-strong)]',
              )}
            >
              <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-[var(--accent)]' : 'text-[var(--text-soft)]')} aria-hidden="true" />
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold">{item.label}</span>
                <span className="block truncate text-[11px] text-[var(--text-soft)]">{item.hint}</span>
              </span>
            </button>
          );
        })}
      </nav>

      {tab === 'temas' && (
        <Suspense fallback={<SkeletonList rows={4} />}><ThemesPage embedded /></Suspense>
      )}
      {tab === 'aparencia' && (
        <Suspense fallback={<SkeletonList rows={4} />}><CustomizePage embedded /></Suspense>
      )}
      {tab === 'dados' && (
        <Suspense fallback={<SkeletonList rows={4} />}><DataPage embedded /></Suspense>
      )}
      {tab === 'espaco' && (
        <Suspense fallback={<SkeletonList rows={4} />}><MySpacePage embedded /></Suspense>
      )}

      {tab === 'geral' && (
        <>
      <IdentityCard />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <p className="section-title">Aparência</p>
          <h2 className="mt-2 text-lg font-semibold">Tema e cor de destaque</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">Escolha escuro, claro ou automático (segue o sistema). A cor de destaque vale para botões, gráficos, foco e realces em todo o app.</p>
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Tema da interface">
            {([
              { value: 'dark', label: 'Escuro' },
              { value: 'light', label: 'Claro' },
              { value: 'system', label: 'Automático (sistema)' },
            ] as Array<{ value: ThemePreference; label: string }>).map((opt) => (
              <button key={opt.value} className={theme === opt.value ? 'btn-primary' : 'btn-secondary'} onClick={() => void handleTheme(opt.value)} aria-pressed={theme === opt.value}>{opt.label}</button>
            ))}
          </div>
          <div className="mt-5">
            <p className="label">Cor de destaque</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Cor de destaque">
              {ACCENTS.map((a) => {
                const active = normalizeAccent(values.accent_color).toLowerCase() === a.hex.toLowerCase();
                return (
                  <button
                    key={a.key}
                    type="button"
                    onClick={() => void handleAccent(a.hex)}
                    aria-label={`Cor ${a.label}`}
                    aria-pressed={active}
                    title={a.label}
                    className={`flex h-10 w-10 items-center justify-center rounded-full border-2 transition-transform hover:scale-105 ${active ? 'border-[var(--text)] ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-elev)]' : 'border-transparent'}`}
                  >
                    <span className="h-7 w-7 rounded-full" style={{ background: a.hex }} aria-hidden="true" />
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-[var(--text-muted)]">Aplicada na hora e salva nas preferências. O tema “Automático” acompanha a mudança do sistema.</p>
          </div>
        </section>

        <section className="card p-5">
          <p className="section-title">Dados</p>
          <h2 className="mt-2 text-lg font-semibold">Backup local</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">
            Seus dados são armazenados localmente (SQLite no app / armazenamento local no navegador). Exporte um backup JSON quando quiser.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn-primary" onClick={() => void exportBackupFile()} disabled={backupBusy}>{backupBusy ? 'Gerando...' : 'Exportar backup (JSON)'}</button>
            <Link to="/configuracoes?aba=dados" className="btn-secondary">Importar, restaurar e ChatGPT</Link>
            <Link to="/relatorios" className="btn-ghost">Ver relatórios</Link>
          </div>
          {backupDone && <p className="mt-3 text-sm text-[var(--text-muted)]" role="status">{backupDone}</p>}
          <StorageMeter />
          <p className="mt-3 text-xs leading-5 text-[var(--text-muted)]">
            O backup completo inclui tarefas, trabalhos, disciplinas e notas, agenda, hábitos, rotinas e registros, treinos, cargas por exercício, histórico de cortes, anotações, alarmes, plano do dia e preferências. Fotos do Glow Up, capas de música e arquivos da Biblioteca ficam no IndexedDB do aparelho e não entram no JSON, eles precisam ser guardados à parte. A importação com prévia e confirmação fica em <Link to="/configuracoes?aba=dados" className="font-medium text-[var(--accent)] hover:underline">Dados</Link>.
          </p>
        </section>

        <ComfortSection />

        <ConnectionsSection />

        <section className="card p-5 lg:col-span-2">
          <p className="section-title">Preferências</p>
          <h2 className="mt-2 text-lg font-semibold">Rotina, estudos e notificações</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">
            O plano do dia usa o início do dia e a hora de dormir para sugerir horários livres. As médias e a frequência mínimas servem de referência nos módulos acadêmicos.
          </p>

          <form className="mt-5 space-y-5" onSubmit={(e) => { e.preventDefault(); void savePreferences(); }}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="label" htmlFor="set-name">Seu nome (ou apelido)</label>
                <input id="set-name" className="input" placeholder="Ex.: Ana" value={form.userName} onChange={(e) => update('userName', e.target.value)} maxLength={60} />
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">Usado na saudação do painel. Opcional.</p>
              </div>
              <div>
                <label className="label" htmlFor="set-start">Início do dia</label>
                <input id="set-start" type="time" className="input" value={form.dayStart} onChange={(e) => update('dayStart', e.target.value)} />
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">O plano não sugere blocos antes deste horário.</p>
              </div>
              <div>
                <label className="label" htmlFor="set-sleep">Hora de dormir</label>
                <input id="set-sleep" type="time" className="input" value={form.sleepTime} onChange={(e) => update('sleepTime', e.target.value)} />
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">O plano encerra os blocos antes deste horário.</p>
              </div>
              <div>
                <label className="label" htmlFor="set-grade">Média mínima padrão</label>
                <input id="set-grade" className="input" inputMode="decimal" value={form.minGrade} onChange={(e) => update('minGrade', e.target.value)} />
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">Cada disciplina pode ter a própria média mínima.</p>
              </div>
              <div>
                <label className="label" htmlFor="set-att">Frequência mínima (%)</label>
                <input id="set-att" className="input" inputMode="numeric" value={form.attendance} onChange={(e) => update('attendance', e.target.value)} />
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">Referência para o alerta de frequência em Estudos.</p>
              </div>
              <div>
                <label className="label" htmlFor="set-auto-done">Concluir recorrentes após (min)</label>
                <input id="set-auto-done" className="input" inputMode="numeric" value={form.autoDoneMinutes} onChange={(e) => update('autoDoneMinutes', e.target.value)} />
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">Tempo após o horário previsto para marcar sozinho tarefas recorrentes e atividades de rotina como feitas.</p>
              </div>
            </div>

            <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-4">
              <p className="text-sm font-medium">Notificações e alarmes</p>
              <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
                Preferências salvas para os alarmes nativos do Android. No navegador (PC) notificações e alarmes não disparam.
              </p>
              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-6">
                <label className="flex cursor-pointer items-center gap-3 text-sm">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={form.notifications} onChange={(e) => update('notifications', e.target.checked)} />
                  Notificações ativadas
                </label>
                <label className="flex cursor-pointer items-center gap-3 text-sm">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={form.sound} onChange={(e) => update('sound', e.target.checked)} />
                  Som
                </label>
                <label className="flex cursor-pointer items-center gap-3 text-sm">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={form.vibration} onChange={(e) => update('vibration', e.target.checked)} />
                  Vibração
                </label>
              </div>
            </div>

            <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-4">
              <p className="text-sm font-medium">Conclusão automática de recorrentes</p>
              <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
                Quando o horário de uma tarefa recorrente ou de uma atividade de rotina de hoje passa muito, ela é marcada como feita sozinha e a próxima ocorrência da tarefa é criada para o próximo dia válido. Tarefas comuns e dias anteriores não são alterados.
              </p>
              <label className="mt-3 flex cursor-pointer items-center gap-3 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={form.autoDone} onChange={(e) => update('autoDone', e.target.checked)} />
                Ativar conclusão automática (padrão: 180 min = 3h)
              </label>
            </div>

            <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-4">
              <label className="text-sm font-medium" htmlFor="set-workout-music">Playlist de treino ao iniciar um treino</label>
              <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
                O ORBE não toca música escondido nem simula player: ele só abre ou oferece o link da playlist marcada como “de treino” em Música.
              </p>
              <select
                id="set-workout-music"
                className="input mt-3 max-w-md"
                value={form.workoutMusicMode}
                onChange={(e) => update('workoutMusicMode', e.target.value as PrefForm['workoutMusicMode'])}
              >
                <option value="ask">Perguntar no modo de treino (padrão)</option>
                <option value="open">Abrir a playlist automaticamente ao iniciar</option>
                <option value="off">Não oferecer música durante o treino</option>
              </select>
            </div>

            {error && <p className="text-sm text-[var(--danger)]" role="alert">{error}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Salvando...' : 'Salvar preferências'}</button>
              {saved && <span className="text-sm text-[var(--ok)]" role="status">Preferências salvas neste dispositivo.</span>}
            </div>
          </form>
        </section>
      </div>
        </>
      )}
    </div>
  );
}
