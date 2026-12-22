/**
 * Conteúdo da Central de Ajuda.
 *
 * É texto local (sem rede) sobre o que o app realmente faz. Quando algo depende
 * de permissão, aparelho ou integração, o texto diz isso com todas as letras.
 */

export interface HelpTopic {
  id: string;
  title: string;
  route: string;
  routes?: string[];
  summary: string;
  bullets: string[];
  keywords: string[];
}

export interface HelpFaq { question: string; answer: string }
export interface HelpGlossary { term: string; definition: string }

export const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'inicio', title: 'Meu dia (painel)', route: '/', summary: 'O painel reúne o que importa agora: atenção, foco, hábitos, agenda e prazos, na ordem que você escolher.',
    bullets: [
      '“O que pede atenção” mostra atrasos, conflitos, prazos e hábitos negligenciados com dados reais, sem inventar urgência.',
      'O “Próximo passo” fica logo abaixo do cabeçalho, com o motivo e o atalho para agir.',
      '“Continuar de onde parou” e “Próximos 7 dias” mostram só o que existe de verdade.',
      'A prioridade de agora tem botões para concluir ou adiar sem sair do painel.',
      'Em “Personalizar painel” você oculta, mostra e reordena as seções (salvo em `dash_layout`).',
      'A captura rápida do painel também classifica a frase; use o botão + ou a tecla N em qualquer tela.',
    ],
    keywords: ['painel', 'inicio', 'dashboard', 'hoje', 'foco', 'widgets', 'organizar tela'],
  },
  {
    id: 'tarefas', title: 'Tarefas', route: '/tarefas', summary: 'Tudo que precisa ser feito, com prazo, prioridade, duração estimada e recorrência.',
    bullets: [
      'Escreva com data e hora (“estudar amanhã às 15h por 40 min”) e o app separa título, prazo e duração.',
      'Subtarefas, recorrência e conclusão automática de recorrentes atrasadas (Configurações).',
      'Tarefas apagadas vão para “Exclusões recentes” e podem ser restauradas.',
      'Filtro por atrasadas, hoje, próximas e concluídas; busca por texto.',
    ],
    keywords: ['tarefa', 'prazo', 'subtarefa', 'recorrencia', 'prioridade', 'concluir', 'adiar'],
  },
  {
    id: 'agenda', title: 'Agenda', route: '/agenda', summary: 'Compromissos com data, hora e local, nas visões dia e semana.',
    bullets: [
      'Crie aulas, provas, consultas e treinos; o tipo muda o marcador visual.',
      'Bloqueios fixos (aulas, ônibus, igreja) ficam separados para o planejador respeitar.',
      'Eventos apagados também podem ser restaurados em Exclusões recentes.',
    ],
    keywords: ['agenda', 'evento', 'compromisso', 'aula', 'prova', 'semana', 'calendario'],
  },
  {
    id: 'caixa', title: 'Caixa de entrada universal', route: '/caixa', summary: 'Um lugar para guardar qualquer coisa e organizar depois, sem virar tarefa na hora.',
    bullets: [
      'Escreva a frase; a classificação sugere tarefa, compromisso, anotação, lazer, hábito ou finanças.',
      'Converta em tarefa, compromisso de hoje, anotação ou projeto com um toque.',
      'Itens processados e arquivados continuam visíveis para consulta.',
    ],
    keywords: ['caixa', 'inbox', 'captura', 'ideia', 'guardar', 'triagem'],
  },
  {
    id: 'habitos', title: 'Hábitos e treinos', route: '/habitos', summary: 'Repetições saudáveis com consistência justa: o dia só conta depois de marcado.',
    bullets: [
      'Frequência diária ou semanal, com marcação em um toque no painel.',
      'Sequência e consistência de 30 dias calculadas sem punir dias anteriores à criação.',
      'Treinos têm exercícios, sessões e progressão de carga sem inventar números.',
    ],
    keywords: ['habito', 'rotina', 'sequencia', 'treino', 'academia', 'carga'],
  },
  {
    id: 'estudos', title: 'Estudos', route: '/estudos', summary: 'Disciplinas, avaliações, notas por unidade, média, frequência e situação.',
    bullets: [
      'Notas de 0 a 10, inclusive “não avaliada”, respeitando a regra de média da disciplina.',
      'Períodos acadêmicos separam semestre/ano sem apagar o anterior.',
      'Materiais da disciplina guardam textos e links de apoio.',
      'O app não inventa nota nem frequência: só calcula o que você registra.',
    ],
    keywords: ['estudo', 'disciplina', 'nota', 'media', 'frequencia', 'prova', 'suap', 'periodo'],
  },
  {
    id: 'flashcards', title: 'Flashcards e repetição espaçada', route: '/flashcards',
    summary: 'Cartões de pergunta e resposta com revisão agendada por um algoritmo SM-2 simplificado e explicado.',
    bullets: [
      'Cada resposta (“de novo”, “difícil”, “bom”, “fácil”) recalcula a facilidade, o intervalo e a próxima data.',
      'A revisão do dia mostra só cartões vencidos; nada é marcado como aprendido automaticamente.',
      '“Reiniciar” apaga o agendamento, não o conteúdo nem o histórico de revisões.',
      'Cartões e revisões entram no backup completo.',
    ],
    keywords: ['flashcard', 'cartao', 'repeticao', 'espacada', 'sm2', 'memoria', 'revisao', 'estudo'],
  },
  {
    id: 'trabalhos', title: 'Trabalhos', route: '/trabalhos', summary: 'Entregas com prazo, prioridade, etapas e progresso.',
    bullets: ['Etapas marcam o andamento real.', 'Prazos próximos aparecem no painel e nos avisos.'],
    keywords: ['trabalho', 'entrega', 'prazo', 'etapa', 'tcc'],
  },
  {
    id: 'projetos', title: 'Projetos', route: '/projetos', summary: 'Objetivos maiores com etapas, prazo, notas e tarefas vinculadas.',
    bullets: ['Visão lista ou quadro por situação.', 'Tarefas do projeto não são duplicadas: ficam vinculadas.', 'Projetos parados aparecem na revisão.'],
    keywords: ['projeto', 'kanban', 'objetivo', 'etapa'],
  },
  {
    id: 'financas', title: 'Finanças', route: '/financas', summary: 'Receitas e gastos manuais, orçamento por categoria e metas com aportes.',
    bullets: ['Alerta em 80% e 100% do orçamento.', 'Câmbio informativo opcional, sem alterar lançamentos.', 'Nada é sincronizado com banco: os valores são os que você digita.'],
    keywords: ['financa', 'dinheiro', 'gasto', 'orcamento', 'meta', 'saldo'],
  },
  {
    id: 'musica', title: 'Música', route: '/musica', summary: 'Playlists por contexto com links; o som abre no player oficial.',
    bullets: ['YouTube, Spotify, Deezer, SoundCloud e Apple têm player embutido.', 'Nada é baixado e nada contorna DRM.', 'Sem internet a lista aparece, mas o som não toca.'],
    keywords: ['musica', 'playlist', 'spotify', 'youtube', 'player'],
  },
  {
    id: 'lazer', title: 'Lazer', route: '/lazer', summary: 'Ideias para o tempo livre, com filtro e sorteio.',
    bullets: [
      'Jogos, filmes, séries, livros, lugares e atividades.',
      'Busca opcional de livros na Open Library.',
      'Os jogos rápidos de memória, reflexo e cálculo ficam em Jogos, no mesmo menu.',
    ],
    keywords: ['lazer', 'filme', 'livro', 'jogo', 'descanso'],
  },
  {
    id: 'jogos', title: 'Jogos', route: '/jogos', summary: 'Memória, reflexo e cálculo em partidas curtas, com recordes no aparelho.',
    bullets: [
      'Seis jogos: memória, reflexo, cálculo, sequência de padrão, forca e anagrama.',
      'Tudo roda sem internet, sem conta e sem placar online.',
      'Os recordes ficam na preferência game_records e entram no backup JSON.',
      'Reflexo e memória variam com sono, café e cansaço: use como pausa, não como prova de nada.',
    ],
    keywords: ['jogo', 'pausa', 'memoria', 'reflexo', 'calculo', 'descanso', 'descansar'],
  },
  {
    id: 'notas', title: 'Anotações e segundo cérebro', route: '/anotacoes',
    summary: 'Notas em Markdown com [[wikilinks]], backlinks, tags, relações com o resto do app e mapa de conexões.',
    bullets: [
      'No computador (a partir de 1024px) o módulo vira mesa de trabalho: explorador com busca, filtros e tags à esquerda, editor com pré-visualização ao lado e backlinks à direita em telas largas.',
      'Escreva Markdown (títulos, listas, caixas, citações, código, negrito, itálico, riscado e links http/https). O HTML escrito na nota aparece como texto, nunca é executado.',
      'Digite [[ para autocompletar outra anotação. [[Título|apelido]] muda o texto exibido e clicar num wikilink inexistente pergunta antes de criar a nota.',
      'Toda nota mostra “Relações” (projetos, disciplinas, trabalhos, tarefas, compromissos e lazer) e o outro lado aparece em “Conhecimento vinculado”.',
      'Backlinks listam notas que citam a atual por [[wikilink]] ou por menção no texto; “Menções no texto” é separado para você distinguir.',
      'A visão “Conexões” desenha o grafo de anotações, itens da Biblioteca e entidades vinculadas; linhas tracejadas apontam para notas que ainda não existem.',
      'Atalhos no editor: Ctrl+S salva, Ctrl+B negrito, Ctrl+I itálico, Ctrl+E código inline; o modo Escrever/Dividir/Ler fica guardado neste aparelho.',
      'Excluir uma nota manda para a lixeira (Dados & IA → Lixeira, ou “Excluídas recentemente” na própria página). Restaurar devolve a nota, mas não os vínculos que ela tinha.',
    ],
    keywords: ['nota', 'anotacao', 'tag', 'referencia', 'markdown', 'wikilink', 'backlink', 'grafo', 'conexoes', 'segundo cerebro', 'vinculo'],
  },
  {
    id: 'diario', title: 'Diário', route: '/diario', summary: 'Registro por dia com humor, energia e texto livre.',
    bullets: ['Fica no aparelho, como o resto. Entra no backup completo.'],
    keywords: ['diario', 'humor', 'energia', 'registro'],
  },
  {
    id: 'planejamento', title: 'Planejamento', route: '/planejamento', summary: 'Rotinas por dia da semana, carga de cada dia e plano sugerido.',
    bullets: ['O plano sugerido usa minutos livres reais e nunca altera prazos.', 'Você revisa antes de salvar.'],
    keywords: ['planejamento', 'rotina', 'plano', 'carga'],
  },
  {
    id: 'revisao', title: 'Revisão e histórico', route: '/revisao', summary: 'Fechamento do dia/semana e registro do que mudou no app.',
    bullets: ['Histórico mostra ações importantes, com filtro por módulo.'],
    keywords: ['revisao', 'fechamento', 'historico', 'atividade'],
  },
  {
    id: 'dados', title: 'Dados e backup', route: '/dados', summary: 'Exportar, importar e preparar informações para uso externo.',
    bullets: [
      'Backup completo em JSON inclui todas as tabelas e pode ser restaurado.',
      'Exportações por módulo em JSON/CSV; “Preparar para o ChatGPT” gera um prompt com os seus dados.',
      'Ao restaurar, o app confere integridade e oferece baixar o estado atual antes de substituir.',
      'Rotina base pronta pode ser importada com prévia em Dados → Importar.',
    ],
    keywords: ['dados', 'backup', 'exportar', 'importar', 'json', 'csv', 'restaurar'],
  },
  {
    id: 'meu-espaco', title: 'Meu Espaço', route: '/meu-espaco', summary: 'Perfil, metas, privacidade, estatísticas e a barra do celular.',
    bullets: ['Foto e capa ficam no IndexedDB do aparelho.', 'Exportar/importar perfil não mexe no resto dos dados.', 'A barra inferior aceita de 3 a 5 atalhos; o + central é fixo.'],
    keywords: ['perfil', 'meu espaco', 'meta', 'barra', 'privacidade'],
  },
  {
    id: 'personalizar', title: 'Personalizar e temas', route: '/personalizar', summary: 'Aparência, painel, navegação, assistente, perfis e notificações.',
    bullets: ['Perfis são presets de comportamento, não contas separadas.', 'No celular, toque no avatar do topo para abrir “Seu espaço”.', 'Temas trazem galeria e editor visual.'],
    keywords: ['personalizar', 'tema', 'cor', 'perfil', 'navegacao', 'assistente', 'notificacao'],
  },
  {
    id: 'assistente', title: 'Assistente', route: '/', summary: 'Chat local que conversa, responde e age no app com prévia, confirmação e desfazer.',
    bullets: [
      'Perguntas: “o que tenho hoje?”, “e amanhã?”, “resumo do dia”, “organizar meu dia”, “como estão minhas notas?”, “quanto gastei este mês?”.',
      'Fala do seu jeito: gíria, abreviação (“vc”, “hj”, “tô”, “bora”) e frase sem acento. Também conversa: “oi”, “tô perdido”, “quem é você”, “o que você sabe fazer”.',
      'Se a resposta tiver sido longa, o botão Ouvir lê em voz alta usando a voz pt-BR do próprio navegador, quando existir.',
      'Ações com prévia: criar, concluir, adiar para um dia específico e excluir tarefas; agendar compromissos; criar anotações, projetos, trabalhos; registrar gastos e receitas; marcar hábitos; transformar anotação em tarefa.',
      'Interface: “abrir finanças” navega para a área, “tema escuro” troca o tema e “ativar modo foco” esconde a barra lateral.',
      'Quando há dúvida ou mais de uma opção, oferece escolhas em vez de adivinhar; exclusões vão para a Lixeira e toda ação confirmada tem botão Desfazer.',
      'Não usa IA externa: nada sai do aparelho. Não altera notas acadêmicas nem lançamentos existentes por conta própria.',
    ],
    keywords: ['assistente', 'chat', 'comando', 'ajuda', 'perguntar', 'agendar', 'anotacao', 'financas', 'desfazer'],
  },
  {
    id: 'biblioteca', title: 'Biblioteca e segundo cérebro', route: '/biblioteca', summary: 'PDFs, imagens, links e anotações com pastas, etiquetas, favoritos e vínculos com disciplinas, projetos, tarefas e eventos.',
    bullets: [
      'Arquivos ficam no IndexedDB (25 MB por arquivo, 200 MB no total) e são baixados um a um.',
      'O backup JSON leva o índice e os vínculos; os arquivos em si precisam ser baixados.',
      '“Relacionado a” liga o item a uma tarefa, projeto, disciplina, trabalho, evento ou lazer.',
      'Etiquetas e pastas são texto livre, a busca considera tudo.',
    ],
    keywords: ['biblioteca', 'pdf', 'arquivo', 'anexo', 'pasta', 'etiqueta', 'segundo cerebro', 'vinculo'],
  },
  {
    id: 'integracao', title: 'Integrações e conexões', route: '/integracoes', summary: 'Embeds oficiais, APIs públicas e importação/exportação. O que exige OAuth aparece marcado e não é simulado.',
    bullets: [
      'Só a coordenada da cidade e o ano do calendário saem do aparelho nas integrações de clima/feriados.',
      'Calendário: importe .ics do Google/Outlook/Apple e exporte a sua agenda pelo mesmo formato.',
      'GitHub: consulta repositórios públicos por usuário, sem token.',
      'OAuth (Google, Spotify, Notion) ainda não existe: exigiria backend para guardar tokens com segurança.',
      '“Revogar” apaga o estado salvo e o cache das APIs públicas.',
    ],
    keywords: ['integracao', 'conexao', 'oauth', 'google', 'spotify', 'notion', 'api'],
  },
  {
    id: 'offline', title: 'Offline, instalação e armazenamento', route: '/configuracoes', summary: 'O app abre offline depois da primeira visita e guarda tudo no aparelho.',
    bullets: [
      'Instale pelo menu do navegador (“Adicionar à tela inicial”).',
      'Quando há versão nova, aparece um aviso para atualizar o app.',
      'O medidor em Configurações → Backup mostra o uso estimado e pede armazenamento persistente.',
    ],
    keywords: ['offline', 'pwa', 'instalar', 'storage', 'armazenamento', 'service worker'],
  },
  {
    id: 'acessibilidade', title: 'Acessibilidade e atalhos', route: '/ajuda', summary: 'Atalhos e ajustes para usar com teclado e em telas pequenas.',
    bullets: [
      'N abre a captura; Ctrl+K (ou /) abre a busca e a paleta de comandos; ESC fecha folhas e modais.',
      '? abre a lista completa de atalhos. F alterna o modo foco no computador, que esconde a barra lateral.',
      'Ctrl+Shift+A abre o assistente. No desktop, G seguido de H, T, A, N, F, C, R ou P pula para Meu dia, Tarefas, Agenda, Anotações, Finanças, Caixa, Revisão ou Planejamento.',
      'Na paleta, comece com > para rodar comandos (ex.: > foco, > atalhos, > terminal, > central).',
      'No editor de notas valem Ctrl+S, Ctrl+B, Ctrl+I, Ctrl+E e [[ para wikilinks.',
      'Densidade compacta e estilo Sereno reduzem estímulo visual.',
      'Todos os botões têm rótulo acessível e foco visível.',
    ],
    keywords: ['acessibilidade', 'atalho', 'teclado', 'escuro', 'densidade', 'modo foco', 'paleta', 'comandos'],
  },
  {
    id: 'computador', title: 'Modo computador', route: '/ajuda',
    summary: 'O ORBE aproveita teclado e telas largas sem mudar os dados nem tirar nada do celular.',
    bullets: [
      'Barra de comando no topo (telas largas): escreva uma pergunta ou pedido e o assistente responde sem abrir a paleta.',
      'Central de comando (botão “Central” no topo ou > central na paleta): ações rápidas, pulso do dia, áreas recentes e atalhos.',
      'Anotações: explorador + editor com pré-visualização + backlinks, barra de formatação e autocompletar de [[wikilinks]].',
      'Endereço inexistente mostra uma página 404 própria, com voltar, início, busca e atalhos — sem redirecionar nem perder dados.',
      'Paleta de comandos (Ctrl+K): busque em todas as áreas, filtre por categoria ou digite > para comandos.',
      'Modo foco (F ou botão no topo): esconde a barra lateral e deixa mais espaço para a página; a escolha fica guardada neste aparelho.',
      'Diálogo de atalhos com ?; menus e ações de desktop continuam escondidos no celular para não apertar a tela.',
      'Atalhos e modo foco não alteram dados nem backups; são só preferências locais do navegador.',
    ],
    keywords: ['computador', 'desktop', 'teclado', 'atalhos', 'modo foco', 'paleta', 'mesa de trabalho'],
  },
];

