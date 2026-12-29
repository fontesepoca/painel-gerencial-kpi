# 9815 — Rentabilidade · Tempo de resposta

O tempo que cada cenário leva na rotina Delphi e na web, lado a lado: a medida que a etapa dos ganhos de tempo
(tarefas 15–18) tem de melhorar. Os números da 9815 saem dos monitores de `referencia-oficial/`; os da web, do
`rt14`.

> **Gerado até o fim da tabela.** Não edite essa parte à mão: o `rt14_numeros_contra_9815.mjs --tempos-9815` a regera a partir
> dos monitores e de `validacao/tempos/fiel.tsv` e `validacao/tempos/final.tsv`. Rode-o de novo depois de cada rodada.
> De "Onde vai o tempo" em diante o texto é escrito à mão, e o gerador o mantém.

## Como cada coluna foi medida

| Coluna | De onde vem |
|---|---|
| **9815 · principal** | o `Elapsed time` da consulta principal (`select '' as Rank …`) no monitor de SQL da rotina |
| **9815 · %Desp** | o `Elapsed time` da consulta do percentual de despesas (`SELECT decode(Sum(NVL(VLVENDA,0) …`), que a 9815 roda **antes**, em série |
| **9815 · total** | principal + %Desp: o que o usuário esperou na tela, fora o desenho da grade |
| **Web fiel** | `validacao/tempos/fiel.tsv`: do envio do POST ao fim da resposta, com a consulta fiel à 9815 (tarefa 14). Em branco até a rodada ser feita |
| **Web final** | `validacao/tempos/final.tsv`, a mesma medida com a configuração final (`rt14 --rotulo final`, tarefa 18). Em branco até a rodada ser feita. **Ela não exercita o hint:** com o limiar em 3, só o R58 tem três meses, e o login do Gabriel o recusa (403, filial 24); a coluna mede o efeito do %Desp em paralelo, mais o ruído, e a prova do hint em três meses é a rt16c |
| **Ganho (s) · Ganho (%)** | Web fiel − Web final, em segundos e em % da Web fiel. Negativo é mais lento. Em branco se faltar um dos dois |

Tudo em segundos, com uma casa.

## O que ler com cuidado

- A 9815 foi cronometrada **uma vez por cenário**, em dezembro de 2026, com o Oracle de produção em uso: há ruído de carga e
  de cache. O R01, por exemplo, foi apurado duas vezes (97,0 s e 51,1 s com o **mesmo** SQL); vale a **última** apuração do monitor.
- O Elapsed do monitor é o da consulta no Oracle; **não inclui** o desenho da grade nem a exportação. O tempo da web inclui o
  trânsito pela API (e o cálculo do rodapé), mas não o desenho no navegador.
- Nas apurações em série (R36, R37, R39, R40), cada letra é uma apuração própria, na ordem do monitor.
- **Sem tempo da principal na 9815:** R04, R43. O R04 não tem monitor (o arquivo saiu da pasta antes de ser arquivado, ver MEDICOES.md) e o R43 teve a consulta principal recusada pela rotina (`R43_print_erro.png`); onde o monitor traz só o %Desp, ele fica na coluna dele. A coluna fica com "—".


## Cenário a cenário

