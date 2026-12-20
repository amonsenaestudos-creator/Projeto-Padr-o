# Relatório da rodada — 19/12/2026

Auditoria de código (não de documento antigo) + correções críticas e evolução em cinco fases, sem OAuth, sem sincronização e sem backend. Base: `main` em `95d881e` (merge do PR #14).

Legenda de status: **Implementado** · **Testado automaticamente** · **Testado manualmente** · **Parcial** · **Pendente** · **Bloqueado**.

## 1. Problemas encontrados na auditoria

| # | Problema real no código | Gravidade | Onde |
| --- | --- | --- | --- |
| 1 | Lixeira só cobria tarefas e eventos; **anotações eram apagadas sem volta** | Alta (perda de dado) | `services/recentDeletions.ts`, `services/notes.ts` |
| 2 | Exclusão de anotação com confirmação frágil e sem aviso de recuperação | Média | `pages/NotesPage.tsx` |
| 3 | Editor de anotações fechava sem aviso de alterações não salvas | Média | `pages/NotesPage.tsx` |
| 4 | Nenhum registro da data do último backup; usuário podia passar meses sem cópia | Alta (perda de dado) | `services/backup.ts`, `pages/DataPage.tsx`, `pages/SettingsPage.tsx` |
| 5 | Texto do backup não deixava claro que fotos, capas e arquivos da Biblioteca ficam fora do JSON | Média (expectativa) | `SettingsPage`, `DataPage` |
| 6 | Navegação duplicada em dois mapas (`AppLayout` e `MenuPage`) com sinais de divergência | Média | `layouts/AppLayout.tsx`, `pages/MenuPage.tsx` |
| 7 | Paleta de comandos (Ctrl+K) só encontrava 8 páginas | Média | `components/SearchCommand.tsx` |
| 8 | `index.js` inicial com 293 kB (89 kB gzip): busca, captura, assistente e telas carregados sem necessidade | Média (performance) | `layouts/AppLayout.tsx` |
| 9 | Service Worker sem página de fallback quando offline e sem shell em cache | Baixa (offline) | `public/sw.js` |
| 10 | Agenda só em dia/semana | Média (falta funcional) | `pages/AgendaPage.tsx` |
| 11 | Nenhum sistema de flashcards/repetição espaçada apesar de o Estudos prometer “revisão” | Alta (lacuna funcional) | Estudos |
| 12 | Painel sem “retomar de onde parou”, sem prévia real dos próximos 7 dias e sem aviso de backup antigo | Média | `pages/DashboardPage.tsx` |
| 13 | Sem testes de lixeira para anotações, idade de backup, tabelas de backup nem navegação única | Média (regressão) | testes |
| 14 | Nada automatizado de acessibilidade (axe/Playwright) nem medição de LCP/INP/CLS neste ambiente | Média | ver §11 |

## 2. Correções críticas aplicadas

| Correção | Status | Detalhe |
| --- | --- | --- |
| Lixeira para anotações | Implementado · Testado automaticamente | `deleteNote` guarda a cópia em `recentDeletions` (tipo `note`, limite global 8); `restoreDeletedNote` reinsere com `INSERT OR REPLACE` e registra no histórico |
| Restauração na tela de anotações | Implementado | Seção “Excluídas recentemente” com data e botão Restaurar; confirmação diz “Dá para restaurar” |
| Aviso de alterações não salvas no editor de anotações | Implementado | `useUnsavedChanges` comparando todos os campos |
| Data do último backup | Implementado · Testado automaticamente | `markBackupExported`, `getBackupAge`, `describeBackupAge` (limite 30 dias) e chave `settings.backup_last_export_at` |
| Aviso de backup antigo | Implementado | Cartão no painel (só com dados reais e backup vencido) e linha de status em Dados & IA |
| Transparência do backup | Implementado | “Ficam de fora: fotos do Glow Up, capas de música e arquivos da Biblioteca (IndexedDB)” |
| Fallback offline honesto | Implementado | `public/sw.js` v2 devolve página “Sem conexão e sem cópia local desta página”, sem apagar dados |
| Fonte única de navegação | Implementado · Testado automaticamente | `src/config/navItems.ts` usado pelo menu, pela barra lateral e pela paleta |

## 3. Novidades

- **Flashcards com repetição espaçada** em `/flashcards`: CRUD por disciplina/fonte, fila do dia, botão “Mostrar resposta”, quatro notas com **prévia do próximo intervalo**, estatísticas (total, para hoje, aprendidos, retenção de 30 dias), reinício de agendamento e explicação do algoritmo na própria tela.
- **Algoritmo documentado** (`services/flashcards.ts`): SM-2 simplificado com facilidade 1.3–3.0, 1 dia no primeiro acerto, 6 no segundo, depois intervalo × facilidade, bônus 1.3 para “fácil”, “de novo” zerando repetições e registrando lapso. Tabelas `flashcards` e `flashcard_reviews` (histórico), ambas no backup.
- **Agenda mensal** com grade de 7 colunas, contagem por dia, navegação mês a mês, seleção e abertura do dia, sem criar horários fictícios.
- **Painel**: widget “Retomar de onde parou” (tarefas em andamento/adiadas e projetos começados com progresso real), widget “Próximos 7 dias” (eventos, tarefas e entregas reais) e aviso de backup.
- **Paleta de comandos** agora pesquisa também todas as páginas (“Ir para”), com uma única lista de navegação.

## 4. Aprimoramentos

- Layouts salvos recebem os widgets novos em posições úteis (depois de “atenção” e antes de “prazos”), sem perder personalização.
- Carregamento sob demanda de busca, captura rápida e assistente; o assistente abre já no primeiro clique e mantém o comportamento anterior.
- SW v2 com cache de shell e assets tolerante a falha de cota; nada de cache de outras origens.
- `mobileNav` ganhou Flashcards; ajuda ganhou o tópico de repetição espaçada; Créditos entrou na lista única de navegação (antes só existia na barra lateral).

## 5. Arquivos alterados/criados

Criados: `src/config/navItems.ts`, `src/config/navItems.test.ts`, `src/services/flashcards.ts`, `src/services/flashcards.test.ts`, `src/pages/FlashcardsPage.tsx`, `src/services/backup.test.ts`, `docs/RELATORIO-2026-12-19.md`.

Alterados: `src/services/recentDeletions.ts`, `src/services/notes.ts`, `src/pages/NotesPage.tsx`, `src/services/backup.ts`, `src/pages/DataPage.tsx`, `src/pages/SettingsPage.tsx`, `src/pages/DashboardPage.tsx`, `src/pages/AgendaPage.tsx`, `src/pages/MenuPage.tsx`, `src/layouts/AppLayout.tsx`, `src/components/SearchCommand.tsx`, `src/components/AssistantChat.tsx`, `src/app/App.tsx`, `src/database/schema.ts`, `src/services/helpContent.ts`, `src/services/mobileNav.ts`, `public/sw.js`, `README.md`, `docs/AUDITORIA-E-ROADMAP.md`.

## 6. Migrações

- `CREATE TABLE IF NOT EXISTS flashcards` e `flashcard_reviews` + índices por vencimento, cartão e data de revisão, executados no `SCHEMA_SQL` a cada abertura — bancos antigos ganham as tabelas sem apagar nada e sem mudar `DB_VERSION`.
- Backup completo: novas tabelas em `BACKUP_TABLES`, `TABLE_LABEL`, `INSERT_ORDER` (cartões antes das revisões) e `DELETE_ORDER` (revisões antes dos cartões).
- Nenhuma coluna removida, nenhuma tabela renomeada, nenhuma preferência antiga invalidada (Layouts de dashboard e `recentDeletions` v1 continuam válidos).

## 7. Testes adicionados

| Arquivo | Cobertura |
| --- | --- |
| `services/flashcards.test.ts` (8) | intervalos 1/6/multiplicação, bônus fácil, “de novo”, piso/teto de facilidade, intervalo nunca zero, descrição em português |
| `services/backup.test.ts` (7) | idade do backup (nunca, recente, vencido, data inválida, hoje) + tabelas novas, rótulos e ausência de duplicatas |
| `services/recentDeletions.test.ts` (+1) | anotações convivendo com tarefas/eventos e limite global |
| `config/navItems.test.ts` (3) | rotas únicas, campos/seções válidos e módulos principais alcançáveis |

## 8. Resultados dos gates

| Gate | Resultado | Status |
| --- | --- | --- |
| `npx tsc --noEmit` | sem erros | Testado automaticamente |
| `npx vitest run` | **251 testes / 35 arquivos**, todos passando (antes: 232/32) | Testado automaticamente |
| `npm run build` (`tsc` + `vite build` + postbuild) | OK, 8 assets do `index.html` verificados | Testado automaticamente |
| Bundle inicial | **293,29 kB → 220,88 kB** (−72,41 kB; gzip 88,82 → 67,65 kB, −21,17 kB) | Medido |
| Chunks sob demanda | `SearchCommand` 13,46 kB · `AssistantChat` 11,13 kB · `QuickAddSheet` 7,29 kB · `FlashcardsPage` 16,71 kB | Medido |
| `node --check public/sw.js` | sintaxe OK | Testado automaticamente |
| Mobile real (Android/iOS), teclado, leitor de tela | não executado neste ambiente | Pendente |
| Playwright/axe | dependências e navegador indisponíveis no sandbox | Bloqueado |

## 9. O que não foi validado

- LCP/INP/CLS reais e teste em aparelho físico: só o tamanho de bundle foi medido.
- Instalação PWA, atualização do SW e comportamento offline em Android/iOS reais.
- Alarme/notificação com app fechado continua **não prometido**.
- Contraste/teclado/leitor de tela: revisão manual não executada; não há axe automatizado nesta rodada.
- Flashcards não foram exercitados com dados reais de uso prolongado (curva de retenção só aparece com revisões reais).

## 10. Depende de aparelho físico

Vibração, download de arquivos, compartilhamento nativo, player oficial de música, alarmes nativos, notificações e instalação do PWA.

## 11. Acessibilidade e performance — o que ficou pendente

- Não há axe-core/Jest-axe no projeto; foram mantidos `aria-label`, `role="status"`, foco visível, alvos ≥ 40 px, textos alternativos e a grade mensal com rótulos por dia.
- Medições de Core Web Vitals exigem navegador real; ficaram fora desta rodada.
- Sem novas dependências: nada de biblioteca de SPA, UI ou datas adicionada.

## 12. O que continua fora de escopo (por decisão)

OAuth, sincronização entre aparelhos, backend/autenticação remota, anexos dentro do JSON, DRM/download de música, senha no modo discreto, notificação com app fechado, promessas de IA externa.

## 13. Próximos passos recomendados

1. Diário com fotos e anexos na Biblioteca **com** estratégia de exportação própria.
2. Filtros salvos e dependências em Tarefas; prévia de `.ics` antes de exportar.
3. Kanban e alerta de projeto parado em Projetos; recorrências e relatórios em Finanças.
4. Automações assistidas (mostrar → explicar → confirmar → registrar → desfazer) sobre histórico já existente.
5. Testes E2E Playwright + axe em CI com navegador; medição de LCP/INP/CLS.

## 14. Honestidade sobre “pronto”

Tudo o que está marcado **Implementado** existe no código deste branch e passou por `tsc`, testes e build. Nada aqui foi declarado “testado manualmente” sem ter sido aberto em um aparelho.
