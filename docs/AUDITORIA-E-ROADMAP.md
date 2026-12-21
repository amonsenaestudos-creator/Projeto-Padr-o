# Central de Rotina — auditoria do ecossistema e roadmap

**Data:** 20/12/2026 · **Commit auditado:** `6c5cf02` ("Temas e personalização") · **Branch:** `arena/f5a68ef6-projeto-padr-o`

> **Nota de atualização (20/12/2026):** a auditoria abaixo foi escrita antes de algumas entregas já presentes no repositório. O código atual inclui PWA/Service Worker, manifest instalável, detecção real de conexão, barra inferior configurável, notificações in-app e a página Meu Espaço. As linhas e fases abaixo devem ser lidas junto com a seção **Entregas posteriores**, no fim deste documento; não reimplemente esses itens.

Este documento responde ao pedido de expansão geral. Ele **não projeta nada em cima do que já existe**: cada linha da matriz foi conferida no código. O objetivo é evitar retrabalho, duplicação de módulos e promessas impossíveis (OAuth sem backend, alarme com app fechado sem teste em aparelho).

Legenda de estado: **✅ existe** · **◐ parcial** (existe, mas incompleto para o pedido) · **❌ falta** · **🔒 bloqueado** (depende de credenciais, backend ou aparelho físico).
Complexidade: **P** pequena (até 1 sessão) · **M** média (2–3 sessões) · **G** grande (4+ sessões, migração de dados).

---

## 1. Estado atual verificado

| Camada | O que existe hoje |
|---|---|
| Stack | React 18 + TypeScript + Vite 6 + Tailwind 3 + Zustand 5 + React Router 6, rotas `lazy` por módulo |
| Dados | `sql.js` (WASM) com persistência em **IndexedDB** na web e `@capacitor-community/sqlite` no Android; 40 tabelas; migrações versionadas (`schema_migrations`) |
| Serviços | 39 serviços de domínio (`src/services`), sem camada de API/backend |
| Telas | 26 páginas + 27 rotas (`/`, `/tarefas`, `/agenda`, `/estudos`, `/planejamento`, `/dados`, `/configuracoes`, `/personalizar`, `/temas`, `/projetos`, `/financas`, `/diario`, `/lazer`, `/glowup`, `/alarme`… ) |
| Testes | **169 testes** em 21 arquivos (Vitest + Testing Library); `tsc --noEmit` limpo; build de Pages validado |
| Personalização | `services/customization.ts` (JSON `customization` v1): temas embutidos e customizados, aparência, múltiplos **painéis** do dashboard, "perfis" (presets de comportamento), módulos, assistente, notificações, navegação e comportamento |
| Assistente | Motor local em `services/assistant.ts` + `assistantRunner.ts`: intenções, parsing de data/hora/duração, prévia de confirmação, **desfazer**, comandos personalizados |
| Offline | Dados 100% locais, backup/restauração completo, aviso de falha de gravação, conclusão automática de recorrentes |
| Integrações | Somente leitura sem autenticação: **clima** (Open-Meteo), **feriados** (BrasilAPI), **câmbio** (AwesomeAPI) |
| Android | Capacitor 7 com `local-notifications` (alarmes) e SQLite; sem plugins de háptica, share, app/atalhos ou widgets |

**O que NÃO existe hoje:** Service Worker/PWA, detector de conexão, central de notificações, lixeira global, biblioteca de arquivos, música, flashcards/Pomodoro/repetição espaçada, dependências entre tarefas, visões mensal/anual da agenda, OAuth, backend, múltiplos perfis de dados e widgets nativos.

---

## 2. Matriz de funcionalidades

### 2.1 Perfil e identidade pessoal

