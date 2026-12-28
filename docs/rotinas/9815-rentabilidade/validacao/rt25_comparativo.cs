#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:project _apoio/ApoioDaValidacao.csproj
#:property PublishAot=false
// rt25 — o comparativo de períodos na API (ESPECIFICACAO_COMPARATIVO §4 e §7). Sem banco: o repositório é falso, sabe de qual período é
// cada SQL pela data de início e anota o que recebeu. Rode da RAIZ com --no-cache e -p:BaseOutputPath="$TEMP/rt25/".
using System.Text.Json;
using ApoioDaValidacao;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }

var sessao = new SessaoDaRentabilidade(9316, ["7", "12"]);
static DateOnly Dia(string iso) => DateOnly.ParseExact(iso, "yyyy-MM-dd");
static PeriodoDto Periodo(string? inicio, string? fim) => new(inicio is null ? null : Dia(inicio), fim is null ? null : Dia(fim));
var outubro = Periodo("2026-10-01", "2026-10-31");

static ApuracaoRentabilidadeDto Pedido(PeriodoDto? comparacao, params string[] agrupamentos) => new(
    ["7"], new DateOnly(2026, 11, 1), new DateOnly(2026, 11, 30), "faturamento", [], "nao",
    FCont: false, DeduzirDevolucao: true, Ckt: false, [], [1, 3, 5, 6, 8],
    agrupamentos.Length == 0 ? ["rca"] : agrupamentos, new Dictionary<string, string>(), 10, Comparacao: comparacao);

(RentabilidadeService Servico, RepositorioFalso Repo, LogFalso Log) Montar(
    RepositorioFalso? repo = null, bool percentualJunto = false, bool periodosJuntos = false, int limite = 100_000, int meses = 0)
{
    repo ??= new RepositorioFalso();
    var log = new LogFalso();
    return (new RentabilidadeService(repo, new BaseFalsa(), new RelogioFalso(), log,
        new OpcoesDaRentabilidade
        {
            PercentualEmParalelo = percentualJunto, PeriodosEmParalelo = periodosJuntos, LimiteDeLinhas = limite, MesesParaParalelizar = meses,
        },
        new OpcoesDeParalelismo { GrauDeParalelismo = 4 }) { Intervalo = TimeSpan.FromSeconds(30) }, repo, log);
}

async Task<PacoteDaApuracao> Apurar(RentabilidadeService s, ApuracaoRentabilidadeDto dto, CancellationToken ct = default)
{
    PacoteDaApuracao? ultimo = null;
    await foreach (var p in s.ApurarAsync(dto, sessao, ct)) ultimo = p;
    return ultimo!;
}
static ResultadoRentabilidadeDto Resultado(PacoteDaApuracao p) => (ResultadoRentabilidadeDto)p.Dados!;
static string Mensagem(PacoteDaApuracao p) => (p.Dados as FalhaDaApuracao)?.Mensagem ?? "";
static bool MesmasLinhas(IEnumerable<object?[]> a, IEnumerable<object?[]> b) =>
    a.Select(l => string.Join("|", l.Select(v => v ?? "null"))).SequenceEqual(b.Select(l => string.Join("|", l.Select(v => v ?? "null"))));

