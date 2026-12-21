# ORBE — relatório da rodada de 20/12/2026

## 1. Resumo

Esta rodada partiu da auditoria do próprio código e fechou a evolução para **ORBE — Sua vida, conectada.** com foco em três frentes pedidas: **segundo cérebro nas Anotações**, **modo computador** e **easter eggs**, além de confiabilidade e documentação. Tudo foi verificado com `npx tsc --noEmit`, Vitest, build de produção, `npx cap sync android` e uma passagem real pelo app no navegador (viewport 1000×700).

> A escolha do nome ORBE é uma recomendação conceitual, sem garantia de disponibilidade de marca ou domínio. Os identificadores internos (`central-rotina`, `com.centralderotina.app`, chaves `central_rotina_*`, banco `central_rotina`) foram mantidos de propósito para preservar dados e backups.

## 2. O que foi encontrado na auditoria

- Anotações era um editor `textarea` simples em cartões: sem pré-visualização, sem formatação, sem wikilinks, sem backlinks e sem grafo. O campo `item_links` já existia para anotações, mas o reverso só aparecia em Projetos, Disciplinas e Biblioteca.
- A paleta (`Ctrl+K`) buscava em 12 grupos e tinha ações rápidas, mas não tinha modo comando; não havia diálogo de atalhos, modo foco, terminal retrô nem mascote sazonal.
- Tarefas, Agenda, Anotações e Projetos já avisavam sobre alterações não salvas; **Trabalhos não**.
- A lixeira global em `Dados & IA → Lixeira` já cobria tarefas, eventos e anotações.
- A conquista secreta existente era a Coruja, nos Créditos. O plano (`docs/PLANO-EXPERIENCIA-COMPLETA.md`) deixava “mascote sazonal” e “terminal retrô” para depois.

## 3. O que foi implementado

### 3.1 Segundo cérebro (Anotações)

- **Markdown seguro próprio** (`src/utils/markdown.tsx`): títulos, parágrafos, listas, listas numeradas, caixas `- [ ]`/`- [x]`, citações, código inline e cercado, separador, negrito, itálico, riscado, links `http(s)`/`mailto` e wikilinks. Renderiza em React, sem `dangerouslySetInnerHTML`; HTML escrito na nota vira texto e esquemas como `javascript:` são ignorados.
- **Wikilinks e backlinks** (`src/services/knowledge.ts`): `[[Título]]`, `[[Título|apelido]]` e `[[Título#seção]]`, com resolução sem diferenciar maiúsculas, acentos e espaços extras. Backlinks por wikilink e, separadamente, por menção ao título (4+ caracteres). Autocompletar ao digitar `[[` (`src/utils/noteEditor.ts`), com teclado e lista acessível.
- **Relações bidirecionais**: `NoteRelations` na nota e `LinkedKnowledge` (“Conhecimento vinculado”) em Projetos, Disciplinas, Biblioteca, Tarefas, Agenda e Trabalhos. Deep links `?note=<id>` e `?item=<id>`.
- **Mapa de conexões** (`src/components/KnowledgeGraph.tsx`): grafo SVG com layout determinístico em anéis (anotações, Biblioteca, entidades), arestas de vínculo, wikilink e wikilink não resolvido (fantasma tracejado, limitado a 40), filtros por tipo com contagem, destaque de vizinhos por hover/foco, painel do nó selecionado, abertura por clique/teclado e criação de nota fantasma com confirmação. Atualiza ao receber `orbe:links-changed`.
- **Mesa de trabalho no desktop** (`src/pages/NotesPage.tsx`): a partir de 1024 px, explorador com busca, categoria, ordenação, tags e lista + editor com barra de formatação e modos Escrever/Dividir/Ler (persistidos em `orbe_note_editor_mode`) + pré-visualização Markdown; a partir de 1536 px, painel de backlinks e tags. No celular, o layout em cartões foi preservado.
- **Editor**: `Ctrl+S` salva, `Ctrl+B`/`Ctrl+I`/`Ctrl+E` formatam a seleção, contagem de palavras, aviso de alterações não salvas e confirmação para descartar/excluir. Excluir nota remove os vínculos (`deleteLinksForItem`); restaurar da lixeira devolve a nota, mas não os vínculos.