export const HELP_FAQ: HelpFaq[] = [
  { question: 'Meus dados saem do aparelho?', answer: 'Não, exceto quando você ativa uma conexão opcional (clima, feriados, câmbio) ou abre um link externo. O backup é um arquivo baixado por você.' },
  { question: 'O app avisa com o celular fechado?', answer: 'Hoje os avisos são do app aberto. Alarmes nativos dependem do app Android e de permissões do sistema; não afirmamos que funcionam sem teste em aparelho real.' },
  { question: 'Posso usar em dois aparelhos?', answer: 'Sim, levando o backup em JSON manualmente. Sincronização automática exigiria um serviço externo e resolução de conflitos, ainda não existe.' },
  { question: 'Como restauro um backup?', answer: 'Dados → Backup completo → Restaurar arquivo. O app mostra o que encontrou, confere a integridade e oferece baixar o estado atual antes de substituir.' },
  { question: 'A captura inteligente cria a coisa errada?', answer: 'Ela mostra uma prévia com o destino e o que entendeu. Você pode trocar o tipo antes de salvar; quando falta um dado (como o valor de um gasto), o app pergunta.' },
  { question: 'Perdi uma tarefa ao apagar. Dá para voltar?', answer: 'Tarefas, eventos e anotações apagados podem ser restaurados em Dados & IA → Lixeira; Tarefas e Agenda também mostram “Exclusões recentes”. Projetos, disciplinas, trabalhos e itens da Biblioteca ainda não têm lixeira própria: nesses casos, recupere pelo backup.' },
  { question: 'Existe algum segredo no ORBE?', answer: 'Sim, discreto e sem efeito sobre os dados: a conquista Coruja nos Créditos, o mascote sazonal e um terminal retrô que abre pelo código Konami (↑↑↓↓←→←→BA). Dentro dele, “ajuda” lista os comandos e “1400” guarda um segredo local. O terminal só lê os dados; não salva, não conclui e não apaga nada.' },
  { question: 'Ouvir música offline?', answer: 'Só links de streaming, o app não baixa mídia protegida. A lista fica visível offline, mas o som depende do serviço.' },
  { question: 'Por que não conecta com o Google?', answer: 'Sem um backend para trocar e guardar tokens com segurança, qualquer OAuth no navegador seria inseguro. Preferimos não simular conexão.' },
];

