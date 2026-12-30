# Simulador de preço — imprimir o pré-pedido pela consulta

**Data:** 17/12/2026 · **Status:** aprovada pelo Gabriel em 17/12/2026. Começa depois do commit do
prazo por filial e da retirada do "Salvar simulação"
(`2026-12-17-simulador-sem-salvar-simulacao-design.md`).

## Por quê

Hoje o pré-pedido só é impresso e reimpresso pela 9815. A consulta web precisa imprimir a mesma
folha.

## O que o Gabriel decidiu (17/12/2026)

- **Onde fica o botão.** A impressão sai só do pré-pedido selecionado: a pessoa clica nele na
  lista e depois em "Imprimir".
  - O botão "Imprimir ▾" fica no cabeçalho do pré-pedido selecionado, antes de Alterar, Cancelar
    e Exportar.
  - Ele abre um menu com "Pré-pedido" e "Termo de negociação".
  - Sem pré-pedido selecionado, o botão fica desligado.
- **A folha é a da 9815.** O modelo é a foto do pré-pedido 44272, e as consultas são as do tracer
  de 17/12/2026.
- **O termo é outro trabalho.** Ele precisa gravar os dados do termo junto com o pré-pedido, numa
  tabela nova. Vai em spec própria; até lá, o item "Termo de negociação" fica desligado, com o
  motivo no `title`.

## A folha do pré-pedido

Ela abre numa aba nova (`/simulador-preco/pre-pedidos/imprimir?numero=N`), e a impressão abre
sozinha, como no termo do carrinho. A folha é A4 deitada. O rodapé traz a data e a hora da
impressão e "Página x / y".

| Parte | Conteúdo | Origem (tracer) |
|---|---|---|
| Faixa do título | "Pré-Pedido" | — |
| Cabeçalho | Nro, fornecedor (`<VARIOS>` se houver mais de um), comprador, prazo do cabeçalho, TOTAL R$ | `TAB_PRE_PEDIDO_CAB`, `PCFORNEC`, `PCEMPR`, `PCPARCELASC`; total = Σ `QTPEDIDA × PRFINAL` |
| Linha "Fornec:" | código e nome do fornecedor | `PCFORNEC` pelo `PCPRODUT.CODFORNEC` |
| Barra de cada filial | "FIL: código - razão social" e CNPJ | `FILIAIS` (`RAZAO`, `CNPJ`) |
| Itens da filial | Item (`NROITEM`), Cód, Produto, QDE, Pr.NET, Pr.Unit, Vl.Total, Peso(kg), Volume, Bonific Din e Merc, Final Preço e SubTotal | `TAB_PRE_PEDIDO_ITEM` + `PCPRODUT` (peso bruto e volume × qtd.) |
| Fim da filial | "TOTAL DA FIL: n" com Vl.Total, Peso, Volume, Din, Merc e SubTotal | soma dos itens |
| Fim da folha | "TOTAL FINAL" com as mesmas somas | soma das filiais |
| Observações | `OBS1` a `OBS4`, as que vierem preenchidas | `TAB_PRE_PEDIDO_CAB` |
| Agendamento | "Gentileza solicitar agendamento no departamento de RM", com Fil, Contato, Email Agendamento e Email XML | `PCFILIAL` das filiais dos itens — ver a sp72 |

**Valores das colunas:**
- Pr.NET = `PRNET`; Pr.Unit = `PRCOMPRA`; Vl.Total = `QTPEDIDA × PRCOMPRA`.
- Preço = `PRFINAL`; SubTotal = `QTPEDIDA × PRFINAL`.
- Din = `BNFDIN`; Merc = `BNFMERC`.
- Preço com 6 casas, como a 9815. Valores com 2 casas, e quantidade inteira.

**Ordem dos itens:** fornecedor, filial em ordem numérica, descrição do produto (o `ORDER BY` do
tracer).

## Minhas decisões (aprovadas junto)

- **Prazo por filial.** Quando as filiais têm planos diferentes, cada barra "FIL:" mostra também o
  prazo daquela filial. O cabeçalho mostra o prazo do cabeçalho, como a 9815. Entra no
  `DIVERGENCIAS.md`.
- **Bonificação.** As colunas Din e Merc ficam, mesmo zeradas nos pré-pedidos da web, para a
  folha bater com a da 9815. *(Mudou em 30/12/2026: no lugar delas, BONIFICAÇÃO e VERBA, lidas do
  termo gravado; `DIVERGENCIAS.md`, 29.)*
- **Cancelado.** O pré-pedido cancelado imprime com uma faixa "CANCELADO" no cabeçalho. As outras
  posições imprimem normalmente.
- **Uma rota de leitura nova.** `GET` da impressão de um pré-pedido, que devolve tudo de que a
  folha precisa num só JSON. Ela segue a mesma regra de acesso dos outros GETs: o pré-pedido tem
  de ter item numa filial do token.
- **Agendamento.** O mapeamento, conferido com a sp72 bloco 1 em 17/12/2026 (bateu com a foto do 44272):
  - Contato = `NOMEREMETENTE`;
  - Email Agendamento = `EMAILREMETENTE`;
  - Email XML = `EMAIL`;
  - Fil = `FANTASIA`.
- **Os dois temas.** A tela em volta da folha segue o tema, e a folha impressa é sempre clara.

## Fora do escopo

- O termo de negociação pela consulta: tem spec própria, porque precisa da tabela nova.
- Imprimir a lista da consulta.
