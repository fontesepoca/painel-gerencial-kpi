# Simulador de preço: grade compacta (mais colunas na tela)

**Data:** 03/12/2026. **Pedido de:** Gabriel ("reduzir o padding das células ao máximo, para
aumentar a quantidade de colunas visíveis"; pediram tudo numa tela só). **Tamanho:** mudança
pequena (só tela: CSS e duas classes; nenhuma conta muda). **Branch:** `feat/calculadora-preco-rtc`.
**Situação:** aprovada e implementada em 03/12/2026.

## O porquê
A grade tem 42 colunas. A margem lateral de cada célula (`--celula-x`) é 12px na leitura padrão e
16px na ampliada: só de margem são ~1.000px (padrão) a ~1.300px (ampliada) — quase um monitor. Os
títulos em maiúsculas espaçadas numa linha e o texto do anexo na coluna NCM alargam mais.

## Abordagens
- **Caso 1 — grade compacta (esta spec).** Tirar o espaço vazio sem mexer na fonte: margens
  mínimas, títulos em até duas linhas, NCM sem o texto do anexo, campos de digitar mais estreitos.
- Caso 2 — "Caber na tela" (botão que reduz a grade inteira até a largura da janela, com piso de
  fonte legível). **Fica para depois**, se o caso 1 com a tela cheia não bastar: as 42 colunas
  numa tela de 1.920px dão ~45px por coluna, e isso só cabe diminuindo a fonte.

## Como fica (só na leitura PADRÃO — Gabriel: "melhor não aplicarmos na leitura ampliada")
A leitura ampliada continua exatamente como hoje. Tudo vale só para a `.tabela-simulador`; o DRE e
os quadros não mudam.

| O quê | Hoje (padrão) | Compacta |
|---|---|---|
| Margem lateral da célula | 12px | 4px |
| Margem vertical da célula | 4px | 2px |
| Títulos das colunas (2ª linha do cabeçalho) | uma linha, letras espaçadas | até duas linhas, sem espaçamento extra entre letras |
| Coluna NCM · Trib | NCM + texto da tributação em até 2 linhas (largura fixa 11rem) | só "NCM 33061000"; o texto da tributação vai para a dica da célula (Gabriel: "pode sair e ficar na dica") |
| Campo de digitar o custo de compra | 8,5 letras | 6,5 letras |

- A fonte, as cores, as faixas dos grupos e a coluna fixa do produto não mudam.
- Os títulos dos grupos (1ª linha do cabeçalho) continuam numa linha.
- Os campos que já têm 6 letras (quantidades, verba) ficam como estão.
- *Decisão minha:* 4px, e não 0: com 0 os números de colunas vizinhas encostam nas divisórias.

## Como se faz
- `globals.css`: um bloco `html[data-leitura="padrao"] .tabela-simulador` que redefine
  `--celula-x` e `--celula-y`, deixa os títulos da 2ª linha do cabeçalho quebrarem
  (`white-space: normal`, `letter-spacing: normal`), esconde o texto da tributação do NCM e solta a
  largura fixa dela, e estreita o campo do custo de compra.
- `TabelaSimulador.tsx`: classes nos dois pontos que o CSS precisa achar (o texto da tributação do
  NCM e o campo do custo de compra) e a dica da célula do NCM com a tributação.
- As regras de largura das colunas fixas e as divisórias (box-shadow) não mudam.

## Validação
- tsc e eslint limpos; sp28–sp32 passando.
- Gabriel, na tela: a mesma consulta antes e depois, na leitura padrão, contando quantas colunas
  cabem; conferir que a ampliada ficou igual; os dois temas; a dica do NCM.

## Depois do print (03/12/2026)
Num monitor wide a grade não usava a largura toda: a página do simulador herdava o teto do DRE
(`max-w-[110rem]`, ~1.760px). O teto saiu só do simulador; o DRE fica como está.

**Situação RFB (03/12/2026, Gabriel: "ainda está grande demais"):** a célula tinha largura fixa de
8rem (`w-32`). Na grade compacta ela sai (`situacao-rfb`, globals.css): a coluna mede o texto
("Calculado"), e o "Sem tributação RTC no cadastro" quebra em linhas. A ampliada fica como estava.

**Títulos centralizados (03/12/2026, Gabriel):** os títulos das colunas, que eram à direita (números)
ou à esquerda (texto), ficam todos no centro, nas duas leituras. Os números das células seguem à direita.

**Correção e divisória (03/12/2026):** a primeira versão não centralizou: o `cn` não resolve conflito, e o
`text-left` da constante `TH` vencia o `text-center` somado. O centro foi para a própria constante. A
linha entre os títulos e os produtos ficou com 2px, na cor dos textos de apoio (a mesma da linha
entre um produto e outro). As divisórias verticais não mudaram.