| Cenário | Agrupamento | 9815 · principal (s) | 9815 · %Desp (s) | 9815 · total (s) | Web fiel (s) | Web final (s) | Ganho (s) | Ganho (%) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| R01 | rca | 51.1 | 12.9 | 64.0 | 88.2 | 68.2 | 20.0 | 22.7% |
| R02 | rca | 30.2 | 8.9 | 39.1 | 36.3 | 28.8 | 7.5 | 20.7% |
| R03 | rca | 34.8 | 9.0 | 43.8 | 18.2 | 11.3 | 6.9 | 37.9% |
| R04 | rca | — | — | — | 11.8 | 6.5 | 5.3 | 44.9% |
| R05 | rca | 6.8 | 9.6 | 16.4 | 7.6 | 5.1 | 2.5 | 32.9% |
| R06 | filial + rca | 86.4 | 12.7 | 99.1 | 56.4 | 49.8 | 6.6 | 11.7% |
| R07 | rca | 69.9 | 9.4 | 79.3 | 10.9 | 20.9 | -10.0 | -91.7% |
| R08 | rca | 95.2 | 12.1 | 107.3 | 13.7 | 10.9 | 2.8 | 20.4% |
| R09 | rca | 93.9 | 9.2 | 103.1 | 19.3 | 14.0 | 5.3 | 27.5% |
| R10 | rca | 85.6 | 10.6 | 96.3 | 14.1 | 9.7 | 4.4 | 31.2% |
| R11 | rca | 9.0 | 12.3 | 21.3 | 14.1 | 8.9 | 5.2 | 36.9% |
| R12 | rca | 18.2 | 12.9 | 31.1 | 15.7 | 9.7 | 6.0 | 38.2% |
| R13 | rca | 82.5 | 8.8 | 91.3 | 24.6 | 14.6 | 10.0 | 40.7% |
| R14 | rca | 84.4 | 13.9 | 98.3 | 19.7 | 16.7 | 3.0 | 15.2% |
| R15 | rca | 14.2 | 10.1 | 24.3 | 14.4 | 8.0 | 6.4 | 44.4% |
| R16 | rca | 104.9 | 11.6 | 116.4 | 23.2 | 15.1 | 8.1 | 34.9% |
| R18 | rca | 43.8 | 5.0 | 48.9 | 43.6 | 50.9 | -7.3 | -16.7% |
| R19 | filial | 121.8 | 17.5 | 139.3 | 42.7 | 35.1 | 7.6 | 17.8% |
| R20 | clienteprinc | 71.3 | 8.0 | 79.2 | 21.1 | 20.5 | 0.6 | 2.8% |
| R21 | cliente + cnpj + categoriacliente | 73.6 | 11.2 | 84.7 | 21.6 | 18.0 | 3.6 | 16.7% |
| R22 | produto | 86.9 | 10.9 | 97.9 | 29.5 | 31.7 | -2.2 | -7.5% |
| R23 | departamento | 172.3 | 18.4 | 190.7 | 19.6 | 17.5 | 2.1 | 10.7% |
| R24 | secao | 105.1 | 7.0 | 112.1 | 20.6 | 17.8 | 2.8 | 13.6% |
| R25 | categoria + subcategoria | 168.9 | 18.2 | 187.1 | 22.2 | 19.8 | 2.4 | 10.8% |
| R26 | fornecprinc | 101.3 | 11.8 | 113.1 | 22.9 | 21.8 | 1.1 | 4.8% |
| R27 | fornecprinc | 102.4 | 10.5 | 112.9 | 12.0 | 10.4 | 1.6 | 13.3% |
| R28 | fornecedor | 100.7 | 9.5 | 110.2 | 21.2 | 25.9 | -4.7 | -22.2% |
| R29 | comprador | 99.4 | 11.3 | 110.8 | 22.1 | 22.7 | -0.6 | -2.7% |
| R30 | uf | 94.4 | 10.0 | 104.4 | 18.9 | 18.1 | 0.8 | 4.2% |
| R31 | regiao | 82.5 | 11.5 | 93.9 | 19.5 | 20.1 | -0.6 | -3.1% |
| R32 | praca | 76.6 | 10.3 | 86.9 | 19.3 | 20.1 | -0.8 | -4.1% |
| R33 | rota | 88.7 | 8.8 | 97.5 | 19.0 | 19.4 | -0.4 | -2.1% |
| R34 | cidade + bairro | 91.4 | 8.4 | 99.8 | 18.5 | 21.3 | -2.8 | -15.1% |
| R35 | gg + ga | 81.3 | 9.6 | 91.0 | 17.5 | 20.9 | -3.4 | -19.4% |
| R36a | data | 94.0 | 11.5 | 105.5 | 17.5 | 20.8 | -3.3 | -18.9% |
| R36b | diasemana | 88.2 | 10.3 | 98.4 | 17.8 | 21.2 | -3.4 | -19.1% |
| R37a | pedido | 21.6 | 4.1 | 25.7 | 11.7 | 12.9 | -1.2 | -10.3% |
| R37b | nf | 24.5 | 3.8 | 28.3 | 11.5 | 13.7 | -2.2 | -19.1% |
| R38 | motivo | 87.2 | 14.4 | 101.6 | 17.7 | 20.3 | -2.6 | -14.7% |
| R39a | cobranca | 105.9 | 22.5 | 128.5 | 18.9 | 17.8 | 1.1 | 5.8% |
| R39b | plano | 82.6 | 10.5 | 93.1 | 19.3 | 16.7 | 2.6 | 13.5% |
| R39c | origem | 112.2 | 9.4 | 121.5 | 26.3 | 25.7 | 0.6 | 2.3% |
| R39d | tipovenda | 90.9 | 15.4 | 106.3 | 19.1 | 18.1 | 1.0 | 5.2% |
| R40a | cfop | 94.2 | 9.7 | 103.8 | 21.5 | 17.0 | 4.5 | 20.9% |
| R40b | icms | 82.3 | 11.8 | 94.1 | 19.7 | 16.2 | 3.5 | 17.8% |
| R40c | tributacao | 86.0 | 9.2 | 95.2 | 19.4 | 18.9 | 0.5 | 2.6% |
| R41 | filial + rca | 85.5 | 11.9 | 97.5 | 21.6 | 19.2 | 2.4 | 11.1% |
| R42 | departamento + secao + produto | 94.7 | 13.0 | 107.7 | 30.3 | 39.3 | -9.0 | -29.7% |
| R43 | cfop | — | 21.7 | — |  |  |  |  |
| R44 | produto | 30.5 | 18.0 | 48.5 | 14.5 | 11.4 | 3.1 | 21.4% |
| R45 | rca | 51.3 | 12.9 | 64.2 | 18.7 | 16.3 | 2.4 | 12.8% |
| R46 | rca | 43.8 | 9.9 | 53.8 | 47.1 | 40.0 | 7.1 | 15.1% |
| R55 | produto | 114.4 | 10.1 | 124.5 | 22.2 | 49.2 | -27.0 | -121.6% |
| R58 | produto | 307.6 | 33.1 | 340.7 |  |  |  |  |

