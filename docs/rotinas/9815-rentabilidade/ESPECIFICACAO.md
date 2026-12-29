# 9815 — Rentabilidade · Especificação da fatia 1 (linear)

> **Estado:** aprovada em conversa em 21/12/2026; a fatia 1 está implementada e a rodada final na Época
> foi feita em 23/12/2026 (o que falta está no [README](README.md#estado)). Atualizada na mesma data com o que foi construído.
> Desenho feito sobre o [LEVANTAMENTO_FONTE.md](LEVANTAMENTO_FONTE.md) e as medições R01–R59
> ([MEDICOES.md](MEDICOES.md)). Onde esta spec diz "como a 9815", a regra exata, com linha do
> fonte e cenário que a prova, está no levantamento: aqui não se repete fórmula.

## 1. Objetivo e critério de aceite

Levar para a web a apuração **linear** da aba 2-Vendas › 2.3-Rentabilidade da 9815, com os
mesmos números da rotina Delphi — **inclusive nos pontos que parecem defeito** (regra do projeto,
27/08/2026) —, salvo o que está decidido no [DIVERGENCIAS.md](DIVERGENCIAS.md).

**Aceite:** para cada cenário linear medido, o SQL gerado pela web é o do monitor (por `diff`
normalizado) e a grade da web bate com a exportação da 9815 ao meio centavo, linha a linha e no
rodapé.

## 2. Escopo

### Entra nesta fatia

| Área | O que entra |
|---|---|
| Opções | 1 Tipo análise (FATURAMENTO, VENDA, SÓ DEVOLUÇÃO, RESULTADO) · 2 Situação da venda · 5 Período (só linear) · 6 Mostra cli. esp. (SIM / NÃO / APENAS) com FCont · 7 Deduzir devolução com CKT · 8 Tipo cliente · 33 Tipo de venda (as 15 condições) · 10 Limite de colunas do gráfico |
| Filiais | as da sessão, só do banco local (DIVERGENCIAS nº 2) |
| Agrupamentos | os 37, com as subopções 7.1 CNPJ, 7.2 Categoria do cliente, CPF do RCA e Exclusivo do fornecedor principal |
| Filtros por dimensão | os que a 9815 tem (levantamento §4), valendo **mesmo sem o agrupamento marcado** |
| Grade | as 27 colunas (29 na base que desconta a CBS e o IBS, [DIVERGENCIAS nº 10](DIVERGENCIAS.md#10-cbs-e-ibs-descontados-da-receita-líquida)), rodapé com as contas da 9815, %Despesas no cabeçalho, estoque quando cabe |
| Gráfico | colunas da receita líquida dos N primeiros, só com menos de dois agrupamentos (como a 9815) |
| Exportação | `.xlsx` da grade, com cabeçalho de filtros e rodapé |
| Acessos | 10, 15, 17, 20, 21, 22, 48 do `PCCONTROI` e PCLIB 3 e 7, aplicados na API |
| Login | por tela: entra quem tem a DRE **ou** a Rentabilidade |

### Fica para as próximas fatias

Comparativa (com as divergências nº 5 e nº 6), curva ABC, impressão, colunas calculadas,
preferências de coluna (o equivalente da `tab_grid_control`). A Comparativa veio depois, com a
[ESPECIFICACAO_COMPARATIVO.md](ESPECIFICACAO_COMPARATIVO.md): até ela, o modo "Comparar períodos"
aparecia no menu do Período como "em breve" (decisão do Gabriel em 22/12/2026; §6.1). As colunas
calculadas têm a [ESPECIFICACAO_COLUNAS_CALCULADAS.md](ESPECIFICACAO_COLUNAS_CALCULADAS.md).

### Não entra (decidido)

| | Por quê |
|---|---|
| Período OFF / Tempo Real desligado | DIVERGENCIAS nº 1; na 9815 dá erro (R17) |
| Filiais de outra base, por dblink | DIVERGENCIAS nº 2 |
| `tab_log_exec_rotina` | a web só lê, como a DRE (ESPECIFICACAO da DRE, item 4). Desde 22/12/2026 o usuário Oracle é o `EPCTI`, que pode escrever: quem garante a leitura é o código ([AUTENTICACAO.md](../../plataforma/AUTENTICACAO.md)) |

## 3. Arquitetura

Módulo novo no molde da DRE, descoberto por reflexão
([ARQUITETURA.md](../../plataforma/ARQUITETURA.md)).

```
api-new-kpi/
├── Application/Features/Rentabilidade/
│   ├── RentabilidadeModule.cs
│   ├── RentabilidadeService.cs
│   ├── CatalogoDeDimensoes.cs        as 37 dimensões, uma lista só
│   ├── MontadorRentabilidade.cs      pedido → SQL (função pura)
│   ├── AcessosDaRentabilidade.cs     PCCONTROI + PCLIB, lidos a cada apuração
│   ├── RodapeDaRentabilidade.cs      totais com as contas da 9815
│   └── Dtos/RentabilidadeDtos.cs
├── Domain/Interfaces/IRentabilidadeRepository.cs
├── Infrastructure/Persistence/
│   ├── Queries/RentabilidadeQueries.cs
│   └── Repositories/RentabilidadeRepository.cs
└── Controllers/RentabilidadeController.cs

client-new-kpi/
├── app/rentabilidade/page.tsx (+ componentes da rota)
├── hooks/useRentabilidade.ts
├── lib/ (montagem do pedido, formato, exportação, janela da grade)
└── types/rentabilidade.ts
```

### 3.1 Catálogo de dimensões

Uma entrada por dimensão, e é a **única** lista: o montador, a validação, o endpoint de opções e a
tela leem dela. Cada entrada declara:

| Campo | Exemplo (17 - RCA) |
|---|---|
| Código e rótulo da 9815 | `17`, "RCA" |
| Colunas de agrupamento | `CODRCA, RCA` |
| Posição fixa na grade | a ordem do levantamento §4 (Filial → … → Tributação), **não a do clique** |
| Filtro | lista de códigos (com lupa), texto, combo ou nenhum |
| Esconde o estoque? | sim para cliente, geografia, data, RCA (`:15332-15697`) |
| Acesso que restringe | 22 (sem ele, só o próprio `codusur`) |
| Subopções | CPF |

### 3.2 Montador

Função pura `(pedido, acessos, hoje, %Desp) → sql`, sem banco; as regras da base entram depois, pelo
`RegrasDaBase.Aplicar`. Reproduz a
montagem da 9815 em Tempo Real: blocos de faturamento, venda e devolução, o bloco de estoque, o
agregador e o SELECT externo das 27 colunas (levantamento §2 e §3).

- **Regras por base** entram como marcadores (`@@SECAO_SEM_CUSTO@@`, `@@DEPTO_FORA_DO_ESTOQUE@@`,
  `@@FORNECEDOR_FORA_DO_ESTOQUE@@`), trocados pelo `RegrasDaBase` antes de executar; marcador que
  sobrar dá erro de sintaxe no Oracle, nunca um `1601` calado
  ([BIFURCACAO_DE_BASES.md §5](../../plataforma/BIFURCACAO_DE_BASES.md)).
- **Divergências** viram trechos isolados e nomeados: nº 3 (RESULTADO só com as filiais liberadas)
  e nº 4 (APENAS filtra também a devolução).
- **O %Desp entra como literal de três casas** (`PERC_LB - 33.516`), como na 9815 — é número que
  o servidor calculou, não texto do usuário. Quando roda em paralelo (§3.7) ele não entra no SQL.
- **Sem bind: valores validados e formatados pelo servidor.** Nenhum filtro da tela é texto livre:
  códigos (só dígitos), %ICMS (decimal), datas e listas fixas entram como literal. O golden test
  compara o texto do SQL com o do monitor, e o ODP.NET não aceita lista em bind de `IN`.

### 3.3 Percentual de despesas

Consulta própria, como na 9815: um bloco por filial, **um** percentual para todas (§10 nº 27),
sempre no período linear, ignorando o "Deduzir devolução" (§10 nº 25) e os filtros (§10 nº 18).
Só roda com o acesso 17.

### 3.4 Acessos

Lidos a cada apuração (`PCCONTROI` com `codrotina = 9815`, e `PCLIB`), não do token: mudança
de acesso vale na próxima apuração, sem novo login.

| Acesso | Na API |
|---|---|
| 10 | sem ele, `CODFORNEC IN` os do PCLIB 3; lista vazia → apuração recusada com a razão |
| 15 | sem ele, CMV, CMV dev., CMV líq., LB, %LB e %MKP não vêm nas `colunas`; FCont recusado |
| 17 | sem ele, sem %Despesas e sem %LB−%DE; a consulta do %Desp nem roda |
| 20 | sem ele, sem o bloco de estoque |
| 21 | sem ele, `COD_COMPRADOR = matrícula` |
| 22 | sem ele, `CODRCA = codusur`, filtro de RCA travado |
| 48 | sem ele, CKT recusado |
| PCLIB 7 | `codigon = 9999` = todos; senão restringe `CODGA` — **só com o filtro de RCA vazio** (§10 nº 16, reproduzido) |

A tela recebe em `/opcoes` o que pode mostrar; a API **não confia** nisso e reaplica tudo na
apuração.

### 3.5 Rodapé

Calculado na API, para a tela e a exportação lerem o mesmo número (levantamento §3 "Rodapé",
medido no R01):

- somas nas colunas de valor e quantidade;
- %Desc = ΣDesc/ΣRB · %Dev = ΣDev/ΣRB · %LB = ΣLB/ΣRL;
- **%P.RL e %P.Est. = a soma das linhas**, e não 100 fixo (100,0003 e 100,0001 no R22 exportado);
- **%MKP = ΣLB / ΣCMV Dev. × 100** (§10 nº 7 — o defeito é reproduzido);
- **Pz. Médio = média simples das linhas** (§10 nº 14);
- Pr.Unit, Pr.CX e %LB−%DE em branco.

### 3.6 Combinações que a 9815 não apura

A 9815 monta SQL inválido e mostra o erro do Oracle. A web **recusa antes da consulta da apuração**, com a
razão em português — o resultado é o mesmo (nenhum número), sem o erro técnico:

| Combinação | Na 9815 | Fonte |
|---|---|---|
| RESULTADO + deduzir NÃO + estoque | falta `union all` | §10 nº 3 |
| VENDA + agrupar por CFOP, %ICMS ou Tributação | `ORA-01789` (R43) | §10 nº 17 |
| SÓ DEVOLUÇÃO + deduzir NÃO | sem ramo nenhum no `FROM`: erro do Oracle (pelo fonte, não medido) | [DIVERGENCIAS nº 7](DIVERGENCIAS.md#7-pedidos-que-a-9815-não-apura-são-recusados-antes-de-consultar) |

Entra no [DIVERGENCIAS nº 7](DIVERGENCIAS.md#7-pedidos-que-a-9815-não-apura-são-recusados-antes-de-consultar)
como forma, não como número.

### 3.7 O tempo da consulta

A consulta é a da 9815, provada contra o monitor (golden tests, §7). O tempo se ganha sem mudar
número, por duas chaves da seção `Rentabilidade` do appsettings
([PARALELISMO.md](../../plataforma/PARALELISMO.md#na-rentabilidade-rotina-9815-sub-aba-23)):

- `PercentualEmParalelo` — o %Desp roda ao mesmo tempo que a consulta principal, e o %LB−%DE é
  calculado na API;
- `MesesParaParalelizar` — o hint `PARALLEL`, preso às tabelas do faturamento, entra nos períodos
  longos (ligado em `3` meses).

As medições estão no [TEMPO_DE_RESPOSTA.md](TEMPO_DE_RESPOSTA.md).

Não há limite de linhas: a API entrega o resultado em blocos, sem guardá-lo inteiro (§4.1). Nunca sai resultado cortado.

## 4. API

Rotas sob `api/rentabilidade`, com `[Authorize(Policy = Politicas.Rentabilidade)]` e
`[FiliaisDaSessao]`.

| Rota | Devolve |
|---|---|
| `GET /opcoes` | as filiais do cadastro que estão na sessão (agrupadas como na janela da 9815; as da sessão que o cadastro exclui não vêm, e vão para o log), os 15 tipos de venda, o catálogo de dimensões, o que o usuário pode ver e usar, os padrões da tela (FATURAMENTO, NÃO, SIM, `CPF,CNPJ`, `1,3,5,6,8`, 10) |
| `GET /busca/{dimensao}?q=` | código e nome para a lupa, já restrito pelos acessos 10, 21 e 22 |
| `POST /apuracao` | fluxo NDJSON |

### 4.1 Fluxo da apuração

Como o lote da DRE (`LoteDeDetalhe`): cada pacote sai com `FlushAsync`, cabeçalho
`no-transform`.

| Pacote | Quando | Conteúdo |
|---|---|---|
| `inicio` | na hora | base, momento de início |
| `aguarde` | depois de 15 s sem outro pacote | segundos decorridos |
| `cabecalho` | quando o banco começa a responder | ver 4.2 |
| `linhas` | a cada 2.000 linhas | ver 4.2 |
| `fim` | no fim | ver 4.2 |
| `falha` | erro, também no meio das linhas | mensagem para a tela; detalhe técnico só no log |

Cancelar no front aborta o fetch; o `CancellationToken` cancela o comando no Oracle. O tempo limite
da consulta (também quando o Oracle o devolve como ORA-01013) é `falha`, com a orientação de reduzir
o período. A tela confere a base do `inicio` e a do `cabecalho` contra a da sessão, como a DRE, e
recusa a que for outra.

### 4.2 O resultado, em blocos

```jsonc
// cabecalho
{ "colunas": [{ "chave": "RECEITA_BRUTA", "rotulo": "Receita Bruta", "tipo": "valor", "casas": 2 }],
  "percentualDespesas": 33.516,        // null sem o acesso 17
  "estoqueApuradoEm": "2026-11-30",    // null quando o estoque não entra
  "filtroAplicado": { /* o pedido normalizado, para o resumo e a exportação */ },
  "base": { /* BaseDto */ },
  "total": null,                       // quantas linhas virão; null enquanto a API não souber antes
  "comparacao": null }                 // ESPECIFICACAO_COMPARATIVO §4.3
// linhas
{ "linhas": [["", 6890, "WAGNER LUIZ PACHECO- DIST.CAPITAL", 5341475.53, /* … */]], "comparado": null }
// fim
{ "quantidade": 7289, "rodape": [null, null, null, 38903669.88, /* … */], "rodapeDoComparado": null }
```

- A tela confere a `quantidade`: se vieram menos linhas, ou se o fluxo acaba sem o `fim`, é erro, e nenhum número aparece.

- `linhas` são **arrays alinhados às `colunas`**, não objetos: com milhares de linhas, repetir
  os nomes dos campos dobra o tráfego.
- Só as colunas permitidas vêm, já na ordem fixa.
- O Rank não vem: a tela numera as linhas na ordem em que as mostra (§6.3).
- Valores com a precisão do Oracle; o arredondamento é só de exibição.

### 4.3 Validação (400 com a razão)

Período obrigatório e fim ≥ início · pelo menos um agrupamento · dimensões e filtros só do
catálogo · códigos só com dígitos, até 18 por código e até 1.000 códigos por filtro · filiais dentro da sessão (`[FiliaisDaSessao]`) · as
combinações da 3.6 (a do estoque depende do acesso 20 e chega como `falha` no fluxo).

## 5. Login por tela

- Cada tela exige a 9815 (`PCCONTRO`), ao menos uma filial no `PCLIB` e os seus controles: DRE =
  controle 3; Rentabilidade = controles 2 **e** 19 (`UBase.pas:26391-26394`). Falta de permissão
  não barra o login: só a tela não aparece.
- O token leva a claim `rotina` com as telas liberadas (a Rentabilidade é o valor
  `9815-rentabilidade`); `Politicas.DreGerencial` e `Politicas.Rentabilidade` cobram cada uma a sua.
- A barra de módulos mostra só as telas da claim; a Rentabilidade entra num módulo **Vendas**.
- Detalhes em [AUTENTICACAO.md](../../plataforma/AUTENTICACAO.md).

## 6. Tela

Segue o [PADROES_DE_TELA.md](../../plataforma/PADROES_DE_TELA.md): `<ControlesDeExibicao />`
pela casca, tokens de cor nos dois temas.

### 6.1 Cabeçalho de filtros (no padrão da DRE) e os dois modais

Aprovado pelo Gabriel em 22/12/2026, a partir de um protótipo ("seguir o padrão do DRE"; "vamos
trabalhar com modais no lugar de expandir filtros"). **Substitui** a barra de duas linhas com
painéis que abriam na página (tarefa 20b), que por sua vez substituíra os três blocos abertos da
primeira versão (tarefa 20).

- **O cartão de filtros da DRE**, com as mesmas peças e o mesmo desenho — o rótulo em cima de
  cada campo, a altura de controle, a grade `.grade-filtros` (uma coluna no celular, duas a
  partir de 640px, **uma linha só a partir de 1360px**, nas duas leituras; medido em 1360 e
  1366, ver o comentário no `globals.css`):

  `FILIAL [7, 12 ▾] · PERÍODO [▥][01/11/2026] → [30/11/2026][🕒] · OPÇÕES [Faturamento  (2) ⚙]
  · AGRUPAR E FILTRAR [Filial › RCA › Produto  (1) ⚙] · [limpar] [▶ Apurar]`

  **Opções vem antes de Agrupar e filtrar**, na tela e na ordem do Tab (pedido do Gabriel em
  22/12/2026: "ele deve aparecer primeiro no fluxo"); cada campo manteve a largura que tinha.

  Os números entre parênteses são **balões azuis**, o do menu Exibição da DRE
  (`components/ui/ContagemDeAlteracoes`, compartilhado; pedido do Gabriel em 22/12/2026): quantas
  escolhas daquele modal saíram do padrão sem estarem à vista no campo. Com zero, não aparecem;
  o leitor de tela ouve a frase ("2 opções alteradas").

  - **Filial** é o seletor da DRE (`components/ui/SeletorDeFiliais`, compartilhado): um botão
    que abre a lista com "Todas" e "Nenhuma" dentro; mostra até três números na ordem do
    cadastro, depois a contagem; os nomes ficam no `title`, e empresa · unidade · UF no `title`
    de cada filial.
  - **Período**, como o da DRE: o botão de modo à esquerda, duas datas de dia, o relógio dos
    atalhos à direita (`components/ui/MenusDoPeriodo`, compartilhado). O menu de modo tem
    "Período" ("Um intervalo de datas, como na 9815.") e **"Comparar períodos"** ("Dois períodos
    lado a lado, com a variação entre eles."), que abre a segunda linha de datas
    ([ESPECIFICACAO_COMPARATIVO §5.1](ESPECIFICACAO_COMPARATIVO.md#51-o-filtro)). Os atalhos são a lista e os nomes da DRE em datas de
    dia, com uma diferença: o **"Mês atual" vai do dia 1 até hoje** (na DRE, até ontem), porque a
    Rentabilidade apura em Tempo Real (DIVERGENCIAS nº 1); no dia 1 ele é o próprio dia.
  - **Opções** — um campo-botão com o tipo de análise e o balão com **quantas opções** do modal
    diferem do padrão do `/opcoes` (situação da venda,
    cliente especial, FCont, deduzir devolução, CKT, tipos de cliente, tipos de venda, colunas no
    gráfico) — opção escondida e esquecida não muda os números sem nada à vista dizendo por quê.
    A conta compara o significado: nos tipos de cliente e na situação da venda, nenhum marcado e
    todos marcados são o mesmo filtro e não contam; nos tipos de venda, nenhum (os 15) difere do
    padrão 1, 3, 5, 6, 8 e conta. O tipo de análise não entra no balão: o campo o mostra. **Com o
    FCont ligado, cliente especial e tipos de venda não contam**: a consulta da 9815 não os usa nesse
    modo. Abre o modal "Opções".
  - **Agrupar e filtrar** — um campo-botão que mostra a cadeia das dimensões marcadas **na
    ordem das colunas da grade** (a ordem fixa da 9815, nunca a do clique; o fornecedor
    principal com o Exclusivo sai "Fornec. princ. (exclusivo)"), truncada, com a cadeia inteira
    e os filtros no `title`; à direita, o balão com **quantos filtros a pessoa digitou** (os
    travados não contam: estão no padrão, e o cadeado os mostra; as dimensões marcadas também
    não, porque a cadeia já as mostra; nem o do fornecedor principal com o Exclusivo ligado); um **cadeado** quando algum filtro é fixado pelos
    acessos (na cor de aviso; na negativa quando é o fornecedor sem liberação), com as razões no
    `title`. Sem dimensão:
    "Escolha as dimensões", esmaecido. Abre o modal "Agrupar e filtrar".
  - **Apurar**, o botão da DRE (`components/ui/BotaoApurar`, compartilhado). Avisa antes quando
    a combinação é pesada (mais de uma filial em mais de um mês, ou agrupamento por pedido ou
    NF). O que impede apurar fica no `title` dele e, à vista, **uma vez só**: no bloco inicial
    quando não há resultado, na barra do resultado quando há — ligado ao Apurar pelo
    `aria-describedby`.
  - **Limpar** ("Limpar filtros (volta ao padrão)"), um botão de ícone — uma vassoura varrendo,
    e não uma lixeira (pedido do Gabriel em 22/12/2026) — **à esquerda do Apurar**, da mesma
    altura: volta tudo ao padrão do `/opcoes`, **sem pedir confirmação**.
    **Só se habilita com algo fora do padrão** (pedido do Gabriel em 22/12/2026: "se a pessoa
    não tiver marcado nada deixe desabilitado") — filial, período, tipo de análise, dimensão,
    filtro digitado ou opção; compara o significado, como o balão das opções, e os filtros
    travados estão no padrão. Desabilitado também enquanto apura. Desabilitado com
    `aria-disabled`, e não `disabled`: depois do clique ele se apaga, e o foco fica nele em vez
    de cair no `<body>`; o `title` diz por que está apagado.
- **Os dois modais** — `<dialog>` nativo com `showModal()`, como os da DRE: título ligado pelo
  `aria-labelledby`, cabeçalho com o ×, rodapé com Cancelar e Aplicar, **cabeçalho e rodapé
  fixos e só o corpo rolando** (até 85% da altura, 95% da largura). **Editam um rascunho:**
  Aplicar grava; Cancelar, o × e o `Esc` descartam; clique no fundo não fecha (um clique sem
  querer jogaria fora o que foi marcado). Ao fechar, o foco volta ao campo que abriu.
  - **Agrupar e filtrar:** a busca no alto (onde o foco começa; acha a dimensão pelo rótulo,
    sem acento nem maiúscula, ou pelo código da 9815) e a linha "Marque para virar coluna; o
    filtro ao lado vale mesmo desmarcado. As colunas saem na ordem da 9815."; abaixo, as 37
    dimensões em grupos com título (Cliente, Produto, Geografia, Equipe, Documento, Fiscal), em
    colunas que se ajustam à largura, cada uma com caixa de marcar, o filtro ao lado e a lupa
    onde o catálogo a tem. A razão de cada filtro travado aparece em texto, na linha dele. **Com o
    Exclusivo ligado, o filtro e a lupa do fornecedor principal ficam travados**, com a razão embaixo:
    o filtro é a lista de exclusivos das filiais. O que estava digitado não vai no pedido e volta ao
    campo quando o Exclusivo é desligado. A
    lista da lupa abre fora do corpo que rola (abaixo do botão quando cabe, senão acima; sem
    caber em nenhum lado, do lado maior, com a altura presa e a rolagem própria), e o `Esc` nela
    fecha só a lista. **Quando a rolagem do corpo tira o botão da área visível, a lista fecha**
    (seguindo o botão, ela flutuaria por cima do cabeçalho, do rodapé ou do fundo do modal); o
    foco que estava nela volta ao botão.
  - **Opções:** uma linha por opção, o rótulo à esquerda e os controles à direita — tipo de
    análise (os quatro), situação da venda (só habilitada em VENDA, como na 9815, com a razão à
    vista nos outros tipos), cliente especial (com FCont só com o acesso 15), deduzir devolução
    (com CKT só com o 48), tipo de cliente, tipos de venda (os 15) e colunas no gráfico.
- Subopções só aparecem com o pai marcado. O que o usuário não tem acesso não aparece; filtro
  forçado aparece preenchido e travado, com a razão.
- **A barra do resultado**, como a da tabela da DRE. O que foi pedido (filiais, período, tipo,
  agrupamentos) **não** se repete nela — está no cabeçalho de filtros (Gabriel, 22/12/2026). À
  direita, discretos e em pares rótulo/valor, o que a apuração devolveu (%DESPESAS, ESTOQUE DE,
  LINHAS, APURADO EM), a **Tela cheia** — a grade cobre a página, como a tabela da DRE, e o mesmo
  botão ou o `Esc` voltam — e o Exportar. À esquerda, quando os filtros do cabeçalho
  já não são os da apuração na tela, "Os filtros mudaram desde esta apuração. Apure de novo
  para atualizar." — comparando o significado, como o balão das opções (nos tipos de cliente e
  na situação da venda, nenhum marcado e todos marcados são o mesmo filtro e não acendem o
  aviso; as colunas no gráfico também não, §6.4). Quando a apuração teve o Exclusivo e **não há
  fornecedor exclusivo cadastrado** nas filiais, a barra diz que ele não filtrou nada e que saíram
  todos: é o que a 9815 faz, sem avisar. Na análise por Venda, com a CBS e o IBS zerados, ela diz que os pedidos
  ainda não os têm ([DIVERGENCIAS nº 10](DIVERGENCIAS.md#10-cbs-e-ibs-descontados-da-receita-líquida)). Antes da
  primeira apuração não há barra: o bloco inicial orienta, e durante ela o aviso da §6.2 ocupa
  o lugar.

### 6.2 Durante a apuração

Aviso no desenho da espera da DRE (cartão centralizado: pontos, relógio, barra indeterminada e
explicação), com **Cancelar**. Quando as linhas começam a chegar, as 2.000 primeiras aparecem na grade, com a contagem e o
Cancelar numa barra em cima dela ([ESPECIFICACAO_MUITAS_LINHAS.md](ESPECIFICACAO_MUITAS_LINHAS.md) §4.4). A grade anterior fica esmaecida, com o aviso centralizado sobre ela, até a nova chegar; se
a apuração falhar, ela continua utilizável. Com a grade em tela cheia, o aviso fica por cima dela, com
o Cancelar à mão.

### 6.3 Grade

- Ocupa a tela; cabeçalho e rodapé fixos; colunas de agrupamento presas na rolagem horizontal.
- **Desenha só as linhas visíveis** (linhas de altura fixa), escrito no projeto, **sem
  biblioteca nova**. Acima de 15 milhões de px de altura (umas 566 mil linhas, ou 380 mil na leitura ampliada) a rolagem é proporcional, porque o
  navegador não aceita uma tabela muito mais alta.
- Números com `tabular-nums`, negativos entre parênteses, as casas decimais da grade Delphi.
- Rodapé com largura que caiba o total (a 9815 corta: R58, `5.113.796,59` no lugar de
  15.113.796,59).
- Ordem padrão: receita líquida decrescente (o `ORDER BY` da 9815). Clicar no cabeçalho reordena,
  localmente; o Rank é a posição na ordem atual.

### 6.4 Gráfico

Painel recolhível abaixo da grade: colunas da receita líquida dos N primeiros (opção 10), em
**SVG próprio**, só com menos de dois agrupamentos (`:16521-16529`). O N é o "Colunas no gráfico" de
agora: mudá-lo redesenha o gráfico, sem nova apuração.

### 6.5 Exportação

Gravador próprio, em blocos (`lib/planilha.ts`), com o progresso, o Cancelar e a continuação em outras abas acima do limite do Excel
([ESPECIFICACAO_MUITAS_LINHAS.md](ESPECIFICACAO_MUITAS_LINHAS.md) §4.7): o resultado exibido, com o Rank e as colunas no formato da tela,
**as linhas na ordem da tela** (a que o cabeçalho clicado deixou) e o rodapé na última linha. O
cabeçalho descreve o pedido que produziu aquele resultado: base, filiais, período, tipo de análise (e o aviso da Venda sem CBS e IBS, §6.1),
agrupamentos, filtros (e o aviso do Exclusivo sem fornecedor cadastrado, §6.1), **Opções** (só as que diferem do padrão, pela regra do balão da §6.1; sem
nenhuma, "no padrão"), %Despesas, data do estoque (os dois só quando há), ordem e emissão. Nome
`rentabilidade_<agrupamento>_<periodo>.xlsx`.

**A escolha das colunas** (pedido do Gabriel em 29/12/2026). O Exportar abre uma janela com as colunas da planilha, na ordem da grade e com o
Rank na frente, **todas marcadas**: a desmarcada não vai. Vale só para aquela planilha; na vez seguinte todas voltam marcadas. Há Marcar todas e
Desmarcar todas, e sem nenhuma marcada a janela não exporta e diz por quê. Na comparação de períodos, cada métrica fica numa linha, e as três
colunas dela (os dois períodos e a variação) se desmarcam uma a uma. Sem uma coluna:

- o código que perdeu a coluna do nome diz de quem é no título ("Cód. Cliente");
- a palavra Total vai na primeira coluna de texto que sobrou, ou em nenhuma, se só restaram números;
- o cabeçalho do pedido **não muda**: continua com o %Despesas e com a ordem, mesmo sem as colunas de que eles falam.

## 7. Testes e homologação

| Camada | Como | Contra |
|---|---|---|
| Catálogo | unitário: 37 dimensões, posições únicas, toda dimensão com colunas | levantamento §4 |
| Montador | **golden test**: o SQL gerado para cada cenário linear com log comparado ao `referencia-oficial/Rnn/monitor.txt`, normalizando espaços; os trechos das divergências nº 3 e nº 4 contra SQL esperado escrito à mão | R01–R16, R18–R50, R55, R58 |
| Acessos | unitário: cada acesso ausente muda o pedido e as colunas como na tabela 3.4 | levantamento §8 |
| Rodapé | unitário com as linhas do R01: %MKP 1.109,508, Pz. Médio 25,4182 | R01 |
| Validação | as combinações da 3.6 recusadas antes da consulta da apuração | R43 |
| Números | script por cenário (como os `dc*.mjs` da DRE) chamando a API e comparando com o `.xlsx` da 9815, tolerância de meio centavo | exportações dos cenários |
| Tela | no navegador: o cabeçalho numa linha em 1366 nas duas leituras, os dois modais (aplicar, cancelar, `Esc`, foco de volta, a lupa dentro do modal), o limpar, grade com 7 mil linhas, cancelar, exportar, dois temas | R22 / R58 |

**Nunca conectar no Oracle:** os scripts de números chamam a API que o Gabriel sobe; consultas de
apoio são escritas e entregues a ele.

## 8. Riscos

| Risco | Mitigação |
|---|---|
| A base muda entre a exportação da 9815 e a chamada da web (produção viva) | comparar meses fechados (novembro/2026); registrar a hora das duas |
| Agrupamento por NF ou pedido em período longo gera centenas de milhares de linhas | aviso antes de apurar (6.1) e resultado em blocos, da API à planilha (4.1, 6.2 e 6.5) |
| Golden test frágil a espaços e quebras | normalização única, testada; o `diff` mostra a primeira linha diferente |
| Consulta de minutos atrás de proxy | batimento de 15 s (4.1), já provado no lote da DRE |
