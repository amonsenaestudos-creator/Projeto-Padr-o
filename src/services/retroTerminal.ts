import { mascotGreeting } from './season';

/**
 * Terminal retrô do ORBE (easter egg). O motor é puro e recebe os dados reais
 * já carregados; nenhum comando altera tarefas, notas ou finanças. Os únicos
 * efeitos possíveis são navegar, alternar tema, alternar modo foco e registrar
 * o segredo local da sala 1400.
 */

export interface TerminalTask { title: string; status: string; dueDate: string | null; priority?: string }
export interface TerminalNote { title: string; content: string; tags: string[] }
export interface TerminalEvent { title: string; startDate: string; startTime: string | null }
export interface TerminalLibraryItem { title: string; kind: string }

export interface TerminalData {
  today: string;
  now: Date;
  userName?: string;
  tasks: TerminalTask[];
  notes: TerminalNote[];
  events: TerminalEvent[];
  library: TerminalLibraryItem[];
  linksCount: number;
}

export interface TerminalContext {
  data: TerminalData;
  navigate: (path: string) => void;
  toggleTheme: () => void;
  toggleFocus: () => void;
  /** Marca o segredo como encontrado e devolve true se foi a primeira vez. */
  discover1400: () => boolean;
  alreadyFound1400: boolean;
}

export interface TerminalResult {
  lines: string[];
  clear?: boolean;
  close?: boolean;
}

const ROUTES: Record<string, { path: string; label: string }> = {
  inicio: { path: '/', label: 'Meu Dia' },
  hoje: { path: '/', label: 'Meu Dia' },
  tarefas: { path: '/tarefas', label: 'Tarefas' },
  agenda: { path: '/agenda', label: 'Agenda' },
  anotacoes: { path: '/anotacoes', label: 'Anotações' },
  notas: { path: '/anotacoes', label: 'Anotações' },
  conexoes: { path: '/anotacoes?view=connections', label: 'Mapa de conexões' },
  biblioteca: { path: '/biblioteca', label: 'Biblioteca' },
  projetos: { path: '/projetos', label: 'Projetos' },
  trabalhos: { path: '/trabalhos', label: 'Trabalhos' },
  habitos: { path: '/habitos', label: 'Hábitos' },
  financas: { path: '/financas', label: 'Finanças' },
  dados: { path: '/dados', label: 'Dados & IA' },
  creditos: { path: '/creditos', label: 'Créditos' },
  ajuda: { path: '/ajuda', label: 'Central de ajuda' },
  temas: { path: '/temas', label: 'Temas' },
};

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function brDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return d && m && y ? `${d}/${m}/${y}` : iso;
}

const HELP_LINES = [
  'Comandos disponíveis:',
  '  hoje            resumo real do dia (tarefas e compromissos)',
  '  tarefas         contagem e próximas pendências',
  '  notas           suas anotações recentes',
  '  agenda          próximos compromissos registrados',
  '  buscar <termo>  procura em tarefas, notas, agenda e Biblioteca',
  '  ir <lugar>      abre um módulo (ex.: ir anotacoes, ir conexoes, ir biblioteca)',
  '  tema | foco     alterna o tema ou o modo foco',
  '  mascote         a estação do ano fala com você',
  '  data | orbe     hora local ou a marca do app',
  '  limpar | sair   limpa a tela ou fecha o terminal',
];

export function terminalWelcome(data: TerminalData): string[] {
  const who = data.userName ? `, ${data.userName}` : '';
  return [
    'ORBE // terminal retrô v1.0',
    `Olá${who}. Este terminal lê os dados reais deste aparelho e não altera nada.`,
    'Digite "ajuda" para ver os comandos. Dica: "hoje" é um bom começo.',
  ];
}

