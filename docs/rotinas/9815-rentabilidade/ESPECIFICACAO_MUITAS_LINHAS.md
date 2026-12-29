# 9815 — Rentabilidade · Especificação dos resultados com muitas linhas e da consulta em partes

> **Estado:** aprovada pelo Gabriel em 29/12/2026. A primeira entrega (§4) está implementada; a segunda (§5), não.
> Completa a [ESPECIFICACAO.md](ESPECIFICACAO.md) (a apuração linear), a
> [ESPECIFICACAO_COMPARATIVO.md](ESPECIFICACAO_COMPARATIVO.md) e a
> [ESPECIFICACAO_COLUNAS_CALCULADAS.md](ESPECIFICACAO_COLUNAS_CALCULADAS.md): o que não está dito aqui segue o que
> está lá.

## 1. Objetivo e critério de aceite

São dois problemas: uma apuração com mais de 100.000 linhas termina em erro, e a consulta de um mês leva de 88 a
123 s quando os dados não estão na memória do banco. O pedido do Gabriel: "não podemos travar nosso usuário, mesmo que
demore muito ele tem que ver o que quer ver".

São duas entregas independentes, cada uma com o seu plano:

| Entrega | O que muda | Muda o SQL? |
|---|---|---|
| **1. Sem limite de linhas** (§4) | as linhas chegam em blocos, com progresso; a tela, a comparação e o Excel aguentam todas | não |
| **2. A consulta em partes** (§5) | o faturamento lê os itens pela data, com os cadastros prontos | sim, atrás de uma chave |

A 1 vem primeiro: acaba com o erro e não depende de medição. A medição da 2 (`rt39`) pode rodar enquanto isso.

**Aceite:**

1. Nenhuma apuração termina em erro por ter linhas demais, nem a comparação de períodos. Nada é cortado, e nenhuma
   pergunta aparece no meio do caminho.
2. Linhas, total, gráfico e planilha são os mesmos de hoje, célula a célula.
3. Enquanto as linhas chegam, a tela mostra o progresso e dá para cancelar. Na planilha também.
4. Um resultado de até 2.000 linhas aparece como hoje, sem nada piscando.
5. A consulta nova dá os mesmos valores da de hoje nos 49 pedidos de homologação que usam o faturamento, e só então é
   ligada. Os outros 5, de venda e de só devolução, não mudam.
6. Com a chave desligada, o SQL é o de hoje, letra por letra.

**Nunca sai resultado cortado.** Se a conexão cair no meio, as linhas parciais são descartadas, a tela diz o motivo e
a grade anterior volta.

## 2. Decisões do Gabriel

| Decisão | Data |
|---|---|
| Acabar com a trava de 100.000 linhas, também na comparação de períodos | 29/12/2026 |
| As linhas chegam em blocos, com progresso e Cancelar, sem pergunta e sem corte | 29/12/2026 |
| Na exportação, avisar que o processo demora mais | 29/12/2026 |
| As colunas calculadas continuam funcionando como hoje | 29/12/2026 |
| Dividir a consulta em partes, lendo os itens pela data; a soma continua no Oracle | 29/12/2026 |
| Buscar à parte os itens com data diferente da nota, com 31 dias de folga para cada lado | 29/12/2026 |
| Com filtro de cliente, RCA, pedido ou NF, procurar pelas notas | 29/12/2026 |
| A consulta nova nasce desligada e só é ligada depois de comparada com a de hoje | 29/12/2026 |
| A devolução, a venda, o estoque e o %Desp ficam como estão; a DRE é outro pedido | 29/12/2026 |
| O filtro pelo título da coluna, pedido por um usuário, é a feature seguinte; a entrega 1 já deixa a estrutura pronta (§4.5) | 29/12/2026 |

**Escolhas feitas ao escrever, confirmadas por ele no mesmo dia:**