## Onde vai o tempo

Medição dentro do banco, com [`validacao/rt15_tempo_de_cada_bloco.sql`](validacao/rt15_tempo_de_cada_bloco.sql):
duas passadas, em 22/12/2026: R01 (filial 7, um mês, por RCA), 15:31 e 15:57; R58 (8 filiais, três meses, por produto), 15:36
e 16:01.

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
  com os dados em memória. Num mês e numa filial, o hint ajuda a primeira consulta e atrasa as seguintes. No R58, com o
  faturamento sozinho, ele ganha nas duas passadas (80,1% e 73,2%). O corte é por **meses** porque a filial 7 sozinha tem 276 mil
  das linhas de um mês, e as oito juntas, em três meses, 1,4 milhão: é o período que faz a consulta crescer.
- **A enxuta não acrescenta nada ao paralelo** no R01 (30,2 s contra 31,0 s), e no R58 ganha 5,2% sem ele. Os 40% do R01 sem o
  paralelo são menores que a variação do próprio 2 entre as rodadas (92, 57 e 24 s).
- A diferença de ordem conta: aqui o 6 foi o primeiro e o 2 pegou os dados já lidos; na rt15 era o contrário.

O que conferir na saída da rt15, se ela for rodada de novo:

- `linhas=` e `soma=` de 6 iguais aos de 2, e os de 5 iguais aos de 2c. Se 5 e 2c diferirem, alguma junção podada muda
  o resultado, e o ganho do 5 não vale.
- Se o 5 ganhar sobre o 2 mas não sobre o 2c, o Oracle já faz a poda sozinho na consulta real, e a enxuta não traz o
  ganho que o 2 sugere.

### O hint na consulta inteira (22 e 23/12/2026)

A rt15 e a rt15b mediram o faturamento sozinho. Com o hint dentro da consulta que a API manda, o resultado foi outro.

