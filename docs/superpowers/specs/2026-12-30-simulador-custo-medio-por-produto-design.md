# Simulador: Custo médio escolhido por produto

**Data:** 30/12/2026 · **Branch:** `feat/calculadora-preco-rtc` · **Situação:** **guardada, não implementada**.
Decisão do Gabriel em 30/12/2026: a coluna Custo médio fica como está, com a fonte escolhida só no filtro de cima

**Pedidos do Gabriel, 30/12/2026:**

1. "Avalie a possibilidade de trazermos esse campo como um selecionável em cada produto." (o filtro Custo médio)
2. "Ela pode vir um como default. O custo médio das últimas 3 entradas ou m estoque, como está, assim não precisamos mudar o
   componente. Mas ao selecionar na coluna o diferente do default ele consulta daquele produto em específico."
3. "A ideia é o comprador poder decidir sobre qual cenário vai adicionar ao carrinho."
4. Sobre o que a escolha muda: "Teoricamente deveria mudar o que o preço já muda atualmente ao selecionar em cima, não?"
   Hoje, trocar o filtro de cima **não muda preço nenhum**: a fonte só chega ao título e à célula do custo médio (spec
   2026-12-18 e sp82).
5. Depois de saber disso, sobre o custo médio passar a mudar o preço: "Pode deixar como está, por enquanto."
6. Sobre implementar o resto: "Deixa como está: não alterar o custo médio nas colunas."

## O que muda

O filtro **Custo médio** continua como é: escolhe a fonte de todos os produtos, no Consultar. A coluna da grade ganha uma lista
em cada linha, que começa na fonte do filtro. Quem trocar a de um produto vê o outro custo **só naquele produto**.

```
Filtro: Custo médio [Custo médio do estoque ▾]

 PRODUTO                  | C. MÉDIO EST.    |
 65118 CD COLGATE 180GR   |        5,7572    |   ← como veio na consulta
                          |     Estoque ▾    |
 56968 …                  |        6,1644    |   ← trocado: consultou só este produto
                          |  3 entradas ▾    |      hover: Estoque 8,0407 · diferença −23,3%
```

Os números são da homologação, na F7. A lista ocupa a segunda linha da célula, no lugar em que o ST entrada mostra o %: a linha da
grade não deve crescer.

## Decisões

| # | Decisão | De quem |
|---|---|---|
| C1 | O filtro de cima não muda: é o padrão de todas as linhas | Gabriel |
| C2 | Escolher na coluna uma fonte diferente do padrão consulta só aquele produto | Gabriel |
| C3 | O custo médio não muda preço, margem, total nem imposto, como hoje: a escolha vai anotada no item. Vale "por enquanto"; se um dia mudar, muda para os dois, o filtro e a linha | Gabriel |
| C4 | A escolha vale para o produto **naquela filial**: o estoque e as entradas são de cada filial | proposta |
| C5 | A escolha continua ao trocar de página, buscar ou filtrar. Um novo **Consultar** volta todas as linhas ao padrão do filtro | proposta |
| C6 | Trocar a fonte não é simulação: não entra em "Ver simulados", não liga o Desfazer nem o aviso ao sair | proposta |
| C7 | A linha trocada fica com a lista destacada, e o hover mostra o outro custo e a diferença em % | proposta |
| C8 | A impressão da grade continua com o custo do estoque (C.Méd.F), como na 9815 | já valia |
| C9 | O item leva ao carrinho o custo médio e a fonte que valem na linha, trocada ou não, e isso aparece no **carrinho**, na **folha do pré-pedido** e no **Excel** | Gabriel |
| C10 | **Nunca no termo:** ele vai para o fornecedor, e o custo médio é informação interna | Gabriel, ao escolher onde aparece |
| C11 | O custo, o total e a gravação do item continuam saindo do NET negociado, e não do custo médio | proposta |

## A consulta de um produto

**A consulta não muda na API.** A da grade já aceita uma lista de códigos (a do "Ver simulados"). A tela repete a consulta aplicada
com a filial da linha, o código do produto e a fonte das 3 entradas, e usa da resposta só o custo médio.

- **Tempo:** 0,17 a 0,19 s por produto, contra 0,83 a 0,88 s da página inteira (homologação, 30/12/2026, três medidas de cada,
  fornecedor 1 na F7).
- **A página não fica mais lenta:** quem não troca nada não paga nada.
- **Só consulta quando precisa:** a consulta com as 3 entradas já traz os dois custos. Com esse padrão no filtro, trocar um
  produto para Estoque é na hora, sem consultar.
- **Segurança:** é a mesma porta, com a mesma conferência de filial, região e usuário. Nada fica gravado no navegador, só na
  memória da página, como a própria grade.

## O carrinho, a folha e o Excel

| Onde | O que aparece |
|---|---|
| Carrinho | coluna "C. médio", depois do Custo: o número e, embaixo, a fonte ("Estoque" ou "3 entradas") |
| Folha do pré-pedido | uma linha menor embaixo do Pr.NET: "C. méd. 5,7715 · 3 ent.". As 16 colunas já ocupam a folha inteira, então não cabe mais uma. Um modelo é mostrado ao Gabriel antes de fechar |
| Excel do pré-pedido | duas colunas depois do Preço unit.: "Custo médio" e "Fonte do custo médio" |
| Termo | nada |

