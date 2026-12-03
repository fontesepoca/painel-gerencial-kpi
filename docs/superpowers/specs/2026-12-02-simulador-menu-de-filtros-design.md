# Simulador de preço: menu "Filtros" (Giro, fora de linha e colunas opcionais)

**Data:** 02/12/2026. **Pedido de:** Gabriel ("compactar um pouco os filtros"). **Tamanho:** mudança
pequena (só tela; nenhuma conta muda). **Branch:** `feat/calculadora-preco-rtc`. **Situação:**
aprovada em 02/12/2026 ("ok"). **Mudou em 03/12/2026:** os "Exibir" saíram para o botão de colunas
(spec 2026-12-03-simulador-escolher-colunas) e o "Giro" passou a "Curva ABC". Também em 03/12/2026
(Gabriel: "padronizado como os filtros de checkbox"), as classes A, B e C da Curva ABC viraram
caixas de marcar, no padrão das do painel de colunas (antes eram botões que acendiam); a última
marcada fica desligada.

## O pedido
Tirar o **Giro** e o **Incl. fora linha** da linha dos filtros e pôr num submenu, como o "⋯", com
ícone de filtro. No mesmo menu, **Exibir Classe Trib**, **Exibir CST** e **Exibir NCM**.

## Como fica
- **Botão "Filtros"** ao lado do "⋯", antes do selo do cenário. Ícone: três linhas da maior para a
  menor (escolha minha: o menu também exibe colunas, e o funil diz só "filtro"). Abre um painel;
  fecha com clique fora ou Esc, como o "⋯". Só aparece com consulta (como o Giro hoje).
- **Painel em duas partes:**
  - *Filtrar a consulta:* Giro (A, B, C; ao menos uma marcada) e "Incluir fora de linha" (switch).
    Os dois refazem a consulta, como hoje.
  - *Colunas da grade:* Exibir Classe Trib, Exibir CST, Exibir NCM. Escondem ou mostram na hora,
    sem ir ao banco. "Exibir NCM" esconde a coluna inteira (NCM e a descrição da tributação).
- **Aviso no botão:** azul, com a quantidade de opções fora do padrão (Giro sem todas, fora de
  linha ligado, coluna escondida).
- **Padrão a cada visita:** Giro com todas, sem fora de linha, as três colunas à vista. Nada no
  navegador.
- **"Só simulados"** continua na linha (fora do menu).

## Abordagem
As colunas escondem como os grupos que encolhem (spec 2026-12-02-simulador-grupos-recolhiveis): as
células ficam na página com `display:none` pela classe da tabela (`oculta-classeTrib`,
`oculta-cst`, `oculta-ncm`; posições 4, 5 e 6), e o nth-child das faixas de cor não muda. O
`colSpan` do título vazio acima delas e o das linhas que cruzam a tabela diminuem junto. Regra e
contagem em `lib/gruposRecolhiveis.ts`; teste sp31.

## Validação
- sp31 ampliado: colunas opcionais, colSpan e a contagem do aviso.
- tsc e eslint limpos; sp28–sp30 continuam passando.
- Print do Gabriel com o menu aberto e uma coluna escondida.
