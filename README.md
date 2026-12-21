# ORBE

**Sua vida, conectada.** Organização pessoal, estudos, hábitos, projetos e conhecimento no mesmo lugar. O nome do espaço continua personalizável no próprio app.

Aplicativo pessoal de organização e rotina (PT-BR), offline-first, com foco em clareza e uso amigável para pessoas com TDAH. Roda no navegador (PC, para teste/desenvolvimento) e como app Android via Capacitor. A escolha do nome ORBE é uma recomendação conceitual, sem garantia de disponibilidade de marca ou domínio.

> **Documentos:** auditoria e roadmap em [`docs/AUDITORIA-E-ROADMAP.md`](docs/AUDITORIA-E-ROADMAP.md); plano de experiência em [`docs/PLANO-EXPERIENCIA-COMPLETA.md`](docs/PLANO-EXPERIENCIA-COMPLETA.md); modo computador, atalhos e easter eggs em [`docs/EXPERIENCIA-COMPUTADOR.md`](docs/EXPERIENCIA-COMPUTADOR.md).

## Funcionalidades

- **Interface “Aurora” editorial e discreta**: fundo em papel liso com uma sombra monocromática no topo, cartões sólidos com raio e sombra suaves, saudação em serifada e símbolo chapado transparente (sem placa de fundo). Nada de desfoque empilhado em cada cartão: o app prioriza rolagem fluida no celular. Em Configurações → Sua identidade ou em Temas dá para trocar de identidade (Sereno, Vibrante, Glass, AMOLED e outras).
- **Primeiro acesso guiado** (`/boas-vindas`): oito passos curtos — apresentação, foco principal, nome/avatar, tema e estilo, rotina, primeira captura, demonstração do assistente e avisos. Toda etapa pode ser pulada, o tour pode ser refeito em Ajuda e nada é criado por conta própria (a etapa de rotina só explica os caminhos).
- **Captura universal classificada**: a folha de captura (botão **+**, tecla **N**) entende a frase e sugere o destino — tarefa, compromisso, anotação, finanças, lazer, hábito ou caixa de entrada — com prévia do que foi reconhecido. O tipo pode ser trocado em um toque; quando falta um dado obrigatório (como o valor de um gasto), o app **pergunta** em vez de gravar.
- **Captura rápida em qualquer tela**: botão **+ Nova** no topo (desktop) e **FAB central** na barra inferior (celular) abrem uma folha inferior com campo de tarefa e atalhos para evento, hábito, trabalho, nota e caixa de entrada. Atalho de teclado **N**; ESC/clique fora fecham.
- **Captura em linguagem natural**: o campo de captura (folha, painel e Tarefas) entende a frase inteira — “estudar matemática amanhã às 15h por 40 min” vira título, data, hora e duração, com categoria e prioridade deduzidas de “urgente”, “prova”, “lavar”, “treino”. Antes de salvar, uma linha mostra o que foi entendido; sem data, entra para hoje.
- **Sua identidade (personalização)**: nome, avatar escolhido entre ícones de traço (sem emoji), tom da saudação (clássico, direto ou leve), uma frase pessoal, densidade da interface (confortável ou compacta), **nome do seu espaço** (troca o nome na barra lateral e no título da aba), **fundo do app** (Aurora, Liso ou Grade) e **nome do assistente** (“Aurora”, “Bia”, “Copiloto”). O cabeçalho do painel e a barra lateral passam a mostrar seu avatar e a falar com você pelo nome. É opcional e aparece uma única vez no painel — com opção de “agora não” — e pode ser editada depois em Configurações → Sua identidade.
- **Contexto do dia (painel)**: identifica o tipo de dia — **letivo**, **quarta-feira (chegada às 16h)**, **domingo (igreja)**, **sábado** e **férias** — e mostra um resumo curto com as prioridades daquele dia, sem encher a tela. A lista de prioridades muda conforme o contexto; dias curtos pedem menos tarefas.
- **Equilíbrio das áreas (painel)**: cruza tarefas concluídas, hábitos, trabalhos, rotinas e projetos dos últimos 7 dias e mostra cinco áreas — **Estudos**, **Projetos e programação**, **Treino e movimento**, **Autocuidado** e **Casa e organização** — com o status *Em dia*, *Pedindo atenção* ou *Negligenciada*. Aparece também um aviso discreto no topo do painel. É um lembrete gentil, não uma cobrança.
- **Rotina base pronta**: em **Dados → Importar → Usar rotina base** é possível carregar o modelo `public/rotinas/rotina-pessoal-base.json` (rotinas de aula/quarta/domingo/férias, bloqueios fixos, treinos A/B/C, hábitos, alarmes, projetos e notas), com prévia e confirmação antes de aplicar.
- **Meu dia (painel)**: saudação dinâmica, indicadores do dia, seção **"Preciso da sua atenção"** com fatos reais (atrasos, conflitos de horário, prazos próximos, hábitos negligenciados, dia sobrecarregado), foco atual ("Foco agora") com concluir/adiar, captura rápida de tarefa, marcação rápida de hábitos, plano do dia inteligente, linha do tempo (rotina + agenda) e demais prioridades.
- **Planejamento e rotinas**: rotinas por dia da semana com atividades de início/fim (foco, estudo, refeição, exercício, pausa, personalizada), pausa/retomada da rotina, registros por atividade (**Feita**, **Ignorar**, **Adiar** com novo horário), visão **Meu dia**, **Próximos 7 dias** (carga de cada dia) e **Rotinas**. A carga do dia, conflitos, períodos livres e sugestões são calculados por regras locais.
- **Plano do dia inteligente (local)**: analisa tarefas, trabalhos, hábitos, eventos e rotinas reais e sugere blocos de foco nos horários livres entre "agora" e a hora de dormir, respeitando a duração estimada das tarefas. A sugestão é sempre revisada por você antes de salvar. Nunca altera prazos nem apaga tarefas.
- **Tarefas**: CRUD, subtarefas, prioridade, categoria, prazo, hora, **duração estimada (min)**, **recorrência** (diária, dias úteis, semanal, mensal ou dias escolhidos), filtros, busca e captura rápida. Ao concluir uma recorrente, a próxima ocorrência é criada sozinha (subtarefas reiniciadas).
- **Conclusão automática de recorrentes**: se o horário de uma tarefa recorrente ou de uma atividade de rotina de hoje passar além do limite (padrão 3h, configurável em Configurações), ela é marcada como feita automaticamente para não acumular atrasos; a próxima ocorrência futura da tarefa já é agendada. Tarefas comuns e dias anteriores nunca são alterados. Roda ao abrir o app, ao voltar para ele e a cada 5 minutos.
- **Agenda**: eventos (aula, prova, trabalho, compromisso, treino…) nas visões Dia e Semana.
- **Estudos**: disciplinas, avaliações, notas (inclusive "não avaliada"), regras de média por disciplina (ponderada, aritmética, soma, fórmula personalizada), frequência e situação.
- **Trabalhos**: entregas com prazo, prioridade, status, etapas e progresso.
- **Hábitos**: frequência diária ou semanal, marcação em um toque, consistência de 30 dias, sequência atual e histórico. A consistência é calculada com justiça: o dia de hoje só entra depois de marcado e dias anteriores à criação do hábito não contam; quando algo fica para trás, aparece um convite a retomar em vez de cobrança.
- **Treinos e progressão**: treinos por dia da semana, exercícios (séries, repetições, carga, descanso) e registro de sessões. Em cada treino, o bloco **Progressão** mostra o último registro e o recorde (PR) por exercício, deixa anotar séries/repetições/carga do dia em um formulário só e sugere o próximo passo apenas quando o topo da faixa de repetições foi atingido (1 kg até 20 kg, 2,5 kg acima) — sem inventar carga.
- **Anotações e segundo cérebro**: notas com categoria, tags, busca, filtro e fixar no topo, editor **Markdown** com pré-visualização segura (o HTML escrito na nota aparece como texto, nunca é executado), barra de formatação, salvamento por `Ctrl+S` e modos Escrever/Dividir/Ler guardados no aparelho. **`[[wikilinks]]`** têm autocompletar ao digitar `[[`, apelido opcional (`[[Título|apelido]]`) e clique que abre a nota existente ou pergunta antes de criar a que falta. Cada anotação tem **backlinks** (notas que a citam por wikilink, separadas das que apenas mencionam o título no texto), **Relações** com projetos, disciplinas, trabalhos, tarefas, compromissos e lazer (tabela `item_links`, tipo `note`) e a visão **Conexões**, um grafo em SVG com filtros por tipo (Anotações, Biblioteca, Entidades, Sem anotação), destaque de vizinhos e abertura por clique. A relação é **bidirecional**: a nota mostra o vínculo e o projeto/disciplina/trabalho/tarefa/evento mostra a nota em **Conhecimento vinculado** (junto com itens da Biblioteca), com link direto `?note=` / `?item=`. Excluir a anotação limpa os vínculos; restaurar da lixeira devolve a nota (os vínculos apagados não voltam). Em telas a partir de 1024 px o módulo vira uma **mesa de trabalho** com explorador, editor e painel de backlinks; no celular continua em cartões.
- **Alarmes**: cadastro/edição, ativação, repetição por dias da semana. No **Android** agenda notificações locais nativas; no **navegador** apenas salva o cadastro, sem simular alarme.
- **Relatórios**: período de 7/30/90 dias com tarefas concluídas por dia, pendências, trabalhos, médias e frequência, hábitos, treinos e eventos — usando somente dados reais.
- **Dados & IA**: exportação em JSON/CSV (tudo, tarefas, rotinas, hábitos, compromissos, informações acadêmicas ou por período), **Preparar para o ChatGPT** (prompt normal ou **prompt completo** com backup de todas as tabelas), **mapa do app em JSON** (`/central-rotina-ia.json`), **Importar do ChatGPT** (colar ou arquivo) com prévia/confirmação e **backup completo** com restauração.
- **Configurações**: tema escuro/claro/automático, cor de destaque, nome, início do dia, hora de dormir, médias/frequência mínimas, preferências de notificação, conclusão automática de recorrentes (ativar/desativar e minutos) e atalho para exportar backup.
- **Conexões opcionais** (Configurações → Conexões, desligadas por padrão): **clima** do dia via Open-Meteo (mostra no painel se vai chover no horário da caminhada/deslocamento, cache de 1h), **feriados nacionais** via BrasilAPI (em feriado o painel troca a rotina letiva por um dia leve) e **câmbio informativo** via AwesomeAPI (dólar e euro em Finanças, com conversor rápido, cache de 30 min, sem alterar lançamentos). Só a coordenada da cidade e o ano do calendário saem do aparelho; falha de rede nunca bloqueia o app.
- **Armazenamento mais seguro (web)**: o banco web saiu do `localStorage` (base64, ~5 MB) para o **IndexedDB em binário**, com migração automática dos dados antigos, gravação agrupada (debounce 400 ms), flush ao esconder a aba e pedido de armazenamento persistente. Se o navegador recusar a gravação, aparece um aviso com atalho para o backup.

