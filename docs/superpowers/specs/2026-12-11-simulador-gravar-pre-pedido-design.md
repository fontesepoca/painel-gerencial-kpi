# Simulador de preço: gravar o pré-pedido (etapa 2 da pré-compra)

**Situação:** aprovada pelo Gabriel em 11/12/2026 ("prossiga"), com a D19 e a exportação na etapa 3. **Implementada** em 11/12/2026; primeiro pré-pedido da web: 44266 (homologação). Na gravação vale o ST de entrada pelo `PCEST` (gestor, via Gabriel, 11/12).
**Etapa 2 de 4** (1. custo NET e ST de entrada · **2. gravar** · 3. exportar · 4. lista, editar e
cancelar). A etapa 1 está em [2026-12-10-simulador-custo-net-e-st-entrada-design.md](2026-12-10-simulador-custo-net-e-st-entrada-design.md).
As medições e as decisões de 08 a 10/12 estão em
[SCHEMA_BANCO.md › Pré-compra](../../rotinas/simulador-preco/SCHEMA_BANCO.md), e esta spec só as
junta. Onde ela diz "decidido", a fonte é aquela seção.

## 1. Por quê

Hoje o comprador monta o carrinho no simulador e imprime o termo de negociação, mas o pré-pedido
ainda é digitado de novo na aba Pré-Compra da rotina 9815. Esta etapa grava o pré-pedido direto do
carrinho, nas mesmas tabelas da 9815 (`TAB_PRE_PEDIDO_CAB` e `TAB_PRE_PEDIDO_ITEM`). Assim, a lista,
a exportação e a impressão da 9815 continuam enxergando o pré-pedido como se fosse dela.

**O sucesso:** um pré-pedido gravado pela web é igual, coluna por coluna, ao que a 9815 gravaria
com os mesmos itens. As exceções são as divergências da seção 9.

## 2. Escopo

**Entra:**
- o botão "Gravar pré-pedido" no carrinho, um por fornecedor;
- o quadro do prazo e das observações;
- a conferência da conta na API;
- a gravação do cabeçalho e dos itens;
- a chamada da `STP_VALIDA_CAB_PEDIDO_COMPRA`;
- a retirada dos itens gravados do carrinho;
- a chave que liga a gravação por base.

**Não entra:**
- exportar para a `PCSUGESTAOCOMPRAC/I` (etapa 3): o pré-pedido fica em `'L'`;
- a lista, editar e cancelar (etapa 4);
- liberar pré-pedido em análise (`'A'`), que exige o controle 30;
- qualquer escrita em tabela `PC*`. A `PCFORNEC` não é alterada (decisão de 09/12).

**Anti-objetivos (falhar mesmo funcionando):**
- gravar em produção antes da hora;
- gravar um preço diferente do que o termo mostrou ao fornecedor;
- deixar cabeçalho sem item;
- gravar o mesmo item duas vezes.

## 3. Pré-requisitos (antes do código)

1. **Bases.** A gravação roda só em homologação (decisão de 08/12). Antes de qualquer código da
   gravação, o Gabriel confirma que a API local aponta para a homologação. Ele edita o
   `appsettings.Development.json`, que eu não abro.
2. **AGENTS.md.** As `TAB_PRE_PEDIDO_*` não são `PC*`, mas são do legado da 9815. A exceção de
   escrita (estas duas tabelas e a STP) entra no AGENTS numa branch criada da `main` pelo Gabriel.
   Isso não precisa esperar a `config/api-security`.
3. **A assinatura da STP.** A `STP_VALIDA_CAB_PEDIDO_COMPRA` foi lida na sp44, mas os parâmetros não
   ficaram registrados. A sp52 (seção 8) lê `USER_ARGUMENTS` antes de o código chamá-la, e lê o
   fonte (`USER_SOURCE`) procurando `COMMIT` ativo ou `PRAGMA AUTONOMOUS_TRANSACTION`. Se achar,
   a STP sai da transação e a spec volta ao Gabriel: um `COMMIT` lá dentro gravaria a meio caminho.

## 4. Decisões

