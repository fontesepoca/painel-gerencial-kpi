# 9815 — Rentabilidade · Tempo de resposta

O tempo que cada cenário leva na rotina Delphi e na web, lado a lado: a medida que a etapa enxuta
(tarefas 15–18) tem de melhorar. Os números da 9815 saem dos monitores de `referencia-oficial/`; os da web, do
`rt14`.

> **Gerado.** Não edite à mão: o `rt14_numeros_contra_9815.mjs --tempos-9815` regera a página a partir dos monitores e de
> `validacao/tempos/fiel.tsv` e `validacao/tempos/enxuta.tsv`. Rode-o de novo depois de cada rodada.

## Como cada coluna foi medida

| Coluna | De onde vem |
|---|---|
| **9815 · principal** | o `Elapsed time` da consulta principal (`select '' as Rank …`) no monitor de SQL da rotina |
| **9815 · %Desp** | o `Elapsed time` da consulta do percentual de despesas (`SELECT decode(Sum(NVL(VLVENDA,0) …`), que a 9815 roda **antes**, em série |
| **9815 · total** | principal + %Desp: o que o usuário esperou na tela, fora o desenho da grade |
| **Web fiel** | `validacao/tempos/fiel.tsv`: do envio do POST ao pacote `resultado`, com a consulta fiel à 9815 (tarefa 14). Em branco até a rodada ser feita |
| **Web enxuta** | `validacao/tempos/enxuta.tsv`, a mesma medida com a consulta enxuta (tarefa 18). Em branco até a tarefa 18 |

Tudo em segundos, com uma casa.

## O que ler com cuidado

- A 9815 foi cronometrada **uma vez por cenário**, em dezembro de 2026, com o Oracle de produção em uso: há ruído de carga e
  de cache. O R01, por exemplo, foi apurado duas vezes (97,0 s e 51,1 s com o **mesmo** SQL); vale a **última** apuração do monitor.
- O Elapsed do monitor é o da consulta no Oracle; **não inclui** o desenho da grade nem a exportação. O tempo da web inclui o
  trânsito pela API (e o cálculo do rodapé), mas não o desenho no navegador.
- Nas apurações em série (R36, R37, R39, R40), cada letra é uma apuração própria, na ordem do monitor.
- **Sem tempo da principal na 9815:** R04, R43. O R04 não tem monitor (o arquivo saiu da pasta antes de ser arquivado, ver MEDICOES.md) e o R43 teve a consulta principal recusada pela rotina (`R43_print_erro.png`); onde o monitor traz só o %Desp, ele fica na coluna dele. A coluna fica com "—".


## Cenário a cenário

