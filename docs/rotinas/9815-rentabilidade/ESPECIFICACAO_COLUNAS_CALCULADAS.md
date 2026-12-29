# 9815 — Rentabilidade · Especificação das colunas calculadas

> **Estado:** aprovada pelo Gabriel em 28/12/2026 e implementada pelo
> [PLANO_COLUNAS_CALCULADAS.md](PLANO_COLUNAS_CALCULADAS.md), que diz o que ele decidiu onde esta
> especificação não fixou. Conferida em 28/12/2026 com o banco (§8: `rt30` e `rt31`) e na própria 9815
> ([R63](MEDICOES.md#r63--as-colunas-calculadas-criadas-na-web-lidas-pela-9815)). O tempo das contagens ainda não é conclusivo.
> Completa a [ESPECIFICACAO.md](ESPECIFICACAO.md) (a apuração linear) e a
> [ESPECIFICACAO_COMPARATIVO.md](ESPECIFICACAO_COMPARATIVO.md): o que não está dito aqui segue o que
> está lá. O "Col Calculada" da 9815 foi medido no R00d e no R56 ([MEDICOES.md](MEDICOES.md)).

## 1. Objetivo e critério de aceite

Cada usuário monta colunas próprias na grade — uma contagem ("clientes distintos") ou uma conta
("Receita Líq. + ST Liq.") — e elas aparecem em toda apuração dele. **As que já existem na 9815
continuam aparecendo**, sem ninguém refazer nada.

**Aceite:**

1. Toda fórmula ativa hoje na `TAB_GER_FORMULA` aparece na web para o dono dela, com o mesmo número
   da 9815, salvo o que está no §9.
2. Nada que a web grave quebra a 9815 da mesma pessoa.
3. Quem não tem coluna calculada continua com a consulta de hoje, sem uma linha diferente.

### O que existe na Época (consulta de 28/12/2026)

2.391 fórmulas, todas com `CODROTINA = 9815`: 2.362 ativas, 21 desativadas e 8 com `ATIVO` nulo, que
a 9815 trata como desativadas (ela só lê `= 'S'`).

| Fórmula | Pessoas com ela ativa |
|---|---|
| `COUNT(DISTINCT CODCLI)`, a contagem de clientes | 1.150 |
| `COUNT(DISTINCT CODPROD)`, o mix | 1.097 |
| `RECEITA_BRUTA - ABAT_DESC - DEVOLUCAO` ou `RECEITA_LIQUIDA + VLST_LIQ`, escritas de várias formas: a Receita Líq. com o ST | até 70 |
| todo o resto somado | até 37 |

São 41 textos distintos. A leitura do §4.3 entende 38; os 3 que ela não entende
(`(Venda_Liq+VLST_LIQ)`, `SUM(QT*PUNIT)` e o vazio) estão desativados em todos os usuários.

## 2. Decisões do Gabriel

| Decisão | Data |
|---|---|
| As fórmulas continuam na `TAB_GER_FORMULA`, por usuário. Substitui a sugestão do R56, de tabela nova | 28/12/2026 |
| Melhorar a forma de montar o cálculo e a usabilidade | 28/12/2026 |
| Contagem pode entrar numa conta (`Receita Líq. ÷ Clientes`). Essas fórmulas vão na mesma tabela, com outro código de rotina, para a 9815 as ignorar | 28/12/2026 |
| Refazer a janela para pessoas mais velhas, com a conta armada, um passo por vez (§7) | 28/12/2026 |
| Tirar a tela das colunas prontas, que vinha antes da conta: "Criar uma coluna" abre direto a conta armada | 28/12/2026 |

## 3. Escopo

**Entra:** ler e mostrar as fórmulas do usuário (grade, rodapé, ordenação, comparativo e Excel); a
janela para criar, editar, renomear, ligar, desligar e excluir.

**Fica para depois:** funções novas na conta (as que já existem são lidas, §4.3) · colunas de estoque
e preços médios como parte da conta, que a 9815 também não oferece · coluna calculada no gráfico ·
compartilhar uma coluna com outra pessoa.

## 4. Os dados

### 4.1 A tabela

`EPCTI.TAB_GER_FORMULA`. Não é tabela do Winthor (`PC*`): é da própria 9815.

| Coluna | Tipo | O que a web grava |
|---|---|---|
| `CODFORMULA` | `NUMBER(8)`, obrigatória | `max + 1`, como a 9815 (§4.5) |
| `MATRICULA` | `NUMBER(8)` | a da sessão, sempre lida do token |
| `CODROTINA` | `NUMBER(4)` | `9815` ou `-9815` (§4.2) |
| `FORMULA` | `VARCHAR2(400)` | o texto que a API gera (§4.4) |
| `NOME_CAMPO` | `VARCHAR2(30)` | o nome que a pessoa deu |
| `ATIVO` | `VARCHAR2(1)` | `S` ou `N` |

### 4.2 O código da rotina

| Fórmula | `CODROTINA` | Aparece |
|---|---|---|
| uma contagem sozinha, ou uma conta só com colunas da grade | `9815` | nas duas telas |
| uma conta com contagem dentro | `-9815` | só na web |
| qualquer conta com a CBS ou o IBS | `-9815` | só na web |

**Por que separar:** toda leitura de fórmulas da apuração da 9815 filtra `codrotina = 9815` e
`ativo = 'S'`, e cola o texto na consulta. Uma conta com `COUNT` dentro entraria no SELECT de fora,
sem `GROUP BY`, e a apuração inteira daria erro.

**Por que `-9815`:** o campo aceita quatro dígitos, e um número negativo nunca será o de uma rotina.

O sistema decide ao salvar, e muda o código se a edição mudar o tipo da conta. A pessoa só vê a
etiqueta "só na web".

### 4.3 A leitura

A API transforma o texto numa lista de itens (coluna, contagem, número, operador, função). Ela aceita:

- **as 25 contagens** da 9815: `COUNT(DISTINCT <campo>)`;
- **20 colunas:** as 19 da janela da 9815 e o `VLST_LIQ`, que ela não oferece na lista mas que há
  gente usando;
- **a CBS e o IBS** (`VLCBS_LIQ` e `VLIBS_LIQ`), oferecidos só na base que os desconta
  ([DIVERGENCIAS nº 10](DIVERGENCIAS.md#10-cbs-e-ibs-descontados-da-receita-líquida)). A 9815 não tem as duas colunas:
  toda conta com elas vai para o `-9815`;
- números, `+ - * / ( )`, e as funções que já aparecem na tabela: `NULLIF`, `DECODE` e `TRUNC`.

Espaços e caixa não importam. `X / NULLIF(Y, 0)` aparece como `X ÷ Y`, porque na web toda divisão por
zero já sai vazia.

Texto fora disso aparece na janela como "A web não lê esta conta", com o original à vista, e só dá
para excluir. Nunca é executado.

### 4.4 A gravação

**A pessoa nunca grava texto livre.** A tela manda a lista de itens; a API confere cada um contra as
listas do §4.3, monta o texto e o lê de volta antes de gravar. O motivo é de segurança: a 9815 cola a
`FORMULA` dentro do SQL dela sem conferir nada, então um texto livre gravado pela web seria executado
no banco pela 9815.

Dois formatos são obrigatórios, porque a 9815 os lê por posição:

| Regra | Se não for assim |
|---|---|
| A contagem é gravada com **um espaço antes**: ` COUNT(DISTINCT CODCLI) ` | a 9815 reconhece a contagem por `TRIM(SUBSTR(formula,1,6)) = 'COUNT'` e tira o campo a partir da posição 17. Sem o espaço, ela a trata como conta e a apuração dá erro |
| Toda divisão é gravada como `X / NULLIF(Y, 0)` | um zero numa linha derruba a apuração inteira da 9815 (ORA-01476) |

**Ligar uma coluna antiga regrava o texto dela nesses formatos**, porque ligar também o põe no SQL da
9815. Renomear e desligar não tocam no texto.

### 4.5 Escrever sem atrapalhar a 9815

- **Código novo:** `max + 1`, como a 9815, sem travar a tabela. A chave primária
  (`PK_TAB_GER_FORMULA`, em `CODFORMULA`) impede o código repetido: se outra pessoa gravou o mesmo no
  meio do caminho (ORA-00001), a API pega o próximo e tenta de novo, até cinco vezes.
- **Alterar e excluir** sempre por `CODFORMULA` **e** `MATRICULA`. Se nenhuma linha mudou, a API responde
  404: a fórmula foi excluída por outra tela.
- Tudo por bind.

### 4.6 Por base

Chave nova na base, **`ColunasCalculadas`** (`Bases:<Id>:ColunasCalculadas`), desligada por padrão.
Desligada, o botão não aparece e nada é lido.

- **Época:** liga depois da medição de tempo (§8, `rt30`).
- **Minas Rural:** só depois de conferir que a tabela existe lá e que o usuário da API pode gravar nela.

## 5. A apuração

### 5.1 A contagem, no banco

O pedido ganha um campo opcional, `"contagens": ["CODCLI", "CODPROD"]`, com os campos que as fórmulas
ativas da pessoa usam. Sem ele, o SQL é o de hoje, letra por letra.

Cada campo entra uma vez, mesmo que várias fórmulas o usem: `COUNT(DISTINCT <campo>)` no agregador, e o
repasse nos dois SELECT de fora, nos mesmos lugares do R56. Os 25 campos já existem em todos os ramos da
nossa consulta. A API recusa, em 400, campo fora da lista.

O resultado traz cada contagem como uma coluna a mais (`CONT_CODCLI`), que a tela usa e não mostra.

### 5.2 O mesmo número da 9815

A mesma coluna aparece nas duas telas, então a contagem é a dela, inclusive em dois pontos que
estranham:

- **Clientes conta quem só devolveu.** No R56, os RCAs 6896 e 5960 têm um cliente cada e nenhuma venda.
- **Mix conta produto que só tem estoque**, quando o estoque entra na grade (acesso 20, agrupando por
  filial, comprador, fornecedor, seção, produto…).

A sugestão do R56, de contar só quem comprou, fica sem efeito.

### 5.3 A conta, na tela

As contas são feitas no navegador, sobre os números inteiros que a API mandou, sem arredondar antes.
Por isso criar ou editar uma conta muda a grade na hora, sem apurar de novo. **Só uma contagem que
ainda não foi apurada pede nova apuração**, e a tela diz qual é.

O navegador calcula em binário, e o Oracle em decimal. Para dar zero onde o Oracle dá zero, cada soma e
cada subtração para no 15º algarismo da maior parcela, o último em que o navegador é exato.

Uma função só monta as colunas calculadas a partir do resultado, antes da grade, da ordenação, do
comparativo e do Excel, que não mudam.

Enquanto as linhas chegam, as primeiras já mostram as colunas calculadas. Criar e mudar contas espera o fim da carga.

| Situação | O que aparece |
|---|---|
| divisão por zero | "—" na tela e célula vazia no Excel |
| a conta usa uma coluna que o acesso da pessoa não mostra (CMV, Lucro Bruto…) | a coluna não aparece na grade; na janela, "Usa Lucro Bruto, que o seu acesso não mostra" |
| a leitura das fórmulas falhou | a apuração segue sem elas, com o aviso na barra |

### 5.4 O rodapé

| Coluna | Total | Por quê |
|---|---|---|
| conta só com colunas | a conta refeita com os totais das colunas | `Receita Líq. ÷ Peso Br.` no total é a receita total pelo peso total, não a soma das divisões. Para somas dá o mesmo |
| contagem, e conta que usa contagem | vazio, com a explicação no `title` | somar os clientes de cada RCA conta duas vezes quem compra de dois. O total certo exigiria outra consulta |

Na 9815, o rodapé dessas colunas é sempre vazio.

### 5.5 No comparativo

As colunas calculadas são métricas como as outras: dois períodos e a variação (em %), e entram no
botão Colunas. As ativas começam marcadas, e uma recém-criada já entra marcada.

## 6. Na grade

- Ficam **no fim**, depois da última coluna, na ordem do código, como na 9815.
- Contagem sem casas decimais; conta com duas.
- O título é o `NOME_CAMPO`. **Se for "NOVOCAMPO"**, o nome que a 9815 dá a toda coluna, aparece a
  própria conta ("Receita Bruta − Abat./Desc. − Devolução"). A tabela não muda: é só a exibição.
- O título inteiro e a conta ficam no `title`.

## 7. A janela

Aberta pelo botão **Colunas calculadas**, na barra da grade, ao lado de Tela cheia e Exportar.

**Refeita em 28/12/2026.** A primeira versão mostrava tudo de uma vez: 60 botões, com nomes abreviados,
operadores e parênteses, e a conta como uma linha de fórmula. O Gabriel a achou confusa para pessoas
mais velhas, e aprovou o desenho abaixo num protótipo. Quem a usa não precisa saber o que é uma fórmula.

**Uma tela por vez, com uma pergunta em cada uma:**

| Tela | O que tem |
|---|---|
| **Suas colunas** | uma linha por coluna: a caixa que a mostra ou tira da grade, o nome, a conta, a situação por extenso ("Aparece na grade", "Desligada", "Só na web: a 9815 não mostra esta coluna"), **Mudar** e **Excluir**. No rodapé, **Criar uma coluna** |
| **A conta armada** | à esquerda, a conta como no papel; à direita, a pergunta da vez |

```
┌ Colunas calculadas ──────────────────────────────────────────────────────── × ┐
│ ┌──────────────────────────────┐  Dividir por qual valor?                     │
│ │ Exemplo com uma linha da sua │  [Receita líquida 3.624…][Receita bruta 5.3…]│
│ │ grade: 6890 · …              │  [Lucro bruto     1.446…][ST …       112.36…]│
│ │ [Ver com outra linha]        │  [Devolução       104.0…][Peso bruto  50.53…]│
│ │ ──────────────────────────── │  [Quantos clientes    14][Quantos produtos 12]│
│ │    Receita bruta 5.341.475,53│  Ou digite um número [ 100 ] [Usar este]     │
│ │  − Devolução       104.038,95│                                              │
│ │  = Até aqui      5.237.436,58│                                              │
│ │  ÷ Falta escolher           ?│  [Ver todos os 45 valores]                   │
│ └──────────────────────────────┘                    Prefiro escrever a fórmula│
├───────────────────────────────────────────────────────────────────────────────┤
│ [Voltar um passo]                                                   [Desistir]│
└───────────────────────────────────────────────────────────────────────────────┘
```

**Montar a conta não pede rolagem no computador**, pedido do Gabriel em 28/12/2026. Por isso a conta e a
pergunta ficam lado a lado, e a janela usa quase toda a altura da tela. Medido na leitura ampliada, em
1536 × 734 (a tela dele) e em 1920 × 950: zero em todos os passos e na fórmula de tamanho comum. Rola:

- a lista de todos os valores, só ela: a busca e a última linha ficam à vista;
- a conta comprida, dentro da folha, que mostra sempre o fim dela;
- a fórmula que passa de uma linha;
- o notebook com pouca altura (em 1093 × 520, até uns 80 px para escolher um valor) e o celular, onde a folha volta
  para cima da pergunta.

**A cor e o ícone dizem o que cada valor é**, pedido do Gabriel em 28/12/2026 ("mais vida"). As cores são as
da paleta, nos dois temas, e nunca falam sozinhas: o nome está sempre ao lado.

| Cor | O que é | Exemplos |
|---|---|---|
| verde | dinheiro que entra | receita, lucro, markup |
| vermelho | dinheiro que sai | desconto, devolução, ST, CBS, IBS, custo, bonificação |
| azul | medida | peso, quantidade, caixas, prazo |
| violeta | contagem | clientes, mix, pedidos |
| âmbar | só as operações | as teclas de somar, subtrair, multiplicar e dividir |

As operações são teclas de calculadora, com relevo, e afundam ao apertar. O sinal de cada linha da conta é a
mesma tecla. A coluna pronta leva o ícone do primeiro valor dela. O que cada valor recebe está em
`lib/rentabilidade/aparenciaDoValor.ts`; os desenhos, em `app/rentabilidade/IconesDaConta.tsx`, feitos aqui,
sem biblioteca. Uma coluna nova no catálogo da API sem ícone faz o `rt29` falhar.

**Cada coisa tem um lugar só.** Voltar fica no rodapé, à esquerda; desistir e concluir, à direita. Na
última linha da pergunta, a lista completa fica à esquerda e a fórmula escrita à direita, com um espaço
entre elas.

**As perguntas se alternam:** "A conta começa por qual valor?" → "O que fazer com esse valor?" →
"Dividir por qual valor?" → "Está pronta?". Não existe clique que deixe dois valores sem operação, e por
isso não há mensagem de conta malfeita. **Voltar um passo** desfaz um clique por vez. O botão de criar só
aparece quando a conta fecha: duas partes, ou uma contagem sozinha.

**Cada operação vale sobre o resultado até ali**, como numa calculadora de mesa: "Receita bruta −
Devolução ÷ Clientes" divide o resultado da subtração. Os parênteses que isso pede são gravados pela
tela, e a linha **Até aqui** aparece onde a ordem faz diferença. A 9815 lê a fórmula gravada e dá o mesmo
número.

**Os valores vêm com o nome por extenso** ("Quantidade faturada", e não "QDE Fat."), cada um com o
número dele na linha de exemplo. Primeiro os oito mais usados, entre eles os clientes e o mix, que são 95%
das colunas ativas: cada um já é uma coluna, com o nome certo, sem mais nada a escolher. **Ver todos os
valores** abre a lista inteira, em dois grupos, um por vez: os valores da grade e as contagens. A busca
procura nos dois, pelo nome por extenso ou pelo da grade, que aparece em cinza quando não se deduz do
outro ("Quantidade faturada", na grade "QDE Fat."). Um número também se digita. O que o acesso da
pessoa não mostra não é oferecido, e outro valor entra no lugar entre os oito.

**Os números são de uma linha real da grade**, a primeira; "Ver com outra linha" passa à seguinte. É como
a pessoa confere a conta antes de criar. A contagem que esta apuração não fez aparece como "ainda não
apurado", e depois de criar a janela diz para apurar de novo.

**Mudar** abre a mesma conta armada, já preenchida, com o nome para trocar ali. **Só se grava o que
mudou:** trocar o nome não reescreve a fórmula.

**A fórmula escrita continua**, atrás do link "Prefiro escrever a fórmula": um campo com parênteses onde
se quiser, busca, `Backspace` e as mensagens do que falta. É nela que abre a coluna que não cabe na
conta armada, por ter um parêntese à direita, um sinal na frente ou uma função: na Época, 5 das 2.354
ativas. A que cabe volta para a conta armada pelo link contrário. As funções que já existem numa fórmula
aparecem como partes dela; a janela não oferece novas.

**O nome já vem sugerido**, com a própria conta em até 30 caracteres. Ele usa `÷`, `×` e o hífen comum: o
banco é `WE8MSWIN1252`, que não tem o `−`. Um nome com caractere que o banco não guarda (um emoji, por
exemplo) é recusado, em vez de virar `¿`.

**Tudo grava na hora**, e o que deu certo é dito em cima da lista. Excluir pede confirmação na própria
linha, e ela avisa quando a coluna também some da 9815. Se a gravação falhar, o erro aparece ao lado do
botão, e a conta montada continua lá. Ela também sobrevive a fechar e abrir a janela.

**Para quem tem pouca vista ou pouca prática:**

- fora do editor de fórmula, todo controle das telas tem ao menos 48 px de altura, e nenhum texto fica
  abaixo do tamanho base da leitura escolhida;
- nenhum botão aparece apagado: o que ainda não serve não está na tela;
- **o segundo clique de um duplo clique não vale** logo depois que a tela muda. Sem isso, quem dá duplo
  clique em tudo escolheria, sem ver, o que surge no mesmo lugar;
- a cada pergunta o foco vai a ela, o que serve ao teclado e ao leitor de tela.

Os dois temas, a leitura ampliada, o teclado e o celular seguem
[PADROES_DE_TELA.md](../../plataforma/PADROES_DE_TELA.md).

### 7.1 A API da janela

| Rota | O que faz |
|---|---|
| `GET /api/rentabilidade/colunas-calculadas` | as fórmulas da pessoa: código, nome, ativa, itens (ou o texto original, quando a web não lê) e se é só da web |
| `POST …` | cria |
| `PUT …/{codigo}` | altera nome, itens ou ativa |
| `DELETE …/{codigo}` | exclui |

Exigem o mesmo acesso à tela que a apuração. A matrícula nunca vem do pedido. A tela lê a lista ao abrir
e de novo ao abrir a janela, para enxergar o que a pessoa mudou na 9815.

## 8. Testes

**Sem banco:**

| Script | Prova |
|---|---|
| `rt28` (.cs) | os 41 textos da tabela, lidos como o §4.3 diz; ler e regravar não muda o sentido; o espaço antes do `COUNT` e o `NULLIF` da divisão; texto fora da lista é recusado, inclusive tentativa de SQL; `9815` ou `-9815`; o SQL com contagem igual ao do monitor do R56; **sem contagem, idêntico ao de hoje** nos golden tests que já existem |
| `rt29` (.mjs) | a conta (precedência, parênteses, zero, funções), as mensagens de erro, o rodapé, o NOVOCAMPO, o acesso que falta, o comparativo e o Excel; a conta armada, com todas as sequências de até quatro operações gravadas, lidas de volta e recalculadas |

**Com banco** (o Gabriel roda):

| Script | Prova |
|---|---|
| `rt30` (.mjs) | clientes e mix por RCA contra a exportação do R63, nos 275 RCAs; `Receita Líq. − CMV Liq.` igual ao Lucro Bruto; e o **tempo com e sem Clientes e Mix**, alternados |
| `rt31` (.mjs) | cria, renomeia, desliga e exclui uma fórmula na própria matrícula de quem roda. **Grava na produção**, então só roda com `--gravar`, e termina excluindo o que criou |

**Na 9815**, com uma pessoa que use as duas telas:

- uma conta com divisão criada na web aparece na 9815 e apura;
- com uma fórmula "só na web" gravada, a 9815 apura sem erro e sem a coluna. Conferir também se a
  janela dela a lista: o `.dfm` com a consulta da janela não está no fonte que temos;
- uma exportação com Clientes e Mix, porque o Mix ainda não tem referência.

As três foram feitas no R63, em 28/12/2026: tudo como esperado, e a janela não lista a "só na web".

## 9. Divergências a registrar

Uma entrada nova no [DIVERGENCIAS.md](DIVERGENCIAS.md), escrita junto com o código:

| O que muda contra a 9815 | Tipo |
|---|---|
| Contagem dentro de uma conta | acréscimo |
| Divisão por zero mostra "—"; na 9815 derruba a apuração | número |
| Total das contas no rodapé; a 9815 deixa vazio | acréscimo |
| Conta com custo não aparece para quem não tem o acesso 15; a 9815 mostra, o que revela o CMV e o lucro | restrição |
| Coluna "NOVOCAMPO" aparece com a própria conta no título | forma |
| Excluir grava na hora; na 9815, só no próximo Adicionar | forma |

**Outros documentos:** `AUTENTICACAO.md` e `SCHEMA_BANCO.md` (a `TAB_GER_FORMULA` passa a ser a
segunda tabela em que a API grava, e a primeira que não é nossa), `AGENTS.md` (a exceção, com esta
decisão) e o "Para a web" do R56 no `MEDICOES.md`.

## 10. Ordem de entrega

1. **Mostrar o que já existe:** leitura, contagem, conta, grade, rodapé, comparativo e Excel. Sozinha,
   já faz as 1.150 pessoas verem as colunas delas. Não grava nada.
2. **A janela:** criar, editar e excluir.

## 11. Riscos

| Risco | O que fazemos |
|---|---|
| Contar clientes e produtos em quase toda apuração pesar no banco | o `rt30` mede antes de ligar. A 9815 já faz essas contagens para as mesmas pessoas |
| Uma gravação da web quebrar a 9815 de alguém | texto gerado pela API, os dois formatos do §4.4 e o código `-9815`; conferido na própria 9815 antes de liberar |
| A API de produção ainda usar o `EDI`, que não enxerga a tabela | a chave por base nasce desligada; o usuário da VM já está na lista de conferência antes da `main` |

## 12. A conferir no banco

| O quê | Resposta |
|---|---|
| se existe chave única em `CODFORMULA` | sim, `PK_TAB_GER_FORMULA` (28/12/2026) |
| o conjunto de caracteres do banco | `WE8MSWIN1252`, tamanho em bytes: letra com acento ocupa um dos 30 do nome (28/12/2026) |
| a tabela, a chave e os caracteres no Minas Rural | a conferir antes de ligar a base |