1. Fazer em duas entregas, as linhas antes da consulta.
2. Mostrar as primeiras 2.000 linhas enquanto as outras chegam (§4.4).
3. Dar a porcentagem da carga só com a consulta nova. Até lá, a barra mostra a quantidade de linhas (§5.5).
4. Usar o paralelo do Oracle (grau 4, até 8 processos) também nas apurações de um mês. Hoje ele só entra a partir de três
   meses (§5.2).
5. Avisar na exportação a partir de 100.000 linhas (§4.7).

## 3. O que foi medido

Tudo em 29/12/2026. As consultas estão no [TEMPO_DE_RESPOSTA.md](TEMPO_DE_RESPOSTA.md), "A consulta em partes", "Os
itens lidos pela data" e "Quando ler pela data", com todos os valores iguais aos de hoje. São só o faturamento: a
apuração tem também a devolução e o %Desp, que não mudam.

| | Hoje | Com este desenho |
|---|---:|---:|
| Um mês, filial 7, dados fora da memória | 122,8 s (junho) | 14,8 s (julho) |
| Um mês, filial 7, dados em memória | 13,2 s | 6,2 a 8,3 s |
| Três meses, oito filiais | 137,4 s | 77,5 e 93,5 s |
| Um mês, um fornecedor | 48,4 s | 14,0 s |
| Um mês, três produtos | 98,0 s | 12,5 s |
| Um dia ou uma semana, dados em memória | 6,4 a 6,9 s | 5,9 a 7,2 s |
| Um mês, oito filiais, por cliente e produto: 478.886 linhas | erro do limite | 1ª linha em 6,5 s, última em 12,8 s |

Do lado da tela e da API, com linhas fictícias de 27 números e de 4 a 6 textos:

| | Hoje | Com este desenho |
|---|---:|---:|
| Navegador: guardar 300 mil linhas | 312 MB | 71 MB |
| Navegador: guardar 1,4 milhão de linhas | não medido | 328 MB, e 0,4 s para ordenar |
| Planilha | 30 mil linhas: 7,7 s e 1.178 MB | 300 mil linhas: 11,6 s e 406 MB |
| API, na comparação: guardar 300 mil linhas de um período | 402 MB | 125 MB |

## 4. Entrega 1 — Sem limite de linhas

A API manda as linhas à medida que o Oracle as entrega, e o navegador guarda todas.

| Alternativa | Por que não |
|---|---|
| Buscar as linhas no Oracle conforme a pessoa desce | o Oracle soma tudo antes de devolver a primeira linha: cada pedaço repetiria a consulta inteira, e os números poderiam mudar entre um e outro |
| Guardar o resultado na API e servir pedaços | ordenar, exportar e as colunas calculadas teriam de ser refeitos no servidor, o resultado expiraria, e a memória é a mesma da DRE |
| Só aumentar o limite | a API guarda o resultado inteiro antes de mandar, e a planilha de hoje já não aguenta 100.000 linhas |

### 4.1 As linhas em blocos

Hoje o repositório lê todas as linhas antes de devolver a primeira. Ele passa a entregar cada uma assim que a lê, e o
serviço as junta em **blocos de 2.000**. Uma fila de até 4 blocos liga a leitura ao envio: se a rede atrasar, a leitura
espera. A API guarda menos de 20 MB por apuração, e não o resultado inteiro.

- O total é somado linha a linha, com as contas e a ordem do `RodapeDaRentabilidade` de hoje.
- O %Desp continua rodando ao mesmo tempo que a consulta. O envio só começa com ele pronto, porque o %LB−%DE de cada
  linha depende dele.
- O `aguarde` de 15 em 15 segundos vale até o fim do fluxo, e o tempo limite de 2.400 s cobre a apuração inteira.
- O registro da apuração no log ganha a quantidade de linhas e o tempo até a primeira e até a última.

### 4.2 O fluxo

O pacote `resultado` sai. No lugar dele vêm três:

