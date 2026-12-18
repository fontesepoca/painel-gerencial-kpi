# Resumo do fornecedor no Relatório Pré-Compra — design

**Data:** 18/12/2026
**Situação:** spec para aprovação do Gabriel. Nada implementado.
**Referências:**
- o PDF da 9815 do fornecedor 234, comprador 34, de 18/12/2026, com o resumo nas folhas 45 a 47
  ([9815-relatorio-pre-compra-234-2026-12-18.pdf](../../rotinas/simulador-preco/referencia/9815-relatorio-pre-compra-234-2026-12-18.pdf));
- o tracer do Apurar + impressão, de 17/12
  ([tracer-9815-apurar-impressao-2026-12-17.txt](../../rotinas/simulador-preco/referencia/tracer-9815-apurar-impressao-2026-12-17.txt));
- o tracer do PDF, de 18/12
  ([tracer-9815-impressao-pdf-2026-12-18.txt](../../rotinas/simulador-preco/referencia/tracer-9815-impressao-pdf-2026-12-18.txt)).

**Depende de:** [giro e cobertura pelo data mart](2026-12-17-simulador-giro-e-cobertura-design.md),
pronta, porque o faturamento do resumo vem da mesma fonte de vendas.

## Por quê

O papel da 9815 termina cada fornecedor com um resumo: quanto ele faturou e com que lucro, quanta verba
está pendente, quanto estoque há parado e quanto de imposto saiu. É ali que o comprador decide se compra
e quanto pede de verba. O nosso Relatório Pré-Compra imprime os produtos e para no último. Sem o resumo,
o comprador que leva o papel para a negociação continua precisando da 9815.

**Sucesso:** o comprador imprime o 234 no simulador e encontra, depois do último produto, os mesmos
cinco blocos da 9815, com os mesmos números, mais os meses de estoque em R$ e em quantidade.

## O que o Gabriel decidiu (18/12/2026)

| # | Decisão |
|---|---|
| R1 | **O resumo cobre o fornecedor inteiro nas filiais da consulta**, como a 9815, mesmo com a tela filtrada por classe, busca, fora de linha ou "só simulados". O data mart é por fornecedor e não separa produto. |
| R2 | **Os meses de estoque entram em duas informações, R$ e quantidade**, como duas colunas novas no Resumo de Verbas / Estoque, depois de Pr.Venda, por filial e no total. A 9815 calcula os meses em R$ mas não imprime: é novidade nossa e vai ao `DIVERGENCIAS.md`. |
| R3 | **Os cinco blocos da 9815, iguais e na mesma ordem**, no fim de cada fornecedor: TOTAL FORNECEDOR, Resumo Faturamento, Resumo de Verbas / Estoque, Resumo Estoque e Resumo Impostos. |

## Objetivos e anti-objetivos

**Objetivos**
- Os cinco blocos com os números da 9815, conferidos contra o PDF do 234.
- Os meses de estoque em R$ (a conta da 9815) e em quantidade (a conta da Cobe).

**Anti-objetivos (o que seria fracasso mesmo funcionando)**
- Um número do resumo diferente da 9815 sem estar medido e aprovado no `DIVERGENCIAS.md`.
- A grade do dia a dia mais lenta: o resumo só roda ao imprimir.
- Um quadro partido no meio da folha de um jeito que não se lê (cabeçalho numa folha, linhas na outra).
- Guardar dados no navegador.

**Fora do escopo**
- Mostrar o resumo na tela. É só papel. Se quiser na tela, é outra spec.
- Mudar a ordem, os filtros ou as colunas dos produtos no papel.
- Corrigir as contas da 9815 que parecem defeito (ver "Pontos da 9815 que copiamos").

## Os cinco blocos

### 1. TOTAL FORNECEDOR (logo depois do último produto)

Uma linha com a soma das linhas TOTAL dos produtos impressos, nas colunas QT FAT MÊS (os quatro meses) e
ESTOQUE (Res, Disp, Avar, Furo, Venc), no mesmo desenho da linha TOTAL de cada produto.

