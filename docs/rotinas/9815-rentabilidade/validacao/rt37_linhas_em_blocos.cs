#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:project _apoio/ApoioDaValidacao.csproj
#:property PublishAot=false
#:property JsonSerializerIsReflectionEnabledByDefault=true
// rt37 — as linhas em blocos, na API (ESPECIFICACAO_MUITAS_LINHAS §4.1 a §4.3).
// Rode da RAIZ: dotnet run --no-cache docs/rotinas/9815-rentabilidade/validacao/rt37_linhas_em_blocos.cs -p:BaseOutputPath="$TEMP/rt37/"
//
// Sem banco: as linhas são inventadas.
using System.Runtime.CompilerServices;
using System.Text.Json;
using ApoioDaValidacao;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Microsoft.Extensions.Logging;

var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }

var codigo = new Coluna("CODCLI", "CODCLI", TipoDeColuna.Texto, 0, null);
var nome = new Coluna("CLIENTE", "CLIENTE", TipoDeColuna.Texto, 0, null);

// A junção como era, com os dois períodos inteiros na mão. A chave são as duas primeiras colunas.
static List<(object?[] Linha, object?[] Outro)> ComAsListas(List<object?[]> principal, List<object?[]> comparado)
{
    static bool MesmaChave(object?[] a, object?[] b) => object.Equals(a[0], b[0]) && object.Equals(a[1], b[1]);
    object?[] zeros = [.. Enumerable.Repeat((object?)0m, (principal.Concat(comparado).FirstOrDefault()?.Length ?? 2) - 2)];
    return
    [
        .. principal.Select(p => (p, comparado.Find(c => MesmaChave(c, p))?[2..] ?? zeros)),
        .. comparado.Where(c => !principal.Exists(p => MesmaChave(c, p))).Select(c => ((object?[])[c[0], c[1], .. zeros], c[2..])),
    ];
}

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

// ── O serviço inteiro, com um banco de mentira ─────────────────────────────────────────────
static ApuracaoRentabilidadeDto Pedido(bool comparar = false) => new(
    ["7"], new DateOnly(2026, 11, 1), new DateOnly(2026, 11, 30), "faturamento", [], "nao",
    FCont: false, DeduzirDevolucao: true, Ckt: false, [], [1, 3, 5, 6, 8], ["cliente"], new Dictionary<string, string>(), 10,
    Comparacao: comparar ? new PeriodoDto(new DateOnly(2026, 10, 1), new DateOnly(2026, 10, 31)) : null);

static IAsyncEnumerable<PacoteDaApuracao> Apurar(
    BancoFalso banco, LogFalso? log = null, bool comparar = false, bool juntos = false, int aguardeMs = 30_000, int limiteMs = 30_000, CancellationToken ct = default) =>
    new RentabilidadeService(banco, new BaseFalsa(), new RelogioFalso(), log ?? new LogFalso(), new OpcoesDaRentabilidade { PeriodosEmParalelo = juntos })
    {
        Intervalo = TimeSpan.FromMilliseconds(aguardeMs), TempoLimite = TimeSpan.FromMilliseconds(limiteMs),
    }.ApurarAsync(Pedido(comparar), new SessaoDaRentabilidade(9316, ["7"]), ct);

static async Task<(List<PacoteDaApuracao> Pacotes, Exception? Erro)> Ler(IAsyncEnumerable<PacoteDaApuracao> fluxo, Func<PacoteDaApuracao, Task>? aoReceber = null)
{
    var pacotes = new List<PacoteDaApuracao>();
    try
    {
        await foreach (var p in fluxo)
        {
            pacotes.Add(p);
            if (aoReceber is not null) await aoReceber(p);
        }
        return (pacotes, null);
    }
    catch (Exception e) { return (pacotes, e); }
}
static string Tipos(List<PacoteDaApuracao> pacotes) => string.Join(",", pacotes.Select(p => p.Tipo));
static string Blocos(List<PacoteDaApuracao> pacotes) => string.Join(",", pacotes.Select(p => p.Dados).OfType<LinhasDaApuracao>().Select(b => b.Linhas.Count));
static string Mensagem(List<PacoteDaApuracao> pacotes) => (pacotes.LastOrDefault()?.Dados as FalhaDaApuracao)?.Mensagem ?? "";
static string Texto(object? valor) => JsonSerializer.Serialize(valor);