| Pacote | Quando | O que traz |
|---|---|---|
| `inicio`, `aguarde`, `falha` | como hoje | como hoje; a `falha` também pode vir depois de alguns blocos |
| `cabecalho` | a primeira linha chegou do banco, ou a consulta acabou sem nenhuma | colunas, %Despesas, data do estoque, filtro aplicado, base e total de linhas (`null` quando não se sabe, §5.5); na comparação, também o %Despesas e a data do estoque do outro período |
| `linhas` | a cada 2.000 linhas | as linhas; na comparação, também as métricas do outro período |
| `fim` | acabou | o rodapé (os dois, na comparação) e a quantidade de linhas enviadas |

A tela só aceita o resultado com o `fim` e com a quantidade igual à que chegou. A base da sessão é conferida no
`inicio` e no `cabecalho`.

Quem estiver com a tela aberta durante a atualização do servidor vê "A conexão foi encerrada" na apuração seguinte, até
recarregar a página.

### 4.3 A comparação de períodos

Para pôr dois períodos lado a lado, a API precisa guardar um deles. Hoje guarda os dois. Passa a guardar **só o
comparado**, já no texto que vai para a tela:

1. lê o comparado inteiro e o guarda pela chave dos agrupamentos;
2. o principal passa em blocos, e cada linha leva as métricas do seu par;
3. no fim saem as linhas que só o comparado tem, com zero no principal.

A ordem, os zeros e a recusa de chave repetida são os da `JuncaoDosPeriodos` de hoje, e cada total é somado antes da
junção, como hoje. Com o `PeriodosEmParalelo` ligado, as duas consultas correm juntas, e o principal espera o comparado
para começar a sair.

A memória passa a ser a única trava: 436 bytes por linha do comparado, ou cerca de 0,4 GB para um milhão de linhas. A
comparação já não aceita agrupar por Data, Pedido nem NF, os agrupamentos que mais geram linhas.

### 4.4 A tela durante a carga

| Fase | O que aparece |
|---|---|
| 1. O banco calculando | o cartão de hoje, com o relógio e o Cancelar |
| 2. As linhas chegando | as primeiras 2.000 linhas na grade e, em cima dela, a barra com o Cancelar: "120.000 linhas carregadas" ou, quando o total é conhecido (§5.5), "120.000 de 480.000 linhas (25%)" |

- O cartão da fase 1 fica até o fim se a fase 2 durar menos de meio segundo.
- As primeiras 2.000 linhas são as de maior Receita Líquida (na comparação, a do período principal), que é a ordem em
  que a grade abre. Elas já trazem as colunas calculadas e rolam, e no fim delas a grade diz: "As outras linhas aparecem
  quando a carga terminar."
- **Em dois casos não há prévia**, porque as primeiras linhas a chegar não seriam as primeiras da grade: quando a pessoa
  escolheu outra ordem na apuração anterior, que a grade guarda, e no agrupamento por Data, em que o banco manda pela data.
  Neles o cartão da fase 1 fica até o fim, com a contagem das linhas.
- O número da barra muda no máximo quatro vezes por segundo, e a grade não se redesenha a cada bloco: isso deixaria a
  rolagem travando.
- **O total, a ordenação, o gráfico, o Exportar, o botão Colunas e o Colunas calculadas ficam desligados até o fim**,
  com o motivo no `title`. Todos dependem do resultado inteiro.
- Quando termina, a rolagem fica onde estava. Cancelar devolve a grade anterior, como hoje.

O aviso de "Apuração pesada", que aparece **antes** de consultar, continua como está.

### 4.5 Como o navegador guarda as linhas

Cada coluna vira um vetor: o número ocupa 8 bytes, e o texto é uma referência a uma lista sem repetição. A grade, a
ordenação, o gráfico, a comparação, as colunas calculadas e a planilha deixam de receber uma lista de linhas e passam a
pedir a célula pela linha e pela coluna.

- Ordenar produz só a lista das posições, sem copiar linha nenhuma.
- **A grade, o gráfico e a planilha usam sempre as linhas em exibição**, que são uma lista de posições, e nunca "todas as
  linhas". Hoje as duas coisas são iguais. Com o filtro pelo título da coluna (§8), a lista fica menor, e nenhum dos três
  precisa mudar.