| Funcionalidade | Estado atual | O que falta | Compl. | Dependências | Prior. |
|---|---|---|---|---|---|
| Nome e apelido | ◐ `user_name` + saudação + iniciais | Campo **apelido** separado do nome | P | `identity.ts` | P1 |
| Avatar | ✅ 20 ícones de traço (`AvatarMark`) | Avatar por **foto** (upload/recorte) | M | `photoStore` (já usado no Glow Up), IndexedDB | P1 |
| Capa personalizada | ❌ | Imagem de capa + cor de fallback | M | mesmo storage de fotos, limite de tamanho | P2 |
| Descrição pessoal | ◐ `user_tagline` (80 caracteres) | Bio maior, com link/preferências | P | `IdentityCard` | P1 |
| Cor e tema favoritos | ✅ `accent_color` (6 opções), 12+ temas e temas próprios, favoritos | — | — | — | feito |
| Objetivos pessoais | ❌ | Metas pessoais (não financeiras) com progresso e prazo | M | nova tabela `personal_goals` | P2 |
| Estatísticas e histórico de uso | ◐ `activity_log` + Relatórios + Histórico | Tela de **uso do app**: sequência de dias, módulos mais usados, tempo de sessão | M | `activity_log`, novo evento `session` | P2 |
| Preferências de privacidade | ❌ | Ocultar dados sensíveis na tela inicial, bloquear exportação por senha local (opcional), o que cada integração pode ler | M | integrações | P2 |
| Perfis no mesmo dispositivo | ◐ `customization.profiles` são **presets** de comportamento (mesmos dados) | Perfis de **pessoas** com dados isolados (banco por perfil) | G | migração de schema/DB, `settings` por perfil | P2 |
| Exportar/importar perfil | ◐ backup completo e temas em JSON | Arquivo **só de perfil/preferências** (sem tarefas) | P | `dataTransfer`, `customization` | P1 |
| Página **Meu Espaço** | ❌ | Rota `/meu-espaco`: perfil, metas, atalhos, painéis favoritos, atividade recente | M | perfil + `activity_log` + `favoriteModules` (já existem) | P1 |

### 2.2 Central de Música

| Funcionalidade | Estado atual | O que falta | Compl. | Dependências | Prior. |
|---|---|---|---|---|---|
| Playlists por contexto (estudo, código, treino, descanso, lazer) | ❌ | Tabela `music_playlists` + contexto | M | — | P2 |
| Favoritos e histórico | ❌ | `music_items`, `music_plays` | P | playlists | P2 |
| Links Spotify/YouTube | ❌ | Validação de URL + **embed oficial** (iframe) | P | CSP/iframe, sem CORS | P2 |
| Players oficiais incorporados | ❌ | Embed YouTube/Spotify; nada de extrair áudio | M | política dos serviços | P2 |
| Capas, artistas, títulos, descrições | ❌ | Metadados manuais (sem scraping) | P | modelo | P2 |
| Temporizador de reprodução | ❌ | Timer que pausa/para e registra a sessão | P | player | P2 |
| Playlist ligada a foco | ❌ | Vínculo com bloco de foco/Pomodoro | P | módulo de foco | P2 |
| Coleções personalizadas | ❌ | Coleções + ordenação | P | playlists | P2 |
| Player compacto na barra superior | ❌ | Slot no novo header | M | Fase barra superior | P2 |
| Offline vs streaming | ❌ | **Separar** "playlist salva (link)" de "arquivos locais (áudio do usuário)" | M | storage de blobs, quota | P3 |

> Regra: nada de baixar conteúdo protegido ou contornar DRM. Offline só com arquivos que o usuário possui.

### 2.3 Integrações externas

| Funcionalidade | Estado atual | O que falta | Compl. | Dependências | Prior. |
|---|---|---|---|---|---|
| Central de conexões | ◐ `ConnectionsSection` (clima, feriados, câmbio) | Padronizar cartões com estado, permissões, última sync, revogar | M | novo modelo `connections` | P1 |
| Google Calendar | ❌ | OAuth + API (escopo `calendar.readonly`) | G | 🔒 client ID/secret + backend relay | P3 |
| Google Drive | ❌ | OAuth Drive (arquivos) | G | 🔒 idem | P3 |
| Spotify | ❌ | OAuth + Web API (playlists) | G | 🔒 app Spotify + redirect | P3 |
| Google Tasks | ❌ | OAuth Tasks | G | 🔒 idem | P3 |
| Notion | ❌ | OAuth/Integração interna + API | G | 🔒 token do usuário + backend | P3 |
| Compartilhamento nativo Android | ❌ | `@capacitor/share` (enviar) e share target (receber) | M | 🔒 aparelho físico | P2 |
| Conectar/desconectar, permissões, última sync, revogar | ❌ | UI + armazenamento **seguro** de tokens | M | backend/keychain | P3 |
| Sync manual e automática, conflitos | ❌ | Fila + merge com resolução | G | backend | P3 |
| Alternativa sem OAuth (agora) | ❌ | **ICS** (Google Calendar), CSV/JSON (Tasks/Notion), deep links | M | leitura de arquivo | P2 |

