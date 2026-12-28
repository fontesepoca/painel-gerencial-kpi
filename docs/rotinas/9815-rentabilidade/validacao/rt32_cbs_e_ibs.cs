#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:project _apoio/ApoioDaValidacao.csproj
#:property PublishAot=false
// rt32 — a CBS e o IBS descontados da Receita Líquida (DIVERGENCIAS nº 10). Sem banco. Com a regra desligada, o SQL é o da 9815 (quem prova
// são o rt05 a rt08); aqui se prova o que ela muda. Rode da RAIZ com --no-cache e -p:BaseOutputPath="$TEMP/rt32/".
using System.Data;
using System.Globalization;
using System.Text.RegularExpressions;
using ApoioDaValidacao;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }

var hoje = new DateOnly(2026, 12, 21);
// Os que a web recusa (DIVERGENCIAS) não chegam ao SQL.
var cenarios = Cenarios.Carregar().Where(c => PedidoRentabilidade.De(c.Value).Sucesso).ToDictionary();
var r01 = cenarios["R01"];
Console.WriteLine($"{cenarios.Count} dos {Cenarios.Carregar().Count} cenários; recusados: {string.Join(", ", Cenarios.Carregar().Keys.Except(cenarios.Keys))}\n");
var total = AcessosDaRentabilidade.Total with { FiliaisLiberadas = ["7"] };
ConsultaMontada Montar(ApuracaoRentabilidadeDto dto, bool regra, bool lbDeNaApi = false, string hint = "", AcessosDaRentabilidade? acessos = null)
{
    var pedido = PedidoRentabilidade.De(dto).Valor!;
    if (pedido.FornecedorExclusivo) pedido = pedido.ComExclusivoResolvido(["197"]);
    return MontadorRentabilidade.Montar(pedido, acessos ?? total, hoje,
        new OpcoesDaMontagem(lbDeNaApi ? null : 33.516m, lbDeNaApi, hint, regra));
}

// ── A. A projeção de cada ramo do UNION ALL ─────────────────────────────────────────────────
Console.WriteLine("A — os ramos");
{
    // Num UNION ALL quem casa as colunas é a POSIÇÃO: o ramo com uma a mais, ou em outra ordem, somaria a CBS noutra coluna, calado.
    foreach (var (chave, dto) in cenarios)
    {
        var (antes, depois) = (Ramos(Montar(dto, false).Sql), Ramos(Montar(dto, true).Sql));
        var esperado = antes.Select(r => r.SelectMany(c => c.Nome == "VLST_DEV" ? [c.Nome, "VLCBS", "VLCBS_DEV", "VLIBS", "VLIBS_DEV"] : new[] { c.Nome }));
        var certo = antes.Count > 0 && antes.Count == depois.Count && depois.Zip(esperado).All(p => p.First.Select(c => c.Nome).SequenceEqual(p.Second))
            && depois.Select(r => r.FindIndex(c => c.Nome == "VLCBS")).Distinct().Count() == 1;
        Afirmar(certo, $"{chave}: {depois.Count} ramo(s), as quatro colunas depois do ST, na mesma posição em todos");
    }

    string[] Projetado(ApuracaoRentabilidadeDto dto, int ramo) =>
        [.. new[] { "VLCBS", "VLCBS_DEV", "VLIBS", "VLIBS_DEV" }.Select(n => Ramos(Montar(dto, true).Sql)[ramo].FirstOrDefault(c => c.Nome == n).Conta ?? "(falta)")];
    void Conferir(string ramo, string[] obtido, params string[] esperado) => Afirmar(obtido.SequenceEqual(esperado), ramo, string.Join(" | ", obtido));
    var comEstoque = r01 with { Agrupamentos = ["produto"] };
    // O PCMOV e o PCPEDI guardam o imposto POR UNIDADE, como o ST: vai vezes a quantidade.
    Conferir("a devolução entra na coluna da devolução", Projetado(r01, 0), "0", "(nvl(MV.vlcbs,0) * MV.qt)", "0", "(nvl(nullif(MV.vlibs,0), nvl(MV.vibsuf,0)+nvl(MV.vibsmun,0)) * MV.qt)");
    Conferir("a nota de venda, na da venda", Projetado(r01, 1), "(nvl(MV.vlcbs,0) * MV.qt)", "0", "(nvl(MV.vlibs,0) * MV.qt)", "0");
    Conferir("o pedido (análise por Venda) lê o item do pedido", Projetado(r01 with { TipoAnalise = "venda" }, 1), "(nvl(IPED.vlcbs,0) * IPED.qt)", "0", "(nvl(IPED.vlibs,0) * IPED.qt)", "0");
    // Por Venda o pedido vem sem a CBS e o IBS; devolver o da devolução somaria à receita um imposto que não saiu dela.
    Conferir("por Venda, o da devolução não volta", Projetado(r01 with { TipoAnalise = "venda" }, 0), "0", "0", "0", "0");
    Conferir("em SÓ DEVOLUÇÃO, volta", Projetado(r01 with { TipoAnalise = "so-devolucao" }, 0), Projetado(r01, 0));
    Conferir("no RESULTADO, também", Projetado(r01 with { TipoAnalise = "resultado" }, 0), Projetado(r01, 0));
    Conferir("o estoque não tem imposto", Projetado(comEstoque, 2), "0", "0", "0", "0");
}

