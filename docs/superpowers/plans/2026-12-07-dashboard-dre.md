# Dashboard do DRE — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** três telas novas — Visão Executiva, Centros de Custo e Investigação — que leem a apuração
do DRE (9815) e mostram KPIs, matriz, gráficos, ponte de variação, oscilações e lançamentos com
desvio, sem tabela nova e sem orçado.

**Architecture:** o módulo `DashboardDre` da API chama `DreGerencialService.ApurarAsync` em modo
`comparar-anos` (dois intervalos: o atual no `Bloco 0`, a base no `Bloco 1`) e monta KPIs, séries,
matriz, ponte e oscilações em funções **puras** (testáveis sem banco). O front ganha a rota
`/dashboard-dre/*` com filtros na URL; gráficos em SVG próprio, sem biblioteca nova.

**Tech Stack:** .NET 10 (Dapper/ODP.NET não são tocados), Next.js 16, React 19, React Query 5,
Tailwind 4. **Nenhuma dependência nova.**

**Spec:** [docs/superpowers/specs/2026-12-07-dashboard-dre-design.md](../specs/2026-12-07-dashboard-dre-design.md)

## Global Constraints

- **Os números são os da 9815.** Nada recalcula o DRE: tudo parte de `ApuracaoDto`. O dashboard usa
  `LinhasSemEstornos` quando `OcultarBaixas` (o padrão da tela do DRE), senão `Linhas`.
- **Nenhuma biblioteca nova** (regra do projeto). Os gráficos são SVG escrito à mão — isto resolve a
  pendência "biblioteca de gráficos" da spec.
- **Nenhuma tabela nova, nenhum `INSERT`/`UPDATE`/`DDL`.** Nunca conectar no Oracle: consulta,
  quando necessária, é entregue ao Gabriel.
- **Sem commit** — o trabalho fica no working tree até o Gabriel pedir.
- `git log --oneline HEAD..main` vazio antes de começar e antes de entregar.
- Dois temas: toda cor vem de tokens (`--positive`, `--negative`, `--primary`, `--text-*`…).
- Toda tela leva `<ControlesDeExibicao />` (já vem na `AppShell`) e segue
  `docs/plataforma/PADROES_DE_TELA.md`.
- Comentários e textos de tela em português **com acentos**.
- Testes da API são scripts `.cs` (`dotnet run <arquivo> -p:BaseOutputPath="$TEMP/<id>/"`, da raiz
  do repositório), como o `dc91`. Testes do front são `.mjs` rodados com
  `node --experimental-transform-types`, como o `bf3`. Numeração: **dc114 em diante** (o dc113 é
  da 8101) e `dd1…` para o front.

## Review Focus

1. **Período base de fim de mês:** Fev/2025 (28 dias) × ano anterior bissexto, e janeiro–fevereiro
   × "mesma duração" — datas erradas dão comparação com período errado, sem erro visível.
2. **Base nula:** comparação sem `Bloco 1` (apuração caiu em `meses`): variação `null`, nunca zero.
3. **Divisão por zero:** margem e `%` com receita líquida ou base zero devolvem `null`, e a tela
   mostra "—".
4. **Ponte que não fecha:** a soma das barras tem de igualar a variação do totalizador, inclusive
   com linha pós-operacional (`NSS`) e com a 8101 descida (divergência §24).
5. **Resposta de outra base:** o front recusa o que não for da base da sessão (`exigirMesmaBase`).

---

## Mapa de arquivos

**API** (`api-new-kpi/Application/Features/DashboardDre/`)

| Arquivo | Responsabilidade |
|---|---|
| `PeriodosDoDashboard.cs` | período base (anterior / ano anterior) a partir do atual |
| `LeituraDaApuracao.cs` | lê uma `ApuracaoDto`: linhas por papel, soma por bloco |
| `CalculadorDeKpis.cs` | cartões de KPI com margem e variação |
| `MontadorDoDashboard.cs` | série, matriz, composição, centros |
| `PonteDeVariacao.cs` | cascata do valor base ao atual |
| `DiagnosticoDeOscilacoes.cs` | maiores variações, nova/recorrente |
| `Dtos/DashboardDreDtos.cs` | contratos da API |
| `DashboardDreService.cs` | monta o filtro, chama `ApurarAsync`, entrega os DTOs |
| `DashboardDreModule.cs` | registro por reflexão |
| `api-new-kpi/Controllers/DashboardDreController.cs` | rotas |

**Front** (`client-new-kpi/`)

| Arquivo | Responsabilidade |
|---|---|
| `types/dashboard-dre.ts` | tipos espelhando os DTOs |
| `lib/dashboardDre/filtros.ts` | filtros ↔ URL, períodos-atalho |
| `lib/dashboardDre/mesclarExecutiva.ts` | junta as respostas "anterior" e "ano anterior" |
| `lib/dashboardDre/sentido.ts` | favorável / desfavorável por tipo de KPI |
| `lib/dashboardDre/escalas.ts` | escalas e rótulos dos gráficos |
| `lib/dashboardDre/desvios.ts` | desvio do lançamento e concentração por fornecedor |
| `hooks/useDashboardDre.ts` | consultas React Query |
| `components/dashboard-dre/…` | cartões, matriz, gráficos, barra de filtros |
| `app/dashboard-dre/{layout,executiva,centros,investigacao}` | rotas |
| `lib/navegacao.ts`, `app/page.tsx` | menu e cartão da tela inicial |

---

### Task 1: API — período base

**Files:**
- Create: `api-new-kpi/Application/Features/DashboardDre/PeriodosDoDashboard.cs`
- Test: `docs/rotinas/9815-dre-gerencial/validacao/dc114_periodos_do_dashboard.cs`

**Interfaces:**
- Produces: `PeriodosDoDashboard.Base(DateOnly inicio, DateOnly fim, string comparacao)` →
  `(DateOnly Inicio, DateOnly Fim)?` (`null` quando `comparacao` não é conhecida); constantes
  `PeriodosDoDashboard.Anterior = "anterior"` e `PeriodosDoDashboard.AnoAnterior = "ano-anterior"`.

- [ ] **Step 1: Escrever o teste que falha**

```csharp
#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// dc114 — o período base do dashboard (07/12/2026).
//   dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc114_periodos_do_dashboard.cs -p:BaseOutputPath="$TEMP/dc114/"

using Epoca.Kpi.Api.Application.Features.DashboardDre;

var falhas = 0;
var n = 0;
void Afirmar(bool ok, string oque, string detalhe = "")
{
    n++;
    Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque}{(detalhe.Length > 0 ? "   " + detalhe : "")}");
    if (!ok) falhas++;
}

DateOnly D(int a, int m, int d) => new(a, m, d);
void Confere(string nome, DateOnly i, DateOnly f, string comp, DateOnly ei, DateOnly ef)
{
    var r = PeriodosDoDashboard.Base(i, f, comp);
    Afirmar(r is { } x && x.Inicio == ei && x.Fim == ef, nome, $"{r?.Inicio:yyyy-MM-dd}..{r?.Fim:yyyy-MM-dd}");
}

Console.WriteLine("\n══ dc114 — período base do dashboard ══\n");

// Meses inteiros: o período anterior é o mesmo número de meses, logo antes.
Confere("julho/2026 → junho/2026", D(2026, 7, 1), D(2026, 7, 31), "anterior", D(2026, 6, 1), D(2026, 6, 30));
Confere("3º trimestre → 2º trimestre", D(2026, 7, 1), D(2026, 9, 30), "anterior", D(2026, 4, 1), D(2026, 6, 30));
Confere("jan–fev/2026 → nov–dez/2025", D(2026, 1, 1), D(2026, 2, 28), "anterior", D(2025, 11, 1), D(2025, 12, 31));
Confere("12 meses → 12 meses", D(2025, 12, 1), D(2026, 11, 30), "anterior", D(2024, 12, 1), D(2025, 11, 30));

// Intervalo quebrado: a mesma duração em dias, imediatamente antes.
Confere("10/01–05/02 (27 dias) → 14/12–09/01", D(2026, 1, 10), D(2026, 2, 5), "anterior", D(2025, 12, 14), D(2026, 1, 9));

// Ano anterior.
Confere("julho/2026 → julho/2025", D(2026, 7, 1), D(2026, 7, 31), "ano-anterior", D(2025, 7, 1), D(2025, 7, 31));
Confere("fev/2024 (bissexto) → fev/2023", D(2024, 2, 1), D(2024, 2, 29), "ano-anterior", D(2023, 2, 1), D(2023, 2, 28));
Confere("fev/2025 → fev/2024 inteiro (29 dias)", D(2025, 2, 1), D(2025, 2, 28), "ano-anterior", D(2024, 2, 1), D(2024, 2, 29));
Confere("intervalo quebrado repete o dia", D(2026, 3, 10), D(2026, 3, 20), "ano-anterior", D(2025, 3, 10), D(2025, 3, 20));

Afirmar(PeriodosDoDashboard.Base(D(2026, 7, 1), D(2026, 7, 31), "orcado") is null, "comparação desconhecida (orçado) devolve nulo");

Console.WriteLine(falhas == 0 ? $"\n✓ dc114 passou — {n} conferências\n" : $"\n✗ {falhas} falha(s) de {n}\n");
return falhas == 0 ? 0 : 1;
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc114_periodos_do_dashboard.cs -p:BaseOutputPath="$TEMP/dc114/"`
Expected: erro de compilação (`PeriodosDoDashboard` não existe).

- [ ] **Step 3: Implementar**

```csharp
namespace Epoca.Kpi.Api.Application.Features.DashboardDre;

/// <summary>
/// O período base de uma comparação do dashboard (07/12/2026).
///
/// <para><b>Meses inteiros andam em meses</b>: julho compara com junho, o trimestre com o
/// trimestre anterior — e não com "30 dias antes", que cairia no meio de um mês. <b>Intervalo
/// quebrado anda em dias</b>: a mesma duração, imediatamente antes. O ano anterior repete o
/// intervalo um ano antes; quando o fim é fim de mês, continua sendo fim de mês (fev/2025 compara
/// com fev/2024 inteiro, 29 dias).</para>
/// </summary>
public static class PeriodosDoDashboard
{
    public const string Anterior = "anterior";
    public const string AnoAnterior = "ano-anterior";

    public static (DateOnly Inicio, DateOnly Fim)? Base(DateOnly inicio, DateOnly fim, string comparacao)
    {
        var inteiros = MesesInteiros(inicio, fim);

        if (string.Equals(comparacao, Anterior, StringComparison.OrdinalIgnoreCase))
        {
            if (inteiros)
            {
                var n = (fim.Year - inicio.Year) * 12 + fim.Month - inicio.Month + 1;
                return (inicio.AddMonths(-n), UltimoDia(fim.AddMonths(-n)));
            }

            var dias = fim.DayNumber - inicio.DayNumber + 1;
            var fimBase = inicio.AddDays(-1);
            return (fimBase.AddDays(-(dias - 1)), fimBase);
        }

        if (string.Equals(comparacao, AnoAnterior, StringComparison.OrdinalIgnoreCase))
        {
            var fimAno = fim.AddYears(-1);
            return (inicio.AddYears(-1), inteiros ? UltimoDia(fimAno) : fimAno);
        }

        return null;
    }

    private static bool MesesInteiros(DateOnly inicio, DateOnly fim) =>
        inicio.Day == 1 && fim == UltimoDia(fim);

    private static DateOnly UltimoDia(DateOnly d) =>
        new(d.Year, d.Month, DateTime.DaysInMonth(d.Year, d.Month));
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: o mesmo comando do Step 2. Expected: `✓ dc114 passou — 10 conferências`.

---

### Task 2: API — DTOs, leitura da apuração e KPIs

**Files:**
- Create: `api-new-kpi/Application/Features/DashboardDre/Dtos/DashboardDreDtos.cs`,
  `LeituraDaApuracao.cs`, `CalculadorDeKpis.cs`
- Test: `docs/rotinas/9815-dre-gerencial/validacao/dc115_dashboard_executiva.cs`

**Interfaces:**
- Consumes: `ApuracaoDto`, `LinhaDreDto`, `PeriodoDto` (já existem).
- Produces:
  - `LeituraDaApuracao(ApuracaoDto, bool ocultarBaixas)` com `Linhas`, `TemBase`,
    `Periodos(int bloco)`, `Soma(LinhaDreDto, int bloco)`, `PorPapel(string)`,
    `Valor(string papel, int bloco)`.
  - `CalculadorDeKpis.Calcular(LeituraDaApuracao)` → `IReadOnlyList<KpiDto>`.
  - DTOs desta task: `VariacaoDto`, `KpiDto`.

- [ ] **Step 1: Escrever o teste que falha** (o arquivo ganha mais casos nas Tasks 3 e 4)

```csharp
#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// dc115 — a Visão Executiva do dashboard: KPIs, série, matriz e composição (07/12/2026).
//   dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc115_dashboard_executiva.cs -p:BaseOutputPath="$TEMP/dc115/"
//
// Monta uma apuração REAL com o MontadorDre (dois blocos, como o comparar-anos) e confere o que o
// dashboard lê dela. Não toca no banco.

using Epoca.Kpi.Api.Application.Features.DashboardDre;
using Epoca.Kpi.Api.Application.Features.DashboardDre.Dtos;
using Epoca.Kpi.Api.Application.Features.DreGerencial;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;
using Epoca.Kpi.Api.Domain.Entities;

var falhas = 0;
var n = 0;
void Afirmar(bool ok, string oque, string detalhe = "")
{
    n++;
    Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque}{(detalhe.Length > 0 ? "   " + detalhe : "")}");
    if (!ok) falhas++;
}

LinhaEstruturaDre Linha(int id, string chave, string nome, string flags) => new()
{
    Id = id, CodGruConta = chave, Grupo = nome, InfContas = "N",
    AntesRo = flags[..1], AntesLl = flags[1..2], AntesLf = flags[2..],
};

var estrutura = new List<LinhaEstruturaDre>
{
    Linha(1, "-1", "(+) RECEITA BRUTA", "SSS"),
    Linha(2, "-4", "(=) RECEITAS LIQUIDAS", "SSS"),
    Linha(3, "-6", "(=) CMV LIQ.", "SSS"),
    Linha(5, "-5", "LUCRO BRUTO", "SSS"),
    Linha(10, "1001", "ADMINISTRATIVO", "SSS"),
    Linha(11, "2801", "TRANSPORTES MATRIZ", "SSS"),
    Linha(20, "-20", "Sub-Total -> Despesas Operacionais", "SSS"),
    Linha(30, "-30", "RESULTADO OPERACIONAL", "NSS"),
    Linha(31, "8001", "RECEITAS FINANCEIRAS", "NSS"),
    Linha(40, "-40", "LUCRO LIQUIDO", "NNS"),
};

DespesaDre Despesa(string chave, string flags, decimal valor) => new()
{
    GrupoConta = chave,
    AntesRo = flags[..1], AntesLl = flags[1..2], AntesLf = flags[2..],
    MesAno = "01/2026", Mes = "01", Ano = 2026, VlRealizado = valor, QdeReg = 1,
};

FaturamentoDre Fat(decimal bruta, decimal liquida, decimal cmv) => new()
{
    MesAno = "01/2026", ReceitaBruta = bruta, AbatDesc = bruta - liquida, Devolucao = 0m,
    ReceitaLiquida = liquida, ReceitaLiquidaTotal = liquida, CmvLiq = cmv,
};

// Julho/2026 (bloco 0, atual) contra junho/2026 (bloco 1, base).
// Atual: RL 100.000, CMV 40.000 → LB 60.000; operacionais −20.000 (1001 −15.000, 2801 −5.000);
//        RO 40.000; pós-operacional +5.000 → LL 45.000.
// Base:  RL 80.000, CMV 40.000 → LB 40.000; operacionais −20.000 (1001 −10.000, 2801 −10.000);
//        RO 20.000; sem pós → LL 20.000.
var colunas = new List<ColunaApuracao>
{
    new("07/2026", "Jul/2026", new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31),
        [Despesa("1001", "SSS", -15000m), Despesa("2801", "SSS", -5000m), Despesa("8001", "NSS", 5000m)],
        Fat(120000m, 100000m, 40000m), Bloco: 0),
    new("1:06/2026", "Jun/2026", new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 30),
        [Despesa("1001", "SSS", -10000m), Despesa("2801", "SSS", -10000m)],
        Fat(100000m, 80000m, 40000m), Bloco: 1),
};

var apuracao = MontadorDre.Montar(
    estrutura, colunas,
    new DespesasFiltroDto(["7"], new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31), "competencia",
        "conta-gerencial", "comparar-anos", null, new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 30)),
    0, []);

var leitura = new LeituraDaApuracao(apuracao, ocultarBaixas: false);

Console.WriteLine("\n══ dc115 — Visão Executiva ══\n");

// ── 1. Leitura por bloco ───────────────────────────────────────────────────────────────────
Afirmar(leitura.TemBase, "a apuração tem o bloco da base");
Afirmar(leitura.Valor("lucro-liquido", 0) == 45000m, "LL atual = 45.000", $"{leitura.Valor("lucro-liquido", 0)}");
Afirmar(leitura.Valor("lucro-liquido", 1) == 20000m, "LL base = 20.000", $"{leitura.Valor("lucro-liquido", 1)}");

// ── 2. KPIs ────────────────────────────────────────────────────────────────────────────────
var kpis = CalculadorDeKpis.Calcular(leitura).ToDictionary(k => k.Codigo);

Afirmar(kpis["receita-liquida"].Valor == 100000m && kpis["receita-liquida"].Variacao is { Absoluta: 20000m, Percentual: 25m },
    "Receita Líquida: 100.000, +20.000 (+25%)");
Afirmar(kpis["lucro-bruto"].MargemPercentual == 60m, "Lucro Bruto: margem 60%", $"{kpis["lucro-bruto"].MargemPercentual}");
Afirmar(kpis["resultado-operacional"].Valor == 40000m && kpis["resultado-operacional"].MargemPercentual == 40m,
    "Resultado Operacional: 40.000, margem 40%");
Afirmar(kpis["lucro-liquido"].Variacao is { Base: 20000m, Absoluta: 25000m, Percentual: 125m },
    "Lucro Líquido: +25.000 (+125%) sobre a base de 20.000");
Afirmar(kpis["despesas-operacionais"].Valor == 20000m && kpis["despesas-operacionais"].MargemPercentual == 20m,
    "Despesas operacionais: 20.000 = 20% da RL (valor em módulo)");
Afirmar(!kpis["despesas-operacionais"].MaiorEMelhor && kpis["receita-liquida"].MaiorEMelhor,
    "despesa: maior é pior; receita: maior é melhor");
Afirmar(kpis["ebitda"].Pendente && kpis["ebitda"].Valor is null, "EBITDA é o cartão pendente, sem valor");

// ── 3. Sem base (a apuração caiu em meses) ─────────────────────────────────────────────────
var semBase = MontadorDre.Montar(
    estrutura, [colunas[0]],
    new DespesasFiltroDto(["7"], new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31), "competencia", "conta-gerencial"),
    0, []);
var kpisSemBase = CalculadorDeKpis.Calcular(new LeituraDaApuracao(semBase, false)).ToDictionary(k => k.Codigo);
Afirmar(kpisSemBase["lucro-liquido"].Variacao is null, "sem bloco de base a variação é nula — nunca zero");
Afirmar(kpisSemBase["lucro-liquido"].Valor == 45000m, "e o valor atual continua lá");

// ── 4. Receita zero: margem nula, sem divisão por zero ─────────────────────────────────────
var semReceita = MontadorDre.Montar(
    estrutura,
    [new ColunaApuracao("07/2026", "Jul/2026", new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31),
        [Despesa("1001", "SSS", -100m)], Fat(0m, 0m, 0m), Bloco: 0)],
    new DespesasFiltroDto(["7"], new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31), "competencia", "conta-gerencial"),
    0, []);
var kpisZero = CalculadorDeKpis.Calcular(new LeituraDaApuracao(semReceita, false)).ToDictionary(k => k.Codigo);
Afirmar(kpisZero["lucro-liquido"].MargemPercentual is null, "RL zero: margem nula");

Console.WriteLine(falhas == 0 ? $"\n✓ dc115 passou — {n} conferências\n" : $"\n✗ {falhas} falha(s) de {n}\n");
return falhas == 0 ? 0 : 1;
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc115_dashboard_executiva.cs -p:BaseOutputPath="$TEMP/dc115/"`
Expected: erro de compilação (`LeituraDaApuracao`, `CalculadorDeKpis` não existem).

- [ ] **Step 3: Implementar os DTOs desta task**

`Dtos/DashboardDreDtos.cs`:

```csharp
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre.Dtos;