Console.WriteLine("C — os pacotes, e a ordem deles");
{
    foreach (var (quantas, blocos) in new[] { (0, ""), (1, "1"), (2_000, "2000"), (2_001, "2000,1"), (6_500, "2000,2000,2000,500") })
    {
        var banco = new BancoFalso { Novembro = (0, quantas) };
        var (pacotes, erro) = await Ler(Apurar(banco));
        var esperados = "inicio,cabecalho," + string.Concat(Enumerable.Repeat("linhas,", blocos.Split(',', StringSplitOptions.RemoveEmptyEntries).Length)) + "fim";
        Afirmar(erro is null && Tipos(pacotes) == esperados && Blocos(pacotes) == blocos, $"{quantas} linhas: blocos [{blocos}]", Tipos(pacotes) + Mensagem(pacotes));
        var r = ResultadoInteiro.De(pacotes);
        Afirmar(r is not null && Texto(r.Linhas) == Texto(banco.Todas("11")) && Texto(r.Rodape) == Texto(RodapeDaRentabilidade.Calcular(banco.Colunas, banco.Todas("11"))),
            "  as linhas do banco, na ordem dele, e o total delas");
        Afirmar(pacotes[1].Dados is CabecalhoDaApuracao { PercentualDespesas: 33.516m, Total: null, Comparacao: null, Base.Id: "Epoca" } c
            && c.Colunas.Select(x => x.Chave).SequenceEqual(banco.Colunas.Select(x => x.Chave)) && c.FiltroAplicado.Agrupamentos is ["cliente"], "  e o cabeçalho completo");
    }

    // A segunda linha só sai do banco depois de o cabeçalho chegar aqui: se ele esperasse o resultado, ninguém andaria.
    var chegou = new TaskCompletionSource();
    using var prazo = new CancellationTokenSource(5_000);
    var (p2, e2) = await Ler(Apurar(new BancoFalso { Novembro = (0, 2), AntesDaLinha = (_, i, ct) => i == 1 ? chegou.Task.WaitAsync(ct) : Task.CompletedTask }, ct: prazo.Token),
        p => { if (p.Tipo == "cabecalho") chegou.TrySetResult(); return Task.CompletedTask; });
    Afirmar(e2 is null && Tipos(p2) == "inicio,cabecalho,linhas,fim", "o cabeçalho sai com a primeira linha, sem esperar as outras", Tipos(p2));
}

Console.WriteLine("D — os pacotes da comparação");
foreach (var juntos in new[] { false, true })
{
    // 1.500 clientes em comum; 3.500 só em novembro, 1.500 só em outubro.
    var banco = new BancoFalso { Novembro = (0, 5_000), Outubro = (3_500, 3_000) };
    var (pacotes, _) = await Ler(Apurar(banco, comparar: true, juntos: juntos));
    var (novembro, outubro) = (banco.Todas("11"), banco.Todas("10"));
    var esperado = ComAsListas(novembro, outubro);
    var r = ResultadoInteiro.De(pacotes);
    var modo = juntos ? "os dois períodos juntos" : "um período depois do outro";
    Afirmar(Blocos(pacotes) == "2000,2000,2000,500" && pacotes.Select(p => p.Dados).OfType<LinhasDaApuracao>().All(b => b.Comparado?.Count == b.Linhas.Count),
        $"{modo}: 6.500 linhas em 4 blocos, cada linha com o seu par", Tipos(pacotes) + Mensagem(pacotes));
    Afirmar(r is not null && Texto(r.Linhas) == Texto(esperado.Select(l => l.Linha)) && Texto(r.Comparacao!.Linhas) == Texto(esperado.Select(l => l.Outro)),
        "  as linhas e os pares da junção das duas listas");
    Afirmar(r is not null && Texto(r.Rodape) == Texto(RodapeDaRentabilidade.Calcular(banco.Colunas, novembro))
        && Texto(r.Comparacao!.Rodape) == Texto(RodapeDaRentabilidade.Calcular(banco.Colunas, outubro)[2..]), "  e o total de cada período, de antes da junção");
    Afirmar(r is { PercentualDespesas: 33.516m, Comparacao.PercentualDespesas: 31.2m }, "  e o %Despesas de cada um, no cabeçalho");
}