**1. `rt14` inteiro, com o hint antigo (`PARALLEL(4)`, sem tabela) a partir de um mês e o %Desp em paralelo** (22/12, terminou
17:56; tempos em [`tempos/paralelo.tsv`](validacao/tempos/paralelo.tsv)). O resultado foi o mesmo da rodada fiel, 41 BATE e os
mesmos 10 DIVERGE, mas a rodada levou **4.183,8 s contra 1.174,7 s**. Em R26 e R27 a quantidade de diferenças mudou (de 51 para
23): o fornecedor 9203, que faltava na rodada fiel, voltou a aparecer como principal. Por tipo de análise, somando os cenários:

| Tipo | Cenários | Rodada fiel (s) | Com o hint antigo (s) |
|---|---:|---:|---:|
| faturamento | 47 | 1.044,5 | 4.043,7 |
| resultado | 1 | 56,4 | 71,3 |
| venda (sem hint) | 3 | 66,3 | 63,2 |
| só devolução (sem hint) | 1 | 7,6 | 5,4 |

O R07, que é o R01 sem o ramo de devolução, foi de 10,9 para 8,0 s; o R01, de 88,2 para 123,8 s. Esse arquivo é a prova do
problema, e não o "depois": a coluna "Web final" não sai dele.

**2. O hint por tabela contra o sem tabela**, o R01 inteiro, na mesma foto do banco (23/12). A é sem hint, B é o
`PARALLEL(4)` antigo e C é o hint preso às tabelas do faturamento, na ordem em que rodaram.

| Script | Período | Tempos (s) | Leitura |
|---|---|---|---|
| [rt16b](validacao/rt16b_paralelo_so_no_faturamento.sql), 08:39 | um mês | A 74,78 · C 54,93 · B 84,87 · C 36,22 · A 13,52 | não compensa de nenhum jeito |
| [rt16c](validacao/rt16c_paralelo_em_tres_meses.sql), 08:52 | três meses | C 107,90 · A 162,57 · C 99,68 · A 144,96 | C ganha 34% da primeira consulta e 31% com os dados em memória |

Na rt16b, o B abriu 16 processos e o C, 8: o hint sem tabela passou do faturamento. O outro trecho é provavelmente a devolução; o
plano não pôde ser lido. Na rt16c, todas na filial 7, as quatro consultas deram o mesmo resultado, com 300 linhas. As duas C
usaram 8 processos; nas A, o número que o script imprime é resíduo da consulta anterior.

**3. `rt14` de 7 cenários com o hint por tabela** (23/12), com o limiar em 1 só para o hint rodar num mês: R01, R06, R08, R09,
R10, R22 e R46, **7 de 7 BATE**. Tempos em [`tempos/hint-por-tabela.tsv`](validacao/tempos/hint-por-tabela.tsv). O hint rodou pela
API e abriu processos paralelos: na `V$SQL`, logo depois da rodada, filtrando `PARALLEL(NFS 4)` na última hora, o módulo
`api-new-kpi.exe` tinha 9 consultas e `px_servers_executions` 52 (o `SQL Developer`, à parte, 3 e 16: as rt16b/rt16c). O número não
explica por que são 9 consultas para 7 cenários (não investigado), e 52 processos para 9 consultas mostram que nem todas usaram 8.

**4. A rodada final**, com a configuração que vai para produção (23/12, terminou às 10h09; [`tempos/final.tsv`](validacao/tempos/final.tsv)):
41 BATE e os mesmos 10 DIVERGE das outras duas rodadas. Os 52 cenários somaram **1.104,9 s, contra 1.174,8 s na rodada fiel (5,9% a
menos)**; 35 saíram mais rápidos e 17 mais lentos. É o efeito do %Desp em paralelo misturado com a hora do banco: o maior ganho foi o
R01 (88,2 → 68,2 s) e a maior perda, o R55 (22,2 → 49,2 s), que não foi investigada. **O hint não rodou nela**: só o R58 tem três meses,
e ele é recusado por falta de acesso à filial 24.

### As contagens das colunas calculadas (28/12/2026)

O [rt30](validacao/rt30_contagem_contra_9815.mjs) com `--tempo`: novembro/2026, filial 7, por RCA, com e sem Clientes e Mix, em
ordem espelhada.

