#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false
// rt11 — o rodapé da grade calculado na API (tarefa 11; ESPECIFICACAO §3.5, LEVANTAMENTO_FONTE §3 "Rodapé", §10 nº 7 e 14).
// Rode da RAIZ: dotnet run --no-cache docs/rotinas/9815-rentabilidade/validacao/rt11_rodape.cs -p:BaseOutputPath="$TEMP/rt11/"
//
// Lê o referencia-oficial/R01/export.tsv (NÃO versionado; gerado pelo rt00): as linhas da grade e o rodapé que a 9815 exportou.
using System.Globalization;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;

var pt = new CultureInfo("pt-BR");
var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }
bool Perto(object? v, double esperado, double tol) => v is decimal d && Math.Abs((double)d - esperado) <= tol;

var tsv = Path.GetFullPath("docs/rotinas/9815-rentabilidade/referencia-oficial/R01/export.tsv");
if (!File.Exists(tsv))
{
    Console.WriteLine("FALHA: faltou " + tsv + " — rode o rt00 antes (node docs/rotinas/9815-rentabilidade/validacao/rt00_extrair_referencias.mjs)");
    return 1;
}

// As linhas da grade vêm com decimal de ponto; o rodapé exportado mistura pt-BR ("7,117", "1.109,508") e ponto.
decimal? Num(string s)
{
    s = s.Trim();
    if (s.Length == 0) return null;
    if (s.Contains(',')) return decimal.Parse(s.Replace(".", ""), NumberStyles.Float, pt);
    return decimal.Parse(s, NumberStyles.Float, CultureInfo.InvariantCulture);
}

// Cabeçalho: Rank · CODRCA · RCA · 24 métricas, na ordem do catálogo. Mapeio pelo rótulo do catálogo, explicitamente.
var linhasTsv = File.ReadAllLines(tsv).Select(l => l.Split('\t')).ToList();
var cab = linhasTsv[0];
var metricas = CatalogoDeColunas.Metricas;
// Exceções explícitas: a web chama "Preço unit."/"Preço caixa" o que a exportação da 9815 chama "Pr.Unit"/"Pr.CX" (§10 nº 13).
var rotuloNoTsv = new Dictionary<string, string> { ["PUNIT_MED"] = "Pr.Unit", ["PUNIT_MED_CX"] = "Pr.CX" };
var posicao = metricas.Select(m => Array.IndexOf(cab, rotuloNoTsv.GetValueOrDefault(m.Chave, m.Rotulo))).ToArray();
Afirmar(posicao.All(p => p >= 3) && posicao.Zip(posicao.Skip(1), (a, b) => b > a).All(x => x), "o cabeçalho do TSV tem todos os rótulos do catálogo, na ordem");

var agrup = new[] { new Coluna("CODRCA", "CODRCA", TipoDeColuna.Texto, 0, null), new Coluna("RCA", "RCA", TipoDeColuna.Texto, 0, null) };
var colunas = agrup.Concat(metricas).ToList();
object?[] Linha(string[] c) => [c[1], c[2], .. posicao.Select(p => (object?)(p < c.Length ? Num(c[p]) : null))];
var dados = linhasTsv.Skip(1).Take(linhasTsv.Count - 2).Select(Linha).ToList();
var rodapeExportado = linhasTsv[^1];
int I(string chave) => colunas.ToList().FindIndex(c => c.Chave == chave);

Console.WriteLine($"R01: {dados.Count} linhas");
{
    var r = RodapeDaRentabilidade.Calcular(colunas, dados);
    Afirmar(r.Length == colunas.Count, "alinhado às colunas", $"({r.Length})");
    Afirmar(r[0] is null && r[1] is null, "as colunas de agrupamento saem null");
    Afirmar(Perto(r[I("MKP")], 1109.508, 0.0005), "%MKP = ΣLB/ΣCMV Dev. × 100 = 1109,508 (defeito reproduzido)", $"({r[I("MKP")]})");
    Afirmar(Perto(r[I("PzMedio")], 25.4182, 0.00005), "Pz. Médio = média simples = 25,4182", $"({r[I("PzMedio")]})");
    Afirmar(Perto(r[I("Perc_Part")], 100, 0.001), "%P.RL = 100", $"({r[I("Perc_Part")]})");
    Afirmar(r[I("PUNIT_MED")] is null && r[I("PUNIT_MED_CX")] is null && r[I("LB_DE")] is null, "Pr.Unit, Preço caixa e %LB−%DE null");
    // Cada coluna contra o rodapé exportado (tolerância de 0,0005 nas de 3 casas; 0,01 nas demais, pois a 9815 arredonda a soma).
    foreach (var (c, i) in colunas.Select((c, i) => (c, i)).Skip(2))
    {
        if (c.Chave is "PUNIT_MED" or "PUNIT_MED_CX" or "LB_DE") continue;
        var p = posicao[i - 2];
        var esperado = p < rodapeExportado.Length ? Num(rodapeExportado[p]) : null;
        if (esperado is null) { Afirmar(false, $"{c.Rotulo}: rodapé exportado vazio"); continue; }
        var tol = c.Tipo == TipoDeColuna.Percentual ? 0.0006 : 0.01;
        Afirmar(Perto(r[i], (double)esperado.Value, tol), $"{c.Rotulo} = {esperado}", $"({r[i]})");
    }
}