**Minha proposta:** este bloco soma **os produtos que saíram no papel**, como a 9815 faz, e não o
fornecedor inteiro. É a soma da coluna acima dele, e um número diferente da coluna confundiria. Os outros
quatro blocos são do fornecedor inteiro (R1).

### 2. Resumo Faturamento

| Coluna | Conteúdo, por filial e por mês | Fonte |
|---|---|---|
| FIL | filial | `TAB_GER_DM_PRECOMPRA_FORNEC.CODFILIAL` |
| RL(Fat) | faturamento líquido sem CKT | `VLVENDMES*_SEM_CKT` |
| CMV | custo da mercadoria vendida | `CMV_ATUAL`, `CMV_ANT1..3` |
| %LB | lucro bruto | `PERCLB_*_SEM_CKT` |
| Peso | peso vendido | `PESO_ATUAL`, `PESO_ANT1..3` |
| RL/Kg | agregado (R$ por quilo) | `AGREGADO_*` |
| %CKT | peso × DPK ÷ faturamento × 100 | `PerCKT_*` da 9815 |

- **Meses, da esquerda para a direita:** o atual (dezembro), depois os três anteriores (novembro,
  outubro e setembro).
- **Linha de total:** RL(Fat), CMV e Peso somados; %LB e RL/Kg pelas contas gerais da 9815
  (`PercLB_Ger_*` e `AGREGADO_Ger_*`); %CKT em branco, como no PDF.
- **Filiais:** só as que têm linha no data mart. No 234, são 7, 12, 24 e 27.

### 3. Resumo de Verbas / Estoque

| Coluna | Conteúdo, por filial | Fonte |
|---|---|---|
| FIL | filial | data mart |
| Verbas: Vencido | verba a receber vencida | `VL_RECEB_VENC` (conferido no sp87) |
| Verbas: A Vencer | verba a receber em aberto | `VL_RECEB_ABERTO` (conferido no sp87) |
| Estoque: Custo Rep | estoque a custo de reposição | `VLCUSTOREP` |
| Estoque: Pr.Venda | estoque a preço de venda | `VL_PR_VENDA` |
| **Meses R$** (novo, R2) | estoque a preço de venda ÷ média do faturamento dos 3 meses fechados | o `Meses_Est` da 9815; no total, o `Meses_Est_Ger` |
| **Meses Qtd** (novo, R2) | disponível ÷ G. Mês | a conta da Cobe da grade, sobre o fornecedor inteiro na filial |

- Uma linha de total.
- O pé da 9815, igual: "(\*) São consideradas as verbas do grupo, conforme fornecedor principal".
- **Meses Qtd, de onde:**
  - o disponível vem da `PCEST` de todos os produtos do fornecedor na filial;
  - o G. Mês vem do data mart `TAB_GER_DM_FAT_PROD`: a venda líquida dos 3 meses fechados ÷ 3;
  - são as mesmas regras do disponível e do G. Mês da grade, somadas por filial;
  - no total, soma dos disponíveis ÷ soma dos G. Mês.
- **Aviso:** a quantidade soma produtos de embalagens diferentes, como a linha TOTAL FORNECEDOR da 9815
  já faz. O hover do gabarito explica isso.
- **Sem venda:** sem venda nos 3 meses, a coluna mostra "s/venda", como a Cobe da grade.

### 4. Resumo Estoque

| Coluna | Conteúdo | Fonte |
|---|---|---|
| FIL | filial | `PCEST.CODFILIAL` |
| ICMS | ST ou D/C, pela tributação do produto na região | `PCTRIBUT`: `MENSAGEM = 'ISENTO'` ou `SITTRIBUT` 60/10 → ST, senão D/C |
| PIS/COFINS | D/C ou RETIDO | `PCTABPR.CODTRIBPISCOFINS = 1` → D/C, senão RETIDO |
| EST (Custo) | `QTESTGER × CUSTOREP` | `PCEST` |
| EST (PVenda) | `QTESTGER × PVENDA1` | `PCTABPR` |