- **Bloqueios fixos** (`/bloqueios`): aulas, ônibus, igreja, descanso e indisponibilidade como compromissos recorrentes da semana (entidade própria, não tarefa). O planejador do dia nunca agenda tarefas nesses horários. O botão **Aplicar rotina do IFBA** cadastra de uma vez a rotina base (aulas seg–sex 07h–12h40, saída 05h50, volta 14h e quarta 16h, igreja domingo 09h–12h, sono 21h30–05h) sem duplicar bloqueios existentes; cada um pode ser editado ou desativado.
- **Caixa de entrada** (`/caixa`): captura rápida de ideias e posterior triagem para tarefa, evento, nota ou projeto, com **sugestão de tipo por item**, seleção múltipla e ação em lote (“aplicar sugestões”, arquivar) sem converter nada automaticamente.
- **Projetos** (`/projetos`): nome, objetivo, etapas, prazo, progresso, notas e tarefas vinculadas (`tasks.project_id`, sem duplicar tarefas). Visão em **lista** ou **quadro (Kanban)** por situação, com botões para mover entre colunas.
- **Finanças** (`/financas`): receitas e gastos manuais, saldo calculado, gasto do mês, orçamento por categoria (alerta em 80%/100%) e metas com aportes.
- **Desenvolvimento** (`/desenvolvimento`): trilhas com etapas e progresso real, registro de minutos de estudo e habilidades com nível 1–5.
- **Lazer** (`/lazer`): jogos, filmes, séries, livros, lugares e atividades, com filtro por status, nota e botão “Sortear ideia”. Para livros, uma busca opcional na **Open Library** preenche título, autor e link a partir do texto digitado (nada é salvo antes de confirmar).
- **Diário** (`/diario`): registros por dia com humor, energia (1–5) e texto livre.
- **Música** (`/musica`): playlists por contexto (foco, estudo, treino, dormir, caminho, tempo livre) com nome, artista e link; player oficial embutido para YouTube, Spotify, Deezer, SoundCloud e Apple Music, favoritas e busca dentro da playlist. **Só organização**: nada de áudio é baixado, nada contorna DRM e sem internet a lista aparece mas não toca. Playlists e faixas entram no backup completo.
- **Música avançada**: capa por playlist (foto no aparelho), coleção de favoritas de todas as playlists, histórico local das faixas abertas e **timer de foco** integrado (15/25/50 min) que registra a sessão real — sem prometer bloqueio de apps.
- **Biblioteca e segundo cérebro** (`/biblioteca`): PDFs, imagens, links e anotações com pastas, etiquetas, favoritos, busca, pré-visualização e download. Arquivos ficam no IndexedDB (25 MB por arquivo, 200 MB no total); o índice e os vínculos entram no backup. Cada item pode ser ligado a tarefa, projeto, disciplina, trabalho, evento, lazer ou anotação (tabela `item_links`), e aparece também do outro lado em **Conhecimento vinculado**.
- **Identidade visual revista**: nova marca (mostrador de dia, chapado e legível a 16 px), cabeçalho editorial no Meu dia com saudação em serifada e "Próximo passo" como decisão principal, tela de abertura com etapas reais e esqueleto do painel. Saíram gradientes decorativos, vidro na navegação e travessões de texto. Detalhes e regras em `docs/IDENTIDADE-VISUAL.md`; ícones são regerados por `python3 scripts/generate-icons.py`.
- **Flashcards com repetição espaçada** (`/flashcards`): cartões pergunta/resposta por disciplina, algoritmo SM-2 simplificado e documentado (facilidade, intervalo, lapsos), fila do dia, prévia do próximo intervalo em cada botão, reinício de agendamento, histórico de revisões (`flashcard_reviews`) e retenção real dos últimos 30 dias. Tudo entra no backup completo.
- **Dados mais seguros**: anotações excluídas agora vão para a lixeira com restauração; o app registra a data do último backup exportado, avisa quando ele passa de 30 dias no painel e em Dados & IA, e deixa explícito que fotos, capas e arquivos da Biblioteca não entram no JSON.
- **Agenda mensal**: visualização em grade do mês com contagem por dia, navegação mês a mês e abertura do dia com um toque, sem inventar horários.
- **Integrações honestas** (`/integracoes`): calendário em **.ics** (importar do Google/Outlook/Apple com prévia e deduplicação, exportar a agenda), **GitHub público** por usuário, embeds oficiais de música e Open Library. O que exigiria OAuth ou chave aparece marcado como tal — sem conexão fingida, sem token guardado e com botão de **revogar** que limpa estado e cache.
- **Conforto**: **modo discreto** (visual sóbrio + valores sensíveis desfocados, explicitamente sem valor de segurança), **vibração opcional** onde o navegador suporta (nunca no iOS/desktop sem suporte), compartilhamento nativo quando disponível e página de **créditos com conquistas** derivadas dos dados reais.
- **Períodos acadêmicos** em Estudos: cada disciplina tem o campo “Período”; filtro por período permite começar um novo ano sem apagar o anterior.
- **Revisão e Histórico** (`/revisao`, `/historico`): fechamento do dia e da semana com dados reais; registro das ações importantes.
- **Central de ajuda** (`/ajuda`): como usar cada módulo, perguntas frequentes, glossário, busca e o que depende de aparelho, permissão ou backend. O botão de ajuda no topo abre o tópico da tela atual.
- **Painel por estado**: cartão de **próximo passo recomendado** (um só, com motivo real), boas-vindas de volta depois de dias sem abrir e primeiros passos com tour, captura e ajuda — sem inventar compromissos.
- **Notas por unidade (SUAP)** em Estudos: 3 unidades × 3 avaliações de 10,0, com subdivisões, média por unidade e média geral.
- **Glow Up** (`/glowup`): perfil de rosto/cabelo, sugestões de cortes, favoritos, próximo corte, orçamento e rotina mínima de autocuidado. Inclui **Meus cortes**: histórico com data, visual, barbeiro, preço, nota e **foto** (tirada na hora ou da galeria), linha do tempo, comparação com o corte anterior, sugestão do próximo intervalo pelo tipo de manutenção (alta ≈ 21 dias, média ≈ 28, baixa ≈ 35) e botão para criar a tarefa “Cortar o cabelo” na data sugerida.
- **Assistente local e ativo**: chatbot flutuante (regras locais, sem IA externa) que **responde e age com prévia**: “adicionar pagar boleto amanhã às 9h” mostra o que será criado (título, prazo, horário, prioridade) antes de executar; “concluir lavar louça” e “adiar resumo de biologia” só alteram a tarefa depois de **Confirmar**, e toda ação confirmada tem **Desfazer**. Quando há mais de uma tarefa parecida (ou o pedido não diz qual), o assistente **pergunta e oferece opções** em vez de adivinhar; se a tarefa mudou de estado entre a prévia e a confirmação, avisa e não altera nada. Também entende acompanhamentos (“e amanhã?”), busca em tarefas, notas, projetos, trabalhos, disciplinas e compromissos locais, **planeja com os fatos do dia** (aponta conflitos de horário entre compromissos e sobrecarga somando compromissos + estimativas, sempre explicando o motivo e sem alterar nada), transforma uma **anotação em tarefa** com prévia, confirmação e desfazer — sem modificar a anotação —, e lê atrasos, foco sugerido com motivo, notas, trabalhos, hábitos, projetos, finanças, trilhas/habilidades, lazer e diário, usando só os dados do aparelho. **Ações ampliadas (sempre com prévia, confirmação e desfazer):** criar, concluir, adiar para um dia específico (“adiar resumo de biologia para sexta”) e excluir tarefas; **agendar compromissos** (“agendar dentista amanhã às 10h”); **criar anotações** (“criar nota ideias: caneca, livro”), **projetos** e **trabalhos**; **registrar gastos e receitas** (“gastei 25 reais com lanche ontem”, “recebi 100 reais de mesada via pix”); **marcar hábitos** (“marquei academia”); excluir anotações e compromissos (com Lixeira); **navegar** (“abrir finanças”), trocar o **tema** e alternar o **modo foco**; e pedir o **resumo do dia**. Sem valor ou sem data, o assistente pergunta em vez de inventar. No desktop, o botão **Perguntar** e a **barra de comando no topo** (telas ≥ 1024 px) abrem o chat de qualquer tela; `Ctrl+Shift+A` também abre.
- **Proteção dos dados no dia a dia**: formulários de tarefa, evento, anotação, projeto, trabalho e tema avisam quando há **alterações não salvas** (diálogo “Descartar” / “Continuar editando”, além do aviso do navegador ao fechar/recarregar); exclusões de tarefas, eventos, notas e trilhas usam o **diálogo de confirmação** do app; tarefas, eventos e anotações apagados vão para a **lixeira** (últimos 8 no total, salvos só no aparelho em `localStorage`) e podem ser **restaurados** no próprio módulo ou na aba **Dados & IA → Lixeira**, que reúne todos os tipos e permite descartar de vez. A restauração de backup descarta linhas inválidas/sem id/duplicadas com aviso, ignora colunas desconhecidas (registrando quais), confere a integridade depois de restaurar e oferece **baixar o backup do estado atual** antes de substituir tudo.
- **Busca global que também cria**: `Ctrl+K` (ou `/`) busca em tarefas, disciplinas, notas (título, conteúdo e tags), **Biblioteca** (título, descrição, texto, pasta, tags, nome e tipo do arquivo), projetos, hábitos, eventos, trabalhos, finanças, desenvolvimento, lazer e diário; os resultados vêm agrupados por categoria com **filtros por grupo** e contagem, e a primeira linha transforma o texto digitado em tarefa, com data e hora já interpretadas. Começando com `>`, a mesma paleta vira **modo comando** (ver abaixo).
- **Painel personalizável**: modo “Personalizar painel” no Meu dia permite ocultar, mostrar e reordenar as seções abaixo dos indicadores (incluindo **Equilíbrio das áreas**; salvo em `dash_layout`). O modo de vida (férias/letivo/personalizado) continua trocando os atalhos.
- **Menu personalizável**: menu lateral agrupado em seções recolhíveis; `/menu` tem busca de módulos e botão de olho para ocultar/mostrar do menu lateral (nada é apagado).
- **Meu Espaço** (`/meu-espaco`): seu perfil em um lugar só — capa e foto (guardadas no aparelho), apelido, bio curta, avatar, metas pessoais com progresso, privacidade (mostrar ou não estatísticas e atividade), estatísticas reais, atividade recente e atalhos. Inclui **exportar/importar perfil** em JSON, sem tocar no resto dos dados.
- **Barra do celular configurável**: escolha de 3 a 5 atalhos para a barra inferior (Início, Tarefas, Agenda, Menu, Hábitos, Estudos, Finanças, Projetos). O botão central **+ Nova** é fixo e não pode ser removido. Ajuste em Meu Espaço, com visualização imediata.
- **Temas e personalização no celular**: o avatar no topo abre a folha **“Seu espaço”** com Meu Espaço, troca de tema (escuro/claro/sistema) e atalhos para Temas e Personalizar — os mesmos caminhos também aparecem em Menu e Configurações.
- **App instalável e offline (PWA)**: manifesto próprio, ícones 192/512, atalhos de app e service worker que guarda a tela inicial e os arquivos do app. Depois da primeira visita, o app abre sem rede; um selo discreto mostra “Sem conexão · salvo aqui” e, quando há versão nova, aparece um aviso para atualizar. A instalação e o funcionamento offline valem para o navegador; empacotamento nativo continua via Capacitor.
- **Avisos locais** (sino no topo): atrasos, tarefas de hoje, hábitos pendentes, compromisso do dia e entregas próximas, calculados na hora a partir dos dados reais e respeitando as categorias ligadas em Personalizar → Notificações. Não é push: com o app fechado, quem avisa são os alarmes do Android.
- **Paleta de comandos**: com a busca vazia, `Ctrl+K` (ou `/`) mostra ações rápidas — nova tarefa, assistente, atalhos de teclado, modo foco, mapa de conexões, terminal retrô, alternar tema, Meu Espaço, Temas, Personalizar, Configurações e Dados — navegáveis por teclado. Digitar `>` filtra e executa comandos (ex.: `> foco`, `> atalhos`, `> terminal`), sem confundir com a criação de tarefa.
- **Modo computador**: tecla `?` abre o diálogo de **atalhos de teclado**; `F` (ou o botão no topo) alterna o **modo foco**, que esconde a barra lateral e guarda a preferência neste aparelho; a paleta ganhou modo comando com `>`; o editor de notas virou mesa de trabalho com explorador, pré-visualização dividida, barra de formatação, autocompletar de wikilinks e backlinks. **Barra de comando no topo** (telas largas) envia perguntas e pedidos direto ao assistente; **Central de comando** (botão “Central” no topo ou `> central` na paleta) reúne ações rápidas, pulso do dia, áreas recentes e atalhos; **G + tecla** (H, T, A, N, F, C, R, P) pula para as áreas principais; `Ctrl+Shift+A` abre o assistente. Endereços inexistentes mostram uma **página 404 própria** (com voltar, início, busca, assistente e atalhos) em vez de redirecionar. Nada disso muda dados ou backups, e os botões novos ficam escondidos no celular para não apertar a tela. Detalhes em [`docs/EXPERIENCIA-COMPUTADOR.md`](docs/EXPERIENCIA-COMPUTADOR.md).
- **Easter eggs discretos**: a conquista secreta **Coruja** nos Créditos, um **mascote sazonal** (muda com a estação do ano no hemisfério sul, sem emoji nem imagem externa), uma arte no console do navegador e um **terminal retrô** que abre pelo código Konami (↑↑↓↓←→←→BA), pela paleta (`> terminal`) ou pelos Créditos. O terminal só lê dados reais (tarefas, notas, agenda, Biblioteca): `ajuda` lista os comandos, `hoje` resume o dia, `buscar <termo>` procura sem acento e `1400` guarda um segredo local. Nenhum comando salva, conclui, apaga ou altera finanças; `tema` e `foco` só alternam preferências visuais.