Console.WriteLine("sem devolução (R07)");
{
    var j = I("CMV_DEV");
    var semDev = dados.Select(l => { var n = (object?[])l.Clone(); n[j] = 0m; return n; }).ToList();
    var r = RodapeDaRentabilidade.Calcular(colunas, semDev);
    Afirmar(Perto(r[I("MKP")], 0, 0), "%MKP = 0 com o CMV Dev. zerado (a 9815 mostra 0,000)", $"({r[I("MKP")]})");
}

Console.WriteLine("tipos de número do Dapper/ODP.NET e nulos");
{
    var cols = new[] { agrup[0], metricas.Single(c => c.Chave == "RECEITA_BRUTA"), metricas.Single(c => c.Chave == "QDE"),
        metricas.Single(c => c.Chave == "ABAT_DESC"), metricas.Single(c => c.Chave == "Perc_Desc"), metricas.Single(c => c.Chave == "PzMedio") };
    var r = RodapeDaRentabilidade.Calcular(cols, [["a", 100.5m, 3, 10.0, null, 20], ["b", 50.0, 4L, null, null, null], ["c", null, null, 5m, null, 0]]);
    Afirmar(Perto(r[1], 150.5, 0), "soma de decimal + double + null");
    Afirmar(Perto(r[2], 7, 0), "soma de int + long + null");
    Afirmar(Perto(r[4], 15 / 150.5 * 100, 1e-9), "%Desc = ΣDesc/ΣRB × 100", $"({r[4]})");
    Afirmar(Perto(r[5], 10, 0), "Pz. Médio: null não conta, zero conta (skAverage do cxGrid; R23)", $"({r[5]})");
}

Console.WriteLine("zero linhas");
{
    var r = RodapeDaRentabilidade.Calcular(colunas, []);
    Afirmar(r.Length == colunas.Count, "mesmo tamanho");
    Afirmar(r.All(v => v is null || (v is decimal d && d == 0m)), "todos 0 ou null, sem NaN nem exceção");
}

Console.WriteLine("sem o acesso 15");
{
    var sem15 = colunas.Where(c => c.Acesso != 15).ToList();
    var mapa = sem15.Select(c => colunas.ToList().FindIndex(x => x.Chave == c.Chave)).ToArray();
    var linhas = dados.Select(l => mapa.Select(i => l[i]).ToArray()).ToList();
    var r = RodapeDaRentabilidade.Calcular(sem15, linhas);
    Afirmar(r.Length == sem15.Count && sem15.Count == colunas.Count - 6, "rodapé com o tamanho de colunas (sem as seis)");
    Afirmar(Perto(r[sem15.FindIndex(c => c.Chave == "RECEITA_LIQUIDA")], 31396556.3988, 0.01), "as demais contas seguem");
}

Console.WriteLine("estoque (R22: %P.Est e %P.RL somam as linhas, 100,0001/100,0003 no rodapé da 9815)");
{
    var est = CatalogoDeColunas.Estoque;
    var cols = new[] { est[0], est[1], est[2] };
    var r = RodapeDaRentabilidade.Calcular(cols, [[10m, 2, 60.5m], [30m, 3, 39.5001m]]);
    Afirmar(Perto(r[0], 40, 0) && Perto(r[1], 5, 0) && Perto(r[2], 100.0001, 1e-9), "Vl.Estoque, QDE Est. e %P.Est. somados", $"({r[0]}, {r[1]}, {r[2]})");
}

Console.WriteLine(falhas == 0 ? "\nrt11: tudo ok" : $"\nrt11: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
