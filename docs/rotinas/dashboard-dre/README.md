# Dashboard do DRE

Três telas sobre a apuração do DRE Gerencial (rotina 9815): **Visão Executiva**, **Centros de
Custo** e **Investigação**. Spec: `docs/superpowers/specs/2026-12-07-dashboard-dre-design.md`.
Plano: `docs/superpowers/plans/2026-12-07-dashboard-dre.md`.

## O que é e o que não é

- **Os números são os do DRE.** Cada tela é uma apuração `comparar-anos` (período atual + base) do
  `DreGerencialService`; não existe segundo DRE nem cálculo no front. Valem as regras da base do
  login e as divergências de `docs/rotinas/9815-dre-gerencial/DIVERGENCIAS.md`.
- **Sem orçado** (não há fonte) e **sem EBITDA** (o DRE não tem a linha; o cartão aparece como
  "definição pendente"). **Sem tabela nova**: as telas só leem.

## Rotas e API

| Tela | Rota | Endpoint |
|---|---|---|
| Visão Executiva | `/dashboard-dre/executiva` | `POST /api/dashboard-dre/executiva` |
| Centros de Custo | `/dashboard-dre/centros` | `POST /api/dashboard-dre/centros` |
| Investigação | `/dashboard-dre/investigacao` | `POST /api/dashboard-dre/investigacao` |
| **As três de uma vez** | (o botão Apurar) | `POST /api/dashboard-dre/painel` |
| O que mudou num centro | `/dashboard-dre/centros/<chave>?…&foco=` | 2× `POST /api/dre-gerencial/detalhe` |