// ── A. As recusas do pedido ────────────────────────────────────────────────────────────────
Console.WriteLine("A — o que o pedido recusa, sem banco");
{
    string? Erro(ApuracaoRentabilidadeDto dto) => PedidoRentabilidade.De(dto) is { Falha: true } r ? r.Erro : null;
    foreach (var p in new[] { Periodo("2026-10-01", null), Periodo(null, "2026-10-31"), Periodo(null, null) })
        Afirmar(Erro(Pedido(p)) == "Informe as duas datas do período de comparação.", $"data faltando ({p.Inicio}..{p.Fim})");
    Afirmar(Erro(Pedido(Periodo("2026-10-31", "2026-10-01"))) == "O fim do período de comparação não pode ser anterior ao início.", "fim antes do início");
    Afirmar(Erro(Pedido(Periodo("2026-11-01", "2026-11-30"))) == "Os dois períodos são iguais: escolha outro período para comparar.", "períodos iguais");
    foreach (var (chave, rotulo) in new[] { ("data", "Data"), ("pedido", "Número do pedido"), ("nf", "Número da NF") })
    {
        Afirmar(Erro(Pedido(outubro, "rca", chave))?.Contains($"não há agrupamento por {rotulo}:") == true, $"agrupar por {rotulo}: recusado", Erro(Pedido(outubro, "rca", chave)) ?? "");
        Afirmar(Erro(Pedido(null, "rca", chave)) is null, $"e sem comparação, {rotulo} continua valendo");
    }
    Afirmar(Erro(Pedido(Periodo("2026-11-15", "2026-12-14"))) is null, "dias em comum: aceito");
    Afirmar(Erro(Pedido(Periodo("2025-01-01", "2025-12-31"))) is null, "durações diferentes: aceito");
    var comFiltro = Pedido(outubro) with { Filtros = new Dictionary<string, string> { ["pedido"] = "123", ["nf"] = "9" } };
    Afirmar(PedidoRentabilidade.De(comFiltro) is { Falha: false, Valor.Filtros.Count: 2 }, "o filtro de pedido e de NF continua valendo");
    Afirmar(PedidoRentabilidade.De(Pedido(null)).Valor!.Comparacao is null, "sem o campo, o pedido não tem comparação");
    // O JSON da tela: sem o campo, com null e com as datas.
    var json = new JsonSerializerOptions(JsonSerializerDefaults.Web);
    var texto = JsonSerializer.Serialize(Pedido(outubro), json);
    Afirmar(texto.Contains("\"comparacao\":{\"inicio\":\"2026-10-01\",\"fim\":\"2026-10-31\"}"), "em JSON: comparacao {inicio, fim}");
    Afirmar(JsonSerializer.Deserialize<ApuracaoRentabilidadeDto>(texto.Replace("{\"inicio\":\"2026-10-01\",\"fim\":\"2026-10-31\"}", "null"), json)!.Comparacao is null, "null vale sem comparação");
}

// ── B. O SQL de cada período é o da apuração normal dele ───────────────────────────────────
Console.WriteLine("B — cada lado manda ao banco o SQL da linear daquele período, nos cenários do roteiro");
foreach (var (percentualJunto, meses) in new[] { (false, 0), (true, 1) })
{
    int conferidos = 0, comEstoque = 0;
    List<string> errados = [];
    foreach (var (nome, dto) in Cenarios.Carregar())
    {
        // Fora os que o comparativo recusa e os que a própria linear recusa (R43: VENDA por CFOP).
        if (dto.Agrupamentos.Any(CatalogoDeDimensoes.SemComparacao.Contains) || PedidoRentabilidade.De(dto).Falha) continue;
        var outro = Periodo("2026-07-01", "2026-09-30");
        var (s1, r1, _) = Montar(percentualJunto: percentualJunto, meses: meses);
        var p1 = Resultado(await Apurar(s1, dto));
        var (s2, r2, _) = Montar(percentualJunto: percentualJunto, meses: meses);
        var p2 = Resultado(await Apurar(s2, dto with { Inicio = outro.Inicio, Fim = outro.Fim }));
        var (s, r, _) = Montar(percentualJunto: percentualJunto, meses: meses);
        var c = Resultado(await Apurar(s, dto with { Comparacao = outro }));
        conferidos++;
        if (p2.EstoqueApuradoEm is not null) comEstoque++;
        if (!r.Sqls.SequenceEqual([.. r1.Sqls, .. r2.Sqls]) || c.EstoqueApuradoEm != p1.EstoqueApuradoEm || c.Comparacao!.EstoqueApuradoEm != p2.EstoqueApuradoEm)
            errados.Add(nome);
    }
    Afirmar(errados.Count == 0 && conferidos > 40 && comEstoque > 5,
        $"%Desp {(percentualJunto ? "junto" : "antes")}, hint {(meses == 0 ? "desligado" : "ligado")}: {conferidos} cenários iguais, {comEstoque} com estoque", string.Join(",", errados));
}