- Um subtotal por filial e o "TOTAL FORNECEDOR =>" no fim.
- **Filiais:** todas as da consulta, mesmo sem estoque, como no PDF.
- **Região:** pela `TAB_REG_PR_FILIAL` da matrícula da sessão, como a grade já faz. No tracer aparece
  `rpf.matricula = 1`, que é o usuário logado no Winthor, e não o comprador: o PDF é do comprador 34 e
  ainda assim vai 1.

### 5. Resumo Impostos

**Linhas:** filial × tipo de operação (`PCPRODFILIAL.CHAVENATURAL`: ST, ST-, TRI…) × PIS/COFINS. Cada
filial tem um subtotal, e o bloco termina no "TOTAL FORNECEDOR =>".

**Colunas:**
- %LB Min: a margem da `PCTABPR`, ou 12 quando vazia;
- para cada um dos 3 meses (o atual e os dois anteriores): Faturado, CMV, %LB, ST, %ST, PIS/COF e %P/C.

**Fonte:** a venda da `TAB_GER_FATO_FAT` menos a devolução da `TAB_GER_FATO_DEV`, como no tracer:
- condições de venda 1, 3, 5, 6 e 8;
- período a partir do 1º dia de dois meses atrás;
- ST pela alíquota quando o CST é 60 ou o CFOP é 5403, 5405 ou 1411 (devolução).

## Pontos da 9815 que copiamos (regra de 27/08/2026)

Vão para o `DIVERGENCIAS.md` como "copiado de propósito":

1. **%CKT do mês atual usa o DPK do mês anterior:** `PerCKT_Atual = peso_atual × DPK_ANT1`.
   - **O faturamento das contas é COM CKT, e o impresso é SEM CKT.** No SQL da 9815, `vlvendmes1` dentro
     dos `CASE` é a coluna da tabela (`VLVENDMES1`, com CKT), e não o apelido do `SELECT`
     (`VLVENDMES1_SEM_CKT AS vlvendmes1`): o Oracle não deixa usar o apelido na mesma lista. Por isso
     Meses R$, Fat. médio, Est. máximo, RL/Kg geral e %CKT dividem pelo faturamento com CKT, enquanto a
     coluna RL(Fat) mostra o sem CKT. Em produção, filial 7, outubro: 459.224,19 com CKT contra
     457.862,68 sem. Copiamos assim.
   - **DPK vazio vira 0,0000.** Na homologação o `DPK_ANT1` vem nulo, e o PDF mostra 0,0000.
2. **O mês sai do `EXTRACT(MONTH)`, sem o ano.** Como a janela tem só 3 meses, nunca mistura anos.
3. **A junção com `PCUSUARI`** no Resumo Impostos deixa de fora as notas de RCA sem cadastro.
4. **%LB Min é 12 quando a margem está vazia.**

E uma divergência nova, aprovada em R2: **os meses de estoque em R$ e em quantidade**, que a 9815 não
imprime.

## Abordagens

| Abordagem | Como | Por que sim / não |
|---|---|---|
| **1. Na mesma chamada do relatório (minha proposta)** | O `POST /api/simulador-preco/relatorio` passa a devolver também um `resumos[]`, um por fornecedor da consulta. A API roda as três consultas do resumo com o fornecedor e as filiais da consulta. | Uma ida só ao servidor por impressão, e o "Preparando" que já existe cobre a espera. O custo da 9815 foi de ~0,3 s. |
| 2. Chamada própria `POST …/relatorio/resumo` | O front chama depois do relatório. | Mais um ponto de falha e mais um cancelamento para tratar, sem ganho: o resumo sempre sai junto. |
| 3. Calcular o resumo no front com as linhas | Somar as linhas do relatório. | Descartada: não respeita R1 (as linhas seguem o filtro), e o faturamento, a verba e os impostos não estão nas linhas. |

## Papel

- **Onde começa:** o resumo começa logo depois do último produto do fornecedor, na mesma folha se couber.
  Com vários fornecedores, cada um termina no seu resumo, e o próximo começa numa folha nova (já é a regra).
