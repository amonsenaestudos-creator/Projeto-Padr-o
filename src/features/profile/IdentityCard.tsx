import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Sparkles, X } from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import {
  BACKGROUNDS, DENSITIES, GREETING_TONES, UI_STYLES, applyBackground, applyDensity, applyUiStyle, greetingFor, parseIdentity,
  type BgStyle, type Density, type GreetingTone, type UiStyle,
} from '@/services/identity';
import { AVATAR_ICONS, AVATAR_KEYS, AVATAR_LABEL } from '@/components/AvatarMark';
import { UserAvatar } from '@/components/UserAvatar';
import { AvatarPicker } from './AvatarPicker';
import { cn } from '@/utils/date';

/**
 * Cartão "deixe com a sua cara".
 *
 * - `variant="prompt"`: aparece no painel uma única vez, com opção de adiar.
 * - `variant="settings"`: edição livre em Configurações.
 *
 * Cada mudança aparece na hora no cabeçalho do painel e na barra lateral.
 */

interface Props {
  variant?: 'prompt' | 'settings';
}

export function IdentityCard({ variant = 'settings' }: Props) {
  const values = useSettingsStore((s) => s.values);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const identity = parseIdentity(values);

  const [name, setName] = useState(identity.name);
  const [tagline, setTagline] = useState(identity.tagline);
  const [workspace, setWorkspace] = useState(identity.workspaceName);
  const [assistantName, setAssistantName] = useState(identity.assistantName);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const nameTimer = useRef<number | null>(null);
  const workspaceTimer = useRef<number | null>(null);
  const assistantTimer = useRef<number | null>(null);
  const taglineTimer = useRef<number | null>(null);

  useEffect(() => { setName(identity.name); }, [identity.name]);
  useEffect(() => { setTagline(identity.tagline); }, [identity.tagline]);
  useEffect(() => { setWorkspace(identity.workspaceName); }, [identity.workspaceName]);
  useEffect(() => { setAssistantName(identity.assistantName); }, [identity.assistantName]);

  const flash = () => {
    setSavedAt(Date.now());
    window.setTimeout(() => setSavedAt(null), 1400);
  };

  const save = async (key: string, value: string) => {
    setBusy(true);
    try {
      await setSetting(key, value);
      await setSetting('profile_onboarded', 'true');
      flash();
    } finally {
      setBusy(false);
    }
  };

  const saveNameDebounced = (value: string) => {
    setName(value);
    if (nameTimer.current) window.clearTimeout(nameTimer.current);
    nameTimer.current = window.setTimeout(() => { void save('user_name', value.trim().slice(0, 60)); }, 600);
  };

  const saveTaglineDebounced = (value: string) => {
    setTagline(value);
    if (taglineTimer.current) window.clearTimeout(taglineTimer.current);
    taglineTimer.current = window.setTimeout(() => { void save('user_tagline', value.trim().slice(0, 80)); }, 600);
  };

  const saveWorkspaceDebounced = (value: string) => {
    setWorkspace(value);
    if (workspaceTimer.current) window.clearTimeout(workspaceTimer.current);
    workspaceTimer.current = window.setTimeout(() => { void save('workspace_name', value.trim().slice(0, 40)); }, 600);
  };

  const saveAssistantDebounced = (value: string) => {
    setAssistantName(value);
    if (assistantTimer.current) window.clearTimeout(assistantTimer.current);
    assistantTimer.current = window.setTimeout(() => { void save('assistant_name', value.trim().slice(0, 24)); }, 600);
  };

  const changeTone = async (tone: GreetingTone) => { await save('greeting_tone', tone); };
  const changeBackground = async (bg: BgStyle) => { applyBackground(bg); await save('ui_bg', bg); };
  const changeAvatar = async (avatar: string) => { await save('user_avatar', avatar); };
  const changeDensity = async (density: Density) => { applyDensity(density); await save('ui_density', density); };
  const changeStyle = async (style: UiStyle) => { applyUiStyle(style); await save('ui_style', style); };

  const preview = useMemo(() => {
    const base = greetingFor(identity.tone);
    return identity.name ? `${base}, ${identity.name.split(/\s+/)[0]}` : base;
  }, [identity.tone, identity.name]);

  const dismiss = async () => { await save('profile_onboarded', 'true'); };
  const [avatarOpen, setAvatarOpen] = useState(false);

  return (
    <section className="card overflow-hidden p-0" aria-label="Personalização do seu espaço">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] bg-[var(--bg-subtle)] px-5 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <UserAvatar size={48} neutral alt="" />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {variant === 'prompt' ? 'Deixe com a sua cara' : 'Sua identidade'}
            </p>
            <h2 className="mt-1 text-base font-semibold">Como o app fala com você</h2>
            <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
              {variant === 'prompt'
                ? 'Três ajustes rápidos e opcionais. Dá para mudar depois em Configurações.'
                : 'Tudo fica salvo só neste aparelho. Nada é obrigatório.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {savedAt && <span className="inline-flex items-center gap-1 text-xs text-[var(--ok)]" role="status"><Check className="h-3.5 w-3.5" aria-hidden="true" /> salvo</span>}
          {variant === 'prompt' && (
            <button className="btn-ghost !min-h-8 text-xs" onClick={() => void dismiss()}>
              <X className="h-3.5 w-3.5" aria-hidden="true" /> Agora não
            </button>
          )}
        </div>
      </div>

      <div className={cn('grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3', variant === 'prompt' && 'gap-3.5 p-4 sm:grid-cols-[1fr_1fr]')}>
        <label className="block">
          <span className="label">Como quer ser chamado?</span>
          <input
            className="input" maxLength={60} placeholder="Ex.: seu primeiro nome"
            value={name} onChange={(e) => saveNameDebounced(e.target.value)}
          />
          <span className="mt-1 block text-[11px] text-[var(--text-soft)]">Usado na saudação e na barra lateral.</span>
        </label>

        {variant === 'settings' && (
          <label className="block">
            <span className="label">Sua frase (opcional)</span>
            <input
              className="input" maxLength={80} placeholder="Ex.: um bloco por vez"
              value={tagline} onChange={(e) => saveTaglineDebounced(e.target.value)}
            />
            <span className="mt-1 block text-[11px] text-[var(--text-soft)]">Aparece pequena no painel, logo abaixo da data.</span>
          </label>
        )}

        {variant === 'settings' && (
          <label className="block sm:col-span-2">
            <span className="label">Nome do seu espaço</span>
            <input
              className="input" maxLength={40} placeholder="Central de Rotina"
              value={workspace} onChange={(e) => saveWorkspaceDebounced(e.target.value)}
            />
            <span className="mt-1 block text-[11px] text-[var(--text-soft)]">
              Troca o nome na barra lateral e no título da aba. Em branco volta a “Central de Rotina”.
            </span>
          </label>
        )}

        <div className={cn(variant === 'settings' && 'sm:col-span-2')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="label !mb-0">Seu avatar</span>
            <button type="button" className="btn-ghost !min-h-8 px-2 text-xs" onClick={() => setAvatarOpen(true)}>
              Usar foto
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Escolher avatar">
            {AVATAR_KEYS.map((key) => {
              const Icon = AVATAR_ICONS[key];
              const active = identity.avatar === key;
              return (
                <button
                  key={key} type="button"
                  onClick={() => void changeAvatar(key)}
                  aria-pressed={active}
                  aria-label={`Avatar ${AVATAR_LABEL[key]}`}
                  title={AVATAR_LABEL[key]}
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-[11px] border transition',
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] ring-2 ring-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--bg-muted)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)]',
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </div>

        <div className={cn(variant === 'settings' && '')}>
          <span className="label">Tom da saudação</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tom da saudação">
            {GREETING_TONES.map((tone) => (
              <button
                key={tone.value} type="button"
                onClick={() => void changeTone(tone.value)}
                aria-pressed={identity.tone === tone.value}
                className={cn('chip !min-h-8 !px-3 !text-xs', identity.tone === tone.value && 'chip-active')}
              >
                {tone.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-[var(--text-soft)]">Exemplo agora: “{preview}”.</p>
        </div>

        {variant === 'settings' && (
        <div>
          <span className="label">Fundo</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Fundo do app">
            {BACKGROUNDS.map((option) => (
              <button
                key={option.value} type="button"
                onClick={() => void changeBackground(option.value)}
                aria-pressed={identity.background === option.value}
                title={option.description}
                className={cn('chip !min-h-8 !px-3 !text-xs', identity.background === option.value && 'chip-active')}
              >
                {option.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-[var(--text-soft)]">Vale para o app inteiro, claro e escuro.</p>
        </div>
        )}

        {variant === 'settings' && (
        <div>
          <span className="label">Estilo visual</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Estilo visual">
            {UI_STYLES.map((option) => (
              <button
                key={option.value} type="button"
                onClick={() => void changeStyle(option.value)}
                aria-pressed={identity.style === option.value}
                title={option.description}
                className={cn('chip !min-h-8 !px-3 !text-xs', identity.style === option.value && 'chip-active')}
              >
                {option.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-[var(--text-soft)]">“Papel” usa uma sombra suave no topo; “Liso” deixa o fundo uniforme; “Grade” lembra papel quadriculado.</p>
        </div>
        )}

        {variant === 'settings' && (
        <div>
          <span className="label">Densidade</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Densidade da interface">
            {DENSITIES.map((option) => (
              <button
                key={option.value} type="button"
                onClick={() => void changeDensity(option.value)}
                aria-pressed={identity.density === option.value}
                title={option.description}
                className={cn('chip !min-h-8 !px-3 !text-xs', identity.density === option.value && 'chip-active')}
              >
                {option.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-[var(--text-soft)]">“Compacta” reduz o espaço entre cartões em telas pequenas.</p>
        </div>
        )}

        {variant === 'settings' && (
          <label className="block sm:col-span-2">
            <span className="label">Nome do assistente (opcional)</span>
            <input
              className="input" maxLength={24} placeholder="Assistente"
              value={assistantName} onChange={(e) => saveAssistantDebounced(e.target.value)}
            />
            <span className="mt-1 block text-[11px] text-[var(--text-soft)]">
              Do seu jeito: “Aurora”, “Bia”, “Copiloto”. Aparece no chat e nas dicas.
            </span>
          </label>
        )}
      </div>

      {busy && (
        <p className="flex items-center gap-1.5 border-t border-[var(--border)] px-5 py-2 text-[11px] text-[var(--text-muted)]">
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> salvando…
        </p>
      )}
      <AvatarPicker open={avatarOpen} onClose={() => setAvatarOpen(false)} />
    </section>
  );
}
