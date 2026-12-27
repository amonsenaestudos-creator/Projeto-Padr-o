# ORBE — Fases 3 a 7 do plano de benchmark — 27/12/2026

Incremento que segue Música e Workspace (`docs/RELATORIO-2026-12-27-MUSICA.md`, `docs/RELATORIO-2026-12-27-WORKSPACE-ORCAMENTO.md`). Schema subiu de v3 para **v4** (só acréscimos; bancos antigos continuam válidos).

## Fase 3 — Autocuidado: Guarda-roupa e looks

- **Schema v4**: `wardrobe_items`, `outfits`, `outfit_items` (com índice por peça) e migração `4_wardrobe_and_goal_moves`. `CREATE TABLE IF NOT EXISTS` mantém idempotência em bancos antigos.
- **Serviço `src/services/wardrobe.ts`**: peças (nome, categoria, cor, estação, favorita, notas), looks (nome, ocasião, peças, favorito, contagem de usos e data do último uso). Funções puras testáveis: `cleanItemIds`, `mostWornOutfit`, `categoryLabel`, `occasionLabel`. "Usar hoje" grava a data local e soma um uso; excluir peça remove a peça dos looks; excluir look não apaga peças.
- **Painel `src/components/WardrobePanel.tsx`** integrado à página de Glow Up (abaixo do conteúdo existente): cadastro de peças, favoritar/remover, montagem de look escolhendo peças da lista, edição de peças por look, "Usar hoje", "Mais usado" e mensagens de erro/sucesso. Sem sugestão automática, clima ou foto obrigatória.
- **Backup** (`src/services/backup.ts`): novas tabelas incluídas em tabelas de backup, ordem de exclusão/inserção, rótulos, integridade (peças de look órfãs) e restauração.

## Fase 4 — Finanças: Porquinhos com histórico

- **Schema v4**: `finance_goal_moves` (depósito/retirada com valor e data).
- **`contributeGoal`**: valor positivo guarda, negativo **retira** limitado ao saldo (`clampWithdraw`), nunca deixa o saldo negativo, registra cada movimento e devolve o valor efetivamente movido. `listGoalMoves` lista o histórico; `deleteGoal` apaga os movimentos junto.
- **Cartão da meta (`FinancePage.tsx`)**: campos e botões "Guardar" e "Retirar" (desabilitado sem saldo), erro exibido no cartão, barra de progresso com `role="progressbar"` e lista expansível "Ver movimentações (N)" com data local e sinal. Movimentações antigas (anteriores à v4) não existem no banco e simplesmente não aparecem — o saldo já gravado continua o mesmo.

## Fases 5, 6 e 7 — auditoria sem mudanças de código

Ao conferir o código, os itens previstos para essas fases **já estavam implementados**; não foram recriados nem duplicados:

- **Fase 5 — Meu Dia / Planejamento / Rotinas / Alarmes**: rotinas já têm status `done | skipped | postponed` (com `movedToTime`), ações Pular/Adiar na `PlanningPage`, `autoCompleteStaleRoutines`, e os alarmes já usam notificações locais nativas com vibração, soneca armazenada e teste de notificação. O campo de soneca é gravado no banco, mas **não** foi exposto como ajuste na tela porque o plugin de notificações locais não oferece ação de soneca em segundo plano — expor daria a impressão de um recurso que não funciona.
- **Fase 6 — Temas / Lazer**: temas já têm criação/edição, exportação e importação em JSON (`exportThemesJSON`/`importThemesFromJSON` + download na `ThemesPage`). Lazer já tem lista de desejos, sorteio, status, avaliação, link e busca de livros.
- **Fase 7 — Assistente**: já tem motor local, sugestões contextuais (`suggestionsFor` em `AssistantChat`), leitura em voz alta, ações com confirmação e desfazer.

## Verificação

- `npx tsc --noEmit`: limpo.
- `npm run build`: orçamento aprovado — JS inicial **148,9 kB gz** (limite 190), maior chunk **76,3 kB gz** (limite 110), total **581,5 kB gz / 123 arquivos** (limite 750). O crescimento (≈ +4 kB gz no total, +0,2 kB no inicial) vem do guarda-roupa, do histórico das metas e do novo chunk.
- Testes novos: `src/services/wardrobe.test.ts` (4: rótulos, `cleanItemIds`, `mostWornOutfit`, `clampWithdraw`) e `src/components/WardrobePanel.test.tsx` (5: adicionar peça, erro do serviço na tela, montar look com habilitação condicional, "Usar hoje" com contagem e mais usado, soltar peça e excluir look sem apagar peças).
- Suíte completa (`npx vitest run`): **67 arquivos / 520 testes passaram** (eram 65 / 511).

## Limites honestos

- Sem verificação visual em navegador ou em Android físico; a validação foi por testes, `tsc`, build e leitura de código.
- O guarda-roupa não tem foto de peça, filtro por estação/clima nem sugestão automática de look — de propósito, para não inventar dados.
- O histórico do porquinho começa na v4: movimentações feitas antes não são reconstruídas.
- Saldos de metas continuam em reais arredondados em centavos (como já era); não houve migração para inteiros em centavos neste incremento.
- O backup restaura as novas tabelas; backups antigos sem elas continuam restauráveis (as tabelas ausentes são ignoradas), conforme o comportamento já existente.
