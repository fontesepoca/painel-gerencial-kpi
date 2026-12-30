# Simulador: Sell in, Sell out e Verba total

**Data:** 30/12/2026 · **Branch:** `feat/calculadora-preco-rtc` · **Situação:** aprovada em 30/12/2026 (2ª versão), implementada e conferida na tela, com gravação e volta pelo pré-pedido 44275, na homologação. **Mudança depois da aprovação:** o sell out também é sempre sobre o NET (pedido 3)

**Pedidos do Gabriel, 30/12/2026:**

1. "Ao lado da verba em %, precisamos trazer as colunas: SELL IN e SELL OUT. Elas são preenchíveis, e precisam somar na
   verba %. Default zero."
2. "Acho melhor na verdade trabalharmos com mais uma coluna, chamada "Verba total", e podermos adicionar a verba, o sell in e
   o sell out. Sempre em porcentagem. Detalhe: Sell in é sempre sobre o preço NET."
3. "O cálculo do Sell Out não deve ser baseado na escolha net / gross. Ele deve ser sempre pelo NET."

O segundo substitui a primeira versão desta spec, em que a própria Verba % mostrava a soma.

## O que muda

A grade e o quadro do produto ganham dois campos para digitar, **Sell in %** e **Sell out %**, e um calculado, **Verba total %**.

```
COMPRA
… | Un. bonificadas | Verba % | Sell in % | Sell out % | Verba total % | Base da verba | Verba (R$/un)
  |      [12]       |  [3]    |    [2]    |    [0]     |       5       |   [NET ▾]     |    [0]
                      digita     digita      digita        calculada      só a Verba %
```

Cada campo guarda e mostra só o que foi digitado nele. A Verba % continua como é hoje.

## A conta

```
Verba total %  = Verba % + Sell in % + Sell out %                        (só para ver)

Verba em R$    =  Verba %                 × base escolhida (NET ou GROSS)
               + (Sell in % + Sell out %) × custo NET                    (sempre)
               +  Verba (R$/un)                                          (como hoje)
```

O preço usa a verba em R$. A Verba total % é a soma dos três percentuais: com a base em GROSS, ela junta percentuais de
bases diferentes, e por isso o preço não sai dela.

Exemplo com compra a 10,00 e custo NET de 7,8056 (depois dos créditos), 3% de verba e 2% de sell in:

| Base da verba | Verba 3% | Sell in 2% | Verba em R$ | Verba total % |
|---|---:|---:|---:|---:|
| NET | 0,2342 | 0,1561 | 0,3903 (o mesmo que 5% de verba no NET) | 5% |
| GROSS | 0,3000 | 0,1561 | 0,4561 | 5% |

## Decisões

| # | Decisão | De quem |
|---|---|---|
| S1 | Sell in e Sell out são percentuais digitados, e começam em zero | Gabriel |
| S2 | Coluna nova e calculada, **Verba total %**: verba + sell in + sell out, sempre em porcentagem | Gabriel |
| S3 | O **Sell in é sempre sobre o NET**, o mesmo NET da Base da verba: o custo depois dos créditos (não a coluna "NET (sem ST)"). Nos produtos com ST de entrada, esse custo leva o ST junto (65118 F25: 6,1841, contra 4,4838 da coluna). Reconfirmado em 30/12/2026, sabendo disso: fica como a verba atual | Gabriel |
| S4 | O **Sell out é sempre sobre o NET**, como o sell in. A Base da verba vale só para a Verba %. Até a 2ª versão, ele seguia a base escolhida | Gabriel (pedido 3) |
| S5 | Termo, folha do pré-pedido e Excel mostram as partes separadas | Gabriel |
| S6 | Só com sell in ou sell out, a base não é pedida: eles não dependem dela | consequência de S3 e S4 |
| S7 | A Verba (R$/un) não entra na Verba total %, que é só porcentagem | consequência de S2 |
| S8 | O nome leva o "%": **Verba total %**. O quadro já tem a "Verba tot. (R$)" da negociação, que é outra coisa | proposta |
| S9 | O carrinho mostra o mesmo texto do termo, para o comprador conferir antes de gravar | proposta |
| S10 | A impressão da grade mostra a Verba total % na coluna "%" da Verba. Não há largura para as partes | proposta |
| S11 | As partes são gravadas com o pré-pedido e voltam em "Alterar" | proposta |

## Onde aparece

| Lugar | Como fica |
|---|---|
| Grade | três colunas entre a Verba % e a Base da verba. As duas de digitar entram no Tab e nas setas; a Verba total % não. As três entram no painel de colunas. A linha TOTAL fica vazia, como na Verba % |
| Custo › Verba, na grade | o R$ com as três partes, a Verba total % embaixo, e a dica com cada parte e a base dela: "3% sobre o GROSS + sell in 2% sobre o NET + sell out 1% sobre o NET" |
| Quadro do produto | Sell in (%), Sell out (%) e Verba total (%) depois da Verba (%). A última é só leitura. Sem barra de rolagem |
| A conta do quadro (cascata e memória) | cada parte com o percentual, a base e o R$ dela |
| Carrinho e termo | `5,00% (verba 3,00% + sell in 2,00%)`. Só com verba, igual a hoje: `3,00%`. Só com sell in: `2,00% (sell in)` |
| "Base Verba" do carrinho e do termo | a escolhida. Com sell in ou sell out e base GROSS: `GROSS (sell in: NET)`, `GROSS (sell out: NET)` ou `GROSS (sell in/out: NET)`. Sem a Verba %: `NET` |
| Folha do pré-pedido | o mesmo texto do termo, na coluna "% e R$/un" |
| Excel do pré-pedido | **Sell in (%)**, **Sell out (%)** e **Verba total (%)** depois da Verba (%): de 20 para 23 colunas |
| Tabela gabarito | o "%" da Verba passa a ser explicado como a verba total |

