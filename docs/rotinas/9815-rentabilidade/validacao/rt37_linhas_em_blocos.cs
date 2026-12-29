#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false
#:property JsonSerializerIsReflectionEnabledByDefault=true
// rt37 — as linhas em blocos, na API (ESPECIFICACAO_MUITAS_LINHAS §4.1 a §4.3).
// Rode da RAIZ: dotnet run --no-cache docs/rotinas/9815-rentabilidade/validacao/rt37_linhas_em_blocos.cs -p:BaseOutputPath="$TEMP/rt37/"
//
// Sem banco: as linhas são inventadas.
using System.Text.Json;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;

var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }

var codigo = new Coluna("CODCLI", "CODCLI", TipoDeColuna.Texto, 0, null);
var nome = new Coluna("CLIENTE", "CLIENTE", TipoDeColuna.Texto, 0, null);

Console.WriteLine("A — o total somado linha a linha é o da lista inteira");
{
    // A conta como era: cada coluna somada de uma vez, com todas as linhas na mão.
    object?[] ComALista(IReadOnlyList<Coluna> colunas, IReadOnlyList<object?[]> linhas)
    {
        int I(string chave) => colunas.ToList().FindIndex(c => c.Chave == chave);
        decimal? Soma(string chave) => I(chave) < 0 ? null : linhas.Aggregate(0m, (s, l) => s + ((decimal?)l[I(chave)] ?? 0m));
        decimal? Razao(string n, string d) => Soma(n) is not { } a || Soma(d) is not { } b ? null : b > 0 ? a / b * 100m : 0m;
        decimal Media(string chave)
        {
            var preenchidas = linhas.Where(l => l[I(chave)] is not null).ToList();
            return preenchidas.Count == 0 ? 0m : preenchidas.Aggregate(0m, (s, l) => s + (decimal)l[I(chave)]!) / preenchidas.Count;
        }
        return [.. colunas.Select(c => (object?)(c.Chave switch
        {
            "Perc_Desc" => Razao("ABAT_DESC", "RECEITA_BRUTA"),
            "Perc_Dev" => Razao("DEVOLUCAO", "RECEITA_BRUTA"),
            "PERC_LB" => Razao("LB", "RECEITA_LIQUIDA"),
            "MKP" => Razao("LB", "CMV_DEV"),
            "PzMedio" => Media(c.Chave),
            "PUNIT_MED" or "PUNIT_MED_CX" or "LB_DE" => null,
            _ when c.Tipo == TipoDeColuna.Texto || c.Chave.StartsWith("CONT_") => null,
            _ => Soma(c.Chave),
        }))];
    }

    var todas = new List<Coluna> { codigo, nome };
    todas.AddRange(CatalogoDeColunas.Metricas);
    todas.AddRange(CatalogoDeColunas.Estoque);
    todas.Add(new Coluna("CONT_CODCLI", "Clientes", TipoDeColuna.Quantidade, 0, null));
    var sorte = new Random(37);
    object?[] Inventada(IReadOnlyList<Coluna> colunas, int i) =>
        [.. colunas.Select(c => c == codigo ? (object?)(decimal)i : c == nome ? $"CLIENTE {i}"
            : sorte.Next(9) == 0 ? null : new decimal(sorte.Next(-400_000, 9_000_000), 0, 0, false, (byte)sorte.Next(5)))];

    foreach (var (qual, colunas) in new (string, List<Coluna>)[] { ("todas as colunas", todas), ("sem o acesso 15", [.. todas.Where(c => c.Acesso != 15)]) })
        foreach (var quantas in new[] { 0, 1, 2, 2_001 })
        {
            var linhas = Enumerable.Range(0, quantas).Select(i => Inventada(colunas, i)).ToList();
            var total = new RodapeDaRentabilidade(colunas);
            foreach (var linha in linhas) total.Somar(linha);
            // Pelo JSON, que é o que a tela recebe: 1,50 e 1,5 são o mesmo número e textos diferentes.
            var (veio, esperado) = (JsonSerializer.Serialize(total.Fechar()), JsonSerializer.Serialize(ComALista(colunas, linhas)));
            Afirmar(veio == esperado, $"{qual}, {quantas} linhas", veio == esperado ? "" : $"\n         {veio}\n         {esperado}");
        }
}

Console.WriteLine(falhas == 0 ? "\nrt37: tudo ok" : $"\nrt37: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
