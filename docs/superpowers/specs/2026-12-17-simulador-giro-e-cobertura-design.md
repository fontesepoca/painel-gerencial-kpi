# Simulador de preço: venda dos meses do data mart, giro e cobertura em duas contas

**Data:** 17/12/2026. **Pedido de:** Gabriel. **Branch:** `feat/calculadora-preco-rtc`.
**Situação:** aprovada pelo Gabriel em 17/12/2026, com D4, D5 e D6.
**Tamanho:** mudança média. A fonte das vendas troca na grade e no papel, entram duas contas novas, e os
hovers explicam cada uma. Vem antes do resumo do fornecedor no Relatório Pré-Compra, que depende da
mesma verdade sobre as vendas.

## Por quê

O Gabriel filtrou o 65118 na filial 7 e viu **17,4 meses** de estoque no Relatório Pré-Compra. Ele quis
garantir que essa conta estivesse "certa, baseada no giro do mês e na quantidade em estoque, sem nenhuma
brecha pra erros". A sp74 mediu a conta nas duas bases. A conta estava certa, mas a **fonte das vendas
por mês estava errada**.

### O que a sp74 mediu (17/12/2026)

**Em produção, para o 65118 na filial 7:**

| Mês | `PCMOV` (venda − devolução) | Data mart da 9815 (`TAB_GER_DM_FAT_PROD`, líquido) | `PCEST.QTVENDMESn` (a fonte de hoje) |
|---|---|---|---|
| Dez (mês atual) | 1.560 | 1.524 (até ontem) | 1.548 |
| Nov | 2.988 | 2.988 | **3.012** |
| Out | 1.392 | 1.392 | 1.404 (bruto) |
| Set | 876 | 876 | **660** |

Na homologação, que parou em outubro, aparece a causa:

| | Ago | Set | Ago + Set |
|---|---|---|---|
| `PCMOV` | 852 | 876 | **1.728** |
| `PCEST` | 1.068 | 660 | **1.728** |

**Causa:** o `QTVENDMES` do `PCEST` é um contador que o Winthor soma nota a nota. Na virada do mês, uma
rotina empurra cada mês uma casa para trás. Quando a virada roda com alguns dias de atraso, as vendas
desses dias ficam no mês velho: 216 unidades do começo de setembro foram para agosto. A soma dos dois
meses bate, mas a divisão por mês, não. Além disso, o `PCEST` guarda a venda **bruta**, com a devolução
separada em `QTDEVOLMESn`.

O data mart da 9815 soma pela **data da nota**, já sem a devolução, e bate exatamente com o `PCMOV` nos
meses fechados.

**Efeito na cobertura do 65118/7 em produção:**
- a tela mostrava **6,71 meses**: 11.355 ÷ (3.012 + 1.404 + 660) / 3 = 11.355 ÷ 1.692;
- a conta certa é **6,48 meses**: 11.355 ÷ (2.988 + 1.392 + 876) / 3 = 11.355 ÷ 1.752.

O "17,4 meses" da homologação era o mesmo erro, somado a uma base parada.

## O que decidimos

| # | Decisão | De quem |
|---|---|---|
| D1 | **As vendas dos meses vêm do data mart da 9815**, líquidas de devolução, somadas pela data da nota. Saem do `PCEST` na grade e no papel. Reabre a decisão da divergência nº 16. | Gabriel, 17/12/2026 |
| D2 | **Duas contas de cobertura**, lado a lado. **A)** a dos 3 meses fechados, estável. **B)** a do ritmo do mês atual, que mostra o "agora". | Gabriel, 17/12/2026 |
| D3 | **Hover com a explicação** de cada conta, com os números da própria linha. | Gabriel, 17/12/2026 |
| D4 | O **disponível** continua no `PCEST`, que é a foto de agora: gerencial − reservado − bloqueado. | proposta minha, aprovada 17/12/2026 |
| D5 | O ritmo só aparece a partir do **5º dia útil** do mês. Antes disso, "—". | proposta minha, aprovada 17/12/2026 |
| D6 | **Sem o filtro de comprador** que a 9815 aplica (`cod_comprador`): a venda do produto é do produto. Fica registrado no `DIVERGENCIAS.md`. | proposta minha, aprovada 17/12/2026 |

## As contas (a regra)

