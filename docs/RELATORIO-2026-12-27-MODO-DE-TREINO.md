# ORBE — Modo de Treino (27/12/2026)

Primeiro incremento do plano de benchmark: a lacuna de "Modo de Treino ativo" (sessão em andamento, séries com carga numérica, retomada e descanso) saiu do papel sem recriar o que os Treinos já tinham (fichas, histórico, progressão por exercício e recorde pessoal continuam iguais).

## O que foi adicionado

- **Banco (migração aditiva, v3 `active_workout_sessions`)** — `src/database/schema.ts`, `src/database/database.ts`:
  - `workout_sessions`: uma sessão em andamento por vez (índice único parcial em `status = 'active'`), com `started_at`, `rest_ends_at`, `rest_next_label`, `ended_at`, `duration_seconds` e `workout_log_id`.
  - `workout_session_sets`: série a série (`exercise_id`, `exercise_name`, `set_index`, `weight` numérico, `reps`, `rir`, `is_warmup`, `completed_at`).
  - Tabelas existentes não foram alteradas; backup completo exporta e restaura as duas novas tabelas (`src/services/backup.ts`) e a integridade ganhou duas checagens de referência.
- **Serviço** — `src/services/workoutSession.ts`:
  - Funções puras testáveis: `computeElapsedSeconds`, `restRemainingSeconds`, `formatElapsed`, `nextSetIndex`, `summarizeSets`, `buildExerciseLogDrafts`, `buildFinishNote`, `parseWeightInput`, `parseIntegerInput`.
  - Regras: cronômetro e descanso são derivados de **timestamps persistidos** (não de contador em memória); a sessão só vira registro no histórico (`workout_logs` + um `exercise_logs` por exercício) ao finalizar; descartar apaga a sessão e as séries, sem tocar no histórico.
  - Validações: reps inteiras 1–200, carga 0–1000 kg (aceita vírgula), RIR inteiro 0–10, aquecimento fora do volume.
- **Tela `/treino`** — `src/pages/WorkoutSessionPage.tsx` (rota lazy):
  - Cronômetro, cartões por exercício com prescrição, "última vez" e campos pré-preenchidos (carga/reps da ficha ou do último registro), RIR opcional e marcação de aquecimento.
  - Descanso por exercício com contagem regressiva a partir de `rest_ends_at`, botão "Pular descanso" e aviso de fim (som/vibração via `uiFeedback`, respeitando preferências).
  - Remover série registrada (desfazer), resumo (tempo, séries, exercícios, volume), finalizar com notas opcionais ou descartar com confirmação.
  - Sessão de treino excluído ou séries de exercício removido da ficha são tratadas sem travar a tela.
- **Treinos** — `src/pages/WorkoutsPage.tsx`:
  - Botão "Iniciar treino" em cada ficha com exercícios; vira "Retomar treino" quando é a sessão ativa.
  - Faixa "Treino em andamento" no topo com tempo decorrido e link para retomar.
  - Tentar iniciar outro treino com uma sessão ativa mostra a mensagem do serviço e o link para a sessão em andamento.
- **Navegação** — rota `/treino` em `src/app/App.tsx` e título "Modo de treino" em `pageMeta` (`src/layouts/AppLayout.tsx`). O menu e a barra móvel não mudaram.
- **Trava do tema** — teste em `src/services/customization.test.ts` congela tokens e estilo do Lavender (nenhuma alteração visual foi feita).

## Decisões e limites honestos

- Carga da ficha (`exercises.weight`) continua texto; no Modo de Treino a carga registrada é numérica (`REAL`). A ficha não foi migrada para não quebrar dados existentes.
- O aviso de fim de descanso **só toca com a tela do treino aberta** e onde o aparelho suporta som/vibração; não há alarme em segundo plano nem notificação nativa. O tempo continua correto ao voltar porque é recalculado pelos timestamps.
- Ao reabrir o app com o descanso já vencido, o timer é limpo em silêncio (sem aviso retroativo).
- Sem validação visual no navegador, em Android físico ou leitor de tela; a verificação foi por testes, `tsc` e build.

## Verificação

- `npx tsc --noEmit`: limpo.
- `npm run build`: concluído (lazy chunk próprio para a tela de treino; `404.html` e `.nojekyll` gerados).
- `src/services/workoutSession.test.ts`: 12 testes.
- `src/pages/WorkoutSessionPage.test.tsx`: 9 testes (estados, registro, validação, remoção, descanso, finalizar, descartar).
- `src/services/backup.test.ts`: 13 testes; `src/services/customization.test.ts`: 15 testes.
- Suíte completa (`npx vitest run`): 60 arquivos / 462 testes passaram (eram 58 / 440 antes deste incremento).

## Próximos passos do plano

1. Fase 1A: orçamento de bundle no CI local e documentação da convenção de migração aditiva (v3 já segue o padrão).
2. Fase 1B: Workspace desktop de três painéis com preferência persistida em `settings` e fallback em coluna única no celular.
3. Fase 2 (restante): Música.
