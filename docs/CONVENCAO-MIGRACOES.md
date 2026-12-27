# ORBE — Convenção de migração e compatibilidade de dados

Atualizado em 27/12/2026. Vale para qualquer mudança no banco local (`src/database/schema.ts`, `src/database/database.ts`) e no backup (`src/services/backup.ts`). O objetivo é evoluir o ORBE sem perder dados de quem já usa o app nem quebrar arquivos de backup antigos.

## 1. Regras do schema

1. **Nunca renomeie, apague ou mude o tipo de coluna existente.** O `SCHEMA_SQL` é idempotente (`CREATE TABLE IF NOT EXISTS`): em bancos já criados ele não altera nada, e `ALTER TABLE` só acrescenta.
2. **Coluna nova em tabela existente** entra em dois lugares:
   - na criação da tabela em `schema.ts` (para bancos novos);
   - na lista `columnMigrations` de `ensureMigrations()` em `database.ts` (`ALTER TABLE ... ADD COLUMN ...`, com `DEFAULT` quando for `NOT NULL`). O `try/catch` ignora o erro de coluna já existente.
3. **Tabela nova**: `CREATE TABLE IF NOT EXISTS` em `schema.ts`, com:
   - `id TEXT PRIMARY KEY` (gerado com `createId()`);
   - `created_at` e `updated_at TEXT NOT NULL` em ISO UTC (`nowIso()`);
   - datas locais no formato `YYYY-MM-DD` (`todayISO()`), nunca UTC para “dia”;
   - **dinheiro em centavos inteiros** (`INTEGER`), nunca ponto flutuante;
   - timers e prazos em coluna de timestamp ISO (`started_at`, `rest_ends_at`, ...), nunca contador em memória;
   - `FOREIGN KEY(...) REFERENCES ...` com `ON DELETE CASCADE` quando o filho não faz sentido sem o pai;
   - índices com `CREATE INDEX IF NOT EXISTS` (e `UNIQUE INDEX ... WHERE` quando a regra for “só um ativo por vez”, como em `workout_sessions`).
4. **Registro da migração**: acrescente uma linha em `ensureMigrations()` com o próximo número em `schema_migrations` (`INSERT ... WHERE` já existente não duplica). Histórico atual:
   - `1` `initial_schema`
   - `2` `intelligent_organization`
   - `3` `active_workout_sessions` (tabelas `workout_sessions` e `workout_session_sets`)
   - Para a próxima migração, use `4`.
   O `DB_VERSION` e o `DB_STORAGE_KEY` continuam `1`: o schema é aplicado por inteiro a cada abertura e as migrações são idempotentes; não há “recriar banco”.
5. **Preferência nova** (abrir painel, filtro, ordenação) vai para a tabela `settings` como `key`/`value` texto, não para coluna nova nem para tabela própria. Exemplo recente: `workspace_panel` = `'1'` ou `'0'`.
6. **Imagens ficam fora do JSON** (banco de fotos/blob); no banco e no backup entra só o id (`photo_id`).

## 2. Backup e restauração

Toda tabela nova precisa entrar em `src/services/backup.ts`:

- `BACKUP_TABLES` (exportação e contagem);
- `DELETE_ORDER` — **filhos antes dos pais**;
- `INSERT_ORDER` — **pais antes dos filhos**;
- `TABLE_LABEL` (nome exibido na tela de dados);
- em `checkIntegrity()`, uma checagem para cada referência que possa ficar órfã.

O envelope de backup continua `version: 1`: as tabelas são aditivas. Arquivo antigo sem a tabela nova continua válido (a restauração apaga tudo e insere só o que veio; tabela ausente fica vazia). `prepareBackupRows` ignora colunas desconhecidas e preenche `created_at`/`updated_at` ausentes; aliases de coluna só em `COLUMN_ALIASES`.

## 3. Checklist antes de considerar a migração pronta

- [ ] `schema.ts` e `columnMigrations`/`ensureMigrations()` atualizados (se houver coluna/tabela nova).
- [ ] `BACKUP_TABLES`, `DELETE_ORDER`, `INSERT_ORDER`, `TABLE_LABEL` e `checkIntegrity` atualizados.
- [ ] Nenhuma coluna existente renomeada ou removida.
- [ ] Dinheiro em centavos inteiros; datas locais `YYYY-MM-DD`; timestamps ISO UTC.
- [ ] Testes: funções puras em `src/services/*.test.ts`; telas em `src/pages/*.test.tsx`; `src/services/backup.test.ts` cobre o formato.
- [ ] `npx tsc --noEmit`, `npx vitest run` e `npm run build` (que também confere o orçamento de bundle).
- [ ] Relatório curto em `docs/` dizendo o que mudou, o que foi verificado e o que ficou fora.

## 4. Exemplo real (v3 — Modo de Treino)

- `schema.ts`: `workout_sessions` e `workout_session_sets` com FKs para `workouts` e `workout_sessions`.
- `database.ts`: registro `3 / active_workout_sessions`.
- `backup.ts`: as duas tabelas em `BACKUP_TABLES`, `DELETE_ORDER` (séries antes das sessões), `INSERT_ORDER` (sessões antes das séries), `TABLE_LABEL` e duas checagens em `checkIntegrity`.
- Nenhuma tabela existente foi alterada; o teste de backup e a suíte completa passaram sem mudar o formato do envelope.