- **Planejamento realista**: o plano sugerido do dia e a reorganização comparam a **demanda** (tarefas atrasadas/de hoje/alta prioridade com tempo estimado + trabalhos até 3 dias + hábito âncora) com os **minutos livres** entre agora e a hora de dormir, respeitando os bloqueios fixos. Quando não cabe, aparece um aviso de sobrecarga com quanto falta e, sem alterar nada automaticamente, sugestões de reorganização (encaixar, adiar ou deixar para os próximos dias).
- **Equilíbrio das áreas**: o painel mostra onde você passou mais ou menos tempo nos últimos 7 dias; áreas sem nenhum registro aparecem como “Sem registros” e áreas com dias sem registro usam rótulo neutro (“Há dias sem registro”), sem tratar falta de registro como descuido.
- **Agenda semanal legível**: cada dia mostra o nome do dia, o número, “Ver dia” e os eventos com horário e marcador de tipo; os dias são tocáveis (alvo de toque adequado) e a grade se adapta a celular (rolagem horizontal com snap), tablet (2–4 colunas) e desktop (7 colunas).

## Interface

- Layout desktop **fluido**: o conteúdo usa toda a largura da janela (sem faixa central estreita), com barra lateral fixa de 272–288 px (agrupada, recolhível e com **Recentes**) e recuo maior em telas muito largas. No **modo foco** (`F` ou botão no topo) a barra lateral some e o topo fica mais baixo, deixando a página respirar; a escolha fica guardada em `orbe_focus_mode`. O celular continua igual, com barra inferior de **cinco posições** — Início, Tarefas, **+ captura rápida** (FAB central), Agenda, Menu — respeitando safe areas e reservando espaço para o conteúdo não ficar atrás da barra.
- Design system **Aurora v4**: tokens de cor, espaço, raio e sombra em `src/styles/index.css`; primitivas compartilhadas em `src/components/ui` (`PageHeader`, `Section`, `EmptyState`, `Skeleton`, `StatusMessage`, `Field`, `Segmented`, `Modal`). Todas as 23 páginas de módulo usam o mesmo `PageHeader`; o painel usa herói próprio, de propósito.
- **Marca própria**: logo de órbita com núcleo (`BrandMark`/`BrandLogo`, em SVG sobre a cor de destaque) na barra lateral, no topo do celular e nos ícones do navegador (`/icon.svg`, `favicon-32.png`, `icon-180.png`), sem depender de imagem externa.
- Herói com gradiente leve, anel de progresso, cartões sólidos (sem `backdrop-filter` por cartão, para não travar a rolagem) e folha inferior (bottom sheet) na zona do polegar. Dois estilos (Aurora/Sereno) aplicados por `data-style` e três fundos (Aurora/Liso/Grade) por `data-bg`. Avatar = ícone de traço (`AvatarMark`); emojis antigos são convertidos automaticamente.
- Temas **escuro, claro e automático (segue o sistema)** com paletas próprias (o escuro não é inversão do claro), **cor de destaque personalizável** (6 opções em `accent_color`), tipografia Inter, estados explícitos (carregando com esqueleto, vazio com uma ação, salvando e erro anunciados via `aria-live`) e respeito a `prefers-reduced-motion`.
- **Carregamento por rota**: cada módulo vira um chunk próprio (`React.lazy` + `Suspense`), então o primeiro carregamento baixa só o painel; o pacote inicial caiu para ~183 kB (55 kB gzip) e as páginas chegam sob demanda, com esqueleto de carregamento.
- Painel "Meu dia" enxuto: saudação/data → agora e depois → progresso → alerta (só aparece quando existe algo real) → hábitos de hoje → foco com captura rápida no mesmo cartão → linha do tempo e prioridades. Plano sugerido, equilíbrio das áreas, visão rápida e prazos ficam atrás de **Ver mais do seu dia**; a personalização (ocultar/reordenar seções e trocar o modo do dia) continua no botão de lápis do herói. Para quem ainda não tem dados, o painel mostra apenas identidade, primeiros passos e captura.
- Rotas: `/` (Meu dia), `/tarefas`, `/planejamento`, `/agenda`, `/bloqueios`, `/caixa`, `/projetos`, `/estudos`, `/trabalhos`, `/habitos`, `/treinos`, `/anotacoes`, `/glowup`, `/financas`, `/desenvolvimento`, `/lazer`, `/diario`, `/alarmes`, `/revisao`, `/relatorios`, `/historico`, `/dados`, `/configuracoes`, `/menu`.
- **Formato de intercâmbio** aceita `projects` (com etapas e notas) e `fixedBlocks` além das categorias originais, e tarefas com `preferredTime`, `availableDays` e `flexibility` — tudo validado com prévia, sem criar registros duplicados.
- **Backup completo** (`/dados`) inclui as novas tabelas (projetos, etapas, notas de projeto, caixa de entrada, bloqueios fixos, histórico e materiais). A troca via JSON/ChatGPT mantém `version: 1` para as categorias originais; use o backup para copiar/restaurar tudo entre aparelhos.