| # | Decisão | Quem, quando |
|---|---|---|
| D1 | Um pré-pedido por **fornecedor**, juntando as filiais e os termos desse fornecedor | Gabriel, 08/12 |
| D2 | Mesmo produto na mesma filial mais de uma vez no fornecedor: **bloqueia** e mostra os repetidos lado a lado | Gabriel, 08/12 |
| D3 | `QTPEDIDA` = quantidade **comprada**, inteira e maior que zero. A API recusa o resto, sem arredondar | Gabriel, 08/12 |
| D4 | Verba, bonificação, região, cenário e impostos da Reforma **não** são gravados. `BNF*` = 0 | Gabriel, 08/12 |
| D5 | Quadro ao gravar: plano da `PCPARCELASC` (já no plano do fornecedor), o prazo do termo ao lado (aviso se não bater, sem bloquear) e `OBS1..OBS3` de até 100 caracteres | Gabriel, 09/12 |
| D6 | `OBS4` = `Simulador web :: Pré-Pedido Nro. N` | Gabriel, 09/12 |
| D7 | Gravar não exige o controle 30 | Gabriel, 09/12 |
| D8 | Não faz o `UPDATE PCFORNEC SET CODPARCELA` | Gabriel, 09/12 |
| D9 | Chama a STP depois dos itens, na mesma transação, e relê a `POSICAO` | Gabriel, 09/12 |
| D10 | `QT_SUGERIDA` nula | Gabriel, 09/12 |
| D11 | Alíquotas do ST de entrada do `PCEST` (última entrada) | gestor, 10/12 |
| D12 | **A API refaz a conta** com o banco de hoje e compara com o carrinho. Se algum item mudou, **não grava nada** e mostra antigo × novo | Gabriel, 11/12 |
| D13 | O **IPI %** do carrinho vale como entrada do comprador (0 a 100), como o NET digitado | Gabriel, 11/12 |
| D14 | Depois de gravar, os itens do fornecedor **saem do carrinho** | Gabriel, 11/12 |
| D15 | **Uma chamada por fornecedor**, que confere e grava de uma vez (abordagem A) | Gabriel, 11/12 |
| D16 | Item sempre `TIPOCALCST = 'N'`; sem ST por guia e sem pauta; `PRFINAL = PRCOMPRA` (sp50) | proposta minha, 11/12 |
| D18 | Simulações salvas e itens do carrinho de antes de 10/12 **não têm tratamento próprio**: eram testes do painel web. Se um deles chegar à gravação, a conferência D12 o recusa como "mudou" | Gabriel, 11/12 |
| D19 | **IPI:** no NET digitado, `N × ipi` (sp50 bloco 6: 12 de 12 itens da 9815 dão 5,0000% sobre o `PRNET`); no não digitado, `C × ipi`, como o simulador já faz (sp48: 35728; sp50 7b: 64234 a 3,25%). **O simulador corrige** o NET digitado, que hoje calcula `(N + ST) × ipi` | sp50; aprovada pelo Gabriel, 11/12 |
| D17 | Chave por base `GravaPrePedido`: **desligada** no `appsettings.json` versionado (produção); ligada só no arquivo local da homologação. O botão mostra a base — **revogada em 14/12/2026** (Gabriel): sem chave, gravar, exportar, alterar e cancelar estão sempre ligados; o banco é o da string de conexão do ambiente | aprovado em 08/12 |

## 5. Abordagens consideradas (D15)

- **A, escolhida:** uma chamada por fornecedor. A API confere e grava na mesma transação, e o que
  foi conferido é exatamente o que foi gravado.
- **B:** uma chamada de conferência antes de abrir o quadro, e outra para gravar. Mostra as
  diferenças mais cedo, mas a gravação teria de conferir de novo, porque o banco pode mudar entre
  as duas chamadas.
- **C:** todos os fornecedores numa chamada. Se um falhar, nenhum grava, e o quadro, que é por
  fornecedor, teria de juntar todos.

## 6. A tela

**Carrinho.** Em cada fornecedor, um botão **"Gravar pré-pedido"** com a base da sessão
("Gravar pré-pedido · Época Distribuição"). O fornecedor pode ter vários termos (filiais, regiões
ou cenários), e o botão grava todos juntos (D1). Ele fica bloqueado, com o motivo na dica, quando:
- a base está com a gravação desligada (D17);
- o fornecedor tem produto novo, sem cadastro;

**Quadro do pré-pedido** (sem rolagem, nos dois temas):

