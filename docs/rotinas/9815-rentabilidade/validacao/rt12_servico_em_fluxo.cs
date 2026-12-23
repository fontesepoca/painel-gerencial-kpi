#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:project _apoio/ApoioDaValidacao.csproj
#:property PublishAot=false
// rt12 — o serviço da apuração em fluxo (tarefa 12; ESPECIFICACAO §3.4 e §4). Sem banco: o repositório é falso e anota o que
// recebeu. Rode da RAIZ com --no-cache e -p:BaseOutputPath="$TEMP/rt12/" (o build do `dotnet run` de arquivo é cacheado).
//
// O que se prova: a ordem dos passos (validar → acessos → validar com o 20 → Permitir → Exclusivo → %Desp → montar → regras da
// base → apurar → rodapé), o batimento, as recusas que viram `falha` sem tocar no banco depois delas, o cancelamento (Foco da
// revisão nº 3), o acesso 15 fora do resultado (Foco nº 5), o "hoje" de Brasília, a leitura das linhas por nome de coluna, a busca
// das lupas e o registro do módulo na DI.
using System.Data;
using System.Data.Common;
using System.Diagnostics.CodeAnalysis;
using System.Reflection;
using System.Security.Claims;
using System.Text.Json;
using ApoioDaValidacao;
using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.Autenticacao;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
using Epoca.Kpi.Api.Configurations;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence.Context;
using Epoca.Kpi.Api.Infrastructure.Persistence.Queries;
using Epoca.Kpi.Api.Infrastructure.Persistence.Repositories;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Oracle.ManagedDataAccess.Client;

var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }

var sessao = new SessaoDaRentabilidade(144, ["7", "12"]);
// 21/12/2026 15:00 em Brasília.
var dezembro = new DateTimeOffset(2026, 12, 21, 18, 0, 0, TimeSpan.Zero);

(RentabilidadeService Servico, RepositorioFalso Repo, LogFalso Log) Montar(
    RepositorioFalso? repo = null, DateTimeOffset? agora = null, int intervaloMs = 150, bool paralelo = false)
{
    repo ??= new RepositorioFalso();
    var log = new LogFalso();
    var servico = new RentabilidadeService(repo, new BaseFalsa(), new RelogioFalso(agora ?? dezembro), log,
        new OpcoesDaRentabilidade { PercentualEmParalelo = paralelo })
    {
        Intervalo = TimeSpan.FromMilliseconds(intervaloMs),
    };
    return (servico, repo, log);
}

static ApuracaoRentabilidadeDto Pedido(params string[] agrupamentos) => new(
    ["7"], new DateOnly(2026, 11, 1), new DateOnly(2026, 11, 30), "faturamento", [], "nao",
    FCont: false, DeduzirDevolucao: true, Ckt: false, [], [1, 3, 5, 6, 8],
    agrupamentos.Length == 0 ? ["rca"] : agrupamentos, new Dictionary<string, string>(), 10);

static async Task<(List<PacoteDaApuracao> Pacotes, Exception? Erro)> Coletar(
    IAsyncEnumerable<PacoteDaApuracao> fluxo, Action<PacoteDaApuracao>? aoReceber = null)
{
    var pacotes = new List<PacoteDaApuracao>();
    try
    {
        await foreach (var p in fluxo)
        {
            pacotes.Add(p);
            aoReceber?.Invoke(p);
        }
        return (pacotes, null);
    }
    catch (Exception e) { return (pacotes, e); }
}

static string Tipos(List<PacoteDaApuracao> pacotes) => string.Join(",", pacotes.Select(p => p.Tipo));
static ResultadoRentabilidadeDto? Resultado(List<PacoteDaApuracao> pacotes) =>
    pacotes.LastOrDefault(p => p.Tipo == PacoteDaApuracao.TipoResultado)?.Dados as ResultadoRentabilidadeDto;
static string? Mensagem(List<PacoteDaApuracao> pacotes) =>
    (pacotes.LastOrDefault(p => p.Tipo == PacoteDaApuracao.TipoFalha)?.Dados as FalhaDaApuracao)?.Mensagem;

// ── A. Batimento ───────────────────────────────────────────────────────────────────────────
Console.WriteLine("A — batimento: inicio, 2 aguarde e resultado");
{
    // Escala 1:100 dos 37,5 s com batimento de 15 s: 150 ms de intervalo e 375 ms de apuração — longe das bordas de
    // 300 ms (o 2º aguarde) e 450 ms (o 3º), para o teste não depender do relógio da máquina.
    var (s, repo, _) = Montar(new RepositorioFalso { Atraso = TimeSpan.FromMilliseconds(375) });
    var (pacotes, erro) = await Coletar(s.ApurarAsync(Pedido(), sessao));
    Afirmar(erro is null, "o fluxo termina sem exceção", erro?.Message ?? "");
    Afirmar(Tipos(pacotes) == "inicio,aguarde,aguarde,resultado", "inicio, aguarde, aguarde, resultado", Tipos(pacotes));
    var inicio = pacotes[0].Dados as InicioDaApuracao;
    Afirmar(inicio is { Base.Id: "Epoca" }, "o inicio traz a base da sessão");
    Afirmar(inicio?.Inicio == dezembro && inicio.Inicio.Offset == TimeSpan.FromHours(-3) && inicio.Inicio.Hour == 15,
        "o inicio é o momento, no horário de Brasília", $"{inicio?.Inicio:O}");
    Afirmar(pacotes.Where(p => p.Tipo == PacoteDaApuracao.TipoAguarde).All(p => p.Dados is AguardeDaApuracao { Segundos: >= 0 }), "o aguarde traz os segundos decorridos");
    Afirmar(repo.Chamadas.Count(c => c == "apurar") == 1, "uma apuração só");
}

// ── B. Validação ───────────────────────────────────────────────────────────────────────────
Console.WriteLine("B — pedido inválido: falha com a razão, sem tocar no banco");
{
    var (s, repo, _) = Montar();
    var (pacotes, erro) = await Coletar(s.ApurarAsync(Pedido() with { Inicio = null }, sessao));
    Afirmar(erro is null && Tipos(pacotes) == "inicio,falha", "inicio e falha", Tipos(pacotes));
    Afirmar(Mensagem(pacotes)?.Contains("período") == true, "a razão fala do período", Mensagem(pacotes) ?? "");
    Afirmar(repo.Chamadas.Count == 0, "o repositório não foi chamado (nem os acessos)", string.Join(",", repo.Chamadas));

    // A recusa que depende do acesso 20 só sai depois dos acessos (PedidoRentabilidade.De com veEstoque).
    var semDeduzir = Pedido("produto") with { TipoAnalise = "resultado", DeduzirDevolucao = false };
    var (s2, repo2, _) = Montar();
    var (p2, _) = await Coletar(s2.ApurarAsync(semDeduzir, sessao));
    Afirmar(Tipos(p2) == "inicio,falha" && Mensagem(p2)?.Contains("estoque") == true, "RESULTADO sem deduzir com estoque: falha que fala do estoque", Mensagem(p2) ?? "");
    Afirmar(repo2.Chamadas.Contains("pccontroi") && !repo2.Chamadas.Contains("apurar") && !repo2.Chamadas.Contains("percentual"),
        "leu os acessos, não rodou %Desp nem apuração", string.Join(",", repo2.Chamadas));
    var (s3, repo3, _) = Montar(new RepositorioFalso { Controles = RepositorioFalso.Com(10, 15, 17, 21, 22, 48) });
    var (p3, _) = await Coletar(s3.ApurarAsync(semDeduzir, sessao));
    Afirmar(Tipos(p3) == "inicio,resultado", "sem o acesso 20 o mesmo pedido apura (sem estoque não há conflito)", Tipos(p3));
    Afirmar(repo3.SqlDaApuracao?.Contains("pchistest") == false && repo3.SqlDaApuracao?.Contains(" pcest ") == false, "e sem bloco de estoque");
}