## Stack

React + TypeScript + Vite + Tailwind CSS + React Router + Zustand + React Hook Form + Zod. Ícones `lucide-react` e fonte `@fontsource-variable/inter`. Banco local com adapter duplo:

- **Android nativo**: `@capacitor-community/sqlite`.
- **Web/PC**: SQLite via `sql.js` (WASM local), com snapshot binário no **IndexedDB** (migração automática do antigo `localStorage`).

## Como executar (PC)

```bash
npm install
npm run dev
```

Build e pré-visualização:

```bash
npm run build
npm run preview
```

Verificação de tipos e testes:

```bash
npm run lint
npm run test
```

## GitHub Pages (versão web)

O app é publicado automaticamente pelo workflow [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) a cada push na branch `main` (também pode ser disparado manualmente em **Actions → Deploy no GitHub Pages → Run workflow**).

Endereço: **https://amonsenaestudos-creator.github.io/Projeto-Padr-o/**

Detalhes da configuração:

- O `base` do Vite é derivado do nome do repositório durante o build no Actions (`/Projeto-Padr-o/`), então os assets funcionam no subdiretório do Pages. Localmente o `base` continua `/`.
- O `BrowserRouter` usa `import.meta.env.BASE_URL` como `basename`, para as rotas (`/tarefas`, `/agenda`, …) funcionarem dentro desse subdiretório.
- O build roda `scripts/postbuild.mjs`, que gera `dist/404.html` (fallback que faz recarregar ou abrir um link direto de rota, como `/Projeto-Padr-o/tarefas`, funcionar no Pages), cria `dist/.nojekyll` e confere se todos os assets do `index.html` existem — se o `base` estiver errado, o build falha em vez de publicar um site quebrado.
- Se o app não montar (asset 404, cache antigo, JS bloqueado), o `index.html` mostra uma mensagem com botão para reabrir, em vez de ficar em branco.
- Para gerar um build com outro caminho base: `VITE_BASE_PATH=/meu-base/ npm run build`.

