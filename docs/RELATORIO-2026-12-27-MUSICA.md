# ORBE — Música (Fase 2, parte restante) — 27/12/2026

Terceiro incremento do plano de benchmark, depois do Modo de Treino (`docs/RELATORIO-2026-12-27-MODO-DE-TREINO.md`) e do Painel de trabalho + orçamento de bundle (`docs/RELATORIO-2026-12-27-WORKSPACE-ORCAMENTO.md`).

O módulo de Música já tinha playlists por contexto, links com player oficial embutido, coleção de favoritas, histórico curto, capa por playlist, timer de foco e backup. Esta rodada fechou as lacunas de uso diário do módulo, sem mudar o schema nem tocar no tema Lavender.

## 1. O que mudou

### Serviço (`src/services/music.ts`)

- **Links mais seguros**: `normalizeUrl` agora descarta esquemas que não sejam `http(s)` (`javascript:`, `data:`, `file:`, `mailto:`…). Novo `safeExternalUrl(raw)` só devolve href para endereço `http(s)`; texto solto (ex.: “ontem à noite”) continua aceito como anotação, mas não vira botão de abrir.
- **Link repetido**: `findTrackByUrl` + checagem em `addTrack`/`updateTrack` recusam o mesmo link duas vezes na mesma playlist, com mensagem citando a faixa que já existe (`Este link já está na playlist como “X”.`). Faixas sem link não são comparadas.
- **Editar faixa**: `updateTrack(id, { title, artist, url })` corrige nome, artista e link, reclassifica a origem (`detectSource`) e mantém a posição.
- **Ordem manual**: `listTracks` passou a ordenar por `position` (ordem em que o usuário organizou). A estrela continua marcando favoritas e a coleção de favoritas não mudou. Novos: `moveTrackInList` (puro), `reorderTracks` (posições 1..n) e `moveTrack(playlistId, id, 'up' | 'down')`.
- `deleteTrack`/`deletePlaylist` continuam apagando como antes; nenhuma tabela ou coluna nova (schema segue na v3).

### Timer de foco (`src/services/focus.ts`, `src/components/FocusTimer.tsx`)

- O contador agora é derivado de um **prazo em timestamp** (`Date.now() + restante`), não de decrementos por `setInterval`. Se a aba dormir ou o navegador atrasar o intervalo, o tempo mostrado continua correto.
- Funções puras testáveis: `remainingFromDeadline(deadlineMs, nowMs)` e `focusElapsedMinutes(totalSeconds, remainingSeconds)` (mínimo de 1 minuto, máximo o total do preset).
- “Encerrar e salvar” calcula os minutos decorridos no instante do clique (não no último tick); pausa congela o tempo e “Continuar” retoma de onde parou.
- Trocar o preset (15/25/50) fica bloqueado enquanto existe sessão rodando ou pausada — antes dava para mudar o total no meio e o tempo decorrido saía errado. “Zerar” libera de novo.
- Guarda contra finalização dupla (auto ao zerar + clique manual) e contra registro sem ter começado.

### Página (`src/pages/MusicPage.tsx`)

- **Player não fecha ao trocar de playlist**: a faixa em reprodução é guardada como cópia do registro, não procurada na playlist aberta. Trocar de playlist ou tocar a partir das favoritas mantém o player aberto; fechar o player, remover a faixa ou excluir a playlist dele fecha o player.
- **Editar faixa** pelo lápis na linha: modal com Faixa, Artista (opcional) e Link, dica do que o link vai fazer (player embutido / abre fora / endereço não http(s) / sem link). Erros (como link repetido) aparecem **dentro do modal**, que continua aberto com os dados preenchidos. Se a faixa editada está tocando, o player é atualizado na hora.
- **Reordenar** com setas para cima/baixo na linha da faixa, gravando a nova ordem no banco. As setas ficam desabilitadas na primeira/última faixa e enquanto há busca ou filtro de favoritas ativo (para a ordem não parecer “não mexer”); uma dica explica isso quando a lista está completa.
- **Copiar lista** (ícone de copiar no cabeçalho da playlist) usando `playlistAsText` (nome, artista e link): copia via `copyToClipboard` e mostra “Lista de ‘X’ copiada: N faixas…” ou o aviso honesto de que o navegador não deixou copiar. O botão fica desabilitado em playlist vazia.
- **Favoritar na playlist** agora recarrega também o resumo e a coleção de favoritas (antes só a lista de faixas era atualizada e o contador ficava velho).
- **Carga inicial**: favoritas e histórico (“Ouvido recentemente”) passam a ser buscados já ao abrir a página; antes só apareciam depois de alguma alteração.
- **Abrir no app original** só aparece para link `http(s)`; “Tocar” fica desabilitado sem link válido e a linha mostra “sem link” nesse caso. O erro de salvar playlist também passou a aparecer dentro do modal.
- Layout da linha da faixa: em telas estreitas os botões de ação vão para uma segunda linha alinhada à direita (não espremem o título); em `sm+` ficam na mesma linha.

