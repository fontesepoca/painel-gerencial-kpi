#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// dc115 — a Visão Executiva do dashboard: KPIs, série, matriz, composição e centros (07/12/2026).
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

DespesaDre Despesa(string mes, string chave, string flags, decimal valor) => new()
{
    GrupoConta = chave,
    AntesRo = flags[..1], AntesLl = flags[1..2], AntesLf = flags[2..],
    MesAno = mes, Mes = mes[..2], Ano = 2026, VlRealizado = valor, QdeReg = 1,
};

FaturamentoDre Fat(string mes, decimal bruta, decimal liquida, decimal cmv) => new()
{
    MesAno = mes, ReceitaBruta = bruta, AbatDesc = bruta - liquida, Devolucao = 0m,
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
        [Despesa("07/2026", "1001", "SSS", -15000m), Despesa("07/2026", "2801", "SSS", -5000m), Despesa("07/2026", "8001", "NSS", 5000m)],
        Fat("07/2026", 120000m, 100000m, 40000m), Bloco: 0),
    new("1:06/2026", "Jun/2026", new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 30),
        [Despesa("06/2026", "1001", "SSS", -10000m), Despesa("06/2026", "2801", "SSS", -10000m)],
        Fat("06/2026", 100000m, 80000m, 40000m), Bloco: 1),
};

var filtroDuplo = new DespesasFiltroDto(["7"], new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31), "competencia",
    "conta-gerencial", "comparar-anos", null, new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 30));
var filtroSimples = new DespesasFiltroDto(["7"], new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31), "competencia", "conta-gerencial");

var apuracao = MontadorDre.Montar(estrutura, colunas, filtroDuplo, 0, []);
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
// O EBITDA saiu em 08/12/2026; no lugar, o Ponto de Equilíbrio (dc117). Sem as contas, pendente.
Afirmar(!kpis.ContainsKey("ebitda") && kpis["ponto-de-equilibrio"].Pendente && kpis["ponto-de-equilibrio"].Valor is null,
    "Ponto de Equilíbrio no lugar do EBITDA; sem as contas do cálculo, pendente e sem valor");

// ── 3. Sem base (a apuração caiu em meses) ─────────────────────────────────────────────────
var semBase = MontadorDre.Montar(estrutura, [colunas[0]], filtroSimples, 0, []);
var kpisSemBase = CalculadorDeKpis.Calcular(new LeituraDaApuracao(semBase, false)).ToDictionary(k => k.Codigo);
Afirmar(kpisSemBase["lucro-liquido"].Variacao is null, "sem bloco de base a variação é nula — nunca zero");
Afirmar(kpisSemBase["lucro-liquido"].Valor == 45000m, "e o valor atual continua lá");

// ── 4. Receita zero: margem nula, sem divisão por zero ─────────────────────────────────────
var semReceita = MontadorDre.Montar(
    estrutura,
    [new ColunaApuracao("07/2026", "Jul/2026", new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31),
        [Despesa("07/2026", "1001", "SSS", -100m)], Fat("07/2026", 0m, 0m, 0m), Bloco: 0)],
    filtroSimples, 0, []);
var kpisZero = CalculadorDeKpis.Calcular(new LeituraDaApuracao(semReceita, false)).ToDictionary(k => k.Codigo);
Afirmar(kpisZero["lucro-liquido"].MargemPercentual is null, "RL zero: margem nula");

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
Afirmar(matriz["ADMINISTRATIVO"].VariacaoAbsoluta == -5000m && matriz["ADMINISTRATIVO"].VariacaoPercentual == -50m,
    "matriz: variação −5.000 (−50% sobre o módulo da base: mesmo sinal da absoluta)", $"{matriz["ADMINISTRATIVO"].VariacaoPercentual}");
Afirmar(matriz["ADMINISTRATIVO"].PercentualAv == -15m, "matriz: %AV sobre a Receita Líquida do período atual",
    $"{matriz["ADMINISTRATIVO"].PercentualAv}");
Afirmar(matriz.ContainsKey("LUCRO LIQUIDO"), "matriz: os totalizadores aparecem");
Afirmar(matriz["(+) RECEITA BRUTA"].PercentualAv is null,
    "matriz: a Receita Bruta não tem %AV (o DRE deixa a célula em branco)", $"{matriz["(+) RECEITA BRUTA"].PercentualAv}");

var fatias = exec.Composicao;
Afirmar(fatias.Sum(f => f.PercentualDoTotal) is >= 99.9m and <= 100.1m, "composição: os percentuais fecham em 100");
Afirmar(fatias[0].Descricao.Equals("ADMINISTRATIVO", StringComparison.OrdinalIgnoreCase) && fatias[0].Valor == 15000m,
    "composição: maior despesa primeiro, em módulo");

// ── 6. Centros ─────────────────────────────────────────────────────────────────────────────
var centros = MontadorDoDashboard.Centros(leitura, "anterior", null);
Afirmar(centros.Centros.Count == 2, "centros: só despesas (a receita financeira fica de fora)", $"{centros.Centros.Count}");
Afirmar(centros.Centros[0].Descricao.Equals("ADMINISTRATIVO", StringComparison.OrdinalIgnoreCase) && centros.Centros[0].PercentualDoTotal == 75m,
    "centros: ADMINISTRATIVO é 75% do gasto", $"{centros.Centros[0].PercentualDoTotal}");
Afirmar(centros.Centros[1].Atual == 5000m && centros.Centros[1].Base == 10000m && centros.Centros[1].VariacaoAbsoluta == -5000m,
    "centros: o gasto de TRANSPORTES caiu 5.000");
Afirmar(centros.TotalAtual == 20000m && centros.TotalBase == 20000m, "centros: totais de gasto");

// ── O painel (08/12/2026): as três telas de UMA apuração ─────────────────────────────────────
// As três telas pediam a mesma apuração (mesmos filtros, mesma análise, comparar-anos) — só a
// montagem mudava. O painel apura uma vez e monta as três; cada parte tem de ser idêntica à
// montagem isolada, senão a tela mudaria de número por ter vindo pelo painel.
Console.WriteLine();
string Json(object o) => System.Text.Json.JsonSerializer.Serialize(o);
var painel = MontadorDoDashboard.Painel(leitura, "anterior", "ccusto-principal",
    new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31),
    DiagnosticoDeOscilacoes.PisoAbsolutoPadrao, DiagnosticoDeOscilacoes.PisoPercentualPadrao, null);
Afirmar(Json(painel.Executiva) == Json(MontadorDoDashboard.Executiva(leitura, "anterior", null)),
    "painel: a Executiva é a mesma da montagem isolada");
Afirmar(Json(painel.Centros) == Json(MontadorDoDashboard.Centros(leitura, "anterior", null)),
    "painel: os Centros são os mesmos");
Afirmar(Json(painel.Investigacao) == Json(MontadorDoDashboard.Investigacao(leitura, "anterior", "ccusto-principal",
        new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31),
        DiagnosticoDeOscilacoes.PisoAbsolutoPadrao, DiagnosticoDeOscilacoes.PisoPercentualPadrao, null)),
    "painel: a Investigação é a mesma");
Afirmar(painel.Investigacao.Pontes.Count == 2 && painel.Investigacao.BaseInicio == new DateOnly(2026, 6, 1),
    "painel: a Investigação traz as duas pontes e o período base do bloco 1");

Console.WriteLine(falhas == 0 ? $"\n✓ dc115 passou — {n} conferências\n" : $"\n✗ {falhas} falha(s) de {n}\n");
return falhas == 0 ? 0 : 1;