| Passada | Contagens | Tempo (s) |
|---|---|---:|
| aquecimento | sem | 87,2 |
| 1 | sem | 65,9 |
| 2 | com | 65,6 |
| 3 | com | 76,2 |
| 4 | sem | 46,5 |

Em média, 56,2 s sem e 70,9 s com: 26,1% a mais. **A medida não conclui:** as duas passadas sem contagem, que são a mesma consulta,
diferem 41,7% entre si, mais do que os 26,1%. As passadas 1 e 2 saíram iguais; a diferença inteira vem das passadas 3 e 4. O que dá
para afirmar é que nenhuma passada com contagem saiu mais lenta que o aquecimento, que é sem.

**Repetida no mesmo dia**, também não conclui: 59,8 s sem e 69,6 s com, 16,6% a mais, com até 82,3% entre duas passadas iguais. Nas
duas medidas a diferença ficou entre 10 e 15 s, para o mesmo lado, e abaixo da variação do banco. Só paga esse tempo quem tem uma
contagem ligada, e a 9815 faz a mesma contagem para a mesma pessoa.

### A comparação de dois períodos (29/12/2026)

Do [rt27](validacao/rt27_comparativo_contra_linear_e_9815.mjs), na Época, filial 7, com um período depois do outro
(`PeriodosEmParalelo: false`). Uma passada de cada, sem ordem espelhada: serve de ordem de grandeza.

| Comparação | Comparativo (s) | Linear do principal (s) | Linear do comparado (s) |
|---|---:|---:|---:|
| novembro × outubro, por RCA | 194,5 | 82,8 | 84,5 |
| novembro × outubro, por Produto | 201,1 | 79,0 | 92,6 |
| 3º × 2º trimestre, por RCA | 226,7 | — | — |

A comparação custa as duas lineares e mais 16% a 17%. Ela rodou sempre antes das lineares, que podem ter aproveitado o cache do banco;
por isso essa diferença não é uma perda provada do comparativo. O ganho de rodar os dois juntos é a medida do
[rt24](validacao/rt24_sequencia_ou_junto.mjs), ainda por fazer.

### A consulta em partes (29/12/2026)

Da [rt34](validacao/rt34_consulta_em_partes.sql): só o faturamento, filial 7, novembro/2026, por RCA. As duas passadas são a mesma
sessão, e só a primeira linha da 1ª passada começou com os dados fora da memória.

| Consulta | 1ª (s) | 2ª (s) | Valores |
|---|---:|---:|---|
| como é hoje, 30 tabelas | 88,3 | 14,5 | referência |
| como é hoje, `PARALLEL(4)` | 80,0 | 51,1 | iguais |
| em partes: fatos + três cadastros prontos | 7,0 | 7,2 | iguais |
| em partes, `PARALLEL(4)` | 6,0 | 5,6 | iguais |
| só os fatos, 5 tabelas | 23,2 | 5,1 | iguais |
| só os fatos, `PARALLEL(4)` | 3,1 | 1,7 | iguais |

- **Com os dados em memória**, dividir corta o tempo pela metade, com os mesmos valores.
- **Com os dados no disco**, dividir por tabela não resolve: dos 79,3 s de execução, 43,8 s foram na `PCMOV` e 26,8 s na
  `PCMOVCOMPLE`. Os cadastros quase não leem do disco.
- **9,0 s ficaram fora da execução.** É a escolha do caminho entre 30 tabelas: a rt35 mediu de 7 a 9 s.
- **A API juntar tudo não compensa:** por RCA, cliente, produto, plano, região e tipo de venda são 270.807 linhas para 276.896 itens.
- **O caminho que faltava medir:** a `PCMOV` é particionada pela `DTMOV`, os 276.896 itens têm a mesma data da nota, e a consulta
  das vendas não diz essa data. O Oracle faz 23.995 buscas por índice, nota por nota. A leitura pela data está na seção seguinte.

### Os itens lidos pela data (29/12/2026)

Da [rt35](validacao/rt35_item_pela_data.sql): só o faturamento, por RCA, com **todos os valores iguais** aos da consulta de hoje. O N1 e
o N4 são a consulta em partes com a data do item dita e a `PCMOV` lida pelo mês, com 1 e 4 processos; o P4 procura os itens nota por
nota. As linhas estão na ordem em que rodaram: só a primeira de cada recorte começou com os dados fora da memória.