> **Sem backend hoje.** OAuth “de verdade” não pode ser entregue apenas com este repositório: exige client IDs, redirect URI registrado e um lugar seguro para refresh token. Opções estão na seção 5.

### 2.4 Offline-first avançado

| Funcionalidade | Estado atual | O que falta | Compl. | Dependências | Prior. |
|---|---|---|---|---|---|
| Dados em IndexedDB | ✅ sql.js + IndexedDB (binário, debounce, flush) | — | — | — | feito |
| Service Worker + cache do shell | ✅ (ver `public/sw.js`, hook `useServiceWorker` e banner de atualização) | Revisar cache/versionamento em publicação e validar atualização nos alvos de deploy | P | `vite.config`, aviso de atualização | manutenção |
| Manifest/PWA instalável | ✅ `manifest.webmanifest` com standalone, ícones e atalhos | Validar instalação nos navegadores/aparelhos suportados | P | SW | manutenção |
| Detecção de conexão + indicador | ✅ `useOnlineStatus` + `ConnectionBadge` (online/offline real) | Manter estados acessíveis em larguras móveis estreitas | P | — | melhoria contínua |
| Fila de operações pendentes | ❌ (não há sync) | Estrutura preparada: `pending_ops` + consumidor no futuro sync | M | integrações | P2 |
| Sync ao voltar a internet | ❌ | Só faz sentido com integração; desenho de merge | G | backend | P3 |
| Cache de imagens/anexos | ◐ `photoStore` (fotos do Glow Up, redimensionadas) | Cache unificado + quotas + limpeza | M | biblioteca | P2 |
| Gestão de espaço | ❌ | Medidor de uso (IndexedDB/StorageManager), limpeza por categoria | M | — | P1 |
| Recuperação após falhas | ◐ aviso de storage + backup manual | Checagem de integridade no boot, reparo, snapshot automático | M | backup | P1 |
| Backup local exportável | ✅ JSON/CSS completo + restauração com prévia | Backup **automático opcional** (lembrete/rotação) | P | — | P2 |
| Aviso antes de perda de dados | ◐ `ConfirmDialog` + `useUnsavedChanges` em Personalizar | Ampliar para todos os formulários e ações destrutivas | M | — | P1 |

### 2.5 Nova barra superior

| Controle | Estado atual | O que falta | Compl. | Prior. |
|---|---|---|---|---|
| Busca global | ✅ `SearchCommand` (Ctrl+K) + criar tarefa pela busca | Virar **Command Palette** com comandos e atalhos configuráveis | M | P1 |
| Captura rápida | ✅ botão + atalho `N` | — | — | feito |
| Assistente | ✅ botão "Perguntar" (desktop) + FAB | Acesso no mobile sem competir com a bottom nav | P | P1 |
| Notificações | ✅ `NotificationsBell` e serviços de notificações locais | Validar cobertura de eventos e preferências | M | P2 |
| Indicador de sincronização | ❌ | Estado: local / pendente / sincronizado / erro | M | sync | P1 (estado local) |
| Player compacto | ❌ | Slot com arte, play/pause, timer | M | música | P2 |
| Perfil | ❌ | Menu com avatar → Meu Espaço, tema, privacidade, sair do perfil | P | Meu Espaço | P1 |
| Menu de ações rápidas | ❌ | Dropdown: tarefa, evento, nota, hábito, captura | P | — | P1 |
| Composição mobile adaptativa | ◐ header mínimo (logo) + bottom nav | Barra compacta/expandida configurável | M | Fase mobile | P1 |

### 2.6 Experiência mobile

