# Simulador de preço: os impostos da grade iguais aos do quadro

**Data:** 28/12/2026. **Pedido de:** Gabriel. **Tamanho:** mudança média, só no front. **Branch:**
`feat/calculadora-preco-rtc`. **Situação:** aprovada pelo Gabriel e implementada em 28/12/2026.

## Para quê

O comprador abre o quadro do produto, confere os impostos, clica em Confirmar e encontra outros números na grade, em colunas
com o mesmo nome. O quadro e a grade têm de dizer a mesma coisa.

## O que existe hoje

São duas contas com os mesmos nomes:

- **Grade, grupos Entrada, Custo e Saída:** a conta de **antes** da Reforma, a do SQL original. Ignora a bonificação e a verba,
  e usa a CBS da tabela de tributação, sem a redução, dentro do índice.
- **Quadro, Modo auditoria:** a conta de **depois** da Reforma. Rateia a bonificação, desconta a verba e usa a CBS da Receita,
  com a redução, por fora do preço.

Isso seguia a spec de 27/11/2026: "As colunas de hoje não mudam". **Decisão do Gabriel em 28/12/2026: "Igual ao quadro".**
Ela substitui aquela frase para estes três grupos.

O ST de entrada, o NET, o custo de compra e o grupo Reforma já batem com o quadro e não mudam.

## Como fica

65118 F7, 1000 caixas + 720 unidades bonificadas, cenário 2026 (medido na tela, base de homologação):

| Grupo | Coluna | Hoje | Passa a ser | Linha do quadro |
|---|---|---|---|---|
| Entrada | IPI, PIS, COFINS, Frete FOB | sem bonificação | com a bonificação rateada | as de mesmo nome |
| Entrada | ICMS | 1,8050 | **1,7871** | − Crédito ICMS (R) |
| Entrada | Totalizador | 5,4149 | **5,3613** | = Custo após créditos antigos (V) |
| Custo | ~~Base CBS~~ | 5,4149 | sai (I2) | |
| Custo | CBS | 0,0487 · 0,9% | **0,0193 · 0,36%** | − Crédito CBS (W) |
| Custo | **IBS** (nova) | | **0,0021 · 0,04%** | − Crédito IBS est. + mun. |
| Custo | **Verba** (nova) | | **0,0000** | − Verba (AC) |
| Custo | Totalizador | 5,3661 | **5,3398** | = Custo líquido (AD) |
| Saída | Margem | 1,3013 | **1,2785** | + Margem |
| Saída | ICMS | 0,9186 | **0,9025** | + ICMS saída |
| Saída | PIS, COFINS | sobre o CMV antigo | sobre o CMV novo | as de mesmo nome |
| Saída | Índice | 0,701000 | **0,710000** | Índice (AI) |
| Saída | CMV | 7,6550 | **7,5209** | = Preço base (AJ) |

O grupo **Preço** não muda: o "Preço antes reforma" continua 9,2525, com a conta antiga, para comparar. A Dif. (R$) e a
Dif. (%) continuam medidas contra ele.

### Decisão do Gabriel

| # | Decisão |
|---|---|
| I1 | Entrada, Custo e Saída mostram a conta do quadro. O "Preço antes reforma" fica como está |

### Propostas do Claude, para conferir na aprovação