Console.WriteLine("E — parar no meio");
{
    static Func<string, int, CancellationToken, Task> Quebra(string periodo, int linha, int espera = 0) => async (p, i, ct) =>
    {
        if (p != periodo || i != linha) return;
        await Task.Delay(espera, ct);
        throw new InvalidOperationException($"ORA-01555 em {p}");
    };

    var (banco, log) = (new BancoFalso { Novembro = (0, 9_000), AntesDaLinha = Quebra("11", 3_000) }, new LogFalso());
    var (pacotes, erro) = await Ler(Apurar(banco, log));
    Afirmar(erro is null && Tipos(pacotes) == "inicio,cabecalho,linhas,falha" && Mensagem(pacotes) == "Não foi possível apurar. Tente de novo; se o erro continuar, avise o suporte.",
        "o banco falha na linha 3.000: a falha vem depois do primeiro bloco", Tipos(pacotes));
    Afirmar(log.Entradas is [{ Nivel: LogLevel.Error, Excecao.Message: "ORA-01555 em 11" }] && banco.Fechadas is ["11"], "  o detalhe no log, e a consulta fechada");

    using var cts = new CancellationTokenSource();
    (banco, log) = (new BancoFalso { Novembro = (0, 100_000) }, new LogFalso());
    (pacotes, erro) = await Ler(Apurar(banco, log, ct: cts.Token), p => { if (p.Tipo == "linhas") cts.Cancel(); return Task.CompletedTask; });
    Afirmar(erro is OperationCanceledException && !pacotes.Any(p => p.Tipo is "fim" or "falha"), "a pessoa cancela com linhas chegando: nem fim, nem falha", erro?.GetType().Name ?? Tipos(pacotes));
    Afirmar(banco.Fechadas is ["11"] && banco.Lidas < 100_000 && log.Entradas.Count == 0, "  a consulta já está fechada quando o fluxo acaba, e nada no log", $"({banco.Lidas} linhas lidas)");

    // Sem cancelar nada: é o que acontece quando o envio falha.
    (banco, log) = (new BancoFalso { Novembro = (0, 100_000) }, new LogFalso());
    var desistiu = Task.Run(async () => { await foreach (var p in Apurar(banco, log)) if (p.Tipo == "linhas") break; });
    var acabou = await Task.WhenAny(desistiu, Task.Delay(5_000)) == desistiu;
    Afirmar(acabou && banco.Fechadas is ["11"] && log.Entradas.Count == 0, "quem lê desiste: a leitura para e a consulta fecha", $"({banco.Lidas} linhas lidas)");

    // O Cancel do ODP.NET pode lançar, se a conexão já caiu. O fluxo continua só acabando depois de a consulta fechar.
    (banco, log) = (new BancoFalso { Novembro = (0, 100_000), CancelarFalha = true, DemoraParaFechar = TimeSpan.FromMilliseconds(300) }, new LogFalso());
    erro = null;
    try { await foreach (var p in Apurar(banco, log)) if (p.Tipo == "linhas") break; }
    catch (Exception e) { erro = e; }
    Afirmar(erro is null && banco.Fechadas is ["11"], "quem lê desiste e o cancelamento falha: a consulta fecha antes de o fluxo acabar", erro?.GetType().Name ?? $"fechadas: {banco.Fechadas.Count}");
    Afirmar(log.Entradas is [{ Nivel: LogLevel.Warning, Excecao: null }] && log.Entradas[0].Texto.Contains("InvalidOperationException") && !log.Entradas[0].Texto.Contains("ORA-50001"),
        "  um aviso no log, só com o tipo do erro", log.Entradas.FirstOrDefault().Texto ?? "");

    // Com os dois juntos, novembro abre e fica esperando outubro inteiro.
    (banco, log) = (new BancoFalso { Novembro = (0, 5_000), Outubro = (0, 5_000), AntesDaLinha = Quebra("10", 100, espera: 100) }, new LogFalso());
    (pacotes, _) = await Ler(Apurar(banco, log, comparar: true, juntos: true));
    Afirmar(Tipos(pacotes) == "inicio,falha" && banco.Fechadas.Order().SequenceEqual(["10", "11"]) && banco.LidasDe("11") <= 1
        && log.Entradas is [{ Excecao.Message: "ORA-01555 em 10" }], "outubro falha com novembro já aberto: as duas consultas fecham, e o erro é o de outubro", Tipos(pacotes));

    var quebra = Quebra("11", 0, espera: 100);
    (banco, log) = (new BancoFalso
    {
        Novembro = (0, 5_000), Outubro = (0, 5_000), AntesDaLinha = async (p, i, ct) => { if (p == "10") await Task.Delay(10, ct); await quebra(p, i, ct); },
    }, new LogFalso());
    (pacotes, _) = await Ler(Apurar(banco, log, comparar: true, juntos: true));
    Afirmar(Tipos(pacotes) == "inicio,falha" && banco.Fechadas.Order().SequenceEqual(["10", "11"]) && banco.LidasDe("10") < 1_000
        && log.Entradas is [{ Excecao.Message: "ORA-01555 em 11" }], "novembro falha com outubro no meio: outubro não vai até o fim", $"({banco.LidasDe("10")} linhas de outubro)");
}