// ── B. As contas, com números ─────────────────────────────────────────────────────────────
Console.WriteLine("\nB — as contas");
{
    var n = new Dictionary<string, decimal>
    {
        ["vltabela"] = 1000, ["vldevolucao"] = 100, ["vlvenda"] = 950, ["vldesconto"] = 50, ["vlcustofin"] = 600, ["vlcmvdevol"] = 60,
        ["VLST"] = 80, ["VLST_DEV"] = 8, ["VLST_LIQ"] = 72, ["VLPIS_LIQ"] = 5, ["VLCOFINS_LIQ"] = 20,
        ["VLCBS"] = 9, ["VLCBS_DEV"] = 0.9m, ["VLCBS_LIQ"] = 8.1m, ["VLIBS"] = 1, ["VLIBS_DEV"] = 0.1m, ["VLIBS_LIQ"] = 0.9m,
    };
    decimal Conta(string sql, string padrao)
    {
        var m = Regex.Match(sql, padrao);
        if (!m.Success) return decimal.MinValue;
        var conta = Regex.Replace(m.Groups[1].Value, @"sum\(NVL\((\w+),0\)\)", "$1", RegexOptions.IgnoreCase);
        conta = Regex.Replace(conta, @"[A-Za-z_]\w*", x => n.First(p => p.Key.Equals(x.Value, StringComparison.OrdinalIgnoreCase)).Value.ToString(CultureInfo.InvariantCulture));
        return Convert.ToDecimal(new DataTable { Locale = CultureInfo.InvariantCulture }.Compute(conta, null), CultureInfo.InvariantCulture);
    }
    var (antes, depois) = (Plano(Montar(r01, false).Sql), Plano(Montar(r01, true).Sql));
    foreach (var (nome, padrao, na9815, naWeb) in new[]
    {
        ("CBS Líq. = vendas − devoluções", @"([^,]+(?:,0\)\)[^,]+)*?,0\)\)) as VLCBS_LIQ,", decimal.MinValue, 8.1m),
        ("IBS Líq. = vendas − devoluções", @"([^,]+(?:,0\)\)[^,]+)*?,0\)\)) as VLIBS_LIQ,", decimal.MinValue, 0.9m),
        ("Receita Líquida", @"(\( sum\(NVL\(vltabela,0\)\) - .+?) Venda_Liq,", 778m, 769m),
        ("Lucro Bruto", @"CMV_LIQ ,(\(.+?\)) LB ,", 238m, 229m),
        ("% LB, receita positiva", @"Venda_Liq > 0\.0099 THEN ROUND\( \((\(.+?\)) / Venda_Liq\) \* 100", 238m, 229m),
        ("% LB, receita negativa", @"Venda_Liq < 0 THEN ROUND\( \((\(.+?\)) / Venda_Liq\) \* -100", 238m, 229m),
        ("% MKP", @"THEN ROUND\(\((\(.+?\)) / \(vlcustofin - vlcmvdevol\)\)\*100", 213m, 204m),
    })
    {
        var (a, d) = (Conta(antes, padrao), Conta(depois, padrao));
        Afirmar(a == na9815 && d == naWeb, nome, $"(9815 {(a == decimal.MinValue ? "não tem" : a.ToString(CultureInfo.InvariantCulture))}, web {d.ToString(CultureInfo.InvariantCulture)})");
    }

    // Tudo o mais é o texto da 9815: tirar o que a regra pôs devolve o SQL de antes, em todos os cenários e opções.
    static string SemARegra(string sql) => Regex.Replace(Regex.Replace(Regex.Replace(Plano(sql),
        @" - \(sum\(NVL\(VL[CI]BS,0\)\) - sum\(NVL\(VL[CI]BS_DEV,0\)\)\)", ""),
        @" (?:sum\(NVL\(VL([CI])BS,0\)\) - sum\(NVL\(VL\1BS_DEV,0\)\)|\(nvl\(\w+\.vl[ci]bs,0\) \* \w+\.qt\)|\(nvl\(nullif\(MV\.vlibs,0\), nvl\(MV\.vibsuf,0\)\+nvl\(MV\.vibsmun,0\)\) \* MV\.qt\)|0) as VL[CI]BS\w*,", ""),
        @" -? ?VL[CI]BS_LIQ,?", "");
    foreach (var (nome, um, outro) in cenarios.Select(c => (c.Key, Montar(c.Value, false), Montar(c.Value, true)))
        .Append(("%Desp em paralelo", Montar(r01, false, lbDeNaApi: true), Montar(r01, true, lbDeNaApi: true)))
        .Append(("com hint", Montar(r01, false, hint: "/*+ PARALLEL(NFS 4) */"), Montar(r01, true, hint: "/*+ PARALLEL(NFS 4) */")))
        .Append(("com contagem", Montar(r01 with { Contagens = ["CODCLI"] }, false), Montar(r01 with { Contagens = ["CODCLI"] }, true)))
        .Append(("sem acesso ao custo", Montar(r01, false, acessos: total with { VeCusto = false }), Montar(r01, true, acessos: total with { VeCusto = false }))))
        Afirmar(outro.Sql != um.Sql && SemARegra(outro.Sql) == Plano(um.Sql), $"{nome}: o resto do SQL é o de antes");
}