// ── C. Recusa do acesso ────────────────────────────────────────────────────────────────────
Console.WriteLine("C — o que o acesso recusa vira falha, sem %Desp nem apuração");
{
    var (s, repo, _) = Montar(new RepositorioFalso { Controles = RepositorioFalso.Com(10, 17, 20, 21, 22, 48) });
    var (pacotes, _) = await Coletar(s.ApurarAsync(Pedido() with { FCont = true }, sessao));
    Afirmar(Tipos(pacotes) == "inicio,falha", "FCont sem o 15: inicio e falha", Tipos(pacotes));
    Afirmar(Mensagem(pacotes)?.Contains("acesso 15") == true, "a razão cita o acesso 15", Mensagem(pacotes) ?? "");
    Afirmar(!repo.Chamadas.Contains("apurar") && !repo.Chamadas.Contains("percentual"), "nem %Desp nem apuração", string.Join(",", repo.Chamadas));

    var (s2, repo2, _) = Montar(new RepositorioFalso { Controles = RepositorioFalso.Com(15, 17, 20, 21, 22, 48), PcLib3 = [] });
    var (p2, _) = await Coletar(s2.ApurarAsync(Pedido(), sessao));
    Afirmar(Tipos(p2) == "inicio,falha" && Mensagem(p2)?.Contains("nenhum fornecedor") == true, "sem o 10 e PCLIB 3 vazio: falha", Mensagem(p2) ?? "");
    Afirmar(repo2.Chamadas.Contains("pclib3") && !repo2.Chamadas.Contains("apurar"), "leu o PCLIB 3 e parou");
}

// ── D. Falhas do banco ─────────────────────────────────────────────────────────────────────
Console.WriteLine("D — erro do Oracle: 'Não foi possível apurar' na tela, o detalhe só no log");
{
    var (s, _, log) = Montar(new RepositorioFalso { ErroNaApuracao = () => new InvalidOperationException("ORA-00904: \"XYZ\": identificador inválido") });
    var (pacotes, erro) = await Coletar(s.ApurarAsync(Pedido(), sessao));
    Afirmar(erro is null && Tipos(pacotes) == "inicio,falha", "inicio e falha", Tipos(pacotes));
    var m = Mensagem(pacotes) ?? "";
    Afirmar(m.StartsWith("Não foi possível apurar", StringComparison.Ordinal), "a mensagem começa com \"Não foi possível apurar\"", m);
    Afirmar(!m.Contains("ORA-") && !m.Contains("XYZ"), "e não traz o detalhe técnico");
    Afirmar(log.Entradas.Any(e => e.Nivel == LogLevel.Error && e.Excecao?.Message.Contains("ORA-00904") == true), "o detalhe está no log, como Error");

    var (s2, _, _) = Montar(new RepositorioFalso { ErroNaApuracao = () => new OperationCanceledException("tempo esgotado do ODP.NET") });
    var (p2, e2) = await Coletar(s2.ApurarAsync(Pedido(), sessao));
    Afirmar(e2 is null && Tipos(p2) == "inicio,falha" && Mensagem(p2)?.Contains("tempo limite") == true,
        "cancelamento que NÃO é do token (commandTimeout) vira falha de tempo limite", Mensagem(p2) ?? "");

    var baseQueCaiu = new BaseConfigurada("Epoca", "Época Distribuição", "", new RegrasDaBase());
    var (s3, _, log3) = Montar(new RepositorioFalso { ErroNoPercentual = () => new BaseIndisponivelException(baseQueCaiu, "ORA-12541", new Exception("TNS: no listener em host-secreto")) });
    var (p3, _) = await Coletar(s3.ApurarAsync(Pedido(), sessao));
    var m3 = Mensagem(p3) ?? "";
    Afirmar(Tipos(p3) == "inicio,falha" && m3.StartsWith("Não foi possível apurar") && m3.Contains("Época Distribuição"), "base fora do ar no %Desp: falha com o nome da base", m3);
    Afirmar(!log3.Entradas.Any(e => e.Texto.Contains("host-secreto") || (e.Excecao?.ToString().Contains("host-secreto") ?? false)), "o log da base fora do ar não leva a exceção de dentro");
}

// ── E. Cancelamento ────────────────────────────────────────────────────────────────────────
Console.WriteLine("E — cancelamento no meio: o repositório recebe o token e o fluxo termina sem resultado nem falha");
{
    var repo = new RepositorioFalso { EsperarCancelamento = true };
    var (s, _, _) = Montar(repo, intervaloMs: 50);
    using var cts = new CancellationTokenSource();
    var (pacotes, erro) = await Coletar(s.ApurarAsync(Pedido(), sessao, cts.Token), p => { if (p.Tipo == PacoteDaApuracao.TipoAguarde) cts.Cancel(); });
    var observou = await Task.WhenAny(repo.Cancelou.Task, Task.Delay(2000)) == repo.Cancelou.Task;
    Afirmar(observou && repo.CancelamentoRecebido, "o ApurarAsync falso recebeu o cancelamento pelo token");
    Afirmar(erro is OperationCanceledException, "o enumerador termina com OperationCanceledException, como o lote da DRE", erro?.GetType().Name ?? "sem exceção");
    Afirmar(!pacotes.Any(p => p.Tipo is PacoteDaApuracao.TipoResultado or PacoteDaApuracao.TipoFalha), "sem resultado e sem falha", Tipos(pacotes));

    // O ODP.NET pode avisar o cancelamento com ORA-01013 em vez de OperationCanceledException: continua sendo cancelamento.
    var repo2 = new RepositorioFalso { EsperarCancelamento = true, ErroAoCancelar = () => new InvalidOperationException("ORA-01013: user requested cancel of current operation") };
    var (s2, _, log2) = Montar(repo2, intervaloMs: 50);
    using var cts2 = new CancellationTokenSource();
    var (p2, e2) = await Coletar(s2.ApurarAsync(Pedido(), sessao, cts2.Token), p => { if (p.Tipo == PacoteDaApuracao.TipoAguarde) cts2.Cancel(); });
    await Task.WhenAny(repo2.Cancelou.Task, Task.Delay(2000));
    Afirmar(e2 is OperationCanceledException && !p2.Any(p => p.Tipo is PacoteDaApuracao.TipoResultado or PacoteDaApuracao.TipoFalha),
        "ORA-01013 com o token cancelado também termina sem resultado nem falha", e2?.GetType().Name ?? "sem exceção");
    Afirmar(!log2.Entradas.Any(e => e.Nivel >= LogLevel.Error), "e não vira erro no log");

    // Cancelado antes de começar: nada de banco.
    var (s3, repo3, _) = Montar();
    using var cts3 = new CancellationTokenSource();
    cts3.Cancel();
    var (p3, e3) = await Coletar(s3.ApurarAsync(Pedido(), sessao, cts3.Token));
    Afirmar(e3 is OperationCanceledException && !p3.Any(p => p.Tipo is PacoteDaApuracao.TipoResultado or PacoteDaApuracao.TipoFalha),
        "token já cancelado: sem resultado nem falha", Tipos(p3));
    Afirmar(!repo3.Chamadas.Contains("apurar"), "e sem apuração");
}

