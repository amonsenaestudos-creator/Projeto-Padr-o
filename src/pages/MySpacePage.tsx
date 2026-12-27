import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown, ArrowUp, Check, Download, ImagePlus, Loader2, Palette, Plus, Settings, SlidersHorizontal,
  Sparkles, Target, Trash2, Upload, UserRound, X,
} from 'lucide-react';
import { PageHeader, ConfirmDialog, StatusMessage } from '@/components/ui';
import { AvatarMark } from '@/components/AvatarMark';
import { UserAvatar } from '@/components/UserAvatar';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSaveStatus } from '@/hooks/useSaveStatus';
import { parseIdentity, type AvatarKey } from '@/services/identity';
import {
  addGoal, BIO_LIMIT, exportProfile, loadProfileStats, loadRecentActivity, NICKNAME_LIMIT, parseProfile,
  parseProfileExport, PROFILE_KEYS, removeGoal, serializeGoals, updateGoal,
  type ParsedProfileExport, type PersonalGoal, type ProfileStats,
} from '@/services/profile';
import { MOBILE_NAV_KEY, MOBILE_NAV_OPTIONS, moveMobileNav, parseMobileNav, serializeMobileNav, toggleMobileNav } from '@/services/mobileNav';
import { downloadTextFile } from '@/services/dataTransfer';
import { deletePhoto, savePhoto } from '@/services/photoStore';
import { formatDateBR, todayISO } from '@/utils/date';
import type { ActivityLogEntry } from '@/types';

/**
 * Meu Espaço: o perfil da pessoa, metas pessoais, atalhos, estatísticas reais
 * (do banco local) e a configuração da barra inferior do celular.
 *
 * Reaproveita a identidade existente (`user_name`, avatar, tagline, workspace)
 * em vez de criar um segundo cadastro.
 */