### 3.2 Modo computador e melhorias de experiência

- **Diálogo de atalhos** (`?`, botão no topo em telas `xl` ou pela paleta): grupos Global, Anotações e Extras, incluindo a sequência Konami.
- **Modo foco** (`F`, botão no topo ou `> foco` na paleta): esconde a barra lateral, reduz o topo e oculta itens secundários; a preferência fica em `orbe_focus_mode`.
- **Paleta com modo comando**: começar com `>` filtra comandos (nova tarefa, assistente, atalhos, modo foco, mapa de conexões, terminal retrô, alternar tema, Meu Espaço, Temas, Personalizar, Configurações, Dados & IA) sem confundir com busca ou criação de tarefa. `Ctrl+K`, `/`, `N`, `Esc` e a criação de tarefa pela busca continuam iguais.
- **Confiabilidade**: Trabalhos ganhou aviso de alterações não salvas (diálogo + aviso do navegador). Tarefas, Agenda e Trabalhos mostram “Conhecimento vinculado” ao editar. Nenhum formato de dado ou backup foi alterado.

### 3.3 Easter eggs

- **Terminal retrô** (`src/services/retroTerminal.ts`, `src/components/RetroTerminal.tsx`): abre pelo código Konami (↑↑↓↓←→←→BA) fora de campos de texto, pela paleta (`> terminal`) ou pelo botão nos Créditos. Lê dados reais do aparelho (tarefas, anotações, eventos dos próximos 60 dias, Biblioteca e vínculos). Comandos: `ajuda`, `hoje`, `tarefas`, `notas`, `agenda`, `buscar <termo>` (sem acento), `ir <lugar>`, `tema`, `foco`, `mascote`, `data`, `orbe`, `eco`, `limpar`, `sair` e `1400`. Tem histórico (↑/↓), autocompletar (Tab) e visual de fósforo. **Nenhum comando cria, conclui, apaga ou altera tarefas, notas, eventos, Biblioteca ou finanças**; `tema` e `foco` só mexem em preferências visuais e `ir` navega.
- **Segredo da sala 1400**: o comando `1400` grava `orbe_easter_1400=1` apenas na primeira vez e informa que o registro é local; os Créditos mostram “Sala 1400 encontrada”.
- **Mascote sazonal** (`src/services/season.ts`, `src/components/SeasonalMascot.tsx`): nos Créditos; estação do ano no hemisfério sul (verão dez–fev, outono mar–mai, inverno jun–ago, primavera set–nov), ícones de traço do `lucide-react`, frase curta e respeito a `prefers-reduced-motion`.
- **Console**: arte curta com a marca e pista dos atalhos ao abrir o app.
- A conquista secreta Coruja foi mantida.

### 3.4 Rebranding e ajuda

- Rebranding ORBE em `index.html`, manifest, service worker (`orbe-v3`, limpeza de caches antigos), `capacitor.config.ts`, Android (`strings.xml`), textos, sinais de calendário e créditos; o nome do espaço continua personalizável.
- Central de Ajuda atualizada: tópico ampliado de Anotações/segundo cérebro, novo tópico “Modo computador”, atalhos, glossário (wikilink/backlink, modo foco, paleta de comandos) e FAQ corrigida sobre a lixeira (tarefas, eventos e anotações) e os segredos.

## 4. Evidências de verificação

| Verificação | Resultado |
| --- | --- |
| `npx tsc --noEmit` | exit 0, sem erros |
| `npx vitest run` | **47 arquivos / 321 testes passando** (antes desta rodada: 41 / 291) |
| `npm run build` | exit 0; `dist/` gerado com `index.html` ORBE e pós-build conferindo 8 assets |
| `npx cap sync android` | exit 0; assets copiados e 2 plugins encontrados (`sqlite`, `local-notifications`) |
| Navegador real (viewport 1000×700, dados de exemplo) | sem erros no console em `/`, `/anotacoes`, `/anotacoes?view=connections` e `/creditos`; apenas os avisos conhecidos do React Router v7 |

Novos testes desta rodada: `knowledge` (7), `markdown` (4), `noteEditor` (6), `shortcuts` (3), `season` (2), `retroTerminal` (8).

### 4.1 O que foi conferido no navegador