/// <summary>O pedido do dashboard. <c>Comparacao</c> é <c>anterior</c> ou <c>ano-anterior</c>.</summary>
public record FiltroDashboardDto(
    IReadOnlyList<string> Filiais,
    DateOnly DataInicio,
    DateOnly DataFim,
    string Regime,
    string Comparacao,
    bool OcultarBaixas = true,
    IReadOnlyList<decimal>? Fornecedores = null);

/// <summary>Variação contra a base. <c>Percentual</c> em pontos (25 = +25%); nulo se a base é zero.</summary>
public record VariacaoDto(decimal Base, decimal Absoluta, decimal? Percentual);

/// <summary>
/// Um cartão. <c>MaiorEMelhor</c> diz a que lado a cor aponta: receita e lucro, sim; despesa,
/// não. <c>Pendente</c> é o EBITDA, que o DRE não calcula.
/// </summary>
public record KpiDto(
    string Codigo,
    string Rotulo,
    bool MaiorEMelhor,
    bool Pendente,
    decimal? Valor,
    decimal? MargemPercentual,
    VariacaoDto? Variacao);
```

- [ ] **Step 4: Implementar `LeituraDaApuracao`**

```csharp
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre;

/// <summary>
/// Lê uma <see cref="ApuracaoDto"/> em dois blocos: o <b>0</b> é o período atual e o <b>1</b>, a
/// base da comparação. Os totalizadores somam entre meses, então o valor de um bloco é a soma das
/// células das colunas dele — e não o <c>Total</c> da linha, que mistura os dois.
/// </summary>
internal sealed class LeituraDaApuracao
{
    private readonly ApuracaoDto _apuracao;

    public LeituraDaApuracao(ApuracaoDto apuracao, bool ocultarBaixas)
    {
        _apuracao = apuracao;
        // O que a tela do DRE mostra por padrão: sem as baixas estornadas e as da rotina 737.
        Linhas = ocultarBaixas && apuracao.LinhasSemEstornos is { } sem ? sem : apuracao.Linhas;
    }

    public IReadOnlyList<LinhaDreDto> Linhas { get; }

    public ApuracaoDto Apuracao => _apuracao;

    public bool TemBase => _apuracao.Periodos.Any(p => p.Bloco == 1);

    public IReadOnlyList<PeriodoDto> Periodos(int bloco) =>
        _apuracao.Periodos.Where(p => p.Bloco == bloco).ToList();

    public decimal Soma(LinhaDreDto linha, int bloco)
    {
        var chaves = Periodos(bloco).Select(p => p.MesAno).ToHashSet(StringComparer.Ordinal);
        return linha.Valores.Where(v => chaves.Contains(v.MesAno)).Sum(v => v.Valor);
    }

    public LinhaDreDto? PorPapel(string papel) =>
        Linhas.FirstOrDefault(l => string.Equals(l.Papel, papel, StringComparison.Ordinal));

    public decimal Valor(string papel, int bloco) =>
        PorPapel(papel) is { } linha ? Soma(linha, bloco) : 0m;
}
```

- [ ] **Step 5: Implementar `CalculadorDeKpis`**

```csharp
using Epoca.Kpi.Api.Application.Features.DashboardDre.Dtos;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre;

/// <summary>
/// Os cartões da Visão Executiva — só o que o DRE já calcula (spec de 07/12/2026). O EBITDA vai
/// como cartão pendente: depende de o negócio dizer quais contas são depreciação, amortização e
/// financeiras, e inventar a lista aqui produziria um número que a 9815 não tem.
/// </summary>
internal static class CalculadorDeKpis
{
    public static IReadOnlyList<KpiDto> Calcular(LeituraDaApuracao l)
    {
        var rl = l.Valor("receitas-liquidas", 0);

        KpiDto Cartao(string codigo, string rotulo, string papel, bool comMargem, bool maiorEMelhor = true, bool emModulo = false)
        {
            var atual = l.Valor(papel, 0);
            var basev = l.Valor(papel, 1);
            if (emModulo)
            {
                atual = Math.Abs(atual);
                basev = Math.Abs(basev);
            }

            return new KpiDto(
                codigo, rotulo, maiorEMelhor, Pendente: false, atual,
                comMargem ? Margem(atual, rl) : null,
                l.TemBase ? Variacao(atual, basev) : null);
        }

        return
        [
            Cartao("receita-bruta", "Receita Bruta", "receita-bruta", comMargem: false),
            Cartao("receita-liquida", "Receita Líquida", "receitas-liquidas", comMargem: false),
            Cartao("lucro-bruto", "Lucro Bruto", "lucro-bruto", comMargem: true),
            Cartao("resultado-operacional", "Resultado Operacional", "resultado-operacional", comMargem: true),
            Cartao("lucro-liquido", "Lucro Líquido", "lucro-liquido", comMargem: true),
            Cartao("despesas-operacionais", "Despesas Operacionais", "sub-total", comMargem: true,
                maiorEMelhor: false, emModulo: true),
            new KpiDto("ebitda", "EBITDA", MaiorEMelhor: true, Pendente: true, null, null, null),
        ];
    }

    internal static decimal? Margem(decimal valor, decimal receitaLiquida) =>
        receitaLiquida == 0m ? null : Math.Round(valor / receitaLiquida * 100m, 2);

    internal static VariacaoDto Variacao(decimal atual, decimal basev) =>
        new(basev, atual - basev,
            basev == 0m ? null : Math.Round((atual - basev) / Math.Abs(basev) * 100m, 2));
}
```

- [ ] **Step 6: Rodar e ver passar**

Run: o comando do Step 2. Expected: `✓ dc115 passou — 15 conferências` (ou o número real; nenhum `FALHA`).
Se uma conferência numérica falhar, **leia o valor impresso antes de mexer no código**: pode ser a
estrutura do teste (rótulos das linhas calculadas) e não o cálculo.

---

### Task 3: API — série, matriz, composição e centros

**Files:**
- Modify: `Dtos/DashboardDreDtos.cs`
- Create: `MontadorDoDashboard.cs`
- Test: acrescentar casos em `dc115_dashboard_executiva.cs`

**Interfaces:**
- Consumes: `LeituraDaApuracao`, `CalculadorDeKpis`.
- Produces: `MontadorDoDashboard.Executiva(LeituraDaApuracao, string comparacao, BaseDto? baseAtual)` →
  `ExecutivaDto`; `MontadorDoDashboard.Centros(LeituraDaApuracao, string comparacao, BaseDto? baseAtual)` →
  `CentrosDto`. DTOs: `PontoDeSerieDto`, `LinhaDaMatrizDto`, `FatiaDeCustoDto`, `ExecutivaDto`,
  `CentroDto`, `CentrosDto`.

- [ ] **Step 1: Acrescentar o teste (antes do `Console.WriteLine` final do dc115)**

```csharp
// ── 5. Série, matriz, composição ───────────────────────────────────────────────────────────
var exec = MontadorDoDashboard.Executiva(leitura, "anterior", null);

Afirmar(exec.Serie.Count == 1 && exec.Serie[0].ReceitaLiquida == 100000m && exec.Serie[0].LucroLiquido == 45000m,
    "a série tem um ponto por mês do período atual", $"{exec.Serie.Count} pontos");
Afirmar(exec.Serie[0].MargemLiquida == 45m && exec.Serie[0].MargemBruta == 60m, "margens do ponto");
Afirmar(exec.BaseInicio == new DateOnly(2026, 6, 1) && exec.BaseFim == new DateOnly(2026, 6, 30),
    "o período base vem dos períodos do bloco 1");

var matriz = exec.Matriz.ToDictionary(m => m.Descricao, StringComparer.OrdinalIgnoreCase);
Afirmar(matriz["ADMINISTRATIVO"].Atual == -15000m && matriz["ADMINISTRATIVO"].Base == -10000m,
    "matriz: atual e base de uma conta");
Afirmar(matriz["ADMINISTRATIVO"].VariacaoAbsoluta == -5000m && matriz["ADMINISTRATIVO"].VariacaoPercentual == 50m,
    "matriz: variação −5.000 (50% sobre o módulo da base)", $"{matriz["ADMINISTRATIVO"].VariacaoPercentual}");
Afirmar(matriz["ADMINISTRATIVO"].PercentualAv == -15m, "matriz: %AV sobre a Receita Líquida do período atual",
    $"{matriz["ADMINISTRATIVO"].PercentualAv}");
Afirmar(matriz.ContainsKey("LUCRO LIQUIDO"), "matriz: os totalizadores aparecem");

var fatias = exec.Composicao;
Afirmar(fatias.Sum(f => f.PercentualDoTotal) is >= 99.9m and <= 100.1m, "composição: os percentuais fecham em 100");
Afirmar(fatias[0].Descricao == "ADMINISTRATIVO" && fatias[0].Valor == 15000m,
    "composição: maior despesa primeiro, em módulo");

// ── 6. Centros ─────────────────────────────────────────────────────────────────────────────
var centros = MontadorDoDashboard.Centros(leitura, "anterior", null);
Afirmar(centros.Centros.Count == 2, "centros: só despesas (a receita financeira fica de fora)", $"{centros.Centros.Count}");
Afirmar(centros.Centros[0].Descricao == "ADMINISTRATIVO" && centros.Centros[0].PercentualDoTotal == 75m,
    "centros: ADMINISTRATIVO é 75% do gasto", $"{centros.Centros[0].PercentualDoTotal}");
Afirmar(centros.Centros[1].Atual == 5000m && centros.Centros[1].Base == 10000m && centros.Centros[1].VariacaoAbsoluta == -5000m,
    "centros: o gasto de TRANSPORTES caiu 5.000");
Afirmar(centros.TotalAtual == 20000m && centros.TotalBase == 20000m, "centros: totais de gasto");
```

- [ ] **Step 2: Rodar e ver falhar**

Run: o comando do dc115. Expected: erro de compilação (`MontadorDoDashboard` não existe).

- [ ] **Step 3: Acrescentar os DTOs**

Ao final de `Dtos/DashboardDreDtos.cs`:

```csharp
public record PontoDeSerieDto(
    string Rotulo,
    DateOnly Inicio,
    decimal ReceitaLiquida,
    decimal ResultadoOperacional,
    decimal LucroLiquido,
    decimal? MargemBruta,
    decimal? MargemOperacional,
    decimal? MargemLiquida);

/// <summary><c>PercentualAv</c> no período atual: sobre a Receita Bruta nas cinco deduções, sobre a Líquida no resto.</summary>
public record LinhaDaMatrizDto(
    string ChaveOrdem,
    string Descricao,
    string? Papel,
    bool Calculada,
    bool NaoSoma,
    decimal Atual,
    decimal? Base,
    decimal? VariacaoAbsoluta,
    decimal? VariacaoPercentual,
    decimal? PercentualAv,
    DetalheDisponivelDto? Detalhe);

public record FatiaDeCustoDto(string Descricao, decimal Valor, decimal PercentualDoTotal);

public record ExecutivaDto(
    string Comparacao,
    DateOnly Inicio,
    DateOnly Fim,
    DateOnly? BaseInicio,
    DateOnly? BaseFim,
    IReadOnlyList<KpiDto> Kpis,
    IReadOnlyList<PontoDeSerieDto> Serie,
    IReadOnlyList<LinhaDaMatrizDto> Matriz,
    IReadOnlyList<FatiaDeCustoDto> Composicao,
    IReadOnlyList<string> Avisos,
    DateTimeOffset ApuradoEm,
    long DuracaoMs,
    BaseDto? Base);

/// <summary>Gasto (valor em módulo) de um centro ou conta da análise. Só entra quem tem despesa.</summary>
public record CentroDto(
    string ChaveOrdem,
    string Descricao,
    decimal Atual,
    decimal? Base,
    decimal? VariacaoAbsoluta,
    decimal? VariacaoPercentual,
    decimal PercentualDoTotal,
    DetalheDisponivelDto? Detalhe);

public record CentrosDto(
    string Comparacao,
    DateOnly Inicio,
    DateOnly Fim,
    DateOnly? BaseInicio,
    DateOnly? BaseFim,
    decimal TotalAtual,
    decimal? TotalBase,
    IReadOnlyList<CentroDto> Centros,
    IReadOnlyList<string> Avisos,
    DateTimeOffset ApuradoEm,
    long DuracaoMs,
    BaseDto? Base);
```

- [ ] **Step 4: Implementar `MontadorDoDashboard`**

```csharp
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.DashboardDre.Dtos;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre;

/// <summary>
/// Monta as respostas da Visão Executiva e de Centros de Custo a partir de uma apuração lida.
/// Funções puras: nada aqui toca banco, e tudo é conferido pelo dc115.
/// </summary>
internal static class MontadorDoDashboard
{
    /// <summary>Quantas fatias a composição mostra antes de agrupar o resto em "Outras".</summary>
    private const int FatiasVisiveis = 8;

    // As cinco deduções têm %AV sobre a Receita Bruta; o resto, sobre a Líquida (mesma regra do DRE).
    private static readonly HashSet<string> PapeisSobreReceitaBruta =
        ["abat-desc", "devolucao", "st", "pis", "cofins"];

    public static ExecutivaDto Executiva(LeituraDaApuracao l, string comparacao, BaseDto? baseAtual)
    {
        var (bi, bf) = Intervalo(l, 1);
        var (ai, af) = Intervalo(l, 0);
        var rb = l.Valor("receita-bruta", 0);
        var rl = l.Valor("receitas-liquidas", 0);

        return new ExecutivaDto(
            comparacao, ai, af, bi, bf,
            CalculadorDeKpis.Calcular(l),
            Serie(l),
            Matriz(l, rb, rl),
            Composicao(l),
            l.Apuracao.Avisos, l.Apuracao.ApuradoEm, l.Apuracao.DuracaoMs, baseAtual);
    }

    public static CentrosDto Centros(LeituraDaApuracao l, string comparacao, BaseDto? baseAtual)
    {
        var (bi, bf) = Intervalo(l, 1);
        var (ai, af) = Intervalo(l, 0);

        // Só linhas de despesa: conta que soma (não calculada, não informativa) e com valor
        // negativo no período. Receita financeira e créditos ficam de fora do ranking de gasto.
        var gastos = l.Linhas
            .Where(x => !x.Calculada && !x.NaoSoma)
            .Select(x => (Linha: x, Atual: -l.Soma(x, 0), Base: l.TemBase ? -l.Soma(x, 1) : (decimal?)null))
            .Where(x => x.Atual > 0m || x.Base is > 0m)
            .ToList();

        var totalAtual = gastos.Sum(x => Math.Max(0m, x.Atual));
        var totalBase = l.TemBase ? gastos.Sum(x => Math.Max(0m, x.Base ?? 0m)) : (decimal?)null;

        var centros = gastos
            .OrderByDescending(x => x.Atual)
            .Select(x => new CentroDto(
                x.Linha.ChaveOrdem, x.Linha.Descricao,
                Math.Max(0m, x.Atual), x.Base is { } b ? Math.Max(0m, b) : null,
                x.Base is { } bb ? Math.Max(0m, x.Atual) - Math.Max(0m, bb) : null,
                x.Base is { } b2 && Math.Max(0m, b2) != 0m
                    ? Math.Round((Math.Max(0m, x.Atual) - Math.Max(0m, b2)) / Math.Max(0m, b2) * 100m, 2)
                    : null,
                totalAtual == 0m ? 0m : Math.Round(Math.Max(0m, x.Atual) / totalAtual * 100m, 2),
                x.Linha.Detalhe))
            .ToList();

        return new CentrosDto(
            comparacao, ai, af, bi, bf, totalAtual, totalBase, centros,
            l.Apuracao.Avisos, l.Apuracao.ApuradoEm, l.Apuracao.DuracaoMs, baseAtual);
    }

    private static (DateOnly Inicio, DateOnly Fim) Intervalo(LeituraDaApuracao l, int bloco)
    {
        var ps = l.Periodos(bloco);
        return ps.Count == 0
            ? (default, default)
            : (ps.Min(p => p.DataInicio), ps.Max(p => p.DataFim));
    }

    private static IReadOnlyList<PontoDeSerieDto> Serie(LeituraDaApuracao l)
    {
        decimal Valor(string papel, string mesAno) =>
            l.PorPapel(papel)?.Valores.FirstOrDefault(v => v.MesAno == mesAno)?.Valor ?? 0m;

        return l.Periodos(0)
            .OrderBy(p => p.DataInicio)
            .Select(p =>
            {
                var rl = Valor("receitas-liquidas", p.MesAno);
                var lb = Valor("lucro-bruto", p.MesAno);
                var ro = Valor("resultado-operacional", p.MesAno);
                var ll = Valor("lucro-liquido", p.MesAno);
                return new PontoDeSerieDto(
                    p.Rotulo, p.DataInicio, rl, ro, ll,
                    CalculadorDeKpis.Margem(lb, rl),
                    CalculadorDeKpis.Margem(ro, rl),
                    CalculadorDeKpis.Margem(ll, rl));
            })
            .ToList();
    }

    private static IReadOnlyList<LinhaDaMatrizDto> Matriz(LeituraDaApuracao l, decimal rb, decimal rl)
    {
        var linhas = new List<LinhaDaMatrizDto>();

        foreach (var x in l.Linhas)
        {
            var atual = l.Soma(x, 0);
            decimal? basev = l.TemBase ? l.Soma(x, 1) : null;

            // Conta sem nenhum movimento nos dois períodos é ruído; totalizador aparece sempre.
            if (!x.Calculada && atual == 0m && (basev ?? 0m) == 0m) continue;

            var divisor = x.Papel is { } p && PapeisSobreReceitaBruta.Contains(p) ? rb : rl;

            linhas.Add(new LinhaDaMatrizDto(
                x.ChaveOrdem, x.Descricao, x.Papel, x.Calculada, x.NaoSoma,
                atual, basev,
                basev is { } b ? atual - b : null,
                basev is { } b2 && b2 != 0m ? Math.Round((atual - b2) / Math.Abs(b2) * 100m, 2) : null,
                divisor == 0m ? null : Math.Round(atual / divisor * 100m, 2),
                x.Detalhe));
        }

        return linhas;
    }

    private static IReadOnlyList<FatiaDeCustoDto> Composicao(LeituraDaApuracao l)
    {
        var despesas = l.Linhas
            .Where(x => !x.Calculada && !x.NaoSoma)
            .Select(x => (x.Descricao, Valor: -l.Soma(x, 0)))
            .Where(x => x.Valor > 0m)
            .OrderByDescending(x => x.Valor)
            .ToList();

        var total = despesas.Sum(x => x.Valor);
        if (total == 0m) return [];

        var visiveis = despesas.Take(FatiasVisiveis).ToList();
        var resto = despesas.Skip(FatiasVisiveis).Sum(x => x.Valor);
        if (resto > 0m) visiveis.Add(("Outras", resto));

        return visiveis
            .Select(x => new FatiaDeCustoDto(x.Descricao, x.Valor, Math.Round(x.Valor / total * 100m, 2)))
            .ToList();
    }
}
```

- [ ] **Step 5: Rodar e ver passar**

Run: o comando do dc115. Expected: nenhum `FALHA`.
Atenção ao `%AV` do teste (−15%): a conta é −15.000 sobre RL 100.000. Se o resultado divergir, confira
se `rl` está lendo o bloco 0.

---

### Task 4: API — ponte de variação e oscilações

**Files:**
- Modify: `Dtos/DashboardDreDtos.cs`
- Create: `PonteDeVariacao.cs`, `DiagnosticoDeOscilacoes.cs`
- Test: `docs/rotinas/9815-dre-gerencial/validacao/dc116_ponte_e_oscilacoes.cs`

**Interfaces:**
- Consumes: `LeituraDaApuracao`.
- Produces:
  - `PonteDeVariacao.Calcular(LeituraDaApuracao, string totalizador)` → `PonteDto?`
    (`totalizador`: `lucro-liquido` ou `resultado-operacional`; nulo se não há base).
  - `DiagnosticoDeOscilacoes.Calcular(LeituraDaApuracao, decimal pisoAbsoluto, decimal pisoPercentual, int limite)`
    → `IReadOnlyList<OscilacaoDto>`.
  - DTOs: `BarraDePonteDto`, `PonteDto`, `OscilacaoDto`, `InvestigacaoDto`.

- [ ] **Step 1: Escrever o teste que falha**

```csharp
#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// dc116 — a ponte de variação e o diagnóstico de oscilações (07/12/2026).
//   dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc116_ponte_e_oscilacoes.cs -p:BaseOutputPath="$TEMP/dc116/"