**Com o que comparar.** O custo médio já vem sem os créditos; o Custo do carrinho vem antes deles. Lado a lado, o 65118 da F7
mostraria 7,2198 e 5,7715, e pareceria que a compra está cara. O número da mesma natureza é o custo NET do item (5,3932). A dica
da célula, no carrinho e na grade, mostra os dois e a diferença.

**A gravação.** Nenhuma tabela nem coluna nova: o custo médio e a fonte vão no item do termo, no JSON que a
`TAB_PRE_PEDIDO_TERMO` já guarda. A API ganha os dois campos e confere: fonte da lista e valor não negativo. Precisa reiniciar.

## Abordagens

| | Como | Prós e contras |
|---|---|---|
| **A. Consultar só o produto trocado, pela consulta que já existe** (escolhida) | a lista na célula dispara a consulta com um código | a consulta não muda na API nem no banco; a resposta traz a linha inteira do produto, e a tela usa só o custo |
| B. Trazer sempre os dois custos na página | a API lê as 3 entradas de todos | troca na hora, mas toda consulta paga cerca de 0,24 s a mais (produção, sp81) |
| C. Uma rota nova só para o custo médio | um SQL pequeno na `PCMOV` | resposta menor, mas é mais uma consulta e mais uma porta para conferir e manter, para ganhar pouco |

## Casos de borda

- **Enquanto consulta:** a célula mostra "…" no lugar do número. O resto da grade continua livre.
- **Sem entrada de compra na filial:** "—", com a dica que já existe ("Sem entrada de compra nesta filial: sem média").
- **A consulta falhou:** a linha volta ao padrão e a tela avisa "Não foi possível consultar o custo médio do produto". Nunca fica
  o número de uma fonte com o nome da outra.
- **Várias filiais:** cada linha tem a sua lista e consulta só a sua filial.
- **Produto repetido na grade** (o 56968 aparece em duas linhas): é o mesmo produto na mesma filial, então as duas linhas trocam
  juntas, com uma consulta só.
- **Marcar para o carrinho enquanto consulta:** o produto só entra depois da resposta, para não levar o número errado.
- **Trocar a fonte depois de pôr no carrinho:** o item continua como entrou, como nos outros campos. Para trocar, adicione de novo.
- **Pré-pedido gravado antes disto:** "—" no lugar do custo médio.
- **Alterar um pré-pedido:** a fonte gravada volta na linha, e o número mostrado é o de hoje.
- **Trocar, voltar e trocar de novo:** a segunda vez usa o que já foi consultado.
- **Fechar a lista na mesma opção:** não consulta.
- **Produto novo, digitado à mão:** sem custo médio e sem lista, como hoje.
- **Teclado:** a digitação da Compra com Tab e setas não muda; a lista não entra nessa sequência.

## Como se faz

- `lib/custoMedio.ts`: a fonte que vale na linha (a escolhida ou a do filtro), se é preciso consultar, os nomes curtos da lista
  ("Estoque" e "3 entradas") e a dica com a diferença.
- `hooks/useCustoMedioDoProduto.ts` (novo): a consulta de um produto, guardada na memória da página.
- `TabelaSimulador.tsx`: a lista na célula do custo médio.
- `app/simulador-preco/page.tsx`: guarda as escolhas, fora das edições da linha (C6), e as limpa no Consultar.
- `lib/carrinho.ts`, `Carrinho.tsx`, `lib/termoGravado.ts`, `types/termo.ts`, `lib/alteracaoDoPrePedido.ts`,
  `lib/impressaoDoPrePedido.ts`, `FolhaDoPrePedido.tsx` e `lib/exportarPrePedido.ts`: guardar, mostrar e devolver.
- API: `TermoGravadoDtos.cs` e `TermoGravado.cs`.
- `lib/gabaritoDoRelatorio.ts`, `DIVERGENCIAS.md` (entrada 20) e `CALCULADORA_RTC.md`: a explicação.

API e front sobem juntos. Nada muda no banco.

## Validação

- Teste novo **sp118**: a fonte que vale na linha; quando consulta e quando não; o pedido de um produto (filial, código, fonte e o
  resto igual à consulta aplicada); a diferença em % com os números do 56968; escolher a fonte não conta como simulação;
  o item leva a fonte e o número; o termo impresso não traz o custo médio; pré-pedido antigo.
- A suíte inteira, o `tsc` e o `eslint`.
- Na tela, nos dois temas e nas duas leituras: trocar um produto e conferir que só ele muda; trocar de página e voltar; Consultar
  de novo; duas filiais; a altura da linha e a largura da coluna; o carrinho sem rolagem; a folha, o Excel e o termo; a impressão da grade igual
  à de antes. Gravar um pré-pedido de teste depende de autorização do Gabriel.
- Conferência do número: o custo das 3 entradas de um produto trocado tem de ser igual ao da consulta com esse padrão no filtro.