| # | Proposta | Por quê |
|---|---|---|
| I2 | No grupo Custo, a coluna **Base CBS sai** e entram **IBS** e **Verba** (3 colunas viram 4) | A base passa a ser igual ao Totalizador da Entrada, ao lado. Sem o IBS e a verba, o grupo não fecharia a soma. A base continua na dica da CBS |
| I3 | Vale para **todas as linhas**, com ou sem edição | Senão a coluna mudaria de conta quando o comprador editasse a linha |
| I4 | Os três grupos passam a **mudar com o cenário** escolhido, como o quadro. A dica de cada título diz qual cenário vale | Em 2033 o ICMS acaba: o ICMS de entrada e o de saída vão a 0,0000 no exemplo acima. De 2027 em diante, PIS e COFINS também zeram |
| I5 | Linha **sem a conta da Reforma** (sem NCM, CST ou classe; calculadora da Receita fora do ar; inconsistência) e enquanto a Receita não responde: os três grupos mostram "—", com o motivo na dica | É o que o quadro faz. Voltar à conta antiga nessas linhas misturaria as duas na mesma coluna. O "Preço antes reforma" continua aparecendo |
| I6 | Linha com a conta, mas **sem preço** (sem custo, impostos + margem ≥ 100%, ou verba % sem base): mostra até onde a conta chega e "—" no resto | O quadro para no mesmo ponto. Na Colgate F7 são 45 de 253 linhas |
| I7 | **Produto novo** não muda: fica com a conta antiga, e "—" no IBS e na Verba | O quadro dele já usa a conta antiga, e a grade é igual a ele |
| I8 | Com o **ICMS sobre a CBS** ligado, a Margem soma a margem base e o ajuste SEF/MG, e o Índice mostra o **D** do quadro, com a explicação na dica | Nesse modo, quem divide o custo é o D, e o resultado é a base de saída, não o CMV |
| I9 | O **papel e o pré-pedido** não mudam | "Fut" e "Fin" do relatório são o preço antes da Reforma, comparado com o PR. O carrinho e a gravação não leem estas colunas |
| I10 | As dicas dos títulos passam a explicar a conta nova, sem os nomes do SQL, e a do "Preço antes reforma" avisa que ele não sai dos grupos ao lado | Hoje o CMV + ST dá esse preço; depois da mudança, não dá mais |

## A conta

Nenhuma fórmula nova: a grade passa a ler o resultado que já calcula para o grupo Reforma.

- **Entrada:** preço médio + IPI + Frete − ICMS − PIS − COFINS = Totalizador. O preço médio é o custo de compra com a
  bonificação rateada; sem bonificação, é o próprio custo.
- **Custo:** Totalizador da Entrada − CBS − IBS − Verba = Totalizador.
- **Saída:** Totalizador do Custo + Margem + ICMS + PIS + COFINS = CMV. Sem o ICMS sobre a CBS, também é Custo ÷ Índice.

**Exceção:** quando a verba passa do custo, o custo líquido fica no piso de R$ 0,01, como hoje. O grupo Custo não fecha nesse
caso, e a linha já mostra o aviso "Verba > custo".

Conferido antes de escrever: as três somas fecham em 192 conferências, com e sem bonificação, verba, crédito da bonificação,
fornecedor do Simples e ICMS sobre a CBS.

## Onde muda

- **Novo `lib/impostosDaLinha.ts`:** um lugar só entrega as parcelas dos três grupos. **A grade e o quadro leem dele**, para não
  voltarem a divergir. Hoje o quadro refaz parte dessas parcelas dentro do componente.
- **`TabelaSimulador.tsx`:** as células e os títulos dos três grupos.
- **`MemoriaReforma.tsx`:** passa a usar o arquivo novo. Os números do quadro não mudam.
- **`lib/colunasDaGrade.ts` e `lib/gruposRecolhiveis.ts`:** o grupo Custo com 4 colunas; as posições seguintes andam uma casa.

A API, o SQL e o banco não mudam. Nada novo fica guardado no navegador.

## Testes

- **sp107 (nova), escrita antes do código:** cada coluna dos três grupos igual à linha do quadro; as três somas fecham; os casos
  I4 a I8; o "Preço antes reforma" idêntico ao de hoje.
- **Ajustar as que fixam posição ou número de colunas:** sp31, sp32 e as outras que a suíte acusar.
- **Na tela:** a mesma comparação que achou a diferença, com 65118 (F7 e F25), 48556 e 53160, sem edição, com bonificação, com
  verba e com NET digitado, nos cenários 2026 e 2033, nos dois temas e nas duas leituras.

## Documentação

- **DIVERGENCIAS.md, item 26:** estes grupos deixam de seguir o SQL original, com a medida acima e a decisão.
- **CALCULADORA_RTC.md:** a seção da mudança e a nota na regra de 27/11 substituída.

## Fora desta mudança

- **NET redigitado com 4 casas** muda o custo (65120 F25: 4,4207 vira 4,0821).
- **Produto com duas tributações** aparece em duas linhas (32 produtos da Colgate F7).

Os dois continuam na lista, à espera de decisão.