| Funcionalidade | Estado atual | O que falta | Compl. | Dependências | Prior. |
|---|---|---|---|---|---|
| Barra inferior configurável | ✅ `mobileNav` (3–5 itens) em Meu Espaço | Avaliar ajuste fino visual em telas estreitas | P | `customization` | melhoria contínua |
| Reordenação de atalhos | ✅ controles de mover para esquerda/direita em Meu Espaço | Opcional: drag and drop | M | acima | P2 |
| Atalhos flutuantes | ◐ FAB fixo de captura | FAB configurável (ação, posição, ocultar) | P | — | P2 |
| Layout compacto/confortável/visual | ◐ densidade + temas + tamanho de fonte | "Modo visual" próprio do mobile | P | — | P2 |
| Widgets configuráveis | ◐ painéis do dashboard com tamanho normal/wide | Widgets próprios do mobile (ordem/tamanho) | M | painéis existentes | P2 |
| Barra superior compacta/expandida | ❌ | Preferência + layout | M | Fase barra superior | P1 |
| Gestos configuráveis | ❌ | Swipe entre telas/atalhos (opt-in) | M | — | P3 |
| Feedback tátil | ❌ | `@capacitor/haptics` em ações-chave, respeitando ajuste | P | 🔒 aparelho | P2 |
| Atalhos nativos Android | ❌ | App shortcuts (Kotlin/manifest) | M | 🔒 aparelho | P3 |
| Áreas seguras | ✅ `env(safe-area-inset-*)` | — | — | — | feito |
| Acessibilidade | ◐ ARIA, foco visível, alvos ≥ 36–44 px, `aria-live` | Auditoria com leitor de tela, contraste nos temas customizados, tamanho mínimo 44 px | M | — | P1 |

### 2.7 Biblioteca pessoal

| Funcionalidade | Estado atual | O que falta | Compl. | Prior. |
|---|---|---|---|---|
| Materiais escolares | ◐ `subject_materials` (texto/link/resumo) por disciplina | Anexos reais, PDF, vínculo com avaliações | M | P2 |
| PDFs, imagens, arquivos | ❌ | Blobs em IndexedDB com metadados e quota | G | P2 |
| Links | ◐ campo `link` em materiais e lazer | Item de biblioteca com preview | P | P2 |
| Notas | ✅ módulo de anotações | Vincular nota a tarefa/evento/disciplina | P | P1 |
| Coleções e etiquetas | ❌ | `library_collections`, `library_tags` (N:N) | M | P2 |
| Pesquisa | ◐ busca global por texto | Busca dentro de arquivos (nome/tags; conteúdo de PDF fora do escopo inicial) | M | P2 |
| Anexos em tarefas/eventos | ❌ | Tabela polimórfica `attachments` | M | P2 |
| Drive opcional | ❌ | 🔒 OAuth (ver 2.3) | G | P3 |

### 2.8 Expansão dos módulos

| Módulo | Já existe | Falta | Compl. | Prior. |
|---|---|---|---|---|
| Estudos | disciplinas, unidades SUAP, avaliações, médias, frequência, materiais simples | **flashcards**, **revisão espaçada (SM-2)**, **Pomodoro**, **sessões de estudo** | G | P2 |
| Projetos | kanban, etapas, prazos, notas, tarefas ligadas | **dependências entre etapas**, **arquivos do projeto** | M | P2 |
| Agenda | dia e semana | **mensal** e **anual** | M | P1 (mensal) / P2 (anual) |
| Tarefas | subtarefas, recorrência, prioridade, filtros fixos | **dependências**, recorrência avançada (ex.: "última sexta"), **filtros salvos** | M | P2 |
| Lazer | jogos, filmes, séries, livros, lugares, atividades; wishlist, nota, link, sortear | **música** como tipo, histórico de consumo, avaliações com resenha | P | P2 |
| Diário | humor, energia, texto | **fotos**, **tags**, **busca**, **calendário** | M | P2 |
| Finanças | receitas, gastos, orçamento por categoria, metas, câmbio | **despesas recorrentes**, categorias geridas, relatório por período próprio | M | P2 |

### 2.9 Notificações e Android

| Funcionalidade | Estado atual | O que falta | Compl. | Prior. |
|---|---|---|---|---|
| Alarmes nativos | ✅ `LocalNotifications` agendadas (Android); web retorna "unsupported" | Teste em aparelho; canal/som por categoria | M | 🔒 P2 |
| Lembretes de tarefas/eventos | ❌ | Agendar por `reminderMinutes`/`leadMinutes` | M | P2 |
| Central de notificações | ❌ | Lista local de avisos do app (não push) | M | P2 |
| Categorias e horários silenciosos | ◐ UI em Personalizar | **Aplicar** de verdade no agendamento | M | P2 |
| Notificações nativas Android | ◐ só alarmes | Lembretes + ações (concluir/adiar) | G | 🔒 P3 |
| Widgets nativos | ❌ | `AppWidgetProvider` (Kotlin) + bridge | G | 🔒 P3 |
| Atalhos de ações | ❌ | Ações rápidas no alarme | M | 🔒 P3 |