// ── F. Acesso 17 e %Desp ──────────────────────────────────────────────────────────────────
Console.WriteLine("F — %Desp: só com o acesso 17");
{
    var (s, repo, _) = Montar(new RepositorioFalso { Controles = RepositorioFalso.Com(10, 15, 20, 21, 22, 48) });
    var (pacotes, _) = await Coletar(s.ApurarAsync(Pedido(), sessao));
    var r = Resultado(pacotes);
    Afirmar(!repo.Chamadas.Contains("percentual"), "sem o 17 o ObterPercentualDespesasAsync não é chamado");
    Afirmar(r is { PercentualDespesas: null }, "e o percentualDespesas sai null");
    Afirmar(r?.Colunas.Any(c => c.Chave == "LB_DE") == false, "sem a coluna %LB−%DE");
    Afirmar(repo.SqlDaApuracao?.Contains("0 as LB_DE") == true, "o SQL leva \"0 as LB_DE\" (UBase.pas:15876-15877)");

    var (s2, repo2, _) = Montar(new RepositorioFalso { Percentual = 33.516m });
    var (p2, _) = await Coletar(s2.ApurarAsync(Pedido(), sessao));
    Afirmar(repo2.Chamadas.Count(c => c == "percentual") == 1, "com o 17, uma consulta de %Desp");
    Afirmar(repo2.SqlDoPercentual?.TrimStart().StartsWith("SELECT decode(Sum(NVL(VLVENDA,0)", StringComparison.Ordinal) == true && repo2.SqlDoPercentual?.Contains("@@") == false,
        "o SQL do %Desp é o da tarefa 10, sem marcador");
    Afirmar(repo2.Chamadas.IndexOf("percentual") < repo2.Chamadas.IndexOf("apurar"), "o %Desp roda antes da apuração, como na 9815");
    Afirmar(Resultado(p2)?.PercentualDespesas == 33.516m && repo2.SqlDaApuracao?.Contains("PERC_LB - 33.516") == true, "o valor vai ao resultado e ao LB_DE");

    // O valor do pacote é o que o SQL recebeu: 3 casas, meio para cima ("0.000"). O Oracle devolve a divisão sem ROUND.
    var (s2b, repo2b, _) = Montar(new RepositorioFalso { Percentual = 33.51649999m });
    var (p2b, _) = await Coletar(s2b.ApurarAsync(Pedido(), sessao));
    Afirmar(Resultado(p2b)?.PercentualDespesas == 33.516m && repo2b.SqlDaApuracao?.Contains("PERC_LB - 33.516)") == true,
        "33,51649999 sai 33,516 no pacote e no SQL");
    var (s2c, repo2c, _) = Montar(new RepositorioFalso { Percentual = 33.5165m });
    var (p2c, _) = await Coletar(s2c.ApurarAsync(Pedido(), sessao));
    Afirmar(Resultado(p2c)?.PercentualDespesas == 33.517m && repo2c.SqlDaApuracao?.Contains("PERC_LB - 33.517)") == true,
        "33,5165 sai 33,517 (meio para cima) no pacote e no SQL");

    var (s3, repo3, _) = Montar(new RepositorioFalso { Percentual = null });
    var (p3, _) = await Coletar(s3.ApurarAsync(Pedido(), sessao));
    Afirmar(repo3.SqlDaApuracao?.Contains("(PERC_LB - 0)") == true && Resultado(p3)?.PercentualDespesas == 0m,
        "%Desp NULL: PERC_LB - 0 e percentualDespesas 0 (sPercDesp := '0')");
}

// ── G. Acesso 15 ───────────────────────────────────────────────────────────────────────────
Console.WriteLine("G — sem o acesso 15 o resultado não leva custo (Foco da revisão nº 5)");
{
    var custo = new[] { "CMV", "CMV_DEV", "CMV_LIQ", "LB", "PERC_LB", "MKP" };
    var (s, repo, _) = Montar(new RepositorioFalso { Controles = RepositorioFalso.Com(10, 17, 20, 21, 22, 48) });
    var (pacotes, _) = await Coletar(s.ApurarAsync(Pedido(), sessao));
    var r = Resultado(pacotes)!;
    Afirmar(!r.Colunas.Any(c => custo.Contains(c.Chave)), "nenhuma coluna de custo", string.Join(",", r.Colunas.Select(c => c.Chave)));
    Afirmar(repo.ColunasRecebidas?.Any(c => custo.Contains(c.Chave)) == false, "o repositório nem é pedido a ler colunas de custo");
    Afirmar(r.Linhas.All(l => l.Length == r.Colunas.Count) && r.Rodape.Count == r.Colunas.Count, "linhas e rodapé alinhados às colunas");
    Afirmar(repo.SqlDaApuracao?.Contains("vlcustofin as CMV") == true, "(o SQL ainda projeta o CMV — é a leitura por coluna que o tira)");

    // A leitura do repositório: por NOME de coluna, sem diferenciar caixa, só as colunas pedidas.
    var tabela = new DataTable();
    foreach (var (nome, tipo) in new (string, Type)[] { ("RANK", typeof(string)), ("CODRCA", typeof(decimal)), ("RCA", typeof(string)), ("DATA", typeof(DateTime)),
                 ("RECEITA_BRUTA", typeof(decimal)), ("CMV", typeof(decimal)), ("PERC_DESC", typeof(decimal)), ("PZMEDIO", typeof(int)) })
        tabela.Columns.Add(nome, tipo);
    tabela.Rows.Add(DBNull.Value, 6890m, "WAGNER", new DateTime(2026, 11, 3), 5341475.53m, 999999m, 1.5m, 25);
    tabela.Rows.Add(DBNull.Value, 7000m, DBNull.Value, new DateTime(2026, 11, 3, 10, 30, 0), DBNull.Value, 999999m, 0m, 0);
    var pedidas = new List<Coluna>
    {
        new("CODRCA", "CODRCA", TipoDeColuna.Texto, 0, null), new("RCA", "RCA", TipoDeColuna.Texto, 0, null), new("DATA", "DATA", TipoDeColuna.Texto, 0, null),
        CatalogoDeColunas.Metricas.Single(c => c.Chave == "RECEITA_BRUTA"), CatalogoDeColunas.Metricas.Single(c => c.Chave == "Perc_Desc"),
        CatalogoDeColunas.Metricas.Single(c => c.Chave == "PzMedio"),
    };
    using (var leitor = tabela.CreateDataReader())
    {
        var linhas = await RentabilidadeRepository.LerLinhasAsync(leitor, pedidas, CancellationToken.None);
        var l0 = linhas[0];
        Afirmar(linhas.Count == 2 && l0.Length == pedidas.Count, "duas linhas, uma célula por coluna pedida");
        Afirmar(l0[0] is 6890m && l0[1] is "WAGNER" && l0[3] is 5341475.53m && l0[4] is 1.5m && l0[5] is 25m, "valores por nome (Perc_Desc ↔ PERC_DESC), número como decimal",
            string.Join("|", l0.Select(v => $"{v}:{v?.GetType().Name}")));
        Afirmar(l0[2] is "2026-11-03" && linhas[1][2] is "2026-11-03T10:30:00", "data como texto ISO (sem hora quando é meia-noite)", $"{l0[2]} / {linhas[1][2]}");
        Afirmar(linhas[1][1] is null && linhas[1][3] is null, "nulo do banco vira null");
        Afirmar(!linhas.SelectMany(l => l).Any(v => v is 999999m), "a coluna CMV, projetada pelo SQL, não sai");
    }
    using (var leitor = tabela.CreateDataReader())
    {
        Exception? naoOracle = null;
        try { RentabilidadeRepository.ArredondarNumeroLongo(leitor); }
        catch (Exception e) { naoOracle = e; }
        Afirmar(naoOracle is InvalidOperationException, "ArredondarNumeroLongo lança com leitor que não é do ODP.NET (não falha em silêncio)", naoOracle?.Message ?? "não lançou");
    }
    using (var leitor = tabela.CreateDataReader())
    {
        Exception? faltou = null;
        try { await RentabilidadeRepository.LerLinhasAsync(leitor, [.. pedidas, CatalogoDeColunas.Metricas.Single(c => c.Chave == "QDE")], CancellationToken.None); }
        catch (Exception e) { faltou = e; }
        Afirmar(faltou is InvalidOperationException && faltou.Message.Contains("QDE"), "coluna que o SQL não projeta: erro que diz qual", faltou?.Message ?? "");
    }
}

