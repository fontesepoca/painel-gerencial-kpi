# Impressão da grade mais fluida (Relatório Pré-Compra)

**Pedido (Gabriel, 30/12/2026):** "A impressão da GRID precisa ser mais fluida, letras menores e padronizadas. Como a que
está em produção. Pode manter as cores por filiais e as alternâncias por produto, mas deixe elas bem mais suaves. Pense em
alguma maneira de mesclar os dois layouts."

**Modelo escolhido:** a 4ª de quatro amostras, com 2 produtos por folha, o NET como coluna e o nome em cima de cada valor.
Primeiro foi a 3ª, com os títulos uma vez no topo de cada produto ("esse modelo pode mudar para os títulos nos valores
posteriormente"). Ela chegou a ser implementada, e no mesmo dia ele pediu a troca: "Pode alterar para a versão com titulos -
valores - titulos - valores".

## O que muda no papel

| # | Decisão | Antes |
|---|---|---|
| F1 | Letra única, Arial: 7pt nos valores, 5,8pt nos nomes e 6,5pt nos grupos. O resumo do fornecedor em 7pt | Geist 9pt, títulos em 6,75 e 7,5pt |
| F2 | O produto vai para um painel à esquerda: código, nome, PesoBr…Pis/Cof e, embaixo, espaço em branco | Uma linha acima da tabela |
| F3 | No topo do produto, só os grupos. O nome de cada coluna sai em cima do seu valor, em cada filial | Grupos e nomes em duas linhas em cada filial |
| F4 | Cada filial tem 4 linhas, à direita: nomes, valores, nomes, valores. Nome cinza e pequeno, valor preto | Centralizadas, a 9pt |
| F5 | Coluna nova **NET**, ao lado do Ult.Pr, com o **ST ult ent** embaixo. A linha 2 do %IVA fica vazia | O ST ult ent ficava embaixo do %IVA |
| F6 | Cor da filial cheia só na célula da Fil. Na linha, 28% dela no 1º produto da folha e 60% no 2º | Tom claro ou forte na linha inteira, com a linha 1 escurecida |
| F7 | Compra e Verba brancas, e vazias quando nada foi digitado, para escrever à mão | Traço |
| F8 | "Anotações" embaixo de cada produto, com linhas claras a cada 7mm | Duas caixas na linha TOTAL |
| F9 | O TOTAL nas mesmas 4 linhas, com o "T." no nome das somas (Cobe e Cobe.R são divisão, e não levam) | O mesmo "T.", a 9pt |
| F10 | O TOTAL FORNECEDOR usa o mesmo desenho, só com os grupos do que ele soma e sem as coberturas | Títulos próprios, com "T." |

O que não muda: 2 produtos por folha, a cor de cada filial, a cor no número que pede ação, o traço no zero, nenhum número
cortado, os blocos do resumo do fornecedor e de onde vem cada valor.

## O NET

É a coluna **NET (sem ST)** da grade: `compraDaLinha(p, ajuste).net`, com 4 casas. Vale `Ult.Pr − ST ult ent`. Com o NET
digitado na grade, sai o digitado, e ele aparece também em Compra › Preço, em azul. Sem custo no cadastro, sai vazio ou com o
traço, como o Ult.Pr.

## A folha

A4 deitada, 194mm úteis: 13,3 do cabeçalho, 1,2 de folga e **179,5** para os produtos.

- Um produto usa 14,6mm (grupos 3,8, TOTAL 10, fios 0,8) mais as filiais e as anotações.
- Cada filial tem de 9,4 a 12,4mm: `(sobra − 24) ÷ filiais da folha`. É a mesma altura para os dois produtos da folha.
- O que sobra vira anotações, dividido igual entre os dois. Cada produto tem pelo menos 7mm. Produto sozinho fica com metade.
- Dois produtos cabem juntos até 7 filiais cada (antes, 6): as seis da empresa e mais uma "#2". O aperto da entrelinha, o
  respiro e o vão deixam de existir.
- Na última folha do fornecedor, o resumo entra no espaço das anotações, até o mínimo de 7mm de cada produto.

## Onde mora cada coisa

Uma lista só, `COLUNAS_DO_PAPEL`, diz de cada coluna os dois nomes, a largura e o grupo. As contas de cada célula saem
prontas de `celulasDaFilial(l)`, com o par "em cima / embaixo" por coluna. O desenho só junta as duas coisas. Foi o que
deixou a troca dos títulos de lugar no desenho da filial e nas alturas, sem tocar em nenhuma conta.

A Tabela gabarito é conferida contra essa mesma lista: coluna sem explicação quebra o teste.

## Arquivos

- `lib/relatorioPreCompra.ts`: o NET na linha e a nova conta das alturas.
- `relatorio/formatoDoPapel.ts`: a lista das colunas e a largura das letras em Arial.
- `relatorio/celulasDoPapel.ts` (novo): o que vai escrito em cada célula.
- `relatorio/BlocoDoProduto.tsx`, `RelatorioPreCompra.tsx`, `CabecalhoDoRelatorio.tsx`, `ResumoDoFornecedor.tsx`: o desenho.
- `app/globals.css`: as regras `.rpc-*`.
- `lib/gabaritoDoRelatorio.ts` e `RELATORIO_PRE_COMPRA.md`: o NET, o novo lugar do ST ult ent, as cores e as anotações.
- `lib/formato.ts` e `CelulasReforma.tsx`: o texto da diferença muda de arquivo, para o teste poder usá-lo.

Nada no banco, na API ou na grade.

## Como se confere

- sp67, sp78, sp89 e as outras que leem o papel, vistas falhar antes.
- Na tela, com a Colgate em 6 filiais: o NET igual ao da grade, linha a linha; nenhuma célula cortada; nenhuma folha acima
  de 194mm; o número de folhas do quadro igual ao do PDF.
- Fica para o Gabriel: uma folha na impressora de verdade, para julgar a letra de 7pt.