- A variação da comparação não é guardada: é calculada quando a célula é pedida.
- A largura de cada coluna continua saindo de todas as linhas (`larguraEmCaracteres`), acumulada enquanto elas chegam.
- A grade anterior e a nova ficam juntas na memória durante a carga, porque é isso que permite cancelar e voltar. A
  anterior é solta quando a nova termina.

### 4.6 A grade

Ela já desenha só as linhas visíveis, e isso não muda. Uma coisa precisa mudar: **o navegador não aceita uma tabela mais
alta que 33,5 milhões de pixels** (medido no Chrome 156). São cerca de 1,27 milhão de linhas, ou 850 mil com a leitura
ampliada, e menos ainda com a escala do Windows acima de 100%. Dali em diante as últimas linhas ficariam inalcançáveis.

Por isso a altura para em **15 milhões de pixels**, cerca de 566 mil linhas. Acima disso a rolagem fica proporcional:
cada giro da roda anda um pouco mais, e a última linha continua sendo a última.

### 4.7 A planilha

O ExcelJS monta a planilha inteira na memória. A Rentabilidade passa a usar um **gravador próprio, sem biblioteca
nova**: ele escreve as linhas em blocos de 1.000 e as comprime com o `CompressionStream`, que já vem no navegador. No
protótipo, 2.000 linhas reabertas no SheetJS e no ExcelJS saíram sem célula diferente, e o bloco mais longo ocupou a tela
por 22 ms.

- **O conteúdo e a aparência não mudam:** cabeçalho, formatos, negrito, larguras, painel congelado, ordem da tela, colunas
  calculadas e rodapé.
- **Um caminho só**, para planilha pequena ou grande. A DRE continua no ExcelJS.
- **Progresso** no lugar do botão: "Gerando a planilha… 60%", com Cancelar.
- **Acima de 100.000 linhas**, um aviso ao lado do progresso: "São 480.000 linhas: pode demorar, e o arquivo será
  grande." É só um aviso, sem pergunta. No protótipo, 300 mil linhas deram um arquivo de 76 MB. Ele aparece também antes de
  começar, na escolha das colunas ([ESPECIFICACAO.md](ESPECIFICACAO.md) §6.5), com "Com menos colunas, é mais rápido."
  Medido com 268 mil linhas inventadas: 33 colunas, 11,7 s e 64 MB; 10 colunas, 3,5 s e 21 MB.
- **Acima de 1.048.576 linhas**, o limite do Excel por aba, o resto continua em outras abas ("Rentabilidade 2",
  "Rentabilidade 3"), com os títulos repetidos e o Rank em sequência. O total fica na última.

### 4.8 As colunas calculadas

Nada muda na regra nem na gravação. A conta de cada linha só usa as colunas da própria linha, que estão todas no
navegador.

| Situação | Como fica |
|---|---|
| Durante a carga | as primeiras 2.000 linhas já mostram a coluna; criar e mudar contas espera o fim |
| Depois da carga | como hoje: ordenar por ela, mudar a conta e exportar. Calcular 300 mil linhas leva 0,1 s |
| Total da coluna | como hoje, com os totais do rodapé |
| Contagens (Clientes, Mix) | continuam vindo do banco; ligar uma nova pede outra apuração, como hoje |

Cada coluna calculada custa mais 8 bytes por linha.

### 4.9 O que sai da configuração

`Rentabilidade:LimiteDeLinhas` e `RENTABILIDADE_LIMITE_DE_LINHAS` deixam de existir, no código, no `appsettings.json`, no
`docker-compose.yml` e no `.env.docker.example`. Uma variável que sobre num `.env` é ignorada.

## 5. Entrega 2 — A consulta em partes

### 5.1 A forma

Só o ramo do faturamento muda, nos tipos Faturamento e Resultado. Ele devolve **as mesmas colunas, com as mesmas fórmulas
e na mesma ordem**. A devolução, a venda, o estoque, o %Desp e as somas de fora ficam como estão.

Hoje são 30 tabelas numa junção só. No ramo novo elas ficam em blocos:

```sql
SELECT <as mesmas colunas de hoje>
  FROM (SELECT … FROM PCNFSAID NFS, PCMOV MV, PCMOVCOMPLE MVC   -- itens com data dentro do período
         UNION ALL
        SELECT … <itens com data nos 31 dias antes>             -- só na leitura pela data (§5.3)
         UNION ALL
        SELECT … <itens com data nos 31 dias depois>) F,        -- idem
       (SELECT … <produto>) CP, (SELECT … <cliente>) CC, (SELECT … <RCA>) CR,
       PCPLPAG PL, PCREGIAO REG
 WHERE F.CODPROD = CP.CODPROD AND F.CODFILIAL = CP.CODFILIAL AND F.CODCLI = CC.CODCLI
   AND F.CODUSUR = CR.CODRCA AND F.CODPLPAG = PL.CODPLPAG AND F.NUMREGIAO = REG.NUMREGIAO
```

| Bloco | Tabelas |
|---|---|
| F, a nota e o item | `PCNFSAID`, `PCMOV`, `PCMOVCOMPLE` |
| CP, o produto | `PCPRODUT`, `PCPRODFILIAL`, `PCFORNEC` (o fornecedor e o principal), `PCEMPR` (o comprador), `PCDEPTO`, `PCSECAO`, `PCCATEGORIA`, `PCSUBCATEGORIA`, `PCDISTRIB` |
| CC, o cliente | `PCCLIENT` (o cliente e o principal), `PCATIVI`, `PCCIDADE`, `PCPRACA`, `PCROTAEXP`, `TAB_CATEGORIA_CLI` e a lista de clientes especiais |
| CR, o RCA | `PCUSUARI`, `PCSUPERV`, `PCGERENTE` |
| Soltas | `PCPLPAG`, `PCREGIAO` |
| Só quando usadas | `PCEMPR` (emitente), `PCCOB`, `PCCARREG` e `PCEMPR` (motorista), `PCPEDC` |

- **As junções obrigatórias ficam todas**, mesmo as de colunas que ninguém pediu. Uma nota cujo cliente não tem praça
  cadastrada some hoje, e continua sumindo.
- **As cinco últimas são opcionais** (`(+)`), e só entram com o agrupamento Emitente, Cobrança, Motorista ou Origem da
  venda, ou com a contagem de motoristas. Sem elas nenhuma linha some e, com a chave única, nenhuma se repete. O `rt39`
  confere as chaves.
- **O complemento é lido em todos os itens:** 18 itens de novembro têm FECP sem ter ST.

### 5.2 Os dois caminhos

| Caminho | Quando | Como lê |
|---|---|---|
| **Pela data** | o normal | lê de uma vez os itens dos meses do período e os casa com as notas |
| **Pelas notas** | há filtro de cliente, RCA, pedido ou NF | acha as notas do filtro e busca os itens de cada uma pelo índice |

Quem só enxerga o próprio RCA (sem o acesso 22) vai sempre pelas notas. Os outros filtros (produto, fornecedor, cliente
principal, praça, GA…) vão pela data.

**O caminho é indicado ao Oracle.** Deixado por conta dele, só o preparo leva de 5 a 7 s, contra 1,6 a 3,5 s. Pela data,
a indicação é a que o rt35 e o rt36 mediram:

```
LEADING(NFS MV MVC) FULL(MV) USE_HASH(MV) USE_NL(MVC)
USE_HASH(CP) USE_HASH(CC) USE_HASH(CR) USE_HASH(PL) USE_HASH(REG)
NO_PUSH_PRED(CP) NO_PUSH_PRED(CC) NO_PUSH_PRED(CR) PARALLEL(NFS 4) PARALLEL(MV 4) PARALLEL(MVC 4)
```

Na forma final ela se divide: `NFS`, `MV` e `MVC` dentro do bloco F, os cadastros na junção de fora. É essa divisão que
o `rt39` mede.

Pelas notas, saem o `FULL(MV) USE_HASH(MV) USE_NL(MVC)` e a data do item. Uma lista grande de códigos não é problema: no
pior caso, buscar assim **todas** as notas de três meses e oito filiais levou 105,3 s, contra 77,5 e 93,5 s pela data.