// ── H. Exclusivo ───────────────────────────────────────────────────────────────────────────
Console.WriteLine("H — o Exclusivo lê a tab_ger_fornec_exclusivo e vira o filtro do fornecedor principal");
{
    var exclusivo = Pedido("fornecprinc") with { FornecedorExclusivo = true, Filiais = ["7", "12"] };
    var (s, repo, _) = Montar(new RepositorioFalso { Exclusivos = ["12", "34", "12"] });
    var (pacotes, _) = await Coletar(s.ApurarAsync(exclusivo, sessao));
    Afirmar(Tipos(pacotes) == "inicio,resultado", "apura", Tipos(pacotes));
    Afirmar(repo.FiliaisDoExclusivo is ["7", "12"], "a consulta recebe as filiais do pedido");
    Afirmar(repo.SqlDaApuracao?.Contains("FORN.codfornecprinc IN (12,34)") == true, "FORN.codfornecprinc IN (12,34) no SQL");
    var r = Resultado(pacotes)!;
    Afirmar(r.FiltroAplicado.FornecedorExclusivo && r.FiltroAplicado.Filtros.TryGetValue("fornecprinc", out var f) && f == "12,34", "o filtroAplicado mostra os códigos e a marca do Exclusivo");

    var (s2, repo2, _) = Montar(new RepositorioFalso { Exclusivos = [] });
    await Coletar(s2.ApurarAsync(exclusivo, sessao));
    var (s2b, repo2b, _) = Montar();
    await Coletar(s2b.ApurarAsync(exclusivo with { FornecedorExclusivo = false }, sessao));
    Afirmar(repo2.SqlDaApuracao is not null && repo2.SqlDaApuracao == repo2b.SqlDaApuracao, "tabela vazia: o SQL é o mesmo do pedido sem Exclusivo (R27 = R26)");

    var (s3, repo3, log3) = Montar(new RepositorioFalso { Exclusivos = ["12", "ABC"] });
    var (p3, _) = await Coletar(s3.ApurarAsync(exclusivo, sessao));
    Afirmar(Tipos(p3) == "inicio,falha" && Mensagem(p3)?.Contains("tab_ger_fornec_exclusivo") == true, "código não numérico na tabela: falha que diz onde", Mensagem(p3) ?? "");
    Afirmar(!repo3.Chamadas.Contains("apurar") && !repo3.Chamadas.Contains("percentual"), "sem %Desp nem apuração");
    Afirmar(log3.Entradas.Any(e => e.Nivel == LogLevel.Error && e.Excecao is ArgumentException), "e o detalhe no log");

    var (s4, repo4, _) = Montar();
    await Coletar(s4.ApurarAsync(Pedido("fornecprinc"), sessao));
    Afirmar(!repo4.Chamadas.Contains("exclusivo"), "sem a marca, a tabela não é lida");
}

// ── I. "hoje" de Brasília ──────────────────────────────────────────────────────────────────
Console.WriteLine("I — o hoje que decide o estoque é o de Brasília, não o UTC");
{
    var noite = new DateTimeOffset(2026, 12, 1, 1, 30, 0, TimeSpan.Zero); // 30/11 22:30 em Brasília; 01/12 em UTC
    Afirmar(HoraDeBrasilia.Em(noite) is { Offset.TotalHours: -3 } convertida && convertida.DateTime == new DateTime(2026, 11, 30, 22, 30, 0),
        "HoraDeBrasilia.Em converte o instante", $"{HoraDeBrasilia.Em(noite):O}");
    var (s, repo, _) = Montar(agora: noite);
    var (pacotes, _) = await Coletar(s.ApurarAsync(Pedido("produto"), sessao));
    Afirmar(repo.SqlDaApuracao?.Contains("pcest est") == true && repo.SqlDaApuracao?.Contains("pchistest") == false, "novembro ainda é o mês corrente: pcest", "");
    Afirmar(Resultado(pacotes)?.EstoqueApuradoEm == new DateOnly(2026, 11, 30), "estoqueApuradoEm = hoje (30/11)");

    var (s2, repo2, _) = Montar(agora: new DateTimeOffset(2026, 12, 1, 4, 0, 0, TimeSpan.Zero)); // 01/12 01:00 em Brasília
    var (p2, _) = await Coletar(s2.ApurarAsync(Pedido("produto"), sessao));
    Afirmar(repo2.SqlDaApuracao?.Contains("pchistest est") == true && repo2.SqlDaApuracao?.Contains("EST.DATA = To_Date('30/11/2026','dd/mm/yyyy')") == true, "já em dezembro: pchistest de 30/11/2026");
    Afirmar(Resultado(p2)?.EstoqueApuradoEm == new DateOnly(2026, 11, 30), "estoqueApuradoEm = último dia do mês da data final");

    var (s3, _, _) = Montar();
    var (p3, _) = await Coletar(s3.ApurarAsync(Pedido("rca"), sessao));
    Afirmar(Resultado(p3) is { EstoqueApuradoEm: null }, "RCA esconde o estoque: estoqueApuradoEm null");
    try { TimeZoneInfo.FindSystemTimeZoneById("America/Sao_Paulo"); Console.WriteLine("  info  America/Sao_Paulo resolvido pelo sistema"); }
    catch (Exception e) { Console.WriteLine($"  info  America/Sao_Paulo não resolvido ({e.GetType().Name}); HoraDeBrasilia usa o fallback de -3 h"); }
}

// ── J. O SQL é o do R01 ────────────────────────────────────────────────────────────────────
Console.WriteLine("J — com todos os acessos, o SQL que chega ao repositório é o do R01 (golden)");
{
    var cenarios = Cenarios.Carregar();
    var esperado = Cenarios.ConsultaEsperada("R01");
    var (s, repo, _) = Montar(new RepositorioFalso { Percentual = Cenarios.PercentualDeDespesas(esperado) });
    var (pacotes, _) = await Coletar(s.ApurarAsync(cenarios["R01"], new SessaoDaRentabilidade(9316, ["7"])));
    var (igual, relato) = Golden.Comparar(esperado, repo.SqlDaApuracao ?? "");
    Afirmar(igual, "R01", relato);
    Afirmar(repo.SqlDaApuracao?.Contains("@@") == false, "sem marcador: as regras da base foram aplicadas");
    var r = Resultado(pacotes)!;
    Afirmar(r.Colunas.Take(2).Select(c => c.Chave).SequenceEqual(["CODRCA", "RCA"]) && r.Colunas.Take(2).Select(c => c.Rotulo).SequenceEqual(["Cód.", "RCA"])
        && r.Colunas[0] is { Tipo: "texto" }, "as colunas de agrupamento vêm primeiro: a chave é a da 9815; o rótulo, \"Cód.\" e o da dimensão",
        string.Join("|", r.Colunas.Take(2).Select(c => c.Rotulo)));
    Afirmar(r.Colunas.Skip(2).Select(c => c.Rotulo).SequenceEqual(MetricasDoTsv("R01")), "as métricas na ordem e com os rótulos da exportação do R01 (sem o Rank)",
        string.Join("|", r.Colunas.Skip(2).Select(c => c.Rotulo)));
    Afirmar(r.Colunas.Single(c => c.Chave == "RECEITA_BRUTA") is { Tipo: "valor", Casas: 2 }, "tipo e casas da coluna");

    var (s2, _, _) = Montar();
    var (p2, _) = await Coletar(s2.ApurarAsync(cenarios["R02"], sessao));
    Afirmar(Resultado(p2)?.Colunas.Where(c => c.Chave is "QDE" or "QDECX").Select(c => c.Rotulo).SequenceEqual(["QDE CX Ven.", "QDE Ven."]) == true,
        "VENDA: QDE CX Ven. e QDE Ven. (UBase.pas:12215-12232)");
    Afirmar(Resultado(p2)?.Colunas.Skip(2).Select(c => c.Rotulo).SequenceEqual(MetricasDoTsv("R02")) == true, "e o resto igual à exportação do R02");
}