export const HELP_GLOSSARY: HelpGlossary[] = [
  { term: 'Captura rápida', definition: 'Folha para registrar algo em uma frase, sem abrir formulário completo.' },
  { term: 'Bloqueios fixos', definition: 'Compromissos recorrentes (aula, ônibus, igreja, sono) que o planejador não pode ocupar.' },
  { term: 'Plano sugerido', definition: 'Blocos de foco propostos a partir dos minutos livres reais; você revisa antes de salvar.' },
  { term: 'Perfil (preset)', definition: 'Conjunto de preferências de comportamento. Não é uma conta separada nem isola dados.' },
  { term: 'Exclusões recentes', definition: 'Cópia temporária de tarefas e eventos apagados, para restaurar; a lixeira global em Dados & IA também guarda anotações.' },
  { term: 'Wikilink e backlink', definition: '[[Título]] liga uma anotação a outra; o backlink mostra, na nota citada, quem a citou por wikilink ou menção.' },
  { term: 'Modo foco', definition: 'Preferência local do computador que esconde a barra lateral para dar mais espaço à página. Não altera dados.' },
  { term: 'Paleta de comandos', definition: 'Busca global (Ctrl+K) que também executa ações rápidas; comece com > para rodar comandos.' },
  { term: 'IndexedDB', definition: 'Banco local do navegador onde o app guarda seus dados, as fotos e os arquivos da biblioteca.' },
  { term: 'Vínculo (segundo cérebro)', definition: 'Ligação entre um item da biblioteca/anotação e uma tarefa, projeto, disciplina, evento ou lazer.' },
  { term: 'Sessão de foco', definition: 'Tempo cronometrado no timer de foco; não bloqueia apps nem muda tarefas.' },
  { term: 'Modo discreto', definition: 'Aparência sóbria que esconde valores marcados como sensíveis. É visual, não é segurança.' },
];

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export function searchHelp(query: string, topics: HelpTopic[] = HELP_TOPICS): { topics: HelpTopic[]; faq: HelpFaq[] } {
  const term = normalize(query);
  if (!term) return { topics: [], faq: [] };
  const words = term.split(/\s+/).filter(Boolean);
  const matches = (haystack: string): boolean => words.every((word) => normalize(haystack).includes(word));
  const topicHits = topics.filter((topic) => matches(`${topic.title} ${topic.summary} ${topic.bullets.join(' ')} ${topic.keywords.join(' ')}`));
  const faqHits = HELP_FAQ.filter((item) => matches(`${item.question} ${item.answer}`));
  return { topics: topicHits, faq: faqHits };
}

/** Tópico relacionado à rota atual, usado no “Você está aqui”. */
export function topicForPath(pathname: string): HelpTopic | null {
  return HELP_TOPICS.find((topic) => topic.route === pathname || topic.routes?.includes(pathname)) ?? null;
}
