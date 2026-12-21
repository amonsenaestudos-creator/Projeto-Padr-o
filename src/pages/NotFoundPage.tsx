import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, CalendarDays, CircleHelp, Compass, FileText, Home, ListChecks, Search, Sparkles, Wallet } from 'lucide-react';
import { BrandMark } from '@/components/ui';

const SHORTCUTS = [
  { to: '/', label: 'Meu dia', icon: Home },
  { to: '/tarefas', label: 'Tarefas', icon: ListChecks },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/anotacoes', label: 'Anotações', icon: FileText },
  { to: '/financas', label: 'Finanças', icon: Wallet },
  { to: '/ajuda', label: 'Ajuda', icon: CircleHelp },
];

/**
 * Tela 404 do ORBE: o endereço não existe (ou mudou de lugar), mas o app
 * continua inteiro — com rotas de volta, busca global e o assistente a um clique.
 */
export function NotFoundPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const tried = `${location.pathname}${location.search}`;

  return (
    <div className="not-found">
      <div className="not-found-card">
        <div className="not-found-art" aria-hidden="true">
          <svg viewBox="0 0 260 150" className="not-found-svg" role="presentation">
            <circle cx="130" cy="78" r="58" className="not-found-orbit" />
            <circle cx="130" cy="78" r="30" className="not-found-orbit not-found-orbit-inner" />
            <line x1="44" y1="128" x2="88" y2="98" className="not-found-link" />
            <line x1="172" y1="94" x2="214" y2="66" className="not-found-link" strokeDasharray="4 6" />
            <circle cx="130" cy="78" r="9" className="not-found-core" />
            <circle cx="88" cy="98" r="6" className="not-found-node" />
            <circle cx="172" cy="94" r="6" className="not-found-node" />
            <circle cx="214" cy="66" r="4.5" className="not-found-node not-found-node-lost" />
            <circle cx="44" cy="128" r="4.5" className="not-found-node not-found-node-lost" />
          </svg>
          <span className="not-found-code">404</span>
        </div>

        <p className="section-title text-center">Fora do mapa</p>
        <h1 className="not-found-title">Essa página saiu do ORBE.</h1>
        <p className="not-found-text">
          O endereço <code className="md-inline-code break-all">{tried}</code> não existe ou mudou de lugar.
          Seus dados continuam salvos neste aparelho — nada foi perdido.
        </p>

        <div className="not-found-actions">
          <Link to="/" className="btn-primary !min-h-10 text-sm">
            <Home className="h-4 w-4" aria-hidden="true" /> Voltar ao início
          </Link>
          <button type="button" className="btn-secondary !min-h-10 text-sm" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Página anterior
          </button>
          <button
            type="button"
            className="btn-secondary !min-h-10 text-sm"
            onClick={() => window.dispatchEvent(new CustomEvent('search:open'))}
          >
            <Search className="h-4 w-4" aria-hidden="true" /> Buscar no app
          </button>
          <button
            type="button"
            className="btn-secondary !min-h-10 text-sm"
            onClick={() => window.dispatchEvent(new CustomEvent('assistant:open'))}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" /> Perguntar ao ORBE
          </button>
        </div>

        <nav aria-label="Atalhos para áreas do app" className="not-found-shortcuts">
          {SHORTCUTS.map((item) => (
            <Link key={item.to} to={item.to} className="not-found-shortcut">
              <item.icon className="h-4 w-4" aria-hidden="true" />
              {item.label}
            </Link>
          ))}
        </nav>

        <p className="not-found-hint">
          <Compass className="h-3.5 w-3.5" aria-hidden="true" />
          No computador: <kbd>Ctrl</kbd>+<kbd>K</kbd> abre a paleta e o assistente; <kbd>?</kbd> mostra os atalhos.
        </p>
        <div className="flex items-center justify-center gap-2 pt-1 text-[11px] text-[var(--text-soft)]">
          <BrandMark size="sm" />
          <span>ORBE · Sua vida, conectada.</span>
        </div>
      </div>
    </div>
  );
}