// ── K. Rodapé, resultado e JSON ────────────────────────────────────────────────────────────
Console.WriteLine("K — rodapé, filtroAplicado e o pacote em JSON");
{
    var (s, _, _) = Montar();
    var pedido = Pedido("rca") with { Filtros = new Dictionary<string, string> { ["produto"] = "20180, 20180,, 57152", ["icms"] = "12,5; 7" } };
    var (pacotes, _) = await Coletar(s.ApurarAsync(pedido, sessao));
    var r = Resultado(pacotes)!;
    var esperado = RodapeDaRentabilidade.Calcular(
        r.Colunas.Select(c => new Coluna(c.Chave, c.Rotulo, Enum.Parse<TipoDeColuna>(c.Tipo, ignoreCase: true), c.Casas, null)).ToList(), r.Linhas);
    Afirmar(r.Rodape.SequenceEqual(esperado), "o rodapé é o do RodapeDaRentabilidade sobre as linhas e colunas do resultado");
    var i = r.Colunas.ToList().FindIndex(c => c.Chave == "RECEITA_BRUTA");
    Afirmar(r.Rodape[i] is 30m && r.Rodape[0] is null, "RECEITA_BRUTA somada (10 + 20) e agrupamento em branco", $"{r.Rodape[i]}");
    Afirmar(r.FiltroAplicado.Filtros["produto"] == "20180,57152" && r.FiltroAplicado.Filtros["icms"] == "12.5;7" && r.FiltroAplicado.TipoAnalise == "faturamento"
        && r.FiltroAplicado.Agrupamentos.SequenceEqual(["rca"]), "filtroAplicado é o pedido normalizado");
    Afirmar(r.Base.Id == "Epoca", "resultado com a base");

    var json = JsonSerializer.Serialize(pacotes.Last(), new JsonSerializerOptions(JsonSerializerDefaults.Web));
    Afirmar(json.StartsWith("{\"tipo\":\"resultado\",\"dados\":{\"colunas\":[{\"chave\":\"CODRCA\",\"rotulo\":\"C\\u00F3d.\",\"tipo\":\"texto\",\"casas\":0}", StringComparison.Ordinal),
        "JSON: {tipo, dados: {colunas: [{chave, rotulo, tipo, casas}]…}}", json[..Math.Min(json.Length, 140)]);
    Afirmar(json.Contains("\"linhas\":[[\"X\",\"X\",10,") && json.Contains("\"estoqueApuradoEm\":null") && json.Contains("\"percentualDespesas\":33.516"),
        "linhas como arrays alinhados, números como número");
    var aguarde = JsonSerializer.Serialize(PacoteDaApuracao.Aguarde(15), new JsonSerializerOptions(JsonSerializerDefaults.Web));
    Afirmar(aguarde == "{\"tipo\":\"aguarde\",\"dados\":{\"segundos\":15}}", "aguarde em JSON", aguarde);
}

// ── L. Acessos lidos a cada apuração ───────────────────────────────────────────────────────
Console.WriteLine("L — os acessos vêm do banco a cada apuração (PCCONTROI, PCEMPR, PCLIB 3 e 7)");
{
    var (s, repo, _) = Montar();
    var acessos = await s.ObterAcessosAsync(sessao);
    Afirmar(acessos is { TodosFornecedores: true, VeCusto: true, VeDespesas: true, VeEstoque: true, TodosCompradores: true, TodosRcas: true, VeCkt: true, TodosSupervisores: true },
        "todos os controles");
    Afirmar(acessos.Matricula == 144 && acessos.CodUsur == 3381 && acessos.FiliaisLiberadas.SequenceEqual(["7", "12"]), "matrícula e filiais da sessão, codusur do PCEMPR");
    Afirmar(!repo.Chamadas.Contains("pclib3") && repo.Chamadas.Contains("pclib7") && repo.Chamadas.Contains("pcempr"), "com o 10 o PCLIB 3 nem é lido (UBase.pas:15045)",
        string.Join(",", repo.Chamadas));

    var (s2, repo2, _) = Montar(new RepositorioFalso { Controles = RepositorioFalso.Com(15, 17, 20, 48), PcLib3 = ["197", "198"], PcLib7 = ["5"], CodUsur = null });
    var a2 = await s2.ObterAcessosAsync(sessao);
    Afirmar(a2 is { TodosFornecedores: false, TodosCompradores: false, TodosRcas: false, TodosSupervisores: false, CodUsur: 0 }
        && a2.FornecedoresLiberados.SequenceEqual(["197", "198"]) && a2.SupervisoresLiberados.SequenceEqual(["5"]), "sem 10/21/22, PCLIB 3 e 7 lidos; sem PCEMPR, codusur 0");
    var (p2, _) = await Coletar(s2.ApurarAsync(Pedido(), sessao));
    var sql = repo2.SqlDaApuracao ?? "";
    Afirmar(Tipos(p2) == "inicio,resultado" && sql.Contains("PROD.codfornec IN (197,198)") && sql.Contains("COMPR.matricula = 144") && sql.Contains("NFS.CODUSUR = 0"),
        "o SQL leva as restrições: fornecedores do PCLIB 3, a matrícula e o codusur", Tipos(p2));

    var (s3, _, log3) = Montar(new RepositorioFalso { Controles = RepositorioFalso.Com(15, 17, 20, 21, 22, 48), PcLib3 = ["197", "1A"] });
    var (p3, _) = await Coletar(s3.ApurarAsync(Pedido(), sessao));
    Afirmar(Tipos(p3) == "inicio,falha" && Mensagem(p3)?.Contains("PCLIB") == true && log3.Entradas.Any(e => e.Excecao is ArgumentException),
        "código não numérico no PCLIB: falha clara, detalhe no log", Mensagem(p3) ?? "");

    var (s4, repo4, _) = Montar();
    await Coletar(s4.ApurarAsync(Pedido() with { TipoAnalise = "resultado" }, sessao));
    Afirmar(repo4.SqlDaApuracao?.Contains("NFS.CODFILIAL     IN ('7','12')") == true, "RESULTADO: a filial da nota fica nas filiais da sessão (DIVERGENCIAS nº 3)");
}