Console.WriteLine("F — o ritmo");
{
    // Quem lê para no primeiro bloco: 1 bloco na mão, 4 na fila e 1 esperando vaga.
    var banco = new BancoFalso { Novembro = (0, 50_000) };
    var parada = 0;
    var (pacotes, _) = await Ler(Apurar(banco), async p =>
    {
        if (p.Tipo != "linhas" || parada > 0) return;
        for (var i = 0; i < 200 && banco.Lidas < 12_000; i++) await Task.Delay(10);
        await Task.Delay(100);
        parada = banco.Lidas;
    });
    Afirmar(parada == 12_000, "o envio atrasa: a leitura para em 6 blocos", $"({parada} linhas)");
    Afirmar(ResultadoInteiro.De(pacotes)?.Linhas.Count == 50_000, "  e, quando ele volta, chega tudo");

    (pacotes, _) = await Ler(Apurar(new BancoFalso { Novembro = (0, 2_001), AntesDaLinha = (_, i, ct) => i == 2_000 ? Task.Delay(500, ct) : Task.CompletedTask }, aguardeMs: 200));
    Afirmar(Tipos(pacotes) == "inicio,cabecalho,linhas,aguarde,aguarde,linhas,fim", "o aguarde sai também entre dois blocos", Tipos(pacotes));

    foreach (var (onde, linha, tipos) in new[] { ("antes da primeira linha", 0, "inicio,falha"), ("no meio das linhas", 3_000, "inicio,cabecalho,linhas,falha") })
    {
        var log = new LogFalso();
        banco = new BancoFalso { Novembro = (0, 9_000), AntesDaLinha = (_, i, ct) => i == linha ? Task.Delay(Timeout.Infinite, ct) : Task.CompletedTask };
        (pacotes, var erro) = await Ler(Apurar(banco, log, limiteMs: 300));
        Afirmar(erro is null && Tipos(pacotes) == tipos && Mensagem(pacotes).Contains("tempo limite"), $"o tempo limite, {onde}: falha", Tipos(pacotes) + " " + Mensagem(pacotes));
        Afirmar(log.Entradas is [{ Nivel: LogLevel.Warning }] && banco.Fechadas is ["11"], "  um aviso no log, e a consulta fechada");
    }

    // No tempo limite o cancelamento roda num temporizador: um erro sem dono ali encerra a API inteira, e este teste junto.
    {
        var log = new LogFalso();
        banco = new BancoFalso { Novembro = (0, 9_000), CancelarFalha = true, AntesDaLinha = (_, i, ct) => i == 3_000 ? Task.Delay(Timeout.Infinite, ct) : Task.CompletedTask };
        (pacotes, var erro) = await Ler(Apurar(banco, log, limiteMs: 300));
        Afirmar(erro is null && Tipos(pacotes) == "inicio,cabecalho,linhas,falha" && Mensagem(pacotes).Contains("tempo limite") && banco.Fechadas is ["11"],
            "o tempo limite, e o cancelamento falha: a API continua de pé, e a tela recebe a falha", Tipos(pacotes));
        Afirmar(log.Entradas.Count == 2 && log.Entradas.All(e => e.Nivel == LogLevel.Warning), "  dois avisos no log: o tempo limite e o cancelamento");
    }

    // Quem envia fica preso além do tempo limite, com a fila cheia: a falha espera a vez dela.
    var demorou = false;
    (pacotes, _) = await Ler(Apurar(new BancoFalso { Novembro = (0, 100_000) }, limiteMs: 300), async p => { if (p.Tipo == "linhas" && !demorou) { demorou = true; await Task.Delay(600); } });
    Afirmar(pacotes[^1].Tipo == "falha" && Mensagem(pacotes).Contains("tempo limite"), "e com o envio parado: a falha chega depois do que estava na fila", $"[{Blocos(pacotes)}]");
}

