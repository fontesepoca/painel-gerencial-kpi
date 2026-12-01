# Simulador de preço: bonificação e verba totais da negociação

**Data:** 01/12/2026. **Pedido de:** Gabriel. **Tamanho:** mudança pequena. **Branch:**
`feat/calculadora-preco-rtc`. **Base:** spec 2026-11-27-simulador-calculadora-rtc (D7, D13, D16).

## O pedido

Numa negociação, o vendedor dá benefícios **por produto** (o que já existe: "Qtd. bonificada" e
"Verba fixa (R$/un)" no quadro de cada produto) ou **sobre todos os produtos**. Faltam os
totais:

| Total | O que é | Como chega em cada produto |
|---|---|---|
| **Bonificação total (un)** | unidades grátis para a negociação inteira | pela quantidade: total × negociada do produto ÷ soma das negociadas → "Qtd. bonificada" |
| **Verba total (R$)** | dinheiro de desconto para a negociação inteira | pela quantidade: total ÷ soma das negociadas → "Verba fixa (R$/un)", igual para todos |

- **Total preenchido:** o campo correspondente de cada produto fica **bloqueado e calculado**.
- **Total vazio:** cada produto é preenchido à mão, como hoje, e o total aparece **calculado e
  bloqueado** (soma das bonificadas; soma de verba por unidade × negociada).
- Os dois totais são independentes entre si. A "Verba (%)" continua só por produto.
- **Fracionado:** a divisão pode dar unidade fracionada (é simulação). Conta em decimal exato, sem
  arredondar no meio; a tela mostra com 3 casas.

**A conta da bonificação já está certa** (conferida com o Gabriel em 01/12/2026): R$ 10/un, 100
negociadas e 10 bonificadas → preço médio = 10 × 100 ÷ 110 = R$ 9,0909, o mesmo que R$ 10 ÷ 1,10;
desconto equivalente 10% ÷ 1,10 = 9,0909%. O "1.010" que passaram ao Gabriel era 1,10.

## Onde fica (Gabriel, 01/12/2026)

**No quadro de cada produto, como uma "memória compartilhada"**: uma faixa "Totais da negociação"
junto dos campos da Reforma, com os dois totais. É o **mesmo valor em todos os quadros**: mudar
em um produto muda para todos. A faixa mostra também a soma das quantidades negociadas que
participam, para o comprador entender a divisão.

## Quem participa (Gabriel, 01/12/2026)

Os produtos da **mesma família de fornecedor** — o fornecedor principal e os vinculados a ele —,
na mesma filial e região, com **qtd. negociada maior que zero**. A família é o
`PCFORNEC.CODFORNECPRINC` (o mesmo que o DRE já lê, `DreGerencialQueries`); fornecedor sem
principal (nulo) é a sua própria família. Produto sem quantidade negociada não recebe parte do
total. Produto novo (digitado) fica fora, como no resto da Reforma.

- **API:** a `ConsultaPaginada` traz `FO.CODFORNECPRINC` do `LEFT JOIN PCFORNEC FO` que já liga
  o fornecedor (como a `SIMPLESNACIONAL`, fora da `Consulta`: a sp5 continua IDENTICO). DTO e
  front: `codFornecPrinc` (`number | null`). Família = `codFornecPrinc ?? codFornec`.
- **A família vai junto com a edição:** a soma das negociadas precisa dos produtos da família que
  não estão na página aberta. Por isso, quando o comprador informa a qtd. negociada no quadro, a
  família do produto é guardada no próprio ajuste da linha (como o resto da edição); a divisão lê
  todos os ajustes da filial e região com aquela família.
- **O quadro mostra a família:** "Totais da negociação — família do fornecedor 815 (3 produtos,
  250 negociadas)".

## Como fica

- **Guardado como as edições de hoje:** os totais entram no rascunho e no "Salvar simulação",
  por filial, região e família de fornecedor, e o "Limpar simulações" os apaga junto.
- **Uma função pura nova** (`lib/`), sem React: dado o conjunto de ajustes da filial e região,
  os totais e a família, devolve os campos efetivos de cada produto (bonificada e verba fixa
  já repartidas) e os totais calculados quando estão vazios. A grade e o quadro usam a mesma
  função, então o preço depois da reforma de cada linha já sai com a parte dela.
- **Campos bloqueados** mostram o valor calculado, com a dica "Vem da bonificação total da
  negociação (30 un ÷ 250 negociadas)".
- **Mudar a qtd. negociada de um produto** muda a divisão de todos os da família na hora.

## Validação

- **Teste novo (sp24, sem banco)**: o exemplo de 3 produtos (100, 100, 50 negociadas; 30 un e
  R$ 500) → 12 / 12 / 6 un e R$ 2,00/un; total vazio → soma; produto sem negociada → fora;
  famílias diferentes não se misturam, e o principal com um vinculado é uma família só; divisão fracionada (10 un para 3 × 100 → 3,333…).
- **sp21** com um caso de ponta a ponta: o preço depois da reforma de um produto com a parte do
  total igual ao do mesmo produto com a bonificação digitada à mão.

## Fora do escopo

- Rateio pelo valor negociado (escolhido: pela quantidade).
- Verba (%) total.