export function MySpacePage({ embedded = false }: { embedded?: boolean } = {}) {
  const values = useSettingsStore((s) => s.values);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const identity = parseIdentity(values);
  const profile = useMemo(() => parseProfile(values), [values]);
  const save = useSaveStatus();

  const [nickname, setNickname] = useState(profile.nickname);
  const [bio, setBio] = useState(profile.bio);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [activity, setActivity] = useState<ActivityLogEntry[]>([]);
  const [newGoal, setNewGoal] = useState({ title: '', target: '1', deadline: '' });
  const [importPreview, setImportPreview] = useState<ParsedProfileExport | null>(null);
  const photoInput = useRef<HTMLInputElement | null>(null);
  const coverInput = useRef<HTMLInputElement | null>(null);
  const importInput = useRef<HTMLInputElement | null>(null);

  useEffect(() => { setNickname(profile.nickname); }, [profile.nickname]);
  useEffect(() => { setBio(profile.bio); }, [profile.bio]);

  useEffect(() => {
    let alive = true;
    void Promise.all([loadProfileStats(), loadRecentActivity(8)]).then(([s, a]) => {
      if (!alive) return;
      setStats(s);
      setActivity(a);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [values]);

  const mobileNav = parseMobileNav(values[MOBILE_NAV_KEY]);

  const persist = async (key: string, value: string) => {
    await setSetting(key, value);
    await setSetting('profile_onboarded', 'true');
  };

  const saveNickname = async () => {
    setBusy(true);
    try {
      const clean = nickname.replace(/\s+/g, ' ').trim().slice(0, NICKNAME_LIMIT);
      await persist(PROFILE_KEYS.nickname, clean);
      // O apelido do perfil também é o nome usado na saudação do painel.
      if (clean) await persist('user_name', clean);
      save.show('Apelido salvo.', 'ok');
    } catch (err) { save.error(err, 'Não foi possível salvar o apelido.'); } finally { setBusy(false); }
  };

  const saveBio = async () => {
    setBusy(true);
    try {
      await persist(PROFILE_KEYS.bio, bio.trim().slice(0, BIO_LIMIT));
      save.show('Descrição salva.', 'ok');
    } catch (err) { save.error(err, 'Não foi possível salvar a descrição.'); } finally { setBusy(false); }
  };

  const takeFile = (input: HTMLInputElement | null): File | null => {
    const file = input?.files?.[0] ?? null;
    if (input) input.value = '';
    return file;
  };

  const uploadImage = async (input: HTMLInputElement | null, kind: 'photo' | 'cover') => {
    const file = takeFile(input);
    if (!file) return;
    setBusy(true);
    try {
      const meta = await savePhoto(file);
      const oldId = kind === 'photo' ? profile.photoId : profile.coverId;
      await persist(kind === 'photo' ? PROFILE_KEYS.photoId : PROFILE_KEYS.coverId, meta.id);
      await persist(kind === 'photo' ? PROFILE_KEYS.photoThumb : PROFILE_KEYS.coverThumb, meta.thumb);
      if (oldId && oldId !== meta.id) await deletePhoto(oldId).catch(() => undefined);
      save.show(kind === 'photo' ? 'Foto atualizada.' : 'Capa atualizada.', 'ok');
    } catch (err) {
      save.error(err, 'Não foi possível usar essa imagem.');
    } finally { setBusy(false); }
  };

  const removeImage = async (kind: 'photo' | 'cover') => {
    setBusy(true);
    try {
      const id = kind === 'photo' ? profile.photoId : profile.coverId;
      await persist(kind === 'photo' ? PROFILE_KEYS.photoId : PROFILE_KEYS.coverId, '');
      await persist(kind === 'photo' ? PROFILE_KEYS.photoThumb : PROFILE_KEYS.coverThumb, '');
      if (id) await deletePhoto(id).catch(() => undefined);
      save.show(kind === 'photo' ? 'Foto removida.' : 'Capa removida.', 'ok');
    } finally { setBusy(false); }
  };

  const changeAvatar = async (avatar: AvatarKey) => {
    await persist('user_avatar', avatar);
  };

  const togglePrivacy = async (key: 'showStats' | 'showActivity') => {
    const next = { ...profile.privacy, [key]: !profile.privacy[key] };
    await persist(PROFILE_KEYS.privacy, JSON.stringify(next));
    save.show('Preferência de privacidade atualizada.', 'ok');
  };

  const saveGoals = async (goals: PersonalGoal[], message: string) => {
    setBusy(true);
    try {
      await persist(PROFILE_KEYS.goals, serializeGoals(goals));
      save.show(message, 'ok');
    } catch (err) {
      save.error(err, 'Não foi possível salvar as metas.');
    } finally { setBusy(false); }
  };

  const createGoal = async () => {
    const goals = addGoal(profile.goals, {
      title: newGoal.title,
      target: Number(newGoal.target) || 1,
      deadline: newGoal.deadline || null,
    }, `goal_${Date.now().toString(36)}`);
    if (goals === profile.goals) {
      save.show('Dê um nome à meta para adicioná-la.', 'error');
      return;
    }
    setNewGoal({ title: '', target: '1', deadline: '' });
    await saveGoals(goals, 'Meta criada.');
  };

  const stepGoal = async (goal: PersonalGoal, step: number) => {
    await saveGoals(updateGoal(profile.goals, goal.id, { progress: goal.progress + step }), 'Progresso da meta atualizado.');
  };

  const toggleGoalDone = async (goal: PersonalGoal) => {
    await saveGoals(updateGoal(profile.goals, goal.id, { done: !goal.done, progress: goal.done ? 0 : goal.target }), goal.done ? 'Meta reaberta.' : 'Meta concluída.');
  };

  const deleteGoal = async (goal: PersonalGoal) => {
    await saveGoals(removeGoal(profile.goals, goal.id), 'Meta removida.');
  };

  const updateNav = async (next: string[], error?: string) => {
    if (error) { save.show(error, 'error'); return; }
    await setSetting(MOBILE_NAV_KEY, serializeMobileNav(next));
    save.show('Barra inferior atualizada.', 'ok');
  };

  const exportProfileFile = () => {
    const json = exportProfile({
      name: identity.name, nickname: profile.nickname, bio: profile.bio, avatar: identity.avatar,
      workspaceName: identity.workspaceName, tagline: identity.tagline,
      goals: profile.goals, privacy: profile.privacy,
    });
    downloadTextFile('central-rotina-perfil.json', json, 'application/json');
    save.show('Perfil exportado (só preferências).', 'ok');
  };

  const readImport = (input: HTMLInputElement | null) => {
    const file = takeFile(input);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseProfileExport(String(reader.result ?? ''));
      if (!parsed.ok) { save.show(parsed.error, 'error'); return; }
      setImportPreview(parsed.data);
    };
    reader.onerror = () => save.show('Não foi possível ler o arquivo.', 'error');
    reader.readAsText(file);
  };

  const applyImport = async () => {
    if (!importPreview) return;
    setBusy(true);
    try {
      await persist(PROFILE_KEYS.nickname, importPreview.nickname);
      if (importPreview.name || importPreview.nickname) {
        await persist('user_name', importPreview.name || importPreview.nickname);
      }
      await persist(PROFILE_KEYS.bio, importPreview.bio);
      await persist(PROFILE_KEYS.goals, serializeGoals(importPreview.goals));
      await persist(PROFILE_KEYS.privacy, JSON.stringify(importPreview.privacy));
      if (importPreview.avatar) await persist('user_avatar', importPreview.avatar);
      if (importPreview.workspaceName) await persist('workspace_name', importPreview.workspaceName);
      if (importPreview.tagline) await persist('user_tagline', importPreview.tagline);
      setImportPreview(null);
      save.show('Perfil importado. Tarefas, notas e finanças não foram alteradas.', 'ok');
    } catch (err) {
      save.error(err, 'Não foi possível importar o perfil.');
    } finally { setBusy(false); }
  };

  const completedGoals = profile.goals.filter((goal) => goal.done).length;
  const firstName = identity.name.split(/\s+/)[0] || '';
  const displayName = firstName || profile.nickname || 'Seu espaço';

  return (
    <div className="space-y-4 md:space-y-5">
      {!embedded && (
        <PageHeader
          eyebrow="Você"
          title="Meu Espaço"
          description="Seu perfil, suas metas, seus atalhos e a cara do app. Tudo salvo só neste aparelho, nada é enviado para fora."
          actions={(
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-secondary text-xs" onClick={exportProfileFile}>
                <Download className="h-4 w-4" aria-hidden="true" /> Exportar perfil
              </button>
              <button type="button" className="btn-secondary text-xs" onClick={() => importInput.current?.click()}>
                <Upload className="h-4 w-4" aria-hidden="true" /> Importar
              </button>
            </div>
          )}
        />
      )}

      <input ref={importInput} type="file" accept="application/json,.json" className="sr-only" aria-label="Importar perfil em JSON" onChange={(e) => readImport(e.currentTarget)} />
      <input ref={photoInput} type="file" accept="image/*" className="sr-only" aria-label="Escolher foto do perfil" onChange={(e) => void uploadImage(e.currentTarget, 'photo')} />
      <input ref={coverInput} type="file" accept="image/*" className="sr-only" aria-label="Escolher capa do perfil" onChange={(e) => void uploadImage(e.currentTarget, 'cover')} />

      <StatusMessage message={save.message} tone={save.tone} />

      {/* Perfil ------------------------------------------------------------ */}
      <section className="card overflow-hidden p-0" aria-label="Seu perfil">
        <div className="relative h-28 md:h-36">
          {profile.coverThumb ? (
            <img src={profile.coverThumb} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="h-full w-full bg-[color-mix(in_srgb,var(--accent)_16%,var(--bg-subtle))]" aria-hidden="true" />
          )}
          <div className="absolute inset-0 bg-[rgba(0,0,0,0.16)]" aria-hidden="true" />
          <div className="absolute right-3 top-3 flex gap-1.5">
            <button type="button" className="icon-btn !h-9 !w-9 bg-[color-mix(in_srgb,var(--bg-elev)_88%,transparent)]" onClick={() => coverInput.current?.click()} aria-label="Trocar capa" title="Trocar capa">
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
            </button>
            {profile.coverThumb && (
              <button type="button" className="icon-btn !h-9 !w-9 bg-[color-mix(in_srgb,var(--bg-elev)_88%,transparent)] text-[var(--danger)]" onClick={() => void removeImage('cover')} aria-label="Remover capa" title="Remover capa">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="relative px-4 pb-4 md:px-6 md:pb-6">
          <div className="-mt-10 flex items-end justify-between gap-3">
            <button
              type="button"
              onClick={() => photoInput.current?.click()}
              className="relative rounded-[22px] border-4 border-[var(--bg-elev)] bg-[var(--bg-elev)] shadow-[var(--shadow)] transition hover:brightness-105"
              aria-label="Trocar foto do perfil"
              title="Trocar foto do perfil"
            >
              {profile.photoThumb ? (
                <img src={profile.photoThumb} alt="" className="h-[76px] w-[76px] rounded-[18px] object-cover" />
              ) : (
                <UserAvatar size={76} alt="" />
              )}
              <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-elev)] text-[var(--accent)]">
                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </button>
            <div className="flex flex-wrap justify-end gap-2 pb-1">
              {profile.photoId && (
                <button type="button" className="btn-ghost !min-h-8 px-2.5 text-xs text-[var(--danger)]" onClick={() => void removeImage('photo')}>
                  Remover foto
                </button>
              )}
              <button type="button" className="btn-secondary !min-h-8 px-3 text-xs" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
                {editing ? 'Concluir edição' : 'Editar perfil'}
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold tracking-[-0.01em]">{displayName}</h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {identity.name ? `Nome: ${identity.name}` : 'Sem nome definido'} · {identity.workspaceName && !/^(ritmo|central de rotina)$/i.test(identity.workspaceName) ? identity.workspaceName : 'ORBE'}
              </p>
              {(profile.bio || identity.tagline) && (
                <p className="mt-2 max-w-[60ch] text-[13px] leading-5 text-[var(--text-muted)]">{profile.bio || identity.tagline}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Link to="/configuracoes?aba=temas" className="chip !min-h-8 !px-3 !text-xs"><Palette className="h-3.5 w-3.5" aria-hidden="true" /> Temas</Link>
              <Link to="/configuracoes?aba=aparencia" className="chip !min-h-8 !px-3 !text-xs"><SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" /> Personalizar</Link>
              <Link to="/configuracoes" className="chip !min-h-8 !px-3 !text-xs"><Settings className="h-3.5 w-3.5" aria-hidden="true" /> Configurações</Link>
            </div>
          </div>

          {editing && (
            <div className="mt-4 grid gap-3 border-t border-[var(--border)] pt-4 sm:grid-cols-2">
              <label className="block">
                <span className="label">Apelido</span>
                <input className="input" maxLength={NICKNAME_LIMIT} value={nickname} placeholder="Como quer ser chamado" onChange={(e) => setNickname(e.target.value)} onBlur={() => void saveNickname()} />
                <span className="mt-1 block text-[11px] text-[var(--text-soft)]">Também atualiza o nome usado na saudação do Meu dia.</span>
              </label>
              <label className="block sm:col-span-2">
                <span className="label">Descrição pessoal</span>
                <textarea className="input min-h-[84px] resize-y" maxLength={BIO_LIMIT} value={bio} placeholder="Uma frase ou um parágrafo sobre você, seus objetivos, seu ritmo…" onChange={(e) => setBio(e.target.value)} onBlur={() => void saveBio()} />
                <span className="mt-1 block text-[11px] text-[var(--text-soft)]">{bio.length}/{BIO_LIMIT} · aparece no seu perfil.</span>
              </label>
              <div className="sm:col-span-2">
                <span className="label">Avatar (sem foto)</span>
                <div className="flex flex-wrap gap-1.5">
                  {(['leaf', 'moon', 'sun', 'coffee', 'book', 'code', 'dumbbell', 'music', 'pen', 'heart', 'star', 'brain', 'palette', 'globe'] as AvatarKey[]).map((key) => (
                    <button
                      key={key} type="button" onClick={() => void changeAvatar(key)} aria-pressed={identity.avatar === key} aria-label={`Avatar ${key}`}
                      className={identity.avatar === key ? 'rounded-[12px] ring-2 ring-[var(--accent)]' : 'rounded-[12px] opacity-80 hover:opacity-100'}
                    >
                      <AvatarMark value={key} size={36} />
                    </button>
                  ))}
                </div>
              </div>
              <div className="sm:col-span-2 flex flex-wrap gap-3">
                <button type="button" className="btn-secondary !min-h-9 px-3 text-xs" onClick={() => void togglePrivacy('showStats')} aria-pressed={profile.privacy.showStats}>
                  {profile.privacy.showStats ? <Check className="h-4 w-4" aria-hidden="true" /> : <X className="h-4 w-4" aria-hidden="true" />}
                  Estatísticas visíveis
                </button>
                <button type="button" className="btn-secondary !min-h-9 px-3 text-xs" onClick={() => void togglePrivacy('showActivity')} aria-pressed={profile.privacy.showActivity}>
                  {profile.privacy.showActivity ? <Check className="h-4 w-4" aria-hidden="true" /> : <X className="h-4 w-4" aria-hidden="true" />}
                  Atividade recente visível
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="grid gap-4 md:gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] xl:items-start">
        <div className="space-y-4 md:space-y-5">
          {/* Metas --------------------------------------------------------- */}
          <section className="card p-4 md:p-5" aria-label="Metas pessoais">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="section-title">Objetivos</p>
                <h2 className="mt-1 text-base font-semibold">Metas pessoais</h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">Coisas suas, sem prazo obrigatório. {profile.goals.length}/12 · {completedGoals} concluída(s).</p>
              </div>
              <Target className="h-5 w-5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            </div>

            {profile.goals.length === 0 ? (
              <p className="mt-3 rounded-[12px] border border-dashed border-[var(--border)] px-3 py-3 text-[13px] text-[var(--text-muted)]">
                Nenhuma meta ainda. Exemplos: “ler 12 livros”, “treinar 40 vezes”, “terminar o projeto do portfólio”.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {profile.goals.map((goal) => {
                  const pct = Math.round((goal.progress / goal.target) * 100);
                  return (
                    <li key={goal.id} className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className={`truncate text-[13.5px] font-medium ${goal.done ? 'text-[var(--ok)] line-through decoration-1' : ''}`}>{goal.title}</p>
                          <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                            {goal.progress} de {goal.target}{goal.deadline ? ` · até ${formatDateBR(goal.deadline)}` : ''} · {pct}%
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button className="icon-btn !h-8 !w-8" onClick={() => void stepGoal(goal, -1)} disabled={goal.progress <= 0} aria-label={`Diminuir progresso de ${goal.title}`}>−</button>
                          <button className="icon-btn !h-8 !w-8" onClick={() => void stepGoal(goal, 1)} disabled={goal.progress >= goal.target} aria-label={`Aumentar progresso de ${goal.title}`}>+</button>
                          <button className="icon-btn !h-8 !w-8" onClick={() => void toggleGoalDone(goal)} aria-label={goal.done ? `Reabrir ${goal.title}` : `Concluir ${goal.title}`}>
                            <Check className={`h-4 w-4 ${goal.done ? 'text-[var(--ok)]' : ''}`} aria-hidden="true" />
                          </button>
                          <button className="icon-btn !h-8 !w-8 text-[var(--danger)]" onClick={() => void deleteGoal(goal)} aria-label={`Remover ${goal.title}`}>
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      <div className="progress mt-2 !h-1.5"><span style={{ width: `${pct}%` }} /></div>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_72px_auto]">
              <input className="input !min-h-9 text-sm" placeholder="Nova meta (ex.: ler 12 livros)" maxLength={80} value={newGoal.title} onChange={(e) => setNewGoal((g) => ({ ...g, title: e.target.value }))} aria-label="Nome da nova meta" />
              <input className="input !min-h-9 text-sm" type="number" min={1} max={10000} value={newGoal.target} onChange={(e) => setNewGoal((g) => ({ ...g, target: e.target.value }))} aria-label="Total da meta" />
              <button type="button" className="btn-secondary !min-h-9 px-3 text-xs" onClick={() => void createGoal()} disabled={!newGoal.title.trim()}>
                <Plus className="h-4 w-4" aria-hidden="true" /> Adicionar
              </button>
            </div>
          </section>

          {/* Estatísticas --------------------------------------------------- */}
          <section className="card p-4 md:p-5" aria-label="Suas estatísticas">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="section-title">Uso</p>
                <h2 className="mt-1 text-base font-semibold">Suas estatísticas</h2>
              </div>
              <Sparkles className="h-5 w-5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            </div>
            {!profile.privacy.showStats ? (
              <p className="mt-3 text-[13px] text-[var(--text-muted)]">Estatísticas ocultas por sua preferência de privacidade. Você pode mostrar de novo em “Editar perfil”.</p>
            ) : stats ? (
              <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  { label: 'Tarefas concluídas', value: stats.tasksCompleted },
                  { label: 'Tarefas abertas', value: stats.tasksOpen },
                  { label: 'Hábitos hoje', value: stats.habitsToday },
                  { label: 'Registros no diário', value: stats.journalEntries },
                  { label: 'Anotações', value: stats.notes },
                  { label: 'Projetos ativos', value: stats.projectsActive },
                ].map((item) => (
                  <div key={item.label} className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2.5">
                    <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-soft)]">{item.label}</dt>
                    <dd className="mt-0.5 text-lg font-semibold tabular">{item.value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-3 text-[13px] text-[var(--text-muted)]">Calculando…</p>
            )}
            <p className="mt-2 text-[11px] text-[var(--text-soft)]">Números reais do banco local, nada é estimado.</p>
          </section>

          {/* Atividade ----------------------------------------------------- */}
          {profile.privacy.showActivity && (
            <section className="card p-4 md:p-5" aria-label="Atividade recente">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold">Atividade recente</h2>
                <Link to="/historico" className="text-xs font-medium text-[var(--accent)] hover:underline">Ver histórico</Link>
              </div>
              {activity.length === 0 ? (
                <p className="mt-2 text-[13px] text-[var(--text-muted)]">Ainda sem registros. Concluir tarefas, criar notas e fechar o dia aparecem aqui.</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {activity.map((entry) => (
                    <li key={entry.id} className="flex items-start gap-2 text-[12.5px]">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[var(--text)]">{entry.summary || entry.action}</span>
                        <span className="text-[11px] text-[var(--text-soft)]">{formatDateBR(entry.createdAt.slice(0, 10))} · {entry.entity}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>

        <div className="space-y-4 md:space-y-5">
          {/* Atalhos ------------------------------------------------------- */}
          <section className="card p-4 md:p-5" aria-label="Atalhos do seu espaço">
            <h2 className="text-base font-semibold">Atalhos</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[
                { to: '/temas', label: 'Temas', hint: 'Galeria e editor visual', icon: Palette },
                { to: '/personalizar', label: 'Personalizar', hint: 'Aparência, painel, perfis', icon: SlidersHorizontal },
                { to: '/configuracoes', label: 'Configurações', hint: 'Preferências e backup', icon: Settings },
                { to: '/dados', label: 'Dados & IA', hint: 'Exportar e importar', icon: Upload },
              ].map((item) => (
                <Link key={item.to} to={item.to} className="rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2.5 transition-colors hover:border-[var(--border-strong)]">
                  <item.icon className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                  <span className="mt-1.5 block text-[13px] font-medium">{item.label}</span>
                  <span className="block text-[11px] leading-4 text-[var(--text-muted)]">{item.hint}</span>
                </Link>
              ))}
            </div>
          </section>

          {/* Barra inferior ------------------------------------------------- */}
          <section className="card p-4 md:p-5" aria-label="Barra inferior do celular">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="section-title">Celular</p>
                <h2 className="mt-1 text-base font-semibold">Barra inferior</h2>
              </div>
              <UserRound className="h-5 w-5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            </div>
            <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">Escolha de 3 a 5 atalhos. O botão <strong>+</strong> de captura fica sempre no centro.</p>
            <div className="mt-3 space-y-1.5">
              {MOBILE_NAV_OPTIONS.map((option) => {
                const active = mobileNav.includes(option.key);
                const position = mobileNav.indexOf(option.key);
                return (
                  <div key={option.key} className="flex items-center gap-2 rounded-[11px] border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-1.5">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={active}
                      onClick={() => { const result = toggleMobileNav(mobileNav, option.key); void updateNav(result.nav, result.error); }}
                      className={`flex h-6 w-10 shrink-0 items-center rounded-full border px-0.5 transition-colors ${active ? 'justify-end border-[var(--accent)] bg-[var(--accent)]' : 'justify-start border-[var(--border-strong)] bg-[var(--bg-muted)]'}`}
                      aria-label={`${active ? 'Remover' : 'Adicionar'} ${option.label} na barra inferior`}
                    >
                      <span className={`h-5 w-5 rounded-full bg-[var(--bg-elev)] shadow-sm ${active ? 'ring-1 ring-[var(--accent)]' : ''}`} />
                    </button>
                    <span className="min-w-0 flex-1 truncate text-[13px]">{option.label}</span>
                    {active && (
                      <>
                        <span className="text-[11px] text-[var(--text-soft)]">{position + 1}º</span>
                        <button className="icon-btn !h-7 !w-7" onClick={() => void updateNav(moveMobileNav(mobileNav, option.key, -1))} disabled={position <= 0} aria-label={`Mover ${option.label} para a esquerda`}><ArrowUp className="h-3.5 w-3.5 -rotate-90" aria-hidden="true" /></button>
                        <button className="icon-btn !h-7 !w-7" onClick={() => void updateNav(moveMobileNav(mobileNav, option.key, 1))} disabled={position === mobileNav.length - 1} aria-label={`Mover ${option.label} para a direita`}><ArrowDown className="h-3.5 w-3.5 -rotate-90" aria-hidden="true" /></button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-[var(--text-soft)]">A barra aparece só no celular. No computador o menu lateral continua igual.</p>
          </section>

          <section className="card p-4 md:p-5" aria-label="Sobre o perfil local">
            <h2 className="text-base font-semibold">Perfil local</h2>
            <p className="mt-1 text-[12.5px] leading-5 text-[var(--text-muted)]">
              Este perfil pertence a este aparelho. As fotos ficam no IndexedDB e não entram no backup em JSON; o arquivo de perfil exportado leva apenas preferências, metas e privacidade.
            </p>
            <Link to="/configuracoes?aba=dados" className="mt-2 inline-flex text-xs font-medium text-[var(--accent)] hover:underline">Fazer backup completo</Link>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(importPreview)}
        title="Importar este perfil?"
        description={importPreview
          ? `Vai substituir apelido, descrição, metas, privacidade${importPreview.workspaceName ? ' e nome do espaço' : ''} por: “${importPreview.nickname || 'sem apelido'}”, ${importPreview.goals.length} meta(s). Tarefas, notas, finanças e histórico não são alterados.`
          : undefined}
        confirmLabel="Aplicar perfil"
        busy={busy}
        onConfirm={() => void applyImport()}
        onCancel={() => setImportPreview(null)}
      />

      {busy && (
        <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]" role="status">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> salvando…
        </p>
      )}
      <p className="text-[11px] text-[var(--text-soft)]">Hoje é {formatDateBR(todayISO())}.</p>
    </div>
  );
}
