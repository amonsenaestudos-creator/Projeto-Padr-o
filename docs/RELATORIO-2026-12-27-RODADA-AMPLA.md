# ORBE — Rodada ampla de melhorias (Autocuidado, Finanças, Treinos, Rotina adaptativa e mais) — 27/12/2026

Continuação dos relatórios de 27/12 (`RELATORIO-2026-12-27-MODO-DE-TREINO.md`, `...-WORKSPACE-ORCAMENTO.md`, `...-MUSICA.md`, `...-FASES-3-A-7.md`). Schema subiu até **v6** apenas com acréscimos (bancos antigos continuam válidos).

## Feito

### Autocuidado (`/autocuidado`)
- Página com abas **Glow Up · Guarda-roupa · Corpo · Compras**; `/glowup` redireciona para a aba Glow Up.
- Guarda-roupa digital com peças, looks por ocasião, favoritar/duplicar look e sugestão de look usando **somente peças cadastradas**; lacunas aparecem como sugestão genérica e nada é salvo sem confirmação.
- Avaliações físicas manuais com gráfico SVG, histórico, edição/exclusão e aviso de que não é diagnóstico médico.
- Lista de compras com categoria, prioridade e preço estimado; item comprado pode virar gasto no Finanças **com confirmação**.

### Finanças — porquinhos percentuais
- Novo painel de porquinhos mensais com valor base e fatias por categoria em percentual; soma limitada a 100%, com “não alocado” e valor em R$ de cada fatia.
- Gastos por fatia, planejado × gasto × restante, alerta de atenção (≥80%) e de estouro (>100%). O gasto do porquinho fica separado e **não é somado automaticamente ao saldo geral**.

### Treinos e música
- Sessão guiada (`/treino`) com cronômetro e descanso por timestamp (salvos no banco), registro de séries, resumo e histórico.
- Playlists de música podem ser marcadas como **“De treino”**; ao iniciar o treino, a playlist pode ser aberta automaticamente, oferecida no modo de treino ou não oferecida (preferência em Configurações → Geral → “Playlist de treino ao iniciar um treino”). O app não simula player de YouTube Music: só abre o link.
- **Progressão sugerida com confirmação**: quando o topo da faixa de repetições é atingido, o app sugere a próxima carga na aba Progressão do treino; só atualiza a ficha do exercício depois de “Confirmar” (dá para cancelar). A sugestão é calculada por `suggestProgression`.

### Meu Dia, alarmes e rotina adaptativa
- Checklist de tarefas de hoje com marcar/desmarcar e planejamento do dia já existente; limite visual por grupo mantido.
- **Alarmes com data específica**: além de “Uma vez” e “Dias específicos”, agora há “Data específica” (ex.: 14/01 às 15h). Datas passadas ou já vencidas são recusadas/avisadas; no Android o disparo usa a data e hora locais. No navegador o alarme fica salvo, mas **não dispara com o app fechado**.
- **Regras adaptativas de rotina** (`/planejamento` → aba **Regras** e seção “Regras de hoje” em Meu dia):
  - Tipos: dias da semana, dia do mês, a cada N dias a partir de uma data e período do ano (com virada de ano), além de exceções por data.
  - Cada bloco proposto mostra a **origem** (“Regra: Toda semana: seg, qua, sex”, “Todo dia 5 do mês”, etc.).
  - Ações por dia: **Aceitar**, **Ajustar** horário (só vale para aquela data) ou **Ignorar** (com desfazer). Blocos aceitos/ajustados entram na carga do dia.
  - **Sem sobreposição**: regras que cruzariam rotina fixa, compromisso com horário ou outro bloco proposto não são sugeridas e aparecem explicadas em “Regras não sugeridas hoje”. Regras aceitas/ajustadas têm prioridade sobre sugestões novas.
  - Regras e decisões ficam em `settings` (`routine_rules`, `routine_rule_decisions`), portanto entram no backup.