**Os processos** seguem o `Oracle:GrauDeParalelismo`, em qualquer período: um mês, que hoje não usa paralelo, passa a usar.
O `Rentabilidade:MesesParaParalelizar` continua valendo só para a consulta de hoje. Sem paralelo (grau 0 ou 1, ou período
menor que o `Oracle:MesesParaParalelizar`, que hoje é 1), tudo vai pelas notas: com um processo só, ler um mês pela data
levou de 34 a 51 s.

### 5.3 Os itens com data diferente da nota

Ler pela data exige dizer a data do item, e ela nem sempre é a da nota. Entre os 20.000 itens examinados com outra data,
690 eram de notas válidas, de 2022 a 2025, com diferença de −6 a 2 dias. Dizer só a data do período os perderia.

Por isso o bloco F tem três pedaços, que não se sobrepõem: o período, os 31 dias antes dele e os 31 dias depois. Os dois
últimos leem só o índice da data (`DTMOV`, `NUMTRANSVENDA`), casam com as notas do período e vão à tabela apenas para o
que sobrar, que quase sempre é nada. Essa peça ainda não foi medida: é a primeira coisa que o `rt39` mede (§6).

- Pelas notas isso não é preciso: o índice da nota acha o item com qualquer data.
- **Antes de ligar, o `rt39` examina todas as notas da base:** nenhum item válido pode estar a mais de 31 dias da nota, nem
  sem data. Se houver algum, a folga cresce até cobri-lo.

### 5.4 Cada opção da tela na consulta nova

| Opção | Onde entra |
|---|---|
| Filiais, período, tipos de venda, pedido, NF | na nota |
| CFOP, %ICMS, região | no item |
| Produto | no item e no bloco do produto |
| Cliente, RCA | na nota e no bloco de cada um |
| Fornecedor, fornecedor principal, comprador (e os acessos 10 e 21) | no bloco do produto |
| Cliente principal, ramo, praça, cidade, rota, pessoa física ou jurídica | no bloco do cliente |
| Cliente especial | o bloco do cliente marca quem é especial; NÃO, APENAS e SIM usam a marca como hoje, com a exceção dos tipos de venda 5 e 10 |
| GG, GA (e os supervisores liberados) | no bloco do RCA |
| Tipo Resultado | a filial do RCA vai no bloco do RCA; a da nota segue as filiais liberadas (DIVERGENCIAS nº 3) |
| FCont, CKT | trocam as mesmas fórmulas de hoje; o FCont continua sem cliente especial, tipo de venda e seção sem custo |
| CBS e IBS | a mesma conta, só na base que os desconta |
| Contagens das colunas calculadas | continuam na soma de fora, sobre as mesmas colunas |

### 5.5 O total de linhas

Com a chave ligada, nos tipos Faturamento e Resultado, a barra mostra a porcentagem. O `SELECT` de fora ganha um
`COUNT(*)` na mesma janela que já soma o resultado inteiro para o %P. RL (`OVER (PARTITION BY '')`). O número não vai para
a grade.

Nos outros casos, a barra mostra só quantas linhas chegaram: chave desligada, venda, só devolução e toda comparação de
períodos.

### 5.6 A chave

| Chave | Padrão | No Docker |
|---|---|---|
| `Bases:<base>:RentabilidadeEmPartes` | `false` | `RENTABILIDADE_EM_PARTES_EPOCA` e `RENTABILIDADE_EM_PARTES_MINAS_RURAL` |

Fica ao lado da `ColunasCalculadas`, fora das `Regras`, porque não muda número. Desligada, o SQL é o de hoje.

### 5.7 Como ligar, e como voltar

A chave só é ligada na Época quando:

1. todos os pedidos do `rt41` derem os mesmos valores, linha a linha, com os números comparados até a 8ª casa;
2. a soma dos tempos for menor que a de hoje, e nenhum pedido ficar mais de 5 s mais lento sem explicação;
3. quatro apurações ao mesmo tempo (`rt42`) terminarem antes das quatro de hoje;
4. o `rt14` e o `rt27` baterem com a chave ligada.

