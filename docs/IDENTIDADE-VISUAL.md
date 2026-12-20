# Identidade visual e telas de abertura

Documento curto para as decisões visuais desta rodada. A regra é simples: cada efeito precisa servir a alguma coisa. O que era decoração genérica saiu.

## Marca

- **Conceito:** um mostrador de dia. O anel da rotina é aberto no canto superior direito e o ponteiro aponta para fora. A rotina organiza o dia, não prende.
- **Desenho:** chapado, tinta `#0d1411` sobre a cor de destaque do tema. Sem gradiente, sem brilho, sem sombra colorida. A mesma geometria vale para o SVG do favicon, para os PNGs (32/180/192/512) e para o componente `BrandMark`.
- **Wordmark:** o nome usa uma serifada editorial (`--font-display`, pilha do sistema, zero download) e a assinatura vai em caixa alta pequena com tracking. É o único lugar do app com serifa, além da saudação do painel e da tela de abertura.
- **Reprodutibilidade:** `python3 scripts/generate-icons.py` regera os PNGs sem dependência externa.

## Meu dia

- **Cabeçalho editorial:** data e hora em caixa alta pequena, saudação grande em serifada, uma frase com números reais (tarefas, compromissos e hábitos do dia). Avatar discreto à direita.
- **Linha de estado:** "Agora/Depois" com horário, modo do dia, clima (opcional), atrasos e uma barra fina de conclusão `3/7 hoje`. Nada de anel decorativo.
- **Próximo passo:** faixa com régua forte no topo, o **item real** como título e o motivo embaixo (prazo, horário, tempo estimado, prioridade). É a decisão principal da tela.
- **Prioridade de agora:** superfície sólida, título em serifada e a captura rápida no rodapé do bloco.
- **Hierarquia:** atenção → hábitos → continuar → prioridade → dia → "O resto do dia". O que é secundário fica atrás de uma linha "O resto do dia", não de um cartão extra.

## Tela de abertura

- Splash estático no `index.html` (antes do React) + `BootScreen` no mesmo desenho: marca, data real, título e **etapas verdadeiras** (banco local, preferências, dados).
- O esqueleto tem o formato do painel e só pulsa a opacidade. Sem barra de progresso inventada e sem spinner.
- Se passar de 5 s, aparece a explicação e o botão de recarregar. Os 10 s de fallback continuam valendo quando o bundle não monta.

## Regras que valem para o resto do app

1. Nada de gradiente decorativo em fundo, cartão, botão ou logo. Cor de destaque é sólida.
2. Sem "vidro" na navegação: barra superior, lateral e barra inferior são opacas. Desfoque fica só nos modais, onde ajuda a separar camadas.
3. Sem emenda de cartão dentro de cartão nem três cartões iguais com ícone. Números viram uma fita com divisórias.
4. Sem travessão (—) em texto de interface. Vírgula, dois-pontos ou ponto final resolvem.
5. Movimento só para mudança de estado. Nada de escala no hover de elementos que não são botões.
6. Fundo padrão é "Papel": liso com uma sombra monocromática no topo. "Liso" e "Grade" continuam disponíveis.
