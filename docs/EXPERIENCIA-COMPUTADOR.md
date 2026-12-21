# ORBE — modo computador, atalhos e easter eggs

Atualizado em 20/12/2026. Este documento registra o que foi auditado, o que foi implementado nesta rodada e o que continua pendente. Nada aqui afirma funcionamento em aparelho físico ou teste visual que ainda não foi executado.

## 1. Ponto de partida (auditoria)

Antes de mexer, o estado encontrado era:

- `NotesPage` era um editor de `textarea` simples com cartões, sem pré-visualização, sem barra de formatação, sem wikilinks, sem backlinks e sem grafo. O campo de vínculos `item_links` já existia para anotações, mas o reverso só aparecia em Projetos, Disciplinas e Biblioteca.
- A paleta (`Ctrl+K`) tinha busca em 12 grupos e ações rápidas, mas não tinha modo comando nem atalhos de desktop além de `N`, `/` e `Ctrl+K`.
- Não havia diálogo de atalhos, modo foco, terminal retrô nem mascote sazonal. A conquista secreta existente era a Coruja, nos Créditos.
- A lixeira global em `Dados & IA → Lixeira` já cobria tarefas, eventos e anotações. Projetos, disciplinas, trabalhos, hábitos, trilhas e Biblioteca continuavam com exclusão definitiva após confirmação.
- Tarefas, Agenda, Anotações e Projetos já avisavam sobre alterações não salvas; Trabalhos não avisava.

## 2. O que foi implementado

### 2.1 Segundo cérebro em Anotações

Arquivos principais: `src/services/knowledge.ts`, `src/utils/markdown.tsx`, `src/utils/noteEditor.ts`, `src/components/KnowledgeGraph.tsx`, `src/pages/NotesPage.tsx`.

- **Markdown seguro**: renderizador próprio em React, sem `dangerouslySetInnerHTML`. Suporta títulos (até quatro níveis visíveis), parágrafos, listas com marcadores, listas numeradas, caixas `- [ ]`/`- [x]` (somente leitura), citações, código inline, bloco cercado, linha horizontal, negrito, itálico, riscado, links `http(s)`/`mailto` e wikilinks. HTML escrito na nota aparece como texto; `javascript:` e outros esquemas são ignorados.
- **Wikilinks**: `[[Título]]`, `[[Título|apelido]]` e `[[Título#seção]]`. A resolução ignora maiúsculas, acentos e espaços extras. Ao digitar `[[` no editor, aparece uma lista de sugestões (setas, Enter ou Tab completam, Esc fecha). Clicar num wikilink existente abre a nota; num inexistente, pergunta antes de criar.
- **Backlinks**: `noteBacklinks` lista outras notas que citam a atual por wikilink e, separadamente, as que apenas mencionam o título no texto (menções só contam para títulos com 4+ caracteres normalizados). A própria nota nunca entra.
- **Relações e conhecimento vinculado**: `LinkedKnowledge` foi adicionado a Tarefas, Agenda e Trabalhos (além de Projetos, Disciplinas e Biblioteca), então notas e materiais vinculados aparecem dos dois lados.
- **Editor confortável**: barra de ferramentas (negrito, itálico, título, lista, lista de tarefas, citação, código inline, bloco de código, link, separador), modos Escrever/Dividir/Ler persistidos em `orbe_note_editor_mode`, `Ctrl+B`, `Ctrl+I`, `Ctrl+E`, `Ctrl+S` e contagem de palavras na pré-visualização.
- **Mapa de conexões**: grafo em SVG com layout determinístico em anéis (notas no centro, itens da Biblioteca e entidades por fora), arestas de vínculo, wikilink e wikilink não resolvido (fantasma tracejado). Tem filtros por tipo com contagem, destaque de vizinhos ao passar o mouse ou focar, seleção por clique/Enter e painel lateral com vizinhos e botão para abrir o registro. O layout não usa física aleatória: o mesmo grafo gera sempre a mesma imagem.
- **Mesa de trabalho no desktop**: a partir de 1024 px, explorador fixo à esquerda (busca, categoria, ordenação, tags e contagem), área central com o editor e, a partir de 1536 px, painel direito de backlinks/menções. O layout de celular/tablet em cartões foi preservado.
- **Deep links**: `/anotacoes?note=<id>` abre a nota em edição e `/anotacoes?view=connections` abre o mapa.

