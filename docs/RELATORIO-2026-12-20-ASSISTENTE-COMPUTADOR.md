# Relatório — Assistente que age no app + Computador como central + Tela 404

Data: 20/12/2026 · App: ORBE — Sua vida, conectada.

## 1. O que foi feito

### 1.1 Assistente que conversa e executa ações do app

Arquivos principais: `src/services/assistant.ts`, `src/services/assistantRunner.ts`, `src/components/AssistantChat.tsx`, `src/services/notes.ts`, `src/services/life.ts`.

Novas intenções reconhecidas em linguagem natural (sempre sobre texto normalizado, sem acento e sem diferenciar maiúsculas):

| Ação | Exemplos | Como funciona |
|---|---|---|
| Criar evento | “agendar dentista amanhã às 10h”, “marcar prova de física sexta às 8h” | Prévia com título, data, hora e tipo inferido (`exam`, `class`, `workout`, `assignment`, `appointment`, `personal`); sem data, pergunta o dia. |
| Criar anotação | “criar nota ideias de presente: caneca, livro, fone” | Separa título e conteúdo por `:`; prévia antes de salvar. |
| Criar projeto | “novo projeto app de receitas até sexta” | Nome + prazo opcional; entra como ativo em Projetos. |
| Criar trabalho | “novo trabalho maquete de geografia para dia 24” | Título, prazo e prioridade; status inicial `not_started`. |
| Registrar finanças | “gastei 25 reais com lanche ontem”, “recebi 100 reais de mesada via pix” | Parser local próprio (sem ciclo com `capture.ts`): tipo, valor (prioriza “R$”/“reais”), categoria por palavra-chave, descrição limpa, data (inclui “ontem”) e método (`dinheiro`, `pix`, `debito`, `credito`). Sem valor, pergunta “Qual foi o valor?”. |
| Marcar hábito | “marquei academia” | Resolve por nome exato antes de parcial; ambiguidade vira opções; se já marcado hoje, avisa e não altera. |
| Excluir | “excluir tarefa lavar louça”, “excluir a anotação viagem”, “cancelar evento dentista” | Sempre com substantivo explícito, prévia, confirmação e Lixeira; desfazer restaura da Lixeira. |
| Adiar para data | “adiar resumo de biologia para sexta” | Calcula os dias a partir do prazo atual (ou hoje); data ≤ prazo atual gera esclarecimento. |
| Navegar | “abrir finanças”, “ir para o caixa de entrada” | Mapa de apelidos para rotas reais; fecha o chat e navega. Área desconhecida recebe resposta de ajuda. |
| Tema e foco | “ativar tema escuro”, “sair do modo foco” | Preferências visuais locais, sem alterar dados. |
| Resumo do dia | “resumo do dia”, “visão geral” | Responde com pendências, atrasos, compromissos, hábitos, trabalhos, notas, saldo e próximo passo sugerido. |

Regras de segurança mantidas: nenhuma ação altera dados antes de **Confirmar**; toda ação confirmada devolve **Desfazer**; ambiguidade gera opções com `followUp` (o texto reenviado ao assistente); nada destrutivo sem confirmação; exclusões vão para a Lixeira; o assistente nunca inventa dados e não altera notas acadêmicas nem lançamentos existentes.

Ajustes de apoio:
- `createNote` (`services/notes.ts`) e `addTransaction` (`services/life.ts`) passaram a retornar o **id criado**, permitindo desfazer (excluir a nota / o lançamento recém-criado).
- `AssistantClarifyPlan.options` virou `AssistantOption[]` (`id`, `title`, `hint?`, `followUp`), usado por todas as ações.
- `AssistantAnswerPlan.ui` permite navegar, trocar tema e ligar/desligar modo foco; `AssistantChat` aplica o efeito, recarrega **todas** as stores (tarefas, eventos, trabalhos, hábitos, notas, projetos) e as listas de finanças/metas após confirmar ou desfazer.
- `AppLayout` voltou a ouvir `assistant:ask` (usado pelo painel) e agora também `search:open`, `focus:set`, `command:open`.

### 1.2 Computador como central principal

Arquivos: `src/layouts/AppLayout.tsx`, `src/components/CommandCenter.tsx` (novo), `src/services/shortcuts.ts`, `src/components/SearchCommand.tsx`, `src/styles/index.css`.

- **Barra de comando (omnibox)** no topo em telas ≥ 1024 px: “Pergunte ao ORBE ou peça uma ação…”, envia direto ao assistente.
- **Central de comando**: novo modal com ações rápidas (perguntar, nova tarefa, busca, anotações, agenda, tarefas, finanças, modo foco, tema, atalhos, terminal), pulso do dia (tarefas de hoje/atrasadas, compromissos, hábitos feitos/programados), áreas recentes e atalhos `G` + tecla. Acessível pelo botão “Central” (≥ 1280 px), pela paleta (`> central`) ou pelo evento `command:open`.
- **Atalhos novos**: `Ctrl+Shift+A` abre o assistente; `G` + `H/T/A/N/F/C/R/P` navega para Meu dia, Tarefas, Agenda, Anotações, Finanças, Caixa, Revisão e Planejamento (`GOTO_ROUTES` / `resolveGotoSequence`, testados). O buffer `G` é avaliado antes das teclas soltas, então `G` + `F` vai para Finanças em vez de alternar foco.
- **Visual desktop**: sidebar com gradiente sutil e itens mais compactos em ≥ 768 px; topbar com fundo translúcido e blur; estilos próprios para omnibox, tiles, estatísticas e links da Central de comando; breakpoint extra em ≥ 1536 px. Tema, densidade e modo foco continuam respeitados.
- **Paleta de comandos**: nova entrada “Central de comando” e descrição atualizada do assistente.

