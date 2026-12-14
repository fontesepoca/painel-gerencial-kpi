# Simulador de preço: lista de pré-pedidos e exportar para o WinThor (etapa 3 da pré-compra)

**Situação:** implementada em 11/12/2026 (plano `docs/superpowers/plans/2026-12-11-simulador-exportar-pre-pedido.md`)
e conferida em 14/12/2026: o 44266 virou a sugestão 42651, igual à regra da 9815 (sp59), e o pedido foi
importado no WinThor. Quem cancela o exportado é a 275 (Gabriel, 14/12/2026; SCHEMA_BANCO, dúvida 11).
**Etapa 3 de 4** (1. custo NET e ST de entrada · 2. gravar · **3. lista e exportar** · 4. alterar,
cancelar e imprimir). A etapa 2 está em
[2026-12-11-simulador-gravar-pre-pedido-design.md](2026-12-11-simulador-gravar-pre-pedido-design.md).
As medições e as decisões de 08 a 10/12 estão em
[SCHEMA_BANCO.md › Pré-compra](../../rotinas/simulador-preco/SCHEMA_BANCO.md); esta spec as junta
com as de 11/12.

## 1. Por quê

A web já grava o pré-pedido (etapa 2), mas ele só chega ao WinThor quando alguém o exporta pela
9815. Esta etapa traz para a web a **lista de pré-pedidos** e o **Exportar**, como na 9815: o
comprador vê os pré-pedidos das suas filiais, confere os itens e manda o liberado para o WinThor,
que gera o pedido na rotina 220.

**O sucesso:** uma sugestão de compra exportada pela web é igual, coluna por coluna, à que a 9815
gravaria para o mesmo pré-pedido; e a lista mostra as mesmas linhas, com os mesmos números, que a
lista da 9815 no mesmo período. As exceções estão na seção 9.

## 2. Escopo

**Entra:**
- a página `/simulador-preco/pre-pedidos`: filtros, lista paginada no back-end, itens do
  pré-pedido selecionado e o botão "Exportar para o WinThor";
- os links para ela: no topo do simulador e na mensagem "Pré-pedido N gravado" do carrinho;
- a exportação: `PCSUGESTAOCOMPRAC` (uma por filial), `PCSUGESTAOCOMPRAI` e o `UPDATE` da posição
  no `TAB_PRE_PEDIDO_CAB`;
- a chave que liga a exportação por base.

**Não entra:**
- alterar e cancelar (etapa 4);
- imprimir o pré-pedido (depois, com o tracer da impressão; decisão de 11/12);
- liberar pré-pedido em análise (`'A'`), que exige o controle 30;
- o que a 220 faz com a sugestão (escopo de 08/12: a web vai até o Exportar);
- qualquer escrita em `PC*` fora da `PCSUGESTAOCOMPRAC` e da `PCSUGESTAOCOMPRAI`.

**Anti-objetivos (falhar mesmo funcionando):**
- exportar o mesmo pré-pedido duas vezes (duas sugestões para o mesmo pedido);
- deixar sugestão sem item, ou pré-pedido exportado sem sugestão;
- apagar ou alterar sugestão que não é desta exportação;
- exportar em produção antes da hora;
- a lista mostrar um pré-pedido sem nenhum item numa filial do usuário.

## 3. Pré-requisitos (antes do código)

1. **Bases.** A exportação roda só em homologação (decisão de 08/12). Antes de qualquer código da
   exportação, o Gabriel confirma que a API local aponta para a homologação.