| Cenário | Agrupamento | 9815 · principal (s) | 9815 · %Desp (s) | 9815 · total (s) | Web fiel (s) | Web enxuta (s) |
|---|---|---:|---:|---:|---:|---:|
| R01 | rca | 51.1 | 12.9 | 64.0 | 88.2 |  |
| R02 | rca | 30.2 | 8.9 | 39.1 | 36.3 |  |
| R03 | rca | 34.8 | 9.0 | 43.8 | 18.2 |  |
| R04 | rca | — | — | — | 11.8 |  |
| R05 | rca | 6.8 | 9.6 | 16.4 | 7.6 |  |
| R06 | filial + rca | 86.4 | 12.7 | 99.1 | 56.4 |  |
| R07 | rca | 69.9 | 9.4 | 79.3 | 10.9 |  |
| R08 | rca | 95.2 | 12.1 | 107.3 | 13.7 |  |
| R09 | rca | 93.9 | 9.2 | 103.1 | 19.3 |  |
| R10 | rca | 85.6 | 10.6 | 96.3 | 14.1 |  |
| R11 | rca | 9.0 | 12.3 | 21.3 | 14.1 |  |
| R12 | rca | 18.2 | 12.9 | 31.1 | 15.7 |  |
| R13 | rca | 82.5 | 8.8 | 91.3 | 24.6 |  |
| R14 | rca | 84.4 | 13.9 | 98.3 | 19.7 |  |
| R15 | rca | 14.2 | 10.1 | 24.3 | 14.4 |  |
| R16 | rca | 104.9 | 11.6 | 116.4 | 23.2 |  |
| R18 | rca | 43.8 | 5.0 | 48.9 | 43.6 |  |
| R19 | filial | 121.8 | 17.5 | 139.3 | 42.7 |  |
| R20 | clienteprinc | 71.3 | 8.0 | 79.2 | 21.1 |  |
| R21 | cliente + cnpj + categoriacliente | 73.6 | 11.2 | 84.7 | 21.6 |  |
| R22 | produto | 86.9 | 10.9 | 97.9 | 29.5 |  |
| R23 | departamento | 172.3 | 18.4 | 190.7 | 19.6 |  |
| R24 | secao | 105.1 | 7.0 | 112.1 | 20.6 |  |
| R25 | categoria + subcategoria | 168.9 | 18.2 | 187.1 | 22.2 |  |
| R26 | fornecprinc | 101.3 | 11.8 | 113.1 | 22.9 |  |
| R27 | fornecprinc | 102.4 | 10.5 | 112.9 | 12.0 |  |
| R28 | fornecedor | 100.7 | 9.5 | 110.2 | 21.2 |  |
| R29 | comprador | 99.4 | 11.3 | 110.8 | 22.1 |  |
| R30 | uf | 94.4 | 10.0 | 104.4 | 18.9 |  |
| R31 | regiao | 82.5 | 11.5 | 93.9 | 19.5 |  |
| R32 | praca | 76.6 | 10.3 | 86.9 | 19.3 |  |
| R33 | rota | 88.7 | 8.8 | 97.5 | 19.0 |  |
| R34 | cidade + bairro | 91.4 | 8.4 | 99.8 | 18.5 |  |
| R35 | gg + ga | 81.3 | 9.6 | 91.0 | 17.5 |  |
| R36a | data | 94.0 | 11.5 | 105.5 | 17.5 |  |
| R36b | diasemana | 88.2 | 10.3 | 98.4 | 17.8 |  |
| R37a | pedido | 21.6 | 4.1 | 25.7 | 11.7 |  |
| R37b | nf | 24.5 | 3.8 | 28.3 | 11.5 |  |
| R38 | motivo | 87.2 | 14.4 | 101.6 | 17.7 |  |
| R39a | cobranca | 105.9 | 22.5 | 128.5 | 18.9 |  |
| R39b | plano | 82.6 | 10.5 | 93.1 | 19.3 |  |
| R39c | origem | 112.2 | 9.4 | 121.5 | 26.3 |  |
| R39d | tipovenda | 90.9 | 15.4 | 106.3 | 19.1 |  |
| R40a | cfop | 94.2 | 9.7 | 103.8 | 21.5 |  |
| R40b | icms | 82.3 | 11.8 | 94.1 | 19.7 |  |
| R40c | tributacao | 86.0 | 9.2 | 95.2 | 19.4 |  |
| R41 | filial + rca | 85.5 | 11.9 | 97.5 | 21.6 |  |
| R42 | departamento + secao + produto | 94.7 | 13.0 | 107.7 | 30.3 |  |
| R43 | cfop | — | 21.7 | — |  |  |
| R44 | produto | 30.5 | 18.0 | 48.5 | 14.5 |  |
| R45 | rca | 51.3 | 12.9 | 64.2 | 18.7 |  |
| R46 | rca | 43.8 | 9.9 | 53.8 | 47.1 |  |
| R55 | produto | 114.4 | 10.1 | 124.5 | 22.2 |  |
| R58 | produto | 307.6 | 33.1 | 340.7 |  |  |

## Onde vai o tempo (tarefa 15)

Medição dentro do banco, com [`validacao/rt15_tempo_de_cada_bloco.sql`](validacao/rt15_tempo_de_cada_bloco.sql):
duas passadas, em 22/12/2026: R01 (filial 7, um mês, por RCA), 15:31 e 15:57; R58 (8 filiais, três meses, por produto), 15:36
e 16:01.

> **Atenção:** esta seção é escrita à mão, e o `rt14 … --tempos-9815` regera a página inteira **sem ela**. Antes de
> rodá-lo de novo, guarde a seção e recoloque-a depois.

Tempos em segundos. "—" é o que não existe: o R01 não tem ramo de estoque.

| # | Consulta | R01 · 1ª | R01 · 2ª | R58 · 1ª | R58 · 2ª |
|---|---|---:|---:|---:|---:|
| 1 | só o ramo de devolução | 5.2 | 4.2 | 15.6 | 14.8 |
| 2 | só o ramo de faturamento | 92.4 | 57.5 | 486.4 | 448.9 |
| 3 | só o ramo de estoque | — | — | 9.8 | 10.9 |
| 4 | o %Desp | 9.8 | 12.3 | 28.1 | 34.8 |
| 5 | o faturamento enxuto à mão | 42.7 | 33.9 | 247.5 | 250.9 |
| 6 | o 2 com `/*+ PARALLEL(4) */` | 39.8 | 38.6 | 97.0 | 120.3 |
| 2c | *referência do 5:* o 2 somando só o que o `group by` consome | 71.4 | 56.8 | 288.0 | 264.8 |