```sql
-- Disponível (PCEST, tempo real) — não muda
Disp      = NVL(QTESTGER,0) - NVL(QTRESERV,0) - NVL(QTBLOQUEADA,0)

-- Venda de um mês, na filial (data mart da 9815, a mesma regra dela)
VendaMes  = SUM(qde) - SUM(qde_dev)
            FROM TAB_GER_DM_FAT_PROD
           WHERE CONDVENDA IN (1,3,5,6,8) AND codfilial = :fil AND codprod = :prod
             AND data no mês (pelo calendário; o mês atual vai até ONTEM, porque o data mart é atualizado de noite)

-- A) Giro e cobertura dos 3 meses fechados
GMes      = ROUND((Venda mês-1 + Venda mês-2 + Venda mês-3) / 3, 2)
Cob       = Disp / GMes

-- B) Ritmo do mês atual e cobertura no ritmo
DiasPass  = COUNT(*) FROM PCDIASUTEIS
             WHERE NVL(DIAVENDAS, DIAFINANCEIRO) = 'S' AND CODFILIAL = :fil
               AND DATA BETWEEN 1º do mês AND ontem             -- (o mesmo critério do tracer da 9815)
DiasMes   = o mesmo COUNT, do 1º ao último dia do mês
Ritmo     = Venda do mês até ontem / DiasPass * DiasMes          -- quanto o mês deve fechar
CobRitmo  = Disp / Ritmo
```

**Exemplo (65118, filial 7, produção, 17/12/2026):** Disp = 11.355, GMês = 1.752 e **Cob = 6,48 m**.
Com 1.524 vendidos em 12 dias úteis de 22, Ritmo ≈ 2.794 e **CobRitmo ≈ 4,06 m**. Os 12 e 22 são
estimativa: o número certo sai da `PCDIASUTEIS`. Lido junto: o produto está vendendo bem acima da média,
e o estoque dura menos do que a média faz parecer.

### Casos de borda

| Caso | Cob (A) | CobRitmo (B) |
|---|---|---|
| Com estoque, sem venda nos 3 meses | "s/giro" | — |
| Sem estoque e sem venda | em branco | em branco |
| Disponível negativo | conta como 0 | conta como 0 |
| Antes do 5º dia útil do mês | normal | "—" |
| Mês sem dias úteis cadastrados na `PCDIASUTEIS` da filial | normal | "—" |
| Venda do mês até ontem = 0, a partir do 5º dia útil | normal | "s/venda no mês" |
| Linha TOTAL do produto | Σ Disp ÷ Σ GMês das filiais | Σ Disp ÷ Σ Ritmo das filiais com ritmo |

A linha TOTAL soma antes de dividir. Não é a média das coberturas: uma filial pequena com 30 meses não
pode puxar o total.

**Cores:** a regra de hoje continua (abaixo de 1 mês = risco de faltar; acima de 3 meses ou "s/giro" =
âmbar). Cada uma das duas contas leva a sua cor.

## Como fica

### Na grade

- **O grupo "Vendas (un.)"** continua com os 4 meses. O título do mês atual passa de "até hoje" para
  **"até ontem"**. Os rótulos pelo calendário agora são exatos, porque o data mart soma pela data da nota.
- **Ganha três colunas no fim do grupo:** **GMês**, **Cob.** e **Cob. ritmo**. Encolhido, o grupo
  continua só com o mês atual.
- **Hover no título de cada coluna (a regra):**
  - Mês: "Venda líquida da filial no mês (venda − devolução), pela data da nota. Mesma fonte da 9815
    (data mart). O mês atual vai até ontem."
  - GMês: "Giro do mês: média da venda líquida dos 3 meses fechados (sem o mês atual)."
  - Cob.: "Cobertura: quantos meses o disponível dura no giro dos 3 meses fechados. Disponível ÷ GMês."
  - Cob. ritmo: "Cobertura no ritmo deste mês: a venda do mês até ontem projetada pelos dias úteis
    (PCDIASUTEIS). Aparece a partir do 5º dia útil."
- **Hover em cada célula (a conta da linha, com os números):**
  - Cob.: "11.355 disponível ÷ 1.752 por mês (Set 876 + Out 1.392 + Nov 2.988, ÷ 3) = 6,5 meses".
  - Cob. ritmo: "1.524 vendidos em 12 de 22 dias úteis → 2.794 no mês. 11.355 ÷ 2.794 = 4,1 meses".
  - Os casos de borda explicam o motivo no hover: "Sem venda nos 3 meses fechados: estoque parado",
    "Só a partir do 5º dia útil (hoje é o 3º)", "Filial sem calendário de dias úteis neste mês".
- O hover segue o padrão da casa: `title` no título e na célula, nos dois temas, sem biblioteca nova.

### No quadro do produto

O bloco do estoque e das vendas ganha as duas coberturas, com o mesmo `info` (ⓘ) e o mesmo texto do
hover da grade.

### No papel (Relatório Pré-Compra)

- Papel não tem hover. ~~A célula **"Cob."** passa a mostrar as duas contas na linha de cima:
  "6,5 m · 4,1 m".~~ **Mudado na execução (Gabriel, 17/12/2026):** "6,5 m · 4,3 m" media 16,4mm e a
  coluna tem 9,8mm. A Cob. (linha 1) fica com a conta dos 3 meses; a do ritmo vai para a linha 2 da
  coluna Res, no lugar do Furo, com o rótulo **Cob.R** ("s/vnd" no papel). Cada uma leva a sua cor. O
  Venc continua na linha de baixo. Ver a divergência nº 19.