- **Quebra:** nenhum bloco se parte no meio. Os dois blocos longos podem continuar na folha seguinte, mas
  só entre filiais, repetindo o cabeçalho do bloco:
  - o Resumo Estoque tem uma linha por filial × tributação;
  - o Resumo Impostos tem 3 meses × 7 colunas e vai na largura inteira, como no PDF.
- **Letra e números:** a mesma letra do papel, 7 pt; números com ponto de milhar; % com 2 casas e %CKT
  com 4, como no PDF.
- **Estimativa de folhas:** o aviso "132 produtos · 33 folhas" passa a contar as folhas do resumo.
- **Gabarito:** a Tabela gabarito ganha uma aba "Resumo", com cada coluna dos cinco blocos e as contas.

## Acesso e conferência

**Resultado do sp87 (18/12/2026, Gabriel, homologação e produção):**
- **Acesso:** o usuário da API é o `EPCTI`, dono das três tabelas e da função, todas válidas. Não
  falta permissão em nenhuma das duas bases.
- **Tipos:** `CODFILIAL` é `VARCHAR2(2)` nas três tabelas e `CODFORNEC` é `NUMBER`. As filiais vão como
  texto, sem `TO_NUMBER` na junção (o `TO_NUMBER` só no `ORDER BY`).
- **Colunas:** Vencido = `VL_RECEB_VENC` e A Vencer = `VL_RECEB_ABERTO`, conferidos contra o PDF da
  homologação (7: 19.999,99 e 0; 24: 9.445,08 e 1.000; 27: 15.000 e 0). Custo Rep 619.735, Pr.Venda
  1.027.177 e RL(Fat) de outubro 367.020 (`VLVENDMES2_SEM_CKT`, dois meses antes) também batem.
- **Prazo:** `FNC_PRAZO_PG_FORNEC(234)` = 90, que é o prazo do Est. máximo. O "Pz Pgto: 007" do
  cabeçalho é outro número (o plano de pagamento, C6 da spec do relatório) e não muda.
- **Produção** tem os quatro meses preenchidos, e a verba vencida da filial 7 vem −0,01. Sai como
  está, igual à 9815.

**O que ainda vale:**

- **sp87** (`docs/rotinas/simulador-preco/validacao/sp87_resumo_do_fornecedor.sql`), só leitura, com
  uma célula JSON por bloco:
  - **Bloco 1:** confere que o usuário da API enxerga `TAB_GER_DM_PRECOMPRA_FORNEC`,
    `TAB_GER_FATO_FAT`, `TAB_GER_FATO_DEV` e `FNC_PRAZO_PG_FORNEC`. Rodar conectado como esse usuário,
    em homologação e em produção.
  - **Bloco 2:** os tipos das colunas de junção (`CODFILIAL` e `CODFORNEC`). A 9815 usa `TO_NUMBER`
    neles.
  - **Bloco 3:** a linha do data mart do 234 nas filiais do PDF, para ligar cada coluna do papel à coluna
    da tabela (Vencido e A Vencer).
- **Conferência:** o papel do simulador contra o PDF do 234, na mesma base e no mesmo dia. **Na
  homologação, o data mart está vazio em novembro e dezembro**: o PDF mostra 0 nesses meses, e a grade
  também. Os números de verdade só aparecem em produção.
- **Teste-guarda:** um sp88 confere o seguinte.
  - As contas de %LB geral, RL/Kg geral, %CKT (com o DPK anterior), Meses R$ e Meses Qtd, contra os
    números do PDF.
  - A ordem dos blocos e dos meses.
  - Que "s/venda" aparece quando não há venda.

## O que fica para quem constrói

- O nome dos DTOs e das funções de formatação, seguindo os do relatório.
- Como medir a folha para a quebra entre filiais. O papel já tem a régua das folhas dos produtos.
- Se as três consultas rodam em paralelo ou em sequência na API. Medir antes de escolher.