using Epoca.Kpi.Api.Application.Features.DashboardDre;
using Epoca.Kpi.Api.Application.Features.DashboardDre.Dtos;
using Epoca.Kpi.Api.Application.Features.DreGerencial;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;
using Epoca.Kpi.Api.Domain.Entities;

var falhas = 0;
var n = 0;
void Afirmar(bool ok, string oque, string detalhe = "")
{
    n++;
    Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque}{(detalhe.Length > 0 ? "   " + detalhe : "")}");
    if (!ok) falhas++;
}

LinhaEstruturaDre Linha(int id, string chave, string nome, string flags) => new()
{
    Id = id, CodGruConta = chave, Grupo = nome, InfContas = "N",
    AntesRo = flags[..1], AntesLl = flags[1..2], AntesLf = flags[2..],
};

var estrutura = new List<LinhaEstruturaDre>
{
    Linha(1, "-1", "(+) RECEITA BRUTA", "SSS"),
    Linha(2, "-4", "(=) RECEITAS LIQUIDAS", "SSS"),
    Linha(3, "-6", "(=) CMV LIQ.", "SSS"),
    Linha(5, "-5", "LUCRO BRUTO", "SSS"),
    Linha(10, "1001", "ADMINISTRATIVO", "SSS"),
    Linha(11, "2801", "TRANSPORTES MATRIZ", "SSS"),
    Linha(12, "3301", "MARKETING", "SSS"),
    Linha(13, "3401", "TELEFONIA", "SSS"),
    Linha(20, "-20", "Sub-Total -> Despesas Operacionais", "SSS"),
    Linha(30, "-30", "RESULTADO OPERACIONAL", "NSS"),
    Linha(31, "8001", "RECEITAS FINANCEIRAS", "NSS"),
    Linha(40, "-40", "LUCRO LIQUIDO", "NNS"),
};

DespesaDre Despesa(string chave, string flags, decimal valor) => new()
{
    GrupoConta = chave,
    AntesRo = flags[..1], AntesLl = flags[1..2], AntesLf = flags[2..],
    MesAno = "01/2026", Mes = "01", Ano = 2026, VlRealizado = valor, QdeReg = 1,
};

FaturamentoDre Fat(decimal bruta, decimal liquida, decimal cmv) => new()
{
    MesAno = "01/2026", ReceitaBruta = bruta, AbatDesc = bruta - liquida, ReceitaLiquida = liquida,
    ReceitaLiquidaTotal = liquida, CmvLiq = cmv,
};

// Atual (jul): RL 100.000, CMV 40.000; ADM −15.000, TRANSP −5.000, MKT −30.000, TEL −1.000; RF +5.000.
// Base  (jun): RL  80.000, CMV 40.000; ADM −10.000, TRANSP −10.000, MKT −10.000, TEL −900;  sem RF.
// Meses anteriores da base (mai, abr) entram como colunas do bloco 1 para o "recorrente".
ColunaApuracao Col(string chave, string rot, int mes, int bloco, decimal rl, decimal adm, decimal tr, decimal mkt, decimal tel, decimal rf) =>
    new(chave, rot, new DateOnly(2026, mes, 1), new DateOnly(2026, mes, DateTime.DaysInMonth(2026, mes)),
        [Despesa("1001", "SSS", adm), Despesa("2801", "SSS", tr), Despesa("3301", "SSS", mkt),
         Despesa("3401", "SSS", tel), Despesa("8001", "NSS", rf)],
        Fat(rl + 20000m, rl, 40000m), Bloco: bloco);

var apuracao = MontadorDre.Montar(
    estrutura,
    [
        Col("07/2026", "Jul/2026", 7, 0, 100000m, -15000m, -5000m, -30000m, -1000m, 5000m),
        Col("1:06/2026", "Jun/2026", 6, 1, 80000m, -10000m, -10000m, -10000m, -900m, 0m),
    ],
    new DespesasFiltroDto(["7"], new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31), "competencia",
        "conta-gerencial", "comparar-anos", null, new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 30)),
    0, []);
var l = new LeituraDaApuracao(apuracao, false);

Console.WriteLine("\n══ dc116 — ponte e oscilações ══\n");

// ── 1. Ponte do Lucro Líquido ──────────────────────────────────────────────────────────────
var ponte = PonteDeVariacao.Calcular(l, "lucro-liquido")!;
Afirmar(ponte.ValorBase == l.Valor("lucro-liquido", 1) && ponte.ValorAtual == l.Valor("lucro-liquido", 0),
    "a ponte parte do LL da base e chega ao LL atual", $"{ponte.ValorBase} → {ponte.ValorAtual}");
Afirmar(ponte.ValorBase + ponte.Barras.Sum(b => b.Delta) == ponte.ValorAtual,
    "A SOMA DAS BARRAS FECHA com a variação do Lucro Líquido",
    $"{ponte.ValorBase} + {ponte.Barras.Sum(b => b.Delta)} = {ponte.ValorBase + ponte.Barras.Sum(b => b.Delta)}");
Afirmar(ponte.Barras[0].Rotulo == "LUCRO BRUTO", "a primeira barra é o Lucro Bruto", ponte.Barras[0].Rotulo);
Afirmar(ponte.Barras.Any(b => b.Rotulo == "RECEITAS FINANCEIRAS" && b.Delta == 5000m),
    "a conta pós-operacional entra na ponte do LL");
Afirmar(ponte.Barras.Skip(1).Zip(ponte.Barras.Skip(2), (a, b) => Math.Abs(a.Delta) >= Math.Abs(b.Delta)).All(x => x),
    "depois do Lucro Bruto, da maior variação para a menor");

// ── 2. Ponte do Resultado Operacional ──────────────────────────────────────────────────────
var ponteRo = PonteDeVariacao.Calcular(l, "resultado-operacional")!;
Afirmar(ponteRo.ValorBase + ponteRo.Barras.Sum(b => b.Delta) == ponteRo.ValorAtual,
    "a ponte do Resultado Operacional também fecha");
Afirmar(ponteRo.Barras.All(b => b.Rotulo != "RECEITAS FINANCEIRAS"),
    "e não leva a conta pós-operacional");

// ── 3. Limite de barras agrupa em "Demais contas" sem quebrar a soma ──────────────────────
var curta = PonteDeVariacao.Calcular(l, "lucro-liquido", maximoDeBarras: 3)!;
Afirmar(curta.Barras.Count == 3 && curta.Barras[^1].Rotulo == "Demais contas", "limite de 3 barras agrupa o resto",
    string.Join(" | ", curta.Barras.Select(b => b.Rotulo)));
Afirmar(curta.ValorBase + curta.Barras.Sum(b => b.Delta) == curta.ValorAtual, "e a soma continua fechando");

// ── 4. Sem base ────────────────────────────────────────────────────────────────────────────
var semBase = MontadorDre.Montar(
    estrutura, [Col("07/2026", "Jul/2026", 7, 0, 100000m, -15000m, -5000m, -30000m, -1000m, 5000m)],
    new DespesasFiltroDto(["7"], new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31), "competencia", "conta-gerencial"),
    0, []);
Afirmar(PonteDeVariacao.Calcular(new LeituraDaApuracao(semBase, false), "lucro-liquido") is null,
    "sem base não há ponte");

// ── 5. Oscilações ──────────────────────────────────────────────────────────────────────────
var osc = DiagnosticoDeOscilacoes.Calcular(l, pisoAbsoluto: 3000m, pisoPercentual: 10m, limite: 50);
var porNome = osc.ToDictionary(o => o.Descricao, StringComparer.OrdinalIgnoreCase);

Afirmar(porNome.ContainsKey("MARKETING") && porNome["MARKETING"].Delta == -20000m && porNome["MARKETING"].DeltaPercentual == 200m,
    "MARKETING: −20.000, +200% sobre o módulo da base");
Afirmar(porNome.ContainsKey("TRANSPORTES MATRIZ") && porNome["TRANSPORTES MATRIZ"].Delta == 5000m,
    "TRANSPORTES MATRIZ: variação de +5.000 (gasto caiu)");
Afirmar(porNome.ContainsKey("RECEITAS FINANCEIRAS") && porNome["RECEITAS FINANCEIRAS"].Nova,
    "RECEITAS FINANCEIRAS: base zero → marcada como nova");
Afirmar(!porNome.ContainsKey("TELEFONIA"), "TELEFONIA: −100 está abaixo dos pisos, não aparece");
Afirmar(porNome.ContainsKey("ADMINISTRATIVO"),
    "ADMINISTRATIVO: −5.000 passa no piso em R$ e +50% passa no %, então aparece");
Afirmar(osc[0].Descricao == "MARKETING", "a maior variação em módulo vem primeiro", osc[0].Descricao);

var pisoAlto = DiagnosticoDeOscilacoes.Calcular(l, pisoAbsoluto: 3000m, pisoPercentual: 60m, limite: 50);
Afirmar(pisoAlto.All(o => o.Descricao != "ADMINISTRATIVO"), "piso de 60% tira o ADMINISTRATIVO (+50%) da lista");

// ── 6. Recorrente × pontual ────────────────────────────────────────────────────────────────
Afirmar(porNome["MARKETING"].Recorrente, "MARKETING existia no mês-base: recorrente");
Afirmar(!porNome["RECEITAS FINANCEIRAS"].Recorrente, "RECEITAS FINANCEIRAS não existia na base: pontual");

Console.WriteLine(falhas == 0 ? $"\n✓ dc116 passou — {n} conferências\n" : $"\n✗ {falhas} falha(s) de {n}\n");
return falhas == 0 ? 0 : 1;
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc116_ponte_e_oscilacoes.cs -p:BaseOutputPath="$TEMP/dc116/"`
Expected: erro de compilação (`PonteDeVariacao`, `DiagnosticoDeOscilacoes` não existem).

- [ ] **Step 3: Acrescentar os DTOs**

Ao final de `Dtos/DashboardDreDtos.cs`:

```csharp
public record BarraDePonteDto(string Rotulo, string? ChaveOrdem, decimal Delta, DetalheDisponivelDto? Detalhe);

/// <summary>Do valor da base ao atual: <c>ValorBase + Σ Barras.Delta = ValorAtual</c>.</summary>
public record PonteDto(string Totalizador, decimal ValorBase, decimal ValorAtual, IReadOnlyList<BarraDePonteDto> Barras);

/// <summary>
/// <c>Nova</c>: a base é zero. <c>Recorrente</c>: a conta tinha valor em pelo menos metade dos
/// meses do período base.
/// </summary>
public record OscilacaoDto(
    string ChaveOrdem,
    string Descricao,
    decimal Atual,
    decimal Base,
    decimal Delta,
    decimal? DeltaPercentual,
    bool Nova,
    bool Recorrente,
    DetalheDisponivelDto? Detalhe);

public record InvestigacaoDto(
    string Comparacao,
    string Analise,
    DateOnly Inicio,
    DateOnly Fim,
    DateOnly? BaseInicio,
    DateOnly? BaseFim,
    PonteDto? Ponte,
    IReadOnlyList<OscilacaoDto> Oscilacoes,
    decimal PisoAbsoluto,
    decimal PisoPercentual,
    IReadOnlyList<string> Avisos,
    DateTimeOffset ApuradoEm,
    long DuracaoMs,
    BaseDto? Base);
```

- [ ] **Step 4: Implementar `PonteDeVariacao`**

```csharp
using Epoca.Kpi.Api.Application.Features.DashboardDre.Dtos;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre;

/// <summary>
/// A cascata do valor da base ao valor atual de um totalizador (spec de 07/12/2026).
///
/// <para><b>Lucro Líquido:</b> o Lucro Bruto mais a soma das contas que somam
/// (<c>!Calculada &amp;&amp; !NaoSoma</c>) — a identidade do <c>MontadorDre</c>
/// (<c>LL = LUCRO BRUTO + Total das Despesas</c>). <b>Resultado Operacional:</b> a linha que abre o
/// resultado (o <c>SUBTOTAL POSITIVO</c> em C. Custo Principal, o Lucro Bruto nas demais) mais as
/// parcelas do <c>Sub-Total</c>. Em qualquer caso, <b>a soma das barras fecha com a variação</b> —
/// o que o dc116 confere.</para>
/// </summary>
internal static class PonteDeVariacao
{
    public const int MaximoDeBarras = 12;
    public const string RotuloDoResto = "Demais contas";

    public static PonteDto? Calcular(LeituraDaApuracao l, string totalizador, int maximoDeBarras = MaximoDeBarras)
    {
        if (!l.TemBase) return null;

        var (baseV, atualV, barras) = totalizador switch
        {
            "lucro-liquido" => (
                l.Valor("lucro-liquido", 1), l.Valor("lucro-liquido", 0),
                BarrasDoLucroLiquido(l)),
            "resultado-operacional" => (
                l.Valor("resultado-operacional", 1), l.Valor("resultado-operacional", 0),
                BarrasDoResultadoOperacional(l)),
            _ => (0m, 0m, (List<BarraDePonteDto>?)null),
        };

        if (barras is null) return null;

        // O Lucro Bruto (ou o que abre o resultado) fica sempre à frente; o resto, da maior
        // variação para a menor, e o que passar do limite vira "Demais contas".
        var abertura = barras.Take(1).ToList();
        var contas = barras.Skip(1)
            .Where(b => b.Delta != 0m)
            .OrderByDescending(b => Math.Abs(b.Delta))
            .ToList();

        var espaco = Math.Max(0, maximoDeBarras - abertura.Count);
        if (contas.Count > espaco && espaco > 0)
        {
            var visiveis = contas.Take(espaco - 1).ToList();
            var resto = contas.Skip(espaco - 1).Sum(b => b.Delta);
            visiveis.Add(new BarraDePonteDto(RotuloDoResto, null, resto, null));
            contas = visiveis;
        }

        return new PonteDto(totalizador, baseV, atualV, [.. abertura, .. contas]);
    }

    private static List<BarraDePonteDto> BarrasDoLucroLiquido(LeituraDaApuracao l)
    {
        var barras = new List<BarraDePonteDto> { Barra(l, l.PorPapel("lucro-bruto")) };
        barras.AddRange(l.Linhas
            .Where(x => !x.Calculada && !x.NaoSoma)
            .Select(x => Barra(l, x)));
        return barras;
    }

    private static List<BarraDePonteDto> BarrasDoResultadoOperacional(LeituraDaApuracao l)
    {
        var abertura = l.PorPapel("subtotal-positivo") ?? l.PorPapel("lucro-bruto");
        var barras = new List<BarraDePonteDto> { Barra(l, abertura) };

        var subTotal = l.PorPapel("sub-total");
        if (subTotal is not null)
        {
            var chaves = subTotal.Composicao
                .Where(p => p.ChaveOrdem is not null)
                .Select(p => p.ChaveOrdem!)
                .ToHashSet(StringComparer.Ordinal);
            barras.AddRange(l.Linhas.Where(x => chaves.Contains(x.ChaveOrdem)).Select(x => Barra(l, x)));
        }

        return barras;
    }

    private static BarraDePonteDto Barra(LeituraDaApuracao l, Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos.LinhaDreDto? linha) =>
        linha is null
            ? new BarraDePonteDto("—", null, 0m, null)
            : new BarraDePonteDto(linha.Descricao, linha.ChaveOrdem, l.Soma(linha, 0) - l.Soma(linha, 1), linha.Detalhe);
}
```

- [ ] **Step 5: Implementar `DiagnosticoDeOscilacoes`**

```csharp
using Epoca.Kpi.Api.Application.Features.DashboardDre.Dtos;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre;

/// <summary>
/// As maiores oscilações entre o período atual e a base (spec de 07/12/2026).
///
/// <para><b>Entra quem passa nos dois pisos</b> — variação em R$ e em %. Conta com base zero é
/// <c>Nova</c> e passa só pelo piso em R$: não existe percentual sobre zero. <b>Recorrente</b> é
/// a conta com valor em pelo menos metade dos meses do período base; sem meses na base, pontual.
/// Nada é excluído de soma nenhuma: é só o destaque que o analista investiga.</para>
/// </summary>
internal static class DiagnosticoDeOscilacoes
{
    public const decimal PisoAbsolutoPadrao = 10000m;
    public const decimal PisoPercentualPadrao = 10m;
    public const int LimitePadrao = 50;

    public static IReadOnlyList<OscilacaoDto> Calcular(
        LeituraDaApuracao l, decimal pisoAbsoluto, decimal pisoPercentual, int limite)
    {
        if (!l.TemBase) return [];

        var mesesDaBase = l.Periodos(1).Select(p => p.MesAno).ToList();
        var minimoParaSerRecorrente = (int)Math.Ceiling(mesesDaBase.Count / 2.0);

        var resultado = new List<OscilacaoDto>();

        foreach (var x in l.Linhas.Where(x => !x.Calculada))
        {
            var atual = l.Soma(x, 0);
            var basev = l.Soma(x, 1);
            var delta = atual - basev;

            if (Math.Abs(delta) < pisoAbsoluto) continue;

            var nova = basev == 0m;
            decimal? percentual = nova ? null : Math.Round(delta / Math.Abs(basev) * 100m, 2);

            if (!nova && Math.Abs(percentual!.Value) < pisoPercentual) continue;

            var mesesComValor = x.Valores.Count(v => mesesDaBase.Contains(v.MesAno) && v.Valor != 0m);
            var recorrente = mesesDaBase.Count > 0 && mesesComValor >= minimoParaSerRecorrente;

            resultado.Add(new OscilacaoDto(
                x.ChaveOrdem, x.Descricao, atual, basev, delta, percentual, nova, recorrente, x.Detalhe));
        }

        return resultado
            .OrderByDescending(o => Math.Abs(o.Delta))
            .Take(limite)
            .ToList();
    }
}
```

- [ ] **Step 6: Rodar e ver passar**

Run: o comando do Step 2. Expected: nenhum `FALHA`.

---

### Task 5: API — serviço, controller e módulo

**Files:**
- Create: `DashboardDreService.cs`, `DashboardDreModule.cs`,
  `api-new-kpi/Controllers/DashboardDreController.cs`

**Interfaces:**
- Consumes: `DreGerencialService.ApurarAsync(DespesasFiltroDto, CancellationToken)` →
  `Result<ApuracaoDto>`; `IBaseAtual.Base`; `MontadorDoDashboard`; `PonteDeVariacao`;
  `DiagnosticoDeOscilacoes`; `PeriodosDoDashboard`.
- Produces: `POST /api/dashboard-dre/{executiva|centros|investigacao}`.

> **Ruling (plano × spec):** a spec lista `investigacao/ponte` e `investigacao/oscilacoes` como dois
> endpoints. Ambos nascem da **mesma** apuração, que leva dezenas de segundos; dois endpoints
> custariam duas apurações. O plano usa **um** `POST /investigacao` que devolve ponte e oscilações
> juntas, e `POST` (não `GET`) porque o corpo leva listas de filiais e fornecedores, como em
> `/api/dre-gerencial/apuracao`. Custo se estiver errado: separar o endpoint depois é trivial.

- [ ] **Step 1: Implementar o serviço**

```csharp
using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.DashboardDre.Dtos;
using Epoca.Kpi.Api.Application.Features.DreGerencial;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre;

/// <summary>
/// O dashboard do DRE (07/12/2026): três respostas montadas sobre <b>a mesma apuração</b> que a
/// tela do DRE usa. Nada aqui consulta o banco por conta própria — o número só pode ser o da
/// 9815, com as regras da base do login.
///
/// <para>Cada chamada é uma apuração em <c>comparar-anos</c>: o <c>Bloco 0</c> é o período atual e
/// o <c>Bloco 1</c>, a base. O front pede "anterior" e "ano-anterior" em sequência — nunca em
/// paralelo, para não disputar o pool de conexões (ver PARALELISMO.md).</para>
/// </summary>
public sealed class DashboardDreService
{
    private const string AnaliseDaExecutiva = "grupo-contas";
    private const string AnaliseDosCentros = "ccusto-principal";
    private const string AnaliseDaInvestigacao = "conta-gerencial";

    private readonly DreGerencialService _dre;
    private readonly IBaseAtual _baseAtual;

    public DashboardDreService(DreGerencialService dre, IBaseAtual baseAtual)
    {
        _dre = dre;
        _baseAtual = baseAtual;
    }