No navegador os dados ficam em **IndexedDB** (arquivo SQLite em binário, com migração automática do `localStorage` antigo e fallback para `localStorage` se o IndexedDB não estiver disponível), ou seja, são por navegador/perfil — nada é enviado para servidores. Limpar os dados do site apaga o banco local, então use **Dados → Backup completo** antes.

Pré-requisito (já configurado neste repositório): em **Settings → Pages**, a origem precisa ser **GitHub Actions**.

## Rotina base (modelo importável)

O botão **Dados → Importar → Usar rotina completa** carrega [`public/rotinas/rotina-completa.json`](public/rotinas/rotina-completa.json), o pacote mais completo no formato `central-rotina` v1, pensado para a rotina IFBA / Dias d'Ávila. O antigo [`rotina-pessoal-base.json`](public/rotinas/rotina-pessoal-base.json) continua no repositório como versão enxuta do mesmo modelo. O pacote completo traz, além de tudo o que o modelo base já tinha (rotinas de aula/quarta/domingo/férias, bloqueios fixos, treinos A/B/C sem carga inventada, hábitos, tarefas, projetos e notas):

- **Rotinas**: dia letivo (seg, ter, qui, sex), quarta-feira com chegada às 16h, domingo com igreja e revisão semanal, férias de segunda a sábado e domingo de férias (50 atividades com horários de referência).
- **Bloqueios fixos**: aulas (07:00–12:40), saída de casa, volta (14h e 16h na quarta), igreja e sono (21:30–05:00). Os títulos são os mesmos do botão *Aplicar rotina do IFBA* em `/bloqueios`, então nada é duplicado.
- **Treinos**: A (corpo inteiro, segunda), B (empurrar/puxar, quarta, ajustável) e C (pernas/posterior, sexta), com séries, faixas de repetição e descanso — **sem carga inventada**.
- **Hábitos**: higiene, cabelo, quarto, mochila, sono, alongamento e água, com apenas um lembrete ligado.
- **Tarefas**: rotinas de estudo semanais, revisão semanal de domingo e pendências sem prazo inventado.
- **Projetos**: Central de Rotina, Pegasus XYZ, Programação e informática e Ideias futuras — com etapas.
- **Anotações**: guia de uso, o que cadastrar em Estudos, treino em casa, Pegasus XYZ, plano de recuperação para dias ruins e lista de lazer.
- **Disciplinas, notas e trabalhos ficam vazios de propósito**: nada de professor, nota ou prazo inventado. Esses dados são cadastrados por você em Estudos.

- **Extras do pacote completo**: revisão semanal também como bloqueio fixo do domingo (18:00–18:20), 15 tarefas (incluindo registrar cargas dos treinos, agendar o corte e fazer backup), 13 hábitos (caminhada de 2,5–3 km, cuidado com a pele, anotar o treino), 8 alarmes e 11 anotações — entre elas como usar o diário de cortes, a progressão de treino e as conexões opcionais.
- **Preferências**: início do dia 05:00, dormir 21:30, modo letivo, médias/frequência de referência e conexões desligadas.

