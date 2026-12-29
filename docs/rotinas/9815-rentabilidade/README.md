# 9815 — GERENCIAL / Rentabilidade

A aba **2-Vendas › 2.3-Rentabilidade** da 9815: receita, desconto, devolução, CMV, lucro bruto e
markup abertos por até 37 dimensões (RCA, cliente, produto, fornecedor, região…), em modo linear
ou comparativo, com curva ABC.

Segue o molde da [9815 — DRE](../9815-dre-gerencial/README.md): **levantamento antes de código**,
e o critério de aceite é o mesmo — bater com a rotina Delphi, inclusive nos pontos que parecem
defeito, salvo divergência aprovada.

| Documento | O que é |
|---|---|
| [LEVANTAMENTO_FONTE.md](LEVANTAMENTO_FONTE.md) | as regras lidas no `UBase.pas`, com linha — **rascunho, a confirmar por medição** |
| [ROTEIRO_DE_CENARIOS.md](ROTEIRO_DE_CENARIOS.md) | os cenários a rodar na rotina, o protocolo de coleta e o que cada um prova |
| [DIVERGENCIAS.md](DIVERGENCIAS.md) | o que a web faz diferente da rotina, com a medida e a decisão |
| [ESPECIFICACAO.md](ESPECIFICACAO.md) | o desenho da web, fatia a fatia — a 1 é a apuração linear |
| [ESPECIFICACAO_COMPARATIVO.md](ESPECIFICACAO_COMPARATIVO.md) | o desenho do comparativo de períodos, sobre a linear |
| [ESPECIFICACAO_COLUNAS_CALCULADAS.md](ESPECIFICACAO_COLUNAS_CALCULADAS.md) | o desenho das colunas calculadas ("Col Calculada"), aprovado em 28/12/2026 |
| [ESPECIFICACAO_MUITAS_LINHAS.md](ESPECIFICACAO_MUITAS_LINHAS.md) | o desenho dos resultados com mais de 100.000 linhas e da consulta em partes, aprovado em 29/12/2026 |
| [MEDICOES.md](MEDICOES.md) | o que cada cenário rodado provou, com números |
| [PLANO_FATIA_1.md](PLANO_FATIA_1.md) | o plano de implementação da fatia 1 — registro histórico |
| [PLANO_COMPARATIVO.md](PLANO_COMPARATIVO.md) | o plano de implementação do comparativo de períodos |
| [PLANO_COLUNAS_CALCULADAS.md](PLANO_COLUNAS_CALCULADAS.md) | o plano de implementação das colunas calculadas |
| [PLANO_MUITAS_LINHAS.md](PLANO_MUITAS_LINHAS.md) | o plano de implementação da primeira entrega das muitas linhas |
| [TEMPO_DE_RESPOSTA.md](TEMPO_DE_RESPOSTA.md) | o tempo de cada cenário na 9815 e na web, e os ganhos ligados |
| `referencia-oficial/` | prints, exportações e logs do monitor, um diretório por cenário |

## Estado