### Decisão

Pela **2ª passada**. O paralelo se mede contra o 2: `(2 − 6) / 2`. A enxuta se mede contra o **2c**: `(2c − 5) / 2c`, porque
o 2 é obrigado a fazer todas as junções e pode estar mais lento que a consulta real (Ruling do controlador sobre o
brief). Na 2ª passada, o 6 pode ler do disco sem o cache, o que tende a desfavorecê-lo. O total do %Desp é a soma
1 + 2 + 3 + 4 do mesmo cenário.

| Se | Então | R01 | R58 | Decisão |
|---|---|---:|---:|---|
| o %Desp (4) passa de 10% do total | a tarefa 16 roda o %Desp em paralelo com a principal | 16,6% | 6,8% | **sim**, pelo R01 |
| o paralelo (6) ganha mais de 30% sobre o 2 | a tarefa 16 liga o hint no bloco dominante | 32,9%, e −30,9% na rt15b | 73,2% | **sim, a partir de dois meses** |
| o enxuto (5) ganha mais de 20% sobre o **2c** | a tarefa 17 segue | 40,2%, e 2,4% com o paralelo | 5,2% | **não**, decisão do Gabriel em 22/12/2026 |
| nenhum ganha | **parar e mostrar os números ao Gabriel** antes de seguir para a tela | — | — | não é o caso |

Os limiares são o ponto de partida: outro corte escolhido pelo Gabriel vale, e entra no ledger como Ruling.

**A soma que mudou no meio: resolvido.** Na 2ª passada do R01, a soma do 6 saiu 85.056,00 acima da do 2 (1501689473,2 contra
1501604417,2), com as mesmas 276.611 linhas. Foi a base, alterada durante a medição, e não o paralelo:

- No R58, o próprio 2, **sem** paralelo, mudou de uma passada para a outra: 7733499428,94 às 15:36 e 7733729284,94 às 16:01,
  229.856,00 a mais, com as mesmas 1.438.321 linhas. A alteração entrou entre as duas.
- Nas outras três comparações (R01 1ª, R58 1ª e 2ª), o 6 é igual ao 2.
- No R58, o 2c não mudou depois da alteração: ela está numa coluna que a consulta real dele não usa.
- Na [`rt15b`](validacao/rt15b_paralelo_mesma_foto.sql), 16:21, com as duas consultas na mesma foto do banco (`READ ONLY`), o 2
  e o 6 são **iguais nas 89 colunas**, e o total dos dois é o novo, 1501689473,19.

| rt15b, R01, nesta ordem | Tempo (s) |
|---|---:|
| 6 — o faturamento com `PARALLEL(4)` | 31.0 |
| 2 — o faturamento sem hint | 23.7 |
| 7 — o faturamento **enxuto** com `PARALLEL(4)` | 30.2 |

O que ela muda na leitura:

- **O paralelo só compensa em recorte grande.** No R01, o 6 leva sempre de 31 a 40 s, e o 2 vai de 92 s, com o banco frio, a 24 s,
  com os dados em memória. Num mês e numa filial, o hint ajuda a primeira consulta e atrasa as seguintes. No R58, ele ganha nas
  duas passadas (80,1% e 73,2%). O corte é por **meses** porque a filial 7 sozinha tem 276 mil das linhas de um mês, e as oito
  juntas, em três meses, 1,4 milhão: é o período que faz a consulta crescer. Entre um e três meses **não foi medido**.
- **A enxuta não acrescenta nada ao paralelo** no R01 (30,2 s contra 31,0 s), e no R58 ganha 5,2% sem ele. Os 40% do R01 sem o
  paralelo são menores que a variação do próprio 2 entre as rodadas (92, 57 e 24 s).
- A diferença de ordem conta: aqui o 6 foi o primeiro e o 2 pegou os dados já lidos; na rt15 era o contrário.

O que conferir na saída da rt15, se ela for rodada de novo:

- `linhas=` e `soma=` de 6 iguais aos de 2, e os de 5 iguais aos de 2c. Se 5 e 2c diferirem, alguma junção podada muda
  o resultado, e o ganho do 5 não vale.
- Se o 5 ganhar sobre o 2 mas não sobre o 2c, o Oracle já faz a poda sozinho na consulta real, e a enxuta não traz o
  ganho que o 2 sugere.
