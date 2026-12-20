import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookMarked, ChevronRight, CircleHelp, Database, Moon, Palette, Plug, Settings, SlidersHorizontal, Sun, UserRound,
} from 'lucide-react';
import { Modal } from '@/components/ui';
import { AvatarMark } from '@/components/AvatarMark';
import { useSettingsStore } from '@/stores/settingsStore';
import { useAppStore } from '@/stores/appStore';
import { parseIdentity } from '@/services/identity';
import { cn } from '@/utils/date';

const LINKS = [
  { to: '/meu-espaco', label: 'Meu Espaço', hint: 'Perfil, metas e atalhos', icon: UserRound },
  { to: '/temas', label: 'Temas', hint: 'Galeria e editor visual', icon: Palette },
  { to: '/personalizar', label: 'Personalizar', hint: 'Aparência, painel, perfis e assistente', icon: SlidersHorizontal },
  { to: '/configuracoes', label: 'Configurações', hint: 'Preferências e backup', icon: Settings },
  { to: '/biblioteca', label: 'Biblioteca', hint: 'PDFs, links e arquivos', icon: BookMarked },
  { to: '/integracoes', label: 'Integrações', hint: 'Embeds, APIs e importação', icon: Plug },
  { to: '/dados', label: 'Dados & IA', hint: 'Exportar, importar e backup', icon: Database },
  { to: '/ajuda', label: 'Ajuda', hint: 'Como usar cada módulo', icon: CircleHelp },
];

/**
 * Acesso rápido do celular ao seu espaço.
 *
 * Antes, Temas e Personalizar só existiam no menu lateral (que é escondido no
 * celular) — dava para chegar digitando a URL, mas não pela interface. Este
 * botão de avatar no topo abre uma folha com o que é "seu": perfil, temas,
 * personalização e configurações.
 */
export function MobilePersonalizationMenu() {
  const [open, setOpen] = useState(false);
  const values = useSettingsStore((s) => s.values);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const identity = parseIdentity(values);
  const name = values.profile_nickname || identity.name.split(/\s+/)[0] || 'Seu espaço';

  const changeTheme = async (value: 'dark' | 'light' | 'system') => {
    setTheme(value);
    await setSetting('theme', value);
  };

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-10 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-elev)] pl-1 pr-2 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text)]"
        aria-label="Abrir seu espaço: perfil, temas e personalização"
        aria-haspopup="dialog"
        title="Seu espaço"
      >
        <AvatarMark value={identity.avatar} size={30} />
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Seu espaço" description="Perfil, temas e personalização — tudo salvo neste aparelho.">
        <div className="space-y-3">
          <Link
            to="/meu-espaco"
            onClick={() => setOpen(false)}
            className="flex items-center gap-3 rounded-[14px] border border-[color-mix(in_srgb,var(--accent)_26%,var(--border))] bg-[var(--accent-soft)] px-3 py-3"
          >
            <AvatarMark value={identity.avatar} size={40} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{name}</span>
              <span className="block truncate text-[11.5px] text-[var(--text-muted)]">Abrir Meu Espaço</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          </Link>

          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">Tema</p>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Tema do aplicativo">
              {[
                { value: 'dark' as const, label: 'Escuro', icon: Moon },
                { value: 'light' as const, label: 'Claro', icon: Sun },
                { value: 'system' as const, label: 'Sistema', icon: Settings },
              ].map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => void changeTheme(option.value)}
                  aria-pressed={theme === option.value}
                  className={cn(
                    'flex min-h-11 flex-col items-center justify-center gap-1 rounded-[12px] border text-[11px] font-medium transition-colors',
                    theme === option.value
                      ? 'border-[var(--accent)] bg-[var(--accent-muted)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-muted)]',
                  )}
                >
                  <option.icon className="h-4 w-4" aria-hidden="true" />
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">Personalizar</p>
            <div className="space-y-1.5">
              {LINKS.slice(1).map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2.5 transition-colors hover:border-[var(--border-strong)]"
                >
                  <item.icon className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium">{item.label}</span>
                    <span className="block truncate text-[11px] text-[var(--text-muted)]">{item.hint}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-soft)]" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </div>

          <p className="text-center text-[10.5px] text-[var(--text-soft)]">
            Dica: a busca (Ctrl+K) também abre temas, personalização e Meu Espaço.
          </p>
        </div>
      </Modal>
    </div>
  );
}