Linhas empatadas na Receita Líquida podem trocar de lugar entre si, como já pode acontecer hoje entre duas apurações.

**O Minas Rural fica para depois.** A `PCMOV` de lá pode não ser dividida por mês, e aí a leitura pela data não compensa: a
chave só liga depois de medida naquela base.

**Para voltar:** `false` e reiniciar a API. A consulta de hoje continua no código, porque é ela que os testes provam contra o
texto da 9815.

## 6. Testes

### Entrega 1, sem banco

| Script | Prova |
|---|---|
| `rt37` (.cs) | os pacotes e a ordem deles; 0, 1, 2.000 e 2.001 linhas; falha e cancelamento no meio; a leitura espera quando o envio atrasa; o rodapé somado linha a linha e a junção compacta iguais aos de hoje, com chave repetida, nulo, espaço no fim, o mesmo código escrito 1 e 1,0 e linha de um lado só |
| `rt38` (.mjs) | a tela junta os blocos; quantidade diferente, conexão cortada e outra base viram falha; a barra com e sem total; quando há prévia e quando não há; a mesma célula, ordem, gráfico, comparação e coluna calculada de hoje |
| `rt21` | a rolagem proporcional: a primeira e a última linha alcançáveis com 100 mil, 600 mil e 2 milhões de linhas |
| `rt23` | a planilha nova igual à de hoje, célula a célula, reaberta em dois leitores; duas abas; cancelar no meio |
| `rt12`, `rt16`, `rt19`, `rt20`, `rt22`, `rt25`, `rt26b`, `rt29`, `rt32` e os autotestes do `rt14` e do `rt27` | os que já existem, com os pacotes novos e sem o limite |

Os scripts que falam com a API passam a ler os pacotes por uma função só, no `_apurar.mjs`.

**Na tela:** 500 mil linhas fictícias, com rolagem até o fim, ordenação e exportação; os dois temas, a leitura ampliada,
1366 px e celular; e um resultado pequeno, que não pode mudar em nada. **Com o banco,** o Gabriel repete o `rt14` e o `rt27`
e apura o caso que deu o limite.

### Entrega 2

| Script | Quando | O que faz |
|---|---|---|
| `rt39` (.sql) | antes do código | mede a forma final e confere os dados: a tabela abaixo |
| `rt40` (.cs) | sem banco | com a chave desligada, o SQL dos 54 pedidos é o de hoje, e com ela o dos 5 de venda e de só devolução também; nos outros 49, as mesmas colunas na mesma ordem, nenhuma junção obrigatória a menos, e cada linha do §5.4 no lugar certo, com e sem os acessos |
| `rt41` (.cs que gera o .sql) | com a chave pronta | roda a de hoje e a nova, com o SQL que a API montaria, na mesma foto do banco; compara e mostra os dois tempos |
| `rt42` (.mjs) | antes de ligar | quatro apurações ao mesmo tempo, com a chave desligada e ligada |

O que o `rt39` decide:

| Mede ou confere | Decide |
|---|---|
| a consulta inteira, com os três pedaços do §5.3 e a contagem do §5.5, contra a forma já medida, em um e em três meses | se ficarem mais de 20% mais lentos, os dois pedaços de 31 dias viram ramos à parte |
| um ano com um RCA e com um cliente: pelas notas, com e sem paralelo, e pela data | fica o jeito mais rápido; se pela data ganhar, a regra do §5.2 sai |
| por Origem da venda e por Motorista, que trazem tabelas a mais | se elas também precisam de indicação de caminho |
| itens válidos a mais de 31 dias da nota, ou sem data | o tamanho da folga |
| código nulo na `cliente_especial` | hoje um nulo ali deixaria de fora quase todas as vendas; a consulta nova teria de fazer o mesmo |
| chave repetida em `PCEMPR`, `PCCOB`, `PCCARREG` e `PCPEDC` | se elas podem ficar de fora quando não são usadas |

