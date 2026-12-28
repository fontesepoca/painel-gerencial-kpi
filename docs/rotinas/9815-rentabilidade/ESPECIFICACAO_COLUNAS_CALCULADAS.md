# 9815 — Rentabilidade · Especificação das colunas calculadas

> **Estado:** aprovada pelo Gabriel em 28/12/2026 e implementada pelo
> [PLANO_COLUNAS_CALCULADAS.md](PLANO_COLUNAS_CALCULADAS.md), que diz o que ele decidiu onde esta
> especificação não fixou. Falta a conferência com o banco e com a 9815 (§8: `rt30`, `rt31` e a própria 9815).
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

**Não há duas contagens iguais ligadas.** A 9815 põe o campo no SELECT de dentro uma vez por contagem
ligada; com duas de Clientes, a apuração da pessoa lá cai (ORA-00918). Criar, editar ou ligar a segunda
é recusado: "Já há uma coluna ligada que conta Clientes, e a 9815 não aceita duas iguais." Uma conta que
usa Clientes não entra nessa regra, porque a 9815 não a lê.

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

Aberta pelo botão **Colunas calculadas**, na barra da grade, ao lado de Tela cheia e Exportar. Usa a
moldura e as cores dos modais dos filtros. O esboço interativo foi mostrado em 28/12/2026.

```
┌ Colunas calculadas ─────────────────────────────────────── × ┐
│ Suas colunas                                                 │
│ [x] Clientes      contagem de clientes               ✎  🗑   │
│ [x] Mix           contagem de produtos               ✎  🗑   │
│ [x] Venda/cliente Receita Líq. ÷ Clientes  só na web ✎  🗑   │
├──────────────────────────────────────────────────────────────┤
│ Nova coluna                        ‹  Linha 1 da grade  ›    │
│ ┌──────────────────────────────────────────────────────────┐ │
│ │ [Receita Líq.]   ÷   [Clientes]                          │ │
│ │  3.624.679,88            91                              │ │
│ └──────────────────────────────────────────────────────────┘ │
│ Receita Líq. ÷ Clientes                          39.831,65   │
│ + − × ÷ ( )                                                  │
│ Buscar: receita, clientes…                                   │
│ Colunas: Receita Bruta · Abat./Desc. · Devolução · …         │
│ Contagens: Clientes · Mix · Pedidos · Notas · …              │
├──────────────────────────────────────────────────────────────┤
│                             Limpar        Adicionar coluna   │
└──────────────────────────────────────────────────────────────┘
```

**A conta mostra os números de uma linha real.** Embaixo de cada parte fica o valor dela na linha
escolhida, e ao lado o resultado. As setas trocam a linha. É como a pessoa confere a conta antes de
salvar, em vez de descobrir na grade. Antes da primeira apuração a conta aparece sem números; uma
contagem ainda não apurada mostra "apure para ver".

**Montar.** Clique na coluna, no operador ou digite: números, operadores e parênteses pelo teclado,
`Backspace` apaga o último item, e a busca acha a coluna pelo nome, com ou sem acento. Clicar numa parte
da conta a remove. As colunas que o acesso não mostra não são oferecidas. As funções que já existem numa
fórmula aparecem como partes da conta; a janela não oferece novas.

**Erros dizem o que falta:** `Falta um operador entre "Receita Líq." e "Clientes"`, `Falta fechar o
parêntese`. Nada é salvo com erro, nem com uma busca pela metade ou um número malfeito no campo.

**O nome já vem sugerido**, com a própria conta em até 30 caracteres, e se troca direto na lista. O
nome sugerido usa `÷`, `×` e o hífen comum: o banco é `WE8MSWIN1252`, que não tem o `−`. Um nome com
caractere que o banco não guarda (um emoji, por exemplo) é recusado, em vez de virar `¿`.

**Tudo grava na hora:** adicionar, renomear, ligar, desligar, excluir. O rodapé não tem Aplicar nem
Cancelar, e a janela só fecha. Excluir pede confirmação na própria linha, e ela avisa quando a coluna
também some da 9815. Se a gravação falhar, a linha volta ao que era, com o erro ao lado.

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
| `rt29` (.mjs) | a conta (precedência, parênteses, zero, funções), as mensagens de erro, o rodapé, o NOVOCAMPO, o acesso que falta, o comparativo e o Excel |

**Com banco** (o Gabriel roda):

| Script | Prova |
|---|---|
| `rt30` (.mjs) | clientes por RCA contra a exportação do R56, nos 275 RCAs; `Receita Líq. − CMV Liq.` igual ao Lucro Bruto; e o **tempo com e sem Clientes e Mix**, alternados |
| `rt31` (.mjs) | cria, renomeia, desliga e exclui uma fórmula na própria matrícula de quem roda. **Grava na produção**, então só roda com `--gravar`, e termina excluindo o que criou |

**Na 9815**, com uma pessoa que use as duas telas:

- uma conta com divisão criada na web aparece na 9815 e apura;
- com uma fórmula "só na web" gravada, a 9815 apura sem erro e sem a coluna. Conferir também se a
  janela dela a lista: o `.dfm` com a consulta da janela não está no fonte que temos;
- uma exportação com Clientes e Mix, porque o Mix ainda não tem referência.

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
