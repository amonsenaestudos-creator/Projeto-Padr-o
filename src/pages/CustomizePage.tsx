import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, Plus, RotateCcw, Save, Trash2, Undo2 } from 'lucide-react';
import { ConfirmDialog, EmptyState, PageHeader, StatusMessage } from '@/components/ui';
import { ThemePreview } from '@/components/ThemePreview';
import { useSettingsStore } from '@/stores/settingsStore';
import { accentContrastHint, applyCustomization } from '@/services/customization';
import {
  ASSISTANT_PERMISSION_LABELS,
  DASH_WIDGET_LABELS, FONTS, MODULE_LABELS, NOTIFICATION_CATEGORY_LABELS, PALETTES, THEME_BY_ID,
  applyProfile, defaultCustomization, isHexColor, panelToDashLayout, parseCustomization, sanitizeTheme, serializeCustomization,
  suggestProfile, validateCustomization,
  type AppProfile, type AssistantPrefs, type Customization, type ModulePrefs, type NotificationCategory, type NotificationPrefs, type ThemeDef,
} from '@/services/customization';
import { AVATAR_KEYS } from '@/services/identity';
import { ACCENTS } from '@/utils/accent';
import { cn } from '@/utils/date';
import { useSaveStatus } from '@/hooks/useSaveStatus';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';

type SectionId = 'aparencia' | 'painel' | 'navegacao' | 'comportamento' | 'assistente' | 'notificacoes' | 'modulos' | 'perfis';
const SECTIONS: Array<{ id: SectionId; label: string; hint: string }> = [
  { id: 'aparencia', label: 'Aparência', hint: 'Cores, densidade, fonte e forma' },
  { id: 'painel', label: 'Painel', hint: 'Vários painéis, widgets e modelos' },
  { id: 'navegacao', label: 'Navegação', hint: 'O que aparece no menu' },
  { id: 'comportamento', label: 'Comportamento', hint: 'Início, semana e movimento' },
  { id: 'assistente', label: 'Assistente', hint: 'Nome, tom, permissões e comandos' },
  { id: 'notificacoes', label: 'Notificações', hint: 'Categorias, silêncio e prioridade' },
  { id: 'modulos', label: 'Módulos', hint: 'Ajustes úteis por área' },
  { id: 'perfis', label: 'Perfis e modelos', hint: 'Letivo, férias, provas…' },
];

const NAV_ROUTES = [
  { to: '/', label: 'Meu dia' }, { to: '/tarefas', label: 'Tarefas' }, { to: '/agenda', label: 'Agenda' },
  { to: '/planejamento', label: 'Planejamento' }, { to: '/bloqueios', label: 'Bloqueios fixos' }, { to: '/habitos', label: 'Hábitos' },
  { to: '/treinos', label: 'Treinos' }, { to: '/diario', label: 'Diário' }, { to: '/financas', label: 'Finanças' },
  { to: '/desenvolvimento', label: 'Desenvolvimento' }, { to: '/lazer', label: 'Lazer' }, { to: '/jogos', label: 'Jogos' }, { to: '/musica', label: 'Música' }, { to: '/projetos', label: 'Projetos' },
  { to: '/glowup', label: 'Glow Up' }, { to: '/estudos', label: 'Estudos' }, { to: '/trabalhos', label: 'Trabalhos' },
  { to: '/caixa', label: 'Caixa de entrada' }, { to: '/anotacoes', label: 'Anotações' }, { to: '/revisao', label: 'Revisão' },
  { to: '/relatorios', label: 'Relatórios' }, { to: '/historico', label: 'Histórico' }, { to: '/alarmes', label: 'Alarmes' },
  { to: '/dados', label: 'Dados & IA' }, { to: '/temas', label: 'Temas' }, { to: '/personalizar', label: 'Personalizar' },
  { to: '/configuracoes', label: 'Configurações' },
];