// ── C. A junção ────────────────────────────────────────────────────────────────────────────
Console.WriteLine("C — a junção das linhas");
{
    static Coluna Texto(string n) => new(n, n, TipoDeColuna.Texto, 0, null);
    static Coluna Valor(string n) => new(n, n, TipoDeColuna.Valor, 2, null);
    Coluna[] colunas = [Texto("COD"), Texto("NOME"), Valor("RB"), Valor("RL")];
    object?[][] principal = [[1m, "ANA", 10m, 9m], [2m, "BIA ", 20m, 18m], [null, null, 5m, 4m], [4m, "SÓ AQUI", 1m, null]];
    object?[][] comparado = [[7m, "SÓ LÁ", 70m, 60m], [2m, "BIA", 99m, 98m], [null, null, 50m, 40m], [1.00m, "ANA", 11m, 8m], [2m, "BIA ", 21m, 17m]];
    var j = JuncaoDosPeriodos.Juntar(colunas, principal, comparado, 0);
    Afirmar(MesmasLinhas(j.Principal.Take(4), principal), "as linhas do principal vêm primeiro, na ordem dele e sem mudança");
    Afirmar(MesmasLinhas(j.Principal.Skip(4), [[7m, "SÓ LÁ", 0m, 0m], [2m, "BIA", 0m, 0m]]), "as que só o comparado tem vêm depois, na ordem dele, com zero",
        string.Join(" / ", j.Principal.Skip(4).Select(l => string.Join("|", l))));
    Afirmar(MesmasLinhas(j.Comparado, [[11m, 8m], [21m, 17m], [50m, 40m], [0m, 0m], [70m, 60m], [99m, 98m]]),
        "as métricas do comparado, na mesma ordem das linhas", string.Join(" / ", j.Comparado.Select(l => string.Join("|", l))));
    Afirmar(j.Principal[1][1] is "BIA " && j.Principal[5][1] is "BIA", "\"BIA \" e \"BIA\" são linhas diferentes: a chave não é aparada");
    Afirmar(j.Principal[3][3] is null, "métrica nula do principal continua nula");

    var vazia = JuncaoDosPeriodos.Juntar(colunas, [], comparado, 0);
    Afirmar(vazia.Principal.Count == 5 && vazia.Principal.All(l => l[2] is 0m && l[3] is 0m), "principal sem linha nenhuma: saem as do comparado, com zero");
    var semPar = JuncaoDosPeriodos.Juntar(colunas, principal, [], 0);
    Afirmar(semPar.Comparado.Count == 4 && semPar.Comparado.All(l => l is [0m, 0m]), "comparado sem linha nenhuma: zeros");
    Afirmar(JuncaoDosPeriodos.Juntar(colunas, [], [], 0) is { Principal.Count: 0, Comparado.Count: 0 }, "os dois vazios: nada");

    foreach (var (nome, a, b) in new (string, object?[][], object?[][])[]
             { ("principal", [[1m, "ANA", 1m, 1m], [1m, "ANA", 2m, 2m]], []), ("comparado", [], [[null, null, 1m, 1m], [null, null, 2m, 2m]]) })
    {
        Exception? erro = null;
        try { JuncaoDosPeriodos.Juntar(colunas, a, b, 0); } catch (Exception e) { erro = e; }
        Afirmar(erro is InvalidOperationException && erro.Message.Contains($"no período {nome}"), $"chave repetida no {nome}: exceção", erro?.Message ?? "não lançou");
    }
    Afirmar(JuncaoDosPeriodos.Juntar(colunas, principal, comparado, 6).Principal.Count == 6, "no limite exato: passa");
    LimiteDeLinhasException? passou = null;
    try { JuncaoDosPeriodos.Juntar(colunas, principal, comparado, 5); } catch (LimiteDeLinhasException e) { passou = e; }
    Afirmar(passou?.Limite == 5, "uma a mais: LimiteDeLinhasException");
}