- O **GMês** e as vendas dos meses do papel passam a sair do data mart, os mesmos números da grade.
- A explicação fica registrada no [RELATORIO_PRE_COMPRA.md](../../rotinas/simulador-preco/RELATORIO_PRE_COMPRA.md):
  a linha "Cob." ganha a conta B e os casos de borda.

## Abordagens consideradas

| Abordagem | Por que sim / não |
|---|---|
| **1. Data mart da 9815 (escolhida)** | Bate com o `PCMOV` e com a 9815. É a tabela feita para isto, e já soma pela data. Custo: o mês atual vai até ontem. |
| 2. Manter o `PCEST` | Descartada: erra o mês sempre que a virada do Winthor atrasa (setembro −25% no 65118) e não desconta a devolução. |
| 3. `PCMOV` direto | Exato até o minuto, mas é a tabela mais pesada do Winthor. Somar meses dela a cada página da grade põe em risco a regra "a grade do dia a dia não fica mais lenta". |

## Regras que valem

- **A grade do dia a dia não fica mais lenta.**
  - A soma do data mart entra só para os produtos × filiais da página, como já é com o `PCEST`, e só
    para os 4 meses.
  - Antes de entregar, uma query de medição compara o tempo da consulta da grade de um fornecedor
    grande, antes e depois.
  - Uma query entregue ao Gabriel confere se o data mart tem índice por filial + produto + data. Se não
    tiver e a medição piorar, paramos e falamos com o DBA. Não se cria índice por conta própria.
- **Só leitura.** Nenhuma escrita, nenhuma tabela nova.
- **As mesmas contas na grade, no quadro e no papel.** Uma função pura por conta no front, testada, usada
  pelos três.
- **Bifurcação de bases:** se a base Minas Rural não tiver o data mart ou a `PCDIASUTEIS` igual, a
  diferença é configuração (`appsettings.json` → `Bases`), nunca `if` no código. A conferir antes de
  ligar lá.

## O que fica registrado

- **`DIVERGENCIAS.md` nº 16** é reescrita. A venda passa a ser igual à da 9815 (data mart, líquida),
  com duas diferenças medidas e explicadas:
  - sem o filtro de comprador (D6);
  - o disponível desconta o bloqueado, e a 9815 desconta o indenizado (D4).
  - A medição da sp74 e a causa (a virada do mês do `PCEST`) ficam no texto.
- **`RELATORIO_PRE_COMPRA.md`:** as colunas de venda, GMês e Cob. com a fonte nova e a conta B.
- **`SCHEMA_BANCO.md`:** a `TAB_GER_DM_FAT_PROD` e a `PCDIASUTEIS` entram como leitura na consulta da
  grade e na do relatório.
- **sp74:** os resultados de homologação e produção já estão no cabeçalho.

## Testes e conferência

- **Funções puras** (front), com os números do 65118/7 de produção:
  - `cobertura(11355, 1752)` ≈ 6,48;
  - `ritmoDoMes(1524, 12, 22)` ≈ 2.794;
  - `coberturaNoRitmo` ≈ 4,06;
  - os casos de borda da tabela acima: o 5º dia útil, o mês sem calendário, "s/giro", a soma da linha
    TOTAL antes de dividir.
- **Guarda do SQL:**
  - a venda vem da `TAB_GER_DM_FAT_PROD` com `CONDVENDA IN (1,3,5,6,8)` e `qde − qde_dev`;
  - a grade não lê mais `QTVENDMES` do `PCEST`;
  - os dias úteis vêm da `PCDIASUTEIS` com `NVL(DIAVENDAS, DIAFINANCEIRO) = 'S'`.
- **Conferência com o Gabriel, em produção:**
  - uma query nova devolve, para o 65118/7, os 4 meses, o GMês, os dias úteis e as duas coberturas
    calculadas no banco;
  - a tela tem de mostrar os mesmos números: Set 876 · Out 1.392 · Nov 2.988 · Dez até ontem; 6,5 m e
    a cobertura no ritmo.
- **Medição de tempo** da consulta da grade, antes e depois (ver Regras).

## Fora do escopo

- **O resumo do fornecedor no Relatório Pré-Compra** (TOTAL FORNECEDOR e os quadros de faturamento,
  verbas/estoque, estoque e impostos): spec própria, a seguir. Usa a mesma fonte de vendas desta.
- **"Cobertura com pedidos"**, (Disp + pendente + trânsito) ÷ GMês: avaliada e deixada de fora. O papel
  já mostra P.Pend e Tr: na mesma linha.
- **Mudar a classe ABC ou a sugestão de compra:** continuam como estão.

## O que fica para quem constrói

- Onde somar o data mart na consulta da grade: junção agregada ou subconsulta por página, o que medir
  melhor.
- O nome exato das funções e o desenho das três colunas novas dentro do grupo Vendas, seguindo o padrão
  de cores e de recolher do grupo.
