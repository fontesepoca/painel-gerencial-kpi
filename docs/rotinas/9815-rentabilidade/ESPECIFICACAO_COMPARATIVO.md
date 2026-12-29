# 9815 — Rentabilidade · Especificação do comparativo de períodos

> **Estado:** aprovada pelo Gabriel em 23/12/2026 e implementada pelo
> [PLANO_COMPARATIVO.md](PLANO_COMPARATIVO.md), que diz o que ele decidiu onde esta especificação não
> fixou. Conferida com o banco em 29/12/2026 (§7, `rt27`): tudo igual. Falta medir o §4.4 (`rt24`).
> Completa a [ESPECIFICACAO.md](ESPECIFICACAO.md) (fatia 1, a apuração linear): o que não está dito
> aqui segue o que está lá. As medições da comparativa da 9815 são R51 a R54
> ([MEDICOES.md](MEDICOES.md)).

## 1. Objetivo e critério de aceite

Ver as mesmas linhas (RCA, produto, cliente…) em **dois períodos lado a lado**, com a variação
entre eles. É o modo "Comparar períodos" que a tela mostra como "em breve" desde 22/12/2026.

**Aceite:** cada período do comparativo é igual, célula a célula e no rodapé, à apuração linear
daquele período com os mesmos filtros. A linear já foi conferida com a 9815; o comparativo herda a
conferência, em vez de abrir outra.

## 2. Decisões do Gabriel

