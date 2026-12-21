# Plano — experiência completa, organização inteligente e integrações

Auditoria feita sobre `main` (`c6095d5`, após as rodadas de PWA, Meu Espaço, avisos e música).
Este documento é a **matriz de trabalho**: o que já existe, o que falta, o que será feito e o que
depende de credenciais, backend ou teste físico. Nada aqui é promessa de integração não implementada.

## 0. O que já existe (não será duplicado)

| Área | Já implementado |
| --- | --- |
| Captura | `QuickAddSheet` (tarefa com data/hora/prioridade via `parseTaskText`), atalho `N`, `/caixa` com tipos e conversão para tarefa/evento/nota/projeto |
| Busca | `Ctrl+K` com busca em 12 módulos, criação de tarefa na primeira linha e, na busca vazia, ações rápidas |
| Painel | “Preciso da sua atenção”, foco atual, plano sugerido, linha do tempo, hábitos, equilíbrio de áreas, prazos, layout configurável (`dash_layout`) |
| Administração | `routineEngine` (conflitos, sobrecarga, atrasos, prazos), `smartPlanner` (blocos livres), reorganização manual, revisão diária/semanal, `autoDone` |
| Assistente | Regras locais com prévia/confirmação/desfazer, perguntas de esclarecimento, respostas sobre os dados |
| Música | Playlists por contexto, links com player oficial, favoritas, busca |
| Mobile | PWA offline, barra inferior configurável, Meu Espaço, folha de personalização no avatar, compartilhamento por `navigator.share` em pontos isolados? (não há) |
| Dados | IndexedDB + backup completo, lixeira de tarefas/eventos (`recentDeletions`), exportação/importação, `activity_log` |
| Integrações | Clima (Open-Meteo), feriados (BrasilAPI), câmbio (AwesomeAPI), Open Library — todas opcionais, sem OAuth |
| Identidade | Nome, avatar, tom, frase, densidade, estilo, fundo, perfis (presets) e `profile_onboarded` |

## 1. Matriz de lacunas → ação