    public async Task<Result<ExecutivaDto>> ExecutivaAsync(FiltroDashboardDto f, CancellationToken ct)
    {
        var lida = await ApurarAsync(f, AnaliseDaExecutiva, ct);
        return lida.Falha
            ? Result<ExecutivaDto>.Invalido(lida.Erro!)
            : Result<ExecutivaDto>.Ok(MontadorDoDashboard.Executiva(lida.Valor!, f.Comparacao, Base()));
    }

    public async Task<Result<CentrosDto>> CentrosAsync(FiltroDashboardDto f, CancellationToken ct)
    {
        var lida = await ApurarAsync(f, AnaliseDosCentros, ct);
        return lida.Falha
            ? Result<CentrosDto>.Invalido(lida.Erro!)
            : Result<CentrosDto>.Ok(MontadorDoDashboard.Centros(lida.Valor!, f.Comparacao, Base()));
    }

    public async Task<Result<InvestigacaoDto>> InvestigacaoAsync(
        FiltroDashboardDto f,
        string totalizador,
        decimal? pisoAbsoluto,
        decimal? pisoPercentual,
        CancellationToken ct)
    {
        var lida = await ApurarAsync(f, AnaliseDaInvestigacao, ct);
        if (lida.Falha) return Result<InvestigacaoDto>.Invalido(lida.Erro!);

        var l = lida.Valor!;
        var pa = pisoAbsoluto ?? DiagnosticoDeOscilacoes.PisoAbsolutoPadrao;
        var pp = pisoPercentual ?? DiagnosticoDeOscilacoes.PisoPercentualPadrao;
        var ps = l.Periodos(1);
        var pa0 = l.Periodos(0);

        return Result<InvestigacaoDto>.Ok(new InvestigacaoDto(
            f.Comparacao, AnaliseDaInvestigacao,
            pa0.Count == 0 ? f.DataInicio : pa0.Min(p => p.DataInicio),
            pa0.Count == 0 ? f.DataFim : pa0.Max(p => p.DataFim),
            ps.Count == 0 ? null : ps.Min(p => p.DataInicio),
            ps.Count == 0 ? null : ps.Max(p => p.DataFim),
            PonteDeVariacao.Calcular(l, totalizador),
            DiagnosticoDeOscilacoes.Calcular(l, pa, pp, DiagnosticoDeOscilacoes.LimitePadrao),
            pa, pp,
            l.Apuracao.Avisos, l.Apuracao.ApuradoEm, l.Apuracao.DuracaoMs, Base()));
    }

    private async Task<Result<LeituraDaApuracao>> ApurarAsync(FiltroDashboardDto f, string analise, CancellationToken ct)
    {
        var periodoBase = PeriodosDoDashboard.Base(f.DataInicio, f.DataFim, f.Comparacao);
        if (periodoBase is null)
        {
            return Result<LeituraDaApuracao>.Invalido(
                $"Comparação '{f.Comparacao}' não existe. Valores aceitos: " +
                $"{PeriodosDoDashboard.Anterior}, {PeriodosDoDashboard.AnoAnterior}.");
        }

        var filtro = new DespesasFiltroDto(
            f.Filiais, f.DataInicio, f.DataFim, f.Regime, analise,
            Modo: "comparar-anos",
            Anos: null,
            ComparacaoInicio: periodoBase.Value.Inicio,
            ComparacaoFim: periodoBase.Value.Fim,
            Fornecedores: f.Fornecedores);

        var apuracao = await _dre.ApurarAsync(filtro, ct);
        return apuracao.Falha
            ? Result<LeituraDaApuracao>.Invalido(apuracao.Erro!)
            : Result<LeituraDaApuracao>.Ok(new LeituraDaApuracao(apuracao.Valor!, f.OcultarBaixas));
    }

    private BaseDto Base() => BaseDto.De(_baseAtual.Base);
}
```

> Se `Result<T>.Invalido` não existir com essa assinatura, use a que `DreGerencialService` usa
> (`Result<ApuracaoDto>.Invalido(...)`, vista em `ApurarAsync`) — é a mesma classe.

- [ ] **Step 2: Implementar o módulo**

```csharp
using Epoca.Kpi.Api.Application.Common;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre;

/// <summary>
/// Dashboard do DRE (07/12/2026). Não tem repositório: lê pelo <c>DreGerencialService</c>.
/// Descoberto por reflexão, como os outros módulos.
/// </summary>
public sealed class DashboardDreModule : IModuleInstaller
{
    public string Nome => "DashboardDre";

    public void Instalar(IServiceCollection services, IConfiguration configuration)
    {
        services.AddScoped<DashboardDreService>();
    }
}
```

- [ ] **Step 3: Implementar o controller**

```csharp
using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Features.DashboardDre;
using Epoca.Kpi.Api.Application.Features.DashboardDre.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Epoca.Kpi.Api.Controllers;

/// <summary>Dashboard do DRE — mesma rotina 9815, mesmos números. Ver DashboardDreService.</summary>
[ApiController]
[Authorize]
[Route("api/dashboard-dre")]
public sealed class DashboardDreController : ControllerBase
{
    private readonly DashboardDreService _servico;

    public DashboardDreController(DashboardDreService servico) => _servico = servico;

    [HttpPost("executiva")]
    public async Task<IActionResult> Executiva([FromBody] FiltroDashboardDto filtro, CancellationToken ct) =>
        Responder(await _servico.ExecutivaAsync(filtro, ct));

    [HttpPost("centros")]
    public async Task<IActionResult> Centros([FromBody] FiltroDashboardDto filtro, CancellationToken ct) =>
        Responder(await _servico.CentrosAsync(filtro, ct));

    /// <summary>Ponte e oscilações na mesma apuração. <c>totalizador</c>: lucro-liquido (padrão) ou resultado-operacional.</summary>
    [HttpPost("investigacao")]
    public async Task<IActionResult> Investigacao(
        [FromBody] FiltroDashboardDto filtro,
        [FromQuery] string totalizador = "lucro-liquido",
        [FromQuery] decimal? pisoAbsoluto = null,
        [FromQuery] decimal? pisoPercentual = null,
        CancellationToken ct = default) =>
        Responder(await _servico.InvestigacaoAsync(filtro, totalizador, pisoAbsoluto, pisoPercentual, ct));

    private IActionResult Responder<T>(Result<T> resultado)
    {
        if (!resultado.Falha) return Ok(ApiResponse<T>.Ok(resultado.Valor!));

        var resposta = ApiResponse<object>.Falha(resultado.Erro!);
        return resultado.TipoErro switch
        {
            ResultErrorType.NaoEncontrado => NotFound(resposta),
            ResultErrorType.Proibido => StatusCode(StatusCodes.Status403Forbidden, resposta),
            ResultErrorType.Conflito => Conflict(resposta),
            _ => BadRequest(resposta),
        };
    }
}
```

- [ ] **Step 4: Compilar**

Run: `dotnet build api-new-kpi 2>&1 | grep -E "error|Build succeeded"`
Expected: `Build succeeded` e nenhum `error`. A rota só responde com a API no ar e login — a
conferência com dados reais é manual (Task 11).

- [ ] **Step 5: Regressão dos testes anteriores**

Run: dc113, dc114, dc115, dc116, dc91, dc93, dc110 (mesmo comando de cada, trocando o arquivo).
Expected: todos sem `FALHA`.

---

### Task 6: Front — tipos, filtros na URL e navegação

**Files:**
- Create: `client-new-kpi/types/dashboard-dre.ts`, `lib/dashboardDre/filtros.ts`,
  `lib/dashboardDre/mesclarExecutiva.ts`, `lib/dashboardDre/sentido.ts`
- Modify: `lib/navegacao.ts`
- Test: `docs/plataforma/validacao/dd1_filtros_do_dashboard.mjs`

**Interfaces:**
- Produces:
  - `FiltrosDoDashboard` (`filiais: string[]`, `inicio: string`, `fim: string`, `regime`,
    `comparacao`, `ocultarBaixas: boolean`).
  - `lerFiltros(params: URLSearchParams, hoje: Date): FiltrosDoDashboard`,
    `paraQuery(f): string`, `periodoPadrao(hoje: Date)`, `atalho(tipo, hoje)`.
  - `sentido(variacaoAbsoluta: number | null, maiorEMelhor: boolean): "favoravel"|"desfavoravel"|"neutro"`.
  - `mesclarExecutiva(anterior, anoAnterior)`.

- [ ] **Step 1: Escrever o teste que falha** (`dd1_filtros_do_dashboard.mjs`)

```js
// dd1 — filtros do dashboard na URL, atalhos de período e cor por sentido (07/12/2026).
//   node --experimental-transform-types docs/plataforma/validacao/dd1_filtros_do_dashboard.mjs

import { lerFiltros, paraQuery, periodoPadrao, atalho } from "../../../client-new-kpi/lib/dashboardDre/filtros.ts";
import { sentido } from "../../../client-new-kpi/lib/dashboardDre/sentido.ts";
import { mesclarExecutiva } from "../../../client-new-kpi/lib/dashboardDre/mesclarExecutiva.ts";

let falhas = 0;
let n = 0;
function afirmar(ok, oque, detalhe = "") {
  n++;
  console.log(`  ${ok ? "ok   " : "FALHA"} ${oque}${detalhe ? "   " + detalhe : ""}`);
  if (!ok) falhas++;
}
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const hoje = new Date(2026, 11, 7); // 07/12/2026

console.log("\n══ dd1 — dashboard: filtros, sentido e mescla ══\n");

// Período padrão: o mês fechado mais recente.
afirmar(igual(periodoPadrao(hoje), { inicio: "2026-11-01", fim: "2026-11-30" }), "padrão: novembro/2026 (mês fechado)");
afirmar(igual(periodoPadrao(new Date(2026, 0, 15)), { inicio: "2025-12-01", fim: "2025-12-31" }), "padrão em janeiro: dezembro do ano anterior");

// Atalhos.
afirmar(igual(atalho("ytd", hoje), { inicio: "2026-01-01", fim: "2026-11-30" }), "YTD: de janeiro ao último mês fechado");
afirmar(igual(atalho("12m", hoje), { inicio: "2025-12-01", fim: "2026-11-30" }), "últimos 12 meses fechados");
afirmar(igual(atalho("trimestre", hoje), { inicio: "2026-09-01", fim: "2026-11-30" }), "último trimestre fechado (3 meses)");

// URL ↔ filtros.
const f = lerFiltros(new URLSearchParams("filiais=7,12&inicio=2026-07-01&fim=2026-07-31&regime=caixa&comparacao=ano-anterior&baixas=0"), hoje);
afirmar(igual(f.filiais, ["7", "12"]) && f.regime === "caixa" && f.comparacao === "ano-anterior" && f.ocultarBaixas === false,
  "lê tudo da URL");

const vazio = lerFiltros(new URLSearchParams(""), hoje);
afirmar(vazio.filiais.length === 0 && vazio.regime === "competencia" && vazio.comparacao === "anterior" && vazio.ocultarBaixas === true,
  "sem URL: sem filiais, competência, anterior, baixas ocultas");
afirmar(vazio.inicio === "2026-11-01", "e o período padrão");

const ida = paraQuery(f);
afirmar(igual(lerFiltros(new URLSearchParams(ida), hoje), f), "paraQuery ↔ lerFiltros dão a volta inteira", ida);

const ruim = lerFiltros(new URLSearchParams("inicio=lixo&fim=2026-07-31&comparacao=orcado&regime=xyz"), hoje);
afirmar(ruim.inicio === "2026-11-01" && ruim.comparacao === "anterior" && ruim.regime === "competencia",
  "valor inválido na URL cai no padrão, em vez de quebrar a tela");

// Sentido (cor).
afirmar(sentido(500, true) === "favoravel", "receita subiu: favorável");
afirmar(sentido(-500, true) === "desfavoravel", "receita caiu: desfavorável");
afirmar(sentido(500, false) === "desfavoravel", "despesa subiu: desfavorável");
afirmar(sentido(-500, false) === "favoravel", "despesa caiu: favorável");
afirmar(sentido(0, true) === "neutro" && sentido(null, true) === "neutro", "zero ou ausente: neutro");

// Mescla das duas respostas.
const kpi = (codigo, atual, base) => ({
  codigo, rotulo: codigo, maiorEMelhor: true, pendente: false, valor: atual, margemPercentual: null,
  variacao: { base, absoluta: atual - base, percentual: base ? ((atual - base) / Math.abs(base)) * 100 : null },
});
const resposta = (comp, base) => ({
  comparacao: comp, inicio: "2026-07-01", fim: "2026-07-31", baseInicio: "x", baseFim: "y",
  kpis: [kpi("lucro-liquido", 100, base)], serie: [], matriz: [], composicao: [], avisos: [],
  apuradoEm: "", duracaoMs: 0, base: { id: "epoca", rotulo: "Época" },
});
const m = mesclarExecutiva(resposta("anterior", 80), resposta("ano-anterior", 50));
afirmar(m.kpis[0].vsAnterior?.absoluta === 20 && m.kpis[0].vsAnoAnterior?.absoluta === 50, "cada KPI leva as duas variações");
const m2 = mesclarExecutiva(resposta("anterior", 80), undefined);
afirmar(m2.kpis[0].vsAnoAnterior === null && m2.kpis[0].vsAnterior?.absoluta === 20, "enquanto o ano anterior não chega, ele é nulo");

console.log(falhas === 0 ? `\n✓ dd1 passou — ${n} conferências\n` : `\n✗ ${falhas} falha(s) de ${n}\n`);
process.exit(falhas === 0 ? 0 : 1);
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --experimental-transform-types docs/plataforma/validacao/dd1_filtros_do_dashboard.mjs`
Expected: `ERR_MODULE_NOT_FOUND` (os módulos não existem).

- [ ] **Step 3: Implementar `types/dashboard-dre.ts`**

```ts
/** Contratos de /api/dashboard-dre — espelham `DashboardDreDtos.cs`. */

import type { DetalheDisponivel } from "@/types/dre-gerencial";

export type Comparacao = "anterior" | "ano-anterior";

export interface Variacao {
  base: number;
  absoluta: number;
  /** Em pontos (25 = +25%). Nulo quando a base é zero. */
  percentual: number | null;
}

export interface Kpi {
  codigo: string;
  rotulo: string;
  maiorEMelhor: boolean;
  pendente: boolean;
  valor: number | null;
  margemPercentual: number | null;
  variacao: Variacao | null;
}

export interface PontoDeSerie {
  rotulo: string;
  inicio: string;
  receitaLiquida: number;
  resultadoOperacional: number;
  lucroLiquido: number;
  margemBruta: number | null;
  margemOperacional: number | null;
  margemLiquida: number | null;
}

export interface LinhaDaMatriz {
  chaveOrdem: string;
  descricao: string;
  papel: string | null;
  calculada: boolean;
  naoSoma: boolean;
  atual: number;
  base: number | null;
  variacaoAbsoluta: number | null;
  variacaoPercentual: number | null;
  percentualAv: number | null;
  detalhe: DetalheDisponivel | null;
}

export interface FatiaDeCusto {
  descricao: string;
  valor: number;
  percentualDoTotal: number;
}

interface Base {
  id: string;
  rotulo: string;
}

export interface RespostaExecutiva {
  comparacao: Comparacao;
  inicio: string;
  fim: string;
  baseInicio: string | null;
  baseFim: string | null;
  kpis: Kpi[];
  serie: PontoDeSerie[];
  matriz: LinhaDaMatriz[];
  composicao: FatiaDeCusto[];
  avisos: string[];
  apuradoEm: string;
  duracaoMs: number;
  base: Base | null;
}

export interface Centro {
  chaveOrdem: string;
  descricao: string;
  atual: number;
  base: number | null;
  variacaoAbsoluta: number | null;
  variacaoPercentual: number | null;
  percentualDoTotal: number;
  detalhe: DetalheDisponivel | null;
}

export interface RespostaCentros {
  comparacao: Comparacao;
  inicio: string;
  fim: string;
  baseInicio: string | null;
  baseFim: string | null;
  totalAtual: number;
  totalBase: number | null;
  centros: Centro[];
  avisos: string[];
  apuradoEm: string;
  duracaoMs: number;
  base: Base | null;
}

export interface BarraDePonte {
  rotulo: string;
  chaveOrdem: string | null;
  delta: number;
  detalhe: DetalheDisponivel | null;
}

export interface Ponte {
  totalizador: string;
  valorBase: number;
  valorAtual: number;
  barras: BarraDePonte[];
}

export interface Oscilacao {
  chaveOrdem: string;
  descricao: string;
  atual: number;
  base: number;
  delta: number;
  deltaPercentual: number | null;
  nova: boolean;
  recorrente: boolean;
  detalhe: DetalheDisponivel | null;
}

export interface RespostaInvestigacao {
  comparacao: Comparacao;
  analise: string;
  inicio: string;
  fim: string;
  baseInicio: string | null;
  baseFim: string | null;
  ponte: Ponte | null;
  oscilacoes: Oscilacao[];
  pisoAbsoluto: number;
  pisoPercentual: number;
  avisos: string[];
  apuradoEm: string;
  duracaoMs: number;
  base: Base | null;
}

/** Um KPI com as duas comparações lado a lado — o que o cartão desenha. */
export interface KpiMesclado extends Omit<Kpi, "variacao"> {
  vsAnterior: Variacao | null;
  vsAnoAnterior: Variacao | null;
}

export interface LinhaMesclada extends LinhaDaMatriz {
  baseAnoAnterior: number | null;
  variacaoAnoAnteriorAbsoluta: number | null;
  variacaoAnoAnteriorPercentual: number | null;
}

export interface ExecutivaMesclada extends Omit<RespostaExecutiva, "kpis" | "matriz"> {
  kpis: KpiMesclado[];
  matriz: LinhaMesclada[];
}
```

> Confira se `DetalheDisponivel` existe com esse nome em `types/dre-gerencial.ts`
> (`grep -n "DetalheDisponivel" types/dre-gerencial.ts`). Se o nome for outro, use-o.

- [ ] **Step 4: Implementar `lib/dashboardDre/filtros.ts`**

```ts
import type { Comparacao } from "@/types/dashboard-dre";

export type Regime = "competencia" | "caixa";

/** O que a URL guarda — e portanto o que a troca de tela preserva. */
export interface FiltrosDoDashboard {
  filiais: string[];
  inicio: string; // yyyy-MM-dd
  fim: string;
  regime: Regime;
  comparacao: Comparacao;
  ocultarBaixas: boolean;
}

export type Atalho = "mes" | "trimestre" | "ytd" | "12m";

const dois = (n: number) => String(n).padStart(2, "0");
const iso = (a: number, m: number, d: number) => `${a}-${dois(m)}-${dois(d)}`;
const ultimoDia = (a: number, m: number) => new Date(a, m, 0).getDate();

/** O último mês FECHADO: o mês corrente ainda não terminou, e o DRE dele seria parcial. */
function ultimoMesFechado(hoje: Date): { a: number; m: number } {
  const m = hoje.getMonth(); // 0-11 → mês anterior em 1-12 é o próprio `m`, com 0 virando dezembro
  return m === 0 ? { a: hoje.getFullYear() - 1, m: 12 } : { a: hoje.getFullYear(), m };
}

function recuar(a: number, m: number, meses: number): { a: number; m: number } {
  const total = a * 12 + (m - 1) - meses;
  return { a: Math.floor(total / 12), m: (total % 12) + 1 };
}

export function periodoPadrao(hoje: Date) {
  return atalho("mes", hoje);
}

