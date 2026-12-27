# ORBE — Painel de trabalho (Workspace desktop) e orçamento de bundle (27/12/2026)

Segundo incremento do plano de benchmark, dando sequência ao Modo de Treino (`docs/RELATORIO-2026-12-27-MODO-DE-TREINO.md`).

## 1. Fase 1A — Fundações

### Orçamento de bundle

- `scripts/bundleBudget.mjs` (funções puras) e `scripts/check-bundle-budget.mjs` (CLI).
- O que mede, em kB gzip (nível 9):
  - **JS inicial**: scripts e `modulepreload` citados no `index.html` (o que o celular baixa para abrir o app);
  - **maior chunk** `.js` isolado (inclui páginas lazy);
  - **JS total** gerado em `dist/` (tudo o que pode ser baixado ao longo do uso).
- Orçamentos (linha de base de 27/12/2026: 148 kB gz inicial, 75 kB gz no maior chunk, 570 kB gz no total):

| Medida | Orçamento | Depois deste incremento |
| --- | --- | --- |
| JS inicial | 190 kB gz | 148,6 kB gz (466,5 kB) |
| Maior chunk (`index`) | 110 kB gz | 76 kB gz |
| JS total | 750 kB gz | 575 kB gz (1835 kB, 121 arquivos) |

- `npm run build` agora roda `tsc --noEmit` → `vite build` → `postbuild` → orçamento de bundle; `npm run budget` confere um `dist/` já gerado. Estourar o limite falha o comando com a lista de motivos.
- O script avisa quando o JS inicial está a menos de 10% do limite.
- Testes: `scripts/bundleBudget.test.ts` (11) — leitura do `index.html` com e sem base path, aprovação, estouro por inicial/maior chunk/total, arquivo ausente citado no HTML, ausência de scripts e limite inclusivo.

### Convenção de migração

- `docs/CONVENCAO-MIGRACOES.md`: regras para colunas e tabelas novas, registro em `schema_migrations` (próximo número: `4`), preferências em `settings`, backup (`BACKUP_TABLES`, `DELETE_ORDER`, `INSERT_ORDER`, `TABLE_LABEL`, `checkIntegrity`) e checklist de verificação. Usa a migração v3 do Modo de Treino como exemplo real.

## 2. Fase 1B — Painel de trabalho (Workspace desktop)

Arquivos: `src/components/WorkspacePanel.tsx`, `src/services/workspace.ts`, `src/layouts/AppLayout.tsx`, `src/components/SearchCommand.tsx`, `src/services/shortcuts.ts`.

- **Terceiro painel no desktop** (≥ 1280 px, `xl`): navegação (barra lateral) + conteúdo + painel de trabalho à direita (340 px, fixo com rolagem própria). Abaixo de 1280 px o painel não é montado nem baixado — o celular continua em coluna única e o JS inicial ficou igual ao de antes (148 kB gz).
- **Como abrir**: botão “Painel” no cabeçalho (`xl+`), atalho `P` fora de campos de texto, comando “Painel de trabalho” na paleta (`Ctrl+K`, modo `>`) e o evento `panel:toggle`. O botão “fechar” dentro do painel e o mesmo atalho fecham.
- **Preferência persistida**: `settings.workspace_panel` = `'1'`/`'0'` (fechado por padrão); viaja no backup porque `settings` já faz parte dele.
- **Conteúdo (tudo com dado real, nada decorativo)**:
  - *Captura rápida*: grava em `inbox_items` pelo mesmo `addInbox` da Caixa de entrada, com contador de caracteres, validação de vazio, estado de salvando, erro do serviço exibido e link para `/caixa`. Não cria tarefa sozinho.
  - *Pulso do dia*: tarefas de hoje, atrasadas, compromissos de hoje, compromissos dos próximos 7 dias e hábitos de hoje (`feitos/programados`), calculados por `summarizeDayPulse` com as funções já existentes (`isTaskPending`, `isTaskOverdue`, `isScheduledOn`). Cada cartão leva ao módulo correspondente. Enquanto as lojas carregam, mostra “Carregando...” em vez de zeros.
  - *Ações*: abrir assistente (`assistant:open`), busca global (`search:open`) e captura rápida (`quick-add:open`) — os mesmos eventos já usados pelo restante do app.
  - *Recentes*: últimos módulos visitados (`useRecentPages`), sem repetir a página atual.
- **Carregamento sob demanda**: `WorkspacePanel` é `lazy` e só monta com o painel aberto **e** tela ≥ 1280 px (`useMediaQuery`), então um backup restaurado com `workspace_panel=1` em um celular não baixa o chunk à toa.
- **Modo foco** (`F`) continua escondendo apenas a barra lateral; o painel é independente e pode ser fechado pelo próprio botão/atalho.
- **Atalhos**: `P` adicionado a `SHORTCUTS` (aparece automaticamente no diálogo `?`). `G` + `P` continua indo para Planejamento.

## 3. Verificação

- `npx tsc --noEmit`: limpo.
- `npm run build`: concluído; orçamento de bundle aprovado com os números da tabela acima.
- Testes novos: `workspace.test.ts` (6), `bundleBudget.test.ts` (11), `WorkspacePanel.test.tsx` (5).
- Suíte completa (`npx vitest run`): 63 arquivos / 484 testes passaram (eram 60 / 462 antes deste incremento).

## 4. Limites honestos

- Não houve verificação visual em navegador do painel em ≥ 1280 px nem em Android físico; a validação foi por testes, `tsc`, build e leitura de código.
- O atalho `P` só vale fora de campos de texto (como os demais atalhos de uma tecla).
- O painel não tem largura ajustável nem redimensionamento por arrasto; a largura é fixa (340 px) para manter o conteúdo central utilizável em 1280 px.
- O pulso do dia reflete o que as lojas carregarem ao montar o painel; edições feitas em outras abas do navegador só aparecem ao reabrir o painel ou navegar entre módulos que recarregam as lojas.
- O orçamento cobre apenas JavaScript; CSS e fontes não entram na conta.

## 5. Próximos passos

1. Fase 2 (restante): Música.
2. Fase 3: Autocuidado / Guarda-roupa / Outfits.
3. Fase 4: Finanças / Porquinhos.