/** Executa um comando. Devolve linhas para a tela e, opcionalmente, limpar/fechar. */
export function executeTerminalCommand(raw: string, ctx: TerminalContext): TerminalResult {
  const input = raw.trim();
  if (!input) return { lines: [] };
  const [first = '', ...restParts] = input.split(/\s+/);
  const command = normalize(first);
  const argument = restParts.join(' ').trim();
  const arg = normalize(argument);
  const { data } = ctx;

  switch (command) {
    case 'ajuda':
    case 'help':
    case '?':
      return { lines: HELP_LINES };

    case 'limpar':
    case 'clear':
    case 'cls':
      return { lines: [], clear: true };

    case 'sair':
    case 'exit':
    case 'fechar':
    case 'quit':
      return { lines: ['Até logo. O ORBE continua aqui.'], close: true };

    case 'eco':
    case 'echo':
      return { lines: [argument || ''] };

    case 'data':
    case 'hora':
      return {
        lines: [
          `Hoje é ${brDate(data.today)} · ${data.now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} (hora local).`,
        ],
      };

    case 'orbe':
      return {
        lines: [
          '   ██████╗ ██████╗ ██████╗ ███████╗',
          '  ██╔═══██╗██╔══██╗██╔══██╗██╔════╝',
          '  ██║   ██║██████╔╝██████╔╝█████╗  ',
          '  ██║   ██║██╔══██╗██╔══██╗██╔══╝  ',
          '  ╚██████╔╝██║  ██║██████╔╝███████╗',
          '   ╚═════╝ ╚═╝  ╚═╝╚═════╝ ╚══════╝',
          '  Sua vida, conectada. — tudo fica neste aparelho.',
        ],
      };

    case 'hoje': {
      const pending = data.tasks.filter((task) => task.status !== 'completed' && task.status !== 'cancelled');
      const due = pending.filter((task) => task.dueDate && task.dueDate <= data.today);
      const todays = data.events
        .filter((event) => event.startDate === data.today)
        .sort((a, b) => (a.startTime ?? '99').localeCompare(b.startTime ?? '99'));
      const lines = [`Resumo de ${brDate(data.today)}:`];
      lines.push(`  Tarefas para hoje ou atrasadas: ${due.length}${due.length ? '' : ' — nada vencido por aqui.'}`);
      for (const task of due.slice(0, 5)) {
        const mark = task.dueDate && task.dueDate < data.today ? '[atrasada] ' : '';
        lines.push(`   · ${mark}${task.title}${task.dueDate ? ` (${brDate(task.dueDate)})` : ''}`);
      }
      lines.push(`  Compromissos de hoje: ${todays.length}${todays.length ? '' : ' — dia livre na agenda.'}`);
      for (const event of todays.slice(0, 5)) {
        lines.push(`   · ${event.startTime ? `${event.startTime.slice(0, 5)} ` : ''}${event.title}`);
      }
      return { lines };
    }

    case 'tarefas':
    case 'tarefa': {
      const pending = data.tasks.filter((task) => task.status !== 'completed' && task.status !== 'cancelled');
      const done = data.tasks.filter((task) => task.status === 'completed');
      const lines = [`Você tem ${data.tasks.length} tarefa${data.tasks.length === 1 ? '' : 's'}: ${pending.length} pendente${pending.length === 1 ? '' : 's'} e ${done.length} concluída${done.length === 1 ? '' : 's'}.`];
      if (pending.length === 0) lines.push('Nenhuma pendência registrada. Aproveite o espaço livre.');
      else {
        lines.push('Próximas pendências:');
        for (const task of pending
          .slice()
          .sort((a, b) => (a.dueDate ?? '9999-99-99').localeCompare(b.dueDate ?? '9999-99-99'))
          .slice(0, 6)) {
          lines.push(`  · ${task.title}${task.dueDate ? ` — ${brDate(task.dueDate)}` : ' — sem prazo'}`);
        }
      }
      return { lines };
    }

    case 'notas':
    case 'anotacoes': {
      const recent = data.notes.slice().sort((a, b) => 0).slice(0, 6);
      const lines = [`${data.notes.length} anotação${data.notes.length === 1 ? '' : 'ões'} no segundo cérebro · ${data.library.length} item${data.library.length === 1 ? '' : 's'} na Biblioteca · ${data.linksCount} vínculo${data.linksCount === 1 ? '' : 's'}.`];
      if (recent.length === 0) lines.push('Nenhuma anotação ainda. Experimente "ir anotacoes".');
      else {
        lines.push('Anotações:');
        for (const note of recent) {
          const tags = note.tags.length ? ` [${note.tags.slice(0, 3).map((tag) => `#${tag}`).join(' ')}]` : '';
          lines.push(`  · ${note.title}${tags}`);
        }
      }
      return { lines };
    }

    case 'agenda': {
      const upcoming = data.events
        .filter((event) => event.startDate >= data.today)
        .sort((a, b) => `${a.startDate} ${a.startTime ?? ''}`.localeCompare(`${b.startDate} ${b.startTime ?? ''}`));
      if (upcoming.length === 0) return { lines: ['Nenhum compromisso futuro registrado na agenda.'] };
      const lines = ['Próximos compromissos:'];
      for (const event of upcoming.slice(0, 6)) {
        lines.push(`  · ${brDate(event.startDate)}${event.startTime ? ` ${event.startTime.slice(0, 5)}` : ''} — ${event.title}`);
      }
      return { lines };
    }

    case 'buscar':
    case 'procurar':
    case 'search': {
      if (!arg) return { lines: ['Uso: buscar <termo>. Ex.: buscar biologia'] };
      const needle = arg;
      const hits: string[] = [];
      for (const task of data.tasks.filter((item) => normalize(item.title).includes(needle)).slice(0, 4)) {
        hits.push(`  [tarefa] ${task.title}`);
      }
      for (const note of data.notes.filter((item) => normalize(`${item.title} ${item.content} ${item.tags.join(' ')}`).includes(needle)).slice(0, 4)) {
        hits.push(`  [anotação] ${note.title}`);
      }
      for (const event of data.events.filter((item) => normalize(item.title).includes(needle)).slice(0, 3)) {
        hits.push(`  [agenda] ${brDate(event.startDate)} — ${event.title}`);
      }
      for (const item of data.library.filter((entry) => normalize(entry.title).includes(needle)).slice(0, 4)) {
        hits.push(`  [biblioteca] ${item.title}`);
      }
      if (hits.length === 0) return { lines: [`Nada encontrado para “${argument}” em tarefas, notas, agenda ou Biblioteca.`] };
      return { lines: [`Resultados para “${argument}” (${hits.length}):`, ...hits] };
    }

    case 'ir':
    case 'abrir':
    case 'open':
    case 'go': {
      const route = ROUTES[arg.replace(/\s+/g, '')];
      if (!route) return { lines: [`Lugar desconhecido: “${argument || '?'}”. Tente: ${Object.keys(ROUTES).slice(0, 10).join(', ')}.`] };
      ctx.navigate(route.path);
      return { lines: [`Abrindo ${route.label}…`], close: true };
    }

    case 'tema':
    case 'theme':
      ctx.toggleTheme();
      return { lines: ['Tema alternado.'] };

    case 'foco':
    case 'focus':
      ctx.toggleFocus();
      return { lines: ['Modo foco alternado.'] };

    case 'mascote':
    case 'estacao': {
      const { season, message } = mascotGreeting(data.now, data.userName);
      return { lines: [`Mascote do ORBE · ${season.label}`, `  ${message}`] };
    }

    case '1400': {
      const first = ctx.discover1400();
      return {
        lines: [
          'SALA 1400 — você achou o número que virou lenda por aqui.',
          first ? 'Segredo registrado neste aparelho. Nada foi enviado a lugar nenhum.' : 'Você já conhecia esta sala. Ela continua guardada.',
          'Continue no seu ritmo: organização também pode ter um pouco de graça.',
        ],
      };
    }

    default:
      return { lines: [`Comando não encontrado: “${first}”. Digite "ajuda" para ver a lista.`] };
  }
}

const FOUND_1400_KEY = 'orbe_easter_1400';

/** O segredo da sala 1400 fica só neste aparelho, no localStorage. */
export function hasFound1400(): boolean {
  try { return localStorage.getItem(FOUND_1400_KEY) === '1'; } catch { return false; }
}

/** Marca o segredo como encontrado; devolve true apenas na primeira vez. */
export function markFound1400(): boolean {
  try {
    if (localStorage.getItem(FOUND_1400_KEY) === '1') return false;
    localStorage.setItem(FOUND_1400_KEY, '1');
    window.dispatchEvent(new CustomEvent('orbe:secret'));
    return true;
  } catch {
    return false;
  }
}

/** Sugestão de autocompletar simples para o terminal (Tab). */
export function completeTerminalCommand(prefix: string): string | null {
  const commands = ['ajuda', 'hoje', 'tarefas', 'notas', 'agenda', 'buscar', 'ir', 'tema', 'foco', 'mascote', 'data', 'orbe', 'limpar', 'sair', '1400'];
  const term = normalize(prefix);
  if (!term) return null;
  const matches = commands.filter((command) => command.startsWith(term));
  return matches.length === 1 ? matches[0]! : null;
}