export function atalho(tipo: Atalho, hoje: Date): { inicio: string; fim: string } {
  const fim = ultimoMesFechado(hoje);
  const fimIso = iso(fim.a, fim.m, ultimoDia(fim.a, fim.m));

  switch (tipo) {
    case "mes":
      return { inicio: iso(fim.a, fim.m, 1), fim: fimIso };
    case "trimestre": {
      const i = recuar(fim.a, fim.m, 2);
      return { inicio: iso(i.a, i.m, 1), fim: fimIso };
    }
    case "ytd":
      return { inicio: iso(fim.a, 1, 1), fim: fimIso };
    case "12m": {
      const i = recuar(fim.a, fim.m, 11);
      return { inicio: iso(i.a, i.m, 1), fim: fimIso };
    }
  }
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Lê a URL. **Valor inválido cai no padrão**: um link velho ou editado à mão não derruba a tela. */
export function lerFiltros(params: URLSearchParams, hoje: Date): FiltrosDoDashboard {
  const padrao = periodoPadrao(hoje);
  const inicio = params.get("inicio");
  const fim = params.get("fim");
  const datasValidas = inicio !== null && fim !== null && ISO.test(inicio) && ISO.test(fim) && inicio <= fim;

  const regime = params.get("regime");
  const comparacao = params.get("comparacao");

  return {
    filiais: (params.get("filiais") ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    inicio: datasValidas ? inicio : padrao.inicio,
    fim: datasValidas ? fim : padrao.fim,
    regime: regime === "caixa" ? "caixa" : "competencia",
    comparacao: comparacao === "ano-anterior" ? "ano-anterior" : "anterior",
    ocultarBaixas: params.get("baixas") !== "0",
  };
}

export function paraQuery(f: FiltrosDoDashboard): string {
  const p = new URLSearchParams();
  if (f.filiais.length > 0) p.set("filiais", f.filiais.join(","));
  p.set("inicio", f.inicio);
  p.set("fim", f.fim);
  p.set("regime", f.regime);
  p.set("comparacao", f.comparacao);
  if (!f.ocultarBaixas) p.set("baixas", "0");
  return p.toString();
}

/** O corpo que a API espera. `comparacao` vai por fora: a Executiva pede as duas. */
export function paraApi(f: FiltrosDoDashboard, comparacao: Comparacao) {
  return {
    filiais: f.filiais,
    dataInicio: f.inicio,
    dataFim: f.fim,
    regime: f.regime,
    comparacao,
    ocultarBaixas: f.ocultarBaixas,
  };
}
```

- [ ] **Step 5: Implementar `sentido.ts` e `mesclarExecutiva.ts`**

`lib/dashboardDre/sentido.ts`:

```ts
export type Sentido = "favoravel" | "desfavoravel" | "neutro";

/**
 * A cor de uma variação. Receita e lucro: subir é bom. Despesa (que o dashboard mostra em
 * módulo): subir é ruim. Sem variação, ou variação zero, não há o que colorir.
 */
export function sentido(variacaoAbsoluta: number | null, maiorEMelhor: boolean): Sentido {
  if (variacaoAbsoluta === null || variacaoAbsoluta === 0) return "neutro";
  const subiu = variacaoAbsoluta > 0;
  return subiu === maiorEMelhor ? "favoravel" : "desfavoravel";
}

/** O token de cor do tema para cada sentido — nunca um hex solto (dois temas). */
export const corDoSentido: Record<Sentido, string> = {
  favoravel: "var(--positive)",
  desfavoravel: "var(--negative)",
  neutro: "var(--text-muted)",
};
```

`lib/dashboardDre/mesclarExecutiva.ts`:

```ts
import type { ExecutivaMesclada, RespostaExecutiva } from "@/types/dashboard-dre";

/**
 * Junta as duas respostas da Executiva — "anterior" e "ano-anterior" — numa só. O período atual é o
 * mesmo nas duas; só a base muda. Enquanto a segunda não chega (ela é pedida depois da primeira),
 * a variação contra o ano anterior é nula e a tela mostra "—".
 */
export function mesclarExecutiva(
  anterior: RespostaExecutiva,
  anoAnterior: RespostaExecutiva | undefined,
): ExecutivaMesclada {
  const ano = new Map(anoAnterior?.kpis.map((k) => [k.codigo, k]) ?? []);
  const linhasAno = new Map(anoAnterior?.matriz.map((l) => [l.chaveOrdem, l]) ?? []);

  return {
    ...anterior,
    kpis: anterior.kpis.map(({ variacao, ...resto }) => ({
      ...resto,
      vsAnterior: variacao,
      vsAnoAnterior: ano.get(resto.codigo)?.variacao ?? null,
    })),
    matriz: anterior.matriz.map((l) => {
      const a = linhasAno.get(l.chaveOrdem);
      return {
        ...l,
        baseAnoAnterior: a?.base ?? null,
        variacaoAnoAnteriorAbsoluta: a?.variacaoAbsoluta ?? null,
        variacaoAnoAnteriorPercentual: a?.variacaoPercentual ?? null,
      };
    }),
  };
}
```

- [ ] **Step 6: Rodar e ver passar**

Run: o comando do Step 2. Expected: `✓ dd1 passou — 18 conferências`.
Se o Node recusar `@/` nos imports internos, os arquivos de `lib/dashboardDre` só importam **tipos**
(`import type`), que o `--experimental-transform-types` apaga — por isso o teste não precisa do alias.

- [ ] **Step 7: Entrar no menu**

Em `lib/navegacao.ts`, acrescente ao array `telas` do módulo `gerencial`, depois de "DRE Gerencial":

```ts
      {
        codigo: ROTINA_DRE,
        nome: "Visão Executiva",
        icone: "dre",
        descricao: "KPIs, margens e comparação por período",
        href: "/dashboard-dre/executiva",
      },
      {
        codigo: ROTINA_DRE,
        nome: "Centros de Custo",
        icone: "dre",
        descricao: "Gasto por centro e variação",
        href: "/dashboard-dre/centros",
      },
```

> **Ruling:** reaproveita o ícone `dre` — um ícone novo seria desenho novo em `Icones.tsx` por um
> detalhe visual, e a spec não pede. Custo se estiver errado: um `case` em `Icones.tsx`.
> A Investigação **não** entra no menu (abre por clique); `telaAtiva` já trata subpáginas, mas ela é
> irmã, não filha: a barra mostrará o item de origem ativo via a própria rota de origem — se isso
> não ficar claro na tela, a Task 10 acrescenta o item "Investigação" ao menu.

---

### Task 7: Front — casca da rota, portão e barra de filtros

**Files:**
- Create: `client-new-kpi/app/dashboard-dre/layout.tsx`,
  `components/dashboard-dre/CascaDoDashboard.tsx`, `components/dashboard-dre/BarraDeFiltros.tsx`,
  `hooks/useFiltrosDoDashboard.ts`

**Interfaces:**
- Consumes: `lerFiltros`, `paraQuery`, `atalho` (Task 6); `useFiliais` (existente);
  `AppShell({ trilha, children })`.
- Produces: `useFiltrosDoDashboard()` → `{ filtros, aplicar(f), pronto }`
  (`pronto` = há ao menos uma filial na URL).

- [ ] **Step 1: Portão de servidor** — `app/dashboard-dre/layout.tsx`

```tsx
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NOME_DO_COOKIE, lerSessaoPublica } from "@/lib/servidor/sessoes";
import { ROTINA_DRE, podeAbrir } from "@/lib/rotinas";
import { CascaDoDashboard } from "@/components/dashboard-dre/CascaDoDashboard";

/**
 * O portão do dashboard do DRE — o mesmo do `/dre-gerencial` (ver `app/dre-gerencial/layout.tsx`):
 * quem não pode abrir a rotina 9815 nunca recebe o HTML. Os números são os do DRE, então a
 * permissão também é a dele.
 */
export default async function LayoutDoDashboard({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const sessao = lerSessaoPublica(cookieStore.get(NOME_DO_COOKIE)?.value);

  if (!sessao) {
    redirect("/login?destino=%2Fdashboard-dre%2Fexecutiva");
  }

  if (!podeAbrir(sessao.usuario.rotinas, ROTINA_DRE)) {
    redirect("/");
  }

  return <CascaDoDashboard>{children}</CascaDoDashboard>;
}
```

E `app/dashboard-dre/page.tsx` (a raiz leva à Executiva):

```tsx
import { redirect } from "next/navigation";

export default function Raiz() {
  redirect("/dashboard-dre/executiva");
}
```

- [ ] **Step 2: O hook dos filtros** — `hooks/useFiltrosDoDashboard.ts`

```ts
"use client";

import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { lerFiltros, paraQuery, type FiltrosDoDashboard } from "@/lib/dashboardDre/filtros";

/**
 * Os filtros do dashboard **moram na URL**: trocar de tela, voltar no navegador e mandar o link
 * já filtrado funcionam sem estado nenhum a mais. A URL só muda no botão Apurar — o formulário da
 * barra é um rascunho —, porque cada mudança de URL dispara uma apuração de dezenas de segundos.
 */
export function useFiltrosDoDashboard() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const texto = params.toString();
  // `hoje` entra pelo texto da URL: lido uma vez por mudança dela, não a cada render.
  const filtros = useMemo(() => lerFiltros(new URLSearchParams(texto), new Date()), [texto]);

  const aplicar = useCallback(
    (f: FiltrosDoDashboard) => router.replace(`${pathname}?${paraQuery(f)}`),
    [router, pathname],
  );

  return { filtros, aplicar, pronto: filtros.filiais.length > 0, query: texto };
}
```

- [ ] **Step 3: A casca** — `components/dashboard-dre/CascaDoDashboard.tsx`

```tsx
"use client";

import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { BarraDeFiltros } from "./BarraDeFiltros";
import { cn } from "@/lib/cn";
import { useFiltrosDoDashboard } from "@/hooks/useFiltrosDoDashboard";

const TELAS = [
  { href: "/dashboard-dre/executiva", nome: "Visão Executiva" },
  { href: "/dashboard-dre/centros", nome: "Centros de Custo" },
  { href: "/dashboard-dre/investigacao", nome: "Investigação" },
] as const;

export function CascaDoDashboard({ children }: { children: ReactNode }) {
  // `useSearchParams` exige Suspense no App Router em páginas estáticas.
  return (
    <Suspense fallback={null}>
      <Interna>{children}</Interna>
    </Suspense>
  );
}

function Interna({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { query } = useFiltrosDoDashboard();
  const atual = TELAS.find((t) => pathname.startsWith(t.href));

  return (
    <AppShell trilha={["Época Analytics", "Dashboard DRE", atual?.nome ?? "Visão Executiva"]}>
      <div className="flex flex-col gap-4 px-1 py-4 sm:px-2">
        <BarraDeFiltros />

        {/* As três telas são irmãs: a troca leva a URL inteira, e com ela os filtros. */}
        <nav aria-label="Telas do dashboard" className="flex gap-1 border-b border-[var(--border)]">
          {TELAS.map((t) => (
            <Link
              key={t.href}
              href={query ? `${t.href}?${query}` : t.href}
              aria-current={pathname.startsWith(t.href) ? "page" : undefined}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-[length:var(--fs-base)] transition-colors",
                pathname.startsWith(t.href)
                  ? "border-[var(--primary)] text-[var(--text-primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]",
              )}
            >
              {t.nome}
            </Link>
          ))}
        </nav>

        {children}
      </div>
    </AppShell>
  );
}
```

> `cn` vem de `@/lib/cn` (usado em `BarraDeModulos.tsx`).

- [ ] **Step 4: A barra de filtros** — `components/dashboard-dre/BarraDeFiltros.tsx`

```tsx
"use client";

import { useState } from "react";
import { useFiliais } from "@/hooks/useDreGerencial";
import { useFiltrosDoDashboard } from "@/hooks/useFiltrosDoDashboard";
import { atalho, type Atalho, type FiltrosDoDashboard } from "@/lib/dashboardDre/filtros";

const ATALHOS: { id: Atalho; rotulo: string }[] = [
  { id: "mes", rotulo: "Último mês" },
  { id: "trimestre", rotulo: "Trimestre" },
  { id: "ytd", rotulo: "No ano (YTD)" },
  { id: "12m", rotulo: "12 meses" },
];

const campo =
  "h-[var(--altura-controle)] rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-1)] px-3 text-[length:var(--fs-base)] text-[var(--text-primary)]";

/**
 * O rascunho dos filtros. Só o botão **Apurar** escreve na URL — uma apuração leva dezenas de
 * segundos, e cada tecla não pode disparar uma.
 */
export function BarraDeFiltros() {
  const { filtros, aplicar } = useFiltrosDoDashboard();
  // O rascunho recomeça quando a URL muda por fora (voltar do navegador, link novo).
  const [rascunho, setRascunho] = useState<{ chave: string; f: FiltrosDoDashboard }>({
    chave: JSON.stringify(filtros),
    f: filtros,
  });
  const chaveDaUrl = JSON.stringify(filtros);
  const f = rascunho.chave === chaveDaUrl ? rascunho.f : filtros;
  const mudar = (parte: Partial<FiltrosDoDashboard>) =>
    setRascunho({ chave: chaveDaUrl, f: { ...f, ...parte } });

  const { data: filiais = [] } = useFiliais();

  return (
    <form
      className="nao-imprime flex flex-wrap items-end gap-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-3"
      onSubmit={(e) => {
        e.preventDefault();
        aplicar(f);
      }}
    >
      <label className="flex flex-col gap-1 text-[length:var(--fs-rotulo)] text-[var(--text-muted)] uppercase">
        Filiais
        <select
          multiple
          className={`${campo} h-24 py-1`}
          value={f.filiais}
          onChange={(e) => mudar({ filiais: Array.from(e.target.selectedOptions, (o) => o.value) })}
        >
          {filiais.map((x) => (
            <option key={x.codFilial} value={x.codFilial}>
              {x.codFilial} — {x.nome}
            </option>
          ))}
        </select>
      </label>

      <div className="flex flex-col gap-1">
        <span className="text-[length:var(--fs-rotulo)] text-[var(--text-muted)] uppercase">Período</span>
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" aria-label="Início" className={campo} value={f.inicio}
            onChange={(e) => mudar({ inicio: e.target.value })} />
          <input type="date" aria-label="Fim" className={campo} value={f.fim}
            onChange={(e) => mudar({ fim: e.target.value })} />
        </div>
        <div className="flex flex-wrap gap-1">
          {ATALHOS.map((a) => (
            <button key={a.id} type="button"
              className="rounded-[var(--radius-sm)] px-2 py-1 text-[length:var(--fs-apoio)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
              onClick={() => mudar(atalho(a.id, new Date()))}>
              {a.rotulo}
            </button>
          ))}
        </div>
      </div>

      <label className="flex flex-col gap-1 text-[length:var(--fs-rotulo)] text-[var(--text-muted)] uppercase">
        Comparar com
        <select className={campo} value={f.comparacao}
          onChange={(e) => mudar({ comparacao: e.target.value as FiltrosDoDashboard["comparacao"] })}>
          <option value="anterior">Período anterior</option>
          <option value="ano-anterior">Mesmo período do ano anterior</option>
        </select>
      </label>

      <label className="flex flex-col gap-1 text-[length:var(--fs-rotulo)] text-[var(--text-muted)] uppercase">
        Regime
        <select className={campo} value={f.regime}
          onChange={(e) => mudar({ regime: e.target.value as FiltrosDoDashboard["regime"] })}>
          <option value="competencia">Competência</option>
          <option value="caixa">Caixa</option>
        </select>
      </label>

      <label className="flex items-center gap-2 text-[length:var(--fs-base)] text-[var(--text-secondary)]">
        <input type="checkbox" checked={f.ocultarBaixas}
          onChange={(e) => mudar({ ocultarBaixas: e.target.checked })} />
        Ocultar baixas estornadas
      </label>

      <button type="submit" disabled={f.filiais.length === 0}
        className="h-[var(--altura-controle)] rounded-[var(--radius-md)] bg-[var(--primary)] px-5 text-[length:var(--fs-base)] font-medium text-white disabled:opacity-40">
        Apurar
      </button>
    </form>
  );
}
```

> Os campos de `Filial` (`codFilial`, `nome`) vêm de `types/dre-gerencial.ts`
> (`grep -n "interface Filial" -A6 types/dre-gerencial.ts`). Ajuste `nome` se o campo se chamar
> de outra forma.

- [ ] **Step 5: Verificar**

Run: `cd client-new-kpi && npx tsc --noEmit && npx eslint app/dashboard-dre components/dashboard-dre hooks/useFiltrosDoDashboard.ts lib/dashboardDre`
Expected: sem erros. (As páginas filhas ainda não existem; o `tsc` não depende delas.)

---

### Task 8: Front — gráficos em SVG

**Files:**
- Create: `lib/dashboardDre/escalas.ts`, `components/dashboard-dre/graficos/LinhaDoTempo.tsx`,
  `Cascata.tsx`, `BarrasHorizontais.tsx`, `lib/dashboardDre/formatar.ts`
- Test: `docs/plataforma/validacao/dd2_escalas_dos_graficos.mjs`

**Interfaces:**
- Produces:
  - `escalaLinear(min, max, alturaOuLargura)` → `{ dom: [number, number]; para(v): number; marcas(n): number[] }`
  - `formatarMoeda(v)`, `formatarCompacto(v)`, `formatarPercentual(v | null)` → `"—"` para nulo.
  - `<LinhaDoTempo series pontos />`, `<Cascata barras valorBase valorAtual />`,
    `<BarrasHorizontais itens />`.

- [ ] **Step 1: Escrever o teste que falha** (`dd2_escalas_dos_graficos.mjs`)

```js
// dd2 — escalas e formatação dos gráficos do dashboard (07/12/2026).
//   node --experimental-transform-types docs/plataforma/validacao/dd2_escalas_dos_graficos.mjs

import { escalaLinear } from "../../../client-new-kpi/lib/dashboardDre/escalas.ts";
import { formatarCompacto, formatarPercentual, formatarMoeda } from "../../../client-new-kpi/lib/dashboardDre/formatar.ts";

let falhas = 0;
let n = 0;
function afirmar(ok, oque, detalhe = "") {
  n++;
  console.log(`  ${ok ? "ok   " : "FALHA"} ${oque}${detalhe ? "   " + detalhe : ""}`);
  if (!ok) falhas++;
}

console.log("\n══ dd2 — escalas e formatação ══\n");

const e = escalaLinear(0, 100, 200);
afirmar(e.para(0) === 200 && e.para(100) === 0 && e.para(50) === 100, "0 fica embaixo, o máximo em cima", `${e.para(0)}/${e.para(50)}/${e.para(100)}`);

const neg = escalaLinear(-50, 150, 200);
afirmar(neg.para(0) === 150, "a linha do zero cai no lugar certo com valores negativos", `${neg.para(0)}`);
afirmar(neg.dom[0] <= -50 && neg.dom[1] >= 150, "o domínio cobre os dados");

const igual = escalaLinear(10, 10, 100);
afirmar(Number.isFinite(igual.para(10)), "série constante não divide por zero");

const marcas = escalaLinear(0, 970, 200).marcas(4);
afirmar(marcas.length >= 3 && marcas[0] === 0 && marcas.every((m, i) => i === 0 || m > marcas[i - 1]),
  "as marcas sobem e começam no zero", marcas.join(", "));

afirmar(formatarCompacto(1250000) === "1,25 mi", "compacto: milhões", formatarCompacto(1250000));
afirmar(formatarCompacto(-43200) === "-43,2 mil", "compacto: negativo em milhares", formatarCompacto(-43200));
afirmar(formatarCompacto(850) === "850", "compacto: abaixo de mil não abrevia");
afirmar(formatarPercentual(null) === "—", "percentual nulo vira travessão");
afirmar(formatarPercentual(12.345) === "12,3%", "percentual com uma casa", formatarPercentual(12.345));
afirmar(formatarMoeda(1234.5).replace(/\s/g, " ") === "R$ 1.234,50", "moeda em reais", formatarMoeda(1234.5));

console.log(falhas === 0 ? `\n✓ dd2 passou — ${n} conferências\n` : `\n✗ ${falhas} falha(s) de ${n}\n`);
process.exit(falhas === 0 ? 0 : 1);
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --experimental-transform-types docs/plataforma/validacao/dd2_escalas_dos_graficos.mjs`
Expected: `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implementar `escalas.ts` e `formatar.ts`**

`lib/dashboardDre/escalas.ts`:

```ts
/**
 * Escala linear de um eixo vertical: `para(v)` devolve a posição em pixels, com o MAIOR valor em
 * cima (y = 0) e o menor embaixo (y = tamanho). O domínio é arredondado para uma marca "bonita"
 * e sempre inclui o zero, para a linha de base dos gráficos ficar onde o leitor espera.
 */
export interface EscalaLinear {
  dom: [number, number];
  para: (valor: number) => number;
  marcas: (quantidade: number) => number[];
}

function passoBonito(intervalo: number, marcas: number): number {
  const bruto = intervalo / Math.max(1, marcas);
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const f = bruto / potencia;
  const fator = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
  return fator * potencia;
}

export function escalaLinear(min: number, max: number, tamanho: number): EscalaLinear {
  const baixo = Math.min(min, 0);
  const alto = Math.max(max, 0);
  const intervalo = alto - baixo || 1;
  const passo = passoBonito(intervalo, 4);

  const dom: [number, number] = [
    Math.floor(baixo / passo) * passo,
    Math.ceil(alto / passo) * passo || passo,
  ];
  const largura = dom[1] - dom[0] || 1;

  return {
    dom,
    para: (v) => tamanho - ((v - dom[0]) / largura) * tamanho,
    marcas: () => {
      const lista: number[] = [];
      for (let v = dom[0]; v <= dom[1] + passo / 2; v += passo) lista.push(Math.round(v * 1e6) / 1e6);
      return lista;
    },
  };
}
```