| Fase | Situação |
|---|---|
| Leitura do fonte | ✅ 16/12/2026 |
| Reconhecimento da tela (R00) | ✅ 17/12/2026 |
| Cenários R01–R63 | em andamento — R01 a R16, R18 a R26 e R28 a R58 ✅ · R59 ✅ (Minas Rural, sem monitor: a web bate com a exportação em 23/12/2026) · R60 a R62 ✅ (Minas Rural: estoque e seção 1401, também batem) · R63 ✅ (colunas criadas na web, apuradas na 9815) · R27 ➖ (Exclusivo sem cadastro na Época) · R17 ❌ (a rotina dá erro; OFF fora da web — DIVERGENCIAS §1) — 28/12/2026 |
| Especificação da fatia 1 (linear) | ✅ [ESPECIFICACAO.md](ESPECIFICACAO.md) — 21/12/2026 |
| Plano da fatia 1 | ✅ [PLANO_FATIA_1.md](PLANO_FATIA_1.md) executado; os ganhos de tempo foram ligados em 23/12/2026. A consulta enxuta foi retirada em 22/12/2026 |
| Implementação da fatia 1 | ✅ API e tela. Na Época, em 29/12/2026, 38 cenários batem, R11 e R18 saem como esperado e 12 divergem só por dados que mudaram depois das exportações ([o que mudou em cada um](MEDICOES.md#a-conferência-da-api-com-as-exportações-rt14)). No Minas Rural os quatro cenários batem (R59 a R62) |
| Comparativo de períodos | implementado na API e na tela, pelo [PLANO_COMPARATIVO.md](PLANO_COMPARATIVO.md). **Conferido com o banco em 29/12/2026**, na Época, pelo [rt27](validacao/rt27_comparativo_contra_linear_e_9815.mjs): novembro × outubro por RCA e por Produto, cada período igual à linear dele; e, contra a 9815, os dois meses do R51 e o 3º trimestre do R53. **Falta** o [rt24](validacao/rt24_sequencia_ou_junto.mjs), que decide se os dois períodos rodam juntos: hoje a comparação leva [de 3 a 4 minutos](TEMPO_DE_RESPOSTA.md#a-comparação-de-dois-períodos-29122026) |
| CBS e IBS | descontados da Receita Líquida e do Lucro Bruto, ao lado do ST, e **ligados nas duas bases** (`Bases:<Id>:Regras:DescontaCbsIbs`), a pedido do Gabriel em 28/12/2026 ([DIVERGENCIAS nº 10](DIVERGENCIAS.md#10-cbs-e-ibs-descontados-da-receita-líquida)). **Conferidos com o banco no mesmo dia** pelo [rt33](validacao/rt33_cbs_e_ibs_contra_9815.mjs): sem os dois, os 275 RCAs do R01 são os da 9815. No Minas Rural o rt33 também bateu, em 29/12/2026 (R59, 19 RCAs), e a regra foi ligada lá no mesmo dia. Na análise por Venda saem zerados, com aviso, porque os pedidos não os têm |
| Resultados com muitas linhas | [especificação](ESPECIFICACAO_MUITAS_LINHAS.md) aprovada em 29/12/2026. São duas entregas: primeiro o fim do limite de linhas, depois a consulta em partes. Entre as duas entra o filtro pelo título da coluna, que é uma feature à parte. Medida, a consulta dividida em partes, com os itens lidos pela data, deu os mesmos valores: um mês a frio em 14,8 s, contra 122,8 s; um filtro por produto em 12,5 s, contra 98,0 s; e 478.886 linhas entregues pelo banco em 12,8 s ([rt34](validacao/rt34_consulta_em_partes.sql), [rt35](validacao/rt35_item_pela_data.sql) e [rt36](validacao/rt36_quando_ler_pela_data.sql), 29/12/2026, em [TEMPO_DE_RESPOSTA.md](TEMPO_DE_RESPOSTA.md)). **A primeira entrega está implementada** na API e na tela, pelo [PLANO_MUITAS_LINHAS.md](PLANO_MUITAS_LINHAS.md): o limite de linhas não existe mais. **Conferida com o banco em 29/12/2026**: o [rt14](MEDICOES.md#a-conferência-da-api-com-as-exportações-rt14) e o rt27, este com tudo igual, e 268.352 linhas entregues pela API numa apuração só. **Falta** ver um resultado desse tamanho inteiro na tela e aberto no Excel |
| Colunas calculadas | [especificação](ESPECIFICACAO_COLUNAS_CALCULADAS.md) aprovada em 28/12/2026; implementadas na API e na tela, pelo [PLANO_COLUNAS_CALCULADAS.md](PLANO_COLUNAS_CALCULADAS.md), e **desligadas nas duas bases** (`Bases:<Id>:ColunasCalculadas`). **Conferidas com o banco em 28/12/2026**, na Época: os números ([rt30](validacao/rt30_contagem_contra_9815.mjs)), a gravação pela API ([rt31](validacao/rt31_gravar_coluna.mjs)) e as colunas criadas na web apurando na 9815, com Clientes e Mix iguais nos 275 RCAs ([R63](MEDICOES.md#r63--as-colunas-calculadas-criadas-na-web-lidas-pela-9815)). **Falta** repetir a medida de tempo das contagens, que [não ficou conclusiva](TEMPO_DE_RESPOSTA.md#as-contagens-das-colunas-calculadas-28122026) |