### 2.2 Modo computador

Arquivos principais: `src/layouts/AppLayout.tsx`, `src/components/SearchCommand.tsx`, `src/components/ShortcutsDialog.tsx`, `src/services/shortcuts.ts`, `src/hooks/useMediaQuery.ts`, `src/styles/index.css`.

- **Diálogo de atalhos** (`?` ou paleta): lista os atalhos em três grupos (Global, Anotações, Extras), com a sequência do código Konami no grupo Extras.
- **Modo foco** (`F` ou botão no topo): esconde a barra lateral, reduz a altura do topo e oculta itens secundários do cabeçalho. A preferência fica em `orbe_focus_mode`; o botão permanece visível para sair. No celular o botão não aparece.
- **Paleta com modo comando**: começar com `>` filtra os comandos em vez de buscar ou criar tarefa. Comandos disponíveis: nova tarefa, assistente, atalhos, modo foco, mapa de conexões, terminal retrô, alternar tema, Meu Espaço, Temas, Personalizar, Configurações e Dados.
- **Botões de desktop**: modo foco e atalhos no cabeçalho (visíveis a partir de `lg`/`xl`), mantendo captura rápida, busca, tema e notificações.
- Atalhos anteriores preservados: `Ctrl+K`, `/`, `N`, `C` (captura rápida do painel), `assistant:open`, `quick-add:open`.

### 2.3 Confiabilidade

- **Trabalhos** agora avisam sobre alterações não salvas no formulário (diálogo “Descartar alterações?”) e no fechamento/recarregamento da aba, usando `useUnsavedChanges`.
- **Tarefas, Agenda e Trabalhos** exibem “Conhecimento vinculado” quando o registro está em edição.
- A lixeira global continua cobrindo tarefas, eventos e anotações; nenhum dado ou formato de backup foi alterado nesta rodada.

### 2.4 Easter eggs

Arquivos principais: `src/services/retroTerminal.ts`, `src/components/RetroTerminal.tsx`, `src/services/season.ts`, `src/components/SeasonalMascot.tsx`, `src/pages/CreditsPage.tsx`, `src/app/App.tsx`.

- **Terminal retrô**: abre pelo código Konami (↑↑↓↓←→←→BA) fora de campos de texto, pela paleta (`> terminal`) ou pelo botão nos Créditos. Lê tasks, notas, eventos dos próximos 60 dias, Biblioteca e vínculos direto dos serviços locais. Comandos: `ajuda`, `hoje`, `tarefas`, `notas`, `agenda`, `buscar <termo>`, `ir <lugar>`, `tema`, `foco`, `mascote`, `data`, `orbe`, `eco`, `limpar`, `sair` e `1400`. Tem histórico com ↑/↓, autocompletar com Tab e visual próprio. Nenhum comando cria, conclui, apaga ou altera tarefas, notas, eventos, Biblioteca ou finanças.
- **Sala 1400**: o comando `1400` grava `orbe_easter_1400=1` no `localStorage` apenas na primeira vez e avisa que o registro é local; os Créditos mostram o achado.
- **Mascote sazonal**: componente discreto nos Créditos. Usa a estação do ano no hemisfério sul (verão dez–fev, outono mar–mai, inverno jun–ago, primavera set–nov), ícones de traço do `lucide-react`, frase curta por estação e respeita `prefers-reduced-motion`.
- **Console**: o app imprime uma arte curta com a marca e uma pista dos atalhos ao abrir.
- A conquista secreta Coruja existente foi mantida.

## 3. Atalhos

