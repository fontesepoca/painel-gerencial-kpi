# Dashboard do DRE — Visão Executiva, Centros de Custo e Investigação

**Data:** 07/12/2026 · **Branch:** `feat/dashboard-dre` · **Situação:** spec para revisão

## Objetivo

Três telas novas, para gestão e análise, em cima da apuração do DRE Gerencial (rotina 9815):

1. **Visão Executiva** — KPIs, matriz do DRE e gráficos.
2. **Centros de Custo** — ranking, composição e comparação por centro.
3. **Investigação** — ponte de variação, diagnóstico de oscilações e lançamentos com desvio.

Origem: um protótipo gerado no Google AI Studio, encaminhado por um superior, e um prompt de
especificação. O protótipo calcula o DRE por conta própria (Excel importado, Firebase, Gemini) e
**não é base de código**: serviu só de referência de conteúdo. O pedido prioriza Visão Executiva e
Centros de Custo; a Investigação vem do segundo painel do prompt.

## Princípios

- **Os números são os da 9815.** Tudo sai de `DreGerencialService.ApurarAsync` e do
  `MontadorDre`, com as regras da base do login e as divergências aprovadas
  (`DIVERGENCIAS.md`). Não existe segundo DRE, tabela resumo nem cálculo paralelo no front.
- **Sem regra nova de negócio sem aprovação.** O que o DRE não calcula (EBITDA) não é inventado.
- **Sem tabela nova na v1.** Nada é gravado: as três telas só leem.
- Seguem as regras de tela do projeto: `<ControlesDeExibicao />`, dois temas, tokens de
  `globals.css`, `apiClient`, React Query.

## Fora de escopo da v1

| Item | Motivo |
|---|---|
| **Orçado / meta** | Não existe fonte no Oracle nem nos docs. A comparação é com período anterior e ano anterior. Pode entrar depois, se houver fonte. |
| **EBITDA e geração de caixa** | O DRE não tem a linha. O cartão aparece como "definição pendente" até o negócio dizer quais contas são depreciação, amortização e financeiras. |
| **Registro do "porquê"** (tags e explicações por desvio) | Exige tabela nova no Oracle. Segunda etapa. |
| **Volume × preço × mix** | Quantidade e ticket não vêm do DRE. |
| Simulador, ponto de equilíbrio, balanço, DFC | Estão no protótipo, mas não foram pedidos. |

## Navegação

- Rotas: `/dashboard-dre/executiva`, `/dashboard-dre/centros`, `/dashboard-dre/investigacao`.
- Um `layout.tsx` comum guarda os **filtros na URL** (base, período, filiais, comparação), para a
  troca de tela não perdê-los e o link poder ser enviado já filtrado.
- **Barra lateral:** as duas primeiras entram no módulo "Gerencial", abaixo de "DRE Gerencial",
  em `lib/navegacao.ts` (único ponto de cadastro). A Investigação **não** é item de menu: abre
  por clique e deixa ativo o item de origem (`telaAtiva` já trata subpáginas).
- **Página inicial:** um cartão "Dashboard DRE" levando à Visão Executiva, com Centros de Custo na
  descrição.
- **Permissão:** a mesma rotina `9815`. Quem vê o DRE vê o dashboard; trocar o código é uma
  alteração em `lib/rotinas.ts` e `lib/navegacao.ts`.

## Dados e regras de cálculo

**Sinais.** Os do DRE: receita positiva, custo e despesa negativos. O dashboard não inverte. A
cor segue o sentido do número (alta de receita é favorável; alta de despesa é desfavorável).

**Comparações.**

- **MoM:** mês anterior ao selecionado. **YoY:** mesmo mês do ano anterior.
- **Períodos longos** (trimestre, YTD, últimos 12 meses, customizado): o período anterior tem a
  **mesma duração, imediatamente antes**; o YoY é o mesmo intervalo, um ano antes.
- Cada comparação é uma coluna a mais da apuração, então os dois lados têm exatamente as mesmas
  regras.

**KPIs (cartões).** Cada um traz valor, margem %, e variação absoluta e % contra o período anterior
e contra o ano anterior.

| KPI | Origem |
|---|---|
| Receita Bruta, Receita Líquida | linhas do DRE |
| Lucro Bruto e margem % | Lucro Bruto ÷ Receita Líquida |
| Resultado Operacional e margem % | totalizador `RESULTADO OPERACIONAL` |
| Lucro Líquido e margem % | totalizador `LUCRO LIQUIDO` |
| Despesas operacionais % da RL | `Sub-Total` ÷ Receita Líquida |
| EBITDA | cartão "definição pendente" |