### Utilitário (`src/utils/clipboard.ts`)

- `copyToClipboard` virou utilitário compartilhado (API moderna com fallback `execCommand`); `src/services/dataTransfer.ts` passou a reexportá-lo, sem mudar quem já importava de lá. Isso evita puxar o chunk de transferência de dados só para copiar texto.

## 2. Arquivos tocados

- `src/services/music.ts` e `src/services/music.test.ts`
- `src/services/focus.ts` e `src/services/focus.test.ts`
- `src/components/FocusTimer.tsx` e `src/components/FocusTimer.test.tsx` (novo)
- `src/pages/MusicPage.tsx` e `src/pages/MusicPage.test.tsx` (novo)
- `src/utils/clipboard.ts` (novo) e `src/services/dataTransfer.ts` (reexportação)

## 3. Verificação

- `npx tsc --noEmit`: limpo.
- `npm run build`: concluído; orçamento de bundle aprovado:
  - JS inicial: 148,7 kB gz (466,6 kB) — orçamento 190 kB gz; antes 148,6 kB gz;
  - maior chunk (`index`): 76 kB gz — orçamento 110 kB gz;
  - JS total: 577,2 kB gz (1.842,8 kB, 123 arquivos) — orçamento 750 kB gz; antes 575 kB gz / 121 arquivos;
  - chunk da página de Música (lazy): 39 kB crus / 11 kB gz (antes 31 kB / 9 kB gz). O crescimento fica só no chunk carregado ao abrir `/musica`; o JS inicial não mudou de forma relevante.
- Testes novos (27):
  - `src/services/music.test.ts`: +7 (links perigosos descartados, `safeExternalUrl`, sem embed para esquema perigoso, link repetido com normalização, ignorar a própria faixa/sem link, mover para cima/baixo, limites e lista original preservada) → 12 no arquivo;
  - `src/services/focus.test.ts`: +4 (`remainingFromDeadline` por relógio, nunca negativo depois do prazo, prazo inválido, `focusElapsedMinutes` com mínimo/máximo) → 6 no arquivo;
  - `src/components/FocusTimer.test.tsx`: 6 (contador por relógio e pausa, término automático grava 25 min com a playlist, encerrar no meio grava os minutos decorridos, falha do serviço exibida sem fingir sucesso, preset travado com sessão pausada e liberado ao zerar, não encerra sem começar);
  - `src/pages/MusicPage.test.tsx`: 10 (player permanece ao trocar de playlist, excluir a faixa tocando fecha o player, editar faixa e recarregar, erro de link repetido dentro do modal, aviso de link repetido ao adicionar, reordenar e travar com busca/filtro, copiar lista com sucesso e com falha, favoritar atualiza resumo e coleção, carga inicial de favoritas e histórico, faixa sem link http(s) não toca nem mostra “abrir”).
- Suíte completa (`npx vitest run`): **65 arquivos / 511 testes passaram** (eram 63 / 484).

## 4. Limites honestos

- Não houve verificação visual em navegador (desktop ou largura de celular) nem em Android físico; a validação foi por testes, `tsc`, build e leitura de código. Em especial, o layout da linha da faixa com os botões em duas linhas em telas estreitas não foi conferido a olho.
- O timer de foco continua **só em memória enquanto roda**: fechar ou recarregar a página perde a contagem em andamento (as sessões já encerradas continuam salvas). Não há notificação nem bloqueio de apps com o app fechado.
- A ordem manual vale para a playlist aberta; as setas ficam desabilitadas durante busca ou filtro de favoritas, e a coleção de favoritas continua ordenada por última alteração.
- O bloqueio de link repetido compara o endereço normalizado de forma exata: o mesmo vídeo com parâmetros diferentes (ex.: `?t=30` ou `?si=...`) não é reconhecido como repetido.
- Copiar lista depende da permissão de área de transferência do navegador/WebView; quando não é permitido, o app avisa em vez de fingir.
- Nenhum áudio é baixado e nada toca offline; links continuam abrindo apenas players oficiais embutidos ou o app original.

## 5. Próximos passos

1. Fase 3: Autocuidado / Guarda-roupa / Outfits.
2. Fase 4: Finanças / Porquinhos.
3. Fase 5: Meu Dia / Planejamento / Rotinas / Alarmes.