> Não existe teste em aparelho físico neste ambiente. Qualquer afirmação de "funciona com o app fechado" fica **pendente de validação**.

### 2.10 Proteção e recuperação

| Funcionalidade | Estado atual | O que falta | Compl. | Prior. |
|---|---|---|---|---|
| Lixeira | ◐ tarefas e eventos (últimos 8, `localStorage`) | Lixeira **global** com tabela `deleted_records` (todos os módulos), prazo de retenção | G | P1 |
| Restauração | ◐ tarefas/eventos | Restaurar qualquer registro | M | junto |
| Histórico de alterações | ✅ `activity_log` + tela | Cobertura maior (edições/exclusões) e filtro | M | P1 |
| Backup automático | ❌ | Lembrete semanal + rotação de 3 arquivos | M | P2 |
| Exportação completa | ✅ | — | — | feito |
| Importação com prévia e validação | ✅ | — | — | feito |
| Aviso de armazenamento | ✅ evento global + banner | Medidor e limpeza guiada | M | P1 |
| Proteção contra alterações não salvas | ◐ `useUnsavedChanges` (Personalizar) | Formulários de tarefas, eventos, projetos, notas… | M | P1 |

### 2.11 Qualidade e implementação

| Item | Estado | Falta |
|---|---|---|
| Arquitetura | ✅ serviços por domínio + stores Zustand + UI primitives | Manter; qualquer módulo novo entra como serviço + página `lazy` |
| Testes | ✅ 169 | Meta por fase: +8% de testes a cada entrega; testes de migração de schema |
| Build | ✅ `npm run build` (Pages) | — |
| Acessibilidade | ◐ | Auditoria de teclado/leitor de tela e contraste nos temas customizados |
| Performance | ✅ chunks manuais, rotas lazy | Orçamento formal e medição antes/depois da PWA |
| Compatibilidade de dados | ✅ migrações + backup | Teste de restauração de backup antigo a cada migração |
| Dispositivo físico | ❌ impossível aqui | Checklist manual Android (notificações, háptica, widgets, atalhos) |

---

## 3. Duplicações que devem ser evitadas

Nada disso deve ser criado de novo:

- **Perfil**: reutilizar `IdentityCard`, `identity.ts`, `customization.profiles`, `AvatarMark` e `photoStore`.
- **Personalização**: tudo em `customization` JSON (versão 1) com `parseCustomization`/`validateCustomization`; novas chaves entram com migração e padrão seguro.
- **Busca**: evoluir `SearchCommand` para Command Palette, não criar uma segunda busca.
- **Notificações**: a UI de preferências já existe; falta ligar ao agendamento, não refazer a tela.
- **Lixeira**: `recentDeletions` é a semente; generalizar em vez de criar outra.
- **Anexos**: `photoStore` já resolve imagem redimensionada em IndexedDB; extrair um `fileStore` a partir dele.
- **Widgets**: os "painéis" do dashboard já têm ordem, visibilidade e tamanho; mobile deve consumir a mesma estrutura.
- **Temas**: `ThemesPage` + `ThemePreview` já cobrem catálogo, favoritos, import/export.

---

## 4. Roadmap em fases

Cada fase termina com `tsc`, testes, build e verificação manual no navegador (desktop + viewport de celular). Nada de mega-alteração.

### Fase 0 — Fundação (sem credenciais) · recomendada para começar
1. **PWA/Service Worker** com precache do shell, runtime cache dos assets e aviso "nova versão disponível" (evita cache preso no Pages).
2. **Detector de conexão real** + indicador honesto ("Salvo neste aparelho", "Offline", "Com internet").
3. **Manifest** instalável + atalhos.
4. **Command Palette** (evolução da busca, com atalhos configuráveis) e refino de acessibilidade.
5. **Medidor de armazenamento** básico (IndexedDB) com aviso.

