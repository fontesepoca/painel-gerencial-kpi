# Simulador de preço: negociar também em camadas e paletes

**Data:** 28/12/2026. **Pedido de:** Gabriel. **Tamanho:** mudança média, só no front. **Branch:**
`feat/calculadora-preco-rtc`. **Situação:** pedida já para implementar ("verifique o modelo da planilha e implemente"); implementada e conferida na tela em
28/12/2026.

## Para quê

O comprador negocia em caixa, em camada ou em palete fechado. Hoje a grade converte só a caixa, e o resto ele faz na planilha.
Gabriel: "Adicione as opções de preencher campos de altura, lastro e (caixas já temos) como na planilha. Todas elas são grandezas
que ao serem preenchidas alteram a quantidade / unidade de compra."

## O modelo da planilha

"BD Pedidos P&G - Tabela Ago26 - NOVA INTEGRADA.xlsx", aba **Base**, 567 produtos:

| Planilha | O que é | Na grade |
|---|---|---|
| E, IT/CS | unidades por caixa | Qt unid. cx |
| F, CS/CAM | caixas por camada | Lastro |
| G, CAM/PAL | camadas por palete | Altura |
| H, CS/PAL | caixas por palete | Cx por palete |
| T, U e V, "digite em um campo" | **caixas, camadas ou paletes** | Caixas negociadas e **as duas colunas novas** |
| O | unidades = `T×E + U×E×F + V×E×H` | Qtd. negociada |
| P, Q e R | as unidades de volta em caixas, camadas e paletes | os mesmos campos |

Os três campos dela são caixas, camadas e paletes. A unidade é a quarta forma de digitar, e cada uma preenche as outras. As
palavras, como o Gabriel definiu em 28/12/2026 (a primeira versão desta spec tinha trocado lastro e altura):

- **Altura** é a quantidade de **camadas**.
- **Lastro** é a quantidade de caixas **em cada camada**. Entra na conta: camadas × lastro × caixa.
- **QTTOTPAL** é, **normalmente**, a quantidade de caixas por palete. **EM REVISÃO** (P13).

## Como fica

Grupo Compra: Caixas negociadas, **Camadas negociadas**, **Paletes negociados**, Qtd. negociada. Digitar em qualquer um dos quatro
preenche os outros. Com caixa de 24, lastro 13 e palete de 52 caixas:

| Digitado | Caixas | Camadas | Paletes | Qtd. negociada |
|---|---|---|---|---|
| 5 paletes | 260 | 20 | 5 | 6.240 (igual à linha 3 da planilha) |
| 10 caixas | 10 | 0,77 | 0,19 | 240 |
| 1,5 palete | 78 | 6 | 1,5 | 1.872 |

- **P1. Guarda-se só a unidade**, como nas caixas (C4). Camadas e paletes são calculados para mostrar, com até 2 casas. São 4
  quando 2 dariam um número redondo que não é: 431 caixas num palete de 432 mostram 0,9977, e não 1.
- **P2. Um campo de cada vez, sem trava.** Na planilha, preencher dois campos apaga o total. Aqui vale o último digitado, e os outros
  acompanham.
- **P3. Aceita fração, se der caixa inteira:** 1,5 palete de 52 são 78 caixas. Meia caixa não grava: campo vermelho e a dica.
- **P4. Camada ou palete incompleto é permitido**, sem aviso: a planilha também aceita. Quem trava é só a caixa (C2).
- **P5. As caixas do palete** são as do cadastro (Cx por palete), como a coluna H. Se faltarem, lastro × altura.
- **P6. Sem cadastro de palete na filial:** "—" e a dica com o motivo. Não há como converter.
- **P7. Lastro, Altura e Cx por palete continuam só leitura:** são o cadastro da filial.
- **P8. Qt unid. cx trocada na tela:** as unidades ficam (C4), e camadas e paletes são recalculados com a caixa nova.
  *(Saiu em 30/12/2026: a caixa é sempre a do cadastro.)*
- **P9. Tab e setas** passam pelos dois campos novos, na ordem da tela.
- **P10. Linha Total:** vazia nos dois, porque cada filial monta o seu palete.
- **P11. Produto novo:** vazio, como as caixas.
- **P12. Não mudam:** quadro do produto (F2), carrinho, termo, pré-pedido, papel, API e banco.
- **P13. O QTTOTPAL está em revisão** (Gabriel, 28/12/2026: "NORMALMENTE… implemente mas deixe claro que iremos revisar"). A conta do
  palete usa o campo, e "em revisão" fica escrito embaixo dos títulos Cx por palete e Paletes negociados. A linha em que ele difere de
  lastro × altura fica em âmbar, com a conta na dica. Medido na homologação: 1 linha na P&G e 2 em 1.742 nos fornecedores 234 e 1.
- **P14. O cabeçalho diz o que é cada um:** Lastro, "cx por camada"; Altura, "camadas".

## O cadastro contra a planilha

Medido em 28/12/2026 na homologação, nas linhas da P&G que a tela traz (fornecedores 29, 815 e 2453):

| Filial | Linhas | Caixa, lastro, altura e palete iguais aos da planilha |
|---|---|---|
| 7 | 622 | 617 |
| 34 | 626 | **209** |
| 25 | 3 | 0 (cadastro de palete zerado) |

A planilha usa o mesmo palete para a Época e a Potencial. O cadastro da filial 34 tem outro. **Lá, "3 paletes" na grade e na planilha dão
quantidades diferentes em dois terços dos produtos.** A grade segue o cadastro da filial, o mesmo da 9815.

## Abordagens

- **Escolhida: duas colunas novas ao lado das Caixas negociadas.** É o desenho da planilha, e a conta é a mesma das caixas.
- **Um campo só, com a escolha da medida (caixa, camada, palete):** ocupa menos espaço, mas esconde as outras medidas e pede um
  clique a mais por linha.
- **Tornar Lastro e Altura editáveis:** mudaria o tamanho do palete, e não a quantidade comprada. Não é o que a planilha faz.

## Arquivos

`lib/caixasNegociadas.ts` (a conta), `CelulasDaCaixa.tsx` (os campos), `TabelaSimulador.tsx`, `lib/colunasDaGrade.ts`,
`lib/gruposRecolhiveis.ts` e as faixas do `globals.css`: a Compra passa a 17 colunas (20 a 36), e tudo depois dela anda duas posições.
Teste novo: `sp109`.

O painel de escolher colunas (`SeletorDeColunas.tsx`) passaria a pedir rolagem com 17 itens na Compra: na tela larga, ela ocupa duas
colunas, e o painel fica sempre inteiro na tela.