Para usar: **Dados → Importar → Usar rotina completa** (ou baixe o arquivo e importe pelo botão de arquivo), revise a prévia e confirme. Os testes `src/services/rotinaTemplate.test.ts` e `src/services/rotinaCompleta.test.ts` validam os arquivos a cada execução, garantindo que continuam importáveis e sem dados inventados.

## Android (Capacitor)

Pré-requisitos: Android Studio, JDK e SDK Android configurados.

```bash
npm run build
npx cap sync android
npx cap open android
```

Ou pelos scripts: `npm run cap:sync`, `npm run cap:open`.

### Alarmes no Android

- O agendamento usa `@capacitor/local-notifications`, com permissões `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK` e `VIBRATE` no manifesto.
- Permita notificações quando o app pedir. Em alguns aparelhos pode ser necessário liberar "Alarmes e lembretes" e desativar a otimização de bateria para maior pontualidade.
- A tela de Alarmes tem um botão de notificação de teste (5 segundos) visível apenas no app nativo.
- **Validação em aparelho físico é obrigatória.** O navegador não dispara alarmes nem notificações nativas.

## Dados & IA

Tudo é processado e salvo localmente neste aparelho. O aplicativo **não** envia dados a servidores e **não** possui integração automática com a API do ChatGPT: o fluxo é manual (copiar/colar ou baixar/escolher arquivo JSON).

### Formato de intercâmbio (`organization_data`)

```json
{
  "format": "central-rotina",
  "version": 1,
  "type": "organization_data",
  "exportedAt": "2026-12-16T12:00:00.000Z",
  "source": "central-rotina",
  "scope": "all",
  "data": {
    "tasks": [],
    "routines": [],
    "events": [],
    "habits": [],
    "assignments": [],
    "subjects": [],
    "notes": [],
    "workouts": [],
    "alarms": [],
    "planBlocks": [],
    "settings": []
  }
}
```

- `format` deve ser `"central-rotina"`; `version` é `1` (versões mais novas são rejeitadas com orientação para atualizar o app).
- `data` contém listas; cada categoria é opcional. Também é aceito um objeto simples na raiz com essas listas (ex.: `{ "tasks": [...], "events": [...] }`) e JSON dentro de bloco markdown ```` ```json ```` com texto ao redor — útil para respostas do ChatGPT.
- Datas em `AAAA-MM-DD` e horários em `HH:mm` (24h). Valores em português e sinônimos comuns (`titulo`, `prazo`, `prioridade`, `urgente`, `estudos`, `prova`, `pausa`…) são normalizados. Datas inválidas viram aviso (e `null` quando aplicável), prioridades/categorias desconhecidas caem no padrão.
- Campos principais por categoria (todos com `title`/`name` obrigatório; itens sem título ou inválidos geram erro na prévia e não bloqueiam os demais):
  - **tasks**: `title`, `description`, `category` (`school|study|home|personal|workout|other`), `priority` (`low|medium|high|urgent`), `status` (`pending|in_progress|completed|postponed|cancelled`), `dueDate`, `dueTime`, `estimatedMinutes`, `subtasks: [{ title, completed }]`.
  - **routines**: `title`, `description`, `daysOfWeek` (0=domingo … 6=sábado), `activities: [{ title, startTime, endTime, kind: focus|study|meal|exercise|rest|custom, notes }]`.
  - **events**: `title`, `type` (`class|exam|assignment|appointment|workout|personal|other`), `startDate`, `startTime`, `endTime`, `location`, `description`.
  - **habits**: `name`, `category`, `frequency` (`daily|weekly`), `weekdays`, `time`, `targetCount`.
  - **assignments**: `title`, `subjectName` (disciplina criada automaticamente se não existir), `dueDate`, `priority`, `status` (`not_started|in_progress|waiting|review|completed|delivered`), `steps: [{ title, completed }]`.
  - **subjects**: `name`, `teacherName`, `minGrade`, `grades: [{ name, score, maxScore, weight }]`.
  - **notes**: `title`, `content`, `category`, `tags`, `pinned`.
  - **workouts**: `name`, `weekday`, `exercises: [{ name, setsCount, reps, weight }]`.
  - **alarms** / **planBlocks** / **settings**: exportados e importáveis; o tema não é alterado pela importação.

### Exportar

- Escopos: **Tudo**, **Somente tarefas**, **Somente rotinas**, **Somente hábitos**, **Somente compromissos**, **Somente informações acadêmicas** (disciplinas, notas, frequência, trabalhos) ou **Por período** (datas inicial/final).
- **Baixar JSON** (envelope acima), **Copiar JSON**, **Baixar CSV** (separado por `;`, com BOM e acentuação, compatível com Excel pt-BR; colunas padronizadas por categoria: categoria, identificador, título, data, horário, prioridade, status, detalhes).

### Preparar para o ChatGPT

- O botão **Preparar prompt** monta um texto com as instruções do formato, um retrato dos dados atuais (envelope `organization_data`) e o seu pedido opcional (ex.: "distribua minhas tarefas atrasadas em blocos de 30 a 50 minutos sem mudar os prazos").
- Copie o prompt, cole no ChatGPT, peça o que precisa e traga o JSON devolvido para **Importar do ChatGPT**. Nada é enviado automaticamente.
- O botão **Preparar prompt completo (todas as áreas)** gera um prompt com o **backup completo atual** (projetos, finanças, desenvolvimento, lazer, diário, bloqueios fixos, caixa de entrada, preferências e todas as demais tabelas), o dicionário de colunas e regras. A IA responde outro JSON `full_backup`, que deve ser restaurado em **Backup completo** (a restauração substitui os dados atuais).
- O botão **Gerar tudo com IA (prompt mestre)** pede à IA para criar **absolutamente todos os dados** de todas as tabelas (estudos/notas/frequência, tarefas, projetos, rotinas, bloqueios, hábitos, treinos, finanças, desenvolvimento, lazer, diário, caixa de entrada, plano, alarmes, anotações, histórico e preferências), com metas mínimas por tabela e baseado no perfil/rotina reais (IFBA, férias, 2º ano, programação, treinos, igreja e sono). Também devolve um `full_backup` para restaurar.
- O arquivo **`/central-rotina-ia.json`** (baixável em Dados & IA) descreve tudo o que o app comporta e recebe: rotas, módulos, tabelas, colunas, enums, preferências, formato de intercâmbio, formato de backup e prompts prontos.

### Importar do ChatGPT

1. Cole o JSON (ou parte da resposta) ou escolha um arquivo `.json` e clique em **Analisar prévia**.
2. A prévia valida formato/versão, mostra erros e avisos por item/categoria, duplicatas dentro do arquivo e as categorias encontradas com suas contagens. Você escolhe quais categorias importar.
3. Escolha o modo:
   - **Adicionar**: inclui somente registros novos; itens que já existem (mesma chave de duplicidade) são ignorados. Nada é sobrescrito.
   - **Atualizar**: registros que correspondem a um item existente são atualizados com os dados do arquivo; os demais são adicionados. Exige marcar a ciência na confirmação.
   - **Substituir**: remove os registros atuais **apenas das categorias selecionadas** e insere os do arquivo. Exige confirmação explícita com caixa de ciência. As demais categorias não são tocadas.
4. A revisão lista cada ação (`Adicionar`, `Atualizar`, `Ignorar`, `Remover`) com categoria, item e motivo. Só ao clicar em **Revisar e confirmar importação** e depois **Confirmar e importar** as alterações são gravadas.
5. A gravação ocorre em uma única transação (`db.batch`); em caso de falha, nada é parcialmente salvo. Ao final é exibido o relatório (adicionados, atualizados, ignorados, removidos) e as telas são recarregadas.

Chaves de duplicidade: tarefas e trabalhos usam título normalizado + prazo; eventos usam título + data + horário inicial; hábitos, rotinas, disciplinas e treinos usam o nome/título normalizado; anotações usam título + início do conteúdo; alarmes usam rótulo + horário + dias; notas usam nome; blocos do plano usam data + início + título.

### Backup completo e restauração

- Em **Dados & IA → Backup completo** (ou em Configurações) é possível **baixar um backup completo** no envelope:

```json
{
  "format": "central-rotina",
  "version": 1,
  "type": "full_backup",
  "exportedAt": "2026-12-16T12:00:00.000Z",
  "source": "central-rotina",
  "data": { "tables": { "tasks": [], "routines": [], "routine_activities": [], "routine_logs": [] } }
}
```

- O backup inclui todas as tabelas: preferências, blocos do plano, tarefas, subtarefas, eventos, disciplinas, regras de avaliação, notas, frequência, trabalhos, etapas, hábitos, registros de hábitos, alarmes, anotações, treinos, exercícios, sessões, rotinas, atividades de rotina e registros de rotina.
- A restauração aceita apenas `type: "full_backup"`, valida versão, estrutura e registros antes de qualquer alteração (arquivos de `organization_data` são rejeitados com orientação para usar a importação). Linhas que não sejam objetos, fiquem sem `id`/`key`, tenham id numérico vazio, sejam duplicadas ou tenham nomes de coluna inválidos são ignoradas com aviso na lista de problemas; na restauração, colunas desconhecidas em relação ao schema atual são descartadas e listadas no resultado. A tela mostra a contagem por tabela e exige confirmação com caixa de ciência. Ela **substitui todos os dados atuais** em uma única transação, recarrega as telas, roda a checagem de integridade e informa referências órfãs ou avisos. Antes de confirmar, dá para **baixar o backup do estado atual** para voltar atrás se precisar.
- **Verificar integridade do banco** examina referências entre tabelas e informa contagens e eventuais referências órfãs.
- Para recomeçar do zero no navegador, limpe a chave `central_rotina_sqlite_v1` do `localStorage`.

## Estrutura

```text
src/
  app/          bootstrap e rotas
  components/   componentes compartilhados (BottomNav, SmartPlanCard, etc.)
  components/ui primitivas do design system (PageHeader, Modal, Field, EmptyState, ...)
  hooks/        hooks de UI (status de salvamento, módulos recentes)
  database/     adapter SQLite, schema, migrações e batch transacional
  features/     componentes de tarefas
  layouts/      shell desktop/mobile (AppLayout)
  pages/        telas dos módulos (inclui PlanningPage, DataPage)
  services/     regras e acesso a dados (smartPlanner, routineEngine, dataTransfer, backup, ...)
  stores/       estado Zustand
  styles/       tokens e estilos globais
  types/        tipos TypeScript
  utils/        datas, rótulos e helpers