// ── D. O resultado ─────────────────────────────────────────────────────────────────────────
Console.WriteLine("D — o resultado do comparativo, pelo serviço");
{
    var (s, repo, _) = Montar();
    var r = Resultado(await Apurar(s, Pedido(outubro)));
    var (sn, _, _) = Montar();
    var novembro = Resultado(await Apurar(sn, Pedido(null)));
    var (so, _, _) = Montar();
    var so10 = Resultado(await Apurar(so, Pedido(null) with { Inicio = outubro.Inicio, Fim = outubro.Fim }));
    var metricas = r.Colunas.Count(c => c.Tipo != "texto");
    var c = r.Comparacao!;

    Afirmar(novembro.Comparacao is null && novembro.FiltroAplicado.Comparacao is null, "a apuração normal não tem comparação");
    Afirmar(r.Colunas.SequenceEqual(novembro.Colunas), "as colunas são as da apuração normal");
    Afirmar(MesmasLinhas(r.Linhas.Take(2), novembro.Linhas) && r.Linhas.Count == 3, "as linhas de novembro, e a que só outubro tem no fim", $"({r.Linhas.Count})");
    Afirmar(r.Rodape.SequenceEqual(novembro.Rodape), "o rodapé de novembro é o da linear de novembro");
    Afirmar(c.Rodape.SequenceEqual(so10.Rodape.TakeLast(metricas)), "o rodapé de outubro é o da linear de outubro (só as métricas)");
    var pz = r.Colunas.ToList().FindIndex(x => x.Chave == "PzMedio");
    Afirmar(r.Rodape[pz] is 15m && c.Rodape[pz - (r.Colunas.Count - metricas)] is 150m,
        "o Pz. Médio é o de antes dos zeros (15 = média de 10 e 20; 150 = média de 100 e 200)", $"({r.Rodape[pz]} e {c.Rodape[pz - (r.Colunas.Count - metricas)]})");
    Afirmar(c.Linhas.Count == r.Linhas.Count && c.Linhas.All(l => l.Length == metricas), "uma linha do comparado por linha, só com as métricas");
    Afirmar(r.PercentualDespesas == 33.516m && c.PercentualDespesas == 31.2m, "cada período com o seu %Despesas", $"({r.PercentualDespesas} e {c.PercentualDespesas})");
    Afirmar(r.FiltroAplicado.Comparacao == outubro, "o filtroAplicado traz o segundo período");
    Afirmar(repo.Chamadas.Count(x => x == "pccontroi") == 1, "os acessos são lidos uma vez só");

    // As contagens das colunas calculadas: nos dois períodos, zero na linha que só o outro tem, e sem total.
    var (sk, rk, _) = Montar();
    var k = Resultado(await Apurar(sk, Pedido(outubro) with { Contagens = ["CODCLI"] }));
    Afirmar(rk.Sqls.Count(q => q.Contains("COUNT(DISTINCT CODCLI)")) == 2 && k.Colunas[^1].Chave == "CONT_CODCLI", "a contagem vai nas duas apurações");
    Afirmar(k.Linhas.Select(l => l[^1]).SequenceEqual([10m, 20m, 0m]) && k.Comparacao!.Linhas.Select(l => l[^1]).SequenceEqual([100m, 0m, 200m]),
        "cada período com a sua, e zero onde não houve movimento", string.Join(" ", k.Linhas.Concat(k.Comparacao.Linhas).Select(l => l[^1])));
    Afirmar(k.Rodape[^1] is null && k.Comparacao.Rodape[^1] is null, "sem total em nenhum dos dois");

    var (sx, rx, _) = Montar();
    await Apurar(sx, Pedido(outubro, "fornecprinc") with { FornecedorExclusivo = true });
    var comExclusivo = rx.Sqls.Where(q => q.Contains("RECEITA_LIQUIDA")).ToList();
    Afirmar(rx.Chamadas.Count(x => x == "exclusivo") == 1 && comExclusivo.Count == 2 && comExclusivo.All(q => q.Contains("197")),
        "o Exclusivo é lido uma vez e vale nos dois períodos");

    var (sr, _, logR) = Montar(new RepositorioFalso { RepetirChave = true });
    var repetida = await Apurar(sr, Pedido(outubro));
    Afirmar(repetida.Tipo == PacoteDaApuracao.TipoFalha && Mensagem(repetida) == "Não foi possível apurar. Tente de novo; se o erro continuar, avise o suporte.",
        "chave repetida: falha, sem o detalhe na tela", Mensagem(repetida));
    Afirmar(logR.Entradas is [{ Nivel: LogLevel.Error, Excecao: InvalidOperationException } e] && e.Texto.Contains("período 2026-11-01 a 2026-11-30 comparado com 2026-10-01 a 2026-10-31"),
        "e o detalhe no log, com os dois períodos", logR.Entradas.FirstOrDefault().Texto ?? "");

    // Um período sem movimento nenhum: a filial ainda não existia, ou as datas são de antes do sistema.
    foreach (var (vazio, comLinhas) in new[] { ("10", "11"), ("11", "10") })
    {
        var (sv, _, _) = Montar(new RepositorioFalso { SemLinhasEm = vazio });
        var v = Resultado(await Apurar(sv, Pedido(outubro)));
        var rb = v.Colunas.ToList().FindIndex(x => x.Chave == "RECEITA_BRUTA");
        var rbNaMetrica = rb - (v.Colunas.Count - metricas);
        var (total, totalComparado) = (v.Rodape[rb], v.Comparacao!.Rodape[rbNaMetrica]);
        var (zerado, cheio) = vazio == "11" ? (total, totalComparado) : (totalComparado, total);
        Afirmar(v.Linhas.Count == 2 && v.Comparacao.Linhas.Count == 2 && zerado is 0m && cheio is decimal and > 0m,
            $"nenhuma venda em {vazio}/2026: saem as linhas de {comLinhas}/2026, e o total do outro é zero", $"({total} e {totalComparado})");
    }

    var (sl, _, _) = Montar(limite: 2);
    var limite = await Apurar(sl, Pedido(outubro));
    Afirmar(Mensagem(limite).Contains("passa de 2 linhas"), "o limite vale para o total depois da junção", Mensagem(limite));
}