// ── C. As colunas da grade ─────────────────────────────────────────────────────────────────
Console.WriteLine("\nC — as colunas");
{
    var ligada = Montar(r01, true).Colunas;
    var i = ligada.ToList().FindIndex(c => c.Chave == "VLST_LIQ");
    Afirmar(ligada.Skip(i).Take(4).Select(c => c.Rotulo).SequenceEqual(["ST Liq.", "CBS Líq.", "IBS Líq.", "CMV"]), "ao lado do ST", string.Join(", ", ligada.Skip(i).Take(4).Select(c => c.Rotulo)));
    Afirmar(ligada.Where(c => c.Chave is "VLCBS_LIQ" or "VLIBS_LIQ").All(c => c is { Tipo: TipoDeColuna.Valor, Casas: 2, Acesso: null }), "em reais, com centavos, e para todos, como o ST");
    Afirmar(ligada.Where(c => !c.Chave.EndsWith("BS_LIQ")).SequenceEqual(Montar(r01, false).Colunas), "as outras não mudam");
    Afirmar(Montar(r01, false).Colunas.SequenceEqual(CatalogoDeColunas.Metricas), "desligada, a grade é a da 9815");
    var estoque = Montar(r01 with { Agrupamentos = ["produto"] }, true).Colunas.Select(c => c.Chave).ToList();
    Afirmar(estoque.IndexOf("VLCBS_LIQ") == estoque.IndexOf("VLST_LIQ") + 1 && estoque.Contains("vlestoque"), "com o estoque na grade, também");
}