| # | Pedido | Estado atual | Lacuna real | Ação nesta rodada |
| --- | --- | --- | --- | --- |
| 1 | Onboarding | ✅ **feito**: `/boas-vindas` com 8 etapas, retomável e com “refazer tour” em Ajuda | — | Entregue nesta rodada |
| 2 | Meu dia | ✅ **feito**: próximo passo recomendado, boas-vindas de volta, primeiros passos com tour/captura/ajuda | Resumo de amanhã e sobrecarga detalhada já existem em widgets | Parcial: próximos estados na etapa de administração |
| 3 | Caixa universal | ✅ **feito**: `capture.ts` + `captureSave.ts` classificam e gravam; triagem com sugestão e lote | Links, arquivos e voz entram na etapa de biblioteca/mobile | Fase concluída para texto |
| 4 | Administração | Manual + plano sugerido | Sem níveis, sem replanejamento automático com desfazer | Modo assistido como padrão (**documentado**); automação revisada na próxima etapa |
| 5 | Integrações web | ✅ **feito**: catálogo com modo/permissões/estado, .ics, GitHub público, revogar | OAuth segue fora (backend) | Entregue sem simular conexão |
| 6 | Música avançada | ✅ **feito**: capas, favoritas, histórico, timer de foco e sessões | Bloqueio de apps não existe | Entregue |
| 7 | Biblioteca | ✅ **feito**: `library_items` + `fileStore` com quota, pastas, etiquetas, preview e download | Backup de arquivos continua manual | Entregue |
| 8 | Segundo cérebro | ✅ **feito**: vínculos bidirecionais entre notas/Biblioteca e tarefas, eventos, disciplinas, projetos, trabalhos e lazer; Markdown seguro, wikilinks com autocompletar, backlinks, índice de tags e grafo visual em SVG; mesa de trabalho no desktop | Renomear nota não atualiza wikilinks antigos; sem tabelas/imagens no Markdown | Entregue (detalhes em `docs/EXPERIENCIA-COMPUTADOR.md`) |
| 9 | UI/UX | ✅ **feito**: Central de ajuda `/ajuda` com busca, FAQ, glossário e link contextual no topo | Refinos visuais pontuais seguem contínuos | Entregue nesta rodada |
| 10 | Mobile | PWA, barra configurável | Gestos, háptica, compartilhamento, upload | **Etapa 7** (háptica/gestos dependem de plugin e aparelho) |
| 11 | Modo discreto | ✅ **feito**: Sereno + fundo liso + valores desfocados, aviso de que não é segurança | — | Entregue |
| 12 | Easter eggs | ✅ **feito**: `/creditos`, conquistas reais e uma secreta; mascote sazonal, terminal retrô (Konami/paleta/Créditos) que só lê dados e segredo local da sala 1400; arte no console | Nada pendente conhecido | Entregue (detalhes em `docs/EXPERIENCIA-COMPUTADOR.md`) |
| 13 | Ajuda | ✅ **feito**: `/ajuda` (22 tópicos, FAQ, glossário, busca, “refazer tour”) | Tutorial em vídeo/imagem não existe | Entregue nesta rodada |
| 14 | Confiabilidade | Backup, lixeira global (tarefas, eventos, anotações), avisos de não salvo em tarefas, agenda, anotações, projetos, trabalhos e temas | Lixeira para projetos/disciplinas/trabalhos/hábitos/Biblioteca e avisos em alguns formulários restantes | Parcial: o que falta está listado em `docs/EXPERIENCIA-COMPUTADOR.md` |
| 15 | Entrega | `tsc`, Vitest, build e `cap sync` executados nesta rodada | Capturas antes/depois e teste em Android físico | Parcial: sem capturas nesta rodada |
| 16 | Modo computador | ✅ **feito**: mesa de anotações, diálogo de atalhos (`?`), modo foco (`F`), paleta com modo comando (`>`), atalhos de desktop | Teste manual em navegador real e leitor de tela | Entregue (detalhes em `docs/EXPERIENCIA-COMPUTADOR.md`) |

## 2. Decisões de produto (mantidas)

- **Sem OAuth nesta rodada**: nenhum token, nenhum `client_secret`, nenhuma conexão fingida. OAuth com Google/Spotify/Notion continua exigindo backend (relay) e será feito só quando existir.
- **Onboarding não cria dados por conta própria**: a etapa de rotina apenas explica e oferece o atalho para a rotina base; nada de aulas, hábitos ou compromissos inventados.
- **Captura não “transforma tudo em tarefa”**: o texto é classificado e o usuário confirma o destino; quando falta dado (valor, data), o app **pergunta** em vez de adivinhar.
- **Modo automático não altera dados acadêmicos/financeiros** e sempre oferece desfazer.

## 3. Ordem de execução (atualizada)

1. ✅ Onboarding + captura universal (feito)
2. ✅ Painel por estado + próximo passo (feito)
3. ✅ Ajuda contextual (feito)
3b. Testes novos: `capture` (11) e `helpContent` (5); suíte em 216
4. Administração assistida com desfazer e histórico
5. Biblioteca + segundo cérebro
6. Catálogo de integrações com adaptadores
7. Música avançada
8. Mobile (gestos/háptica), modo discreto, easter eggs

## 4. Dependências e limites honestos

| Recurso | Depende de |
| --- | --- |
| OAuth (Google, Spotify, Notion, GitHub…) | Backend de troca de código + armazenamento seguro de tokens |
| Sincronização entre aparelhos | Serviço externo + resolução de conflitos |
| Notificação com app fechado | Teste em Android real, permissões e política de bateria |
| Gestos/vibração/widgets | Plugin Capacitor e build nativo |
| Arquivos grandes | Quota do navegador; exige limite por arquivo e aviso |
| TMDB / bibliotecas externas | Chave de API pública (documentada, sem inventar endpoints) |
