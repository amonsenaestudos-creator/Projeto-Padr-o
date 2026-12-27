import {
  AlarmClock, BarChart3, BookHeart, BookOpen, BriefcaseBusiness, CalendarClock, CalendarDays, CalendarRange, ClipboardCheck,
  BookMarked, BookOpenCheck, CircleHelp, Code2, Database, Dumbbell, FileText, FolderKanban, Gamepad2, HeartPulse, History, Home, Inbox, Joystick, ListChecks, Music2, Network, Palette, Plug, Scissors,
  Award, Settings, SlidersHorizontal, UserRound, Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/**
 * Fonte única da navegação: o menu, a paleta de comandos e os testes usam esta
 * lista, para não existirem dois mapas de páginas diferentes.
 */
export const MENU_SECTIONS = ['Dia a dia', 'Vida', 'Estudos', 'Captura', 'Sistema', 'Seu espaço'] as const;

export interface MenuItem {
  to: string;
  title: string;
  description: string;
  icon: LucideIcon;
  section: (typeof MENU_SECTIONS)[number];
}

export const MENU_ITEMS: MenuItem[] = [
  { to: '/', title: 'Meu dia', description: 'Painel com foco atual, atenção e visão do dia.', icon: Home, section: 'Dia a dia' },
  { to: '/tarefas', title: 'Tarefas', description: 'Pendências, prazos, prioridades e subtarefas.', icon: ListChecks, section: 'Dia a dia' },
  { to: '/agenda', title: 'Agenda', description: 'Aulas, provas, compromissos e eventos.', icon: CalendarDays, section: 'Dia a dia' },
  { to: '/planejamento', title: 'Planejamento', description: 'Rotinas por dia da semana, carga e plano do dia.', icon: CalendarRange, section: 'Dia a dia' },
  { to: '/bloqueios', title: 'Bloqueios fixos', description: 'Aulas, ônibus, igreja, descanso e indisponibilidade.', icon: CalendarClock, section: 'Dia a dia' },

  { to: '/habitos', title: 'Hábitos', description: 'Consistência diária sem pressão.', icon: HeartPulse, section: 'Vida' },
  { to: '/treinos', title: 'Treinos', description: 'Fichas de exercícios e sessões registradas.', icon: Dumbbell, section: 'Vida' },
  { to: '/diario', title: 'Diário', description: 'Como foi o dia, humor e energia.', icon: BookHeart, section: 'Vida' },
  { to: '/financas', title: 'Finanças', description: 'Receitas, gastos, orçamento e metas.', icon: Wallet, section: 'Vida' },
  { to: '/desenvolvimento', title: 'Desenvolvimento', description: 'Trilhas de aprendizado, habilidades e horas de estudo.', icon: Code2, section: 'Vida' },
  { to: '/lazer', title: 'Lazer', description: 'Jogos, filmes, lugares e o que fazer quando estiver livre.', icon: Gamepad2, section: 'Vida' },
  { to: '/jogos', title: 'Jogos', description: 'Memória, reflexo e cálculo em partidas de dois minutos.', icon: Joystick, section: 'Vida' },
  { to: '/musica', title: 'Música', description: 'Playlists por contexto com links; o som abre no player oficial.', icon: Music2, section: 'Vida' },
  { to: '/biblioteca', title: 'Biblioteca', description: 'PDFs, imagens, links e anotações com pastas, etiquetas e vínculos.', icon: BookMarked, section: 'Vida' },
  { to: '/projetos', title: 'Projetos', description: 'Objetivos com etapas, prazos e tarefas ligadas.', icon: FolderKanban, section: 'Vida' },
  { to: '/autocuidado', title: 'Autocuidado', description: 'Glow Up, guarda-roupa, looks, avaliação física e compras.', icon: Scissors, section: 'Vida' },

  { to: '/estudos', title: 'Estudos', description: 'Disciplinas, notas por unidade (SUAP) e frequência.', icon: BookOpen, section: 'Estudos' },
  { to: '/flashcards', title: 'Flashcards', description: 'Cartões com repetição espaçada, revisão do dia e histórico.', icon: BookOpenCheck, section: 'Estudos' },
  { to: '/trabalhos', title: 'Trabalhos', description: 'Entregas, etapas e prazos acadêmicos.', icon: BriefcaseBusiness, section: 'Estudos' },

  { to: '/caixa', title: 'Caixa de entrada', description: 'Capture ideias e organize depois.', icon: Inbox, section: 'Captura' },
  { to: '/anotacoes', title: 'Anotações', description: 'Ideias, resumos e registros rápidos.', icon: FileText, section: 'Captura' },
  { to: '/mapas', title: 'Mapas mentais', description: 'Ideias em nós e fios, com vínculo para notas, tarefas e projetos.', icon: Network, section: 'Captura' },
  { to: '/revisao', title: 'Revisão', description: 'Fechamento do dia e planejamento da semana.', icon: ClipboardCheck, section: 'Captura' },

  { to: '/relatorios', title: 'Relatórios', description: 'Leitura clara do seu progresso em 7, 30 ou 90 dias.', icon: BarChart3, section: 'Sistema' },
  { to: '/historico', title: 'Histórico', description: 'Ações importantes e mudanças registradas.', icon: History, section: 'Sistema' },
  { to: '/alarmes', title: 'Alarmes', description: 'Alarmes nativos do Android.', icon: AlarmClock, section: 'Sistema' },
  { to: '/dados', title: 'Dados & IA', description: 'Exportar, importar do ChatGPT e backup completo.', icon: Database, section: 'Sistema' },
  { to: '/integracoes', title: 'Integrações', description: 'Embeds oficiais, APIs públicas e importação de arquivos, sem OAuth fingido.', icon: Plug, section: 'Sistema' },
  { to: '/meu-espaco', title: 'Meu Espaço', description: 'Seu perfil, metas, atalhos, estatísticas e a barra do celular.', icon: UserRound, section: 'Seu espaço' },
  { to: '/configuracoes', title: 'Configurações', description: 'Tema, preferências e backup local.', icon: Settings, section: 'Seu espaço' },
  { to: '/ajuda', title: 'Ajuda', description: 'Como usar cada módulo, perguntas frequentes e glossário.', icon: CircleHelp, section: 'Seu espaço' },
  { to: '/temas', title: 'Temas', description: 'Galeria de temas, favoritos e editor visual.', icon: Palette, section: 'Seu espaço' },
  { to: '/personalizar', title: 'Personalizar', description: 'Aparência, painéis, perfis, assistente e notificações.', icon: SlidersHorizontal, section: 'Seu espaço' },
  { to: '/creditos', title: 'Créditos', description: 'Sobre o app, tecnologias e conquistas discretas.', icon: Award, section: 'Seu espaço' },
];