Critério de aceite: app abre offline depois da primeira visita; atualização não deixa cache velho; testes e build verdes.

### Fase 1 — Meu Espaço + perfil completo
Foto e capa (blobs redimensionados), apelido, bio, temas/cores favoritos, objetivos pessoais, estatísticas de uso, exportar/importar **só o perfil**, rota `/meu-espaco` com atalhos e atividade recente, menu de perfil na barra superior.
Reaproveita `customization`, `activity_log` e `photoStore`.

### Fase 2 — Barra superior e mobile
Header reorganizado (busca, captura, assistente, notificações, sync local, perfil, ações rápidas) com composição compacta no celular; bottom nav configurável com reordenação; barra compacta/expandida; FAB configurável.

### Fase 3 — Biblioteca pessoal
`library_items` + `fileStore` (PDF/imagem/arquivo com quota), coleções, etiquetas, busca, anexos polimórficos em tarefas/eventos/disciplinas/projetos; integração com materiais existentes.

### Fase 4 — Proteção e recuperação
Lixeira global com retenção e restauração por módulo; histórico mais completo; backup automático opcional; avisos de alterações não salvas em todos os formulários.

### Fase 5 — Notificações
Central in-app, lembretes de tarefas/eventos, categorias e silêncio aplicados no agendamento, testes no Android físico; depois ações e widgets nativos (Kotlin).

### Fase 6 — Música
Playlists por contexto, links e **embeds oficiais**, metadados, timer, coleções, vínculo com foco, player compacto; arquivos locais separados dos links (fase própria, com quota).

### Fase 7 — Estudos e produtividade
Flashcards + repetição espaçada (SM-2), Pomodoro e sessões de estudo, dependências em tarefas/projetos e filtros salvos, agenda mensal/anual, diário com fotos/tags/calendário, finanças recorrentes, lazer com música e histórico.

### Fase 8 — Integrações (quando houver backend/credenciais)
ICS e CSV/JSON agora; OAuth (Google Calendar/Drive/Tasks, Spotify, Notion) só com relay de backend e armazenamento seguro de tokens; sync com fila, resolução de conflitos e revogação. Compartilhamento nativo Android.

Ordem sugerida: **0 → 1 → 2 → 4 → 3 → 5 → 6 → 7 → 8**. A Fase 4 vem antes da 3 porque perda de dados em arquivos novos é pior do que falta de recurso.

---

## 5. Restrições reais e decisões necessárias

1. **OAuth sem backend é inseguro.** Guardar `access/refresh token` no `localStorage`/IndexedDB contraria o pedido de "proteção adequada". Caminhos possíveis:
   - **(A)** Relay de backend (Cloudflare Worker/Supabase Functions) só para trocar código por token e guardar refresh token cifrado — exige credenciais e um serviço extra.
   - **(B)** Integrações sem OAuth: ICS do Google Calendar, CSV/JSON de Tasks/Notion, deep links para abrir o serviço, compartilhamento nativo. Entregável já.
   - **(C)** Plugins nativos no Android com Keychain/Keystore — só Android e exige client IDs.
   *Recomendação: (B) agora, (A) quando existir backend.*
2. **Alarmes/notificações com app fechado**: só é possível afirmar depois de teste em aparelho real (fabricante, otimização de bateria e permissões mudam o resultado).
3. **Widgets Android** são código nativo (Kotlin + `AppWidgetProvider`), não páginas web. Exigem build Android e teste físico.
4. **Música offline**: apenas arquivos próprios do usuário. Nada de baixar/extrair áudio de Spotify/YouTube.
5. **Múltiplos perfis de dados**: isolamento real = banco separado por perfil (migração e troca de DB) ou coluna `profile_id` em todas as tabelas. Os "perfis" atuais são presets — decisão de produto necessária.
6. **Quotas**: IndexedDB tem limite por navegador. Biblioteca/fotos exigem limite por arquivo, total e mensagem clara; sem isso o app vira uma armadilha de armazenamento.
7. **Service Worker + GitHub Pages**: precisa de estratégia de atualização (skipWaiting controlado + aviso), senão usuários ficam presos em versão antiga.

## 6. Decisões pendentes (responder antes da Fase 1)

