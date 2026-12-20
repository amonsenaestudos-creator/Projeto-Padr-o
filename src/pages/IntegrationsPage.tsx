import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays, Check, CircleAlert, Code2, ExternalLink, Loader2, Lock, Plug, RefreshCw, ShieldCheck, Trash2, Unplug, Upload,
} from 'lucide-react';
import { PageHeader, Modal, ConfirmDialog } from '@/components/ui';
import { INTEGRATIONS, MODE_PT, integrationsByCategory, type IntegrationDescriptor } from '@/services/integrationCatalog';
import {
  disconnectIntegration, normalizeGithubLogin, parseIntegrationStates, serializeIntegrationStates, touchState,
  type IntegrationStates,
} from '@/services/integrationState';
import { buildIcs, guessEventType, icsFilename, parseIcs, type IcsEvent } from '@/services/calendarIcs';
import { createEvent, listEvents } from '@/services/events';
import { fetchGithubProfile, type GithubProfile } from '@/services/githubPublic';
import { useEventStore } from '@/stores/eventStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { cn, formatDateBR, todayISO } from '@/utils/date';

function downloadText(text: string, filename: string, type: string): void {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function IntegrationsPage() {
  const values = useSettingsStore((s) => s.values);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const [states, setStates] = useState<IntegrationStates>(() => parseIntegrationStates(values.integration_states));
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [revoke, setRevoke] = useState<IntegrationDescriptor | null>(null);

  const [icsPreview, setIcsPreview] = useState<IcsEvent[] | null>(null);
  const [icsFile, setIcsFile] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [githubLogin, setGithubLogin] = useState(states.github?.handle ?? '');
  const [profile, setProfile] = useState<GithubProfile | null>(null);

  useEffect(() => {
    setStates(parseIntegrationStates(values.integration_states));
  }, [values.integration_states]);

  const persist = async (next: IntegrationStates) => {
    setStates(next);
    await setSetting('integration_states', serializeIntegrationStates(next));
  };

  const mark = async (id: string, patch: Parameters<typeof touchState>[2]) => {
    await persist(touchState(states, id, patch));
  };

  const groups = useMemo(() => integrationsByCategory(), []);

  const importIcs = async (file: File) => {
    setBusy('ics-calendar');
    setError(null);
    setFeedback(null);
    try {
      const text = await file.text();
      const events = parseIcs(text);
      if (events.length === 0) throw new Error('Nenhum compromisso encontrado no arquivo.');
      setIcsPreview(events);
      setIcsFile(file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível ler o arquivo.');
      await mark('ics-calendar', { lastError: err instanceof Error ? err.message : 'erro ao ler o arquivo' });
    } finally {
      setBusy(null);
    }
  };

  const confirmIcs = async () => {
    if (!icsPreview || icsPreview.length === 0) return;
    setBusy('ics-calendar');
    setError(null);
    try {
      const dates = icsPreview.map((event) => event.startDate).sort();
      const existing = await listEvents(dates[0]!, dates[dates.length - 1]!);
      const seen = new Set(existing.map((event) => `${event.title}|${event.startDate}|${event.startTime ?? ''}`));
      let created = 0;
      let skipped = 0;
      for (const event of icsPreview) {
        const key = `${event.title}|${event.startDate}|${event.startTime ?? ''}`;
        if (seen.has(key)) { skipped += 1; continue; }
        await createEvent({
          title: event.title,
          description: event.description,
          type: guessEventType(event.title),
          startDate: event.startDate,
          startTime: event.startTime,
          endDate: event.endDate,
          endTime: event.endTime,
          location: event.location,
          relatedSubjectId: null,
        });
        seen.add(key);
        created += 1;
      }
      await useEventStore.getState().loadRange(dates[0]!, dates[dates.length - 1]!);
      setFeedback(`Importados ${created} compromisso(s)${skipped > 0 ? ` · ${skipped} já existiam` : ''}.`);
      await mark('ics-calendar', { lastSyncAt: new Date().toISOString(), lastError: null, connectedAt: states['ics-calendar']?.connectedAt ?? new Date().toISOString() });
      setIcsPreview(null);
      setIcsFile(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Não foi possível importar.';
      setError(message);
      await mark('ics-calendar', { lastError: message });
    } finally {
      setBusy(null);
    }
  };

  const exportIcs = async () => {
    setBusy('ics-calendar');
    setError(null);
    try {
      const today = todayISO();
      const year = Number(today.slice(0, 4));
      const events = await listEvents(`${year}-01-01`, `${year + 1}-12-31`);
      if (events.length === 0) throw new Error('Não há compromissos para exportar.');
      downloadText(buildIcs(events), icsFilename(), 'text/calendar;charset=utf-8');
      setFeedback(`Arquivo .ics gerado com ${events.length} compromisso(s).`);
      await mark('ics-calendar', { lastUsedAt: new Date().toISOString(), lastError: null, connectedAt: states['ics-calendar']?.connectedAt ?? new Date().toISOString() });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Não foi possível exportar.';
      setError(message);
      await mark('ics-calendar', { lastError: message });
    } finally {
      setBusy(null);
    }
  };

  const connectGithub = async () => {
    const login = normalizeGithubLogin(githubLogin);
    if (!login) { setError('Digite um usuário válido do GitHub (sem espaços).'); return; }
    setBusy('github');
    setError(null);
    setProfile(null);
    try {
      const data = await fetchGithubProfile(login);
      setProfile(data);
      await mark('github', { handle: login, connectedAt: states.github?.connectedAt ?? new Date().toISOString(), lastUsedAt: new Date().toISOString(), lastError: null });
      setFeedback(`Perfil público de @${data.login} carregado.`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Não foi possível consultar o GitHub.';
      setError(message);
      await mark('github', { lastError: message, handle: login });
    } finally {
      setBusy(null);
    }
  };

  const doRevoke = async () => {
    if (!revoke) return;
    setBusy(revoke.id);
    try {
      await persist(disconnectIntegration(states, revoke.id));
      if (revoke.id === 'github') { setProfile(null); setGithubLogin(''); }
      setFeedback(`${revoke.name}: dados de conexão apagados.`);
      setRevoke(null);
    } finally {
      setBusy(null);
    }
  };

  const stateOf = (id: string) => states[id];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Conexões"
        title="Integrações"
        description="Só o que funciona sem login: embeds oficiais, APIs públicas, links e importação/exportação de arquivos. O que exigiria OAuth ou chave aparece marcado — nada é conectado de mentira."
      />

      {error && <p className="rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[var(--danger)]" role="alert">{error}</p>}
      {feedback && <p className="text-sm text-[var(--ok)]" role="status">{feedback}</p>}

      <section className="card flex flex-col gap-2 border-[color-mix(in_srgb,var(--accent)_22%,var(--border))] p-4 sm:flex-row sm:items-start">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
        <div className="text-[12.5px] leading-5 text-[var(--text-muted)]">
          <p><strong className="font-semibold text-[var(--text)]">Como funciona:</strong> links e players carregam do serviço original; APIs públicas recebem só o que você digita (usuário do GitHub, termo de busca); arquivos são lidos no aparelho.</p>
          <p className="mt-1">Nenhum token, senha ou <code>client_secret</code> fica guardado aqui. OAuth com Google/Spotify/Notion exigiria um backend — por isso ainda não existe.</p>
        </div>
      </section>

      {groups.map((group) => (
        <section key={group.category} className="space-y-2">
          <h2 className="section-title">{group.category}</h2>
          <div className="grid gap-2 md:grid-cols-2">
            {group.items.map((item) => {
              const state = stateOf(item.id);
              const connected = Boolean(state?.connectedAt);
              const needsSetup = item.mode === 'requires-backend' || item.mode === 'requires-key';
              return (
                <article key={item.id} className={cn('card flex flex-col p-4', needsSetup && 'bg-[var(--bg-subtle)]')}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-[13.5px] font-semibold leading-5">{item.name}</h3>
                      <p className="mt-1 text-[12px] leading-5 text-[var(--text-muted)]">{item.description}</p>
                    </div>
                    <span className={cn('badge shrink-0', connected ? 'badge-ok' : needsSetup ? 'badge-warn' : 'badge-neutral')}>
                      {connected ? 'Usado' : MODE_PT[item.mode]}
                    </span>
                  </div>

                  <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-4 text-[var(--text-soft)]">
                    <Lock className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" /> {item.permissions}
                  </p>
                  {item.requires && (
                    <p className="mt-1 flex items-start gap-1.5 text-[11px] leading-4 text-[var(--warn)]">
                      <CircleAlert className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" /> {item.requires}
                    </p>
                  )}
                  {state?.lastError && <p className="mt-1 text-[11px] text-[var(--danger)]">Último erro: {state.lastError}</p>}
                  {(state?.lastUsedAt || state?.lastSyncAt) && (
                    <p className="mt-1 text-[10.5px] text-[var(--text-soft)]">
                      {state.lastSyncAt ? `Última sincronização: ${new Date(state.lastSyncAt).toLocaleString('pt-BR')}` : `Último uso: ${new Date(state.lastUsedAt!).toLocaleString('pt-BR')}`}
                    </p>
                  )}

                  <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
                    {item.action === 'ics-import' && (
                      <>
                        <input
                          ref={fileRef}
                          type="file"
                          accept=".ics,text/calendar"
                          className="hidden"
                          onChange={(e) => { const file = e.target.files?.[0]; if (file) void importIcs(file); e.target.value = ''; }}
                        />
                        <button className="btn-secondary !min-h-8 !px-2.5 !text-[11.5px]" onClick={() => fileRef.current?.click()} disabled={busy === item.id}>
                          {busy === item.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Upload className="h-3.5 w-3.5" aria-hidden="true" />} Importar .ics
                        </button>
                        <button className="btn-ghost !min-h-8 !px-2.5 !text-[11.5px]" onClick={() => void exportIcs()} disabled={busy === item.id}>
                          <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" /> Exportar agenda
                        </button>
                      </>
                    )}
                    {item.action === 'route' && item.route && (
                      <Link to={item.route} className="btn-secondary !min-h-8 !px-2.5 !text-[11.5px]">
                        Abrir {item.category === 'Música' ? 'Música' : item.route === '/dados' ? 'Dados & IA' : item.route === '/lazer' ? 'Lazer' : 'Projetos'}
                      </Link>
                    )}
                    {item.action === 'github' && (
                      <div className="flex w-full flex-wrap items-center gap-1.5">
                        <Code2 className="h-3.5 w-3.5 text-[var(--text-soft)]" aria-hidden="true" />
                        <input
                          className="input !min-h-8 flex-1 !py-1 !text-xs"
                          placeholder="usuário do GitHub"
                          value={githubLogin}
                          onChange={(e) => setGithubLogin(e.target.value)}
                          aria-label="Usuário do GitHub"
                        />
                        <button className="btn-secondary !min-h-8 !px-2.5 !text-[11.5px]" onClick={() => void connectGithub()} disabled={busy === 'github'}>
                          {busy === 'github' ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />} Consultar
                        </button>
                      </div>
                    )}
                    {connected && (
                      <button className="btn-ghost !min-h-8 !px-2 !text-[11px]" onClick={() => setRevoke(item)} title="Apagar estado de conexão e cache">
                        <Unplug className="h-3.5 w-3.5" aria-hidden="true" /> Revogar
                      </button>
                    )}
                  </div>

                  {item.action === 'github' && profile && (
                    <div className="mt-2 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5">
                      <div className="flex items-center gap-2">
                        {profile.avatarUrl && <img src={profile.avatarUrl} alt="" className="h-8 w-8 rounded-full" loading="lazy" />}
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-medium">{profile.name || `@${profile.login}`}</p>
                          <p className="truncate text-[11px] text-[var(--text-muted)]">{profile.publicRepos} repositórios públicos{profile.bio ? ` · ${profile.bio}` : ''}</p>
                        </div>
                      </div>
                      <ul className="mt-2 space-y-1">
                        {profile.repos.map((repo) => (
                          <li key={repo.name} className="flex items-center justify-between gap-2 text-[11.5px]">
                            <span className="min-w-0 truncate">{repo.name}{repo.language ? <span className="text-[var(--text-muted)]"> · {repo.language}</span> : null}</span>
                            <a href={repo.url} target="_blank" rel="noreferrer" className="shrink-0 text-[var(--accent)] hover:underline" aria-label={`Abrir ${repo.name} no GitHub`}>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      ))}

      <p className="text-[11px] leading-4 text-[var(--text-soft)]">
        Sincronização bidirecional não existe hoje. Importar/exportar é manual e você vê o resultado antes de aplicar.
      </p>

      <Modal
        open={Boolean(icsPreview)}
        onClose={() => { setIcsPreview(null); setIcsFile(null); }}
        title="Prévia da importação"
        description={icsFile ? `${icsPreview?.length ?? 0} compromisso(s) em ${icsFile}` : undefined}
      >
        <div className="max-h-[50vh] space-y-1.5 overflow-y-auto">
          {(icsPreview ?? []).slice(0, 200).map((event, index) => (
            <div key={`${event.uid}-${index}`} className="rounded-[11px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2">
              <p className="text-[12.5px] font-medium">{event.title}</p>
              <p className="text-[11px] text-[var(--text-muted)]">
                {formatDateBR(event.startDate)}{event.startTime ? ` · ${event.startTime}` : ' · dia inteiro'}{event.location ? ` · ${event.location}` : ''}
              </p>
            </div>
          ))}
          {(icsPreview?.length ?? 0) > 200 && <p className="text-[11px] text-[var(--text-muted)]">Mostrando os 200 primeiros de {icsPreview?.length}.</p>}
        </div>
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <button className="btn-secondary" onClick={() => { setIcsPreview(null); setIcsFile(null); }}>Cancelar</button>
          <button className="btn-primary" onClick={() => void confirmIcs()} disabled={busy === 'ics-calendar'}>
            {busy === 'ics-calendar' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
            Importar {icsPreview?.length ?? 0}
          </button>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(revoke)}
        title="Revogar acesso?"
        description={revoke ? `${revoke.name}: o estado salvo e o cache das APIs públicas serão apagados. Seus dados continuam intactos.` : undefined}
        confirmLabel="Revogar"
        tone="danger"
        busy={Boolean(busy)}
        onConfirm={() => void doRevoke()}
        onCancel={() => setRevoke(null)}
      />

      <p className="flex items-center gap-1.5 text-[11px] text-[var(--text-soft)]">
        <Plug className="h-3.5 w-3.5" aria-hidden="true" /> Precisa de algo que só existe com OAuth? Fale com o desenvolvedor — não vamos fingir conexão.
        <Trash2 className="hidden" aria-hidden="true" />
      </p>
    </div>
  );
}