`lib/dashboardDre/formatar.ts`:

```ts
const MOEDA = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const UMA_CASA = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const DUAS_CASAS = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });

export const formatarMoeda = (v: number) => MOEDA.format(v);

/** 1.250.000 → "1,25 mi"; 43.200 → "43,2 mil"; abaixo de mil, o número inteiro. */
export function formatarCompacto(v: number): string {
  const a = Math.abs(v);
  if (a >= 1_000_000) return `${DUAS_CASAS.format(v / 1_000_000)} mi`;
  if (a >= 1_000) return `${UMA_CASA.format(v / 1_000)} mil`;
  return DUAS_CASAS.format(v);
}

/** Percentual com uma casa; nulo (base zero, receita zero) vira travessão, nunca "0%". */
export function formatarPercentual(v: number | null): string {
  return v === null ? "—" : `${UMA_CASA.format(v)}%`;
}

export function formatarVariacao(absoluta: number | null, percentual: number | null): string {
  if (absoluta === null) return "—";
  const sinal = absoluta > 0 ? "+" : "";
  return `${sinal}${formatarCompacto(absoluta)} (${percentual === null ? "—" : `${sinal}${UMA_CASA.format(percentual)}%`})`;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: o comando do Step 2. Expected: `✓ dd2 passou — 13 conferências`.

- [ ] **Step 5: Componente `LinhaDoTempo`** (`components/dashboard-dre/graficos/LinhaDoTempo.tsx`)

```tsx
import { escalaLinear } from "@/lib/dashboardDre/escalas";
import { formatarCompacto } from "@/lib/dashboardDre/formatar";

export interface SerieDeLinha {
  nome: string;
  /** Token de cor do tema, ex.: `var(--primary)`. Nunca um hex solto: o gráfico vive nos dois temas. */
  cor: string;
  valores: (number | null)[];
}

const L = 640;
const A = 220;
const M = { e: 52, d: 12, c: 12, b: 28 };

/**
 * Linhas ao longo dos meses, em SVG puro. Acessível: `role="img"` com resumo, e a tabela de
 * apoio fica a cargo de quem usa. Valor nulo interrompe a linha — não vira zero.
 */
