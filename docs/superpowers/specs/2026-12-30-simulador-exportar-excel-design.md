# Simulador — exportar o pré-pedido para Excel

**Data:** 30/12/2026 · **Pedido:** Gabriel, 30/12/2026: "verifique o que o DRE utiliza para exportação para Excel e
utilize para exportação do pré pedido [...]. Avalie quais dados são importantes, o CODPROD deve vir como 'Código
interno'." No mesmo dia: "a GRID por enquanto não precisa trazer em Excel. Apenas o pré pedido". · **Situação:** aprovada e
implementada em 30/12/2026, com as 20 colunas

## O que muda

Na consulta de pré-pedidos, o menu "Imprimir ▾" ganha "Planilha Excel", com os itens do pré-pedido selecionado.

## O que o DRE usa, e o que se aproveita

| Peça do DRE | Uso aqui |
|---|---|
| `lib/excel.ts` (ExcelJS 4.4): formato da célula, largura, cabeçalho preso, download | chamado como está |
| As regras da casa (`PADROES_DE_TELA.md`): número é número, código e nome separados, uma linha por registro | valem aqui |
| A aparência do detalhamento: cabeçalho cinza em negrito, linhas zebradas, negativo em vermelho | a mesma |

Nenhum arquivo do DRE muda, e nenhuma biblioteca é instalada.

## Abordagens

| | Como | Prós e contras |
|---|---|---|
| **A. Os números da folha impressa, com os códigos e as caixas** (recomendada) | as contas de `folhaDoPrePedido` | papel e planilha sempre iguais; pede 3 colunas a mais na consulta |
| B. Só a tabela de itens da tela | o que já está carregado | não mexe na API, mas sai sem bonificação, verba, caixas e códigos do fornecedor |
| C. O termo de negociação em planilha | o termo gravado | não existe para o pré-pedido antigo nem para o da 9815 |

## A planilha

**Aba "Itens"**, uma linha por produto e filial, 20 colunas nesta ordem:

| # | Coluna | De onde vem |
|---|---|---|
| 1 | Filial | `CODFILIAL` do item |
| 2 | Item | `NROITEM` |
| 3 | **Código interno** | `CODPROD` |
| 4 | Código de fábrica | `PCPRODUT.CODFAB`, em texto |
| 5 | Código de barras | `PCPRODUT.CODAUXILIAR`, só com 8 a 14 dígitos |
| 6 | Produto | `PCPRODUT.DESCRICAO` |
| 7 | Qt unid. cx | `PCPRODUT.QTUNITCX` |
| 8 | Caixas | Qtde comprada ÷ Qt unid. cx |
| 9 | Qtde comprada | `QTPEDIDA`, em unidades |
| 10 | NET (sem ST) | `PRNET` |
| 11 | Preço unit. | `PRCOMPRA`, com ST e IPI |
| 12 | Vl. total | Qtde comprada × Preço unit. |
| 13 | Un. bonificadas | termo gravado |
| 14 | Bonificação (R$) | bonificadas × custo de compra |
| 15 | Bonificação (%) | bonificadas ÷ compradas |
| 16 | Verba (R$) | (compradas + bonificadas) × verba por unidade |
| 17 | Verba (%) | o % digitado |
| 18 | Verba (R$/un) | os R$ por unidade digitados |
| 19 | Peso (kg) | Qtde comprada × peso bruto |
| 20 | Volume | Qtde comprada × volume |

**Aba "Pré-pedido":** número, posição (com "CANCELADO", se for), fornecedor, comprador, emissão, observações, e uma linha por
filial com CNPJ, prazo, quantidade, total, bonificação, verba, peso e volume, mais o total. Os totais ficam aqui, e não no fim
dos itens, para o filtro e a tabela dinâmica da aba "Itens" não somarem em dobro.

**Fica de fora:** a margem e o preço de venda. Assim o arquivo pode ir para o fornecedor. O ST e o IPI não têm coluna própria:
estão dentro do Preço unit., como na folha.

- **Sem termo gravado** (da 9815, ou de antes de 30/12/2026): as colunas 13 a 18 saem vazias, e a aba "Pré-pedido" diz o motivo.
- **Se a leitura do termo falhar:** não gera o arquivo, e avisa. No Excel, a falta da bonificação passaria despercebida.

## Por que o código de fábrica e o de barras

O fornecedor não conhece o nosso CODPROD. A planilha da P&G (Ago/26) tem o nosso código (`COD EPOCA`) e, à parte, os dela
(`EAN`, `DUN`, `GCAS`). No Winthor são o `CODFAB`, que a 9815 já lê, e o `CODAUXILIAR`. A
**sp114** (30/12/2026) conferiu: preenchidos em cerca de 90% dos produtos em linha da Colgate e do 234, e o `CODFAB` nunca é
igual ao `CODPROD`. Produto sem o código no cadastro sai com a célula vazia.

## A API

A consulta da impressão (`ImpressaoItens`, só leitura) passa a trazer `QTUNITCX`, `CODFAB` e `CODAUXILIAR`. A rota e a
conferência de filial são as mesmas. Nada é gravado no banco.

## Detalhes que evitam erro

- O Código interno sai como número, sem ponto de milhar, para o PROCV achar. O Código de fábrica sai como texto,
  para não perder o zero da frente (`04050`).
- O Código de barras sai como número, como está no banco, com todos os dígitos à vista. No cadastro há números com menos de 8
  dígitos, que não são código de barras: esses saem vazios.
- Valor que a folha mostra como "—" sai vazio, e não zero.
- Produto sem Qt unid. cx no cadastro: as colunas 7 e 8 saem vazias.
- Nome: `Pre-pedido_Epoca_44274_COLGATE-PALMOLIVE COMERCIAL LTDA.xlsx`, com a base, como no arquivo do DRE. O cancelado leva
  "CANCELADO" depois do número.
- Durante a geração, o item do menu mostra "Gerando o arquivo…". Se falhar, a tela diz o motivo.
- Os dados saem da memória do navegador depois que o arquivo é gerado.

## Como confere

- **sp114** (o Gabriel roda): os códigos do fornecedor no cadastro.
- **sp115**: gera o arquivo, reabre e confere célula por célula, como a dc13 faz com o DRE; o Código interno é número; as
  contas são as da folha.
- **Na tela:** o 44274 igual na folha e no arquivo; um pré-pedido antigo sem termo; um com duas filiais.

## Fora daqui

- **A grade em Excel**, adiada pelo Gabriel em 30/12/2026. O que já foi visto: o `MenuExportar` tem o item pronto, escondido, e
  a rota do relatório impresso não serve como está, porque traz faturamento e contatos e não traz o Próx. venc.
- Qualquer arquivo do DRE.
- A lista de pré-pedidos e o carrinho.
