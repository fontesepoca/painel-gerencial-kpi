# Simulador de preço: quadro do produto simplificado + "Modo auditoria"

**Data:** 02/12/2026. **Pedido de:** Gabriel. **Tamanho:** projeto (tela; nenhuma conta muda).
**Branch:** `feat/calculadora-preco-rtc`. **Situação:** implementada em 02/12/2026, sem commit; faltam os prints e a
conferência da alíquota dos créditos. **Referência:** a planilha "MODIFICAÇÕES E SIMPLIFICAÇÕES
CALCULADORA.xlsx" (enviada pelo Gabriel; o conteúdo está transcrito abaixo — a planilha não está no
repositório). **Base:** specs 2026-11-27-simulador-calculadora-rtc e
2026-12-01-simulador-totais-da-negociacao.

## O pedido

O quadro de edição do produto (o que abre ao clicar no produto da grade) ganha uma **visão
simplificada**, na ordem da planilha, e um botão **"Modo auditoria"** que mostra o quadro **como é
hoje**. Os campos de cima passam a ficar em três linhas: **Entrada**, **Custo** e **Saída**.

**Por quê:** as quatro tabelas de hoje (Entrada, Custo, Saída, Reforma e preço) mostram cada passo
da conta — bom para conferir, pesado para decidir. O comprador quer ver, de cima para baixo, como o
custo vira preço de venda.

## A planilha (transcrição)

| Etapa | Item | Alíquota | Valor (R$) | % do Preço |
|---|---|---|---|---|
| 1. Custo | Custo de compra | — | 10,0000 | 82,27% |
| | (–) Créditos de impostos (ICMS + CBS + IBS) | 25,40%* | −2,5300 | −20,81% |
| | (=) Custo líquido real | — | 7,4700 | 61,45% |
| 2. Formação | (+) Margem desejada (sobre preço base) | 17% | 1,7886 | 14,71% |
| | (+) ICMS de saída | 12% | 1,2625 | 10,39% |
| | (=) Preço base | — | 10,5211 | 86,55% |
| 3. Por fora | (+) CBS + IBS por fora (redução de 60%) | 0,4% | 0,0370 | 0,30% |
| | (+) Substituição Tributária (ST) | — | 1,5976 | 13,14% |
| Resultado | (=) Preço de Venda Final | — | 12,1557 | 100% |

*Clicando na linha de créditos ou na de CBS + IBS, o detalhamento se expande (ICMS 2,5000, CBS
0,0270, IBS 0,0030 na entrada; CBS 0,0333 e IBS 0,0037 na saída).

**Renomeações (aba da planilha):** "R$ sobre preço final" → **"Valor (R$)"**; "% sobre preço final" →
**"% do Preço"**; "Base RTC entrada (V)" → **"Custo após créditos antigos"**; "Preço depois reforma
(AR)" → **"Preço de Venda"** com selo discreto do cenário.

Os números do exemplo fecham com a nossa conta: 7,47 ÷ (1 − 17% − 12%) = 10,5211;
10,5211 + 0,037 + 1,5976 = 12,1557.

## Decisões do Gabriel (02/12/2026)

| # | Decisão |
|---|---|
| Q1 | Ordem da planilha; **simplificada é a visão padrão** ao abrir o quadro. A escolha do modo **não é guardada** (nada no navegador). |
| Q2 | **"Modo auditoria"** = o quadro de hoje (as quatro tabelas, a faixa NET/GROSS). |
| Q3 | **As renomeações valem para as duas visões** (simplificada e auditoria). |
| Q4 | O selo do "Preço de Venda" é o **cenário escolhido** ("2026 Oficial RFB", "2027…"), não um "Reforma 2026" fixo. |
| Q5 | **"% do Preço"** é sobre o preço de venda final. |
| Q6 | A **faixa NET/GROSS** (antes e depois da reforma) aparece nos dois modos. |
| Q7 | **Quadro sem rolagem**, conferido com print na Leitura ampliada. |
| Q8 | A **bonificação aparece** na cascata (sempre, mesmo zerada). |
| Q9 | Os campos de cima em três linhas, com os mesmos campos de hoje (tabela abaixo). |
| A | **Caminho A:** função pura da cascata em `lib/` + componente novo; o modo auditoria usa o `MemoriaReforma` de hoje. |

