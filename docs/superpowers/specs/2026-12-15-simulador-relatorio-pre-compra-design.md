# Simulador de preço: o Relatório Pré-Compra (a impressão da grade no desenho da 9815)

**Situação:** aprovada pelo Gabriel em 15/12/2026. Nada implementado.
**Rotina:** Simulador de Preço (`client-new-kpi/app/simulador-preco`, `api-new-kpi`).
**Referência:** o relatório "9815 - Relatório Pré-Compra" (print do fornecedor 234, 15/12/2026, 37 páginas)
e o tracer da impressão, guardado em
[`referencia/tracer-9815-impressao-2026-12-15.txt`](../../rotinas/simulador-preco/referencia/tracer-9815-impressao-2026-12-15.txt).
**Substitui** o desenho da página impressa da spec
[2026-12-07-simulador-impressao-da-grade-design](2026-12-07-simulador-impressao-da-grade-design.md)
(o que ela decidiu sobre o menu e o `window.print()` continua).

## Por quê

A impressão da grade de hoje põe a grade inteira numa folha: a letra fica minúscula e ilegível (foto do
Gabriel, 15/12/2026). Os compradores conhecem o relatório da 9815, que é o que usam hoje: filtram o
fornecedor e imprimem. O simulador vai ser apresentado a eles em 2027, já com a reforma tributária
valendo, então o papel tem de ter o desenho que eles conhecem **e** o cenário da reforma.

**O princípio (Gabriel, 15/12/2026): "fazermos a 9815 igual mas melhorada".** Tudo que a 9815 mostra
continua, no mesmo lugar; o que o simulador sabe a mais entra ao lado, sem tirar nada. É a régua para
as dúvidas que esta spec não responde.

O sucesso: um comprador que imprime o fornecedor 234 no simulador reconhece o relatório da 9815, lê
tudo sem lupa, encontra os mesmos números da 9815 e, a mais, o que negociou na tela e o efeito da reforma.

## O que o Gabriel decidiu (15/12/2026)

| # | Decisão |
|---|---|
| D1 | **3 produtos por página** (eram 4, como a 9815; o Gabriel mudou para 3 em 16/12/2026, com a letra de 8pt, o cabeçalho das colunas repetido em cada produto e o peso ao lado do nome; com 6 filiais ou mais, 2), cada um com o detalhamento do relatório da 9815 (cabeçalho do produto, uma linha dupla por filial e uma linha de TOTAL). Nada de imprimir a grade inteira numa folha. |
| D2 | **A reforma entra no papel**: o simulador será apresentado em 2027, com a reforma valendo. Uma faixa da Reforma em cada linha de filial e o cenário no topo da página. |
| D3 | **Imprimir é uma opção** depois de filtrar e consultar, no botão de sempre (Exportar ▸ Imprimir). Não depende de carrinho nem de pré-pedido. |
| D4 | **Sai o que a consulta trouxe, respeitando os filtros da tela** (busca, classes, fora de linha, "só simulados"), de **todas** as páginas da grade. Quem quiser o fornecedor inteiro limpa os filtros. |
| D5 | **Ordem:** este relatório primeiro; a impressão do Pré-Pedido (etapa 5 da pré-compra) é o trabalho seguinte, com spec própria. |
| D6 | **Abordagem 1** (ver Abordagens): uma consulta própria do relatório, chamada só ao imprimir. |
| D7 | **O preço simulado entra no papel**, numa coluna "Simulado" logo depois de PV/MC: o preço futuro na primeira linha e o preço final na segunda, os mesmos da grade (grupo Preço). Cada linha de filial lê da esquerda para a direita: hoje (PV/MC) → simulado → depois da reforma. Proposta minha, pelo princípio "igual mas melhorada"; o Gabriel me pediu a escolha. |

Propostas minhas que o Gabriel viu e não contestou (confirmar na leitura desta spec):

- **Compra e Verba preenchidas** com o que o comprador digitou na tela (salvo ou não): qtd. negociada,
  custo de compra, verba % e verba em R$/un. Linha sem nada digitado sai em branco, como na 9815,
  para escrever à mão.
- **Linhas marcadas deixam de existir para a impressão:** o checkbox "Marcar para imprimir" do modo
  Simulação e o rodapé "Imprimir marcadas" (spec de 07/12) saem. O botão sempre imprime a consulta (D4).
- **Aviso antes de imprimir**, com quantos produtos e quantas folhas ("132 produtos · 33 folhas"), para
  ninguém mandar sem querer um relatório enorme para a impressora.

Decisões minhas depois da revisão da spec (15/12/2026; o Gabriel confere na leitura):