| Recorte | Consulta | Tempo (s) | Preparo (s) | Blocos do disco |
|---|---|---:|---:|---:|
| agosto, filial 7 (283.750 itens) | N1 | 51,3 | 2,0 | 152.965 |
| | hoje | 97,7 | 9,3 | 135.582 |
| | N1 | 34,1 | 1,7 | 111.217 |
| julho, filial 7 (333.472 itens) | N4 | 14,8 | 2,3 | 157.620 |
| | hoje | 41,4 | 7,5 | 58.531 |
| | N4 | 8,3 | 1,6 | 42.050 |
| junho, filial 7 (294.548 itens) | hoje | 122,8 | 7,8 | 153.191 |
| | P4 | 14,7 | 2,0 | 79.934 |
| | N4 | 6,2 | 1,9 | 18.008 |
| | hoje | 13,2 | 7,0 | 5 |
| setembro a novembro, 8 filiais (1.438.321 itens) | N4 | 77,5 | 2,0 | 788.566 |
| | P4 | 105,3 | 2,6 | 567.260 |
| | hoje, com o hint da API | 137,4 | 40,0 | 612.429 |
| | N4 | 93,5 | 1,9 | 745.592 |

- **Um mês, a frio:** 14,8 s contra 122,8 s. São meses diferentes, julho e junho, então a proporção é aproximada.
- **Um mês, em memória:** de 6,2 a 8,3 s contra 13,2 s.
- **Três meses e oito filiais:** 77,5 e 93,5 s contra 137,4 s, que rodou depois e já aproveitou o que as outras leram. A leitura pela
  data vai direto ao disco, então repetir não a acelera.
- **O preparo cai de 7 a 9 s para 2 s.** Com o paralelo preso às 30 tabelas, como a API manda a partir de três meses, ele leva 40 s. A API
  o paga a cada combinação nova de filtros.
- **O complemento tem de ser lido em todos os itens:** 18 itens de novembro têm FECP sem ter ST.
- **A data do item é a da nota** nos 5.512.051 itens de venda de janeiro a novembro/2026 e nos 25.386 de devolução do recorte.

### Quando ler pela data (29/12/2026)

Da [rt36](validacao/rt36_quando_ler_pela_data.sql), filial 7, por RCA, com **todos os valores iguais**. "Oracle escolhe" é a consulta em
partes com a data dita e sem indicação de caminho. As colunas estão na ordem em que rodaram: a de hoje veio depois e, nas quatro
primeiras linhas, achou tudo em memória.

| Caso | Itens | Oracle escolhe (s) | Hoje (s) | Pela data, 4 processos (s) | Oracle escolhe, de novo (s) |
|---|---:|---:|---:|---:|---:|
| um dia, 12/05 | 19.753 | 13,6 | 6,8 | 7,2 | 8,2 |
| um dia, 29/05 | 12.006 | 7,8 | 6,4 | 5,9 | 7,2 |
| uma semana, 06 a 10/04 | 59.617 | 21,6 | 6,9 | 6,2 | 8,3 |
| março, o RCA com mais notas | 3.624 | 6,4 | 5,1 | 5,5 | 6,0 |
| fevereiro, os três produtos mais vendidos | 4.224 | 10,9 | 98,0 | 12,5 | 8,1 |
| janeiro, o maior fornecedor | 55.443 | 25,7 | 48,4 | 14,0 | 12,6 |

- **Até um mês, ler pela data serve para todos os casos:** de 5,5 a 14,0 s. Empata com a de hoje nos recortes pequenos e é 3,5 vezes mais
  rápida por fornecedor e 7,9 por produto.
- **Deixar o Oracle escolher não compensa:** o preparo leva de 5 a 7 s, como o de hoje. Com o caminho indicado, leva de 1,6 a 3,5 s.
- **Período longo com filtro de cliente ou RCA não foi medido.** Ler pela data custou de 2,4 a 11,2 s por mês, fora o preparo, e isso se
  repete a cada mês do período. Procurar pelas notas custa só o que o filtro devolve, então a conta favorece as notas nesse caso.