1. **Perfis**: (a) só presets de comportamento (como hoje), (b) várias identidades compartilhando os mesmos dados, ou (c) bancos separados por pessoa?
2. **Integrações**: seguimos com o caminho **sem OAuth** (ICS/CSV/links/share) e deixamos OAuth para quando houver backend?
3. **Ordem**: começamos pela **Fase 0** (PWA/offline/Command Palette) ou você prefere **Meu Espaço + perfil** primeiro?
4. **Biblioteca**: limite aceitável por arquivo (ex.: 25 MB) e total (ex.: 200 MB) neste aparelho?

---

## 7. O que esta auditoria **não** afirma

- Não afirma que alarmes funcionam com o app fechado (não testado em aparelho).
- Não afirma que OAuth está pronto (não há backend nem credenciais).
- Não garante que o Service Worker ficará ativo no Pages até ser implementado e testado.
- Não promete busca em conteúdo de PDF nesta fase (só nome, etiquetas e metadados).


## 8. Execução — rodada de 20/12/2026 (branch `arena/d52976b8-projeto-padr-o`)

Entregue nesta rodada, com `tsc --noEmit`, suíte de testes e build verdes:

- **App instalável / offline**: `public/manifest.webmanifest`, `public/icon-192.png`, `public/sw.js` (precache do shell, navegação *network-first*, assets *cache-first*, `SKIP_WAITING` por mensagem), registro em produção (`useServiceWorker`), selo de conexão e faixa de atualização (`PwaStatus`).
- **Barra inferior configurável**: `services/mobileNav.ts` (mín. 3, máx. 5, FAB central fixo), editor em Meu Espaço.
- **Meu Espaço** (`/meu-espaco`): perfil, metas, privacidade, estatísticas, atividade, atalhos, exportar/importar perfil (JSON `kind: 'profile'`, v1) e `services/profile.ts` com testes.
- **Temas e personalização no celular**: folha “Seu espaço” no avatar do topo, seção “Seu espaço” em `/menu`, atalhos em Configurações e cards no Meu Espaço.
- **Medidor de armazenamento** em Configurações → Backup (IndexedDB estimado, armazenamento persistente).
- **Avisos locais** (`services/notifications.ts` + sino no topo) com filtro pelas categorias de notificação já existentes.
- **Paleta de comandos**: busca vazia passa a oferecer ações rápidas (captura, assistente, tema, navegação).
- **Música** (`/musica`): playlists por contexto e faixas só com links (sem download/DRM), player oficial embutido (YouTube, Spotify, Deezer, SoundCloud, Apple), favoritas e busca. Tabelas `music_playlists`/`music_tracks` incluídas no backup completo.
- **Testes novos**: `bytes` (4), `profile` (10), `mobileNav` (6), `notifications` (6), `music` (5).

Chaves de `settings` adicionadas (somente aditivas, sem migração): `mobile_nav`, `profile_nickname`, `profile_bio`, `profile_photo_id`, `profile_photo_thumb`, `profile_cover_id`, `profile_cover_thumb`, `profile_goals`, `profile_privacy`.

### O que segue pendente (e por quê)

| Item | Depende de |
| --- | --- |
| Notificações com app fechado / alarmes confiáveis | Teste em aparelho Android real, permissões e política de bateria do fabricante |
| Gestos, vibração e atalhos nativos | Plugin Capacitor (`haptics`) + build nativo, não apenas web |
| Widgets de tela inicial | Código nativo Android (fora do escopo web) |
| Biblioteca de arquivos e flashcards | Modelagem de dados e migração próprias — próximas rodadas |
| Integrações (calendário/planilhas, Google Sala de Aula) | Credenciais/OAuth do usuário; nada foi simulado |
| Sincronização entre aparelhos | Serviço externo + resolução de conflitos; o app hoje é local |


## 9. Execução — rodada de 20/12/2026 (branch `arena/a1d0923d-projeto-padr-o`)

Tudo menos OAuth, como pedido. `tsc`, suíte de testes e build verdes; deploy no Pages concluído.

### Biblioteca universal + segundo cérebro
- Tabelas `library_items` e `item_links` (aditivas, executadas com `IF NOT EXISTS`), incluídas no backup completo nas ordens corretas.
- `fileStore.ts`: blobs no IndexedDB, **25 MB por arquivo / 200 MB no total**, com mensagens claras ao estourar. Arquivos **não** entram no backup JSON — a tela avisa e o download é individual.
- `/biblioteca`: link, anotação, arquivo (PDF/imagem/outro), pastas, etiquetas, favoritos, busca, pré-visualização, download, compartilhamento nativo e exclusão com confirmação.
- Vínculos (“Relacionado a”) com tarefa, compromisso, disciplina, projeto, trabalho e lazer, carregados sob demanda.