- **A lista de produtos é a da grade.** O relatório leva os produtos × filiais que a consulta da grade
  trouxe (D4), e os campos da 9815 entram como colunas a mais, ligados por produto + filial. O SQL da
  9815 não decide quem entra. Por isso o total de folhas pode não bater com as 37 da 9815, se a 9815
  trouxer produtos que a grade não traz (ou o contrário). Essa diferença vai à conferência.
- **Vários fornecedores na consulta:** os produtos saem agrupados por fornecedor, na ordem da grade, e
  cada fornecedor começa numa folha nova, com o cabeçalho dele (contato, telefones, prazo). A estimativa
  de folhas conta cada fornecedor separado.
- **Produto com mais de uma tributação na mesma filial**: sai uma linha dupla para cada uma, cada
  qual com o código da tributação na coluna Tributação, como na grade. O "#2" ao lado do número da
  filial marca, como na grade, a REPETIÇÃO da mesma tributação (a `ocorrencia` do Oracle). Texto
  corrigido na revisão final (15/12/2026): o papel segue a grade.
- **Compra e Verba, de onde:** Qde = qtd. negociada; a qtd. bonificada, se houver, vai na segunda linha
  ("Bonif. 12"). Preço = o custo de compra digitado na grade (o NET sem ST). Verba % e Verba R$ = os
  valores que entram no cálculo da linha, já com a divisão dos totais da família, quando houver. Na
  alteração de um pré-pedido, vale o que está na tela (o pré-pedido carregado e o que foi mexido).
- **Região:** com todas as filiais na mesma região, o cabeçalho mostra uma; com regiões diferentes, o
  cabeçalho lista "F7: 1 · F27: 83…".

## Fora do escopo

- A impressão do Pré-Pedido (próxima spec).
- Exportar o relatório para Excel ou gerar PDF no servidor.
- Mudar a grade da tela: colunas, consulta e paginação continuam como estão.
- Gravar qualquer coisa: o relatório só lê.

## O que não pode acontecer (anti-objetivos)

- Letra ilegível. Se o conteúdo não couber, a folha não encolhe a letra abaixo do legível (ver Layout).
- Um número da 9815 sair diferente no relatório sem estar medido e aprovado no `DIVERGENCIAS.md`
  (regra do projeto, 27/08/2026).
- A consulta da grade do dia a dia ficar mais lenta por causa do relatório.
- Guardar dados no navegador (regra do Dev).
- O papel ser lido como valor de tributação: cenário que não é oficial leva o selo de estimativa.

## Abordagens consideradas

| Abordagem | Como | Por que sim / não |
|---|---|---|
| **1. Consulta própria do relatório, só ao imprimir (escolhida)** | `POST /api/simulador-preco/relatorio` com os filtros da tela, sem paginação, e os campos da 9815 que a grade não tem. O front junta com o digitado e com a Reforma, monta as folhas na própria aba e chama `window.print()`. | A grade continua leve; só quem imprime paga o SQL pesado, uma vez. Leva as edições não salvas (mesma aba). Não guarda nada no navegador. |
| 2. Pôr os campos na consulta da grade | A grade buscaria tudo a cada página, mais uma chamada "todas as páginas" para imprimir. | Descartada: deixa a consulta do dia a dia mais lenta (picking, última entrada, transferências e vencidos são subconsultas pesadas) por uma impressão que não sai sempre. |
| 3. PDF gerado no servidor (.NET) | Biblioteca de PDF no back. | Descartada: biblioteca nova (aprovação), e as edições não salvas da tela não chegam ao servidor. Mesmo motivo de 07/12. |

## Como fica

### O fluxo

1. O comprador filtra (filiais, região, fornecedor…) e consulta, como hoje.
2. Exportar ▸ **Imprimir**. O botão fica desligado sem consulta feita.
3. Abre um quadro pequeno: "Relatório Pré-Compra · 132 produtos · 33 folhas · Cenário 2027 Referência
   TCU", com **Imprimir** e **Cancelar**. O número de produtos é o total da consulta com os filtros
   (já vem na resposta da consulta da grade); as folhas = produtos ÷ 4, arredondado para cima.
4. Imprimir: "Preparando o relatório…" enquanto a API responde e a Reforma de todas as linhas é
   calculada; depois abre a janela de impressão do navegador. Cancelar ou falha: volta à tela, com a
   mensagem de erro no quadro (o padrão de erro das outras telas).
5. A grade na tela não muda (página, filtros, seleção, edições).

### A folha

A4 deitada, sempre clara (mesmo com o tema escuro na tela), a fonte da escala de impressão do projeto
(`lib/escalaDeImpressao.ts`, a do DRE).

**Cabeçalho de cada folha** (o da 9815, mais a reforma):