- **A devolução em partes ganha pouco** (3 meses, 8 filiais, 27.193 itens, valores iguais): 19,9 s a frio; a de hoje, depois, 21,2 s; em
  partes de novo, 12,5 s.
- **Muitas linhas não pesam no banco:** maio, 8 filiais, 503.908 itens. Por cliente e produto são 478.886 linhas, a primeira em 6,5 s e
  a última em 12,8 s. Por RCA, antes e a frio, foram 417 linhas em 19,6 s.

**A data do item nem sempre é a da nota.** Todas as notas desde 2022 têm 25.854 itens com outra data; a rt36 viu de que notas são 20.000
deles:

| Ano | Itens | Com outra data | Em notas válidas, entre os 20.000 | Diferença nas válidas |
|---|---:|---:|---:|---|
| 2022 | 7.616.402 | 7.358 | 108 | de −3 a 1 dia |
| 2023 | 7.455.512 | 5.330 | 11 | −1 dia |
| 2024 | 7.149.953 | 3.928 | 18 | 1 dia |
| 2025 | 6.869.693 | 4.168 | 553 | de −6 a 2 dias |
| 2026 | 6.025.739 | 5.070 | nenhum | — |

Os outros são de notas canceladas, que a consulta já deixa de fora. Dizer só a data do período perderia os itens válidos que caem fora
dele: a consulta nova precisa buscá-los à parte.

### A rodada depois das linhas em blocos (29/12/2026)

O `rt14` inteiro, terminado às 16h41 ([`tempos/blocos.tsv`](validacao/tempos/blocos.tsv)), somou **2.965,2 s nos 52 cenários, contra
1.104,9 s em 23/12**. Os 52 saíram mais lentos; nos 47 de faturamento, a mediana foi de 18,9 para 60,7 s. **Não foi o código:**

- o SQL que a API monta é idêntico, byte a byte, nas duas versões, e a conexão e o comando não mudaram;
- o `rt27` rodou no mesmo dia antes e depois da entrega, com tempos parecidos:

| Comparação | Comparativo (s) | Linear do principal (s) | Linear do comparado (s) |
|---|---:|---:|---:|
| por RCA, antes | 194,5 | 82,8 | 84,5 |
| por RCA, depois | 183,3 | 78,2 | 98,1 |
| por Produto, antes | 201,1 | 79,0 | 92,6 |
| por Produto, depois | 164,4 | 69,9 | 98,8 |
| 3º × 2º trimestre, antes | 226,7 | — | — |
| 3º × 2º trimestre, depois | 231,8 | — | — |

**A causa é a leitura do disco**, confirmada na `V$SQL` no mesmo dia, nos oito cenários que ainda estavam lá:

| Cenário | Linhas | Na API (s) | No banco (s) | À espera do disco (s) | Blocos do disco |
|---|---:|---:|---:|---:|---:|
| R29 | 9 | 102,9 | 102,8 | 72,5 | 132.142 |
| R22 | 5.508 | 75,6 | 74,9 | 48,0 | 81.161 |
| R21 | 12.977 | 71,2 | 69,2 | 40,0 | 66.502 |
| R39a | 14 | 63,2 | 63,0 | 42,0 | 84.924 |
| R35 | 24 | 52,1 | 51,9 | 30,3 | 64.779 |
| R40c | 13 | 51,2 | 51,1 | 30,4 | 55.717 |
| R45 | 199 | 28,1 | 28,0 | 11,1 | 17.697 |
| R37b | 5.403 | 20,0 | 19,4 | 5,9 | 9.013 |

- **A API e a rede somam de 0,1 a 2,0 s.** O resto é banco.
- **O tempo acompanha os blocos lidos do disco.** Nas 12 consultas de um mês que estavam na `V$SQL`, ele é de 16,5 s mais 0,62 ms por
  bloco (R² de 0,95). Os 16,5 s são quase o que a consulta leva com os dados em memória: de 13 a 15 s, medidos direto no banco.