### Temas, Lazer e Configurações
- Temas novos: profundos **Abismo**, **Floresta noturna** e **Vinho profundo**; leves **Pêssego**, **Menta** e **Papel azul**. O tema `lavender` **não foi alterado**. Animações desligadas nos temas calmos e `prefers-reduced-motion` respeitado globalmente no CSS.
- Lazer/Jogos ganhou mais dois jogos rápidos offline: **Jokenpô** (primeiro a 3 pontos) e **Maior ou menor** (10 cartas; empate conta como erro), com recordes próprios.
- **Configurações unificadas** em `/configuracoes?aba=geral|temas|aparencia|dados|espaco`, com abas carregadas sob demanda. Rotas antigas `/dados`, `/meu-espaco`, `/personalizar` e `/temas` redirecionam para a aba correspondente.
- Backup mantém o formato compatível (`format: 'central-rotina'`, `source: 'central-de-rotina'`, appId `com.centralderotina.app`, banco `central_rotina`, chaves `central_rotina_*`), incluindo os novos dados.

### Acréscimos da continuação (mesma data)
- **Fotos no guarda-roupa**: cada peça pode ter uma foto (câmera/galeria), exibida como miniatura; a foto fica no armazenamento local (IndexedDB) e não entra no backup JSON, só a referência. Schema subiu para **v7** (`wardrobe_items.photo_id`, migração `7_wardrobe_item_photo`).
- **Mais jogos em Lazer**: agora são **dez** jogos — entraram **Sudoku** (9×9 com solução única, conflitos em vermelho, recorde de menor tempo) e **Campo minado** (9×9, 10 minas, primeira casa segura, bandeira por botão direito ou modo bandeira, recorde de menor tempo). Lógica pura em `src/services/puzzles.ts` com 5 testes.
- Temas, jogos e progressão de treino já descritos acima seguem valendo.

## Verificado
- `npx tsc --noEmit` — sem erros.
- `npx vitest run` (rodada final, após os acréscimos) — **72 arquivos, 562 testes, todos passando**.
- Testes novos: `routineRules.test.ts` (13), `alarms.test.ts` (3), `puzzles.test.ts` (5), regras de jogos em `miniGames.test.ts` (21), progressão em `glowup.test.ts` (8), temas em `customization.test.ts` (15), guarda-roupa em `wardrobe.test.ts` (9) e `WardrobePanel.test.tsx` (5).
- `npm run build` — passou, incluindo orçamento de bundle: JS inicial **150,5 kB gz** (limite 190), maior chunk **77,7 kB gz** (limite 110), JS total **615,9 kB gz** (limite 750); `404.html` e `.nojekyll` gerados.
- `npx cap sync android` — passou (web assets copiados, 2 plugins encontrados: sqlite e local-notifications).

## Parcial / limitações conhecidas
- Sem verificação visual em navegador, Android físico ou Lighthouse nesta rodada; sem git local para diff/commit.
- Alarme de data específica e alarmes em geral só disparam de fato no app Android; no navegador ficam apenas salvos.
- Rotina adaptativa: blocos aceitos entram na carga e no planejamento do dia, mas não viram atividades fixas gravadas em `routine_activities`; para um bloco permanente, crie uma rotina normal.
- Progressão sugerida cobre aumento de carga quando o topo da faixa é atingido; não ajusta repetições nem séries automaticamente.
- A experiência desktop ainda é o painel de trabalho lateral + modo computador, não um workspace Notion/Obsidian completo com abas de projetos/notas/biblioteca.
- Fotos de peças do guarda-roupa não entram no backup JSON (ficam só no aparelho); a peça é restaurada sem a foto em outro aparelho.
- Assistente não edita campos de itens existentes; OAuth/sincronização/notificações com app fechado dependem de backend/nativo; Markdown sem tabelas/imagens/HTML; guarda-roupa sem foto/filtro de clima; timer de foco só em memória; lote ainda ausente em Projetos/Trabalhos.

## Aviso
“ORBE” é uma recomendação conceitual de nome; não há garantia de disponibilidade de marca ou domínio.