## Abordagens

| | Como | A favor | Contra |
|---|---|---|---|
| **A (escolhida)** | `lib/cascataDoPreco.ts` monta as linhas a partir do `ResultadoReforma` que o quadro já calcula; um componente novo desenha; o botão troca entre ele e o `MemoriaReforma`. | Testável sem tela (sp29); a auditoria não muda de forma; nenhum número novo. | Um componente a mais. |
| B | Reaproveitar o `MemoriaReforma`, escondendo linhas. | Menos código. | A planilha junta linhas de tabelas diferentes e muda a ordem: muitas exceções, e a auditoria arriscaria mudar. |

## A cascata (visão simplificada)

Colunas: **Item · Alíquota · Valor (R$) · % do Preço**. Uma tabela só, com as etapas como faixas de
título (1. Custo, 2. Formação, 3. Por fora, Resultado). Os valores são os do `ResultadoReforma`
(`calcularReforma`) e os mesmos que o `MemoriaReforma` mostra — **nenhuma conta nova**.

| Etapa | Linha | Valor | Quando aparece |
|---|---|---|---|
| 1. Custo | Custo de compra | `linha.vlUltPCompra` | sempre |
| | (+) IPI e frete | `precoMedio × (IPI + frete)%` | só ≠ 0 |
| | (–) Bonificação (preço médio) | `precoMedio − custo de compra` (≤ 0) | **sempre** (Q8); expande: qtd. negociada, qtd. bonificada, rateio, gera crédito? |
| | (–) Verba | `−verba` (base NET/GROSS) | sempre |
| | (–) Créditos de impostos | `−(créditoICMS + créditoPIS + créditoCOFINS + créditoCBS + créditoIBS)` | sempre; expande: cada crédito |
| | (=) Custo líquido real | `custoLiquido` | sempre |
| 2. Formação | (+) Margem desejada (sobre preço base) | `precoBase × margem%` | sempre |
| | (+) ICMS de saída | `precoBase × ICMS saída% × fator` | sempre |
| | (+) PIS/COFINS de saída | `precoBase × (PIS+COFINS)% × ativo` | só com o cenário ativo e ≠ 0 |
| | (=) Preço base | `precoBase` | sempre |
| 3. Por fora | (+) CBS + IBS por fora (redução de X%) | `cbs + ibs` | sempre; expande: CBS, IBS estadual, IBS municipal |
| | (+) Substituição Tributária (ST) | `st × fator ICMS/ST` | sempre |
| Resultado | (=) Preço de Venda — [selo do cenário] | `precoNovo` | sempre |

- **A cascata fecha:** a soma das linhas (+/–) de cada etapa dá o subtotal (=), e o resultado dá o
  `precoNovo`. O teste confere isso com bonificação, verba, IPI, frete e PIS/COFINS ativos.
- **Alíquota dos créditos** *(chamada do Claude)*: total dos créditos ÷ preço médio; no detalhe, a
  alíquota de cada crédito, como na auditoria.
- **"Redução de X%"** *(chamada do Claude)*: a redução da classe; se a da CBS e a do IBS forem
  diferentes, "redução CBS X% · IBS Y%".
- **Sem preço** (índice ≤ 0, custo ausente, base da verba não escolhida): a cascata mostra até onde dá e
  o motivo no lugar do resultado, como o quadro de hoje (`MOTIVO_SEM_PRECO`).
- **Expandir:** clicar na linha (ou Enter/Espaço com foco nela) abre as sublinhas logo abaixo, com
  recuo; `aria-expanded` na linha. Abrir não muda a altura além do que cabe (Q7).

## Os campos de cima (Q9)

| Linha | Campos (os de hoje, reorganizados) |
|---|---|
| **Entrada** | Custo (R$), IPI, ICMS de entrada, Redução de base do ICMS, PIS, COFINS, Frete FOB |
| **Custo** | CBS de hoje, Qtd. negociada, Qtd. bonificada, Bonificação gera crédito?, Verba (%), Base da verba, Verba (R$/un), Totais da negociação |
| **Saída** | Margem, ICMS de saída, ST (R$) |

