import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, Heart, Pencil, Plus, RotateCcw, Star, Trash2, Upload, Eye } from 'lucide-react';
import { ConfirmDialog, Modal, PageHeader, Segmented, StatusMessage } from '@/components/ui';
import { ThemePreview } from '@/components/ThemePreview';
import { useSettingsStore } from '@/stores/settingsStore';
import { useAppStore, type ThemePreference } from '@/stores/appStore';
import { useSaveStatus } from '@/hooks/useSaveStatus';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { downloadTextFile } from '@/services/dataTransfer';
import {
  BUILTIN_THEMES, FONTS, THEME_BY_ID, exportThemesJSON, importThemesFromJSON, makeCustomTheme,
  parseCustomization, sanitizeTheme, serializeCustomization,
  type Customization, type FontKey, type ThemeDef, type ThemeStyle,
} from '@/services/customization';

function syncThemePreference(theme: ThemeDef, setTheme: (t: ThemePreference) => void, setSetting: (k: string, v: string) => Promise<void>) {
  const pref: ThemePreference = theme.mode === 'dark' ? 'dark' : theme.mode === 'light' ? 'light' : 'system';
  setTheme(pref);
  void setSetting('theme', pref);
}

export function ThemesPage({ embedded = false }: { embedded?: boolean } = {}) {
  const values = useSettingsStore((s) => s.values);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const setTheme = useAppStore((s) => s.setTheme);
  const save = useSaveStatus();
  const custom = useMemo(() => parseCustomization(values.customization, values), [values]);
  const [filter, setFilter] = useState<'all' | 'installed' | 'available' | 'favorites' | 'mine'>('all');
  const [previewing, setPreviewing] = useState<ThemeDef | null>(null);
  const [editing, setEditing] = useState<ThemeDef | 'new' | null>(null);
  const [removeTarget, setRemoveTarget] = useState<ThemeDef | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const allThemes = useMemo(() => [...BUILTIN_THEMES, ...custom.customThemes], [custom.customThemes]);
  const active = THEME_BY_ID(custom.activeThemeId, custom.customThemes);

  const persist = async (next: Customization, message?: string) => {
    setBusy(true);
    try {
      await setSetting('customization', serializeCustomization(next));
      save.show(message ?? 'Preferências de tema salvas.', 'ok');
    } catch (err) {
      save.error(err, 'Não foi possível salvar o tema. Tente de novo.');
    } finally { setBusy(false); }
  };

  const applyTheme = async (theme: ThemeDef) => {
    const next: Customization = { ...custom, activeThemeId: theme.id, appearance: { ...custom.appearance, overrideThemeStyle: false } };
    await persist(next, `Tema “${theme.name}” aplicado.`);
    syncThemePreference(theme, setTheme, setSetting);
    setPreviewing(null);
  };

  const restoreDefault = async () => {
    const next: Customization = {
      ...custom, activeThemeId: 'aurora',
      appearance: { ...custom.appearance, overrideThemeStyle: false, cornerRadius: 20, shadow: 'soft', font: 'inter', borders: 'normal', animSpeed: 'normal' },
    };
    await persist(next, 'Tema padrão (Aurora) restaurado.');
    setTheme('system');
    await setSetting('theme', 'system');
  };

  const toggleFavorite = async (theme: ThemeDef) => {
    const has = custom.favoriteThemes.includes(theme.id);
    const favoriteThemes = has ? custom.favoriteThemes.filter((id) => id !== theme.id) : [...custom.favoriteThemes, theme.id];
    await persist({ ...custom, favoriteThemes });
  };

  const removeTheme = async () => {
    const target = removeTarget;
    if (!target) return;
    const customThemes = custom.customThemes.filter((t) => t.id !== target.id);
    const favoriteThemes = custom.favoriteThemes.filter((id) => id !== target.id);
    const next: Customization = {
      ...custom, customThemes, favoriteThemes,
      activeThemeId: custom.activeThemeId === target.id ? 'aurora' : custom.activeThemeId,
    };
    await persist(next, target.custom ? `Tema “${target.name}” removido.` : `Tema “${target.name}” desinstalado; o padrão voltou se era o ativo.`);
    if (custom.activeThemeId === target.id) syncThemePreference(THEME_BY_ID('aurora'), setTheme, setSetting);
    setRemoveTarget(null);
  };

  const saveCustom = async (theme: ThemeDef) => {
    const exists = custom.customThemes.some((t) => t.id === theme.id);
    const customThemes = exists ? custom.customThemes.map((t) => (t.id === theme.id ? theme : t)) : [...custom.customThemes, theme];
    await persist({ ...custom, customThemes, activeThemeId: theme.id }, exists ? `Tema “${theme.name}” atualizado e aplicado.` : `Tema “${theme.name}” criado e aplicado.`);
    syncThemePreference(theme, setTheme, setSetting);
    setEditing(null);
  };

  const importThemes = async (raw: string) => {
    const res = importThemesFromJSON(raw, custom.customThemes);
    if (res.error) { save.show(res.error, 'error'); return; }
    await persist({ ...custom, customThemes: [...custom.customThemes, ...res.themes] }, `${res.themes.length} tema(s) importado(s) para “Meus temas”.`);
  };

  const filtered = allThemes.filter((t) => {
    if (filter === 'all') return true;
    if (filter === 'installed') return !t.available;
    if (filter === 'available') return !!t.available;
    if (filter === 'favorites') return custom.favoriteThemes.includes(t.id);
    return !!t.custom;
  });

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      {!embedded && (
        <PageHeader
          eyebrow="Sistema"
          title="Temas"
          description="Galeria visual do app. Veja a prévia antes de aplicar, o tema só muda quando você confirma."
          actions={(
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-secondary text-xs" onClick={() => setEditing('new')}><Plus className="h-4 w-4" aria-hidden="true" /> Criar tema</button>
              <button type="button" className="btn-secondary text-xs" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" aria-hidden="true" /> Importar</button>
              <button type="button" className="btn-secondary text-xs" onClick={() => downloadTextFile('central-rotina-temas.json', exportThemesJSON(allThemes), 'application/json')}><Download className="h-4 w-4" aria-hidden="true" /> Exportar</button>
            </div>
          )}
        />
      )}
      <input
        ref={fileRef} type="file" accept="application/json,.json" className="sr-only" aria-label="Importar arquivo de temas"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const r = new FileReader(); r.onload = () => void importThemes(String(r.result ?? '')); r.onerror = () => save.show('Não foi possível ler o arquivo.', 'error'); r.readAsText(f); }}
      />

      <StatusMessage message={save.message} tone={save.tone} />

      <section className="card p-4 md:p-5" aria-label="Tema ativo">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="section-title">Tema ativo</p>
            <h2 className="mt-1 text-lg font-semibold">{active.name}</h2>
            <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">{active.description}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary text-xs" onClick={() => setPreviewing(active)}><Eye className="h-4 w-4" aria-hidden="true" /> Prévia em tela cheia</button>
            <button type="button" className="btn-secondary text-xs" onClick={() => void restoreDefault()} disabled={busy || (custom.activeThemeId === 'aurora' && !custom.appearance.overrideThemeStyle)}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Restaurar padrão</button>
          </div>
        </div>
        <div className="mt-3 max-w-2xl"><ThemePreview theme={active} customization={custom} compact /></div>
        <p className="mt-2 text-[11.5px] leading-5 text-[var(--text-muted)]">Temas próprios podem ser combinados com o editor em “Criar tema” ou ajustados em Personalizar → Aparência (somente se você ativar os ajustes por cima do tema). Seu progresso, dados e preferências não mudam ao trocar de tema.</p>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="Filtrar temas"
          value={filter}
          onChange={(v) => setFilter(v as typeof filter)}
          options={[
            { value: 'all', label: 'Todos' }, { value: 'installed', label: 'Instalados' }, { value: 'available', label: 'Disponíveis' },
            { value: 'favorites', label: 'Favoritos' }, { value: 'mine', label: 'Meus temas' },
          ]}
        />
        <span className="text-xs text-[var(--text-muted)]">{filtered.length} tema(s)</span>
      </div>

      {filtered.length === 0 ? (
        <div className="card p-5 text-sm text-[var(--text-muted)]">Nenhum tema neste filtro ainda. Toque no coração de um tema para favoritar ou crie o seu.</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((theme) => {
            const isActive = theme.id === custom.activeThemeId;
            const fav = custom.favoriteThemes.includes(theme.id);
            return (
              <article key={theme.id} className={`card flex flex-col gap-3 p-3.5 ${isActive ? 'border-[color-mix(in_srgb,var(--accent)_45%,var(--border))]' : ''}`}>
                <ThemePreview theme={theme} customization={custom} compact />
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                      {theme.name}
                      {isActive && <span className="badge badge-ok"><Check className="h-3 w-3" aria-hidden="true" /> Ativo</span>}
                      {theme.custom && <span className="badge badge-neutral">Próprio</span>}
                      {theme.available && !theme.custom && <span className="badge badge-neutral">Disponível</span>}
                    </h3>
                    <p className="mt-0.5 line-clamp-3 text-[11.5px] leading-4 text-[var(--text-muted)]">{theme.description}</p>
                  </div>
                  <button
                    type="button" className="icon-btn !h-10 !w-10 shrink-0" onClick={() => void toggleFavorite(theme)}
                    aria-pressed={fav} aria-label={fav ? `Remover ${theme.name} dos favoritos` : `Favoritar ${theme.name}`}
                  >
                    <Heart className={`h-4 w-4 ${fav ? 'fill-current text-[var(--danger)]' : ''}`} aria-hidden="true" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn-secondary !min-h-9 px-3 text-xs" onClick={() => setPreviewing(theme)}><Eye className="h-3.5 w-3.5" aria-hidden="true" /> Prévia</button>
                  <button type="button" className="btn-primary !min-h-9 px-3 text-xs" onClick={() => void applyTheme(theme)} disabled={busy || isActive}>
                    {isActive ? 'Em uso' : 'Aplicar'}
                  </button>
                  {theme.custom && (
                    <button type="button" className="btn-secondary !min-h-9 px-3 text-xs" onClick={() => setEditing(theme)}><Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Editar</button>
                  )}
                  {(theme.custom || theme.available) ? (
                    <button type="button" className="btn-ghost !min-h-9 px-2.5 text-xs text-[var(--danger)] hover:text-[var(--danger)]" onClick={() => setRemoveTarget(theme)} aria-label={theme.custom ? `Excluir tema ${theme.name}` : `Desinstalar tema ${theme.name}`}>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> {theme.custom ? 'Excluir' : 'Remover'}
                    </button>
                  ) : !isActive ? (
                    <button type="button" className="btn-ghost !min-h-9 px-2.5 text-xs" onClick={() => void restoreDefault()} title="O tema padrão é o Aurora">
                      <Star className="h-3.5 w-3.5" aria-hidden="true" /> Padrão
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={!!previewing}
        onClose={() => setPreviewing(null)}
        title={previewing ? `Prévia: ${previewing.name}` : 'Prévia'}
        description="Isto é só uma amostra, o tema atual continua ativo até você aplicar."
        wide
        footer={previewing ? (
          <>
            <button type="button" className="btn-secondary" onClick={() => setPreviewing(null)}>Fechar</button>
            <button type="button" className="btn-primary" onClick={() => void applyTheme(previewing)} disabled={busy || previewing.id === custom.activeThemeId}>
              {previewing.id === custom.activeThemeId ? 'Já está em uso' : 'Aplicar este tema'}
            </button>
          </>
        ) : undefined}
      >
        {previewing && <ThemePreview theme={previewing} customization={custom} />}
      </Modal>

      {editing && (
        <ThemeEditorModal
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={(theme) => void saveCustom(theme)}
        />
      )}

      <ConfirmDialog
        open={!!removeTarget}
        tone="danger"
        title={removeTarget?.custom ? 'Excluir este tema próprio?' : 'Remover este tema?'}
        description={removeTarget ? (removeTarget.custom ? `“${removeTarget.name}” será apagado deste aparelho. Se for o ativo, o Aurora volta.` : `“${removeTarget.name}” sai da galeria instalada e volta para “Disponíveis”. Se for o ativo, o Aurora volta.`) : undefined}
        confirmLabel={removeTarget?.custom ? 'Excluir tema' : 'Remover tema'}
        busy={busy}
        onCancel={() => { if (!busy) setRemoveTarget(null); }}
        onConfirm={() => void removeTheme()}
      />
    </div>
  );
}

/* ============================ Editor de temas =========================== */

function ThemeEditorModal({ initial, onClose, onSave }: { initial: ThemeDef | null; onClose: () => void; onSave: (theme: ThemeDef) => void }) {
  const [name, setName] = useState(initial?.name ?? 'Meu tema');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [mode, setMode] = useState<ThemeDef['mode']>(initial?.mode ?? 'light');
  const [bg, setBg] = useState(initial?.tokens.bg ?? '#f7f5fb');
  const [elev, setElev] = useState(initial?.tokens.elev ?? '#ffffff');
  const [text, setText] = useState(initial?.tokens.text ?? '#1d1b24');
  const [textMuted, setTextMuted] = useState(initial?.tokens.textMuted ?? '#5f5a6e');
  const [accent, setAccent] = useState(initial?.tokens.accent ?? '#7c5cc4');
  const [accentContrast, setAccentContrast] = useState(initial?.tokens.accentContrast ?? '#ffffff');
  const [gradient, setGradient] = useState(initial?.style.gradient ?? 'none');
  const [wallpaper, setWallpaper] = useState<string | null>(initial?.style.wallpaper ?? null);
  const [font, setFont] = useState<FontKey>(initial?.style.font ?? 'inter');
  const [transparency, setTransparency] = useState(initial?.style.transparency ?? 0.84);
  const [blur, setBlur] = useState(initial?.style.blur ?? 0);
  const [cards, setCards] = useState<ThemeStyle['cards']>(initial?.style.cards ?? 'soft');
  const [buttons, setButtons] = useState<ThemeStyle['buttons']>(initial?.style.buttons ?? 'solid');
  const [icons, setIcons] = useState<ThemeStyle['icons']>(initial?.style.icons ?? 'line');
  const [radius, setRadius] = useState(initial?.style.radius ?? 16);
  const [shadow, setShadow] = useState<ThemeStyle['shadow']>(initial?.style.shadow ?? 'soft');
  const [anim, setAnim] = useState<ThemeStyle['anim']>(initial?.style.anim ?? 'normal');
  const [err, setErr] = useState<string | null>(null);
  useUnsavedChanges(true);

  const draft: ThemeDef = useMemo(() => sanitizeTheme({
    id: initial?.id ?? 'preview_temp', name: name.trim() || 'Meu tema', description: description.trim() || 'Tema próprio', mode,
    tokens: { bg, elev, text, textMuted, accent, accentContrast, border: mode === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(20,20,30,0.12)', borderStrong: mode === 'dark' ? 'rgba(255,255,255,0.24)' : 'rgba(20,20,30,0.24)' },
    style: { font, gradient: gradient.trim() || 'none', wallpaper, transparency, blur, cards, buttons, icons, radius, shadow, anim },
    custom: true,
  }, undefined) ?? { ...BUILTIN_THEMES[0]!, name: name.trim() || 'Meu tema', custom: true }, [initial, name, description, mode, bg, elev, text, textMuted, accent, accentContrast, gradient, wallpaper, font, transparency, blur, cards, buttons, icons, radius, shadow, anim]);

  const uploadWallpaper = (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|gif|avif)$/i.test(file.type)) { setErr('Use uma imagem PNG, JPG, WEBP, GIF ou AVIF.'); return; }
    if (file.size > 1_500_000) { setErr('A imagem precisa ter até 1,5 MB para caber no armazenamento local.'); return; }
    const reader = new FileReader();
    reader.onload = () => { const url = String(reader.result ?? ''); if (/^data:image\//i.test(url)) { setWallpaper(url); setErr(null); } };
    reader.onerror = () => setErr('Não foi possível ler a imagem.');
    reader.readAsDataURL(file);
  };

  const submit = () => {
    if (!name.trim()) { setErr('Dê um nome ao tema.'); return; }
    const theme = initial
      ? sanitizeTheme({ ...draft, id: initial.id, name: name.trim(), description: description.trim() || 'Tema próprio' }, initial)!
      : makeCustomTheme({ ...draft, name: name.trim(), description: description.trim() || 'Tema próprio' });
    onSave(theme);
  };

  return (
    <Modal
      open onClose={onClose} wide title={initial ? `Editar tema: ${initial.name}` : 'Criar tema próprio'}
      description="Combine cores, fontes, cartões e botões. A prévia abaixo é real e nada é aplicado antes de salvar."
      footer={(
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>Cancelar</button>
          <button type="button" className="btn-primary" onClick={submit}><Check className="h-4 w-4" aria-hidden="true" /> {initial ? 'Salvar e aplicar' : 'Criar e aplicar'}</button>
        </>
      )}
    >
      <div className="space-y-4">
        <ThemePreview theme={draft} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="theme-name">Nome do tema *</label>
            <input id="theme-name" className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Meu roxo suave" />
          </div>
          <div>
            <label className="label" htmlFor="theme-desc">Descrição curta</label>
            <input id="theme-desc" className="input" value={description} maxLength={120} onChange={(e) => setDescription(e.target.value)} placeholder="O que ele passa?" />
          </div>
        </div>

        <fieldset>
          <legend className="label">Base</legend>
          <Segmented label="Base do tema" value={mode} onChange={(v) => setMode(v as ThemeDef['mode'])} options={[{ value: 'light', label: 'Claro' }, { value: 'dark', label: 'Escuro' }, { value: 'auto', label: 'Seguir app' }]} />
        </fieldset>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <ColorField id="te-bg" label="Fundo" value={bg} onChange={setBg} />
          <ColorField id="te-elev" label="Superfície/cartão" value={elev} onChange={setElev} />
          <ColorField id="te-text" label="Texto" value={text} onChange={setText} />
          <ColorField id="te-muted" label="Texto secundário" value={textMuted} onChange={setTextMuted} />
          <ColorField id="te-accent" label="Destaque" value={accent} onChange={setAccent} />
          <ColorField id="te-contrast" label="Texto do destaque" value={accentContrast} onChange={setAccentContrast} />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="te-gradient">Gradiente do fundo (CSS)</label>
            <input id="te-gradient" className="input text-sm" value={gradient} onChange={(e) => setGradient(e.target.value)} placeholder="none ou linear-gradient(...)" />
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">Aceita `linear-gradient(...)`, `radial-gradient(...)` ou `none`. Por segurança, `url(...)` não é aceito aqui.</p>
          </div>
          <div>
            <label className="label" htmlFor="te-wallpaper">Papel de parede (opcional, até 1,5 MB)</label>
            <input id="te-wallpaper" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" className="input py-2 text-xs" onChange={(e) => uploadWallpaper(e.target.files?.[0])} />
            {wallpaper && (
              <button type="button" className="btn-ghost mt-1 !min-h-8 px-2 text-xs" onClick={() => setWallpaper(null)}>
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remover papel de parede
              </button>
            )}
          </div>
          <div>
            <label className="label" htmlFor="te-font">Fonte</label>
            <select id="te-font" className="input" value={font} onChange={(e) => setFont(e.target.value as FontKey)}>
              {FONTS.map((f) => <option key={f.value} value={f.value}>{f.label}, {f.sample}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="te-anim">Velocidade das animações</label>
            <select id="te-anim" className="input" value={anim} onChange={(e) => setAnim(e.target.value as ThemeStyle['anim'])}>
              <option value="off">Desligadas</option><option value="slow">Suaves</option><option value="normal">Normais</option><option value="fast">Rápidas</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="te-cards">Estilo dos cartões</label>
            <select id="te-cards" className="input" value={cards} onChange={(e) => setCards(e.target.value as ThemeStyle['cards'])}>
              <option value="soft">Macios</option><option value="flat">Planos</option><option value="glass">Vidro</option><option value="outline">Contorno</option><option value="sharp">Retos</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="te-buttons">Estilo dos botões</label>
            <select id="te-buttons" className="input" value={buttons} onChange={(e) => setButtons(e.target.value as ThemeStyle['buttons'])}>
              <option value="solid">Sólidos</option><option value="soft">Suaves</option><option value="outline">Contorno</option><option value="pill">Pílula</option><option value="glow">Brilho</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="te-icons">Estilo dos ícones</label>
            <select id="te-icons" className="input" value={icons} onChange={(e) => setIcons(e.target.value as ThemeStyle['icons'])}>
              <option value="line">Linha</option><option value="bold">Grossos</option><option value="soft">Leves</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="te-shadow">Sombras</label>
            <select id="te-shadow" className="input" value={shadow} onChange={(e) => setShadow(e.target.value as ThemeStyle['shadow'])}>
              <option value="none">Nenhuma</option><option value="soft">Suaves</option><option value="strong">Fortes</option>
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <RangeField id="te-radius" label={`Arredondamento (${radius}px)`} min={0} max={28} value={radius} onChange={setRadius} />
          <RangeField id="te-transparency" label={`Opacidade dos cartões (${Math.round(transparency * 100)}%)`} min={35} max={100} value={Math.round(transparency * 100)} onChange={(v) => setTransparency(v / 100)} />
          <RangeField id="te-blur" label={`Intensidade do blur (${blur}px)`} min={0} max={24} value={blur} onChange={setBlur} />
        </div>

        {err && <p className="text-sm text-[var(--danger)]" role="alert">{err}</p>}
      </div>
    </Modal>
  );
}

function ColorField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  const valid = /^#[0-9a-f]{6}$/i.test(value);
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="flex items-center gap-2">
        <input id={id} type="color" className="h-11 w-12 shrink-0 cursor-pointer rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] p-1" value={valid ? value : '#000000'} onChange={(e) => onChange(e.target.value)} aria-label={`${label}: seletor de cor`} />
        <input className="input text-sm uppercase" value={value} maxLength={7} onChange={(e) => onChange(e.target.value)} aria-label={`${label}: código HEX`} spellCheck={false} />
      </div>
    </div>
  );
}

function RangeField({ id, label, min, max, value, onChange }: { id: string; label: string; min: number; max: number; value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <input id={id} type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[var(--accent)]" />
    </div>
  );
}