Console.WriteLine("G — o registro no log");
{
    var log = new LogFalso();
    await Ler(Apurar(new BancoFalso { Novembro = (0, 2_500), AntesDaLinha = (_, i, ct) => i == 0 ? Task.Delay(1_100, ct) : Task.CompletedTask }, log));
    Afirmar(log.Entradas is [{ Nivel: LogLevel.Information }] && System.Text.RegularExpressions.Regex.IsMatch(log.Entradas[0].Texto,
        @"^Rentabilidade: 2500 linhas, a primeira em 1[.,]\d s e a última em 1[.,]\d s\. Base Epoca, matrícula 9316, .*período 2026-11-01 a 2026-11-30.*agrupamentos cliente\.$"),
        "quantas linhas, e em quanto tempo a primeira e a última", log.Entradas.FirstOrDefault().Texto ?? "");
}

Console.WriteLine(falhas == 0 ? "\nrt37: tudo ok" : $"\nrt37: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;

// ── Falsos ─────────────────────────────────────────────────────────────────────────────────

/// <summary>
/// Cada período tem os clientes de um código em diante. As linhas saem uma a uma, e ele anota quantas saíram e que consulta já fechou. O
/// período de cada SQL é o mês da data de início que ele cita.
/// </summary>
sealed class BancoFalso : IRentabilidadeRepository
{
    public (int De, int Quantas) Novembro { get; init; }
    public (int De, int Quantas) Outubro { get; init; }
    /// <summary>O que acontece antes de cada linha sair: uma pausa, um erro. Recebe o período e a posição da linha.</summary>
    public Func<string, int, CancellationToken, Task>? AntesDaLinha { get; init; }

    /// <summary>O cancelamento da consulta lança, como o do ODP.NET com a conexão já caída.</summary>
    public bool CancelarFalha { get; init; }
    public TimeSpan DemoraParaFechar { get; init; }

    private readonly int[] _lidas = new int[2];
    private readonly List<string> _fechadas = [];
    public IReadOnlyList<Coluna> Colunas { get; private set; } = [];
    public int Lidas => LidasDe("11") + LidasDe("10");
    public int LidasDe(string periodo) => Volatile.Read(ref _lidas[periodo == "11" ? 0 : 1]);
    public IReadOnlyList<string> Fechadas { get { lock (_fechadas) return [.. _fechadas]; } }

    public List<object?[]> Todas(string periodo)
    {
        var (de, quantas) = periodo == "11" ? Novembro : Outubro;
        return [.. Enumerable.Range(de, quantas).Select(i => Linha(periodo, i))];
    }

    // O valor depende do período, da linha e da coluna: uma troca aparece.
    private object?[] Linha(string periodo, int i) =>
        [.. Colunas.Select((c, j) => c.Tipo != TipoDeColuna.Texto ? (object?)(i * 10m + j + (periodo == "11" ? 0m : 0.5m)) : j == 0 ? (decimal)i : $"CLIENTE {i}")];

    private static string PeriodoDe(string sql) => sql.Contains("'01/11/2026'") ? "11" : "10";

    public async IAsyncEnumerable<object?[]> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, [EnumeratorCancellation] CancellationToken ct)
    {
        Colunas = colunas;
        var periodo = PeriodoDe(sql);
        var (de, quantas) = periodo == "11" ? Novembro : Outubro;
        using var cancelamento = CancelarFalha ? ct.Register(() => throw new InvalidOperationException("ORA-50001")) : default;
        try
        {
            for (var i = 0; i < quantas; i++)
            {
                ct.ThrowIfCancellationRequested();
                if (AntesDaLinha is not null) await AntesDaLinha(periodo, i, ct);
                Interlocked.Increment(ref _lidas[periodo == "11" ? 0 : 1]);
                yield return Linha(periodo, de + i);
            }
        }
        finally
        {
            await Task.Delay(DemoraParaFechar, CancellationToken.None);
            lock (_fechadas) _fechadas.Add(periodo);
        }
    }

    public Task<decimal?> ObterPercentualDespesasAsync(string sql, CancellationToken ct) => Task.FromResult<decimal?>(PeriodoDe(sql) == "11" ? 33.516m : 31.2m);
    public Task<IReadOnlyList<AcessoRentabilidade>> ObterAcessosAsync(int matricula, CancellationToken ct) =>
        Task.FromResult<IReadOnlyList<AcessoRentabilidade>>([.. new[] { 10, 15, 17, 20, 21, 22, 48 }.Select(c => new AcessoRentabilidade { CodControle = c, Acesso = "S" })]);
    public Task<IReadOnlyList<string>> ObterLiberadosAsync(int matricula, int codTabela, CancellationToken ct) => Task.FromResult<IReadOnlyList<string>>(["9999"]);
    public Task<int?> ObterCodUsurAsync(int matricula, CancellationToken ct) => Task.FromResult<int?>(3381);
    public Task<IReadOnlyList<string>> ObterFornecedoresExclusivosAsync(IReadOnlyList<string> filiais, CancellationToken ct) => throw new NotSupportedException();
    public Task<IReadOnlyList<ItemDeBusca>> BuscarAsync(string dimensao, string termo, AcessosDaRentabilidade acessos, CancellationToken ct) => throw new NotSupportedException();
}

sealed class BaseFalsa : IBaseAtual
{
    public BaseConfigurada Base { get; } = new("Epoca", "Época Distribuição", "",
        new RegrasDaBase { SecaoSemCusto = 1601, DepartamentoForaDoEstoque = 16, FornecedoresForaDoEstoque = [3478] });
}

/// <summary>21/12/2026, 15h em Brasília.</summary>
sealed class RelogioFalso : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => new(2026, 12, 21, 18, 0, 0, TimeSpan.Zero);
}

sealed class LogFalso : ILogger<RentabilidadeService>
{
    public List<(LogLevel Nivel, string Texto, Exception? Excecao)> Entradas { get; } = [];
    public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
    public bool IsEnabled(LogLevel logLevel) => true;
    public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
    {
        lock (Entradas) Entradas.Add((logLevel, formatter(state, exception), exception));
    }
}