**Ponte de variação.** Do valor base (período anterior ou ano anterior) ao atual, uma barra por
grupo ou conta. **A soma das barras fecha com a diferença do totalizador** — vira teste.

**Diagnóstico de oscilações.** Maiores variações em R$ e em %, positivas e negativas, entre contas e
centros, com **piso em R$ e em %** para não destacar ruído (valores padrão a definir na
implementação e configuráveis). Classifica **pontual × recorrente** pela presença da conta nos
meses anteriores e mostra **concentração** (poucos fornecedores explicando a maior parte).

**Atípicos, estornos e rateios.** Valem as regras do DRE e as escolhas do menu Exibição (estornos
ocultáveis, provisionado, confirmados). Lançamento atípico **não é excluído** de nenhuma soma:
só sinalizado na Investigação, para o analista decidir.

## Telas

### Visão Executiva

1. **Cartões de KPI**, na ordem: Receita Líquida, Lucro Bruto, Resultado Operacional, Lucro
   Líquido, Despesas Operacionais % da RL, EBITDA (pendente).
2. **Matriz do DRE** hierárquica e expansível. Colunas: Realizado, Período anterior (R$ e %), Ano
   anterior (R$ e %), %AV e %AH. Clique na linha leva à Investigação filtrada; duplo clique no
   valor abre o detalhamento atual.
3. **Gráficos:** tendência (receita líquida, resultado operacional, lucro líquido), margens
   (bruta, operacional, líquida) ao longo do tempo e composição de custos e despesas por grupo.

### Centros de Custo

Usa a análise C. Custo Principal já existente, com as regras de ordem e totais vigentes
(inclusive DIVERGENCIAS §24, a 8101 depois do Resultado Operacional).

- Ranking de centros: gasto, % do total e variação contra período anterior e ano anterior.
- Barras por centro: custos diretos e despesas operacionais.
- Contas de um centro, por peso. Clique no centro leva à Investigação filtrada por ele.

### Investigação

Entrada por clique (matriz ou centro), com o recorte na URL; sem recorte, analisa o DRE inteiro.

1. **Ponte de variação** — clicar numa barra filtra os blocos abaixo por aquela conta.
2. **Diagnóstico de oscilações.**
3. **Lançamentos (auditoria)** — reaproveita o detalhamento existente (data, competência,
   pagamento, conta, histórico, fornecedor, centro, filial, nota, valor, reclassificação), com a
   coluna nova de **desvio contra a média da conta**, busca por texto (histórico, fornecedor,
   nota) e filtros por conta, centro, fornecedor, faixa de valor e "só desvios".

## API

Módulo `DashboardDre`, descoberto por reflexão como os demais. Todos os endpoints usam o
`DreGerencialService`, então base, filiais e regras vêm do login.

| Endpoint | Entrega |
|---|---|
| `GET /api/dashboard-dre/executiva` | KPIs, séries e matriz, com as colunas de comparação |
| `GET /api/dashboard-dre/centros` | ranking e composição por centro |
| `GET /api/dashboard-dre/investigacao/ponte` | a cascata |
| `GET /api/dashboard-dre/investigacao/oscilacoes` | o diagnóstico |
| detalhe existente | os lançamentos (a coluna de desvio é calculada sobre eles) |

## Testes

No padrão dos dc* (sem tocar no banco):

- A ponte fecha com o totalizador.
- Os KPIs batem com as linhas do montador.
- Período longo compara com a mesma duração, imediatamente antes.
- Pisos, pontual × recorrente e concentração.
- Front: os dois temas, e cor favorável/desfavorável por tipo de linha.

## Entrega em fases

1. **Casca e Visão Executiva** — rota, filtros na URL, cartões, matriz e gráficos.
2. **Centros de Custo.**
3. **Investigação** — ponte, diagnóstico e lançamentos com desvio.

Cada fase funciona sozinha. Nenhuma depende de tabela nova.

## Pendências

- Lista de contas do EBITDA, quando o superior a definir (entra como regra aprovada e
  divergência registrada).
- **Biblioteca de gráficos:** a stack atual não tem uma. Propor a mais enxuta e pedir aprovação
  antes de instalar (regra do projeto).
- Valores-padrão dos pisos de oscilação.
- Fonte de orçado, se um dia houver.
- Etapa seguinte, quando quiserem: registro do "porquê" (tabela `TAB_WEB_*`, DDL entregue para o
  Gabriel criar).