// ── M. Busca das lupas ─────────────────────────────────────────────────────────────────────
Console.WriteLine("M — a busca das lupas");
{
    var (s, repo, _) = Montar();
    var desconhecida = await s.BuscarAsync("pedido", "12", sessao);
    Afirmar(desconhecida.Falha && desconhecida.TipoErro == ResultErrorType.NaoEncontrado, "dimensão sem lupa (pedido): NaoEncontrado");
    var vazia = await s.BuscarAsync("fornecedor", "   ", sessao);
    Afirmar(vazia.Sucesso && vazia.Valor!.Count == 0 && repo.Chamadas.Count == 0, "termo vazio: lista vazia, sem banco");
    var longa = await s.BuscarAsync("fornecedor", new string('a', 101), sessao);
    Afirmar(longa.Falha && longa.TipoErro == ResultErrorType.Validacao, "termo de mais de 100 caracteres: recusado");
    var achou = await s.BuscarAsync("fornecedor", "  mond ", sessao);
    Afirmar(achou.Sucesso && achou.Valor is [{ Codigo: "197" }] && repo.TermoDaBusca == "mond" && repo.DimensaoDaBusca == "fornecedor" && repo.AcessosDaBusca is { TodosFornecedores: true },
        "a busca recebe o termo aparado e os acessos lidos");

    var chaves = RentabilidadeQueries.DimensoesComBusca.ToHashSet();
    Afirmar(chaves.SetEquals(RentabilidadeService.DimensoesComBusca), "as lupas do serviço e as consultas são as mesmas dimensões",
        string.Join(",", chaves.Order()));
    Afirmar(chaves.All(c => CatalogoDeDimensoes.Por(c) is { Filtro: TipoDeFiltro.Codigos }), "todas são dimensões do catálogo com filtro de códigos");
    foreach (var d in chaves.Order())
    {
        foreach (var restrita in new[] { false, true })
        {
            var q = RentabilidadeQueries.Busca(d, restrita);
            if (q is null)
            {
                Afirmar(restrita && RentabilidadeQueries.RestricaoDe(d) == RestricaoDaBusca.Nenhuma, $"{d}: sem consulta restrita, porque não tem restrição");
                continue;
            }
            var binds = System.Text.RegularExpressions.Regex.Matches(q, @":[a-z0-9]+").Select(m => m.Value).ToList();
            var esperados = restrita ? new[] { ":restricao", ":termo1", ":termo2", ":termo3" } : [":termo1", ":termo2", ":termo3"];
            Afirmar(binds.SequenceEqual(esperados) && q.Contains("ROWNUM <= 50") && q.Contains("AS CODIGO") && q.Contains("AS NOME"),
                $"{d}{(restrita ? " restrita" : "")}: binds na ordem, 50 linhas", string.Join(" ", binds));
        }
    }
    Afirmar(RentabilidadeQueries.Busca("fornecedor", true)?.Contains("CODTABELA = 3") == true && RentabilidadeQueries.Busca("fornecprinc", true)?.Contains("CODTABELA = 3") == true,
        "sem o 10: fornecedor e fornecedor principal só os do PCLIB 3");
    Afirmar(RentabilidadeQueries.Busca("comprador", true) is not null && RentabilidadeQueries.Busca("rca", true) is not null && RentabilidadeQueries.Busca("cliente", true) is null,
        "sem o 21 restringe o comprador; sem o 22, o RCA; o resto não tem restrição");
    var restrito = AcessosDaRentabilidade.De(RepositorioFalso.Com(15, 17, 20), 144, 3381, ["197"], ["9999"], ["7"]);
    Afirmar(RentabilidadeRepository.ValorDaRestricao(RestricaoDaBusca.Fornecedores, restrito) == 144
        && RentabilidadeRepository.ValorDaRestricao(RestricaoDaBusca.Compradores, restrito) == 144
        && RentabilidadeRepository.ValorDaRestricao(RestricaoDaBusca.Rcas, restrito) == 3381
        && RentabilidadeRepository.ValorDaRestricao(RestricaoDaBusca.Nenhuma, restrito) is null,
        "sem 10/21/22: o :restricao é a matrícula (PCLIB 3 e comprador) e o codusur (RCA)");
    Afirmar(new[] { RestricaoDaBusca.Fornecedores, RestricaoDaBusca.Compradores, RestricaoDaBusca.Rcas }
            .All(r => RentabilidadeRepository.ValorDaRestricao(r, AcessosDaRentabilidade.Total) is null),
        "com os acessos, a lupa é a livre");
    Afirmar(RentabilidadeQueries.Busca("fornecedor", false)?.Contains("NVL(REVENDA,'X') <> 'T'") == true && RentabilidadeQueries.Busca("produto", false)?.Contains("NVL(OBS2,'X') <> 'FL'") == true,
        "os filtros da lupa da 9815 (monitor R45 e R46)");
}

// ── N. Sessão e módulo ─────────────────────────────────────────────────────────────────────
Console.WriteLine("N — a sessão vem do token e o módulo se registra");
{
    var token = new ClaimsPrincipal(new ClaimsIdentity([
        new Claim(GeradorDeToken.ClaimMatricula, "144"), new Claim(GeradorDeToken.ClaimFilial, "7"),
        new Claim(GeradorDeToken.ClaimFilial, " 12 "), new Claim(GeradorDeToken.ClaimFilial, "7")], "teste"));
    var lida = SessaoDaRentabilidade.De(token);
    Afirmar(lida is { Matricula: 144 } && lida.Filiais.SequenceEqual(["7", "12"]), "matrícula e filiais (sem repetição, aparadas) do token");
    Afirmar(SessaoDaRentabilidade.De(new ClaimsPrincipal(new ClaimsIdentity())) is null, "sem matrícula: null");

    var config = new ConfigurationBuilder().Build();
    var services = new ServiceCollection();
    services.AddLogging();
    services.AddSingleton<IConfiguration>(config);
    services.AddPersistencia(config);
    services.AddModulosDeRotina(config);
    Exception? erroDeDi = null;
    try
    {
        using var provedor = services.BuildServiceProvider(new ServiceProviderOptions { ValidateOnBuild = true, ValidateScopes = true });
        using var escopo = provedor.CreateScope();
        var servico = escopo.ServiceProvider.GetRequiredService<RentabilidadeService>();
        Afirmar(servico.Intervalo == TimeSpan.FromSeconds(15), "o serviço sai da DI com o batimento de 15 s");
        Afirmar(escopo.ServiceProvider.GetRequiredService<IRentabilidadeRepository>() is RentabilidadeRepository, "o repositório é o do Oracle");
        Afirmar(provedor.GetRequiredService<TimeProvider>() == TimeProvider.System, "o relógio é o do sistema");
        Afirmar(provedor.GetRequiredService<IReadOnlyList<Epoca.Kpi.Api.Application.Common.IModuleInstaller>>().Any(m => m is RentabilidadeModule { Nome: "Rentabilidade" }),
            "o módulo é descoberto por reflexão");
    }
    catch (Exception e) { erroDeDi = e; }
    Afirmar(erroDeDi is null, "a DI valida no build (ValidateOnBuild) e resolve o serviço", erroDeDi?.Message ?? "");
}