android/        projeto Android gerado pelo Capacitor
```

## Limitações conhecidas

- Notificações/alarmes reais só no Android; no navegador o cadastro fica salvo, mas não dispara.
- Soneca e ações personalizadas de alarme ainda não implementadas.
- O motor de organização é local e baseado em regras (sem IA generativa ou serviço externo). O ChatGPT entra apenas como copiar/colar manual.
- A verificação de integridade do backup cobre referências entre tabelas; não é um teste de hardware/armazenamento.
- As fotos do Glow Up ficam no IndexedDB do aparelho e **não entram no backup JSON**; limpar os dados do site apaga tudo (inclusive as fotos).
- Se o navegador não permitir IndexedDB (modo privado antigo), o banco web cai para o `localStorage`, com o limite de ~5 MB.
- Cobertura de testes automatizados cobre prioridades, motor do plano do dia (incluindo demanda x tempo livre e sobrecarga), motor de rotinas e carga do dia, parsing/plano de importação, CSV, prompt do ChatGPT, leitura/validação de backup, identidade/hábitos, **interpretação de frases, prévia, ambiguidade e execução/desfazer de ações do assistente**, lixeira de exclusões recentes e as primitivas de UI (modal, campo, estado vazio, anúncio de status e diálogo de confirmação); o restante foi validado por build, tipos e uso no navegador (Android nativo depende de aparelho físico).
- O assistente entende português por regras (datas, horas, prioridade e verbos de ação); frases ambíguas ou sem alvo claro recebem uma pergunta com opções, nunca uma ação sobre a tarefa errada. A confirmação é sempre obrigatória antes de criar, concluir ou adiar.
- Exclusões recentes restauram tarefas (com subtarefas) e eventos, e a lixeira global em Dados & IA também restaura anotações; ficam limitadas aos últimos 8 registros no aparelho e não entram no backup. Exclusões de trilhas de estudo, projetos, hábitos, trabalhos, disciplinas e itens da Biblioteca ainda não têm restauração: usam o diálogo de confirmação e dependem do backup para voltar.
- Avisos de alterações não salvas cobrem tarefas, eventos, anotações, projetos, trabalhos, temas e personalização; formulários de outros módulos (Biblioteca, Finanças, Hábitos em alguns fluxos) ainda podem fechar sem o diálogo. Fluxos destrutivos fora de Dados/Histórico e dos módulos citados ainda podem usar `confirm()` do navegador.
- O terminal retrô, o mascote sazonal e o segredo da sala 1400 são locais e não entram no backup; o terminal não tem comandos de escrita por decisão de segurança. O parser de Markdown é próprio e cobre o essencial (títulos, listas, caixas, citações, código, ênfase, riscado, links http/https/mailto e wikilinks), sem tabelas, imagens embutidas ou HTML.
- O modo foco e o layout de mesa das Anotações dependem de tela/teclado; no celular o app mantém os cartões e a navegação inferior. A verificação em aparelho Android físico segue pendente. As capturas “depois” feitas no navegador (viewport 1000×700) estão em `docs/capturas/`; não há capturas “antes” nem da mesa de Anotações em tela ≥1024 px.

## Personalização e temas

- **Personalizar** (`/personalizar`): seções de Aparência (paletas, cor de destaque e cor secundária, fundo, aparência dos cartões, opacidade das superfícies, fonte, tamanho, densidade, arredondamento, sombras, bordas, animações, prévia ao vivo e aviso de contraste do destaque), Painel (vários painéis, renomear/duplicar/excluir, ordem/visibilidade/tamanho dos widgets e modelos salvos), Navegação, Comportamento (página inicial, semana, reduzir movimento), Assistente (nome, avatar, tom, tamanho, proatividade, permissões e comandos personalizados), Notificações (categorias, antecedência, silêncio, repetição, prioridade, som/vibração), Módulos (Agenda, Tarefas, Hábitos, Estudos, Finanças) e Perfis (Letivo, Férias, Semana de provas, Trabalho, Pessoal e Personalizado). Alterações ficam em rascunho com prévia; **Aplicar** salva, **Descartar** volta ao salvo, **Desfazer última aplicação** reverte e **Restaurar padrões** exige confirmação. Sugestões de perfil (ex.: férias em dezembro) nunca são aplicadas sozinhas.
- **Temas** (`/temas`): galeria com prévia real isolada (sidebar, painel, tarefas, agenda, hábitos, gráfico, botões e badges), filtros (todos/instalados/disponíveis/favoritos/meus temas), favoritar, aplicar, remover e restaurar o padrão. Temas oficiais (13): Aurora (padrão), Sereno (id `minimal`, minimalista e calmo), Vibrante (id `vibrante`, papel quente com rosa-magenta e pêssego), Hello Kitty/Kawaii, Dark, Light, Glassmorphism (Glass), Liquid Glass, Cyberpunk, Cozy/Beige, Lavender, AMOLED e Fluent/Windows. Cada tema não muda só a cor de destaque: cartões, botões, entradas, navegação ativa, títulos, sombras, raio e tipografia têm acabamento próprio (por exemplo, Sereno usa filete inferior nos campos e zero sombra; AMOLED usa preto real e luz só no essencial; Glass usa camadas translúcidas com bordas de luz; Vibrante usa botões em pílula e navegação ativa preenchida). O editor cria temas próprios com cores, gradiente CSS, papel de parede (imagem até 1,5 MB), fontes, transparência, blur, cartões, botões, ícones, raio, sombras e velocidade das animações; temas podem ser exportados/importados em JSON.
- **Arquitetura**: tokens centralizados em `src/services/customization.ts` viram variáveis CSS e atributos `data-*` no elemento raiz; o CSS em `src/styles/index.css` consome esses tokens, sem componentes duplicados por tema. Trocar de tema não altera dados nem preferências. Aparência padrão usa o tema ativo; "Meus ajustes de aparência por cima do tema" ativa cor de destaque, cor secundária, estilo de cartão, opacidade das superfícies, raio, fonte, sombra e animação próprios. Preferências antigas (`accent_color`, `ui_density`, `ui_bg`, `ui_style`, `assistant_name`, `nav_hidden`, `dash_layout`) são lidas como fallback e mantidas em sincronia ao aplicar; tudo fica na tabela `settings` (chave `customization`) e entra no backup.
- **Limites**: notificações seguem as preferências salvas e os perfis, mas não criam alarmes novos nem disparam com o app fechado no navegador; no Android dependem das permissões e do sistema. Wallpaper e temas próprios usam o armazenamento local (IndexedDB/localStorage). `prefers-reduced-motion` e "Reduzir movimento" desligam animações; navegadores sem `backdrop-filter` recebem fundo opaco nos cartões.

## Identidade visual, marca transparente e Meu dia

- **Marca sem placa:** `BrandMark` desenha só o mostrador de dia (anel aberto + ponteiro) em SVG transparente, com o anel na cor de destaque e o ponto central na tinta do texto, legível em temas claros e escuros. Saiu o quadrado arredondado escuro que existia na barra lateral, no topo do celular, na abertura, em Créditos e no splash estático do `index.html`. O favicon `public/icon.svg` também é transparente e troca de cor por `prefers-color-scheme`; `favicon-32.png` é regerado transparente por `scripts/generate-icons.py`, enquanto `icon-180/192/512.png` continuam como ícones de instalação PWA com fundo próprio.
- **Meu dia reorganizado:** cabeçalho mais enxuto (data, saudação, resumo real, Assistente, Capturar) → **captura rápida** em destaque com exemplos clicáveis, atalho `C` para focar o campo (sem conflitar com a paleta em `Ctrl+K`; `N` abre a folha completa), prévia do que será interpretado e confirmação ao salvar → **próxima atividade** com identidade própria (trilho lateral por tom, selos de horário/duração/prioridade, motivo, abrir, concluir/adiar quando é tarefa e atalho para o assistente) → eventos e tarefas do dia, alertas, hábitos, próximos dias e projetos. A captura rápida não depende mais do widget de foco estar visível.
- **Linha do tempo mais clara:** horários tabulares e estados distintos para concluído (título riscado, opacidade menor), atual (fundo tintado, filete lateral, selo “Agora”) e futuro (horário mais suave), sem inventar horários. Em telas pequenas a grade se ajusta e o botão de adicionar ocupa a largura da linha.
- **Movimento e acessibilidade:** seções entram com deslize curto e opacidade, botões e campos têm foco visível, alvos de toque da navegação têm pelo menos 44 px, e `prefers-reduced-motion` desliga as animações novas. Detalhes em `docs/IDENTIDADE-VISUAL.md`.

## Nomes, sons, organizador do dia e música

- **Nomes**: `parseIdentity` normaliza espaços repetidos e limita `user_name` (60), `workspace_name` (40), `assistant_name` (24) e `user_tagline` (80) sem alterar maiúsculas ou acentos. O cartão de identidade salva ao sair do campo e ao fechar a tela (sem perder o que foi digitado), a saudação do painel usa a mesma regra do `greetingLine`, e o apelido do Meu Espaço também atualiza o nome da saudação. O nome do assistente fica sincronizado entre `assistant_name` e a personalização avançada.
- **Sons**: `src/services/sound.ts` sintetiza tons curtos com Web Audio (sem arquivos baixados) para captura, conclusão, foco, pausa, erro e toque, combinados com vibração quando o aparelho suporta. Respeita `sound_enabled` e `haptics_enabled`; o interruptor fica em Ajustes → Conforto e visual. Sem gesto do usuário ou sem Web Audio, a chamada falha em silêncio e informa que o recurso não está disponível.
- **Organizador do dia**: `src/services/organizer.ts` é só leitura e monta um resumo (atrasadas, entregas nos próximos 3 dias, tarefas de hoje, hábitos pendentes) com motivo e atalho. Aparece no painel e pode ser enviado ao assistente (`assistant:ask`); nada é concluído ou adiado sem prévia e confirmação. O assistente ganhou a intenção “organizar/planejar o dia” e, quando não entende a frase, procura em tarefas, notas, projetos, trabalhos, disciplinas e eventos locais.
- **Música**: a playlist selecionada ganhou capa e cabeçalho próprios, resumo de totais e faixa “tocando agora” destacada; o player continua sendo o embed oficial e o app só organiza links, favoritos e histórico local.
