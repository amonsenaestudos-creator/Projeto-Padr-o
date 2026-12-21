# ORBE — Evolução estratégica pós-auditoria (20/12/2026)

## Fase 1 — Auditoria e UX (parcial)
- Referências conferidas: ORBE HEAD remoto `a81b4ea` (2.2.3) e Catalog Manager `490475e` (2.3.2, `INTEGRATION.md` cita ORBE `1a45634`); `git` local indisponível.
- Achado corrigido: `PageHeader` usava `shrink-0` nas ações, podendo estourar a largura em telas estreitas com muitos botões. Agora as ações podem encolher/quebrar (`min-w-0 max-w-full flex-wrap sm:justify-end`).
- Barra de lote com CSS próprio (`src/styles/batch.css`), sem empilhar overrides em `index.css`.
- Limitação honesta: viewport do navegador in-app fixo (~862 px); 320/360/390/430/768/1024/1280/1440/1920 px foram avaliados por código/CSS, não visualmente. Sem teste físico Android, leitor de tela ou Lighthouse.

## Fase 2 — Lote, exportação, ICS e integridade (implementado)
- **Serviços puros:** `batch.ts` (seleção, intervalo com Shift, execução isolada por item, descrição honesta de sucesso/parcial/falha, exportações), `diagnostics.ts` (17 códigos, gravidade, solução, correção com desfazer), `icsImport.ts` (prévia, deduplicação, apply, undo).
- **UI de lote:** Tarefas (concluir, reabrir, prioridade, exportar JSON, excluir com confirmação + desfazer), Anotações (fixar, desafixar, categoria, exportar Markdown, excluir + desfazer), Biblioteca (favoritar, mover pasta, etiquetar, exportar JSON/Markdown, excluir com confirmação — sem lixeira, avisado), Agenda (adiantar/adiar 1 dia, tipo, exportar .ics, excluir + desfazer). Barra contextual com contagem, “Selecionar todas”, falhas parciais relatadas.
- **Dados e IA:** nova aba “Importar .ics e diagnóstico” (`HealthPanel`) com prévia/confirmar/desfazer de `.ics` e diagnóstico com severidade, amostras, solução, corrigir/desfazer e aviso de que não é auditoria de segurança.
- **Verificado no navegador:** ICS (prévia, importação, desfazer); diagnóstico renderiza; lote em Tarefas (selecionar todas, concluir, reabrir, excluir com confirmação, desfazer, exportar JSON baixado e conferido). Exportações de Notas/Biblioteca/Agenda e lote destas não foram exercitados no navegador (só testes puros/tsc).

## Fase 3 — Mapas mentais (implementado e verificado)
- Página `/mapas`, tabela `mind_maps` (backup compatível), domínio puro testado, PNG/Markdown, undo/redo, busca, vínculo com registros reais, autosave. Validado no navegador: criar mapa, ramo, duplo clique, undo/redo, persistência após recarregar. Não exercitados no navegador: exportar PNG/Markdown, vincular registro, rótulo de fio, excluir, busca.

## Fase 4 — Editor de imagens (implementado; verificação visual parcial)
- `imageEditor.ts` (modelo puro não destrutivo), `imageRender.ts` (canvas: recorte, rotação, espelho, luz/cor/filtros, mosaico, formas, traços, texto; saída até 4096 px), `ImageEditor.tsx` (antes/depois, ferramentas, salvar cópia ou substituir com confirmação), `replaceLibraryFile` em `library.ts`.
- Botão “Editar imagem” em itens de imagem da Biblioteca. Testes puros: 10 passando. Renderização em canvas e fluxo de salvar não foram testados no navegador nem em jsdom.

## Fase 5 — Assistente contextual (parcial evoluído)
- Conflitos de horário: `findEventConflicts` e `suggestFreeSlot`; a prévia de “agendar” avisa sobreposição e sugere horário livre, sem gravar.
- Sugestões de relações: `suggestNoteLinks` (tags e palavras do título) e resposta a “notas relacionadas”, sempre sem gravar.
- Já existente e preservado: organizador, planejamento, prévias, confirmação e desfazer. Não foi criada IA externa.

## Verificação
- `npx tsc --noEmit`: limpo.
- `npx vitest run`: 54 arquivos/392 testes passaram e 2 falharam na execução completa; as 2 falhas eram expectativas do novo teste de relações (pontuação e intenção “notas relacionadas”). Após correção, `assistantConflitos.test.ts` (7), `batch.test.ts` (8) e `imageEditor.test.ts` (10) passaram. Suíte completa não foi reexecutada por tempo.
- `npm run build`: concluído (42,66 s), `404.html` e `.nojekyll` gerados.
- `npx cap sync android`: concluído.
- Evidência: `docs/evidencias/orbe-tarefas-selecionadas-2026-12-20.json`.

## Pendências / limitações
- Lote ainda não existe em Projetos e Trabalhos.
- Exportação PNG de mapas e Markdown de módulos além de anotações/biblioteca não têm botão próprio.
- Editor de imagens: sem recorte por arrasto (usa controles deslizantes); sem teste em imagens grandes/reais.
- Sem validação visual em todos os breakpoints, teste físico, leitor de tela ou Lighthouse.
- ORBE é recomendação conceitual de nome, sem garantia de disponibilidade de marca ou domínio.