2. **AGENTS.md.** A exceção da etapa 3 já está lá ("aprovada em 10/12/2026 … ainda não
   implementada"). Ela passa a dizer exatamente o que a web faz: `INSERT` na `PCSUGESTAOCOMPRAC` e na
   `PCSUGESTAOCOMPRAI`, e `UPDATE` da posição no `TAB_PRE_PEDIDO_CAB`, numa transação, só nas bases
   com `ExportaPrePedido` ligado; sem o `DELETE` da limpeza (D5). Na feature, como a da etapa 2
   (decisão de 11/12).
3. **sp56 (leitura, homologação):** confirma o que a spec supõe antes do código — as chaves e os
   índices da `PCSUGESTAOCOMPRAC/I` (já medidos na sp45; conferir de novo) e um índice em
   `PCSUGESTAOCOMPRAC.CODEDITAL` (a conferência "já exportado?" usa essa coluna).

## 4. Decisões

| # | Decisão | Quem, quando |
|---|---|---|
| D1 | Lista e Exportar numa **página própria** `/simulador-preco/pre-pedidos` (abordagem A) | Gabriel, 11/12 |
| D2 | A lista entra na etapa 3; **alterar e cancelar** ficam na etapa 4 | Gabriel, 11/12 |
| D3 | **Imprimir** fica para depois, com o tracer da impressão | proposta minha, 11/12 (sem objeção) |
| D4 | **Quem vê:** pré-pedido com ao menos um item numa filial do usuário, de qualquer comprador; filiais do JWT, nunca da requisição | Gabriel, 09/12 |
| D5 | **Sem a limpeza global** da 9815 (`DELETE PCSUGESTAOCOMPRAC` de sugestões órfãs): a web grava cabeçalho e itens juntos e não deixa órfã | proposta minha, 11/12 (sem objeção) |
| D6 | Exporta **um pré-pedido por vez**, o selecionado, como a 9815 | print da 9815, 11/12 |
| D7 | Só exporta pré-pedido **Liberado** (`'L'`); `E`, `C`, `D` e `A` não | Gabriel, 09 e 11/12 |
| D8 | Exportar **não** exige o controle 30 | Gabriel, 09/12 (testado na 9815) |
| D9 | Posições: `L` Liberado, `E` Exportado, `C` Cancelado, `D` Em digitação (visto na 9815, 44207), `A` Em análise (não existe hoje) | Gabriel, 11/12 |
| D10 | A consulta da lista é a da 9815 (tracer de 11/12), **com** as junções sem `(+)` no comprador e no plano: pré-pedido de fornecedor sem comprador ou de plano inexistente não aparece, como lá | regra da casa (mesmos números) |
| D11 | Chave por base **`ExportaPrePedido`**, separada da `GravaPrePedido`: desligada no `appsettings.json` versionado; ligada só no arquivo local da homologação — **revogada em 14/12/2026** (Gabriel): sem chave, gravar, exportar, alterar e cancelar estão sempre ligados; o banco é o da string de conexão do ambiente | proposta minha, 11/12 |
| D12 | Uma transação: trava o cabeçalho (`SELECT … FOR UPDATE`), confere `'L'`, insere sugestões e itens, atualiza o cabeçalho, um `COMMIT` | proposta minha, 11/12 (aprovada com a abordagem A) |
| D13 | `NUMSUGESTAO = MAX + 1` (dividido com o WinThor, como na 9815), até **3 tentativas** no `ORA-00001`, como a gravação | proposta minha, 11/12 |
| D14 | Filtros e página da lista vão na **URL** (não no navegador): período, número e página | pendência do Dev (não guardar dados no navegador) |
| D15 | **Pré-pedido com filiais que o usuário não tem** (ex.: itens na 7 e na 27, usuário só com a 7): como a 9815 — aparece na lista, o total soma **todos** os itens, os itens mostram **todas** as filiais e o Exportar cria a sugestão de **todas** (a consulta e os `INSERT` do tracer não filtram filial) | regra da casa (mesmos números); minha leitura de D4, 11/12 |
| D17 | **Pré-pedido Liberado que já tem sugestão** (`CODEDITAL`) no WinThor: **não exporta e avisa**, sem apagar nada | Gabriel, 11/12 |
| D18 | O filtro de **número respeita o período**, como a 9815 | Gabriel, 11/12 |
| D19 | Os itens mostram **as colunas da grade do simulador que valem para o pedido** (as gravadas), com os rótulos e grupos da grade | Gabriel, 11/12 |
| D16 | As filiais do JWT vêm do `PCLIB` (`CODTABELA = 1`) no login, a mesma fonte que a 9815 usa para o `IN` da lista; a sp59 confere | decisão de 09/12; conferir na sp59 |

## 5. Abordagens consideradas (D1)

| | Como | Por que não / por que sim |
|---|---|---|
| **A. Página própria** (escolhida) | rota nova, link no simulador e na mensagem de gravado | cabem as 15 colunas, a paginação e os itens; não pesa no simulador; é onde alterar, cancelar e imprimir vão morar |
| B. Quadro (modal) no simulador | abre por cima da grade | colunas e paginação não cabem sem rolagem (regra: quadro sem rolagem) |
| C. Aba ao lado da grade | como "Pré-Pedido / Itens" da 9815 | pesa na tela mais pesada (≈ 9.800 linhas) |

## 6. A tela

```
Pré-pedidos                                         [Base: Época Distribuição]   <ControlesDeExibicao/>
Período de emissão [01/12/2026] a [11/12/2026]   Nº pré-pedido [      ]   (Consultar)

 Nº     Posição          Motivo  Comprador   Fornecedor             Plano  Prazo     Total     Lançado         Exportado        Cancelado  Liberado
 44266  ● Liberado               34 AFONSO   234 RECKITT BENCKISER  5      007 dias   712,51   GABRIEL 11/12   —                —          —
 44264  ✓ Exportado              34 AFONSO   234 RECKITT BENCKISER  156    004 dias   223,74   GABRIEL 08/12   GABRIEL 08/12    —          —
                                                                                   ‹ 1 2 3 ›  (50 por página)
── Itens do 44266 ──────────────────────────────────────────────────────────────────────────────────
         Identificação                        | Compra                                               | Entrada |
 Filial  Produto                              | Custo de compra  NET (sem ST)  ST entrada   Qtd. neg. | IPI     | Total
 7       66633 ALVEJ VANISH GEL SACHE 500ML   | 7,125056         7,125056      0,0000 (0%)  100       | 0,00    | 712,51
                                                                             [Exportar para o WinThor · Época Distribuição]
```

- **Filtros (os da 9815):** período de emissão (`TRUNC(DTLANC)` entre as datas; padrão: do dia 1
  do mês até hoje) e número do pré-pedido. Sem filtro de filial na tela: as filiais são as do JWT.
- **Colunas (as da 9815, na ordem dela):** número, posição (ícone + nome), motivo da posição,
  comprador (código e nome), fornecedor (código e nome), plano e prazo (`descrição || ' dias'`),
  total, e lançado / exportado / cancelado / liberado (funcionário e data cada).
- **Total:** `Σ QTPEDIDA × PRFINAL` dos itens, como a 9815.
- **Ordem:** número decrescente. **Paginação** no back-end, 50 por página.
- **Itens do selecionado:** clicar numa linha mostra os itens embaixo (no lugar da aba "Itens" da
  9815). **Com as colunas da grade do simulador, só as que valem para o pedido** (Gabriel, 11/12):
  as que o pré-pedido grava, com os mesmos rótulos, a mesma ordem, os mesmos grupos e o mesmo
  estilo da grade (`colunasDaGrade.ts`):

  | Grupo da grade | Coluna | De onde vem |
  |---|---|---|
  | Identificação | Filial · Produto (código e descrição) | `CODFILIAL`; `CODPROD` + `PCPRODUT.DESCRICAO` |
  | Compra | Custo de compra | `PRCOMPRA` |
  | Compra | NET (sem ST) | `PRNET` |
  | Compra | ST entrada | `VLST`, com o % ao lado: `(1 + PERCIVA) × PERCALIQINT − PERCALIQEXT` |
  | Compra | Qtd. negociada | `QTPEDIDA` |
  | Entrada | IPI | `VLIPI` (R$/un) |
  | — | Total | `QTPEDIDA × PRFINAL`, o mesmo total da lista; com total por filial quando houver mais de uma |

  **Ficam de fora**, porque o pré-pedido não as grava (D4 da etapa 2) e recalcular com os preços de
  hoje mostraria um número que não é o do pedido: estoque, vendas, qtd. bonificada, verba, os
  outros impostos de entrada, custo, saída, preço de venda e Reforma.
- **Botão "Exportar para o WinThor · {base}":** ativo só com um pré-pedido Liberado selecionado e
  a chave da base ligada. Desligado, mostra o motivo no `title` ("só pré-pedido liberado é
  exportado", "a exportação está desligada nesta base"). Clicar abre uma confirmação curta:
  "Exportar o pré-pedido N (fornecedor X, k filiais) para o WinThor? Depois de exportado, só a
  275 cancela o pedido." *(era 220; corrigido pelo Gabriel em 14/12/2026)* [Exportar] [Voltar].
- **Depois de exportar:** a linha vira Exportado (a lista é recarregada), e uma faixa diz
  "Pré-pedido N exportado: sugestões 42650 (filial 7), 42651 (filial 27)."
- **Falhas:** as mesmas mensagens da gravação — 409 "banco ocupado, nada foi exportado, tente de
  novo"; sem resposta (status 0) "não dá para saber se exportou; consulte a lista de novo antes de
  tentar" (a lista mostra a posição real).
- **Os links:** no topo do simulador ("Pré-pedidos") e na mensagem de gravado do carrinho
  ("Ver na lista de pré-pedidos", que abre a página já no número gravado).
- Dois temas; `<ControlesDeExibicao />`; nenhum dado novo no navegador.

## 7. A API

### 7.1 `GET /api/simulador-preco/pre-pedidos?de=2026-12-01&ate=2026-12-11&numero=&pagina=1`

Só leitura. A consulta é a do tracer da 9815 (11/12/2026), com três mudanças que não mudam as
linhas: binds no lugar dos literais; as filiais do JWT no `IN` (a 9815 põe as do login); e a
paginação (`OFFSET … FETCH`, mais um `COUNT(*)` para o total de páginas). `numero` preenchido
filtra `CODPREPEDIDO = :numero` **junto com o período**, como a 9815 (D18). Devolve `PagedResult` com as colunas da seção 6 e a posição crua (`L`, `E`…); o
nome vem do front (D9).

### 7.2 `GET /api/simulador-preco/pre-pedidos/{numero}/itens`

Só leitura. Os itens do pré-pedido, se ele tiver item numa filial do JWT (senão 404, sem dizer que
existe). `TAB_PRE_PEDIDO_ITEM` com `PCPRODUT` (descrição), ordenados por filial e `NROITEM`.

### 7.3 `POST /api/simulador-preco/pre-pedidos/{numero}/exportar`

Sem corpo. Conferências, em ordem, **antes** de abrir a transação:
1. `[Authorize]`, a rotina do simulador no JWT e a matrícula no JWT, como os endpoints de hoje.
2. **Chave:** `ExportaPrePedido` da base da sessão (lida da configuração do servidor, nunca do
   JWT nem da requisição). Desligada: 403.
3. **Visibilidade:** o pré-pedido tem item numa filial do JWT (D4). Senão: 404.

**A transação** (uma conexão, um `COMMIT`; qualquer falha desfaz tudo):
1. `SELECT POSICAO FROM TAB_PRE_PEDIDO_CAB WHERE CODPREPEDIDO = :n FOR UPDATE` — trava o
   cabeçalho. Dois cliques ou dois compradores: o segundo espera e depois lê `'E'`.
2. Posição diferente de `'L'`: desfaz e devolve 200 `{ tipo: "naoLiberado", posicao }`. A tela
   recarrega a lista.
2b. **Já existe sugestão com `CODEDITAL = :n`** (uma exportação da 9815 que parou no meio, ou que
   correu ao mesmo tempo — a 9815 não trava o cabeçalho): desfaz e devolve 200
   `{ tipo: "jaTemSugestao", sugestoes: [{ codFilial, numSugestao }] }` (D17). A tela diz "Já existe
   sugestão no WinThor para o pré-pedido N (sugestão X, filial Y). Confira na 220 antes de exportar
   de novo." Sem esta conferência, o `INSERT` dos itens do tracer, que busca o número por
   `CODEDITAL` + `CODFILIAL`, acharia dois números.
3. `INSERT INTO PCSUGESTAOCOMPRAC (NUMSUGESTAO, CODEDITAL, CODFORNEC, CODFILIAL,
   CODUSUARIOSUGESTAO, DATASUGESTAO)` — **o mesmo `INSERT … SELECT` da 9815**, uma linha por filial
   dos itens, ordenadas por `TO_NUMBER(CODFILIAL)`: `NUMSUGESTAO = NVL(MAX, 0) + ROWNUM`,
   `CODEDITAL = CODPREPEDIDO`, `CODUSUARIOSUGESTAO = CODFUNCLANC` (quem lançou, não quem exporta),
   `DATASUGESTAO = DTLANC` (a data do lançamento). Confere que inseriu tantas linhas quanto filiais.
4. `INSERT INTO PCSUGESTAOCOMPRAI (NUMSUGESTAO, CODPROD, QTSUGERIDA, PCOMPRALIQSUGERIDO)` — o da
   9815: `QTSUGERIDA = QTPEDIDA`, `PCOMPRALIQSUGERIDO = PRNET`, com a junção com `PCPRODUT` e o
   número buscado por `CODEDITAL` + `CODFILIAL`. Confere que inseriu tantas linhas quanto itens do
   pré-pedido (a junção com `PCPRODUT` não pode ter tirado nenhum; se tirou, desfaz e 400 com os
   produtos).
5. `UPDATE TAB_PRE_PEDIDO_CAB SET CODFUNCEXP = :matricula, DTEXP = SYSDATE, POSICAO = 'E'
   WHERE CODPREPEDIDO = :n` — confere 1 linha.
6. Relê as sugestões criadas (`NUMSUGESTAO`, `CODFILIAL`) e faz o `COMMIT`.

**`ORA-00001`** no passo 3 (outro processo pegou o mesmo número): desfaz e recomeça do passo 1,
até 3 tentativas (D13); na 3ª, 409 "banco ocupado, nada foi exportado, tente de novo". Tempo limite
do comando: o mesmo 409. Como na gravação, um `Rollback` que falha não esconde o erro original.

**Respostas:** 200 `{ tipo: "exportado", sugestoes: [{ codFilial, numSugestao }] }`,
`{ tipo: "naoLiberado", posicao }` ou `{ tipo: "jaTemSugestao", sugestoes }`; 400 produto sem cadastro; 403 chave desligada ou rotina; 404
fora das filiais; 409 ocupado.

**Logs:** número do pré-pedido, matrícula, números das sugestões; nunca a string de conexão.

## 8. O front

- `app/simulador-preco/pre-pedidos/page.tsx` e componentes em `components/simulador-preco/`
  (`ListaDePrePedidos`, `ItensDoPrePedido`, `ConfirmarExportacao`), no padrão das telas do
  simulador.
- `types/pre-pedido.ts` ganha a linha da lista, o item e a resposta da exportação; `lib/prePedido.ts`
  ganha `nomeDaPosicao(posicao)`, `podeExportar(linha, chaveLigada)` e o texto do botão
  desligado, testados no node como o resto (sp57).
- Hooks: `usePrePedidos(filtros)` (React Query, chave com os filtros da URL), `useItensDoPrePedido(n)`,
  `useExportarPrePedido()` (mutação sem retry; trava síncrona contra clique duplo, como o
  `QuadroPrePedido`).
- A sessão ganha `exportaPrePedido` como ganhou `gravaPrePedido` (lida no login).

## 9. Divergências da 9815 (entram no `DIVERGENCIAS.md`)

| # | A 9815 | A web | Efeito no WinThor |
|---|---|---|---|
| 8 | antes de exportar, apaga as `PCSUGESTAOCOMPRAC` órfãs de **todos** os pré-pedidos `'L'` | não apaga nada | as órfãs da 9815 ficam até a 9815 exportar de novo; nenhuma é criada pela web |
| 9 | não trava o cabeçalho nem confere a posição dentro da transação | trava e confere `'L'` | nenhum; impede a exportação dupla |
| 10 | `MAX + ROWNUM` sem nova tentativa | o mesmo número, com até 3 tentativas no `ORA-00001` | nenhum |
| 11 | pré-pedido `'L'` com sugestão antiga: a limpeza apaga a órfã e exporta de novo | não exporta e avisa (D17) | o comprador confere na 220 |

## 10. Decididas na revisão (11/12/2026)

- Sugestão já existente: não exporta e avisa (D17).
- Número e período juntos (D18). O link "Ver na lista de pré-pedidos" da mensagem de gravado abre
  com o número e o período do dia da gravação.
- Itens com as colunas da grade do simulador que valem para o pedido (D19).

## 11. Testes e conferência

- **sp56** (SQL, leitura): chaves e índices da `PCSUGESTAOCOMPRAC/I`; índice em `CODEDITAL`.
- **sp57** (node): `nomeDaPosicao`, `podeExportar`, os textos, os filtros na URL.
- **sp58** (node, guarda, como a sp54): o SQL da exportação só escreve na `PCSUGESTAOCOMPRAC`, na
  `PCSUGESTAOCOMPRAI` e no `TAB_PRE_PEDIDO_CAB` (só `POSICAO`, `CODFUNCEXP`, `DTEXP`); nenhum
  `DELETE`; `FOR UPDATE` antes dos `INSERT`; um `COMMIT`; 3 tentativas; a chave `false` no
  `appsettings.json` versionado; os `INSERT … SELECT` iguais aos do tracer (texto normalizado).
- **sp59** (SQL, leitura, depois do teste em homologação): a sugestão da web lado a lado com a
  da 9815 (o 44263 virou a 42643), coluna por coluna; e a lista da web contra a consulta do tracer
  no mesmo período (mesmas linhas, mesmos totais).

## 12. Fica para quem constrói

- O texto exato das mensagens, dentro do que a seção 6 diz.
- Nomes de DTOs, serviço e repositório, no molde da etapa 2 (`PrePedidoService`,
  `PrePedidoRepository`, `PrePedidoQueries`).
- O tamanho da página (50 é proposta).

## Apêndice: o SQL dos tracers da 9815

**Lista** (tracer de 11/12/2026, homologação; período e filiais do usuário como literais):

```sql
 SELECT cab.codprepedido, cab.posicao, forn.codcomprador, com.nome as comprador, cab.codfornec, forn.fornecedor,
        cab.codplpag, pl.descricao || ' dias' as descPrazo, cab.codfunclanc, flanc.nome as FuncLanc, cab.dtlanc,
        cab.codfuncexp, fexp.nome as FuncExp, cab.dtexp, cab.codfunccancela, fcan.nome as FuncCan, cab.dtcancela,
        cab.codfunclibera , fLIB.nome as FuncLibera,  cab.dtlibera, cab.OBS1, cab.OBS2, cab.OBS3, cab.OBS4,
        cab.motivopos, (select sum(qtpedida*prfinal) from TAB_PRE_PEDIDO_ITEM item where item.codprepedido =  cab.codprepedido) as Total
   FROM tab_pre_pedido_cab cab, pcfornec forn, pcempr com, pcparcelasc pl, pcempr flanc,  pcempr fexp,  pcempr fcan,  pcempr fLIB
  WHERE cab.codfornec      = forn.codfornec
    AND forn.codcomprador  = com.matricula
    AND cab.codplpag       = pl.codparcela
    AND cab.codfunclanc    = flanc.matricula (+)
    AND cab.codfuncexp     = fexp.matricula (+)
    AND cab.codfunccancela = fcan.matricula (+)
    AND cab.codfunclibera  = flib.matricula (+)
    AND cab.codprepedido in (select codprepedido from TAB_PRE_PEDIDO_ITEM where codfilial in (7,27,12,24,25,34) )
    AND TRUNC(cab.dtlanc) >= To_Date('01/12/2026','dd/mm/yyyy')
    AND TRUNC(cab.dtlanc) <= To_Date('11/12/2026','dd/mm/yyyy')
 ORDER BY cab.codprepedido desc
```

Antes dela, a 9815 lê o controle 30 (`PCCONTROI`, rotina 9815) — só para o botão Liberar.

**Exportar** (tracer de 08/12/2026, homologação, pré-pedido 44263). A web **não** faz o primeiro
(D5); os outros três, na mesma transação, com bind no lugar do número:

```sql
 DELETE PCSUGESTAOCOMPRAC where codedital in (select codprepedido from tab_pre_pedido_cab where posicao = 'L')
    and numsugestao not in (select numsugestao from PCSUGESTAOCOMPRAI)
 COMMIT

 INSERT INTO PCSUGESTAOCOMPRAC
   (numsugestao, codedital, codfornec, codfilial, codusuariosugestao, datasugestao)
 select (select nvl((select max(numsugestao) from PCSUGESTAOCOMPRAC),0) from dual)+rownum as numsugestao,
       codprepedido, codfornec, codfilial, codfunclanc, dtlanc
   from (
     SELECT distinct cab.codprepedido, cab.codfornec, it.codfilial, cab.codfunclanc, cab.dtlanc
       FROM tab_pre_pedido_cab cab, tab_pre_pedido_item it
      WHERE cab.codprepedido = it.codprepedido
        AND cab.codprepedido in (44263)
     ORDER BY cab.codprepedido, to_number(it.codfilial)
   )

 INSERT INTO PCSUGESTAOCOMPRAI ( numsugestao, codprod, qtsugerida, pcompraliqsugerido)
 SELECT (select numsugestao from PCSUGESTAOCOMPRAC where codedital = it.codprepedido and codfilial =  it.codfilial) as numsugestao,
        it.codprod, it.qtpedida, it.prnet
   FROM tab_pre_pedido_item it, pcprodut pr
  WHERE it.codprod = pr.codprod
     AND it.codprepedido in (44263)
  ORDER BY it.codprepedido, to_number(it.codfilial)

UPDATE tab_pre_pedido_cab SET codfuncexp = 5367, dtexp = SYSDATE, posicao = 'E'
 WHERE codprepedido IN (44263)
 COMMIT
```

O tracer do Exportar também mostra, 46 s antes, uma leitura da `PCFILIAL` (e-mail e remetente da
filial dos itens). Pelo print, é a do bloco de agendamento da **impressão**; a exportação não manda
e-mail. Confirmar com o tracer da impressão (D3).