**Uma apuração para as três telas** (08/12/2026). O Apurar pede o **painel**: a API apura uma vez
e devolve Executiva, Centros e Investigação. A consulta vive na moldura (`CascaDoDashboard`), que
não desmonta ao trocar de aba — trocar de tela no meio da apuração não pede outra, e o cronômetro
(`lib/dashboardDre/cronometro.ts`, dd5) conta do início do pedido e guarda a duração ("Apurado em
m:ss · às HH:MM" ao lado das abas). Os três endpoints separados continuam no ar. Até 08/12 a
Executiva fazia ainda uma segunda apuração, contra o ano anterior; hoje é uma só, contra a base
escolhida. Os filtros vivem na URL; só o botão **Apurar** a atualiza — e
**a URL sozinha não apura**: entrar na tela, recarregar ou voltar no navegador mostra os filtros e
as instruções (`ComoApurar`) até o clique, que autoriza aqueles filtros nas três telas
(`apuracaoAutorizada`, em memória). A permissão é a da rotina 9815.

**Período principal e base são independentes** (08/12/2026). A barra tem os dois lado a lado, cada
um com o seu relógio de atalhos. "Período anterior" e "Mesmo período do ano anterior" são atalhos da
base: enquanto ela vem de um deles, **acompanha o principal**; mexer numa data dela a torna
personalizada (`comparacao=personalizado`, com `baseInicio`/`baseFim` na URL). A API recebe a
base sempre explícita e apura exatamente o intervalo que a barra mostra; sem as datas, vale a regra
da comparação (`PeriodosDoDashboard.Resolver`).

A Investigação devolve **as duas pontes** (Lucro Líquido e Resultado Operacional) e as oscilações
**na mesma chamada** (a spec previa dois endpoints; tudo nasce da mesma apuração, que leva dezenas
de segundos, então separar custaria mais apurações). Trocar de totalizador na tela só escolhe
a ponte; não apura de novo.

**Análise das três telas: C. Custo Principal** (`ccusto-principal`). É a análise em que o DRE
aplica as regras da base (créditos promovidos, 8101 depois do RO), então RO e Despesas
Operacionais batem com a 9815, e a `chaveOrdem` de cada linha é a mesma nas três telas — o que
permite levar a linha clicada da Matriz ou dos Centros até a Investigação. Consequência: a
composição de custos da Executiva é **por centro principal**, não por grupo de contas.

**Foco na URL:** a Matriz e os Centros abrem a Investigação com `foco=` (chave, descrição e o
detalhe da linha), e a Investigação carrega os lançamentos dessa linha. Os lançamentos respeitam o
checkbox de baixas estornadas / rotina 737, como o DRE.

**O que mudou dentro do centro** (08/12/2026). O olho no fim de cada linha da tabela de
Centros abre um modal — o mesmo `<dialog>` do detalhamento do DRE (`dialogo-detalhe`; `Esc` fecha,
clique no fundo não) — com os subcentros e as contas do principal contra a base
(`ModalDoCentro` → `ComparacaoDoCentro`). "Abrir em nova aba" leva à **tela do centro**,
`/dashboard-dre/centros/<chave>`: a chave no path, os filtros e o `foco` (com o `detalhe` da
linha) na query. Ela carrega sozinha, sem Apurar — são só os dois detalhamentos, não a apuração —
e, sem `foco`, procura o centro na apuração da aba ou diz como chegar. O Apurar preserva o `foco`
(`manterFoco`, dd4): trocar o período mostra o mesmo centro, e na Investigação a mesma linha. São dois
pedidos ao detalhamento do DRE (`/api/dre-gerencial/detalhe`, o mesmo `detalhe` da linha, só
trocando as datas), feitos ao abrir e guardados em cache. Regras (`compararCentro`, dd6):

- Conta casada **pelo nome normalizado** (sem acento, maiúsculo, espaços únicos) dentro do
  subcentro: renumerada com o mesmo nome é a mesma conta, com os dois códigos mostrados.
- **Qualquer diferença** classifica: nova (só no principal), saiu (só na base), subiu, caiu;
  sem mudança só o idêntico ao centavo, escondido atrás de um botão. Somas em centavos inteiros.
- Valor como **gasto em módulo**: o `vPago` da despesa vem negativo e é invertido; estorno abate.
- Presença é ter valor: lançamento e estorno que se anulam não contam, e zero nos dois lados sai
  da lista (eram dezenas de "saiu" com R$ 0,00 nas placas da frota).
- Somado ao centavo, o painel de TRANSPORTES MATRIZ (filial 7, nov × out/2026) fechou com a
  linha da tabela: 3.103.573,55 × 3.297.846,79.

## Regras de cálculo

- **Período base:** meses inteiros andam em meses (julho → junho; trimestre → trimestre anterior);
  intervalo quebrado anda em dias; ano anterior repete o intervalo um ano antes
  (`PeriodosDoDashboard`, dc114). O front tem o espelho dessa regra (`baseDe` em
  `lib/dashboardDre/filtros.ts`), conferido no dd1 contra os mesmos casos do dc114.
- **KPIs:** só linhas que o DRE já calcula; margem = valor ÷ Receita Líquida; despesa em módulo
  (dc115).
- **Variação %:** tem o mesmo sinal da variação absoluta (−15.000 contra −10.000 é −50%); nula
  quando a base é zero. A cor segue o sentido: receita/lucro subir é favorável, despesa subir não.
- **Ponte:** `valor base + Σ barras = valor atual`, para Lucro Líquido e Resultado Operacional
  (dc116).
- **Oscilações:** passa quem atinge o piso em R$ **e** em % (padrão R$ 10.000 e 10%); base zero é
  "nova"; recorrente = valor em metade ou mais dos meses da base (dc116).
- **Desvio do lançamento:** ≥ 3× a média da conta no recorte carregado — só destaque, nada sai de
  soma (dd3).
- **Gráficos:** SVG escrito à mão, sem biblioteca nova (dd2 cobre escalas e formatação).

## Provas

dc114, dc115, dc116 (API, `dotnet run`) e dd1 a dd6 (front,
`node --experimental-strip-types --import ./docs/rotinas/9815-dre-gerencial/validacao/_alias.mjs`),
em `docs/rotinas/9815-dre-gerencial/validacao/` e `docs/plataforma/validacao/`.

## Pendências

- Lista de contas do EBITDA (o negócio precisa definir).
- Fonte de orçado, se um dia existir.
- Registro do "porquê" de cada desvio — exige tabela `TAB_WEB_*`; segunda etapa.
- Conferência com dados reais (Lucro Líquido do cartão = LUCRO LIQUIDO do DRE; ponte fecha) e
  medição do tempo da apuração da Executiva: feitas pelo Gabriel com a API no ar.