```
┌ Gravar pré-pedido ─────────────────────────────── Base: Época Distribuição ┐
│ Fornecedor 234 · NOME DO FORNECEDOR       12 itens · filiais 7 e 27        │
│ Plano de pagamento [ 156 - 28/35/42 DIAS      ▾ ]  Prazo no termo: 28/35/42 │
│   ⚠ o prazo do termo é diferente do plano escolhido   (só quando não bate) │
│ Observação 1 [__________________________________________] 0/100            │
│ Observação 2 [__________________________________________] 0/100            │
│ Observação 3 [__________________________________________] 0/100            │
│                                         [ Cancelar ]  [ Gravar pré-pedido ] │
└────────────────────────────────────────────────────────────────────────────┘
```

- **Plano:** lista da `PCPARCELASC`, já marcando o `PCFORNEC.CODPARCELA` do fornecedor (D5).
  Vem de um endpoint novo de leitura (seção 7.1).
- **"Prazo no termo":** o prazo das condições do termo no carrinho. Com vários termos de prazos
  diferentes, mostra todos.
- **Enquanto grava:** o botão fica desligado (sem duplo clique) e mostra "Gravando…".

**Respostas:**
- **Gravou:** "Pré-pedido **44612** gravado na Época Distribuição." Os itens do fornecedor saem do
  carrinho (D14) e o quadro fecha.
- **Mudou (D12):** o quadro troca o formulário pela lista das diferenças, sem rolagem: o produto, a
  filial, o campo (custo, NET, ST entrada, IPI), o valor do carrinho e o de hoje. Nada foi gravado.
  O comprador fecha, remove o item e adiciona de novo pela grade.
- **Repetido (D2):** lista os repetidos lado a lado (produto, filial, região, cenário,
  quantidade). Nada foi gravado.
- **Em análise:** a STP devolveu `'A'` (hoje impossível, porque o `UPDATE` está comentado).
  "Pré-pedido N gravado em análise; liberar exige o controle 30." Os itens saem do carrinho.
- **Erro:** a mensagem da API. O carrinho fica como estava.

## 7. A API

### 7.1 `GET /api/simulador-preco/planos-de-pagamento?fornecedor=234`

Só leitura. Devolve os planos da `PCPARCELASC` (código e descrição) e o `CODPARCELA` do
fornecedor. Os filtros da lista (planos ativos, etc.) são os da 9815. Se o tracer não os mostrar,
vem a lista inteira, e isso fica anotado.

### 7.2 `POST /api/simulador-preco/pre-pedidos`

**Corpo:**

```jsonc
{
  "codFornec": 234,
  "codPlPag": 156,
  "obs": ["…", "…", "…"],              // até 3, cada uma ≤ 100 caracteres; vazia = nula
  "itens": [{
    "codProd": 66632, "codFilial": "7", "qtd": 50,
    "netDigitado": null,                // número = o comprador digitou o NET (precoNet)
    "percIpi": 0,                       // D13
    // esperado = os campos do carrinho: custoCompra, custoSemSt, vlStEntrada, vlIpi
    "esperado": { "custo": 22.37384, "net": 18.969839, "stEntrada": 3.404001, "vlIpi": 0 }
  }]
}
```

**Conferências, em ordem** (cada uma devolve 400 ou 409 sem tocar no banco):

> **Como ficou (11/12/2026):** repetidos e conta que mudou voltam com **200** e `tipo` (`repetido`, `mudou`), porque o `apiClient` descarta os `dados` de um não-2xx, e é neles que vão as listas. O **409** ficou para o banco ocupado (a 3ª `ORA-00001` seguida ou o tempo limite do comando): nada gravado, "tente de novo".
1. `[Authorize]`, a rotina do simulador no JWT e a matrícula no JWT, como os endpoints de hoje.
2. A **chave da base** da sessão: uma propriedade nova `GravaPrePedido` (padrão `false`) em cada
   base de `Bases` no `appsettings.json`, ao lado de `PreferenciasNoBanco`. Desligada: 403,
   "gravação desligada nesta base". O front sabe dela pelo `GET /api/sessao`, que passa a devolver
   o valor junto com a base.
3. **Formato:** de 1 a 9.999 itens (`NROITEM NUMBER(4)`), `qtd` inteira e maior que zero (D3),
   `percIpi` entre 0 e 100, `netDigitado` maior que zero quando vier, `obs` dentro do tamanho.