| Decisão | Data |
|---|---|
| Dois períodos **livres**, com atalhos, e não os combos de mês, bimestre, trimestre, semestre e ano da 9815 | 23/12/2026 |
| Grade **agrupada por métrica**, com a variação ao lado; a 9815 agrupa por período e não tem variação | 23/12/2026 |
| Abre com seis métricas, e um botão **Colunas** marca as outras sem nova consulta | 23/12/2026 |
| LB, %LB, %MKP e %P. RL com as fórmulas da linear | 21/12/2026, [DIVERGENCIAS nº 5](DIVERGENCIAS.md#5-comparativa-com-as-mesmas-contas-da-linear) |
| Comparação de anos com o ano final inteiro. Com datas livres isso já sai certo: o período é o que a pessoa informou | 21/12/2026, [DIVERGENCIAS nº 6](DIVERGENCIAS.md#6-comparativa-por-ano-com-o-ano-final-inteiro) |

## 3. Escopo

**Entra:** o segundo período no filtro, a apuração dos dois, a grade com variação, o botão Colunas
(lembrado por usuário), o gráfico com duas colunas por item e a exportação.

**Fica para depois:** mais de dois períodos ou uma coluna por mês (o combo `A` da 9815, R52) ·
colunas calculadas ("Col Calculada", a próxima especificação) · curva ABC · impressão · o botão
Colunas na apuração normal, que continua mostrando todas.

## 4. API

### 4.1 O caminho escolhido

A consulta da linear roda **duas vezes, uma por período**, e a API junta as linhas.

| Alternativa | Por que não |
|---|---|
| Uma consulta com os dois períodos, como a 9815 (`(DATA BETWEEN …) OR (DATA BETWEEN …)`, com `REF`) | mexe no SQL já provado contra o monitor, e uma venda só pode cair num período: datas em comum (o ano inteiro contra um mês dele) sairiam erradas |
| O navegador pede duas apurações e junta | a junção ficaria na tela, e uma troca de acesso entre as duas daria períodos com regras diferentes |

Os acessos, o Exclusivo e o "hoje" são lidos **uma vez** e valem para os dois períodos.

### 4.2 O pedido

`POST /api/rentabilidade/apuracao` ganha um campo opcional. Sem ele, tudo é como hoje.

```jsonc
{ /* o pedido de sempre: inicio e fim são o período principal */
  "comparacao": { "inicio": "2026-10-01", "fim": "2026-10-31" } }   // ou null
```

Recusas novas, em 400, com a razão em português:

| Recusa | Por quê |
|---|---|
| uma das duas datas faltando, ou fim antes do início | como no período principal |
| os dois períodos iguais | a variação seria zero em tudo |
| agrupar por **Data**, **Número do pedido** ou **Número da NF** | quase nunca se repetem entre períodos: cada linha teria só um lado |

Períodos com dias em comum e com durações diferentes são aceitos. O Carregamento, citado na conversa,
não precisa de regra: ele não existe no catálogo da web.

### 4.3 O resultado

Os pacotes da linear ([ESPECIFICACAO.md](ESPECIFICACAO.md) §4.2), cada um com o lado do comparado (`null` na apuração normal):

```jsonc
// cabecalho: "colunas" são as de hoje, e "filtroAplicado" traz a "comparacao" do pedido
{ /* … */ "comparacao": { "percentualDespesas": 31.2, "estoqueApuradoEm": null } }
// linhas
{ "linhas":    [ /* agrupamentos e métricas do período PRINCIPAL */ ],
  "comparado": [ /* só as métricas, na ordem de "colunas"; linha i = linha i de cima */ ] }
// fim
{ "quantidade": 288, "rodape": [ /* do período principal */ ], "rodapeDoComparado": [ /* só as métricas */ ] }
```

A API lê o período comparado inteiro e o guarda compacto; depois lê o principal e entrega cada linha já com o par dela. As que só existem no
comparado vão no fim.

- **A chave da junção é o conjunto das colunas de agrupamento**, código e nome, comparadas como a
  consulta as devolveu, sem aparar espaços; nulo é igual a nulo. O `GROUP BY` garante que ela não se
  repete dentro de um período. Se um dia se repetir, a apuração termina em `falha`, com o detalhe no
  log: nunca sai linha somada ou perdida em silêncio.
- **Quem só existe num período** tem zero em todas as métricas do outro, como na 9815 (R51: 24 dos
  286 RCAs têm um mês todo zerado).
- **O rodapé de cada período é calculado antes de completar com zeros.** O Pz. Médio do rodapé é a média
  simples das linhas, e as linhas de zero mudariam a conta.
- As linhas do período principal vêm na ordem de hoje; as que só existem no comparado vêm depois, na
  ordem da consulta dele.
- `%Despesas`, %LB−%DE, %P. RL e o estoque são os **de cada período**. O estoque é a posição no fim
  de cada um.

A variação não vem da API: a tela a calcula numa função só (§5.3), usada pela grade, pela ordenação e
pelo Excel. É como a DRE faz, e evita aumentar em metade o tráfego de números.

### 4.4 As duas consultas ao mesmo tempo

Chave nova na seção `Rentabilidade`: **`PeriodosEmParalelo`** (no Docker,
`RENTABILIDADE_PERIODOS_EM_PARALELO`).

- **Ligada:** as duas consultas rodam juntas. Com o %Desp também em paralelo são até **quatro
  conexões por apuração**, de um pool de 20 por processo. A que falhar cancela a outra.
- **Desligada:** o período comparado e depois o principal, que já sai com os pares.
- O hint de paralelismo é decidido por período, pela regra de hoje (três meses ou mais).

**Nasce desligada.** Só se liga depois de medida: a carga no banco dobra, e o ganho é suposição. O
script `rt24` mede isso **antes da implementação**, com a API de hoje: duas apurações lineares em
sequência e as mesmas duas juntas, alternadas, para o cache não favorecer um lado.

## 5. Tela

### 5.1 O filtro

O menu do Período ganha o modo "Comparar períodos", sem o "em breve". O segundo intervalo aparece numa
**linha própria, embaixo do primeiro**, como no comparativo da DRE: `vs`, as duas datas e o relógio dos
atalhos. Para o leitor de tela, os campos são "Comparar com: data inicial" e "data final".

**O segundo período acompanha o primeiro** enquanto vier de uma sugestão ou de um dos três atalhos
relativos. Se a pessoa digitar uma data nele, ou escolher um atalho fixo, ele fica onde ela pôs.
Enquanto o primeiro não for um período válido (falta uma data, o ano está pela metade, ou o início passou do
fim), o segundo que acompanha fica vazio, e volta sozinho.

| Atalho relativo | O que faz | Exemplo |
|---|---|---|
| **Mês anterior** (só com o principal dentro de um mês) | mês inteiro → mês anterior inteiro; mês incompleto → os mesmos dias do mês anterior, até o último dia que existir | 01–30/11 → 01–31/10 · 01–22/12 → 01–22/11 · 15–31/03 → 15–28/02 |
| **Período anterior** | meses inteiros → o mesmo número de meses antes; intervalo quebrado → a mesma duração, imediatamente antes | 01/07–30/09 → 01/04–30/06 · 15/10–14/11 → 14/09–14/10 |
| **Mesmo período do ano anterior** | as mesmas datas um ano antes; mês inteiro continua inteiro (fevereiro bissexto) | 01–30/11/2026 → 01–30/11/2025 |

- **Ao ligar o modo**, vale o "Mês anterior"; se o principal passa de um mês, o "Período anterior" — e a
  troca também acontece se o principal mudar depois. Sem datas no principal, o segundo fica vazio até ele
  ser preenchido.
- **Ao voltar para o período único**, o segundo sai do pedido e a apuração é a normal. O Limpar também
  volta ao período único.
- Mudar o segundo período depois de apurar mostra o aviso de que os filtros mudaram, como qualquer filtro.
- Um atalho que daria as mesmas datas de outro acima não aparece. Depois dos relativos vêm os atalhos
  fixos de hoje.
- "Período anterior" e "Mesmo período do ano anterior" seguem a regra do Dashboard DRE (`baseDe`, na
  `test/testes-ian`), com os mesmos casos de teste. A função fica em `lib/`, para o Dashboard poder
  importá-la quando as branches se encontrarem.
- **Durações diferentes** mostram um aviso que não impede apurar: "Os períodos têm durações
  diferentes: 22 dias contra 30." Meses inteiros em igual número não avisam (novembro contra outubro).
- **Data, Número do pedido e Número da NF** aparecem desabilitados no modal Agrupar e filtrar, com a
  razão. Se um deles já estava marcado ao ligar o modo, continua marcado, e o Apurar explica o que
  impede: a tela não desmarca nada sozinha. Os filtros de pedido e NF continuam valendo.
- O aviso de pedido pesado conta os meses dos dois períodos somados: com mais de uma filial, ele aparece
  em todo comparativo.

### 5.2 A grade

Dois andares de cabeçalho: a métrica em cima; embaixo, os dois períodos e "Var.".

- **O nome do período é curto:** `nov/2026` para o mês inteiro, `2026` para o ano inteiro,
  `01/12 a 22/12/2026` nos demais. As datas completas ficam no `title`.
- **Colunas iniciais:** Receita Bruta, % Desc., % Dev., Receita Líq., Lucro Bruto e % LB. Sem o
  acesso 15, as duas últimas não existem, como hoje.
- **O botão Colunas**, na barra da grade, lista todas as métricas que a API mandou, na ordem da
  apuração normal, com "Restaurar padrão". Marcar ou desmarcar não consulta o banco, e ao menos uma fica
  marcada. Ele só aparece no comparativo.
- **A ordem inicial** é a Receita Líq. do período principal, decrescente. Dá para ordenar por
  qualquer coluna, inclusive a variação; variação vazia vai para o fim nos dois sentidos. Se a coluna da
  ordem for desmarcada, volta a ordem inicial.
- O Rank, as colunas presas, a tela cheia e o rodapé fixo são os de hoje. A barra mostra o %Despesas e
  a data do estoque dos dois períodos.

### 5.3 A variação

| Tipo da coluna | Conta | Exemplo |
|---|---|---|
| valor, quantidade e dias | `(principal − comparado) ÷ |comparado|`, em % | 7.414.377 contra 8.625.695 → −14,0% |
| percentual | `principal − comparado`, em pontos percentuais | 23,6 contra 24,4 → −0,8 p.p. |

- **O sinal diz se o número subiu.** A divisão é pelo valor absoluto do comparado: um lucro que vai de
  −10 mil para +5 mil sai +150%, e não −150%.
- **Comparado igual a zero:** "—" nas colunas de valor, quantidade e dias. Nas de percentual a
  diferença existe e aparece.
- Uma casa decimal na tela, com o sinal. **Sem verde nem vermelho:** devolução que sobe é ruim, receita que
  sobe é boa, e a grade não julga.
- No rodapé, a conta é feita sobre os dois totais, e não sobre a soma das variações. Onde o rodapé é vazio,
  a variação também é.
- O % MKP do rodapé continua com o denominador da 9815 (§3.5 da fatia 1) nos dois períodos.

### 5.4 O gráfico

As mesmas barras de hoje (os N maiores em Receita Líq. do período principal, só com um
agrupamento), agora **duas por item**: o período principal na cor atual e o comparado num tom mais apagado,
com legenda. A escala cobre os dois. As cores vêm de tokens, nos dois temas. A 9815 não tem gráfico
na comparativa.

### 5.5 O Excel

- Sai o que está na tela: as colunas marcadas, na ordem da grade, com as três partes de cada métrica.
- **Um andar só de títulos** ("Receita Líq. nov/2026", "Receita Líq. out/2026", "Receita Líq. var. %"):
  título mesclado atrapalha filtro e tabela dinâmica.
- A variação vai como número, com a precisão inteira; a vazia, como célula vazia.
- O cabeçalho ganha "Comparado com: …" e o %Despesas e o estoque dos dois períodos.
- Nome do arquivo: `rentabilidade_rca_20261101-20261130_vs_20261001-20261031.xlsx`.

### 5.6 A escolha das colunas, lembrada

Usa a gravação por usuário que já existe ([PREFERENCIAS.md](../../plataforma/PREFERENCIAS.md)): a
tela `rentabilidade` entra na lista do `PreferenciasService`, com a seção
`{ "comparativo": { "colunas": ["RECEITA_BRUTA", …] } }`.

- Chave que a pessoa não pode mais ver, ou que não existe, é ignorada na leitura. Se não sobrar
  nenhuma, vale o padrão.
- Na base sem a gravação ligada, ou se ela falhar, a escolha vale até fechar a aba.

## 6. Divergências a registrar

Uma entrada nova no [DIVERGENCIAS.md](DIVERGENCIAS.md), escrita junto com o código:

| O que muda contra a comparativa da 9815 | Tipo |
|---|---|
| Datas livres no lugar dos combos de mês a ano | a pedido |
| Coluna de variação | a pedido |
| %Despesas de cada período; a 9815 usa as datas que sobraram da apuração linear anterior (R51) | número |
| Linha de total; a 9815 não tem | acréscimo |
| Gráfico; a 9815 não tem | acréscimo |
| Sem agrupar por Data, Pedido e NF | restrição |
| Ordem por Receita Líq.; a 9815 ordena pelo código | forma |

## 7. Testes

**Sem banco** (rodam em qualquer máquina):

| Script | Prova |
|---|---|
| `rt25` (.cs) | as recusas do pedido; o SQL de cada período **idêntico** ao da linear dele; a junção: chave com espaço no fim, nulo, linha de um lado só, chave repetida; o rodapé antes dos zeros; uma consulta que falha cancela a outra; sem `comparacao`, o resultado é o de hoje |
| `rt26` (.mjs) | os atalhos e o acompanhamento do segundo período (com os casos do Dashboard), o aviso de durações, a variação (zero, negativo, percentual) e a escolha de colunas |
| `rt19` a `rt23` | os que já existem, com os casos do comparativo no pedido, no resumo, na grade, no gráfico e na planilha |

**Com banco** (o Gabriel roda; a API e o login são os dele):

| Script | Prova |
|---|---|
| `rt24` (.mjs), antes de implementar | o tempo de duas apurações em sequência contra as duas juntas (§4.4) |
| `rt27` (.mjs) | novembro × outubro/2026, filial 7, por RCA: cada período igual à linear dele, pedidas na mesma rodada; e contra a exportação do R51, nos 286 RCAs |
| `rt27`, outros recortes | por Produto, com o estoque dos dois períodos; e o 3º trimestre contra a exportação do R53 |

Contra o R51 e o R53 conferem 14 das 18 métricas. LB, %LB, %MKP e %P. RL divergem de propósito
(DIVERGENCIAS nº 5) e são conferidas só contra a linear. O 4º trimestre do R53 não serve de referência,
porque dezembro ainda estava aberto; o "2026" do R54 também não, porque é só dezembro. O 2025 do R54
fica como conferência opcional, por ser um ano inteiro de consulta.

**Na tela:** os dois temas, a leitura ampliada, 1366 px e celular; e a apuração normal sem nenhuma mudança.

## 8. Riscos

| Risco | O que fazemos |
|---|---|
| Duas consultas juntas pesarem no banco de produção | a chave nasce desligada, e só se liga com o `rt24` na mão |
| O cabeçalho ganhar uma segunda linha e tomar altura da grade | só no comparativo, como na DRE; conferido em 1366 px |
| Os dados mudarem entre as duas consultas (Tempo Real) | aceito: os períodos são independentes, e a linear já convive com isso |
