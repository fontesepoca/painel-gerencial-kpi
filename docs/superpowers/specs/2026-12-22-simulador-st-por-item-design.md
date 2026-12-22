# Simulador de preço — o ST de cada item, no carrinho e na grade

**Data:** 22/12/2026 · **Pedido:** Gabriel, 22/12/2026 · **Situação:** carrinho implementado e conferido na tela; grade adiada.

## O pedido

"Detalhar no carrinho e na grid quanto no valor é de ST vem de cada item."

## O que existe hoje

| | ST de entrada | ST de saída |
|---|---|---|
| De onde vem | IVA e alíquotas da última entrada (`PCEST`) | `PCTABPR.VLST`, ou o digitado no quadro |
| No total | já está **dentro** do custo de compra | **soma** no total a pagar |
| Grade | por unidade, com o % embaixo | por unidade, **sem %**, na coluna "ST" |
| Carrinho | só a soma, no resumo | só a soma, no resumo |

Os dois aparecem juntos em parte dos itens: no fornecedor 234, filial 7, 16 das 132 linhas têm os dois e 105 só o de
saída (medido na tela em 22/12/2026). Por isso ficam sempre separados.

## Decisões do Gabriel (22/12/2026)

- **D1, carrinho:** duas colunas, "ST entrada" e "ST saída", em R$ do item inteiro e em %.
- **D2, grade:** o % também no ST de saída, e a coluna passa a se chamar "ST saída". Nenhuma coluna nova.
- **D3, depois de aprovar a spec:** "Adicione só no carrinho por enquanto". A D2 fica **adiada**, e a grade não muda.

Alternativas descartadas. No carrinho: uma coluna só (soma um ST que já está no custo com outro que vem por fora) e
abrir a linha do item (um clique por item, sem comparar). Na grade: colunas com o total pela quantidade (alarga uma
grade que já tem dezenas) e a soma no rodapé da seleção (não mostra o de cada item).

## Carrinho

Depois de "Total bruto", na tabela de itens de cada termo:

```
Cód.   Qtd.  Custo   Total bruto  ST entrada  ST saída
                                  (no custo)  (+)
53223  100   5,5344  R$ 553,44    R$ 84,20    R$ 87,40
                                  15,21%      15,8%
66633   10   7,1251  R$ 71,25     —           R$ 9,78
                                              13,7%
Total  110           R$ 624,69    R$ 84,20    R$ 97,19
```

- **R$:** quantidade negociada × ST por unidade, em decimal exato. A bonificada não entra, como no resumo.
- **%:** o ST do item sobre o total bruto **dele**, a mesma base do resumo. Mesmas casas do resumo: duas no de
  entrada, uma no de saída.
- **Linha Total:** os mesmos `totalStEntrada` e `totalSt` do resumo, e não a soma dos valores já arredondados.
- **Sem ST:** "—", sem %.
- **Item antigo,** de antes de 10/12/2026, não tem o ST de entrada: "—", com a dica "Entrou no carrinho antes desta
  conta. Adicione de novo pela grade para ver."
- **Sem rolagem lateral.** Na metade da tela as duas colunas não cabiam: faltavam 27 px numa janela de 1702, e quase
  200 na leitura ampliada. O painel ganhou uma largura mínima, 70rem no padrão e 80rem na ampliada. Só o celular rola,
  dentro do quadro.

O resumo, o total a pagar e "Impostos na nota" não mudam.

## Grade (adiada, D3)

- A coluna "ST" do grupo Preço vira **"ST saída"**, no cabeçalho e no painel de escolher colunas. O código dela
  (`st`) não muda.
- Embaixo do valor, **quanto do preço é ST**: ST saída ÷ "Preço antes reforma", com duas casas. Ex.: 66633 na filial
  7, 0,9784 ÷ 11,0655 = 8,84%.
- Acompanha a linha: mudou a margem, o custo ou o ST no quadro, o % muda junto.
- Sem preço (impostos + margem ≥ 100%) ou com preço zero: só o valor, sem %.
- A dica da célula hoje fala em "% ST de entrada", que não é o desta coluna. Passa a dizer o que o % é.
- A linha "Total · N filiais" continua vazia nessa coluna.

**As bases são diferentes de propósito.** Na grade, o % é sobre o preço de venda, que é o que o grupo Preço mostra. No
carrinho, é sobre o total bruto da compra. O mesmo produto mostra 8,84% na grade e 13,7% no carrinho, e a dica de
cada um diz a base.

## Fora desta mudança

- O termo já mostra os dois STs por item. O pré-pedido gravado, a impressão dele e o Relatório Pré-Compra não mudam.
- Nada muda na API, no banco nem no que o pré-pedido grava.
- **Continua em aberto desde 10/12/2026:** o total a pagar soma o ST de saída sobre um custo que já tem o de entrada
  dentro. Esta mudança só mostra os dois por item, sem mexer na conta.

## Conferência

- Teste novo, `sp95_st_por_item.mjs`, escrito antes do código: a conta por item, o item sem ST, o item antigo e a soma
  igual à do resumo.
- Suíte do simulador, tipos e lint.
- Na tela: 53223, 66633 e 43391 na filial 7, nos dois temas e nas duas leituras, em janelas de 1366, 1702 e 1920, com
  um item de R$ 3,8 milhões. Nada foi gravado.