// ── D. Na apuração inteira ─────────────────────────────────────────────────────────────────
Console.WriteLine("\nD — o serviço");
{
    async Task<(ResultadoRentabilidadeDto R, RepositorioFalso Repo)> Apurar(bool regra, bool emParalelo, PeriodoDto? comparacao = null)
    {
        var repo = new RepositorioFalso();
        var servico = new RentabilidadeService(repo, new BaseFalsa(regra), new RelogioFalso(), NullLogger<RentabilidadeService>.Instance,
            new OpcoesDaRentabilidade { PercentualEmParalelo = emParalelo, LimiteDeLinhas = 1000 }, new OpcoesDeParalelismo());
        PacoteDaApuracao? ultimo = null;
        await foreach (var p in servico.ApurarAsync(r01 with { Comparacao = comparacao }, new SessaoDaRentabilidade(9316, ["7"]))) ultimo = p;
        return ((ResultadoRentabilidadeDto)ultimo!.Dados!, repo);
    }
    foreach (var emParalelo in new[] { false, true })
    {
        var (r, repo) = await Apurar(true, emParalelo);
        var i = r.Colunas.ToList().FindIndex(c => c.Chave == "VLCBS_LIQ");
        Afirmar(i > 0 && r.Colunas[i + 1].Chave == "VLIBS_LIQ" && repo.Apuracoes.All(s => s.Contains("as VLCBS_LIQ") && !s.Contains("@@")), $"a regra da base chega ao SQL (%Desp em paralelo: {emParalelo})");
        Afirmar(i > 0 && r.Rodape[i] is 30m && r.Rodape[i + 1] is 30m, "e as duas têm total", i > 0 ? $"({r.Rodape[i]})" : "");
    }
    var (c, comparada) = await Apurar(true, true, new PeriodoDto(new DateOnly(2026, 10, 1), new DateOnly(2026, 10, 31)));
    Afirmar(comparada.Apuracoes.Count == 2 && comparada.Apuracoes.All(s => s.Contains("as VLCBS_LIQ")) && c.Comparacao is not null, "na comparação, os dois períodos");
    var (sem, desligada) = await Apurar(false, true);
    Afirmar(sem.Colunas.All(x => !x.Chave.EndsWith("BS_LIQ")) && desligada.Apuracoes.All(s => !Regex.IsMatch(s, "VL[CI]BS", RegexOptions.IgnoreCase)), "base sem a regra: nem coluna, nem SQL");
}

// ── E. Nas colunas calculadas ───────────────────────────────────────────────────────────────
Console.WriteLine("\nE — as colunas calculadas");
{
    async Task<IReadOnlyList<string>> Oferecidas(bool regra) =>
        [.. (await new ColunasCalculadasService(new TabelaFalsa(), new BaseFalsa(regra)).ListarAsync(4893)).Colunas.Select(c => c.Chave)];
    var (com, sem) = (await Oferecidas(true), await Oferecidas(false));
    Afirmar(com.Count == 22 && com.SkipWhile(c => c != "VLST_LIQ").Take(3).SequenceEqual(["VLST_LIQ", "VLCBS_LIQ", "VLIBS_LIQ"]), "com a regra, uma conta pode usar as duas");
    Afirmar(sem.Count == 20 && !sem.Contains("VLCBS_LIQ"), "sem a regra, elas não são oferecidas");

    // A 9815 não tem essas colunas: ligada lá, a conta derrubaria a apuração dela. Vai para as que só a web lê.
    static ItemDaConta Col(string v) => new(TipoDeItem.Coluna, v);
    var soma = ContaDaColuna.DosItens([Col("VLCBS_LIQ"), new(TipoDeItem.Operador, "+"), Col("vlibs_liq")]).Valor;
    Afirmar(soma is { Texto: "VLCBS_LIQ + VLIBS_LIQ", SoNaWeb: true }, "CBS + IBS: só na web", soma?.Texto ?? "(recusa)");
    Afirmar(ContaDaColuna.DosItens([Col("VLIBS_LIQ")]).Valor is { SoNaWeb: true } && ContaDaColuna.DoTexto("RECEITA_LIQUIDA + VLCBS_LIQ") is { SoNaWeb: true }, "uma só delas também, e lida da tabela");
    Afirmar(ContaDaColuna.DosItens([Col("RECEITA_LIQUIDA"), new(TipoDeItem.Operador, "+"), Col("VLST_LIQ")]).Valor is { SoNaWeb: false }, "sem elas, a conta continua nas duas telas");
    var tabela = new TabelaFalsa();
    await new ColunasCalculadasService(tabela, new BaseFalsa(true)).CriarAsync(4893, new("CBS + IBS", [new("coluna", "VLCBS_LIQ"), new("operador", "+"), new("coluna", "VLIBS_LIQ")]));
    Afirmar(tabela.Linhas is [{ CodRotina: -9815, Formula: "VLCBS_LIQ + VLIBS_LIQ" }], "e é gravada no -9815, que a 9815 não lê");
}

