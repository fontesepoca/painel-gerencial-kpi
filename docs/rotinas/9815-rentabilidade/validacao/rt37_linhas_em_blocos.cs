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

Console.WriteLine("B — a comparação, com o outro período guardado compacto, é a da junção das duas listas");
{
    List<Coluna> colunas = [codigo, nome, .. CatalogoDeColunas.Metricas.Take(3)];
    static bool MesmaChave(object?[] a, object?[] b) => object.Equals(a[0], b[0]) && object.Equals(a[1], b[1]);
    object?[] zeros = [0m, 0m, 0m];

    // A junção como era, com os dois períodos inteiros na mão.
    List<(object?[] Linha, object?[] Outro)> ComAsListas(List<object?[]> principal, List<object?[]> comparado) =>
    [
        .. principal.Select(p => (p, comparado.Find(c => MesmaChave(c, p))?[2..] ?? zeros)),
        .. comparado.Where(c => !principal.Exists(p => MesmaChave(c, p))).Select(c => ((object?[])[c[0], c[1], .. zeros], c[2..])),
    ];
    List<(object?[] Linha, string Outro)> Compacta(IEnumerable<object?[]> principal, IEnumerable<object?[]> comparado)
    {
        var guardado = new PeriodoComparado(colunas);
        foreach (var linha in comparado) guardado.Guardar(linha);
        var juntas = principal.Select(p => (p, JsonSerializer.Serialize(guardado.ParDe(p)))).ToList();
        juntas.AddRange(guardado.SoDoComparado().Select(s => (s.Linha, JsonSerializer.Serialize(s.Metricas))));
        return juntas;
    }
    void Conferir(string oque, List<object?[]> principal, List<object?[]> comparado)
    {
        var (veio, esperado) = (Compacta(principal, comparado), ComAsListas(principal, comparado));
        var diferentes = veio.Zip(esperado).Count(x =>
            !x.First.Linha.SequenceEqual(x.Second.Linha) || x.First.Outro != JsonSerializer.Serialize(x.Second.Outro));
        Afirmar(veio.Count == esperado.Count && diferentes == 0, $"{oque}: {esperado.Count} linhas, as mesmas e na mesma ordem",
            diferentes == 0 ? "" : $"({diferentes} diferentes, de {veio.Count})");
    }

    var longo = 0.1234567890123456789012345678m;
    List<object?[]> principal =
    [
        [1m, "ANA", 10.50m, null, 3m], [2m, "BIA", 1m, 1m, 1m], [2m, "BIA ", 2m, 2m, 2m], [null, "SEM CÓDIGO", 4m, 4m, 4m], [5m, null, 5m, 5m, 5m],
    ];
    List<object?[]> comparado =
    [
        [9m, "SÓ NELE \"2\" \\ <É>\t", longo, null, -7.10m], [1.00m, "ANA", 100.0m, null, 0.00m], [2m, "BIA ", 22m, null, 22m],
        [null, "SEM CÓDIGO", 44m, 44m, 44m], [5m, null, 55m, 55m, 55m], ["1", "ANA", 7m, 7m, 7m], [0m, "2027-01-31", 8m, 8m, 8m],
    ];
    Conferir("1 e 1,00, nulo, espaço no fim, texto e número", principal, comparado);
    Conferir("sem o principal", [], comparado);
    Conferir("sem o comparado", principal, []);
    Conferir("sem os dois", [], []);
    var sorte = new Random(43);
    List<object?[]> Sorteadas(int quantas) => [.. Enumerable.Range(0, 900).OrderBy(_ => sorte.Next()).Take(quantas).Select(i =>
        (object?[])[new decimal(i * 100, 0, 0, false, 2) / (sorte.Next(2) == 0 ? 1m : 1.00m), $"NOME {i % 7}", (decimal)sorte.Next(999), sorte.Next(3) == 0 ? null : 1.5m, -0.25m])];
    Conferir("sorteadas, umas de um lado só", Sorteadas(600), Sorteadas(500));

    string Recusa(List<object?[]> principal, List<object?[]> comparado)
    {
        try { Compacta(principal, comparado); return "passou"; } catch (InvalidOperationException e) { return e.Message; }
    }
    Afirmar(Recusa([], [[1.0m, "ANA", 1m, 1m, 1m], [1m, "ANA", 2m, 2m, 2m]]) == "A chave (1 | ANA) se repete no período comparado: a junção perderia uma linha.",
        "chave repetida no comparado: recusa, dizendo qual");
    Afirmar(Recusa([[1m, null, 1m, 1m, 1m], [1m, null, 2m, 2m, 2m]], [[1m, null, 1m, 1m, 1m]]) == "A chave (1 | null) se repete no período principal: a junção perderia uma linha.",
        "repetida no principal, com par");
    Afirmar(Recusa([[1m, "ANA", 1m, 1m, 1m], [1m, "ANA", 2m, 2m, 2m]], []) == "A chave (1 | ANA) se repete no período principal: a junção perderia uma linha.",
        "e sem par");
}

Console.WriteLine(falhas == 0 ? "\nrt37: tudo ok" : $"\nrt37: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;