4. **Filial** de cada item entre as filiais do JWT. Nunca a da requisição.
5. **Repetidos (D2):** o mesmo `codProd` + `codFilial` duas vezes. Devolve 409, com a lista.
6. **Cadastro:** produto existente, com o `PCPRODUT.CODFORNEC` igual ao fornecedor do pré-pedido e
   com `PCEST` na filial. Isso é uma proposta minha: o banco não tem FK (sp44), então a API confere.
7. **A conta (D12, D13):** para cada item, a API lê do `PCEST` de hoje o `VLULTPCOMPRA`,
   `IVAULTENT`, `ALIQICMS1ULTENT` e `ALIQICMS2ULTENT` e refaz a conta da etapa 1 com o `percIpi` e
   o `netDigitado` recebidos. Compara custo, NET, ST e IPI com o `esperado`, com 6 casas e
   tolerância zero. Qualquer diferença devolve 409, com a lista: produto, filial, campo, carrinho e
   hoje.

**A conta** (a mesma de `client-new-kpi/lib/stEntrada.ts`, 6 casas, decimal exato):

| | NET não digitado (`C = VLULTPCOMPRA`) | NET digitado (`N`) |
|---|---|---|
| IPI | `C × ipi` | `N × ipi` |
| ST | `C × (1 + iva) × int − C × ext` | `(N + N × ipi) × (1 + iva) × int − N × ext` |
| NET | `C − ST` | `N` |
| custo com ST | `C` | `N + ST` |

**Onde a conta roda (proposta minha):** em SQL, na mesma consulta que lê o `PCEST`, com
`ROUND(…, 6)`, o `netDigitado` e o `percIpi` como binds. O `NUMBER` do Oracle é decimal exato,
como o `decimalExato` do front. Assim a conta é testável numa query que o Gabriel roda (sp52),
sem projeto de teste .NET, que seria biblioteca nova.

**A gravação**, numa transação só (`OracleTransaction`), com um `COMMIT` no fim:
1. Número: `SELECT NVL(MAX(CODPREPEDIDO), 0) + 1 FROM TAB_PRE_PEDIDO_CAB`.
2. `INSERT` do cabeçalho (seção 7.3).
3. `INSERT` de cada item, com `NROITEM` de 1 a n na ordem filial e produto. Cada `INSERT` confere
   que gravou 1 linha.
4. A STP, com o número.
5. `SELECT POSICAO` do cabeçalho.
6. `COMMIT`. Devolve `{ codPrePedido, posicao }`.

No `ORA-00001` do passo 2, porque outra pessoa pegou o mesmo número: `ROLLBACK` e tenta de novo,
até 3 vezes, numerando de novo. Qualquer outro erro: `ROLLBACK`, 500 e a mensagem genérica. O log
leva o número, o fornecedor, a matrícula e o erro, nunca a string de conexão.

### 7.3 As colunas

**`TAB_PRE_PEDIDO_CAB`**

| Coluna | Valor |
|---|---|
| `CODPREPEDIDO` | o número do passo 1 |
| `CODFORNEC` | `codFornec` |
| `CODPLPAG` | `codPlPag` (existente na `PCPARCELASC`) |
| `CODFUNCLANC`, `DTLANC` | matrícula do JWT, `SYSDATE` |
| `POSICAO` | `'L'` |
| `OBS1..OBS3` | as observações, nulas quando vazias |
| `OBS4` | `Simulador web :: Pré-Pedido Nro. N` (D6) |
| as outras (`CODFUNCEXP`, `DTEXP`, `CODFUNCCANCELA`, `DTCANCELA`, `MOTIVOPOS`, `CODFUNCLIBERA`, `DTLIBERA`) | nulas |

**`TAB_PRE_PEDIDO_ITEM`** (as casas são as da coluna, sp44)

| Coluna | Valor |
|---|---|
| `CODPREPEDIDO`, `NROITEM`, `CODPROD`, `CODFILIAL` | — |
| `QTPEDIDA` (10,0) | `qtd` |
| `PRCOMPRA` (18,6) | custo com ST + IPI. O `VLULTPCOMPRA` tem ST e **não** tem IPI (sp48: 35728 F7, 112,5 + 10,96875 = 123,46875 = o `PRCOMPRA` da 9815), então o IPI não conta duas vezes |
| `PRNET` (18,6) | NET |
| `PRFINAL` (18,6) | = `PRCOMPRA` (D16; 97,6% dos itens da 9815, sp50) |
| `VLST` (14,4) | ST arredondado a 4 casas. O `PRNET` usa as 6, como a 9815: 22,37384 − 3,404001 = 18,969839 e `VLST` 3,404 |
| `VLIPI` (14,4) | IPI a 4 casas |
| `PERCIVA`, `PERCALIQINT`, `PERCALIQEXT` (10,4) | do `PCEST` (D11) |
| `TIPOCALCST` | `'N'` (D16) |
| `BNFDIN`, `BNFDIN_PERC`, `BNFMERC`, `BNFMERC_PERC` | 0 (D4) |
| `VLFRETE`, `VLSEGURO`, `VLDESPFIN`, `VLOUTRASDESP` e os `_NF`, `VLST_FORANF`, `VLPAUTA` | 0 (sp50: nunca usados, salvo ST por guia e pauta) |
| `QT_SUGERIDA` | nula (D10) |