// ── F. Que base desconta ──────────────────────────────────────────────────────────────────
Console.WriteLine("\nF — a configuração");
{
    Afirmar(!new RegrasDaBase().DescontaCbsIbs, "a regra nasce desligada");
    var config = new ConfigurationBuilder().AddJsonFile(Path.GetFullPath("api-new-kpi/appsettings.json")).Build();
    Afirmar(config["Bases:Epoca:Regras:DescontaCbsIbs"] == "True" && config["Bases:MinasRural:Regras:DescontaCbsIbs"] == "False", "ligada na Época, desligada no Minas Rural",
        $"({config["Bases:Epoca:Regras:DescontaCbsIbs"] ?? "falta"}, {config["Bases:MinasRural:Regras:DescontaCbsIbs"] ?? "falta"})");
}

Console.WriteLine(falhas == 0 ? "\nrt32: tudo ok" : $"\nrt32: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;

// O SQL numa linha só, sem comentário.
static string Plano(string sql) => Regex.Replace(Regex.Replace(sql, @"/\*(?!\+).*?\*/", " ", RegexOptions.Singleline), @"\s+", " ").Trim();

// A projeção de cada ramo do UNION ALL de fora: o nome e a conta de cada coluna.
static List<List<(string Nome, string Conta)>> Ramos(string sql)
{
    var plano = Plano(sql);
    // Os ramos ficam no FROM do agregador, logo depois da última soma.
    var inicio = plano.IndexOf(" FROM (", plano.IndexOf("as qtunitcx", StringComparison.OrdinalIgnoreCase), StringComparison.OrdinalIgnoreCase) + " FROM (".Length;
    var ramos = new List<string>();
    int nivel = 0, de = inicio, i = inicio;
    for (; i < plano.Length && nivel >= 0; i++)
    {
        if (plano[i] == '(') nivel++;
        else if (plano[i] == ')') nivel--;
        else if (nivel == 0 && string.Compare(plano, i, " union all ", 0, 11, StringComparison.OrdinalIgnoreCase) == 0)
        {
            ramos.Add(plano[de..i]);
            de = i + 11;
        }
    }
    ramos.Add(plano[de..(i - 1)]);
    return [.. ramos.Select(Projecao)];
}

static List<(string Nome, string Conta)> Projecao(string ramo)
{
    var i = ramo.IndexOf("select ", StringComparison.OrdinalIgnoreCase) + "select ".Length;
    var colunas = new List<(string, string)>();
    int nivel = 0, de = i;
    void Fechar(int ate)
    {
        var texto = ramo[de..ate].Trim();
        var m = Regex.Match(texto, @"^(.*?)(?:\s+as)?\s+(\w+)$", RegexOptions.IgnoreCase);
        colunas.Add(m.Success ? (m.Groups[2].Value.ToUpperInvariant(), m.Groups[1].Value.Trim()) : (Regex.Match(texto, @"\w+$").Value.ToUpperInvariant(), texto));
        de = ate + 1;
    }
    for (; i < ramo.Length; i++)
    {
        if (ramo[i] == '(') nivel++;
        else if (ramo[i] == ')') nivel--;
        else if (nivel == 0 && ramo[i] == ',') Fechar(i);
        else if (nivel == 0 && string.Compare(ramo, i, " from ", 0, 6, StringComparison.OrdinalIgnoreCase) == 0) break;
    }
    Fechar(i);
    return colunas;
}

sealed class BaseFalsa(bool regra) : IBaseAtual
{
    public BaseConfigurada Base { get; } = new("teste", "Base de teste", "",
        new RegrasDaBase { FornecedoresForaDoEstoque = [3478], DescontaCbsIbs = regra }, colunasCalculadas: true);
}

/// <summary>21/12/2026, 15h em Brasília.</summary>
sealed class RelogioFalso : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => new(2026, 12, 21, 18, 0, 0, TimeSpan.Zero);
}