```
Simulador de Preço · Relatório Pré-Compra        Contato: JOSE EUCLIDES      Emissão: 15/12/26 08:39   Página 1 de 37
Forn: 234 - RECKITT BENCKISER BRASIL LTDA        (31)98478-3609  (11)3783-7000    Pz Pgto: 007 dias   Frete: [ ]CIF [ ]FOB
Cenário da reforma: 2027 Referência TCU — Estimativa, não usar para tributação          Região: 1 — MINAS GERAIS
```

- Contato e telefones: `REPRES`, `TELREP`, `TELFAB` do fornecedor.
- Pz Pgto: o prazo do plano de pagamento do fornecedor (ver a confirmação C6).
- Frete CIF/FOB: **caixas em branco**, para marcar à mão, como na 9815.
- O selo do cenário segue o da tela: "Oficial RFB", "Referência TCU — aguarda resolução do Senado"
  (2027) ou "Estimativa — não usar para tributação".

**Cada produto (4 por folha):**

```
66632 ALVEJ VANISH 1,5LT S/CLORO                                                    ← código e descrição em destaque
PesoBr 1,673  Repos 7  Cx 6  Palet 72  Alt 4  Las 18  Pick 20  Pis/Cof D/C
┌────┬─────┬─────────────┬───────────────────────┬──────────────────┬───────┬─────────────┬───────────┬───────────┬────────┬───────────────────────────────────────────┐
│Fil │ICMS │Cla  Ult.Pr  │ Última entrada        │ Qt. fat. mês     │Estoque│ PV    MC    │Simulado│Tributação │ Compra    │ Verba  │ Reforma · <cenário>                       │
│    │%CKT │     Compra  │ Valor  Qde   / C.Méd.F│ Dez Nov Out Set  │Res Disp│            │%IPI %IVA  │ Qde Preço │ % Valor│ CBS%  IBS% │ NET dep. GROSS dep.│ Dif % │
│    │     │             │        Data           │ P:  Tr:  GMês    │Furo Avar Venc│      │      %ST  │           │        │ CBS R$ IBS R$│                  │ Dif R$│
├────┼─────┼─────────────┼───────────────────────┼──────────────────┼───────┼─────────────┼───────────┼───────────┼────────┼───────────────────────────────────────────┤
│ 7  │ ST  │ E   22,37   │ 22,37  360 / 19,63    │ 0  0  0  102     │ 0 360 0│33,98 42,22 │Fut 11,07 Fin 11,07│0,00 51,19 │ 120  9,05 │2,0 0,18│ 0,90% 0,10% │ 6,7140  8,4932  │ −23,2%│
│    │16,36│             │ 21/10/26              │ P:0 Tr:0 GMês 34 │ 0  0   │            │     15,214│           │        │ 0,0704 0,0078│                │ −2,57 │
│ 24 │ ...                                                                                                                                                         │
│ TOTAL                  │                       │ 0  0  72  207    │12 978 0│            │           │ (soma)    │        │                                           │
│                        │                       │ P:852 Tr:0 GMês 93│ 0     │            │           │           │        │                                           │
└──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

- **Uma linha dupla por filial** da consulta, na ordem das filiais. Os campos que mudam por filial
  (ICMS, %CKT) vão na linha da filial; os do produto (PesoBr, Repos, Cx, Palet, Alt, Las, Pick, Pis/Cof),
  no cabeçalho do produto, como na 9815.
- **Linha de TOTAL** do produto: soma das quantidades (Qt. fat. mês, P:, Tr:, GMês, estoque e a Qde da
  Compra), como na 9815. Preços, percentuais e a Reforma não somam (ficam vazios no TOTAL).
- **Compra e Verba:** o digitado na tela (Qde = qtd. negociada; Preço = custo de compra; Verba % e
  Verba R$/un). Sem digitado, em branco.
- **Simulado:** o preço futuro e o preço final da linha (os da grade, com o que foi digitado). Sem nada
  digitado, são os do SQL, como na grade.
- **Reforma:** CBS %, IBS % (efetivas da linha, como as colunas da grade de 14/12), CBS R$, IBS R$,
  NET e GROSS depois da reforma, Dif R$ e Dif %. Mesmos valores da grade e do quadro do produto, no
  cenário escolhido na tela. Linha sem cálculo (sem cadastro RTC, inconsistência): "—" e o motivo curto.
- **Produto novo** (o digitado à mão, sem cadastro) não entra: o relatório é dos produtos do
  fornecedor. (Os produtos novos já têm a sua seção na tela.)
- **Um produto nunca quebra entre folhas.** Se a consulta tiver muitas filiais (até 10) e 3 produtos não
  couberem com a letra legível, a folha leva menos produtos (2, 1), nunca letra menor. O normal (até
  6 filiais) é 3.

### Os campos da 9815: de onde vem cada um

**Sem divergência (Gabriel, 15/12/2026: "nossos cálculos devem ter prioridade… estejamos de acordo e não
dê divergências"):** o campo que a grade já mostra (classe, último preço de compra, vendas dos meses,
estoque, %IPI, %IVA, %ST) sai no papel com o **nosso** valor, o mesmo da tela, e é conferido contra o
print da 9815; se divergir, para e investiga com o Gabriel. Só os campos que a grade não tem saem do SQL
da 9815, abaixo.

Os campos que a grade não tem saem da consulta da apuração do tracer (bloco `SELECT … FROM PCPRODUT PR, PCFORNEC F, PCEMPR COM,
TAB_REG_PR_FILIAL RPF …`). O SQL do relatório **copia as expressões da 9815**, para os números saírem
iguais (regra do projeto). Os já conferidos pelo nome:

| No papel | Campo da 9815 |
|---|---|
| PesoBr, Cx, Palet, Alt, Las | `PESOBRUTO`, `QTUNITCX`, `QTTOTPAL`, `ALTURAPAL`, `LASTROPAL` |
| Pick | `CAPACIDADEPICKING` (com a regra do WMS da filial) |
| Pis/Cof | `piscofinsretido` decodificado (RET, D/C, ND) |
| %CKT | `perc_ckt` |
| Cla, Ult.Pr Compra | `CLASSE`, `ULTPCOMPRA` |
| Última entrada: Valor, Qde, Data, C.Méd.F | `VALORULTENT`, `QTULTENT`, `DTULTENT`, `CUSTOFIN` |
| Qt. fat. mês (4 meses) | `QTVENDMES` … `QTVENDMES3` |
| GMês | `GIRO_MES` |
| Estoque: Res, Disp, Avar, Furo, Venc | `QTReserv` (já descontado), `QDE_DISP`, `QTAVARIA`, `QT_FuroEstoque`, `qde_venc` |
| %IPI, %IVA, %ST | `PERCIPI`, `perciva`, `perc_st` |
| Preço sugerido / Concorr. | `PrecoSugFornec`, `prconcorrente` |
| Contato, telefones | `REPRES`, `TELREP`, `TELFAB` |

**Confirmados pela sp65 (15/12/2026)** contra o print do 234:

| No papel | Campo da 9815 |
|---|---|
| P: | `QTPEDIDA` (PCEST) |
| Tr: | `QTTRANSITO` (PCEST) — os dois candidatos vieram zerados; conferir num produto com valor |
| Repos | `TEMREPOS` (PCPRODUT, tempo de reposição) |
| ICMS | `CHAVENATURAL` (PCPRODFILIAL) |
| PV, MC | `PVENDA1` da PCTABPR na região do vínculo; MC = (1 − `CUSTOFIN` ÷ PV) × 100, arredondada em 3 (a "Margem de Custo" do tracer) |
| Pz Pgto | `PCPARCELASC.DESCRICAO` pelo `F.CODPARCELA` |



## Regras que valem

- **Só leitura**, com binds (`Dapper`), filtros e base da sessão (JWT), como a consulta da grade. A
  matrícula e a região vêm da sessão, nunca do corpo da requisição.
- **Bases:** o relatório usa a base da sessão. Conferido só na Época Distribuição; no Minas Rural, as
  diferenças de regra seguem a configuração das `Bases` (nunca `if`), e o relatório não é dado como
  conferido lá até ser medido.
- **Performance:** a consulta roda uma vez por impressão, com o fornecedor e as filiais da consulta. Se
  passar de alguns segundos para o 234, o plano mede e propõe (é a referência de tamanho).
- **Telas:** os dois temas na tela (o quadro e o "Preparando"); no papel, sempre claro.

## Testes e conferência

- Testes de unidade (sp*): montar as folhas (4 por folha, produto sem quebra, menos produtos com
  muitas filiais), a linha de TOTAL, Compra/Verba do digitado, a faixa da Reforma igual à da grade.
- Teste-guarda: o endpoint é só leitura e usa a sessão.
- Conferência com o Gabriel: imprimir o 234 no simulador e comparar, folha a folha, com o print da
  9815 (os números da 9815 iguais; o que divergir vai ao `DIVERGENCIAS.md` com aprovação).

## O que fica para quem constrói

- A estrutura dos componentes da folha e o CSS de impressão (`@page`, quebras).
- O nome e o formato exato do DTO do endpoint.
- Como calcular a Reforma de todas as linhas (as alíquotas RTC de todas as combinações do relatório),
  desde que dê os mesmos números da grade.
- O texto exato das mensagens do quadro.