export function LinhaDoTempo({
  rotulos,
  series,
  formato = formatarCompacto,
  titulo,
}: {
  rotulos: string[];
  series: SerieDeLinha[];
  formato?: (v: number) => string;
  titulo: string;
}) {
  const todos = series.flatMap((s) => s.valores).filter((v): v is number => v !== null);
  if (rotulos.length === 0 || todos.length === 0) {
    return <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">Sem dados no período.</p>;
  }

  const y = escalaLinear(Math.min(...todos), Math.max(...todos), A - M.c - M.b);
  const largura = L - M.e - M.d;
  const x = (i: number) => M.e + (rotulos.length === 1 ? largura / 2 : (i / (rotulos.length - 1)) * largura);
  const py = (v: number) => M.c + y.para(v);

  return (
    <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label={titulo} className="h-auto w-full">
      {y.marcas(4).map((m) => (
        <g key={m}>
          <line x1={M.e} x2={L - M.d} y1={py(m)} y2={py(m)}
            stroke={m === 0 ? "var(--border-strong)" : "var(--border)"} />
          <text x={M.e - 6} y={py(m) + 4} textAnchor="end" fontSize="10" fill="var(--text-muted)">
            {formato(m)}
          </text>
        </g>
      ))}

      {rotulos.map((r, i) => (
        <text key={r + i} x={x(i)} y={A - 8} textAnchor="middle" fontSize="10" fill="var(--text-muted)">{r}</text>
      ))}

      {series.map((s) => {
        let d = "";
        let aberto = false;
        s.valores.forEach((v, i) => {
          if (v === null) { aberto = false; return; }
          d += `${aberto ? "L" : "M"}${x(i)},${py(v)} `;
          aberto = true;
        });
        return (
          <g key={s.nome}>
            <path d={d} fill="none" stroke={s.cor} strokeWidth={2} strokeLinejoin="round" />
            {s.valores.map((v, i) => v === null ? null : (
              <circle key={i} cx={x(i)} cy={py(v)} r={3} fill={s.cor}>
                <title>{`${s.nome} · ${rotulos[i]}: ${formato(v)}`}</title>
              </circle>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

export function LegendaDasSeries({ series }: { series: Pick<SerieDeLinha, "nome" | "cor">[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
      {series.map((s) => (
        <li key={s.nome} className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-0.5 w-4" style={{ background: s.cor }} />
          {s.nome}
        </li>
      ))}
    </ul>
  );
}
```

- [ ] **Step 6: Componente `Cascata`** (`graficos/Cascata.tsx`)

```tsx
import { escalaLinear } from "@/lib/dashboardDre/escalas";
import { formatarCompacto } from "@/lib/dashboardDre/formatar";

export interface BarraDaCascata {
  rotulo: string;
  delta: number;
  chave?: string | null;
}

const L = 720;
const A = 280;
const M = { e: 56, d: 12, c: 16, b: 76 };

/**
 * A ponte: a barra de partida (valor base), uma barra flutuante por variação e a de chegada (valor
 * atual). Verde sobe, vermelho cai — o sentido é o do VALOR (lucro), não o da conta: uma despesa
 * que encolheu aumenta o lucro e aparece verde. O clique numa barra devolve a chave dela.
 */
export function Cascata({
  rotuloBase,
  valorBase,
  rotuloAtual,
  valorAtual,
  barras,
  aoClicar,
  selecionada,
}: {
  rotuloBase: string;
  valorBase: number;
  rotuloAtual: string;
  valorAtual: number;
  barras: BarraDaCascata[];
  aoClicar?: (chave: string) => void;
  selecionada?: string | null;
}) {
  const passos: { rotulo: string; de: number; ate: number; tipo: "total" | "sobe" | "cai"; chave?: string | null }[] = [
    { rotulo: rotuloBase, de: 0, ate: valorBase, tipo: "total" },
  ];
  let acumulado = valorBase;
  for (const b of barras) {
    passos.push({ rotulo: b.rotulo, de: acumulado, ate: acumulado + b.delta, tipo: b.delta >= 0 ? "sobe" : "cai", chave: b.chave });
    acumulado += b.delta;
  }
  passos.push({ rotulo: rotuloAtual, de: 0, ate: valorAtual, tipo: "total" });

  const todos = passos.flatMap((p) => [p.de, p.ate]);
  const y = escalaLinear(Math.min(...todos), Math.max(...todos), A - M.c - M.b);
  const passo = (L - M.e - M.d) / passos.length;
  const largura = Math.max(8, passo * 0.62);
  const py = (v: number) => M.c + y.para(v);

  return (
    <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label="Ponte de variação" className="h-auto w-full">
      {y.marcas(4).map((m) => (
        <g key={m}>
          <line x1={M.e} x2={L - M.d} y1={py(m)} y2={py(m)} stroke={m === 0 ? "var(--border-strong)" : "var(--border)"} />
          <text x={M.e - 6} y={py(m) + 4} textAnchor="end" fontSize="10" fill="var(--text-muted)">{formatarCompacto(m)}</text>
        </g>
      ))}

      {passos.map((p, i) => {
        const x = M.e + i * passo + (passo - largura) / 2;
        const topo = Math.min(py(p.de), py(p.ate));
        const altura = Math.max(1, Math.abs(py(p.de) - py(p.ate)));
        const cor = p.tipo === "total" ? "var(--primary)" : p.tipo === "sobe" ? "var(--positive)" : "var(--negative)";
        const clicavel = p.chave && aoClicar;
        const valor = p.tipo === "total" ? p.ate : p.ate - p.de;

        return (
          <g key={i} onClick={clicavel ? () => aoClicar(p.chave!) : undefined}
            style={clicavel ? { cursor: "pointer" } : undefined}
            opacity={selecionada && p.chave && selecionada !== p.chave ? 0.45 : 1}>
            <rect x={x} y={topo} width={largura} height={altura} rx={2} fill={cor}>
              <title>{`${p.rotulo}: ${formatarCompacto(valor)}`}</title>
            </rect>
            <text x={x + largura / 2} y={topo - 4} textAnchor="middle" fontSize="10" fill="var(--text-secondary)">
              {formatarCompacto(valor)}
            </text>
            <text transform={`translate(${x + largura / 2} ${A - M.b + 10}) rotate(35)`} fontSize="10" fill="var(--text-muted)">
              {p.rotulo.length > 18 ? `${p.rotulo.slice(0, 17)}…` : p.rotulo}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
```

- [ ] **Step 7: Componente `BarrasHorizontais`** (`graficos/BarrasHorizontais.tsx`)

```tsx
import { formatarCompacto, formatarPercentual } from "@/lib/dashboardDre/formatar";

export interface ItemDeBarra {
  rotulo: string;
  valor: number;
  /** Fração 0–100 do total, escrita ao lado. */
  percentual?: number | null;
  chave?: string | null;
}

/**
 * Barras horizontais com o rótulo à esquerda — o formato que lê bem nomes longos de conta e
 * de centro. A maior barra ocupa a largura toda; as outras, a proporção dela.
 */
export function BarrasHorizontais({
  itens,
  cor = "var(--primary)",
  aoClicar,
}: {
  itens: ItemDeBarra[];
  cor?: string;
  aoClicar?: (chave: string) => void;
}) {
  const maior = Math.max(...itens.map((i) => Math.abs(i.valor)), 1);

  return (
    <ul className="flex flex-col gap-1.5">
      {itens.map((i) => {
        const conteudo = (
          <>
            <span className="w-44 shrink-0 truncate text-left text-[length:var(--fs-apoio)] text-[var(--text-secondary)]" title={i.rotulo}>
              {i.rotulo}
            </span>
            <span className="relative h-4 flex-1 rounded-[var(--radius-sm)] bg-[var(--surface-2)]">
              <span className="absolute inset-y-0 left-0 rounded-[var(--radius-sm)]"
                style={{ width: `${(Math.abs(i.valor) / maior) * 100}%`, background: cor }} />
            </span>
            <span className="w-24 shrink-0 text-right font-[family-name:var(--font-data)] text-[length:var(--fs-apoio)] text-[var(--text-primary)]">
              {formatarCompacto(i.valor)}
            </span>
            {i.percentual !== undefined && (
              <span className="w-12 shrink-0 text-right text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                {formatarPercentual(i.percentual)}
              </span>
            )}
          </>
        );

        return (
          <li key={i.rotulo}>
            {aoClicar && i.chave ? (
              <button type="button" onClick={() => aoClicar(i.chave!)}
                className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] hover:bg-[var(--surface-hover)]">
                {conteudo}
              </button>
            ) : (
              <div className="flex w-full items-center gap-2">{conteudo}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
```

> `--surface-2` é o token usado como fundo de trilha; confira em `app/globals.css` (o `grep` da
> Task 7 listou `--surface-hover` e `--surface-1`). Se não existir, use `var(--surface-hover)`.

- [ ] **Step 8: Verificar**

Run: `cd client-new-kpi && npx tsc --noEmit && npx eslint components/dashboard-dre lib/dashboardDre`
Expected: sem erros.

---

### Task 9: Front — hooks e Visão Executiva

**Files:**
- Create: `hooks/useDashboardDre.ts`, `components/dashboard-dre/CartaoDeKpi.tsx`,
  `components/dashboard-dre/MatrizDoDre.tsx`, `components/dashboard-dre/EstadoDaApuracao.tsx`,
  `app/dashboard-dre/executiva/page.tsx`

**Interfaces:**
- Consumes: tudo das Tasks 6–8; `apiClient.post<T>(url, body)`; `exigirMesmaBase`; `useSessao`.
- Produces: `useExecutiva(filtros, ligado)`, `useCentros(filtros, ligado)`,
  `useInvestigacao(filtros, ligado, totalizador)`.

- [ ] **Step 1: Hooks** — `hooks/useDashboardDre.ts`

```ts
"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/services/apiClient";
import { exigirMesmaBase } from "@/lib/baseDaResposta";
import { useSessao } from "@/hooks/useSessao";
import { mesclarExecutiva } from "@/lib/dashboardDre/mesclarExecutiva";
import { paraApi, type FiltrosDoDashboard } from "@/lib/dashboardDre/filtros";
import type {
  Comparacao,
  RespostaCentros,
  RespostaExecutiva,
  RespostaInvestigacao,
} from "@/types/dashboard-dre";

/**
 * Uma apuração leva dezenas de segundos e custa conexões do pool. Por isso: nunca em paralelo
 * (a Executiva pede a segunda comparação SÓ depois da primeira) e com `staleTime` longo — voltar
 * de uma tela para outra usa o cache em vez de apurar de novo. A base da sessão entra na chave:
 * trocar de base não pode servir o resultado da anterior.
 */
const FRESCO_POR = 10 * 60 * 1000;

function chave(parte: string, baseId: string | undefined, f: FiltrosDoDashboard, extra?: unknown) {
  return ["dashboard-dre", parte, baseId ?? null, f, extra ?? null] as const;
}

async function postar<T extends { base?: { id: string } | null }>(
  caminho: string,
  corpo: unknown,
  baseId: string | undefined,
): Promise<T> {
  return exigirMesmaBase(await apiClient.post<T>(caminho, corpo), baseId);
}

export function useExecutiva(filtros: FiltrosDoDashboard, ligado: boolean) {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id;

  const pedir = (comparacao: Comparacao) => () =>
    postar<RespostaExecutiva>("/api/dashboard-dre/executiva", paraApi(filtros, comparacao), baseId);

  const anterior = useQuery({
    queryKey: chave("executiva", baseId, filtros, "anterior"),
    queryFn: pedir("anterior"),
    enabled: ligado && baseId !== undefined,
    staleTime: FRESCO_POR,
  });

  const anoAnterior = useQuery({
    queryKey: chave("executiva", baseId, filtros, "ano-anterior"),
    queryFn: pedir("ano-anterior"),
    // Só depois da primeira: duas apurações juntas disputam o mesmo pool de conexões.
    enabled: ligado && baseId !== undefined && anterior.isSuccess,
    staleTime: FRESCO_POR,
  });

  return {
    dados: anterior.data ? mesclarExecutiva(anterior.data, anoAnterior.data) : undefined,
    carregando: anterior.isFetching,
    carregandoAnoAnterior: anoAnterior.isFetching,
    erro: anterior.error ?? anoAnterior.error ?? null,
  };
}

export function useCentros(filtros: FiltrosDoDashboard, ligado: boolean) {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id;

  return useQuery({
    queryKey: chave("centros", baseId, filtros),
    queryFn: () =>
      postar<RespostaCentros>("/api/dashboard-dre/centros", paraApi(filtros, filtros.comparacao), baseId),
    enabled: ligado && baseId !== undefined,
    staleTime: FRESCO_POR,
  });
}

export function useInvestigacao(
  filtros: FiltrosDoDashboard,
  ligado: boolean,
  totalizador: "lucro-liquido" | "resultado-operacional",
) {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id;

  return useQuery({
    queryKey: chave("investigacao", baseId, filtros, totalizador),
    queryFn: () =>
      postar<RespostaInvestigacao>(
        `/api/dashboard-dre/investigacao?totalizador=${totalizador}`,
        paraApi(filtros, filtros.comparacao),
        baseId,
      ),
    enabled: ligado && baseId !== undefined,
    staleTime: FRESCO_POR,
  });
}
```

- [ ] **Step 2: Estado da apuração** — `components/dashboard-dre/EstadoDaApuracao.tsx`

```tsx
import type { ReactNode } from "react";

/**
 * Os quatro estados de toda tela do dashboard: sem filtro, apurando, com erro e pronta. Um só
 * lugar, para as três telas dizerem a mesma coisa do mesmo jeito.
 */
export function EstadoDaApuracao({
  pronto,
  carregando,
  erro,
  children,
}: {
  pronto: boolean;
  carregando: boolean;
  erro: Error | null;
  children: ReactNode;
}) {
  if (!pronto) {
    return (
      <Aviso titulo="Escolha as filiais e o período">
        Selecione ao menos uma filial na barra acima e clique em <strong>Apurar</strong>. A apuração
        leva alguns segundos — é a mesma do DRE Gerencial.
      </Aviso>
    );
  }
  if (erro) {
    return <Aviso titulo="Não foi possível apurar" tom="erro">{erro.message}</Aviso>;
  }
  if (carregando) {
    return (
      <Aviso titulo="Apurando…">
        Estamos consultando o DRE. Períodos longos e muitas filiais levam mais tempo.
      </Aviso>
    );
  }
  return <>{children}</>;
}

function Aviso({ titulo, tom, children }: { titulo: string; tom?: "erro"; children: ReactNode }) {
  return (
    <div role={tom === "erro" ? "alert" : "status"}
      className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-6">
      <p className="text-[length:var(--fs-base)] font-medium"
        style={{ color: tom === "erro" ? "var(--negative)" : "var(--text-primary)" }}>
        {titulo}
      </p>
      <p className="mt-1 text-[length:var(--fs-base)] text-[var(--text-secondary)]">{children}</p>
    </div>
  );
}
```

- [ ] **Step 3: Cartão de KPI** — `components/dashboard-dre/CartaoDeKpi.tsx`

```tsx
import { corDoSentido, sentido } from "@/lib/dashboardDre/sentido";
import { formatarCompacto, formatarMoeda, formatarPercentual, formatarVariacao } from "@/lib/dashboardDre/formatar";
import type { KpiMesclado, Variacao } from "@/types/dashboard-dre";

/**
 * Um cartão: o valor grande, a margem e duas setas — contra o período anterior e contra o ano
 * anterior. A cor segue o SENTIDO (receita subir é bom; despesa subir é ruim), e a seta é texto
 * (▲ ▼), então a informação não depende só da cor. O EBITDA é o cartão pendente: o DRE não
 * calcula, e inventar a lista de contas daria um número que a 9815 não tem.
 */
export function CartaoDeKpi({
  kpi,
  carregandoAnoAnterior,
}: {
  kpi: KpiMesclado;
  carregandoAnoAnterior: boolean;
}) {
  return (
    <article className="flex flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-4 shadow-[var(--shadow-card)]">
      <h3 className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase">
        {kpi.rotulo}
      </h3>

      {kpi.pendente ? (
        <p className="text-[length:var(--fs-base)] text-[var(--text-muted)]">
          Definição pendente — depende de o negócio indicar quais contas são depreciação,
          amortização e financeiras.
        </p>
      ) : (
        <>
          <p className="font-[family-name:var(--font-data)] text-2xl font-semibold text-[var(--text-primary)]"
            title={kpi.valor === null ? undefined : formatarMoeda(kpi.valor)}>
            {kpi.valor === null ? "—" : formatarCompacto(kpi.valor)}
          </p>
          {kpi.margemPercentual !== null && (
            <p className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
              {kpi.codigo === "despesas-operacionais" ? "% da receita líquida" : "Margem"}:{" "}
              {formatarPercentual(kpi.margemPercentual)}
            </p>
          )}
          <Seta rotulo="vs período anterior" v={kpi.vsAnterior} maiorEMelhor={kpi.maiorEMelhor} />
          <Seta rotulo="vs ano anterior" v={kpi.vsAnoAnterior} maiorEMelhor={kpi.maiorEMelhor}
            carregando={carregandoAnoAnterior && kpi.vsAnoAnterior === null} />
        </>
      )}
    </article>
  );
}

function Seta({
  rotulo,
  v,
  maiorEMelhor,
  carregando,
}: {
  rotulo: string;
  v: Variacao | null;
  maiorEMelhor: boolean;
  carregando?: boolean;
}) {
  const s = sentido(v?.absoluta ?? null, maiorEMelhor);
  const seta = v === null || v.absoluta === 0 ? "•" : v.absoluta > 0 ? "▲" : "▼";

  return (
    <p className="flex items-baseline justify-between gap-2 text-[length:var(--fs-apoio)]">
      <span className="text-[var(--text-muted)]">{rotulo}</span>
      <span className="font-[family-name:var(--font-data)]" style={{ color: corDoSentido[s] }}>
        {carregando ? "calculando…" : v === null ? "—" : `${seta} ${formatarVariacao(v.absoluta, v.percentual)}`}
      </span>
    </p>
  );
}
```

- [ ] **Step 4: Matriz do DRE** — `components/dashboard-dre/MatrizDoDre.tsx`

```tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import { corDoSentido, sentido } from "@/lib/dashboardDre/sentido";
import { formatarCompacto, formatarPercentual, formatarVariacao } from "@/lib/dashboardDre/formatar";
import type { LinhaMesclada } from "@/types/dashboard-dre";

/**
 * A matriz do DRE, agrupada em BLOCOS: cada totalizador fecha o bloco de contas que o precede, e o
 * bloco abre e fecha por clique. As contas ficam recolhidas por padrão — a diretoria lê os
 * totalizadores e abre o que quiser. Clicar no nome de uma linha leva à Investigação já recortada.
 *
 * Despesa aparece com o sinal do DRE (negativa). A cor segue o efeito sobre o resultado: gasto
 * menor que o da base é favorável.
 */
export function MatrizDoDre({
  linhas,
  rotuloBase,
  rotuloAnoAnterior,
  query,
}: {
  linhas: LinhaMesclada[];
  rotuloBase: string;
  rotuloAnoAnterior: string;
  query: string;
}) {
  const blocos = agrupar(linhas);
  const [abertos, setAbertos] = useState<ReadonlySet<number>>(new Set());

  const alternar = (i: number) =>
    setAbertos((a) => {
      const novo = new Set(a);
      if (novo.has(i)) novo.delete(i); else novo.add(i);
      return novo;
    });

  return (
    <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)]">
      <table className="w-full border-collapse text-[length:var(--fs-base)]">
        <thead>
          <tr className="text-[length:var(--fs-rotulo)] text-[var(--text-muted)] uppercase">
            <th className="px-3 py-2 text-left">Linha</th>
            <th className="px-3 py-2 text-right">Realizado</th>
            <th className="px-3 py-2 text-right">{rotuloBase}</th>
            <th className="px-3 py-2 text-right">Variação</th>
            <th className="px-3 py-2 text-right">{rotuloAnoAnterior}</th>
            <th className="px-3 py-2 text-right">Variação</th>
            <th className="px-3 py-2 text-right">%AV</th>
          </tr>
        </thead>
        <tbody>
          {blocos.map((b, i) => (
            <FragmentoDoBloco key={i}>
              {b.contas.length > 0 && (
                <tr className="cursor-pointer hover:bg-[var(--surface-hover)]" onClick={() => alternar(i)}>
                  <td colSpan={7} className="px-3 py-1 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                    {abertos.has(i) ? "▾" : "▸"} {b.contas.length} contas
                  </td>
                </tr>
              )}
              {abertos.has(i) && b.contas.map((l) => <Linha key={l.chaveOrdem} l={l} query={query} />)}
              {b.total && <Linha l={b.total} query={query} destaque />}
            </FragmentoDoBloco>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FragmentoDoBloco({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

function agrupar(linhas: LinhaMesclada[]): { contas: LinhaMesclada[]; total: LinhaMesclada | null }[] {
  const blocos: { contas: LinhaMesclada[]; total: LinhaMesclada | null }[] = [];
  let contas: LinhaMesclada[] = [];
  for (const l of linhas) {
    if (l.calculada) {
      blocos.push({ contas, total: l });
      contas = [];
    } else {
      contas.push(l);
    }
  }
  if (contas.length > 0) blocos.push({ contas, total: null });
  return blocos;
}

function Linha({ l, query, destaque }: { l: LinhaMesclada; query: string; destaque?: boolean }) {
  // Despesa aparece negativa; "maior é melhor" vale para a conta inteira com o sinal do DRE:
  // um gasto que ficou menos negativo é variação positiva e é favorável.
  const sA = sentido(l.variacaoAbsoluta, true);
  const sY = sentido(l.variacaoAnoAnteriorAbsoluta, true);

  return (
    <tr className={destaque ? "bg-[var(--surface-hover)] font-semibold" : undefined}>
      <td className="px-3 py-1">
        {l.calculada ? (
          l.descricao
        ) : (
          <Link className="hover:underline" href={`/dashboard-dre/investigacao?${query}&linha=${encodeURIComponent(l.chaveOrdem)}`}>
            {l.descricao}
          </Link>
        )}
      </td>
      <Num v={l.atual} />
      <Num v={l.base} />
      <td className="px-3 py-1 text-right font-[family-name:var(--font-data)]" style={{ color: corDoSentido[sA] }}>
        {formatarVariacao(l.variacaoAbsoluta, l.variacaoPercentual)}
      </td>
      <Num v={l.baseAnoAnterior} />
      <td className="px-3 py-1 text-right font-[family-name:var(--font-data)]" style={{ color: corDoSentido[sY] }}>
        {formatarVariacao(l.variacaoAnoAnteriorAbsoluta, l.variacaoAnoAnteriorPercentual)}
      </td>
      <td className="px-3 py-1 text-right font-[family-name:var(--font-data)] text-[var(--text-muted)]">
        {formatarPercentual(l.percentualAv)}
      </td>
    </tr>
  );
}

function Num({ v }: { v: number | null }) {
  return (
    <td className="px-3 py-1 text-right font-[family-name:var(--font-data)] text-[var(--text-primary)]">
      {v === null ? "—" : formatarCompacto(v)}
    </td>
  );
}
```

> A Investigação lê `linha` da URL na Task 11 (recorta as oscilações e abre o detalhe daquela
> linha). A chave do centro vai da mesma forma, na tela de Centros.

- [ ] **Step 5: A página** — `app/dashboard-dre/executiva/page.tsx`

```tsx
"use client";

import { useFiltrosDoDashboard } from "@/hooks/useFiltrosDoDashboard";
import { useExecutiva } from "@/hooks/useDashboardDre";
import { EstadoDaApuracao } from "@/components/dashboard-dre/EstadoDaApuracao";
import { CartaoDeKpi } from "@/components/dashboard-dre/CartaoDeKpi";
import { MatrizDoDre } from "@/components/dashboard-dre/MatrizDoDre";
import { LinhaDoTempo, LegendaDasSeries } from "@/components/dashboard-dre/graficos/LinhaDoTempo";
import { BarrasHorizontais } from "@/components/dashboard-dre/graficos/BarrasHorizontais";
import { formatarPercentual } from "@/lib/dashboardDre/formatar";

const dataBr = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "—");

export default function VisaoExecutiva() {
  const { filtros, pronto, query } = useFiltrosDoDashboard();
  const { dados, carregando, carregandoAnoAnterior, erro } = useExecutiva(filtros, pronto);

  return (
    <EstadoDaApuracao pronto={pronto} carregando={carregando && !dados} erro={erro}>
      {dados && (
        <div className="flex flex-col gap-6">
          <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
            {dataBr(dados.inicio)} a {dataBr(dados.fim)} · base: {dados.baseInicio ? `${dataBr(dados.baseInicio)} a ${dataBr(dados.baseFim)}` : "—"}
          </p>

          <section aria-label="Indicadores" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {dados.kpis.map((k) => (
              <CartaoDeKpi key={k.codigo} kpi={k} carregandoAnoAnterior={carregandoAnoAnterior} />
            ))}
          </section>

          <section aria-label="Tendência" className="grid gap-4 lg:grid-cols-2">
            <Painel titulo="Tendência de resultado">
              <LinhaDoTempo
                titulo="Receita líquida, resultado operacional e lucro líquido por mês"
                rotulos={dados.serie.map((p) => p.rotulo)}
                series={[
                  { nome: "Receita líquida", cor: "var(--primary)", valores: dados.serie.map((p) => p.receitaLiquida) },
                  { nome: "Resultado operacional", cor: "var(--warning)", valores: dados.serie.map((p) => p.resultadoOperacional) },
                  { nome: "Lucro líquido", cor: "var(--positive)", valores: dados.serie.map((p) => p.lucroLiquido) },
                ]}
              />
              <LegendaDasSeries series={[
                { nome: "Receita líquida", cor: "var(--primary)" },
                { nome: "Resultado operacional", cor: "var(--warning)" },
                { nome: "Lucro líquido", cor: "var(--positive)" },
              ]} />
            </Painel>

            <Painel titulo="Margens ao longo do tempo">
              <LinhaDoTempo
                titulo="Margens bruta, operacional e líquida por mês"
                formato={(v) => formatarPercentual(v)}
                rotulos={dados.serie.map((p) => p.rotulo)}
                series={[
                  { nome: "Margem bruta", cor: "var(--primary)", valores: dados.serie.map((p) => p.margemBruta) },
                  { nome: "Margem operacional", cor: "var(--warning)", valores: dados.serie.map((p) => p.margemOperacional) },
                  { nome: "Margem líquida", cor: "var(--positive)", valores: dados.serie.map((p) => p.margemLiquida) },
                ]}
              />
              <LegendaDasSeries series={[
                { nome: "Margem bruta", cor: "var(--primary)" },
                { nome: "Margem operacional", cor: "var(--warning)" },
                { nome: "Margem líquida", cor: "var(--positive)" },
              ]} />
            </Painel>
          </section>

          <Painel titulo="Composição de custos e despesas">
            <BarrasHorizontais
              cor="var(--negative)"
              itens={dados.composicao.map((f) => ({ rotulo: f.descricao, valor: f.valor, percentual: f.percentualDoTotal }))}
            />
          </Painel>

          <section aria-label="DRE">
            <h2 className="mb-2 text-[length:var(--fs-rotulo)] font-medium tracking-[0.14em] text-[var(--text-muted)] uppercase">
              DRE Gerencial
            </h2>
            <MatrizDoDre
              linhas={dados.matriz}
              query={query}
              rotuloBase="Período anterior"
              rotuloAnoAnterior="Ano anterior"
            />
          </section>

          {dados.avisos.length > 0 && (
            <ul className="text-[length:var(--fs-apoio)] text-[var(--warning)]">
              {dados.avisos.map((a) => <li key={a}>{a}</li>)}
            </ul>
          )}
        </div>
      )}
    </EstadoDaApuracao>
  );
}

function Painel({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-4">
      <h2 className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase">{titulo}</h2>
      {children}
    </div>
  );
}
```

- [ ] **Step 6: Verificar**

Run: `cd client-new-kpi && npx tsc --noEmit && npx eslint app/dashboard-dre hooks components/dashboard-dre`
Expected: sem erros. (O lint do React Compiler recusa `setState` em efeito: aqui não há nenhum.)

---

### Task 10: Front — Centros de Custo

**Files:**
- Create: `app/dashboard-dre/centros/page.tsx`

**Interfaces:**
- Consumes: `useCentros`, `BarrasHorizontais`, `EstadoDaApuracao`, formatadores, `sentido`.

- [ ] **Step 1: A página**

```tsx
"use client";

import Link from "next/link";
import { useFiltrosDoDashboard } from "@/hooks/useFiltrosDoDashboard";
import { useCentros } from "@/hooks/useDashboardDre";
import { EstadoDaApuracao } from "@/components/dashboard-dre/EstadoDaApuracao";
import { BarrasHorizontais } from "@/components/dashboard-dre/graficos/BarrasHorizontais";
import { corDoSentido, sentido } from "@/lib/dashboardDre/sentido";
import { formatarCompacto, formatarPercentual, formatarVariacao } from "@/lib/dashboardDre/formatar";

/**
 * Centros de custo (C. Custo Principal): o gasto de cada um, a parte dele no total e a variação.
 * Ranking de **gasto** — só quem tem despesa. Usa a mesma análise do DRE, então a regra de ordem
 * e de totais é a vigente (inclusive a 8101, divergência §24). Clicar num centro abre a
 * Investigação recortada nele.
 */
export default function CentrosDeCusto() {
  const { filtros, pronto, query } = useFiltrosDoDashboard();
  const { data, isFetching, error } = useCentros(filtros, pronto);

  return (
    <EstadoDaApuracao pronto={pronto} carregando={isFetching && !data} erro={error}>
      {data && (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
            <p className="font-[family-name:var(--font-data)] text-2xl font-semibold text-[var(--text-primary)]">
              {formatarCompacto(data.totalAtual)}
            </p>
            <p className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">
              de gasto no período
              {data.totalBase !== null && (
                <> · base: {formatarCompacto(data.totalBase)}</>
              )}
            </p>
          </div>

          <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-4">
            <h2 className="mb-3 text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase">
              Gasto por centro
            </h2>
            <BarrasHorizontais
              cor="var(--negative)"
              itens={data.centros.slice(0, 15).map((c) => ({
                rotulo: c.descricao, valor: c.atual, percentual: c.percentualDoTotal,
              }))}
            />
          </div>

          <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)]">
            <table className="w-full border-collapse text-[length:var(--fs-base)]">
              <thead>
                <tr className="text-[length:var(--fs-rotulo)] text-[var(--text-muted)] uppercase">
                  <th className="px-3 py-2 text-left">Centro</th>
                  <th className="px-3 py-2 text-right">Gasto</th>
                  <th className="px-3 py-2 text-right">% do total</th>
                  <th className="px-3 py-2 text-right">Base</th>
                  <th className="px-3 py-2 text-right">Variação</th>
                </tr>
              </thead>
              <tbody>
                {data.centros.map((c) => (
                  <tr key={c.chaveOrdem} className="hover:bg-[var(--surface-hover)]">
                    <td className="px-3 py-1">
                      <Link className="hover:underline"
                        href={`/dashboard-dre/investigacao?${query}&centro=${encodeURIComponent(c.chaveOrdem)}`}>
                        {c.descricao}
                      </Link>
                    </td>
                    <td className="px-3 py-1 text-right font-[family-name:var(--font-data)]">{formatarCompacto(c.atual)}</td>
                    <td className="px-3 py-1 text-right text-[var(--text-muted)]">{formatarPercentual(c.percentualDoTotal)}</td>
                    <td className="px-3 py-1 text-right font-[family-name:var(--font-data)]">
                      {c.base === null ? "—" : formatarCompacto(c.base)}
                    </td>
                    {/* Despesa: gasto MAIOR é desfavorável. `atual` e `base` já estão em módulo. */}
                    <td className="px-3 py-1 text-right font-[family-name:var(--font-data)]"
                      style={{ color: corDoSentido[sentido(c.variacaoAbsoluta, false)] }}>
                      {formatarVariacao(c.variacaoAbsoluta, c.variacaoPercentual)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </EstadoDaApuracao>
  );
}
```

- [ ] **Step 2: Verificar**

Run: `cd client-new-kpi && npx tsc --noEmit && npx eslint app/dashboard-dre/centros`
Expected: sem erros.

---

### Task 11: Front — Investigação

**Files:**
- Create: `lib/dashboardDre/desvios.ts`, `app/dashboard-dre/investigacao/page.tsx`,
  `components/dashboard-dre/TabelaDeLancamentos.tsx`
- Modify: `lib/navegacao.ts` (só se a origem não ficar clara — ver nota da Task 6)
- Test: `docs/plataforma/validacao/dd3_desvios_dos_lancamentos.mjs`

**Interfaces:**
- Consumes: `useInvestigacao`, `useDetalhe` (`mutate(FiltroDetalhe)` → `Detalhamento`),
  `Cascata`, formatadores. `Detalhamento.lancamentos` é a lista de `DetalheLancamento`
  (`recNum`, `vPago`, `historico`, `fornecedor`, `dtLanc`, `dtCompetencia`, `conta`, `codFilial`,
  `numNota`, `descCcPrinc`).
- Produces: `mediaDaConta(valores)`, `desvioDoLancamento(valor, media, fator)`,
  `concentracao(lancamentos, topN)`.

- [ ] **Step 1: Escrever o teste que falha** (`dd3_desvios_dos_lancamentos.mjs`)

```js
// dd3 — desvio dos lançamentos e concentração por fornecedor (07/12/2026).
//   node --experimental-transform-types docs/plataforma/validacao/dd3_desvios_dos_lancamentos.mjs

import { mediaDaConta, desvioDoLancamento, concentracao, FATOR_DE_DESVIO } from "../../../client-new-kpi/lib/dashboardDre/desvios.ts";

let falhas = 0;
let n = 0;
function afirmar(ok, oque, detalhe = "") {
  n++;
  console.log(`  ${ok ? "ok   " : "FALHA"} ${oque}${detalhe ? "   " + detalhe : ""}`);
  if (!ok) falhas++;
}

console.log("\n══ dd3 — desvios e concentração ══\n");

afirmar(mediaDaConta([100, 200, 300]) === 200, "média em módulo");
afirmar(mediaDaConta([-100, -200, -300]) === 200, "despesa negativa: a média é do módulo");
afirmar(mediaDaConta([]) === 0, "lista vazia: média zero, sem NaN");

const media = 200;
const d = desvioDoLancamento(1000, media);
afirmar(d.vezes === 5 && d.relevante, "1.000 sobre média 200: 5 vezes, relevante", JSON.stringify(d));
afirmar(!desvioDoLancamento(300, media).relevante, "300 sobre média 200: 1,5 vez, não relevante");
afirmar(desvioDoLancamento(-1000, media).relevante, "o sinal não importa: −1.000 também");
afirmar(desvioDoLancamento(500, 0).vezes === null && !desvioDoLancamento(500, 0).relevante,
  "média zero: sem razão, sem alarme");
afirmar(FATOR_DE_DESVIO === 3, "o fator padrão é 3 vezes a média");

const lanc = [
  { fornecedor: "A", valor: -600 }, { fornecedor: "A", valor: -200 },
  { fornecedor: "B", valor: -100 }, { fornecedor: "C", valor: -50 }, { fornecedor: null, valor: -50 },
];
const c = concentracao(lanc, 2);
afirmar(c.top[0].fornecedor === "A" && c.top[0].valor === 800 && c.top[0].percentual === 80, "A concentra 80%", JSON.stringify(c.top[0]));
afirmar(c.top.length === 2 && c.demais.valor === 100, "os 2 maiores e o resto agrupado", JSON.stringify(c.demais));
afirmar(c.top.reduce((s, x) => s + x.percentual, 0) + c.demais.percentual === 100, "os percentuais fecham em 100");
afirmar(concentracao([], 3).top.length === 0, "sem lançamentos, sem concentração");
afirmar(concentracao(lanc, 5).top.some((x) => x.fornecedor === "(sem fornecedor)"), "lançamento sem fornecedor tem rótulo próprio");

console.log(falhas === 0 ? `\n✓ dd3 passou — ${n} conferências\n` : `\n✗ ${falhas} falha(s) de ${n}\n`);
process.exit(falhas === 0 ? 0 : 1);
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --experimental-transform-types docs/plataforma/validacao/dd3_desvios_dos_lancamentos.mjs`
Expected: `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implementar `desvios.ts`**

```ts
/** Quantas vezes a média da conta um lançamento precisa valer para ser sinalizado. */
export const FATOR_DE_DESVIO = 3;

export function mediaDaConta(valores: readonly number[]): number {
  if (valores.length === 0) return 0;
  return valores.reduce((s, v) => s + Math.abs(v), 0) / valores.length;
}

export interface Desvio {
  /** Quantas vezes a média. Nulo quando a média é zero: não existe razão sobre zero. */
  vezes: number | null;
  relevante: boolean;
}

/**
 * O desvio de um lançamento contra a média da conta **no recorte carregado**. É só destaque para o
 * analista: nenhum lançamento sai de soma nenhuma por causa disto — decidir o que é atípico é
 * dele, e remover do total faria a tela divergir da 9815.
 */
export function desvioDoLancamento(valor: number, media: number, fator = FATOR_DE_DESVIO): Desvio {
  if (media === 0) return { vezes: null, relevante: false };
  const vezes = Math.round((Math.abs(valor) / media) * 100) / 100;
  return { vezes, relevante: vezes >= fator };
}

export interface FatiaDeFornecedor {
  fornecedor: string;
  valor: number;
  percentual: number;
}

const SEM_FORNECEDOR = "(sem fornecedor)";

/** Os `topN` fornecedores que mais pesam no recorte e o resto agrupado — a concentração. */
export function concentracao(
  lancamentos: readonly { fornecedor: string | null; valor: number }[],
  topN: number,
): { top: FatiaDeFornecedor[]; demais: FatiaDeFornecedor } {
  const porFornecedor = new Map<string, number>();
  for (const l of lancamentos) {
    const nome = l.fornecedor?.trim() || SEM_FORNECEDOR;
    porFornecedor.set(nome, (porFornecedor.get(nome) ?? 0) + Math.abs(l.valor));
  }

  const total = [...porFornecedor.values()].reduce((s, v) => s + v, 0);
  const ordenados = [...porFornecedor.entries()].sort((a, b) => b[1] - a[1]);
  const pct = (v: number) => (total === 0 ? 0 : Math.round((v / total) * 10000) / 100);

  const top = ordenados.slice(0, topN).map(([fornecedor, valor]) => ({ fornecedor, valor, percentual: pct(valor) }));
  const resto = ordenados.slice(topN).reduce((s, [, v]) => s + v, 0);
  const somaTop = top.reduce((s, x) => s + x.percentual, 0);

  return {
    top,
    demais: { fornecedor: "Demais", valor: resto, percentual: total === 0 ? 0 : Math.round((100 - somaTop) * 100) / 100 },
  };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: o comando do Step 2. Expected: `✓ dd3 passou — 12 conferências`.

- [ ] **Step 5: A tabela de lançamentos** — `components/dashboard-dre/TabelaDeLancamentos.tsx`

```tsx
"use client";

import { useMemo, useState } from "react";
import { desvioDoLancamento, mediaDaConta } from "@/lib/dashboardDre/desvios";
import { formatarMoeda } from "@/lib/dashboardDre/formatar";
import type { DetalheLancamento } from "@/types/dre-gerencial";

const dataBr = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—");

/**
 * Auditoria: os lançamentos da linha escolhida, com o desvio contra a média da conta no recorte,
 * busca por texto e o filtro "só desvios". Nada sai de soma nenhuma — só se destaca.
 */
export function TabelaDeLancamentos({ lancamentos }: { lancamentos: DetalheLancamento[] }) {
  const [busca, setBusca] = useState("");
  const [soDesvios, setSoDesvios] = useState(false);

  const linhas = useMemo(() => {
    const media = mediaDaConta(lancamentos.map((l) => l.vPago));
    const termo = busca.trim().toLowerCase();

    return lancamentos
      .map((l) => ({ l, desvio: desvioDoLancamento(l.vPago, media) }))
      .filter(({ l, desvio }) =>
        (!soDesvios || desvio.relevante) &&
        (termo === "" ||
          [l.historico, l.fornecedor, l.numNota?.toString(), l.conta]
            .some((t) => t?.toLowerCase().includes(termo))))
      .sort((a, b) => Math.abs(b.l.vPago) - Math.abs(a.l.vPago))
      .slice(0, 500);
  }, [lancamentos, busca, soDesvios]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar em histórico, fornecedor, nota ou conta"
          className="h-[var(--altura-controle)] min-w-72 flex-1 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-1)] px-3 text-[length:var(--fs-base)]" />
        <label className="flex items-center gap-2 text-[length:var(--fs-base)] text-[var(--text-secondary)]">
          <input type="checkbox" checked={soDesvios} onChange={(e) => setSoDesvios(e.target.checked)} />
          Só desvios
        </label>
        <span className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
          {linhas.length} de {lancamentos.length} lançamentos (500 maiores)
        </span>
      </div>

      <div className="max-h-[32rem] overflow-auto rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)]">
        <table className="w-full border-collapse text-[length:var(--fs-base)]">
          <thead className="sticky top-0 bg-[var(--surface-1)] text-[length:var(--fs-rotulo)] text-[var(--text-muted)] uppercase">
            <tr>
              <th className="px-3 py-2 text-left">Data</th>
              <th className="px-3 py-2 text-left">Conta</th>
              <th className="px-3 py-2 text-left">Histórico</th>
              <th className="px-3 py-2 text-left">Fornecedor</th>
              <th className="px-3 py-2 text-left">Centro</th>
              <th className="px-3 py-2 text-right">Valor</th>
              <th className="px-3 py-2 text-right">× média</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map(({ l, desvio }) => (
              <tr key={l.recNum} className={desvio.relevante ? "bg-[var(--warning-glow)]" : undefined}>
                <td className="px-3 py-1 whitespace-nowrap">{dataBr(l.dtCompetencia ?? l.dtLanc)}</td>
                <td className="px-3 py-1">{l.conta ?? "—"}</td>
                <td className="max-w-80 truncate px-3 py-1" title={l.historico ?? undefined}>{l.historico ?? "—"}</td>
                <td className="px-3 py-1">{l.fornecedor ?? "—"}</td>
                <td className="px-3 py-1">{l.descCcPrinc ?? "—"}</td>
                <td className="px-3 py-1 text-right font-[family-name:var(--font-data)]">{formatarMoeda(l.vPago)}</td>
                <td className="px-3 py-1 text-right font-[family-name:var(--font-data)]"
                  style={{ color: desvio.relevante ? "var(--warning)" : "var(--text-muted)" }}>
                  {desvio.vezes === null ? "—" : `${desvio.vezes.toLocaleString("pt-BR")}×`}
                  {desvio.relevante && <span className="sr-only"> (desvio relevante)</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
```

> Os nomes dos campos de `DetalheLancamento` (`vPago`, `dtCompetencia`, `numNota`, `descCcPrinc`)
> seguem o DTO C# em camelCase. Confirme com `sed -n 356,420p types/dre-gerencial.ts` e ajuste se o
> front usar outro nome.

- [ ] **Step 6: A página** — `app/dashboard-dre/investigacao/page.tsx`

```tsx
"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useFiltrosDoDashboard } from "@/hooks/useFiltrosDoDashboard";
import { useInvestigacao } from "@/hooks/useDashboardDre";
import { useDetalhe, paraApi } from "@/hooks/useDreGerencial";
import { EstadoDaApuracao } from "@/components/dashboard-dre/EstadoDaApuracao";
import { Cascata } from "@/components/dashboard-dre/graficos/Cascata";
import { BarrasHorizontais } from "@/components/dashboard-dre/graficos/BarrasHorizontais";
import { TabelaDeLancamentos } from "@/components/dashboard-dre/TabelaDeLancamentos";
import { concentracao } from "@/lib/dashboardDre/desvios";
import { corDoSentido, sentido } from "@/lib/dashboardDre/sentido";
import { formatarCompacto, formatarVariacao } from "@/lib/dashboardDre/formatar";
import type { DetalheDisponivel } from "@/types/dre-gerencial";

const TOTALIZADORES = [
  { id: "lucro-liquido", nome: "Lucro Líquido" },
  { id: "resultado-operacional", nome: "Resultado Operacional" },
] as const;

/**
 * Investigação: do número ao lançamento. A ponte mostra de onde veio a variação; o diagnóstico
 * lista as maiores oscilações (nova × recorrente); clicar numa linha carrega os lançamentos dela,
 * com o desvio contra a média da conta e a concentração por fornecedor. Os lançamentos vêm do
 * MESMO detalhamento do DRE (duplo clique) — não há consulta nova.
 */
export default function Investigacao() {
  const { filtros, pronto } = useFiltrosDoDashboard();
  const recorte = useSearchParams().get("linha");
  const [totalizador, setTotalizador] = useState<(typeof TOTALIZADORES)[number]["id"]>("lucro-liquido");
  const [escolhida, setEscolhida] = useState<string | null>(recorte);

  const { data, isFetching, error } = useInvestigacao(filtros, pronto, totalizador);
  const detalhe = useDetalhe();

  function abrir(chaveOrdem: string, d: DetalheDisponivel | null) {
    setEscolhida(chaveOrdem);
    if (!d || d.tipo !== "lancamentos") return;
    detalhe.mutate({
      ...filtrosParaDetalhe(filtros),
      tipo: "lancamentos",
      bloco: d.bloco ?? null,
      chave: d.chave ?? null,
      sobra: d.sobra ?? null,
    });
  }

  const lancamentos = detalhe.data?.lancamentos ?? [];
  const conc = concentracao(lancamentos.map((l) => ({ fornecedor: l.fornecedor, valor: l.vPago })), 5);

  return (
    <EstadoDaApuracao pronto={pronto} carregando={isFetching && !data} erro={error}>
      {data && (
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase">
                Ponte de variação
              </h2>
              <div role="group" aria-label="Totalizador da ponte" className="flex gap-1">
                {TOTALIZADORES.map((t) => (
                  <button key={t.id} type="button" aria-pressed={totalizador === t.id}
                    onClick={() => setTotalizador(t.id)}
                    className="rounded-[var(--radius-sm)] px-3 py-1 text-[length:var(--fs-apoio)] aria-pressed:bg-[var(--primary-dim)] aria-pressed:text-[var(--text-primary)] text-[var(--text-muted)]">
                    {t.nome}
                  </button>
                ))}
              </div>
            </div>

            {data.ponte ? (
              <Cascata
                rotuloBase="Base" valorBase={data.ponte.valorBase}
                rotuloAtual="Atual" valorAtual={data.ponte.valorAtual}
                barras={data.ponte.barras.map((b) => ({ rotulo: b.rotulo, delta: b.delta, chave: b.chaveOrdem }))}
                selecionada={escolhida}
                aoClicar={(chave) => {
                  const b = data.ponte!.barras.find((x) => x.chaveOrdem === chave);
                  if (b) abrir(chave, b.detalhe);
                }}
              />
            ) : (
              <p className="text-[length:var(--fs-base)] text-[var(--text-muted)]">Sem período base para comparar.</p>
            )}
          </section>

          <section className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-4">
            <h2 className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase">
              Maiores oscilações
            </h2>
            <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
              Variações a partir de {formatarCompacto(data.pisoAbsoluto)} e {data.pisoPercentual}%. Recorrente:
              a conta já existia em metade ou mais dos meses da base.
            </p>
            {data.oscilacoes.length === 0 ? (
              <p className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">Nenhuma oscilação acima dos pisos.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-[var(--border)]">
                {data.oscilacoes.map((o) => (
                  <li key={o.chaveOrdem}>
                    <button type="button" onClick={() => abrir(o.chaveOrdem, o.detalhe)}
                      aria-pressed={escolhida === o.chaveOrdem}
                      className="flex w-full items-center gap-3 px-1 py-2 text-left hover:bg-[var(--surface-hover)] aria-pressed:bg-[var(--primary-dim)]">
                      <span className="flex-1 truncate text-[length:var(--fs-base)]">{o.descricao}</span>
                      <span className="rounded-full border border-[var(--border-strong)] px-2 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
                        {o.nova ? "nova" : o.recorrente ? "recorrente" : "pontual"}
                      </span>
                      <span className="w-48 text-right font-[family-name:var(--font-data)] text-[length:var(--fs-base)]"
                        style={{ color: corDoSentido[sentido(o.delta, true)] }}>
                        {formatarVariacao(o.delta, o.deltaPercentual)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {escolhida && (
            <section className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-4">
              <h2 className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase">
                Lançamentos
              </h2>
              {detalhe.isPending && <p className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">Carregando lançamentos…</p>}
              {detalhe.isError && <p role="alert" style={{ color: "var(--negative)" }}>{detalhe.error.message}</p>}
              {detalhe.isSuccess && (
                <>
                  <div>
                    <h3 className="mb-2 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">Concentração por fornecedor</h3>
                    <BarrasHorizontais
                      itens={[...conc.top, ...(conc.demais.valor > 0 ? [conc.demais] : [])].map((f) => ({
                        rotulo: f.fornecedor, valor: f.valor, percentual: f.percentual,
                      }))}
                    />
                  </div>
                  <TabelaDeLancamentos lancamentos={lancamentos} />
                </>
              )}
            </section>
          )}
        </div>
      )}
    </EstadoDaApuracao>
  );
}

/** O filtro do detalhamento a partir dos filtros do dashboard: o período ATUAL, na análise de conta gerencial. */
function filtrosParaDetalhe(f: ReturnType<typeof useFiltrosDoDashboard>["filtros"]) {
  return {
    filiais: f.filiais,
    dataInicio: f.inicio,
    dataFim: f.fim,
    regime: f.regime,
    analise: "conta-gerencial" as const,
    modo: "meses" as const,
    anos: [] as number[],
    fornecedores: [],
  };
}
```

> **Atenção ao implementador:** `useDetalhe().mutate` pede um `FiltroDetalhe`, que estende
> `FiltroApuracao`. Rode `npx tsc --noEmit` e **complete os campos obrigatórios que o compilador
> acusar** em `filtrosParaDetalhe` (por exemplo `comparacaoInicio`/`comparacaoFim` ou flags de
> exibição) com os valores neutros que a tela do DRE usa por padrão (`grep -n "FiltroApuracao" -A30
> types/dre-gerencial.ts`). O import não usado de `paraApi` deve ser removido se o compilador/lint
> reclamar. A chave `chave` da URL (`?linha=`, `?centro=`) apenas pré-seleciona a linha: o detalhe
> só carrega depois do clique, que dá ao analista o controle do custo da consulta.

- [ ] **Step 7: Verificar**

Run: `cd client-new-kpi && npx tsc --noEmit && npx eslint app/dashboard-dre components/dashboard-dre lib/dashboardDre hooks`
Expected: sem erros.

---

### Task 12: Tela inicial, documentação e verificação final

**Files:**
- Modify: `client-new-kpi/app/page.tsx`, `docs/README.md`, `CLAUDE.md`
- Create: `docs/rotinas/dashboard-dre/README.md`

- [ ] **Step 1: Cartão na tela inicial** — em `app/page.tsx`, dentro do `<div className="grid …">`,
  logo depois do `CartaoDeRotina` do DRE, acrescente:

```tsx
              <CartaoDeRotina
                href="/dashboard-dre/executiva"
                icone="dre"
                nome="Dashboard DRE"
                descricao="Visão executiva e centros de custo: KPIs, margens e variação contra o período e o ano anteriores, com investigação até o lançamento."
              />
```

> O `grid` hoje é `md:grid-cols-[1.4fr_1fr]` com dois filhos. Com três, o `SeuAcesso` desceria de
> linha: troque a classe para `md:grid-cols-2` ou envolva os dois cartões de rotina numa coluna.
> Confira no navegador (Step 5) e escolha o que ficar melhor.

- [ ] **Step 2: Documentar** — `docs/rotinas/dashboard-dre/README.md`

```markdown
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

A Executiva pede duas comparações (`anterior` e `ano-anterior`), **em sequência**, para não disputar
o pool de conexões. Os filtros vivem na URL; só o botão **Apurar** a atualiza.

## Regras de cálculo

- **Período base:** meses inteiros andam em meses (julho → junho; trimestre → trimestre anterior);
  intervalo quebrado anda em dias; ano anterior repete o intervalo um ano antes
  (`PeriodosDoDashboard`, dc114).
- **KPIs:** só linhas que o DRE já calcula; margem = valor ÷ Receita Líquida; despesa em módulo
  (dc115).
- **Ponte:** `valor base + Σ barras = valor atual`, para Lucro Líquido e Resultado Operacional (dc116).
- **Oscilações:** passa quem atinge o piso em R$ **e** em % (padrão R$ 10.000 e 10%); base zero é
  "nova"; recorrente = valor em metade ou mais dos meses da base (dc116).
- **Desvio do lançamento:** ≥ 3× a média da conta no recorte carregado — só destaque, nada sai de
  soma (dd3).

## Provas

dc114, dc115, dc116 (API, `dotnet run`) e dd1, dd2, dd3 (front,
`node --experimental-transform-types`), em `docs/rotinas/9815-dre-gerencial/validacao/` e
`docs/plataforma/validacao/`.

## Pendências

- Lista de contas do EBITDA (o negócio precisa definir).
- Fonte de orçado, se um dia existir.
- Registro do "porquê" de cada desvio — exige tabela `TAB_WEB_*`; segunda etapa.
```

Em `docs/README.md`, acrescente à lista de rotinas uma linha apontando para
`rotinas/dashboard-dre/README.md`. Em `CLAUDE.md`, na tabela **Rotinas**, acrescente:

```markdown
| **Dashboard DRE** | em implementação | [docs/rotinas/dashboard-dre/](docs/rotinas/dashboard-dre/README.md) |
```

- [ ] **Step 3: Regressão completa**

Run (da raiz do repositório), cada um sem `FALHA`:

```
dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc113_despesa_financeira_depois_do_operacional.cs -p:BaseOutputPath="$TEMP/dc113/"
dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc114_periodos_do_dashboard.cs -p:BaseOutputPath="$TEMP/dc114/"
dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc115_dashboard_executiva.cs -p:BaseOutputPath="$TEMP/dc115/"
dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc116_ponte_e_oscilacoes.cs -p:BaseOutputPath="$TEMP/dc116/"
dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc91_contas_subidas_se_distribuem.cs -p:BaseOutputPath="$TEMP/dc91/"
dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc93_provisionado_no_montador.cs -p:BaseOutputPath="$TEMP/dc93/"
dotnet run docs/rotinas/9815-dre-gerencial/validacao/dc110_confirmados.cs -p:BaseOutputPath="$TEMP/dc110/"
node docs/rotinas/9815-dre-gerencial/validacao/dc86_sql_da_epoca_identico.mjs
node --experimental-transform-types docs/plataforma/validacao/dd1_filtros_do_dashboard.mjs
node --experimental-transform-types docs/plataforma/validacao/dd2_escalas_dos_graficos.mjs
node --experimental-transform-types docs/plataforma/validacao/dd3_desvios_dos_lancamentos.mjs
```

e `dotnet build api-new-kpi` (sem `error`) e `cd client-new-kpi && npx tsc --noEmit && npx eslint`
(sem erro).

- [ ] **Step 4: Atualizar a branch**

Run: `git log --oneline HEAD..main` — Expected: vazio. Se não estiver, trazer a `main` antes de
entregar.

- [ ] **Step 5: Conferência no navegador (com a API no ar e login real)** — feita pelo Gabriel ou
  com ele, **sem o assistente conectar no Oracle**:

1. `cd api-new-kpi && dotnet watch run --urls http://localhost:5207` e `cd client-new-kpi && npm run dev`.
2. Entrar, abrir **Gerencial → Visão Executiva**, escolher uma filial e **Apurar**.
3. Conferir: o **Lucro Líquido** do cartão = o **LUCRO LIQUIDO** da tela do DRE para o mesmo mês,
   filial e regime (com "Ocultar baixas" igual nas duas).
4. Em **Centros de Custo**, conferir que a soma do gasto fecha com as despesas da análise C. Custo
   Principal do DRE.
5. Em **Investigação**, conferir que a ponte fecha (base + barras = atual), clicar numa oscilação e
   ver os lançamentos; os valores batem com o duplo clique da mesma conta no DRE.
6. Alternar o tema claro/escuro e conferir que cartões, gráficos e cores favorável/desfavorável
   ficam legíveis nos dois.
7. Medir o tempo da primeira apuração (a Executiva faz duas, em sequência) e registrar em
   `docs/rotinas/dashboard-dre/README.md` — se a segunda comparação pesar, passar a pedi-la só
   quando o cartão entrar na tela.

---

## Self-review

**Cobertura da spec:** navegação (Task 6 menu, Task 7 layout, Task 12 página inicial) · KPIs e
EBITDA pendente (Task 2, 9) · comparações e período longo (Task 1) · matriz, séries e composição
(Task 3, 9) · Centros (Task 3, 10) · ponte (Task 4, 11) · oscilações, pontual × recorrente
(Task 4, 11) · **concentração por fornecedor** (Task 11, calculada no front sobre os lançamentos —
a apuração não traz fornecedor) · lançamentos com desvio, busca e "só desvios" (Task 11) ·
fases (Tasks 1–5 API; 6–9 Executiva; 10 Centros; 11 Investigação). Fora de escopo (orçado, tabela,
"porquê") não aparece em nenhuma task.

**Desvios conscientes da spec**, registrados como rulings nas tasks: um `POST /investigacao` no lugar
de dois endpoints (Task 5); ícone `dre` reaproveitado (Task 6); analisados "grupo-contas" na
Executiva, "ccusto-principal" nos Centros e "conta-gerencial" na Investigação (Task 5).

**Pontos que o executor deve conferir contra o código real** (marcados no texto): os campos de
`FiltroDetalhe` em `filtrosParaDetalhe`, os nomes de campo de `Filial`/`DetalheLancamento`, os
tokens `--surface-2`/`--warning-glow`/`--primary-dim` em `globals.css`, a assinatura de
`Result<T>.Invalido`, e o `grid` da tela inicial. A suposição de que os `Papel` das linhas
(`receitas-liquidas`, `lucro-bruto`, `sub-total`, `subtotal-positivo`…) existem em `LinhaDreDto`
também deve ser conferida na Task 2: se o nome divergir, o teste dc115 acusa na primeira execução.