### Integrações sem OAuth
- `integrationCatalog.ts` com modo, permissões e requisito explícito de cada serviço; `integrationState.ts` guarda estado (uso, sincronização, erro, handle público) e **revogar** limpa cache.
- `calendarIcs.ts`: parser e gerador de `.ics` (data com/sem hora, escape, prévia, deduplicação por título+data+hora). Fuso é tratado como local e `RRULE` não é expandida — documentado.
- `/integracoes`: importar/exportar calendário, consultar perfil público do GitHub (API sem token, erros de rate limit tratados), atalhos para players/embeds e para exportações; itens com OAuth/chave aparecem como “Requer backend/chave”, sem botão falso.

### Música avançada
- `music_plays` + `focus_sessions` (no backup), capa por playlist via `photoStore`, coleção de favoritas, histórico curto e timer de foco com registro de minutos reais.

### Mobile, conforto e easter eggs
- Vibração opcional (`navigator.vibrate`, com aviso quando o aparelho não suporta), compartilhamento nativo no app e na biblioteca, modo discreto (Sereno + fundo liso + valores desfocados via `data-discreet`) e `/creditos` com conquistas calculadas (incluindo uma secreta).
- Barra inferior e menu recebem Biblioteca, Integrações e Créditos; ajuda atualizada com os novos módulos.

### Testes novos
`calendarIcs` (5), `integrationCatalog` + estado (6), `focus` (2), `achievements` (3) — suíte em **232**.

### Ainda pendente (sem mudar o que foi dito)
| Item | Depende de |
| --- | --- |
| OAuth Google/Spotify/Notion/GitHub privado | Backend de troca de código + cofre de tokens |
| Sincronização entre aparelhos | Serviço externo + resolução de conflitos |
| Web Share Target (receber compartilhamentos) | `share_target` no manifest + handler POST no service worker; precisa teste em Android |
| Gestos de navegação e háptica nativa | Plugin Capacitor + teste físico |
| Widgets Android, notificação com app fechado | Código nativo Kotlin + permissões |
| Agenda anual, diário com fotos, anexos no backup | Fases futuras (arquivos ficam no IndexedDB) |

## 10. Execução — rodada de 20/12/2026 (ORBE: segundo cérebro, modo computador e easter eggs)

- **Anotações/segundo cérebro**: parser Markdown próprio e seguro (sem `dangerouslySetInnerHTML`), wikilinks `[[Título]]` com autocompletar, backlinks por wikilink e por menção, índice de tags, grafo SVG determinístico com filtros e mesa de trabalho em três colunas no desktop. `LinkedKnowledge` passou a aparecer também em Tarefas, Agenda e Trabalhos.
- **Modo computador**: diálogo de atalhos (`?`), modo foco (`F`) persistido em `orbe_focus_mode`, paleta com modo comando (`>`) e comandos para atalhos, foco, mapa de conexões e terminal. Atalhos antigos preservados.
- **Easter eggs**: terminal retrô somente leitura (Konami, paleta e Créditos) com comandos que leem tarefas, notas, agenda, Biblioteca e vínculos; comando `1400` registra o segredo só no `localStorage`; mascote sazonal do hemisfério sul nos Créditos; arte no console. A conquista secreta Coruja foi mantida.
- **Confiabilidade**: Trabalhos ganhou aviso de alterações não salvas; a lixeira global existente segue limitada a tarefas, eventos e anotações nesta rodada.
- **Testes novos**: `knowledge` (7), `markdown` (4), `noteEditor` (6), `shortcuts` (3), `season` (2), `retroTerminal` (8). A suíte completa e o build estão registrados no relatório da rodada.
- **Ainda pendente**: capturas antes/depois, teste em Android físico, lixeira para os módulos restantes, avisos de não salvo nos formulários restantes e atualização automática de wikilinks ao renomear uma nota. Detalhes em `docs/EXPERIENCIA-COMPUTADOR.md`.