### 1.3 Tela 404

Arquivos: `src/pages/NotFoundPage.tsx` (novo), `src/app/App.tsx`, `src/layouts/AppLayout.tsx`, `src/styles/index.css`.

- Rota `*` dentro do `AppLayout` agora renderiza `NotFoundPage` (antes redirecionava para `/`).
- A página mostra ilustração de nó desconectado (“404”), o endereço tentado, botões **Voltar ao início**, **Página anterior**, **Buscar no app** e **Perguntar ao ORBE**, atalhos para Meu dia, Tarefas, Agenda, Anotações, Finanças e Ajuda, e dica de teclado.
- `pageMeta` ganhou fallback “Página não encontrada · ORBE” e a rota `/boas-vindas` foi incluída no mapa (antes o tour aparecia com título de 404).
- `dist/404.html` continua sendo gerado pelo postbuild para abrir rotas diretas no Pages.

### 1.4 Ajuda e documentação

- `src/services/helpContent.ts`: tópicos “Assistente”, “Acessibilidade e atalhos” e “Modo computador” atualizados com as novas ações, atalhos, omnibox, Central de comando e 404.
- `README.md`: bullets do assistente e do modo computador atualizados.
- Testes novos: `src/services/assistantAcoes.test.ts` (19 testes), `src/pages/NotFoundPage.test.tsx` (2 testes), ampliação de `assistantRunner.test.ts` (11 testes) e `shortcuts.test.ts` (4 testes).

## 2. Verificado

- `npx tsc --noEmit` — sem erros.
- `npx vitest run` — **49 arquivos, 348 testes passando** (antes: 47/321).
- `npm run build` — concluído; `[postbuild] 404.html (6 kB) + .nojekyll criados`, 8 assets do `index.html` conferidos.
- `npx cap sync android` — copiou `dist` para `android/app/src/main/assets/public`, atualizou plugins e finalizou sem erros.
- Navegador in-app (viewport 862×896, tema escuro):
  - Rota inexistente `/rota-inexistente?origem=teste` → título “Página não encontrada · ORBE”, página 404 renderizada com os 6 atalhos, sem erros de console.
  - 404 → “Perguntar ao ORBE” abriu o chat; “criar nota ideias de teste: caneca, livro” mostrou prévia → Confirmar criou a anotação → Desfazer removeu.
  - “agendar dentista amanhã às 10h” → prévia com 21/12/2026 às 10:00 → Confirmar agendou; Desfazer removeu da Agenda.
  - “gastei 25 reais com lanche” → prévia “R$ 25,00 · Alimentação · dinheiro” → Confirmar registrou; Desfazer removeu de Finanças.
  - “resumo do dia” respondeu com os dados reais (incluindo saldo −R$ 25,00 enquanto o gasto existia).
  - “abrir finanças” fechou o chat e navegou para `/financas` (título “Finanças · ORBE”).
  - `Ctrl+K` abriu a paleta com “Central de comando”; o comando abriu o modal com ações, pulso do dia, recentes e atalhos; `Esc` fechou.
  - `G` + `T` navegou para `/tarefas`.
  - `Ctrl+Shift+A` abriu o assistente; “ativar modo foco” escondeu a sidebar e gravou `orbe_focus_mode=1`; “sair do modo foco” restaurou; “ativar tema claro/escuro” alternou o tema e foi revertido.

## 3. Parcial / não verificado

- **Layout ≥ 1024 px** (omnibox, botão “Central”, sidebar/topbar com blur): o navegador disponível ficou em 862 px de largura, então o omnibox ficou com `display: none` e o botão “Central” (≥ 1280 px) não apareceu. A existência no DOM, o CSS e o comportamento por eventos foram conferidos, mas **não houve validação visual nessas larguras**.
- Capturas de tela: só a tela 404 e a Central de comando (viewport 862 px) foram registradas nesta rodada.
- Não testado em aparelho Android físico, leitor de tela ou Lighthouse; `git` não foi usado (alterações não commitadas).
- Limitações mantidas: o assistente não edita campos de itens existentes (só cria, conclui, adia, exclui com lixeira e marca hábitos); “anotar …” no início continua criando tarefa (para anotação, usar “criar nota …”); a lixeira cobre tarefas, eventos e anotações; parser financeiro é heurístico (valores ambíguos podem exigir ajuste manual em Finanças).

## 4. Aviso

ORBE é uma recomendação conceitual de nome; não há garantia de disponibilidade de marca ou domínio.