// ── E. Os dois períodos ao mesmo tempo ─────────────────────────────────────────────────────
Console.WriteLine("E — PeriodosEmParalelo");
{
    var (s0, r0, _) = Montar();
    var emFila = Resultado(await Apurar(s0, Pedido(outubro)));
    Afirmar(string.Join(",", r0.Eventos) == "inicio %11,fim %11,inicio 11,fim 11,inicio %10,fim %10,inicio 10,fim 10",
        "desligada: o principal inteiro e depois o comparado", string.Join(",", r0.Eventos));

    foreach (var percentualJunto in new[] { false, true })
    {
        // Ninguém termina antes de todos os que devem estar juntos começarem: se não for ao mesmo tempo, o teste estoura o prazo.
        var juntas = percentualJunto ? 4 : 2;
        var (s, repo, _) = Montar(new RepositorioFalso { EsperarTodas = juntas }, percentualJunto, periodosJuntos: true);
        var tarefa = Apurar(s, Pedido(outubro));
        var acabou = await Task.WhenAny(tarefa, Task.Delay(5000)) == tarefa;
        Afirmar(acabou && repo.MaximoJuntas == juntas, $"ligada{(percentualJunto ? ", com o %Desp junto" : "")}: {juntas} consultas ao mesmo tempo", $"({repo.MaximoJuntas})");
        if (!acabou) continue;
        var r = Resultado(await tarefa);
        // Com o %Desp junto, o %LB−%DE vem da API e não do falso: fica fora da igualdade célula a célula.
        var de = r.Colunas.ToList().FindIndex(c => c.Chave == "LB_DE");
        var deNaMetrica = de - r.Colunas.Count(c => c.Tipo == "texto");
        static IEnumerable<object?[]> Sem(IEnumerable<object?[]> linhas, int i) => linhas.Select(l => l.Where((_, j) => j != i).ToArray());
        Afirmar(MesmasLinhas(Sem(r.Linhas, de), Sem(emFila.Linhas, de)) && MesmasLinhas(Sem(r.Comparacao!.Linhas, deNaMetrica), Sem(emFila.Comparacao!.Linhas, deNaMetrica)),
            "e o resultado é o mesmo da fila");
    }

    foreach (var (qual, outra) in new[] { ("11", "10"), ("10", "11") })
    {
        var (s, repo, log) = Montar(new RepositorioFalso { FalharEm = qual, EsperarTodas = 2 }, periodosJuntos: true);
        var tarefa = Apurar(s, Pedido(outubro));
        var acabou = await Task.WhenAny(tarefa, Task.Delay(5000)) == tarefa;
        Afirmar(acabou && Mensagem(await tarefa).Contains("se o erro continuar") && repo.Eventos.Contains($"cancelado {outra}"),
            $"a consulta de {qual}/2026 falha: a de {outra}/2026 é cancelada", string.Join(",", repo.Eventos));
        Afirmar(log.Entradas is [{ Excecao: { } e }] && e.Message.Contains($"ORA-00942 em {qual}"), "e o log tem só o erro original");
    }

    using var cts = new CancellationTokenSource();
    var (sc, rc, logC) = Montar(new RepositorioFalso { EsperarTodas = 99, AoComecarAs = (4, cts.Cancel) }, percentualJunto: true, periodosJuntos: true);
    Exception? erro = null;
    try { await Apurar(sc, Pedido(outubro), cts.Token); } catch (Exception e) { erro = e; }
    for (var i = 0; i < 100 && rc.Eventos.Count(e => e.StartsWith("cancelado", StringComparison.Ordinal)) < 4; i++) await Task.Delay(20);
    Afirmar(erro is OperationCanceledException && rc.Eventos.Count(e => e.StartsWith("cancelado", StringComparison.Ordinal)) == 4 && logC.Entradas.Count == 0,
        "a pessoa cancela: as quatro param, sem falha nem log", string.Join(",", rc.Eventos));

    // Um mês contra três: só a consulta de três meses leva o hint.
    var (sh, rh, _) = Montar(meses: 3);
    await Apurar(sh, Pedido(Periodo("2026-08-01", "2026-10-31")));
    var apuracoes = rh.Sqls.Where(q => q.Contains("RECEITA_LIQUIDA")).ToList();
    Afirmar(apuracoes.Count == 2 && !apuracoes[0].Contains("PARALLEL(") && apuracoes[1].Contains("PARALLEL("), "o hint é decidido por período");
}