export function CustomizePage({ embedded = false }: { embedded?: boolean } = {}) {
  const values = useSettingsStore((s) => s.values);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const save = useSaveStatus();
  const persisted = useMemo(() => parseCustomization(values.customization, values), [values]);
  const [draft, setDraft] = useState<Customization>(persisted);
  const [section, setSection] = useState<SectionId>('aparencia');
  const [livePreview, setLivePreview] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prevRaw, setPrevRaw] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState<'appearance' | 'all' | null>(null);
  const [dismissedSuggestion, setDismissedSuggestion] = useState<string | null>(null);
  const [newPanelName, setNewPanelName] = useState('');
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newProfileName, setNewProfileName] = useState('');
  const [hexText, setHexText] = useState(persisted.appearance.accentColor);

  const draftJson = useMemo(() => serializeCustomization(draft), [draft]);
  const persistedJson = useMemo(() => serializeCustomization(persisted), [persisted]);
  const dirty = draftJson !== persistedJson;
  useUnsavedChanges(dirty);

  // Se o valor salvo mudar por fora (ex.: outra aba), recarrega o rascunho.
  useEffect(() => { setDraft(persisted); setHexText(persisted.appearance.accentColor); }, [persistedJson]); // eslint-disable-line react-hooks/exhaustive-deps

  // Prévia em tempo real: aplica o rascunho só no DOM; "Descartar" restaura o salvo.
  useEffect(() => {
    if (!livePreview) return;
    applyCustomization(draft);
  }, [draft, livePreview]);

  useEffect(() => () => { applyCustomization(persisted); }, [persisted]);

  const update = (fn: (d: Customization) => Customization) => setDraft((d) => fn(d));
  const patchAppearance = (patch: Partial<Customization['appearance']>) => update((d) => ({ ...d, appearance: { ...d.appearance, ...patch } }));
  const patchAssistant = (patch: Partial<AssistantPrefs>) => update((d) => ({ ...d, assistant: { ...d.assistant, ...patch } }));
  const patchNotifications = (patch: Partial<NotificationPrefs>) => update((d) => ({ ...d, notifications: { ...d.notifications, ...patch } }));
  const patchModules = <K extends keyof ModulePrefs>(key: K, patch: Partial<ModulePrefs[K]>) =>
    update((d) => ({ ...d, modules: { ...d.modules, [key]: { ...d.modules[key], ...patch } } }));
  const activePanel = draft.panels.find((p) => p.id === draft.activePanelId) ?? draft.panels[0]!;
  const activeProfile = draft.profiles.find((p) => p.id === draft.activeProfileId) ?? draft.profiles[0]!;
  const activeTheme = THEME_BY_ID(draft.activeThemeId, draft.customThemes);
  const accentUsed = draft.appearance.overrideThemeStyle
    ? draft.appearance.accentColor
    : (activeTheme.tokens.accent ?? draft.appearance.accentColor);
  const contrastHint = accentContrastHint(
    accentUsed,
    activeTheme.tokens.elev ?? activeTheme.tokens.bg ?? (activeTheme.mode === 'light' ? '#ffffff' : '#090b0e'),
  );
  const suggestion = useMemo(() => suggestProfile(draft), [draft]);

  const updatePanel = (id: string, fn: (p: Customization['panels'][number]) => Customization['panels'][number]) =>
    update((d) => ({ ...d, panels: d.panels.map((p) => (p.id === id ? fn(p) : p)) }));

  const requestSection = (next: SectionId) => {
    setSection(next);
    if (!livePreview) applyCustomization(draft);
  };

  const discard = () => {
    setDraft(persisted);
    setHexText(persisted.appearance.accentColor);
    setError(null);
    applyCustomization(persisted);
    save.show('Alterações não aplicadas descartadas.', 'info');
  };

  const applyHex = (raw: string) => {
    const clean = raw.trim().startsWith('#') ? raw.trim() : `#${raw.trim()}`;
    if (!isHexColor(clean)) { setError('Use uma cor HEX válida, como #1f8a67.'); return; }
    setError(null);
    setHexText(clean.toLowerCase());
    patchAppearance({ accentColor: clean.toLowerCase(), palettes: null, overrideThemeStyle: true });
  };

  const persistLegacy = async (c: Customization) => {
    const dash = panelToDashLayout(c);
    await Promise.all([
      setSetting('customization', serializeCustomization(c)),
      setSetting('accent_color', c.appearance.accentColor),
      setSetting('ui_density', c.appearance.density),
      setSetting('ui_bg', c.appearance.background),
      setSetting('ui_style', c.appearance.uiStyle),
      setSetting('assistant_name', c.assistant.name),
      setSetting('nav_hidden', JSON.stringify(c.navigation.hidden)),
      setSetting('nav_sections_collapsed', JSON.stringify(c.navigation.collapsedSections)),
      setSetting('dash_layout', JSON.stringify(dash)),
    ]);
  };

  const apply = async () => {
    const errors = validateCustomization(draft);
    if (errors.length > 0) { setError(errors[0]!); return; }
    setError(null); setBusy(true);
    try {
      setPrevRaw(serializeCustomization(persisted));
      const next = draft;
      await persistLegacy(next);
      applyCustomization(next);
      save.show('Personalização aplicada e salva.', 'ok');
    } catch (err) {
      save.error(err, 'Não foi possível salvar a personalização. Tente de novo.');
    } finally { setBusy(false); }
  };

  const undoLastApply = async () => {
    if (!prevRaw) return;
    setBusy(true);
    try {
      const prev = parseCustomization(prevRaw, {});
      await persistLegacy(prev);
      applyCustomization(prev);
      setPrevRaw(null);
      save.show('Última aplicação desfeita.', 'ok');
    } catch (err) {
      save.error(err, 'Não foi possível desfazer.');
    } finally { setBusy(false); }
  };

  const resetDraft = () => {
    if (confirmReset === 'appearance') {
      // Mantém o tema ativo: os ajustes próprios são desligados e a aparência
      // volta ao padrão do próprio tema (Aurora, Vibrante, Sereno etc.).
      setDraft((d) => ({
        ...d,
        appearance: { ...defaultCustomization().appearance },
      }));
      setHexText('#1f8a67');
    } else if (confirmReset === 'all') {
      setDraft((d) => ({ ...defaultCustomization(), customThemes: d.customThemes, favoriteThemes: d.favoriteThemes, activeThemeId: 'aurora' }));
      setHexText('#1f8a67');
    }
    setConfirmReset(null);
    setError(null);
  };

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      {!embedded && (
        <PageHeader
          eyebrow="Sistema"
          title="Personalizar"
          description="Ajuste aparência, painéis, navegação, comportamento, assistente, notificações, módulos e perfis. Nada é salvo até você aplicar."
          actions={(
            <div className="flex flex-wrap gap-2">
              <button type="button" className={livePreview ? 'btn-primary text-xs' : 'btn-secondary text-xs'} onClick={() => setLivePreview((v) => !v)} aria-pressed={livePreview}>
                <Eye className="h-4 w-4" aria-hidden="true" /> Prévia ao vivo: {livePreview ? 'ligada' : 'desligada'}
              </button>
              <button type="button" className="btn-secondary text-xs" onClick={discard} disabled={!dirty || busy}><Undo2 className="h-4 w-4" aria-hidden="true" /> Descartar</button>
              <button type="button" className="btn-primary text-xs" onClick={() => void apply()} disabled={!dirty || busy}><Save className="h-4 w-4" aria-hidden="true" /> {busy ? 'Salvando…' : 'Aplicar alterações'}</button>
            </div>
          )}
        />
      )}

      <StatusMessage message={save.message} tone={save.tone} />
      {error && <p className="rounded-[12px] border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-3 py-2 text-sm text-[var(--danger)]" role="alert">{error}</p>}
      {dirty && livePreview && (
        <p className="callout callout-accent text-xs leading-5" role="status">Prévia ativa: o app está mostrando o rascunho. Clique em <strong>Aplicar alterações</strong> para salvar ou em <strong>Descartar</strong> para voltar ao que está salvo.</p>
      )}

      <nav className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" aria-label="Seções de personalização">
        {SECTIONS.map((s) => (
          <button
            key={s.id} type="button" onClick={() => requestSection(s.id)} aria-current={section === s.id ? 'page' : undefined}
            className={cn('min-h-10 shrink-0 rounded-full border px-3.5 text-xs font-medium transition-colors', section === s.id ? 'border-transparent bg-[var(--accent)] text-[var(--accent-contrast)]' : 'border-[var(--border)] bg-[var(--bg-elev)] text-[var(--text-muted)] hover:text-[var(--text)]')}
            title={s.hint}
          >
            {s.label}
          </button>
        ))}
      </nav>

      {section === 'aparencia' && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-4">
            <section className="card p-4 md:p-5" aria-label="Cores e paletas">
              <p className="section-title">Cores</p>
              <h2 className="mt-1 text-base font-semibold">Paletas predefinidas</h2>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {PALETTES.map((p) => {
                  const on = draft.appearance.accentColor.toLowerCase() === p.accent;
                  return (
                    <button key={p.id} type="button" onClick={() => { setHexText(p.accent); setError(null); patchAppearance({ accentColor: p.accent, palettes: p.id, overrideThemeStyle: true }); }}
                      aria-pressed={on} className={cn('flex min-h-11 items-center gap-2 rounded-[12px] border px-2.5 py-2 text-left text-xs', on ? 'border-[var(--accent)] bg-[var(--accent-muted)]' : 'border-[var(--border)] bg-[var(--bg-subtle)]')}>
                      <span className="h-5 w-5 shrink-0 rounded-full border border-black/10" style={{ background: p.accent }} aria-hidden="true" />
                      <span className="min-w-0"><span className="block truncate font-medium">{p.name}</span><span className="block truncate text-[10.5px] text-[var(--text-muted)]">{p.hint}</span></span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="cust-accent">Cor de destaque personalizada</label>
                  <div className="flex items-center gap-2">
                    <input id="cust-accent" type="color" className="h-11 w-14 shrink-0 cursor-pointer rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] p-1" value={isHexColor(hexText) ? hexText : '#1f8a67'} onChange={(e) => { setHexText(e.target.value); patchAppearance({ accentColor: e.target.value, palettes: null, overrideThemeStyle: true }); }} aria-label="Seletor de cor de destaque" />
                    <input className="input text-sm uppercase" value={hexText} maxLength={7} onChange={(e) => setHexText(e.target.value)} onBlur={(e) => applyHex(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyHex(hexText); } }} aria-label="Código HEX da cor de destaque" placeholder="#1f8a67" spellCheck={false} />
                    <button type="button" className="btn-secondary !min-h-11 shrink-0 px-3 text-xs" onClick={() => applyHex(hexText)}>Usar HEX</button>
                  </div>
                  <p className="mt-1 text-[11.5px] leading-5 text-[var(--text-muted)]">O texto sobre o destaque é ajustado sozinho para manter contraste. Em temas com cor própria, ligar um destes ajustes ativa “Meus ajustes por cima do tema” abaixo.</p>
                  {contrastHint && (
                    <p className="mt-1.5 rounded-[10px] border border-[color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color-mix(in_srgb,var(--warn)_9%,transparent)] px-2.5 py-1.5 text-[11.5px] leading-4 text-[var(--warn)]" role="status">
                      {contrastHint}
                    </p>
                  )}
                </div>
                <div>
                  <label className="label" htmlFor="cust-secondary">Cor secundária</label>
                  <div className="flex items-center gap-2">
                    <input
                      id="cust-secondary"
                      type="color"
                      className="h-11 w-14 shrink-0 cursor-pointer rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] p-1"
                      value={draft.appearance.secondaryColor}
                      onChange={(e) => patchAppearance({ secondaryColor: e.target.value, overrideThemeStyle: true })}
                      aria-label="Seletor de cor secundária"
                    />
                    <span className="text-[11.5px] leading-5 text-[var(--text-muted)]">
                      Usada em detalhes e marcações de apoio quando os ajustes próprios estão ligados. {draft.appearance.secondaryColor.toUpperCase()}
                    </span>
                  </div>
                </div>
                <div>
                  <span className="label">Atalhos do app</span>
                  <div className="flex flex-wrap gap-2">
                    {ACCENTS.map((a) => (
                      <button key={a.hex} type="button" className="chip !min-h-10" onClick={() => { setHexText(a.hex); patchAppearance({ accentColor: a.hex, palettes: null, overrideThemeStyle: true }); }} title={a.label} aria-label={`Usar cor ${a.label}`}>
                        <span className="h-4 w-4 rounded-full border border-black/10" style={{ background: a.hex }} aria-hidden="true" /> {a.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <section className="card p-4 md:p-5" aria-label="Forma e tipografia">
              <p className="section-title">Forma e tipografia</p>
              <h2 className="mt-1 text-base font-semibold">Como o app se parece</h2>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <div>
                  <span className="label">Densidade</span>
                  <div className="flex gap-2">
                    {(['comfortable', 'compact'] as const).map((v) => (
                      <button key={v} type="button" aria-pressed={draft.appearance.density === v} className={draft.appearance.density === v ? 'btn-primary !min-h-10 flex-1 text-xs' : 'btn-secondary !min-h-10 flex-1 text-xs'} onClick={() => patchAppearance({ density: v })}>{v === 'comfortable' ? 'Confortável' : 'Compacta'}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="label">Tamanho da fonte</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['small', 'normal', 'large', 'xlarge'] as const).map((v) => (
                      <button key={v} type="button" aria-pressed={draft.appearance.fontSize === v} className={draft.appearance.fontSize === v ? 'btn-primary !min-h-10 px-2 text-[11px]' : 'btn-secondary !min-h-10 px-2 text-[11px]'} onClick={() => patchAppearance({ fontSize: v })}>{({ small: 'Pequena', normal: 'Normal', large: 'Grande', xlarge: 'Enorme' } as const)[v]}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="cust-radius">Arredondamento dos cartões: {draft.appearance.cornerRadius}px</label>
                  <input id="cust-radius" type="range" min={0} max={28} value={draft.appearance.cornerRadius} onChange={(e) => patchAppearance({ cornerRadius: Number(e.target.value), overrideThemeStyle: true })} className="w-full accent-[var(--accent)]" />
                </div>
                <div>
                  <label className="label" htmlFor="cust-font">Fonte</label>
                  <select id="cust-font" className="input" value={draft.appearance.font} onChange={(e) => patchAppearance({ font: e.target.value as Customization['appearance']['font'], overrideThemeStyle: true })}>
                    {FONTS.map((f) => <option key={f.value} value={f.value}>{f.label}, {f.sample}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="cust-shadow">Sombras</label>
                  <select id="cust-shadow" className="input" value={draft.appearance.shadow} onChange={(e) => patchAppearance({ shadow: e.target.value as Customization['appearance']['shadow'], overrideThemeStyle: true })}>
                    <option value="none">Nenhuma</option><option value="soft">Suaves</option><option value="strong">Fortes</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="cust-borders">Bordas</label>
                  <select id="cust-borders" className="input" value={draft.appearance.borders} onChange={(e) => patchAppearance({ borders: e.target.value as Customization['appearance']['borders'] })}>
                    <option value="subtle">Discretas</option><option value="normal">Normais</option><option value="strong">Marcadas</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="cust-anim">Animações</label>
                  <select id="cust-anim" className="input" value={draft.appearance.animSpeed} onChange={(e) => patchAppearance({ animSpeed: e.target.value as Customization['appearance']['animSpeed'], overrideThemeStyle: true })}>
                    <option value="normal">Normais</option><option value="off">Desligadas</option><option value="slow">Suaves</option><option value="fast">Rápidas</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="cust-bg">Fundo</label>
                  <select id="cust-bg" className="input" value={draft.appearance.background} onChange={(e) => patchAppearance({ background: e.target.value as Customization['appearance']['background'] })}>
                    <option value="aurora">Papel (padrão)</option><option value="plain">Liso</option><option value="grid">Grade</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="cust-cards">Aparência dos cartões</label>
                  <select id="cust-cards" className="input" value={draft.appearance.cardStyle} onChange={(e) => patchAppearance({ cardStyle: e.target.value as Customization['appearance']['cardStyle'], overrideThemeStyle: true })}>
                    <option value="soft">Macios (padrão)</option>
                    <option value="flat">Planos</option>
                    <option value="glass">Vidro translúcido</option>
                    <option value="outline">Só contorno</option>
                    <option value="sharp">Retos</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="cust-opacity">Opacidade das superfícies: {Math.round(draft.appearance.surfaceOpacity * 100)}%</label>
                  <input
                    id="cust-opacity"
                    type="range"
                    min={60}
                    max={100}
                    step={5}
                    value={Math.round(draft.appearance.surfaceOpacity * 100)}
                    onChange={(e) => patchAppearance({ surfaceOpacity: Number(e.target.value) / 100, overrideThemeStyle: true })}
                    className="w-full accent-[var(--accent)]"
                  />
                  <p className="mt-1 text-[11px] leading-4 text-[var(--text-soft)]">Abaixo de 100% os cartões deixam o fundo aparecer; use junto com “Vidro translúcido”.</p>
                </div>
              </div>
              <label className="mt-4 flex min-h-11 cursor-pointer items-start gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3 text-sm">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--accent)]" checked={draft.appearance.overrideThemeStyle} onChange={(e) => patchAppearance({ overrideThemeStyle: e.target.checked })} />
                <span><span className="block font-medium">Usar meus ajustes de aparência por cima do tema ativo</span><span className="mt-0.5 block text-[11.5px] leading-5 text-[var(--text-muted)]">Ligado: cor de destaque, cor secundária, cartões, transparência, arredondamento, fonte, sombras e animações daqui vencem o tema. Desligado: vale a identidade do tema (ex.: Sereno, Kawaii, Cyberpunk, Vibrante). Tamanho de fonte, densidade e bordas continuam valendo sempre.</span></span>
              </label>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className="btn-secondary text-xs" onClick={() => setConfirmReset('appearance')}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Restaurar padrão do tema</button>
                <button type="button" className="btn-ghost text-xs" onClick={() => setSection('aparencia')}>Ver tema ativo: {activeTheme.name}</button>
              </div>
            </section>
          </div>

          <aside className="space-y-3">
            <section className="card p-4" aria-label="Prévia da aparência">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">Prévia do tema ativo</p>
                <span className="badge badge-neutral">{activeTheme.name}</span>
              </div>
              <div className="mt-3"><ThemePreview theme={activeTheme} customization={draft} /></div>
              <p className="mt-2 text-[11.5px] leading-5 text-[var(--text-muted)]">Quer trocar de identidade visual? Abra a galeria em Temas, há 13 temas prontos e um editor.</p>
            </section>
          </aside>
        </div>
      )}

      {section === 'painel' && (
        <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
          <section className="card p-4" aria-label="Meus painéis">
            <p className="section-title">Painéis</p>
            <h2 className="mt-1 text-base font-semibold">Qual painel usar</h2>
            <ul className="mt-3 space-y-2">
              {draft.panels.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => update((d) => ({ ...d, activePanelId: p.id }))} aria-pressed={p.id === draft.activePanelId}
                    className={cn('flex min-h-11 w-full items-center justify-between gap-2 rounded-[12px] border px-3 py-2 text-left text-sm', p.id === draft.activePanelId ? 'border-[var(--accent)] bg-[var(--accent-muted)] font-medium' : 'border-[var(--border)] bg-[var(--bg-subtle)]')}>
                    <span className="min-w-0 truncate">{p.name}</span>
                    {p.id === draft.activePanelId && <span className="badge badge-ok shrink-0">Em uso</span>}
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex gap-2">
              <input className="input !min-h-10 text-sm" placeholder="Nome do novo painel" value={newPanelName} maxLength={40} onChange={(e) => setNewPanelName(e.target.value)} aria-label="Nome do novo painel" />
              <button type="button" className="btn-secondary shrink-0 px-3 text-xs" disabled={!newPanelName.trim()} onClick={() => {
                const id = `p_${Date.now().toString(36)}`; const name = newPanelName.trim().slice(0, 40);
                update((d) => ({ ...d, panels: [...d.panels, { id, name, order: [...activePanel.order], hidden: [...activePanel.hidden], sizes: { ...(activePanel.sizes ?? {}) } }], activePanelId: id }));
                setNewPanelName('');
              }}><Plus className="h-4 w-4" aria-hidden="true" /> Criar</button>
            </div>
            <p className="mt-2 text-[11.5px] leading-5 text-[var(--text-muted)]">O painel marcado como “Em uso” é o que aparece em Meu dia ao aplicar.</p>
          </section>

          <div className="space-y-4">
            <section className="card p-4 md:p-5" aria-label="Editar painel ativo">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <label className="label" htmlFor="panel-name">Nome do painel em uso</label>
                  <input id="panel-name" className="input max-w-sm" value={activePanel.name} maxLength={40} onChange={(e) => updatePanel(activePanel.id, (p) => ({ ...p, name: e.target.value }))} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn-secondary !min-h-10 px-3 text-xs" onClick={() => {
                    const id = `p_${Date.now().toString(36)}`; const name = `${activePanel.name} (cópia)`.slice(0, 40);
                    update((d) => ({ ...d, panels: [...d.panels, { ...activePanel, id, name, order: [...activePanel.order], hidden: [...activePanel.hidden], sizes: { ...(activePanel.sizes ?? {}) } }], activePanelId: id }));
                  }}>Duplicar painel</button>
                  <button type="button" className="btn-ghost !min-h-10 px-3 text-xs text-[var(--danger)] hover:text-[var(--danger)]" disabled={draft.panels.length <= 1} onClick={() => update((d) => { const rest = d.panels.filter((p) => p.id !== activePanel.id); return { ...d, panels: rest, activePanelId: rest[0]!.id }; })}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Excluir painel
                  </button>
                </div>
              </div>

              <p className="label mt-5">Widgets, ordem, visibilidade e tamanho</p>
              <ul className="space-y-2">
                {activePanel.order.map((id, idx) => {
                  const hidden = activePanel.hidden.includes(id);
                  const visibleCount = activePanel.order.length - activePanel.hidden.length;
                  const size = activePanel.sizes?.[id] ?? 'normal';
                  return (
                    <li key={id} className={cn('flex flex-wrap items-center gap-2 rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5', hidden && 'opacity-65')}>
                      <div className="min-w-0 flex-1 basis-40">
                        <p className="text-[13px] font-medium">{DASH_WIDGET_LABELS[id] ?? id}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">{hidden ? 'Oculto' : size === 'wide' ? 'Visível · largo em telas grandes (ocupa 100% no celular)' : 'Visível · largura normal'}</p>
                      </div>
                      <select className="input !min-h-9 !w-auto !py-1 text-xs" value={size} disabled={hidden} aria-label={`Tamanho de ${DASH_WIDGET_LABELS[id] ?? id}`} onChange={(e) => updatePanel(activePanel.id, (p) => ({ ...p, sizes: { ...(p.sizes ?? {}), [id]: e.target.value as 'normal' | 'wide' } }))}>
                        <option value="normal">Normal</option><option value="wide">Largo (2 colunas)</option>
                      </select>
                      <button type="button" className="icon-btn !h-10 !w-10" onClick={() => updatePanel(activePanel.id, (p) => { const next = [...p.order]; const j = idx - 1; if (j < 0) return p; [next[idx], next[j]] = [next[j]!, next[idx]!]; return { ...p, order: next }; })} disabled={idx === 0} aria-label={`Mover ${DASH_WIDGET_LABELS[id] ?? id} para cima`}><ArrowUp className="h-4 w-4" aria-hidden="true" /></button>
                      <button type="button" className="icon-btn !h-10 !w-10" onClick={() => updatePanel(activePanel.id, (p) => { const j = idx + 1; if (j >= p.order.length) return p; const next = [...p.order]; [next[idx], next[j]] = [next[j]!, next[idx]!]; return { ...p, order: next }; })} disabled={idx === activePanel.order.length - 1} aria-label={`Mover ${DASH_WIDGET_LABELS[id] ?? id} para baixo`}><ArrowDown className="h-4 w-4" aria-hidden="true" /></button>
                      <button type="button" className="icon-btn !h-10 !w-10" onClick={() => updatePanel(activePanel.id, (p) => ({ ...p, hidden: p.hidden.includes(id) ? p.hidden.filter((h) => h !== id) : [...p.hidden, id] }))} disabled={!hidden && visibleCount <= 1} aria-pressed={!hidden} aria-label={hidden ? `Mostrar ${DASH_WIDGET_LABELS[id] ?? id}` : `Ocultar ${DASH_WIDGET_LABELS[id] ?? id}`} title={!hidden && visibleCount <= 1 ? 'Deixe pelo menos um widget visível' : hidden ? 'Mostrar widget' : 'Ocultar widget'}>
                        {hidden ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-[11.5px] leading-5 text-[var(--text-muted)]">Proteção de telas pequenas: “Largo” só ocupa duas colunas a partir de telas médias; no celular todo widget continua em uma coluna, e sempre fica pelo menos um visível.</p>
            </section>

            <section className="card p-4 md:p-5" aria-label="Modelos de painel">
              <p className="section-title">Modelos</p>
              <h2 className="mt-1 text-base font-semibold">Salvar e aplicar modelos de layout</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                <input className="input !min-h-10 max-w-xs flex-1 text-sm" placeholder="Nome do modelo (ex.: Semana de provas)" value={newTemplateName} maxLength={40} onChange={(e) => setNewTemplateName(e.target.value)} aria-label="Nome do modelo de painel" />
                <button type="button" className="btn-secondary px-3 text-xs" disabled={!newTemplateName.trim()} onClick={() => {
                  const name = newTemplateName.trim().slice(0, 40);
                  update((d) => ({ ...d, panelTemplates: [...d.panelTemplates, { id: `tpl_${Date.now().toString(36)}`, name, order: [...activePanel.order], hidden: [...activePanel.hidden] }] }));
                  setNewTemplateName('');
                }}><Save className="h-4 w-4" aria-hidden="true" /> Salvar modelo do painel em uso</button>
              </div>
              {draft.panelTemplates.length === 0 ? (
                <p className="mt-3 text-sm text-[var(--text-muted)]">Nenhum modelo salvo ainda.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {draft.panelTemplates.map((t) => (
                    <li key={t.id} className="flex flex-wrap items-center gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5">
                      <div className="min-w-0 flex-1"><p className="text-[13px] font-medium">{t.name}</p><p className="text-[11px] text-[var(--text-muted)]">{t.order.length - t.hidden.length} widget(s) visíveis</p></div>
                      <button type="button" className="btn-secondary !min-h-9 px-3 text-xs" onClick={() => updatePanel(activePanel.id, (p) => ({ ...p, order: [...t.order], hidden: [...t.hidden] }))}>Aplicar ao painel em uso</button>
                      <button type="button" className="icon-btn !h-9 !w-9 text-[var(--danger)]" onClick={() => update((d) => ({ ...d, panelTemplates: d.panelTemplates.filter((x) => x.id !== t.id) }))} aria-label={`Excluir modelo ${t.name}`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {section === 'navegacao' && (
        <section className="card p-4 md:p-5" aria-label="Navegação">
          <p className="section-title">Navegação</p>
          <h2 className="mt-1 text-base font-semibold">O que aparece no menu</h2>
          <p className="mt-1 text-[12.5px] leading-5 text-[var(--text-muted)]">Desmarque o que não usa para encurtar o menu. Itens ocultos continuam acessíveis por busca e pelas rotas diretas; “Meu dia” e esta página ficam sempre disponíveis.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {NAV_ROUTES.map((r) => {
              const locked = r.to === '/' || r.to === '/personalizar';
              const checked = !draft.navigation.hidden.includes(r.to);
              return (
                <label key={r.to} className={cn('flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-sm', locked && 'opacity-70')}>
                  <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={checked} disabled={locked} onChange={(e) => update((d) => ({ ...d, navigation: { ...d.navigation, hidden: e.target.checked ? d.navigation.hidden.filter((x) => x !== r.to) : [...new Set([...d.navigation.hidden, r.to])] } }))} />
                  <span className="min-w-0 truncate">{r.label}</span>{locked && <span className="ml-auto text-[10.5px] text-[var(--text-soft)]">fixo</span>}
                </label>
              );
            })}
          </div>
          <button type="button" className="btn-secondary mt-4 text-xs" onClick={() => update((d) => ({ ...d, navigation: { ...d.navigation, hidden: [] } }))}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Mostrar todos os itens</button>
        </section>
      )}

      {section === 'comportamento' && (
        <section className="card p-4 md:p-5" aria-label="Comportamento">
          <p className="section-title">Comportamento</p>
          <h2 className="mt-1 text-base font-semibold">Como o app se comporta ao abrir</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="beh-landing">Página inicial ao abrir o app</label>
              <select id="beh-landing" className="input" value={draft.behavior.defaultLanding} onChange={(e) => update((d) => ({ ...d, behavior: { ...d.behavior, defaultLanding: e.target.value } }))}>
                <option value="/">Meu dia (painel)</option><option value="/tarefas">Tarefas</option><option value="/agenda">Agenda</option><option value="/planejamento">Planejamento</option><option value="/estudos">Estudos</option>
              </select>
              <p className="mt-1 text-[11.5px] leading-5 text-[var(--text-muted)]">Vale para a primeira abertura de cada aba/sessão; clicar em “Meu dia” continua levando ao painel.</p>
            </div>
            <div className="space-y-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={draft.behavior.weekStartsMonday} onChange={(e) => update((d) => ({ ...d, behavior: { ...d.behavior, weekStartsMonday: e.target.checked } }))} />
                <span>Semana começa na segunda-feira <span className="block text-[11px] text-[var(--text-muted)]">Preferência salva para agendas e relatórios que usam semana.</span></span>
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={draft.behavior.reduceMotion || draft.appearance.animSpeed === 'off'} onChange={(e) => { update((d) => ({ ...d, behavior: { ...d.behavior, reduceMotion: e.target.checked } })); patchAppearance({ animSpeed: e.target.checked ? 'off' : 'normal' }); }} />
                <span>Reduzir movimento <span className="block text-[11px] text-[var(--text-muted)]">Desliga animações e transições; o sistema operacional com “reduzir movimento” também é respeitado.</span></span>
              </label>
            </div>
          </div>
        </section>
      )}

      {section === 'assistente' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="card p-4 md:p-5" aria-label="Assistente: identidade e comportamento">
            <p className="section-title">Assistente</p>
            <h2 className="mt-1 text-base font-semibold">Identidade e jeito de falar</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="as-name">Nome</label>
                <input id="as-name" className="input" value={draft.assistant.name} maxLength={24} placeholder="Ex.: Aurora, Bia, Copiloto" onChange={(e) => patchAssistant({ name: e.target.value })} />
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">Vazio usa o nome padrão “Assistente”.</p>
              </div>
              <div>
                <label className="label" htmlFor="as-avatar">Avatar</label>
                <select id="as-avatar" className="input" value={draft.assistant.avatar} onChange={(e) => patchAssistant({ avatar: e.target.value })}>
                  <option value="sparkles">Brilhos (padrão)</option>
                  {AVATAR_KEYS.map((k) => <option key={k} value={k}>{AVATAR_LABELS[k] ?? k}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="as-tone">Tom de comunicação</label>
                <select id="as-tone" className="input" value={draft.assistant.tone} onChange={(e) => patchAssistant({ tone: e.target.value as AssistantPrefs['tone'] })}>
                  <option value="acolhedor">Acolhedor</option><option value="direto">Direto</option><option value="motivador">Motivador</option><option value="neutro">Neutro</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="as-size">Tamanho das respostas</label>
                <select id="as-size" className="input" value={draft.assistant.responseSize} onChange={(e) => patchAssistant({ responseSize: e.target.value as AssistantPrefs['responseSize'] })}>
                  <option value="curta">Curta</option><option value="media">Média</option><option value="detalhada">Detalhada</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="as-proact">Proatividade das sugestões</label>
                <select id="as-proact" className="input" value={draft.assistant.proactivity} onChange={(e) => patchAssistant({ proactivity: e.target.value as AssistantPrefs['proactivity'] })}>
                  <option value="baixa">Baixa, só quando eu pedir</option><option value="media">Média, uma sugestão por vez</option><option value="alta">Alta, sugere mais ideias</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-sm">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={draft.assistant.suggestions} onChange={(e) => patchAssistant({ suggestions: e.target.checked })} />
                  <span>Mostrar sugestões de perguntas</span>
                </label>
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-sm">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={draft.assistant.requireConfirmation} onChange={(e) => patchAssistant({ requireConfirmation: e.target.checked })} />
                  <span>Pedir confirmação antes de alterar dados</span>
                </label>
              </div>
            </div>
            <p className="mt-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-[11.5px] leading-5 text-[var(--text-muted)]">Recomendado manter a confirmação ligada: toda ação de criar, concluir ou adiar mostra uma prévia antes. Com ela desligada, o assistente executa direto, mas ainda oferece “Desfazer”. Nada sai do aparelho.</p>
          </section>

          <div className="space-y-4">
            <section className="card p-4 md:p-5" aria-label="Permissões do assistente">
              <p className="section-title">Permissões por módulo</p>
              <h2 className="mt-1 text-base font-semibold">Do que o assistente pode cuidar</h2>
              <div className="mt-3 space-y-2">
                {(Object.keys(draft.assistant.permissions) as string[]).map((key) => (
                  <label key={key} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-sm">
                    <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={draft.assistant.permissions[key] !== false} onChange={(e) => patchAssistant({ permissions: { ...draft.assistant.permissions, [key]: e.target.checked } })} />
                    <span><span className="font-medium">{MODULE_LABELS[key] ?? key}</span><span className="block text-[11px] text-[var(--text-muted)]">{ASSISTANT_PERMISSION_LABELS[key] ?? ''}</span></span>
                  </label>
                ))}
              </div>
            </section>

            <section className="card p-4 md:p-5" aria-label="Comandos personalizados">
              <p className="section-title">Comandos personalizados</p>
              <h2 className="mt-1 text-base font-semibold">Atalhos de frase</h2>
              <p className="mt-1 text-[12px] leading-5 text-[var(--text-muted)]">Quando a mensagem começar com o gatilho, o assistente troca pelo texto de ação. Ex.: “foco” → “concluir estudar matemática”.</p>
              <ul className="mt-3 space-y-2">
                {draft.assistant.commands.map((cmd, i) => (
                  <li key={i} className="grid gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5 sm:grid-cols-[130px_minmax(0,1fr)_auto]">
                    <input className="input !min-h-10 text-sm" placeholder="Gatilho" aria-label={`Gatilho do comando ${i + 1}`} value={cmd.trigger} maxLength={40} onChange={(e) => patchAssistant({ commands: draft.assistant.commands.map((c, idx) => (idx === i ? { ...c, trigger: e.target.value } : c)) })} />
                    <input className="input !min-h-10 text-sm" placeholder="Ação (ex.: concluir estudar matemática)" aria-label={`Ação do comando ${i + 1}`} value={cmd.expansion} maxLength={300} onChange={(e) => patchAssistant({ commands: draft.assistant.commands.map((c, idx) => (idx === i ? { ...c, expansion: e.target.value } : c)) })} />
                    <button type="button" className="icon-btn !h-10 !w-10 text-[var(--danger)]" onClick={() => patchAssistant({ commands: draft.assistant.commands.filter((_, idx) => idx !== i) })} aria-label={`Remover comando ${i + 1}`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                  </li>
                ))}
              </ul>
              <button type="button" className="btn-secondary mt-3 text-xs" disabled={draft.assistant.commands.length >= 20} onClick={() => patchAssistant({ commands: [...draft.assistant.commands, { trigger: '', expansion: '' }] })}><Plus className="h-4 w-4" aria-hidden="true" /> Adicionar comando</button>
            </section>
          </div>
        </div>
      )}

      {section === 'notificacoes' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="card p-4 md:p-5" aria-label="Preferências de notificações">
            <p className="section-title">Notificações</p>
            <h2 className="mt-1 text-base font-semibold">Central de preferências</h2>
            <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={draft.notifications.enabled} onChange={(e) => patchNotifications({ enabled: e.target.checked })} />
              <span className="font-medium">Notificações e lembretes ligados</span>
            </label>
            <p className="label mt-4">Categorias</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {(Object.keys(NOTIFICATION_CATEGORY_LABELS) as NotificationCategory[]).map((cat) => (
                <label key={cat} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-sm">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" disabled={!draft.notifications.enabled} checked={draft.notifications.categories[cat]} onChange={(e) => patchNotifications({ categories: { ...draft.notifications.categories, [cat]: e.target.checked } })} />
                  <span>{NOTIFICATION_CATEGORY_LABELS[cat]}</span>
                </label>
              ))}
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="nt-lead">Antecedência do aviso (minutos)</label>
                <input id="nt-lead" type="number" min={0} max={240} step={5} className="input" value={draft.notifications.leadMinutes} disabled={!draft.notifications.enabled} onChange={(e) => patchNotifications({ leadMinutes: Math.max(0, Math.min(240, Number(e.target.value) || 0)) })} />
              </div>
              <div>
                <label className="label" htmlFor="nt-repeat">Repetição</label>
                <select id="nt-repeat" className="input" value={draft.notifications.repeatEveryMin} disabled={!draft.notifications.enabled} onChange={(e) => patchNotifications({ repeatEveryMin: Number(e.target.value) })}>
                  <option value={0}>Não repetir</option><option value={5}>A cada 5 min</option><option value={10}>A cada 10 min</option><option value={15}>A cada 15 min</option><option value={30}>A cada 30 min</option><option value={60}>A cada 60 min</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="nt-quiet-start">Início do horário silencioso</label>
                <input id="nt-quiet-start" type="time" className="input" value={draft.notifications.quietStart} disabled={!draft.notifications.enabled} onChange={(e) => patchNotifications({ quietStart: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="nt-quiet-end">Fim do horário silencioso</label>
                <input id="nt-quiet-end" type="time" className="input" value={draft.notifications.quietEnd} disabled={!draft.notifications.enabled} onChange={(e) => patchNotifications({ quietEnd: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="nt-priority">Prioridade</label>
                <select id="nt-priority" className="input" value={draft.notifications.priority} disabled={!draft.notifications.enabled} onChange={(e) => patchNotifications({ priority: e.target.value as NotificationPrefs['priority'] })}>
                  <option value="alta">Alta</option><option value="normal">Normal</option><option value="baixa">Baixa</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-sm">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" disabled={!draft.notifications.enabled} checked={draft.notifications.sound} onChange={(e) => patchNotifications({ sound: e.target.checked })} />
                  <span>Som <span className="block text-[11px] text-[var(--text-muted)]">quando o aparelho/navegador permitir</span></span>
                </label>
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-sm">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" disabled={!draft.notifications.enabled} checked={draft.notifications.vibration} onChange={(e) => patchNotifications({ vibration: e.target.checked })} />
                  <span>Vibração <span className="block text-[11px] text-[var(--text-muted)]">principalmente no celular Android</span></span>
                </label>
              </div>
            </div>
          </section>
          <aside className="space-y-4">
            <section className="callout callout-warn text-[12.5px] leading-5" aria-label="Limites das notificações">
              <p className="font-semibold text-[var(--text)]">O que este aparelho consegue fazer</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-[var(--text-muted)]">
                <li><strong>App Android (Capacitor):</strong> alarmes e notificações locais funcionam no aparelho quando você permite notificações ao sistema; som e vibração seguem as configurações do Android e podem variar por aparelho.</li>
                <li><strong>Navegador (PC/celular):</strong> não há notificações agendadas em segundo plano. Os avisos aparecem somente com o app aberto; som e vibração não são garantidos pelo navegador.</li>
                <li><strong>Aqui:</strong> as preferências ficam salvas, entram no backup e são aplicadas pelos perfis. Elas não criam alarmes novos sozinhos, gerencie os horários em Alarmes.</li>
              </ul>
            </section>
            <section className="card p-4">
              <p className="text-sm font-semibold">Preferências por perfil</p>
              <p className="mt-1 text-[12px] leading-5 text-[var(--text-muted)]">O perfil <strong>{activeProfile.name}</strong> tem categorias, silêncio e prioridade próprios. Trocar de perfil em “Perfis e modelos” aplica essas preferências sem apagar as demais.</p>
              <p className="mt-2 text-xs text-[var(--text-muted)]">Categorias ligadas neste perfil: {activeProfile.notifications.categories.map((c) => NOTIFICATION_CATEGORY_LABELS[c]).join(', ') || 'nenhuma'} · silêncio {activeProfile.notifications.quietStart}–{activeProfile.notifications.quietEnd} · prioridade {activeProfile.notifications.priority}.</p>
            </section>
          </aside>
        </div>
      )}

      {section === 'modulos' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="card p-4 md:p-5" aria-label="Agenda">
            <p className="section-title">Agenda</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div><label className="label" htmlFor="mod-ag-view">Visualização padrão</label>
                <select id="mod-ag-view" className="input" value={draft.modules.agenda.defaultView} onChange={(e) => patchModules('agenda', { defaultView: e.target.value as ModulePrefs['agenda']['defaultView'] })}><option value="day">Dia</option><option value="week">Semana</option></select></div>
              <div><label className="label" htmlFor="mod-ag-start">Início do dia (padrão dos horários)</label>
                <input id="mod-ag-start" type="time" className="input" value={draft.modules.agenda.dayStart} onChange={(e) => patchModules('agenda', { dayStart: e.target.value })} /></div>
              <div><label className="label" htmlFor="mod-ag-colors">Cores dos eventos</label>
                <select id="mod-ag-colors" className="input" value={draft.modules.agenda.colors} onChange={(e) => patchModules('agenda', { colors: e.target.value as ModulePrefs['agenda']['colors'] })}><option value="theme">Seguir o tema</option><option value="classic">Clássicas</option><option value="vivid">Vívidas</option></select></div>
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 self-end rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={draft.modules.agenda.showWeekend} onChange={(e) => patchModules('agenda', { showWeekend: e.target.checked })} />Mostrar fim de semana na semana</label>
            </div>
          </section>
          <section className="card p-4 md:p-5" aria-label="Tarefas">
            <p className="section-title">Tarefas</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div><label className="label" htmlFor="mod-tk-filter">Filtro inicial</label>
                <select id="mod-tk-filter" className="input" value={draft.modules.tasks.defaultFilter} onChange={(e) => patchModules('tasks', { defaultFilter: e.target.value as ModulePrefs['tasks']['defaultFilter'] })}><option value="all">Todas</option><option value="today">Hoje</option><option value="pending">Pendentes</option><option value="completed">Concluídas</option><option value="overdue">Atrasadas</option></select></div>
              <div><label className="label" htmlFor="mod-tk-sort">Ordenação</label>
                <select id="mod-tk-sort" className="input" value={draft.modules.tasks.sortBy} onChange={(e) => patchModules('tasks', { sortBy: e.target.value as ModulePrefs['tasks']['sortBy'] })}><option value="smart">Inteligente (prioridade + prazo)</option><option value="due">Por prazo</option><option value="priority">Por prioridade</option><option value="title">Por título</option></select></div>
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={draft.modules.tasks.showEstimated} onChange={(e) => patchModules('tasks', { showEstimated: e.target.checked })} />Mostrar tempo estimado</label>
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={draft.modules.tasks.showCategory} onChange={(e) => patchModules('tasks', { showCategory: e.target.checked })} />Mostrar categoria</label>
            </div>
          </section>
          <section className="card p-4 md:p-5" aria-label="Hábitos">
            <p className="section-title">Hábitos</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div><label className="label" htmlFor="mod-hb-view">Visualização</label>
                <select id="mod-hb-view" className="input" value={draft.modules.habits.defaultView} onChange={(e) => patchModules('habits', { defaultView: e.target.value as ModulePrefs['habits']['defaultView'] })}><option value="list">Lista com detalhes</option><option value="compact">Compacta</option></select></div>
              <div><label className="label" htmlFor="mod-hb-goal">Meta padrão ao criar hábito</label>
                <input id="mod-hb-goal" type="number" min={1} max={20} className="input" value={draft.modules.habits.defaultGoal} onChange={(e) => patchModules('habits', { defaultGoal: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })} /></div>
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-sm sm:col-span-2"><input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={draft.modules.habits.showStreak} onChange={(e) => patchModules('habits', { showStreak: e.target.checked })} />Mostrar sequência de dias (sem cobrança, só um número)</label>
            </div>
          </section>
          <section className="card p-4 md:p-5" aria-label="Estudos">
            <p className="section-title">Estudos</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div><label className="label" htmlFor="mod-st-period">Organização acadêmica</label>
                <select id="mod-st-period" className="input" value={draft.modules.studies.period} onChange={(e) => patchModules('studies', { period: e.target.value as ModulePrefs['studies']['period'] })}><option value="bimestre">Bimestres</option><option value="trimestre">Trimestres</option><option value="semestre">Semestres</option></select></div>
              <div><label className="label" htmlFor="mod-st-grade">Média mínima</label>
                <input id="mod-st-grade" type="number" min={0} max={10} step={0.1} className="input" value={draft.modules.studies.minGrade} onChange={(e) => patchModules('studies', { minGrade: Math.max(0, Math.min(10, Number(e.target.value) || 0)) })} /></div>
              <div><label className="label" htmlFor="mod-st-att">Frequência mínima (%)</label>
                <input id="mod-st-att" type="number" min={0} max={100} className="input" value={draft.modules.studies.minAttendance} onChange={(e) => patchModules('studies', { minAttendance: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} /></div>
            </div>
            <p className="mt-2 text-[11.5px] leading-5 text-[var(--text-muted)]">As notas continuam vindo do SUAP; nada é inventado. Estas preferências orientam os alertas de média/frequência onde o módulo usa o ajuste local.</p>
          </section>
          <section className="card p-4 md:p-5 lg:col-span-2" aria-label="Finanças">
            <p className="section-title">Finanças</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div><label className="label" htmlFor="mod-fin-cur">Moeda</label>
                <select id="mod-fin-cur" className="input" value={draft.modules.finance.currency} onChange={(e) => patchModules('finance', { currency: e.target.value as ModulePrefs['finance']['currency'] })}><option value="BRL">Real (R$)</option><option value="USD">Dólar (US$)</option><option value="EUR">Euro (€)</option></select></div>
              <div><label className="label" htmlFor="mod-fin-period">Período dos relatórios</label>
                <select id="mod-fin-period" className="input" value={draft.modules.finance.reportPeriod} onChange={(e) => patchModules('finance', { reportPeriod: e.target.value as ModulePrefs['finance']['reportPeriod'] })}><option value="month">Mensal</option><option value="quarter">Trimestral</option><option value="year">Anual</option></select></div>
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 self-end rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={draft.modules.finance.showBudgetAlerts} onChange={(e) => patchModules('finance', { showBudgetAlerts: e.target.checked })} />Avisar ao passar do orçamento</label>
            </div>
            <p className="mt-2 text-[11.5px] leading-5 text-[var(--text-muted)]">Os lançamentos continuam 100% manuais; a moeda e o período são preferências de exibição.</p>
          </section>
        </div>
      )}

      {section === 'perfis' && (
        <div className="space-y-4">
          {suggestion && dismissedSuggestion !== suggestion.profileId && draft.profiles.some((p) => p.id === suggestion.profileId) && (
            <div className="callout callout-accent flex flex-wrap items-center justify-between gap-3" role="status">
              <p className="min-w-0 flex-1 text-[12.5px] leading-5"><strong>Sugestão de perfil: {draft.profiles.find((p) => p.id === suggestion.profileId)?.name}</strong>, {suggestion.reason} Nada muda sem a sua aprovação.</p>
              <div className="flex gap-2">
                <button type="button" className="btn-primary !min-h-9 px-3 text-xs" onClick={() => update((d) => applyProfile(d, suggestion.profileId))}>Usar sugestão</button>
                <button type="button" className="btn-secondary !min-h-9 px-3 text-xs" onClick={() => setDismissedSuggestion(suggestion.profileId)}>Agora não</button>
              </div>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
            <section className="card p-4" aria-label="Perfis de contexto">
              <p className="section-title">Perfis</p>
              <h2 className="mt-1 text-base font-semibold">Contexto atual</h2>
              <ul className="mt-3 space-y-2">
                {draft.profiles.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => update((d) => applyProfile(d, p.id))} aria-pressed={p.id === draft.activeProfileId}
                      className={cn('flex min-h-11 w-full items-center justify-between gap-2 rounded-[12px] border px-3 py-2 text-left text-sm', p.id === draft.activeProfileId ? 'border-[var(--accent)] bg-[var(--accent-muted)] font-medium' : 'border-[var(--border)] bg-[var(--bg-subtle)]')}>
                      <span className="min-w-0 truncate">{p.name}</span>
                      {p.id === draft.activeProfileId && <span className="badge badge-ok shrink-0">Ativo</span>}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex gap-2">
                <input className="input !min-h-10 text-sm" placeholder="Nome do novo perfil" value={newProfileName} maxLength={40} onChange={(e) => setNewProfileName(e.target.value)} aria-label="Nome do novo perfil" />
                <button type="button" className="btn-secondary shrink-0 px-3 text-xs" disabled={!newProfileName.trim() || draft.profiles.length >= 20} onClick={() => {
                  const name = newProfileName.trim().slice(0, 40); const id = `perfil_${Date.now().toString(36)}`;
                  const base: AppProfile = { ...activeProfile, id, name, builtin: false, favoriteModules: [...activeProfile.favoriteModules], notifications: { ...activeProfile.notifications, categories: [...activeProfile.notifications.categories] } };
                  update((d) => applyProfile({ ...d, profiles: [...d.profiles, base] }, id)); setNewProfileName('');
                }}><Plus className="h-4 w-4" aria-hidden="true" /> Criar</button>
              </div>
              <p className="mt-2 text-[11.5px] leading-5 text-[var(--text-muted)]">Trocar de perfil aplica o painel, o foco de prioridade, as preferências de notificações e o comportamento do assistente definidos nele. O tema escolhido em Temas não muda.</p>
            </section>

            <section className="card p-4 md:p-5" aria-label="Editar perfil selecionado">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <label className="label" htmlFor="prof-name">Nome do perfil</label>
                  <input id="prof-name" className="input max-w-sm" value={activeProfile.name} maxLength={40} onChange={(e) => {
                    const name = e.target.value; update((d) => ({ ...d, profiles: d.profiles.map((p) => (p.id === activeProfile.id ? { ...p, name } : p)) }));
                  }} />
                </div>
                {!activeProfile.builtin && (
                  <button type="button" className="btn-ghost !min-h-10 px-3 text-xs text-[var(--danger)] hover:text-[var(--danger)]" disabled={draft.profiles.length <= 1} onClick={() => update((d) => { const rest = d.profiles.filter((p) => p.id !== activeProfile.id); return applyProfile({ ...d, profiles: rest }, rest[0]!.id); })}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Excluir perfil
                  </button>
                )}
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="prof-panel">Painel do perfil</label>
                  <select id="prof-panel" className="input" value={activeProfile.panelId} onChange={(e) => update((d) => ({ ...d, profiles: d.profiles.map((p) => (p.id === activeProfile.id ? { ...p, panelId: e.target.value } : p)) }))}>
                    {draft.panels.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="prof-focus">Foco de prioridade</label>
                  <select id="prof-focus" className="input" value={activeProfile.priorityFocus} onChange={(e) => update((d) => ({ ...d, profiles: d.profiles.map((p) => (p.id === activeProfile.id ? { ...p, priorityFocus: e.target.value as AppProfile['priorityFocus'] } : p)) }))}>
                    <option value="equilibrio">Equilíbrio entre áreas</option><option value="estudos">Estudos primeiro</option><option value="trabalho">Trabalho e projetos primeiro</option><option value="pessoal">Pessoal e bem-estar primeiro</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="prof-start">Horário ativo, início</label>
                  <input id="prof-start" type="time" className="input" value={activeProfile.activeStart} onChange={(e) => update((d) => ({ ...d, profiles: d.profiles.map((p) => (p.id === activeProfile.id ? { ...p, activeStart: e.target.value } : p)) }))} />
                </div>
                <div>
                  <label className="label" htmlFor="prof-end">Horário ativo, fim</label>
                  <input id="prof-end" type="time" className="input" value={activeProfile.activeEnd} onChange={(e) => update((d) => ({ ...d, profiles: d.profiles.map((p) => (p.id === activeProfile.id ? { ...p, activeEnd: e.target.value } : p)) }))} />
                </div>
              </div>

              <p className="label mt-4">Módulos favoritos (atalhos do perfil)</p>
              <div className="flex flex-wrap gap-2">
                {Object.keys(MODULE_LABELS).filter((k) => k !== 'assistente').map((key) => {
                  const on = activeProfile.favoriteModules.includes(key);
                  return (
                    <button key={key} type="button" aria-pressed={on} className={cn('chip !min-h-10', on && 'chip-active')} onClick={() => update((d) => ({ ...d, profiles: d.profiles.map((p) => (p.id === activeProfile.id ? { ...p, favoriteModules: on ? p.favoriteModules.filter((m) => m !== key) : [...p.favoriteModules, key] } : p)) }))}>
                      {on && <Check className="h-3.5 w-3.5" aria-hidden="true" />} {MODULE_LABELS[key]}
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="prof-asst-tone">Tom do assistente neste perfil</label>
                  <select id="prof-asst-tone" className="input" value={activeProfile.assistantTone} onChange={(e) => update((d) => ({ ...d, profiles: d.profiles.map((p) => (p.id === activeProfile.id ? { ...p, assistantTone: e.target.value as AppProfile['assistantTone'] } : p)) }))}>
                    <option value="acolhedor">Acolhedor</option><option value="direto">Direto</option><option value="motivador">Motivador</option><option value="neutro">Neutro</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="prof-asst-pro">Proatividade neste perfil</label>
                  <select id="prof-asst-pro" className="input" value={activeProfile.assistantProactivity} onChange={(e) => update((d) => ({ ...d, profiles: d.profiles.map((p) => (p.id === activeProfile.id ? { ...p, assistantProactivity: e.target.value as AppProfile['assistantProactivity'] } : p)) }))}>
                    <option value="baixa">Baixa</option><option value="media">Média</option><option value="alta">Alta</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="prof-not-prio">Prioridade das notificações</label>
                  <select id="prof-not-prio" className="input" value={activeProfile.notifications.priority} onChange={(e) => update((d) => ({ ...d, profiles: d.profiles.map((p) => (p.id === activeProfile.id ? { ...p, notifications: { ...p.notifications, priority: e.target.value as AppProfile['notifications']['priority'] } } : p)) }))}>
                    <option value="alta">Alta</option><option value="normal">Normal</option><option value="baixa">Baixa</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div><label className="label" htmlFor="prof-q-start">Silêncio início</label><input id="prof-q-start" type="time" className="input" value={activeProfile.notifications.quietStart} onChange={(e) => update((d) => ({ ...d, profiles: d.profiles.map((p) => (p.id === activeProfile.id ? { ...p, notifications: { ...p.notifications, quietStart: e.target.value } } : p)) }))} /></div>
                  <div><label className="label" htmlFor="prof-q-end">Silêncio fim</label><input id="prof-q-end" type="time" className="input" value={activeProfile.notifications.quietEnd} onChange={(e) => update((d) => ({ ...d, profiles: d.profiles.map((p) => (p.id === activeProfile.id ? { ...p, notifications: { ...p.notifications, quietEnd: e.target.value } } : p)) }))} /></div>
                </div>
              </div>
              <p className="label mt-4">Categorias de notificação deste perfil</p>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(NOTIFICATION_CATEGORY_LABELS) as NotificationCategory[]).map((cat) => {
                  const on = activeProfile.notifications.categories.includes(cat);
                  return (
                    <button key={cat} type="button" aria-pressed={on} className={cn('chip !min-h-10', on && 'chip-active')} onClick={() => update((d) => ({ ...d, profiles: d.profiles.map((p) => (p.id === activeProfile.id ? { ...p, notifications: { ...p.notifications, categories: on ? p.notifications.categories.filter((c) => c !== cat) : [...p.notifications.categories, cat] } } : p)) }))}>
                      {on && <Check className="h-3.5 w-3.5" aria-hidden="true" />} {NOTIFICATION_CATEGORY_LABELS[cat]}
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 text-[11.5px] leading-5 text-[var(--text-muted)]">O painel do perfil é aplicado ao trocar para ele: widgets ocultos nele ficam ocultos no painel ativo. “Painel inicial” é o painel marcado como “Em uso” na seção Painel.</p>
            </section>
          </div>
        </div>
      )}

      <div className="sticky bottom-[84px] z-20 flex flex-wrap items-center gap-2 rounded-[16px] border border-[var(--border)] bg-[color-mix(in_srgb,var(--bg-elev)_92%,transparent)] p-2.5 shadow-soft backdrop-blur md:bottom-4">
        <span className="min-w-0 flex-1 text-xs text-[var(--text-muted)]">{dirty ? 'Você tem alterações não aplicadas.' : 'Tudo salvo. Ajuste o que quiser e clique em Aplicar.'}</span>
        {prevRaw && !dirty && (
          <button type="button" className="btn-secondary !min-h-10 px-3 text-xs" onClick={() => void undoLastApply()} disabled={busy}><Undo2 className="h-4 w-4" aria-hidden="true" /> Desfazer última aplicação</button>
        )}
        <button type="button" className="btn-secondary !min-h-10 px-3 text-xs" onClick={() => setConfirmReset('all')}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Restaurar padrões</button>
        <button type="button" className="btn-secondary !min-h-10 px-3 text-xs" onClick={discard} disabled={!dirty || busy}>Descartar</button>
        <button type="button" className="btn-primary !min-h-10 px-3 text-xs" onClick={() => void apply()} disabled={!dirty || busy}><Save className="h-4 w-4" aria-hidden="true" /> {busy ? 'Salvando…' : 'Aplicar alterações'}</button>
      </div>

      <ConfirmDialog
        open={!!confirmReset}
        tone="danger"
        title={confirmReset === 'appearance' ? `Restaurar a aparência padrão de ${activeTheme.name}?` : 'Restaurar todas as personalizações?'}
        description={confirmReset === 'appearance'
          ? `Seus ajustes próprios são desligados e cor, cartões, superfícies, densidade, fonte, forma e animações voltam ao padrão do tema ${activeTheme.name}. O tema ativo e o restante (painéis, perfis, assistente, módulos) continuam como estão.`
          : 'Aparência, painéis, navegação, comportamento, assistente, notificações, módulos e perfis voltam ao padrão. Seus temas próprios e favoritos são mantidos. Nada é salvo até você aplicar.'}
        confirmLabel="Restaurar padrões"
        onCancel={() => setConfirmReset(null)}
        onConfirm={resetDraft}
      />
    </div>
  );
}

const ASSISTANT_AVATARS: Record<string, string> = { sparkles: 'Brilhos (padrão)' };
const AVATAR_LABELS: Record<string, string> = {
  leaf: 'Folha', moon: 'Lua', sun: 'Sol', coffee: 'Café', book: 'Livro', code: 'Código', dumbbell: 'Halter', music: 'Música',
  plane: 'Avião', camera: 'Câmera', pen: 'Caneta', heart: 'Coração', star: 'Estrela', mountain: 'Montanha', bike: 'Bicicleta',
  gamepad: 'Controle', brain: 'Cérebro', palette: 'Paleta', scissors: 'Tesoura', globe: 'Globo',
};
void ASSISTANT_AVATARS;