O `rt41` roda os 49 pedidos do `cenarios.json` que usam o faturamento e mais estes, em partes de uns dez minutos:

- um mês com itens válidos de outra data, que o `rt39` aponta;
- um ano com um RCA, um ano com um cliente, um pedido e uma NF;
- um mês, oito filiais, por cliente e produto, com quase 480 mil linhas;
- os acessos 10, 21 e 22 e os supervisores liberados, que o usuário do Gabriel não tem restritos;
- as 25 contagens das colunas calculadas ligadas.

## 7. Riscos

| Risco | O que fazemos |
|---|---|
| A consulta nova perder ou repetir um item | é o que o `rt41` procura, e a chave nasce desligada |
| Um item novo aparecer a mais de 31 dias da nota, depois de ligada | entre os itens examinados, nenhum passou de 6 dias. A conferência do `rt39` pode ser repetida a qualquer momento |
| Várias pessoas apurando ao mesmo tempo: pela data, cada apuração usa até 8 processos e lê do disco até 2 GB por mês de período, com oito filiais. A de hoje leu 1,6 GB no mesmo recorte | cada uma dura menos que hoje, e o banco aceita 640 processos. O `rt42` mede quatro juntas antes de ligar |
| Resultado grande demais para a memória do computador de quem apura | 1,4 milhão de linhas ocupa 328 MB. Se a aba cair, só ela cai |
| Uma comparação enorme esgotar a memória do servidor, que atende também a DRE | um período de um milhão de linhas usa 0,4 GB. O log mostra a quantidade de linhas de cada apuração |
| A conexão com o Oracle ficar aberta enquanto as linhas são enviadas | é uma por apuração, de um pool de 20. O log mostra quanto durou |
| A rede de quem apura ser lenta: 300 mil linhas são 124 MB, ou 10 s numa rede de 100 Mbps | a barra mostra o progresso. Se incomodar, comprimir os blocos é um passo à parte |
| O gravador próprio gerar um arquivo que o Excel estranhe | o `rt23` reabre em dois leitores, e o Gabriel abre um arquivo no Excel antes da entrega |

## 8. O que fica de fora

- O filtro pelo título da coluna, como o da grade da 9815 (`ORIGEMPED = WEB`): é a feature seguinte. Na 9815 o total
  acompanha o filtro; aqui ele vem pronto da API, com todas as linhas, e o filtro vai ter de refazê-lo na tela.
- A devolução em partes: ganha pouco (de 21,2 para 12,5 s em três meses e oito filiais).
- A leitura pela data na DRE: é outro pedido, com medição própria.
- Guardar resultados em tabela do Oracle, e qualquer índice ou mudança em tabela do Winthor.

## 9. O que muda nos outros documentos

Junto com o código de cada entrega:

- **Entrega 1:** a ESPECIFICACAO (§3.7, §4.1, §4.2, §6.2, §6.3, §6.5 e o risco das "centenas de milhares de linhas"), a
  ESPECIFICACAO_COMPARATIVO (o limite e os pacotes), a ESPECIFICACAO_COLUNAS_CALCULADAS (a tela durante a carga), o
  DEPLOY_DOCKER, o PARALELISMO, os comentários do `appsettings.json`, o `docker-compose.yml` e o `.env.docker.example`.
- **Entrega 2:** a ESPECIFICACAO (§3.2 e §3.7), o TEMPO_DE_RESPOSTA (os tempos e "Como reverter"), o DEPLOY_DOCKER, o
  PARALELISMO e os três arquivos de configuração. **O padrão do compose ganha do `appsettings.json`:** os dois mudam juntos.

O DIVERGENCIAS não muda, porque nenhum número muda.

## 10. A conferir

| O quê | Quando | Para quê |
|---|---|---|
| A memória livre do servidor (`free -h`) | antes de publicar a entrega 1 | saber quantas linhas uma comparação aguenta |
| O `rt39` | antes de programar a entrega 2 | fechar as escolhas da tabela do §6 |