// ── O. Tempo limite do ODP.NET ─────────────────────────────────────────────────────────────
Console.WriteLine("O — ORA-01013 que ninguém pediu é tempo limite, em série e em paralelo");
{
    // O repositório é o de verdade, com uma conexão falsa: quem converte o erro do driver é ele.
    static RentabilidadeRepository Driver(Func<CancellationToken, Task<DbDataReader>> executar) => new(new FabricaFalsa(executar));
    static Func<CancellationToken, Task<DbDataReader>> Falha(int ora) => async _ => { await Task.Delay(30); throw ErroDoOracle(ora); };
    // A outra consulta, cancelada pela que falhou: o ODP.NET avisa o cancelamento com o mesmo ORA-01013.
    static async Task<DbDataReader> AteCancelar(CancellationToken ct)
    {
        try { await Task.Delay(Timeout.Infinite, ct); } catch (OperationCanceledException) { }
        throw ErroDoOracle(1013);
    }

    foreach (var paralelo in new[] { false, true })
    {
        var modo = paralelo ? "em paralelo" : "em série";
        foreach (var onde in new[] { "%Desp", "apuração" })
        {
            async Task<(string Mensagem, LogFalso Log, Exception? Erro)> Rodar(int ora)
            {
                var repo = onde == "%Desp"
                    ? new RepositorioFalso { DriverDoPercentual = Driver(Falha(ora)), DriverDaApuracao = Driver(AteCancelar) }
                    : new RepositorioFalso { DriverDoPercentual = paralelo ? Driver(AteCancelar) : null, DriverDaApuracao = Driver(Falha(ora)) };
                var (s, _, log) = Montar(repo, intervaloMs: 20_000, paralelo: paralelo);
                var (pacotes, erro) = await Coletar(s.ApurarAsync(Pedido(), sessao));
                return (Mensagem(pacotes) ?? "", log, erro);
            }
            var estouro = await Rodar(1013);
            Afirmar(estouro.Erro is null && estouro.Mensagem.Contains("tempo limite") && estouro.Mensagem.Contains("Reduza o período"), $"{modo}, 1013 no {onde}: tempo limite", estouro.Mensagem);
            Afirmar(estouro.Log.Entradas is [{ Nivel: LogLevel.Warning }] && estouro.Log.Entradas[0].Excecao?.InnerException is OracleException { Number: 1013 },
                $"{modo}, 1013 no {onde}: um aviso no log, com o erro do driver dentro");
            var queda = await Rodar(3113);
            Afirmar(!queda.Mensagem.Contains("tempo limite") && queda.Mensagem.Contains("Tente de novo"), $"{modo}, queda de conexão (3113) no {onde}: não é tempo limite", queda.Mensagem);
            // Em paralelo, a consulta cancelada pela outra também devolve 1013: a causa que sobe é a original.
            var original = await Rodar(942);
            Afirmar(!original.Mensagem.Contains("tempo limite") && original.Log.Entradas is [{ Nivel: LogLevel.Error, Excecao: OracleException { Number: 942 } }],
                $"{modo}, 942 no {onde}: a causa é o 942, não o 1013 da outra", original.Mensagem);
        }

        // Cancelado pela pessoa, o mesmo 1013 é cancelamento.
        var (sc, _, logc) = Montar(new RepositorioFalso { DriverDaApuracao = Driver(AteCancelar) }, intervaloMs: 50, paralelo: paralelo);
        using var cts = new CancellationTokenSource();
        var (pc, ec) = await Coletar(sc.ApurarAsync(Pedido(), sessao, cts.Token), p => { if (p.Tipo == PacoteDaApuracao.TipoAguarde) cts.Cancel(); });
        Afirmar(ec is OperationCanceledException && !pc.Any(p => p.Tipo is PacoteDaApuracao.TipoResultado or PacoteDaApuracao.TipoFalha) && logc.Entradas.Count == 0,
            $"{modo}, 1013 com o token da pessoa cancelado: cancelamento, sem falha e sem log", ec?.GetType().Name ?? Tipos(pc));
    }
}

// ── P. Limite de linhas ────────────────────────────────────────────────────────────────────
Console.WriteLine("P — o limite de linhas: para de ler, cancela o comando e diz o que fazer");
{
    var tabela = new DataTable();
    tabela.Columns.Add("CODRCA", typeof(decimal));
    for (var i = 1; i <= 5; i++) tabela.Rows.Add((decimal)i);
    List<Coluna> coluna = [new("CODRCA", "CODRCA", TipoDeColuna.Texto, 0, null)];

    async Task<(int Linhas, Exception? Erro, int Cancelamentos, bool Sobrou)> Ler(int limite)
    {
        var cancelamentos = 0;
        using var leitor = tabela.CreateDataReader();
        try
        {
            var linhas = await RentabilidadeRepository.LerLinhasAsync(leitor, coluna, CancellationToken.None, limite, () => cancelamentos++);
            return (linhas.Count, null, cancelamentos, leitor.Read());
        }
        catch (Exception e) { return (0, e, cancelamentos, leitor.Read()); }
    }
    var exato = await Ler(5);
    Afirmar(exato is { Linhas: 5, Erro: null, Cancelamentos: 0 }, "exatamente o limite: passa inteiro");
    var passou = await Ler(3);
    Afirmar(passou.Erro is LimiteDeLinhasException { Limite: 3 }, "uma a mais: LimiteDeLinhasException com o limite", passou.Erro?.GetType().Name ?? $"{passou.Linhas} linhas");
    Afirmar(passou is { Cancelamentos: 1, Sobrou: true }, "o comando é cancelado, e o que faltava nem é lido");
    Afirmar(await Ler(0) is { Linhas: 5, Erro: null }, "0 desliga o limite");

    foreach (var paralelo in new[] { false, true })
    {
        var (s, _, log) = Montar(new RepositorioFalso { ErroNaApuracao = () => new LimiteDeLinhasException(100_000) }, paralelo: paralelo);
        var (p, e) = await Coletar(s.ApurarAsync(Pedido("nf"), sessao));
        var m = Mensagem(p) ?? "";
        Afirmar(e is null && Tipos(p) == "inicio,falha" && m.Contains("100.000 linhas") && m.Contains("menos campos") && m.Contains("período") && m.Contains("filiais"),
            $"{(paralelo ? "em paralelo" : "em série")}: falha com o número e o que fazer", m);
        Afirmar(log.Entradas is [{ Nivel: LogLevel.Warning }], "um aviso no log, não um erro");
    }

    Afirmar(new OpcoesDaRentabilidade().LimiteDeLinhas == 100_000, "o padrão do C# é 100.000");
    static Exception? Validar(int limite)
    {
        try { new OpcoesDaRentabilidade { LimiteDeLinhas = limite }.Validar(); return null; } catch (Exception e) { return e; }
    }
    Afirmar(Validar(0) is null && Validar(100_000) is null, "0 e positivo: válidos");
    Afirmar(Validar(-1) is InvalidOperationException negativo && negativo.Message.Contains("Rentabilidade:LimiteDeLinhas") && negativo.Message.Contains("Rentabilidade__LimiteDeLinhas"),
        "negativo: recusado, dizendo a chave e a variável", Validar(-1)?.Message ?? "passou");
}