| Atalho | Ação |
| --- | --- |
| `Ctrl+K` ou `/` | Busca global e paleta de comandos |
| `>` na paleta | Modo comando |
| `N` | Captura rápida |
| `?` | Diálogo de atalhos |
| `F` | Alternar modo foco |
| `Esc` | Fechar diálogos, folhas e menus |
| `Ctrl+S` | Salvar anotação em edição |
| `Ctrl+B` / `Ctrl+I` / `Ctrl+E` | Negrito / itálico / código inline |
| `[[` | Autocompletar wikilink |
| Konami | Abrir terminal retrô |

## 4. Testes e verificação

- Novos testes unitários: `knowledge` (7), `markdown` (4), `noteEditor` (6), `shortcuts` (3), `season` (2), `retroTerminal` (8).
- `helpContent.test.ts` foi mantido e a Central de Ajuda ganhou tópicos sobre Anotações/segundo cérebro, Modo computador, atalhos e uma FAQ sobre os segredos.
- **Verificação no navegador (20/12/2026, viewport 1000×700, dados de exemplo do app)**:
  - `/anotacoes` carregou sem erros no console, com as 5 anotações de exemplo, filtros de tags e cartões (layout de celular, pois a janela tem menos de 1024 px).
  - `?` abriu o diálogo de atalhos com os três grupos e a sequência Konami (`docs/capturas/atalhos.jpeg`).
  - A sequência Konami abriu o terminal retrô; os comandos `hoje`, `buscar rotina`, `mascote` e `1400` devolveram dados reais (1 compromisso “09:00 Igreja”, 2 anotações encontradas, estação Verão e o segredo local) e o terminal mostrou o histórico na tela (`docs/capturas/terminal-retro.jpeg`). O `1400` só foi registrado no `localStorage` do navegador de teste e foi limpo depois.
  - `Ctrl+K` seguido de `>foco` filtrou o comando “Modo foco”; Enter executou o comando, escondeu a barra lateral e gravou `orbe_focus_mode=1` (`docs/capturas/paleta-comandos.jpeg` e `docs/capturas/modo-foco.jpeg`). O estado foi revertido ao final.
  - `/anotacoes?view=connections` desenhou o grafo SVG com as 5 anotações e contadores “5 itens · 0 conexões” (`docs/capturas/mapa-conexoes.jpeg`).
  - `/creditos` mostrou “Sala 1400 encontrada” e o botão “Abrir terminal retrô”, sem erros no console.
- `npx tsc --noEmit` (exit 0), `npx vitest run` (**47 arquivos / 321 testes**), `npm run build` (exit 0) e `npx cap sync android` (exit 0) executados após todas as edições desta rodada.
- O relatório consolidado está em `docs/RELATORIO-2026-12-20.md`.

## 5. O que continua pendente ou fora de escopo

- Capturas “depois” existem apenas em viewport 1000×700 (ver `docs/capturas/`); não há capturas “antes” nem da mesa de Anotações em ≥1024 px, porque a janela do navegador de teste não permitiu redimensionar. O layout de três colunas foi verificado por tipo e leitura de código, não visualmente.
- Teste em aparelho Android físico, acessibilidade automatizada e leitor de tela.
- Lixeira/restauração para Projetos, Disciplinas, Trabalhos, Hábitos e Biblioteca; hoje esses módulos usam confirmação e dependem do backup para recuperação.
- Avisos de alterações não salvas em todos os formulários restantes (Biblioteca, Finanças, Hábitos em fluxos específicos etc.).
- Markdown com tabelas, imagens embutidas, HTML ou edição lado a lado sincronizada por rolagem.
- Renomear uma nota e atualizar wikilinks em outras notas automaticamente; hoje o wikilink aponta para o título e deixa de resolver se o título mudar.
- OAuth, sincronização automática e notificações com o app fechado continuam dependendo de backend e/ou código nativo, como antes.
- “Mil e quatrocentas melhorias” foi tratado como pedido de polimento amplo, não como uma contagem literal; o que foi entregue está listado acima.
