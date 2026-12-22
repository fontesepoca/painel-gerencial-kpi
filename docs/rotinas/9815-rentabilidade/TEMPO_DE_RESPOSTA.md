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
| R01 | rca | 51.1 | 12.9 | 64.0 |  |  |
| R02 | rca | 30.2 | 8.9 | 39.1 |  |  |
| R03 | rca | 34.8 | 9.0 | 43.8 |  |  |
| R04 | rca | — | — | — |  |  |
| R05 | rca | 6.8 | 9.6 | 16.4 |  |  |
| R06 | filial + rca | 86.4 | 12.7 | 99.1 |  |  |
| R07 | rca | 69.9 | 9.4 | 79.3 |  |  |
| R08 | rca | 95.2 | 12.1 | 107.3 |  |  |
| R09 | rca | 93.9 | 9.2 | 103.1 |  |  |
| R10 | rca | 85.6 | 10.6 | 96.3 |  |  |
| R11 | rca | 9.0 | 12.3 | 21.3 |  |  |
| R12 | rca | 18.2 | 12.9 | 31.1 |  |  |
| R13 | rca | 82.5 | 8.8 | 91.3 |  |  |
| R14 | rca | 84.4 | 13.9 | 98.3 |  |  |
| R15 | rca | 14.2 | 10.1 | 24.3 |  |  |
| R16 | rca | 104.9 | 11.6 | 116.4 |  |  |
| R18 | rca | 43.8 | 5.0 | 48.9 |  |  |
| R19 | filial | 121.8 | 17.5 | 139.3 |  |  |
| R20 | clienteprinc | 71.3 | 8.0 | 79.2 |  |  |
| R21 | cliente + cnpj + categoriacliente | 73.6 | 11.2 | 84.7 |  |  |
| R22 | produto | 86.9 | 10.9 | 97.9 |  |  |
| R23 | departamento | 172.3 | 18.4 | 190.7 |  |  |
| R24 | secao | 105.1 | 7.0 | 112.1 |  |  |
| R25 | categoria + subcategoria | 168.9 | 18.2 | 187.1 |  |  |
| R26 | fornecprinc | 101.3 | 11.8 | 113.1 |  |  |
| R27 | fornecprinc | 102.4 | 10.5 | 112.9 |  |  |
| R28 | fornecedor | 100.7 | 9.5 | 110.2 |  |  |
| R29 | comprador | 99.4 | 11.3 | 110.8 |  |  |
| R30 | uf | 94.4 | 10.0 | 104.4 |  |  |
| R31 | regiao | 82.5 | 11.5 | 93.9 |  |  |
| R32 | praca | 76.6 | 10.3 | 86.9 |  |  |
| R33 | rota | 88.7 | 8.8 | 97.5 |  |  |
| R34 | cidade + bairro | 91.4 | 8.4 | 99.8 |  |  |
| R35 | gg + ga | 81.3 | 9.6 | 91.0 |  |  |
| R36a | data | 94.0 | 11.5 | 105.5 |  |  |
| R36b | diasemana | 88.2 | 10.3 | 98.4 |  |  |
| R37a | pedido | 21.6 | 4.1 | 25.7 |  |  |
| R37b | nf | 24.5 | 3.8 | 28.3 |  |  |
| R38 | motivo | 87.2 | 14.4 | 101.6 |  |  |
| R39a | cobranca | 105.9 | 22.5 | 128.5 |  |  |
| R39b | plano | 82.6 | 10.5 | 93.1 |  |  |
| R39c | origem | 112.2 | 9.4 | 121.5 |  |  |
| R39d | tipovenda | 90.9 | 15.4 | 106.3 |  |  |
| R40a | cfop | 94.2 | 9.7 | 103.8 |  |  |
| R40b | icms | 82.3 | 11.8 | 94.1 |  |  |
| R40c | tributacao | 86.0 | 9.2 | 95.2 |  |  |
| R41 | filial + rca | 85.5 | 11.9 | 97.5 |  |  |
| R42 | departamento + secao + produto | 94.7 | 13.0 | 107.7 |  |  |
| R43 | cfop | — | 21.7 | — |  |  |
| R44 | produto | 30.5 | 18.0 | 48.5 |  |  |
| R45 | rca | 51.3 | 12.9 | 64.2 |  |  |
| R46 | rca | 43.8 | 9.9 | 53.8 |  |  |
| R55 | produto | 114.4 | 10.1 | 124.5 |  |  |
| R58 | produto | 307.6 | 33.1 | 340.7 |  |  |