- **Repetir não ajudou.** A mesma consulta por produto rodou quatro vezes em 48 minutos, a última logo depois da terceira, e leu do
  disco 99 mil blocos por vez, em média. De manhã, na rt35, a segunda passada de junho tinha lido 5.
- **Nenhuma usou processos paralelos**, como se espera em um mês.

Pelos tempos, a rodada de 23/12 encontrou os dados em memória; a de 29/12, não.

**A 9815 passa pelo mesmo.** Em 17 e 18/12, a consulta principal dela teve mediana de 86,0 s. Nos 51 cenários que o monitor cronometrou,
ela somou 4.589,7 s, e a web, em 29/12, 2.952,4 s: mais rápida em 49 deles.

### O que não foi medido ou ficou sem explicação

- **Não foi medido:** dois meses; oito filiais com o hint por tabela na consulta inteira. Outros agrupamentos já rodaram com ele
  (R06 e R22, na rodada de 7); falta compará-los com e sem hint na mesma foto do banco. Nessa rodada, com o limiar em 1, contra a
  rodada fiel, 5 dos 7 cenários saíram mais rápidos (R01, R06, R08, R10 e R46) e 2 mais lentos (R09, 19,3 → 37,8 s, e R22, 29,5 →
  52,8 s); a soma foi de 268,3 para 261,7 s. A comparação não isola o hint: as rodadas diferem também no %Desp em paralelo e na hora
  do banco.
- **Sem explicação:** o R07 em 8 s com o hint antigo, contra cerca de 30 s do faturamento sozinho com o hint.

### Decisão

A de 23/12/2026, que vale no `appsettings.json`. As porcentagens são as da rt15 (2ª passada), medidas bloco a bloco: o paralelo
contra o 2, `(2 − 6) / 2`, e a enxuta contra o **2c**, `(2c − 5) / 2c`, porque o 2 é obrigado a fazer todas as junções e pode
estar mais lento que a consulta real (Ruling do controlador sobre o brief). Na 2ª passada, o 6 pode ler do disco sem o cache, o
que tende a desfavorecê-lo. O total do %Desp é a soma 1 + 2 + 3 + 4 do mesmo cenário.

| Se | Então | R01 | R58 | Decisão |
|---|---|---:|---:|---|
| o %Desp (4) passa de 10% do total | o %Desp roda em paralelo com a principal | 16,6% | 6,8% | **ligado** (`PercentualEmParalelo: true`), pelo R01 |
| o paralelo (6) ganha mais de 30% sobre o 2 | o hint vai no bloco dominante | 32,9%, e −30,9% na rt15b | 73,2% | **ligado a partir de três meses**, preso às tabelas do faturamento (`MesesParaParalelizar: 3`), pela rt16c |
| o enxuto (5) ganha mais de 20% sobre o **2c** | a consulta enxuta segue | 40,2%, e 2,4% com o paralelo | 5,2% | **não**, decisão do Gabriel em 22/12/2026 |

## Como reverter

Cada chave desliga sozinha. No `appsettings.json` (ou no do ambiente), reiniciando a API; no container, pela variável no `.env` ao
lado do `docker-compose.yml` e `docker compose up -d api`. A variável vale por cima do appsettings.

| No appsettings | No `.env` do compose | O que volta a acontecer |
|---|---|---|
| `Rentabilidade:PercentualEmParalelo: false` | `RENTABILIDADE_PERCENTUAL_EM_PARALELO=false` | o %Desp volta a rodar antes da principal, em série, e o %LB−%DE volta a entrar no SQL; uma conexão por vez |
| `Rentabilidade:MesesParaParalelizar: 0` | `RENTABILIDADE_MESES_PARA_PARALELIZAR=0` | o faturamento da Rentabilidade vai sem hint em qualquer período |
| `Rentabilidade:PeriodosEmParalelo: false` (o padrão) | `RENTABILIDADE_PERIODOS_EM_PARALELO=false` | na comparação de períodos, a consulta do comparado e depois a do principal |
| `Oracle:GrauDeParalelismo: 1` | `GRAU_DE_PARALELISMO=1` | nenhum hint é gerado, **nem na Rentabilidade nem na DRE**; o %Desp em paralelo continua |