## Abordagens

| | Como | Prós e contras |
|---|---|---|
| **A. Três percentuais guardados, cada um no seu campo, e a soma calculada numa função só** (recomendada) | `verbaPct` continua sendo só a verba; entram `sellInPct` e `sellOutPct` | cada parte usa a sua base; pré-pedido antigo continua certo, com as partes novas em zero |
| B. Guardar a soma na Verba % (a 1ª versão) | uma base só para tudo | não serve mais: o sell in e o sell out no NET com a verba no GROSS pedem duas bases |

## A gravação

- **Nenhuma tabela nem coluna nova.** As partes vão dentro do termo, no JSON que a `TAB_PRE_PEDIDO_TERMO` já guarda.
- A API ganha dois campos no item do termo, e confere: não negativos e na faixa dos percentuais. Precisa reiniciar a API.
- A Verba total % não é gravada: é sempre calculada das três, e assim nunca discorda delas.
- Pré-pedido gravado antes disto: sell in e sell out zero, e tudo aparece como hoje.
- O carrinho, que já fica no navegador, ganha os dois números ao lado da verba que ele já guarda.

## Casos de borda

- **Verba % sem base escolhida:** a base fica vermelha e a linha sem preço novo, como antes. No quadro, o
  Confirmar trava.
- **Número inválido ou negativo:** fica vermelho e não grava, como nos outros campos.
- **Limite:** no quadro, cada percentual vai de 0 a 100, como hoje na Verba. A grade continua sem esse limite.
- **Verba maior que o custo:** o aviso que já existe passa a olhar as três partes juntas.
- **Soma com decimal** (0,1 + 0,2): usa a conta decimal exata do projeto, para não aparecer 0,30000000000000004.
- **Verba total da negociação** (em R$): continua mexendo só na Verba (R$/un). Os percentuais nunca travam.
- **Bonificação:** o NET e o GROSS já chegam diluídos pelas unidades bonificadas, e o sell in e o sell out seguem o NET.

## Como se faz

- `lib/verbaTotal.ts` (novo): a soma dos três percentuais e o texto das partes, usados por todas as telas.
- `lib/precoReforma.ts`: a verba em R$ com as duas bases.
- `types/simulador-preco.ts` e `types/termo.ts`: os campos `sellInPct` e `sellOutPct`.
- `lib/edicaoDaCompra.ts`, `TabelaSimulador.tsx` e `QuadroSimulacao.tsx`: as células, os campos e as dicas.
- `lib/cascataDoPreco.ts`, `MemoriaReforma.tsx`, `lib/impostosDaLinha.ts` e `lib/relatorioPreCompra.ts`: onde a verba é explicada.
- `lib/simuladorPreco.ts` (`reformaPadrao`): linha só com sell in conta como simulação.
- `lib/colunasDaGrade.ts`, `lib/gruposRecolhiveis.ts` e `globals.css`: a Compra passa de 17 para 20 colunas, e as posições
  seguintes andam 3.
- `lib/carrinho.ts`, `lib/termoDeNegociacao.ts`, `lib/termoGravado.ts`, `lib/alteracaoDoPrePedido.ts`,
  `lib/impressaoDoPrePedido.ts` e `lib/exportarPrePedido.ts`: guardar, escrever e devolver as partes.
- `lib/gabaritoDoRelatorio.ts`, `CALCULADORA_RTC.md` e `RELATORIO_PRE_COMPRA.md`: a explicação.
- API: `TermoGravadoDtos.cs` e `TermoGravado.cs`.

## Validação

- Teste novo **sp116**: as duas linhas do exemplo acima, com os números feitos à mão; só sell in e só sell out, sem base;
  decimal; pré-pedido antigo; textos do termo.
- 3% de verba no NET com 2% de sell in dá o **mesmo preço** que 5% de verba no NET. Sem sell in e sem sell out, todo preço fica
  **igual ao de hoje**.
- Ajustar: sp21 e sp29 (conta e cascata), sp30 (edição), sp31 e sp32 (posições), sp34 e sp35 (carrinho e termo), sp61 (alterar),
  sp67 e sp78 (impressão e gabarito), sp73 (folha), sp107 (grade igual ao quadro), sp113 (termo, na tela e na API) e sp115
  (planilha).
- Na tela, nos dois temas e nas duas leituras: grade, quadro sem rolagem, carrinho, termo, folha e Excel.
- Gravar um pré-pedido de teste depende de autorização do Gabriel.