/// <summary>Duas linhas, com 10 e 20 em toda métrica, e os SQLs que chegaram.</summary>
sealed class RepositorioFalso : IRentabilidadeRepository
{
    public List<string> Apuracoes { get; } = [];
    public Task<decimal?> ObterPercentualDespesasAsync(string sql, CancellationToken ct) => Task.FromResult<decimal?>(33.516m);
    public Task<IReadOnlyList<object?[]>> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, CancellationToken ct)
    {
        lock (Apuracoes) Apuracoes.Add(sql);
        return Task.FromResult<IReadOnlyList<object?[]>>(
            [.. new[] { 10m, 20m }.Select(v => colunas.Select(c => c.Tipo == TipoDeColuna.Texto ? (object?)$"L{v}" : v).ToArray())]);
    }
    public Task<IReadOnlyList<AcessoRentabilidade>> ObterAcessosAsync(int matricula, CancellationToken ct) =>
        Task.FromResult<IReadOnlyList<AcessoRentabilidade>>([.. new[] { 10, 15, 17, 20, 21, 22, 48 }.Select(c => new AcessoRentabilidade { CodControle = c, Acesso = "S" })]);
    public Task<IReadOnlyList<string>> ObterLiberadosAsync(int matricula, int codTabela, CancellationToken ct) =>
        Task.FromResult<IReadOnlyList<string>>(codTabela == 3 ? [] : ["9999"]);
    public Task<int?> ObterCodUsurAsync(int matricula, CancellationToken ct) => Task.FromResult<int?>(3381);
    public Task<IReadOnlyList<string>> ObterFornecedoresExclusivosAsync(IReadOnlyList<string> filiais, CancellationToken ct) => throw new NotSupportedException();
    public Task<IReadOnlyList<ItemDeBusca>> BuscarAsync(string dimensao, string termo, AcessosDaRentabilidade acessos, CancellationToken ct) => throw new NotSupportedException();
}

/// <summary>A TAB_GER_FORMULA de uma pessoa só, em memória.</summary>
sealed class TabelaFalsa : IColunasCalculadasRepository
{
    public List<FormulaGravada> Linhas { get; } = [];
    public Task<IReadOnlyList<FormulaGravada>> ListarAsync(int matricula, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<FormulaGravada>>(Linhas);
    public Task<int> ProximoCodigoAsync(CancellationToken ct = default) => Task.FromResult(1);
    public Task<bool> InserirAsync(int matricula, FormulaGravada linha, CancellationToken ct = default) { Linhas.Add(linha); return Task.FromResult(true); }
    public Task<bool> AlterarAsync(int matricula, int codigo, MudancaDaFormula mudanca, CancellationToken ct = default) => throw new NotSupportedException();
    public Task<bool> ExcluirAsync(int matricula, int codigo, CancellationToken ct = default) => throw new NotSupportedException();
}
