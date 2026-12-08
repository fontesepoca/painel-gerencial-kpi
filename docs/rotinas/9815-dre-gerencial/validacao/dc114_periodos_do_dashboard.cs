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

Confere("julho/2026 → junho/2026", D(2026, 7, 1), D(2026, 7, 31), "anterior", D(2026, 6, 1), D(2026, 6, 30));
Confere("3º trimestre → 2º trimestre", D(2026, 7, 1), D(2026, 9, 30), "anterior", D(2026, 4, 1), D(2026, 6, 30));
Confere("jan–fev/2026 → nov–dez/2025", D(2026, 1, 1), D(2026, 2, 28), "anterior", D(2025, 11, 1), D(2025, 12, 31));
Confere("12 meses → 12 meses", D(2025, 12, 1), D(2026, 11, 30), "anterior", D(2024, 12, 1), D(2025, 11, 30));
Confere("10/01–05/02 (27 dias) → 14/12–09/01", D(2026, 1, 10), D(2026, 2, 5), "anterior", D(2025, 12, 14), D(2026, 1, 9));
Confere("julho/2026 → julho/2025", D(2026, 7, 1), D(2026, 7, 31), "ano-anterior", D(2025, 7, 1), D(2025, 7, 31));
Confere("fev/2024 (bissexto) → fev/2023", D(2024, 2, 1), D(2024, 2, 29), "ano-anterior", D(2023, 2, 1), D(2023, 2, 28));
Confere("fev/2025 → fev/2024 inteiro (29 dias)", D(2025, 2, 1), D(2025, 2, 28), "ano-anterior", D(2024, 2, 1), D(2024, 2, 29));
Confere("intervalo quebrado repete o dia", D(2026, 3, 10), D(2026, 3, 20), "ano-anterior", D(2025, 3, 10), D(2025, 3, 20));
Afirmar(PeriodosDoDashboard.Base(D(2026, 7, 1), D(2026, 7, 31), "orcado") is null, "comparação desconhecida (orçado) devolve nulo");

// ── A base escolhida pela pessoa (08/12/2026): datas explícitas vencem a regra ──────────────
Console.WriteLine();
var livre = PeriodosDoDashboard.Resolver(D(2026, 11, 1), D(2026, 11, 30), "personalizado", D(2026, 3, 1), D(2026, 5, 31));
Afirmar(livre.Sucesso && livre.Valor == (D(2026, 3, 1), D(2026, 5, 31)), "base personalizada: usa as datas dadas, de qualquer tamanho");

var explicitaVence = PeriodosDoDashboard.Resolver(D(2026, 11, 1), D(2026, 11, 30), "anterior", D(2025, 11, 1), D(2025, 11, 30));
Afirmar(explicitaVence.Sucesso && explicitaVence.Valor == (D(2025, 11, 1), D(2025, 11, 30)),
    "datas explícitas vencem a regra da comparação (o front já mandou o que mostrou)");

var semDatas = PeriodosDoDashboard.Resolver(D(2026, 7, 1), D(2026, 7, 31), "anterior", null, null);
Afirmar(semDatas.Sucesso && semDatas.Valor == (D(2026, 6, 1), D(2026, 6, 30)), "sem datas, a regra de antes continua valendo");

var personalizadoSemDatas = PeriodosDoDashboard.Resolver(D(2026, 7, 1), D(2026, 7, 31), "personalizado", null, null);
Afirmar(personalizadoSemDatas.Falha && personalizadoSemDatas.Erro!.Contains("período base"),
    "personalizado sem datas é recusado", personalizadoSemDatas.Erro ?? "");

var metade = PeriodosDoDashboard.Resolver(D(2026, 7, 1), D(2026, 7, 31), "personalizado", D(2026, 1, 1), null);
Afirmar(metade.Falha && metade.Erro!.Contains("início e o fim"), "só uma das datas da base é recusado", metade.Erro ?? "");

var invertida = PeriodosDoDashboard.Resolver(D(2026, 7, 1), D(2026, 7, 31), "personalizado", D(2026, 5, 31), D(2026, 3, 1));
Afirmar(invertida.Falha && invertida.Erro!.Contains("depois"), "base com início depois do fim é recusada", invertida.Erro ?? "");

var desconhecida = PeriodosDoDashboard.Resolver(D(2026, 7, 1), D(2026, 7, 31), "orcado", null, null);
Afirmar(desconhecida.Falha, "comparação desconhecida sem datas é recusada");

Console.WriteLine(falhas == 0 ? $"\n✓ dc114 passou — {n} conferências\n" : $"\n✗ {falhas} falha(s) de {n}\n");
return falhas == 0 ? 0 : 1;