- PIS e COFINS são um campo só (entrada e saída, como no SQL): ficam na Entrada, com a dica "vale
  também na saída".
- Cada linha tem o seu rótulo à esquerda (Entrada / Custo / Saída), com a cor da faixa da grade
  (verde / vermelho / azul), nos dois temas.
- O comportamento de cada campo não muda (estado embaixo do campo, totais da negociação, validação).
- Vale para os dois modos; o produto **novo** (digitado) continua com o formulário de hoje.

## O botão "Modo auditoria"

- No cabeçalho do quadro, ao lado de Cancelar/Confirmar. Alterna: "Modo auditoria" ↔ "Visão
  simplificada". `aria-pressed`.
- **Auditoria:** as quatro tabelas do `MemoriaReforma` de hoje, com as renomeações (Q3):
  "Valor (R$)", "% do Preço", "Custo após créditos antigos", "Preço de Venda" + selo do cenário. Nada
  mais muda nela.
- Abre sempre na simplificada (Q1).

## Pontos que a revisão levantou (chamadas do Claude, 02/12/2026)

- **Entradas da cascata:** `cascataDoPreco` recebe o mesmo que o `MemoriaReforma` já recebe — o
  `ResultadoReforma`, a linha calculada (`LinhaCalculada`), os percentuais, os campos da Reforma, o
  cenário (fator ICMS/ST, PIS/COFINS ativo, alíquotas nominais), a alíquota da calculadora e o
  Simples. **`lib/precoReforma.ts` não muda** (a sp21 continua igual).
- **A cascata fecha sem "resíduo de linha":** custo líquido = preço médio × (1 + IPI% + frete%) −
  créditos − verba, e preço base = custo líquido + preço base × (margem + ICMS + PIS/COFINS)%, ambas
  exatas na conta. Os valores exibidos vêm com 10 casas (`exibir`); o teste aceita diferença de até
  0,000001 entre a soma das linhas e o subtotal. Nenhuma linha absorve diferença.
- **Subtotais mostram o valor calculado** (`custoLiquido`, `precoBase`, `precoNovo`), não a soma.
- **Layout:** os campos em três linhas no topo, em largura total; a cascata embaixo, à esquerda (até
  ~56rem), e a faixa NET/GROSS à direita dela. Uma expansão aberta por vez (abrir outra fecha a
  anterior), para a altura não estourar. O `overflow-auto` continua só de reserva para tela pequena,
  como hoje; o "sem rolagem" é conferido no print com a Leitura ampliada.
- **A faixa NET/GROSS** sai do `MemoriaReforma` para um componente próprio, usado nos dois modos (a
  auditoria fica visualmente igual).
- **Verba:** a linha mostra o valor e, no rótulo, a base ("(–) Verba (base NET)"). Com verba zero,
  aparece 0,0000. Verba % sem base escolhida → sem preço, com o motivo de hoje (`baseVerba`).
- **Totais da negociação:** só mudam de lugar (para o fim da linha Custo); o bloco, a validação e a
  divisão continuam os de hoje.

## Validação

- **sp29 (nova, sem banco):** `cascataDoPreco` — o exemplo da planilha (12,1557, cada linha com o
  valor e o % da planilha); a cascata fecha em casos com bonificação, verba (NET e GROSS), IPI,
  frete, PIS/COFINS ativo, Simples, CST sem crédito; linhas condicionais (IPI e frete só ≠ 0;
  bonificação sempre); sem preço → sem resultado e com o motivo.
- **sp21** continua passando (a conta não muda).
- **Na tela (Gabriel):** prints com a Leitura ampliada, nos dois modos e nos dois temas, sem rolagem.

## Fora do escopo
- Mudar qualquer conta da Reforma.
- O quadro do produto **novo**.
- As colunas da grade.

**Vários detalhes abertos (03/12/2026, Gabriel):** abrir o detalhe de um item fechava o de outro
("um de cada vez"). Agora cada um abre e fecha sozinho. Conferir no print, com os três abertos, se o
quadro ainda cabe na tela sem rolagem.
