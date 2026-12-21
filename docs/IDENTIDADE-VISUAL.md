# ORBE — identidade visual e telas de abertura

Documento curto para as decisões visuais. A regra é simples: cada efeito precisa servir a alguma coisa. O que era decoração genérica saiu.

## Marca

- **Nome:** ORBE, com a assinatura “Sua vida, conectada.” — a ideia de um centro que conecta dia, projetos, estudos, notas e memória em vez de um app para cada coisa. A pessoa ainda pode dar outro nome ao próprio espaço (espaços chamados “Ritmo” ou “Central de Rotina” voltam a exibir ORBE).
- **Metadados:** `index.html` (título, descrição, splash), `public/manifest.webmanifest`, `public/sw.js` (cache `orbe-*`), `capacitor.config.ts` e notificações locais usam ORBE.

- **Conceito:** um mostrador de dia. O anel da rotina é aberto no canto superior direito e o ponteiro aponta para fora. A rotina organiza o dia, não prende.
- **Desenho:** chapado, sem gradiente, sem brilho, sem sombra colorida. O anel e o ponteiro usam a cor de destaque do tema; o ponto central usa a tinta do texto (`--text`), então funciona em temas claros e escuros.
- **Sem placa:** o símbolo da interface é só o desenho, com transparência real. Não há mais quadrado arredondado escuro atrás dele (barra lateral, topo do celular, abertura, login/boas-vindas, créditos e splash estático do `index.html`).
- **Arquivos:** `BrandMark` (SVG inline) e `public/icon.svg` (favicon transparente, com cores que trocam por `prefers-color-scheme`). Os PNGs `icon-180`, `icon-192` e `icon-512` são ícones de instalação PWA e podem manter o fundo próprio; `favicon-32.png` é transparente.
- **Wordmark:** o nome usa uma serifada editorial (`--font-display`, pilha do sistema, zero download) e a assinatura vai em caixa alta pequena com tracking.
- **Reprodutibilidade:** `python3 scripts/generate-icons.py` regera os PNGs sem dependência externa (o favicon sai transparente e os ícones de instalação mantêm o fundo).

## Meu dia

- **Ordem de leitura:** cabeçalho (data, saudação, resumo real do dia, ações) → captura rápida → próxima atividade recomendada → eventos e tarefas de hoje → alertas importantes → hábitos e progresso → próximos dias → projetos em andamento. O que é secundário continua compacto ou recolhido.
- **Cabeçalho editorial:** data e hora em caixa alta pequena, saudação grande em serifada, resumo com números reais (tarefas, compromissos e hábitos do dia), avatar discreto e ações curtas (Assistente, Capturar, personalizar).
- **Captura rápida:** campo destacado logo abaixo do cabeçalho, com exemplo no texto de apoio, sugestões clicáveis, atalho `C` (fora de campos de texto), prévia do que será interpretado (título, dia, hora, duração, prioridade) e confirmação ao salvar. `N` abre a folha completa de nova tarefa e `Ctrl+K`/`Cmd+K` continua abrindo a paleta de comandos. Sempre acessível, sem depender de um widget estar visível.
- **Próxima atividade:** faixa com trilho lateral na cor do tom (destaque, atenção, perigo, informação, hábito), selos de horário, duração e prioridade, motivo em texto e ações reais: abrir, concluir quando é tarefa, adiar para amanhã quando é tarefa e perguntar ao assistente em compromissos ou atrasos.
- **Linha do tempo:** horários tabulares, estados claros para concluído (título riscado, opacidade menor), atual (fundo tintado, filete lateral, selo “Agora”) e futuro (horário mais suave). Nada de horários inventados: só entram eventos e rotinas com horário real.
- **Estados dinâmicos:** primeiro acesso, dia vazio, dia cheio, muitas atrasadas, retorno após dias, prazos importantes e poucas atividades trocam o texto de apoio e os atalhos, sem encher a tela.

## Temas

- **Aurora (padrão):** editorial e sóbrio. Papel liso com sombra monocromática no topo, cartões sólidos, serifada na saudação, destaque sólido.
- **Sereno (id `minimal`):** minimalista e calmo. Sem sombra, linhas finas, entrada com apenas filete inferior, navegação sem pílula, títulos sem caixa alta, destaque em traço.
- **Glass / Liquid:** transparência controlada, camadas e bordas de luz; desfoque só onde ajuda a separar camadas.
- **AMOLED:** preto real, superfícies quase pretas, luz só no essencial (destaque em rótulos e estado ativo), sem sombras.
- **Vibrante:** papel quente com rosa-magenta, pêssego e violeta; cantos macios, botões em pílula, títulos com serifa e destaque forte na navegação e nos selos.

## Tela de abertura

- Splash estático no `index.html` (antes do React) + `BootScreen` no mesmo desenho: símbolo transparente, data real, título e etapas verdadeiras (banco local, preferências, dados).
- O esqueleto tem o formato do painel e só pulsa a opacidade.
- Se passar de 5 s, aparece a explicação e o botão de recarregar. Os 10 s de fallback continuam valendo quando o bundle não monta.

## Regras que valem para o resto do app

1. No tema padrão, nada de gradiente decorativo em fundo, cartão, botão ou logo. Cor de destaque é sólida. Temas com identidade própria (Glass, Vibrante, Kawaii etc.) podem usar os efeitos declarados neles.
2. Sem “vidro” na navegação do tema padrão: barra superior, lateral e barra inferior são opacas. Desfoque fica nos modais e nos temas de vidro.
3. Sem emenda de cartão dentro de cartão nem três cartões iguais com ícone. Números viram uma fita com divisórias.
4. Sem travessão (—) em texto de interface. Vírgula, dois-pontos ou ponto final resolvem.
5. Movimento só para mudança de estado. Nada de escala no hover de elementos que não são botões. `prefers-reduced-motion` desliga animações e transições.
6. Fundo padrão é “Papel”: liso com uma sombra monocromática no topo. “Liso” e “Grade” continuam disponíveis.
7. Estados nunca dependem só da cor: selos, rótulos e ícones acompanham.

## Segundo cérebro e modo computador

- **Anotações**: Markdown em React (sem HTML cru), wikilinks em tom de destaque com sublinhado discreto; wikilink sem anotação usa o tom de atenção e tracejado, nunca só a cor. Backlinks e relações usam os mesmos cartões e chips do resto do app.
- **Grafo**: anotações em `--accent`, Biblioteca em `--text`, entidades em `--ok`, fantasmas em `--warn` com contorno tracejado. Linhas cheias são vínculos; tracejadas, wikilinks sem anotação.
- **Mesa de trabalho**: a partir de 1024 px, explorador, editor e pré-visualização; a partir de 1536 px, painel de backlinks. No celular, cartões e o mesmo editor em coluna única.
- **Modo foco**: esconde a barra lateral e reduz o topo. Não cria um tema novo nem muda tokens de cor.
- **Easter eggs**: o terminal usa paleta própria escura de fósforo, com texto claro e foco visível; o mascote usa ícones de traço (sem emoji) e movimento curto que `prefers-reduced-motion` desliga. Ambos ficam fora do fluxo principal e não competem com o conteúdo.