Console.WriteLine(falhas == 0 ? "rt12: tudo ok" : $"rt12: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;

static IEnumerable<string> MetricasDoTsv(string cenario)
{
    var arquivo = $"{Cenarios.Pasta}/referencia-oficial/{cenario}/export.tsv";
    if (!File.Exists(arquivo)) throw new FileNotFoundException($"Falta {arquivo}: rode o rt00 antes.");
    var cabecalho = File.ReadLines(arquivo).First().Split('\t');
    // Rank e as duas colunas do RCA ficam de fora; Pr.Unit/Pr.CX são "Preço unit."/"Preço caixa" na web (§10.13).
    return cabecalho.Skip(3).Select(r => r switch { "Pr.Unit" => "Preço unit.", "Pr.CX" => "Preço caixa", _ => r });
}

// O driver só cria a exceção por dentro. O construtor (número, base, procedimento, mensagem, índice) é o do ODP.NET 23.26.
static OracleException ErroDoOracle(int numero) => (OracleException)Activator.CreateInstance(
    typeof(OracleException), BindingFlags.NonPublic | BindingFlags.Instance, null, [numero, "", "", $"ORA-{numero:D5}: erro de teste", 0], null)!;

// ── Falsos ─────────────────────────────────────────────────────────────────────────────────

sealed class RepositorioFalso : IRentabilidadeRepository
{
    public static List<AcessoRentabilidade> Com(params int[] controles) =>
        [.. controles.Select(c => new AcessoRentabilidade { CodControle = c, Acesso = "S" }), new AcessoRentabilidade { CodControle = 99, Acesso = "N" }];

    public List<AcessoRentabilidade> Controles { get; init; } = Com(10, 15, 17, 20, 21, 22, 48);
    public List<string> PcLib3 { get; init; } = ["197"];
    public List<string> PcLib7 { get; init; } = ["9999"];
    public int? CodUsur { get; init; } = 3381;
    public List<string> Exclusivos { get; init; } = [];
    public decimal? Percentual { get; init; } = 33.516m;
    public TimeSpan Atraso { get; init; }
    public Func<Exception>? ErroNaApuracao { get; init; }
    public Func<Exception>? ErroNoPercentual { get; init; }
    public Func<Exception>? ErroAoCancelar { get; init; }
    public bool EsperarCancelamento { get; init; }
    /// <summary>O repositório de verdade, com uma conexão falsa, no lugar da resposta pronta.</summary>
    public RentabilidadeRepository? DriverDoPercentual { get; init; }
    public RentabilidadeRepository? DriverDaApuracao { get; init; }

    public List<string> Chamadas { get; } = [];
    public string? SqlDoPercentual { get; private set; }
    public string? SqlDaApuracao { get; private set; }
    public IReadOnlyList<Coluna>? ColunasRecebidas { get; private set; }
    public IReadOnlyList<string>? FiliaisDoExclusivo { get; private set; }
    public string? DimensaoDaBusca { get; private set; }
    public string? TermoDaBusca { get; private set; }
    public AcessosDaRentabilidade? AcessosDaBusca { get; private set; }
    public bool CancelamentoRecebido { get; private set; }
    public TaskCompletionSource Cancelou { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

    public Task<IReadOnlyList<AcessoRentabilidade>> ObterAcessosAsync(int matricula, CancellationToken ct)
    {
        Chamadas.Add("pccontroi");
        return Task.FromResult<IReadOnlyList<AcessoRentabilidade>>(Controles);
    }

    public Task<IReadOnlyList<string>> ObterLiberadosAsync(int matricula, int codTabela, CancellationToken ct)
    {
        Chamadas.Add($"pclib{codTabela}");
        return Task.FromResult<IReadOnlyList<string>>(codTabela == 3 ? PcLib3 : PcLib7);
    }

    public Task<int?> ObterCodUsurAsync(int matricula, CancellationToken ct)
    {
        Chamadas.Add("pcempr");
        return Task.FromResult(CodUsur);
    }

    public Task<IReadOnlyList<string>> ObterFornecedoresExclusivosAsync(IReadOnlyList<string> filiais, CancellationToken ct)
    {
        Chamadas.Add("exclusivo");
        FiliaisDoExclusivo = filiais;
        return Task.FromResult<IReadOnlyList<string>>(Exclusivos);
    }

    public Task<decimal?> ObterPercentualDespesasAsync(string sql, CancellationToken ct)
    {
        Chamadas.Add("percentual");
        SqlDoPercentual = sql;
        if (DriverDoPercentual is not null) return DriverDoPercentual.ObterPercentualDespesasAsync(sql, ct);
        if (ErroNoPercentual is not null) return Task.FromException<decimal?>(ErroNoPercentual());
        return Task.FromResult(Percentual);
    }

    public async Task<IReadOnlyList<object?[]>> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, CancellationToken ct)
    {
        Chamadas.Add("apurar");
        SqlDaApuracao = sql;
        ColunasRecebidas = colunas;
        if (DriverDaApuracao is not null) return await DriverDaApuracao.ApurarAsync(sql, colunas, ct);
        if (EsperarCancelamento)
        {
            try { await Task.Delay(Timeout.Infinite, ct); }
            catch (OperationCanceledException)
            {
                CancelamentoRecebido = ct.IsCancellationRequested;
                Cancelou.TrySetResult();
                if (ErroAoCancelar is not null) throw ErroAoCancelar();
                throw;
            }
        }
        if (Atraso > TimeSpan.Zero) await Task.Delay(Atraso, ct);
        if (ErroNaApuracao is not null) throw ErroNaApuracao();
        // Duas linhas: texto nas colunas de agrupamento, 10 e 20 nas de número.
        return [.. new[] { 10m, 20m }.Select(n => colunas.Select(c => c.Tipo == TipoDeColuna.Texto ? (object?)"X" : n).ToArray())];
    }

    public Task<IReadOnlyList<ItemDeBusca>> BuscarAsync(string dimensao, string termo, AcessosDaRentabilidade acessos, CancellationToken ct)
    {
        Chamadas.Add("busca");
        (DimensaoDaBusca, TermoDaBusca, AcessosDaBusca) = (dimensao, termo, acessos);
        return Task.FromResult<IReadOnlyList<ItemDeBusca>>([new ItemDeBusca("197", "MONDELEZ BRASIL LTDA")]);
    }
}

/// <summary>Uma conexão que não abre nada: cada comando executa o que o teste mandar.</summary>
sealed class FabricaFalsa(Func<CancellationToken, Task<DbDataReader>> executar) : IOracleConnectionFactory
{
    public Task<IDbConnection> CriarConexaoAsync(CancellationToken cancellationToken = default) => Task.FromResult<IDbConnection>(new ConexaoFalsa(executar));
    public Task<IDbConnection> CriarConexaoAsync(BaseConfigurada baseAlvo, CancellationToken cancellationToken = default) => CriarConexaoAsync(cancellationToken);
}

sealed class ConexaoFalsa(Func<CancellationToken, Task<DbDataReader>> executar) : DbConnection
{
    [AllowNull] public override string ConnectionString { get; set; } = "";
    public override string Database => "";
    public override string DataSource => "";
    public override string ServerVersion => "";
    public override ConnectionState State => ConnectionState.Open;
    public override void ChangeDatabase(string databaseName) { }
    public override void Close() { }
    public override void Open() { }
    protected override DbTransaction BeginDbTransaction(IsolationLevel isolationLevel) => throw new NotSupportedException();
    protected override DbCommand CreateDbCommand() => new ComandoFalso(executar);
}

sealed class ComandoFalso(Func<CancellationToken, Task<DbDataReader>> executar) : DbCommand
{
    [AllowNull] public override string CommandText { get; set; } = "";
    public override int CommandTimeout { get; set; }
    public override CommandType CommandType { get; set; }
    public override bool DesignTimeVisible { get; set; }
    public override UpdateRowSource UpdatedRowSource { get; set; }
    protected override DbConnection? DbConnection { get; set; }
    protected override DbParameterCollection DbParameterCollection => throw new NotSupportedException();
    protected override DbTransaction? DbTransaction { get; set; }
    public override void Cancel() { }
    public override int ExecuteNonQuery() => throw new NotSupportedException();
    public override object? ExecuteScalar() => throw new NotSupportedException();
    public override void Prepare() { }
    protected override DbParameter CreateDbParameter() => throw new NotSupportedException();
    protected override DbDataReader ExecuteDbDataReader(CommandBehavior behavior) => throw new NotSupportedException();
    protected override Task<DbDataReader> ExecuteDbDataReaderAsync(CommandBehavior behavior, CancellationToken cancellationToken) => executar(cancellationToken);
}

sealed class BaseFalsa : IBaseAtual
{
    public BaseConfigurada Base { get; } = new("Epoca", "Época Distribuição", "",
        new RegrasDaBase { SecaoSemCusto = 1601, DepartamentoForaDoEstoque = 16, FornecedoresForaDoEstoque = [3478] });
}

sealed class RelogioFalso(DateTimeOffset agora) : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => agora;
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