## 8. O front

- `ItemDoCarrinho` ganha `netDigitado: boolean`, que vem de `compraDaLinha(p, ajuste).netDigitado` em
  `congelarItem`, e **não** de `ajuste.precoNet`. Quando o NET digitado é igual ao do SQL, a linha
  volta ao caminho do SQL e o flag é falso (revisão de 11/12).
  Item sem `custoSemSt` (antigo) não tem tratamento próprio (D18).
- **Correção da etapa 1 (D19):** no NET digitado, o IPI da linha (`calcular`) passa a ser sobre o
  NET, e não sobre `N + ST`. Muda o `vlIpi` e o preço de venda do item com NET digitado **e** IPI.
  Teste: o 64951 F7 do bloco 6 (pré-pedido 44608: NET 18, IPI 5% = 0,9, ST 2,9835).
- `lib/prePedido.ts` (novo, puro, com teste):
  - `itensDoFornecedor(carrinho, codFornec)`;
  - `repetidos(itens)`;
  - `pedidoDeGravacao(carrinho, codFornec, plano, obs)`, que monta o corpo da 7.2;
  - `semOFornecedor(carrinho, codFornec)`, que tira do carrinho os itens do fornecedor e as
    condições dos termos dele.
- Hook `useGravarPrePedido` (React Query `useMutation`) e o componente `QuadroPrePedido`.
- O carrinho continua no `localStorage`, como hoje. Depois de gravar, quem manda é o banco.

**Testes:**
- **sp51** (node): o corpo montado, repetidos, produto novo e a retirada do
  carrinho. Os casos da conta saem de um arquivo JSON compartilhado com a sp52 (65120 F25, 66632
  F7, um NET digitado com IPI).
- **sp52** (SQL, homologação): a assinatura da STP e a conta em SQL contra os mesmos casos.
- **sp53** (SQL, homologação, depois de gravar um pré-pedido de teste): o gravado coluna por
  coluna, ao lado do que a 9815 gravou para os mesmos itens (o 44263 tem o 66632 F7).
- `dotnet build`, `tsc` e `eslint` limpos, e a conferência no navegador, nos dois temas.

## 9. Divergências da 9815 (entram no `DIVERGENCIAS.md` do simulador)

| # | A 9815 | A web | Efeito no WinThor |
|---|---|---|---|
| 2 | grava a cada célula e deixa cabeçalho sem item (15.734 em `'L'`) | grava tudo no fim, numa transação | nenhum |
| 3 | `NROITEM` sobe a cada alteração (o 66632 do 44263 é o item 2) | 1 a n | nenhum |
| 4 | `OBS4` "9815 :: Pré-Pedido Nro. N" | "Simulador web :: Pré-Pedido Nro. N" | nenhum: nada lê a `OBS4` |
| 5 | troca o `PCFORNEC.CODPARCELA` | não troca | o plano padrão do fornecedor não muda |
| 6 | `QT_SUGERIDA` calculada (−326 no 44263) | nula | a STP não marca nada |
| 7 | `TIPOCALCST 'G'` (ST por guia), `VLST_FORANF` e pauta em 2.765 itens | sempre `'N'`, sem guia e sem pauta | nenhum: o `PRNET` não muda |

A divergência 1 (as alíquotas do `PCEST`) já está lá.

## 10. Fica para quem constrói

- O texto exato das mensagens, dentro do que a seção 6 diz.
- O nome dos DTOs, do serviço e do repositório, no molde da 9815 (records para DTO; Dapper).
- Onde fica o botão dentro do bloco do fornecedor no carrinho.
- O número de tentativas no `ORA-00001` (3 é proposta).