// ── F. Configuração ────────────────────────────────────────────────────────────────────────
Console.WriteLine("F — a chave nasce desligada");
{
    var arquivo = new ConfigurationBuilder().AddJsonFile(Path.GetFullPath("api-new-kpi/appsettings.json")).Build();
    Afirmar(!new OpcoesDaRentabilidade().PeriodosEmParalelo && arquivo["Rentabilidade:PeriodosEmParalelo"] == "False", "no C# e no appsettings.json");
    Afirmar(File.ReadAllText("docker-compose.yml").Contains("Rentabilidade__PeriodosEmParalelo: ${RENTABILIDADE_PERIODOS_EM_PARALELO:-false}")
        && File.ReadAllText(".env.docker.example").Contains("RENTABILIDADE_PERIODOS_EM_PARALELO=false"), "e no Docker");
}

Console.WriteLine(falhas == 0 ? "\nrt25: tudo ok" : $"\nrt25: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;

// ── Falsos ─────────────────────────────────────────────────────────────────────────────────

/// <summary>
/// Novembro: X (10) e Y (20). Outros períodos: X (100) e Z (200). O período de cada SQL é o mês da data de início que ele cita.
/// </summary>
sealed class RepositorioFalso : IRentabilidadeRepository
{
    public bool RepetirChave { get; init; }
    public string? FalharEm { get; init; }
    public string? SemLinhasEm { get; init; }
    /// <summary>Cada consulta espera até este número delas ter começado; 0 = não espera.</summary>
    public int EsperarTodas { get; init; }
    public (int Quantas, Action Fazer)? AoComecarAs { get; init; }

    public List<string> Chamadas { get; } = [];
    public List<string> Sqls { get; } = [];
    public List<string> Eventos { get; } = [];
    public int MaximoJuntas { get; private set; }
    private readonly TaskCompletionSource _todas = new(TaskCreationOptions.RunContinuationsAsynchronously);
    private int _abertas, _comecadas;

    private static string PeriodoDe(string sql) => sql.Contains("'01/11/2026'") ? "11" : "10";

    private async Task<T> Rodar<T>(string nome, string sql, Func<T> resposta, CancellationToken ct)
    {
        lock (Eventos)
        {
            Sqls.Add(sql);
            Eventos.Add($"inicio {nome}");
            MaximoJuntas = Math.Max(MaximoJuntas, ++_abertas);
            _comecadas++;
            if (EsperarTodas > 0 && _comecadas == EsperarTodas) _todas.TrySetResult();
            if (AoComecarAs is { } a && _comecadas == a.Quantas) _ = Task.Run(a.Fazer);
        }
        try
        {
            // Com uma falha programada, só o %Desp e a que falha seguem; a outra espera o cancelamento.
            if (FalharEm is not null && !nome.StartsWith('%'))
            {
                if (nome == FalharEm) { await Task.Delay(50, ct); throw new InvalidOperationException($"ORA-00942 em {nome}"); }
                await Task.Delay(Timeout.Infinite, ct);
            }
            else if (EsperarTodas > 0 && FalharEm is null) await _todas.Task.WaitAsync(ct);
            lock (Eventos) Eventos.Add($"fim {nome}");
            return resposta();
        }
        catch (OperationCanceledException)
        {
            lock (Eventos) Eventos.Add($"cancelado {nome}");
            throw;
        }
        finally { lock (Eventos) _abertas--; }
    }

    public Task<decimal?> ObterPercentualDespesasAsync(string sql, CancellationToken ct) =>
        Rodar<decimal?>("%" + PeriodoDe(sql), sql, () => PeriodoDe(sql) == "11" ? 33.516m : 31.2m, ct);

    public Task<IReadOnlyList<object?[]>> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, CancellationToken ct) =>
        Rodar<IReadOnlyList<object?[]>>(PeriodoDe(sql), sql, () =>
        {
            if (PeriodoDe(sql) == SemLinhasEm) return [];
            (string Chave, decimal Valor)[] linhas = PeriodoDe(sql) == "11" ? [("X", 10m), (RepetirChave ? "X" : "Y", 20m)] : [("X", 100m), ("Z", 200m)];
            return [.. linhas.Select(l => colunas.Select(c => c.Tipo == TipoDeColuna.Texto ? (object?)l.Chave : l.Valor).ToArray())];
        }, ct);

    public Task<IReadOnlyList<AcessoRentabilidade>> ObterAcessosAsync(int matricula, CancellationToken ct)
    {
        Chamadas.Add("pccontroi");
        return Task.FromResult<IReadOnlyList<AcessoRentabilidade>>(
            [.. new[] { 10, 15, 17, 20, 21, 22, 48 }.Select(c => new AcessoRentabilidade { CodControle = c, Acesso = "S" })]);
    }

    public Task<IReadOnlyList<string>> ObterLiberadosAsync(int matricula, int codTabela, CancellationToken ct) =>
        Task.FromResult<IReadOnlyList<string>>(codTabela == 3 ? [] : ["9999"]);
    public Task<int?> ObterCodUsurAsync(int matricula, CancellationToken ct) => Task.FromResult<int?>(3381);
    public Task<IReadOnlyList<string>> ObterFornecedoresExclusivosAsync(IReadOnlyList<string> filiais, CancellationToken ct)
    {
        Chamadas.Add("exclusivo");
        return Task.FromResult<IReadOnlyList<string>>(["197"]);
    }
    public Task<IReadOnlyList<ItemDeBusca>> BuscarAsync(string dimensao, string termo, AcessosDaRentabilidade acessos, CancellationToken ct) =>
        throw new NotSupportedException();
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