- `/anotacoes`: 5 anotações de exemplo, filtros de tags e cartões (a janela de 1000 px fica abaixo do breakpoint de 1024 px, então o layout desktop não aparece nela).
- `?`: diálogo de atalhos com os três grupos.
- Konami: terminal abriu; `hoje` mostrou “Tarefas para hoje ou atrasadas: 0” e “Compromissos de hoje: 1 — 09:00 Igreja”; `buscar rotina` achou 2 anotações; `mascote` mostrou “Verão”; `1400` registrou o segredo local.
- `Ctrl+K` + `>foco`: filtrou “Modo foco”; Enter escondeu a barra lateral e gravou `orbe_focus_mode=1` (revertido para `0` ao final do teste).
- `/anotacoes?view=connections`: grafo SVG com 5 anotações e “5 itens · 0 conexões”.
- `/creditos`: “Sala 1400 encontrada” e botão “Abrir terminal retrô” presentes.
- O `localStorage` do navegador de teste foi limpo após a verificação (`orbe_easter_1400` removido e modo foco desligado).

### 4.2 Capturas (“depois”, viewport 1000×700)

- `docs/capturas/anotacoes-tela-1000.jpeg` — Anotações no layout abaixo de 1024 px.
- `docs/capturas/atalhos.jpeg` — diálogo de atalhos.
- `docs/capturas/terminal-retro.jpeg` — terminal retrô com comandos reais.
- `docs/capturas/paleta-comandos.jpeg` — paleta em modo comando (`>foco`).
- `docs/capturas/modo-foco.jpeg` — página com a barra lateral escondida.
- `docs/capturas/mapa-conexoes.jpeg` — visão “Conexões”.

Não há capturas “antes” (o código anterior não foi capturado) nem da mesa de Anotações em ≥1024 px, porque a janela do navegador disponível não pôde ser redimensionada.

## 5. O que ficou parcial ou pendente (sem declarar concluído)

| Item | Situação |
| --- | --- |
| Mesa de Anotações em telas ≥1024 px | Implementada e tipada, mas **não verificada visualmente** em viewport largo nesta rodada |
| Capturas “antes” e em tela larga | Pendentes |
| Teste em aparelho Android físico / `cap run` | Pendente (só `cap sync` foi executado) |
| Acessibilidade automatizada (ex.: Lighthouse) e leitor de tela | Pendentes; houve apenas inspeção manual de foco/teclado na paleta e no terminal |
| Lixeira/restauração | Só tarefas, eventos e anotações; Projetos, Disciplinas, Trabalhos, Hábitos, trilhas e Biblioteca continuam com exclusão definitiva após confirmação e dependem de backup |
| Avisos de alterações não salvas | Cobrem tarefas, eventos, anotações, projetos, trabalhos, temas e personalização; faltam em formulários de Biblioteca, Finanças e alguns fluxos de Hábitos |
| Markdown | Sem tabelas, imagens embutidas, HTML ou rolagem sincronizada; renomear uma nota não reescreve wikilinks em outras notas |
| Fluxos destrutivos fora dos módulos citados | Alguns ainda usam `confirm()` do navegador |
| “Mil e quatrocentas melhorias” | Tratado como pedido de polimento amplo; o que foi entregue é o que está listado aqui, não uma contagem literal |
| OAuth, sincronização automática, notificação com app fechado, widgets Android | Seguem dependendo de backend e/ou código nativo, como antes |
| Console do navegador | O aviso de abertura do app não foi verificado automaticamente nesta rodada; a implementação está em `src/app/App.tsx` |

## 6. Documentos atualizados

- `README.md` — funcionalidades, modo computador, easter eggs, limitações e capturas.
- `docs/EXPERIENCIA-COMPUTADOR.md` — detalhamento do modo computador, atalhos, easter eggs e verificação.
- `docs/PLANO-EXPERIENCIA-COMPLETA.md` — linhas de segundo cérebro, easter eggs, confiabilidade, entrega e modo computador.
- `docs/AUDITORIA-E-ROADMAP.md` — seção 10 com a execução desta rodada.
- `docs/IDENTIDADE-VISUAL.md` — decisões visuais do segundo cérebro, grafo, modo foco, terminal e mascote.
- `docs/RELATORIO-2026-12-20.md` — este relatório.
