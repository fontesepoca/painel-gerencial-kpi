#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:project _apoio/ApoioDaValidacao.csproj
#:property PublishAot=false
// rt16 — os ganhos de tempo que não mudam número (tarefa 16): o %Desp ao lado da principal, com o %LB−%DE calculado na API, e
// o PARALLEL no ramo de faturamento. Sem banco. Rode da RAIZ com --no-cache e -p:BaseOutputPath="$TEMP/rt16/".
//
// Lê o referencia-oficial/R55/export.tsv (NÃO versionado; gerado pelo rt00): o %LB−%DE que a 9815 calculou, linha a linha.
using System.Diagnostics;
using System.Globalization;
using System.Text.RegularExpressions;
using ApoioDaValidacao;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
using Epoca.Kpi.Api.Configurations;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }

var cenarios = Cenarios.Carregar();
var epoca = new RegrasDaBase { SecaoSemCusto = 1601, DepartamentoForaDoEstoque = 16, FornecedoresForaDoEstoque = [3478] };
var esperadoR01 = Cenarios.ConsultaEsperada("R01");
var sessao = new SessaoDaRentabilidade(9316, ["7", "12", "24", "25", "27", "34", "35", "28"]);
var hoje = new DateOnly(2026, 12, 21);
var total = AcessosDaRentabilidade.Total;
var r01 = PedidoRentabilidade.De(cenarios["R01"]).Valor!;

(RentabilidadeService Servico, RepositorioFalso Repo, LogFalso Log) Montar(
    RepositorioFalso? repo = null, bool paralelo = false, int limiar = 0, int grau = 4)
{
    repo ??= new RepositorioFalso();
    var log = new LogFalso();
    var servico = new RentabilidadeService(repo, new BaseFalsa(), new RelogioFalso(), log,
        new OpcoesDaRentabilidade { PercentualEmParalelo = paralelo, MesesParaParalelizar = limiar },
        new OpcoesDeParalelismo { GrauDeParalelismo = grau })
    {
        Intervalo = TimeSpan.FromSeconds(30),
    };
    return (servico, repo, log);
}

async Task<PacoteDaApuracao> Apurar(RentabilidadeService s, ApuracaoRentabilidadeDto dto)
{
    PacoteDaApuracao? ultimo = null;
    await foreach (var p in s.ApurarAsync(dto, sessao)) ultimo = p;
    return ultimo!;
}

static ResultadoRentabilidadeDto? Resultado(PacoteDaApuracao p) => p.Dados as ResultadoRentabilidadeDto;
static string Mensagem(PacoteDaApuracao p) => (p.Dados as FalhaDaApuracao)?.Mensagem ?? "";
static int Coluna(ResultadoRentabilidadeDto r, string chave) => r.Colunas.ToList().FindIndex(c => c.Chave == chave);
// Célula a célula, fora o LB_DE (que no sequencial vem do banco). Cada coluna do falso tem um valor próprio, então uma troca aparece.
static bool MesmasCelulas(ResultadoRentabilidadeDto a, ResultadoRentabilidadeDto b)
{
    var de = Coluna(a, "LB_DE");
    return a.Linhas.Count == b.Linhas.Count
        && a.Linhas.Zip(b.Linhas).All(par => par.First.Where((_, i) => i != de).SequenceEqual(par.Second.Where((_, i) => i != de)));
}
static int Hints(string? sql) => Regex.Matches(sql ?? "", @"/\*\+ PARALLEL\(").Count; // comentários de hint, não tabelas
// O hint preso às tabelas, como a rt16b e a rt16c o mediram (c_tabelas), escrito aqui à parte do código.
static string HintPorTabela(int grau) => "/*+ " + string.Join(" ",
    ("NFS RCA GA PL CLI MV MVC PROD PF FORN COMPR CLIPRINC CID PCA REG ROTA DEP SEC CAT SUBCAT " +
     "RAMO EMIT CAR MOT PED FORNECPRINC DIST GER COB CATCLI").Split(' ').Select(a => $"PARALLEL({a} {grau})")) + " */";

// ── A. A conta fora do SQL ─────────────────────────────────────────────────────────────────
Console.WriteLine("A — LbMenosDespesas contra o %LB−%DE do R55");
{
    var arquivo = $"{Cenarios.Pasta}/referencia-oficial/R55/export.tsv";
    if (!File.Exists(arquivo)) { Console.WriteLine($"FALHA: faltou {arquivo} — rode o rt00 antes."); return 1; }
    var linhas = File.ReadAllLines(arquivo).Select(l => l.Split('\t')).ToList();
    var cab = linhas[0];
    int rl = Array.IndexOf(cab, "Receita Líq."), lb = Array.IndexOf(cab, "% LB"), lbde = Array.IndexOf(cab, "%LB-%DE");
    var pct = Cenarios.PercentualDeDespesas(Cenarios.ConsultaEsperada("R55"));
    Afirmar(pct == 33.516m, "o %Desp do R55 é 33,516", $"({pct})");
    static decimal Num(string s) => decimal.Parse(s, NumberStyles.Float, CultureInfo.InvariantCulture);
    var dados = linhas.Skip(1).Take(linhas.Count - 2).ToList(); // sem o cabeçalho e o rodapé
    Afirmar(dados.Count == 5508, "5.508 linhas", $"({dados.Count})");
    var diferentes = dados.Count(c => Math.Abs(LbMenosDespesas.Calcular(Num(c[rl]), Num(c[lb]), pct) - Num(c[lbde])) > 0.0005m);
    Afirmar(diferentes == 0, "todas iguais à coluna da planilha (±0,0005)", $"({diferentes} diferentes)");
    var semReceita = dados.Where(c => Num(c[rl]) <= 0).ToList();
    Afirmar(semReceita.Count > 0 && semReceita.All(c => LbMenosDespesas.Calcular(Num(c[rl]), Num(c[lb]), pct) == 0m),
        "as linhas com RL ≤ 0 dão 0", $"({semReceita.Count} linhas)");
    Afirmar(LbMenosDespesas.Calcular(0m, 50m, 10m) == 0m && LbMenosDespesas.Calcular(0.01m, 50m, 10m) == 40m, "RL 0 dá 0; RL positiva faz a conta");
    Afirmar(LbMenosDespesas.Calcular(1m, 40m, 33.5165m) == 6.483m && LbMenosDespesas.Calcular(1m, 40m, 33.51649999m) == 6.484m,
        "o %Desp é arredondado a 3 casas, meio para cima, como no literal");
}

// ── B. A montagem ──────────────────────────────────────────────────────────────────────────
Console.WriteLine("B — a sobrecarga antiga não muda; com o LB_DE na API só ele sai do SQL");
{
    var antiga = MontadorRentabilidade.Montar(r01, total, 33.516m, hoje);
    var (igual, relato) = Golden.Comparar(esperadoR01, epoca.Aplicar(antiga.Sql));
    Afirmar(igual, "Montar(..., 33.516m) continua o golden do R01", relato);
    var nova = MontadorRentabilidade.Montar(r01, total, hoje, new OpcoesDaMontagem(33.516m, LbDeNaApi: false, Hint: ""));
    Afirmar(nova.Sql == antiga.Sql && nova.Colunas.SequenceEqual(antiga.Colunas), "e é a mesma coisa que as opções desligadas");

    var naApi = MontadorRentabilidade.Montar(r01, total, hoje, new OpcoesDaMontagem(null, LbDeNaApi: true, Hint: ""));
    Afirmar(!naApi.Sql.Contains("LB_DE"), "LbDeNaApi: LB_DE não aparece no SQL");
    Afirmar(naApi.Colunas.Any(c => c.Chave == "LB_DE") && naApi.Colunas.SequenceEqual(antiga.Colunas), "mas continua nas Colunas");
    // O golden sem a linha do LB_DE e sem a vírgula que a ligava à lista do SELECT.
    var semLbDe = Regex.Replace(esperadoR01, @"QDECX,\s+Case when RECEITA_LIQUIDA <= 0 then 0 else \(PERC_LB - 33\.516\) end as LB_DE", "QDECX");
    var (resto, relato2) = Golden.Comparar(semLbDe, epoca.Aplicar(naApi.Sql));
    Afirmar(semLbDe != esperadoR01 && resto, "e o resto do SQL é o golden do R01", relato2);

    var semAcesso = total with { VeDespesas = false };
    Afirmar(MontadorRentabilidade.Montar(r01, semAcesso, hoje, new OpcoesDaMontagem(null, LbDeNaApi: true, Hint: "")).Sql
        == MontadorRentabilidade.Montar(r01, semAcesso, null, hoje).Sql, "sem o acesso 17 o SQL fica como hoje (0 as LB_DE)");
}

// ── C. Hint ────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("C — o hint no ramo de faturamento, com o limiar de meses da Rentabilidade");
{
    Afirmar(new OpcoesDaRentabilidade() is { PercentualEmParalelo: false, MesesParaParalelizar: 0 }, "os padrões não ligam nada");

    async Task<string?> Sql(ApuracaoRentabilidadeDto dto, int limiar, int grau = 4)
    {
        var (s, repo, _) = Montar(limiar: limiar, grau: grau);
        var p = await Apurar(s, dto);
        if (p.Tipo != PacoteDaApuracao.TipoResultado) Afirmar(false, "apurou", Mensagem(p));
        return repo.SqlDaApuracao;
    }

    var r58 = cenarios["R58"];
    var com = await Sql(r58, limiar: 3);
    var sem = await Sql(r58, limiar: 0);
    var hint = HintPorTabela(4);
    Afirmar(Hints(com) == 1 && com!.Contains(hint), "3 meses, limiar 3: um hint, preso às 30 tabelas do faturamento",
        Regex.Match(com!, @"/\*\+.{0,60}").Value);
    Afirmar(com!.Contains($"SELECT {hint} NFS.CODFILIAL,"), "no SELECT do ramo de faturamento");
    Afirmar(com!.Replace(hint + " ", "") == sem, "e é a única diferença no SQL");
    var antesDoHint = com![..Math.Max(0, com!.IndexOf("/*+", StringComparison.Ordinal))];
    Afirmar(antesDoHint.Contains("PCNFENT") && !antesDoHint.Contains("PARALLEL"), "o ramo de devolução sai sem hint");
    foreach (var (grau, escrito) in new[] { (2, 2), (99, 16) })
    {
        var outro = await Sql(r58, limiar: 3, grau: grau);
        Afirmar(outro!.Replace(HintPorTabela(escrito) + " ", "") == sem, $"grau {grau}: {escrito} em todas as tabelas");
    }
    Afirmar(new OpcoesDeParalelismo().HintPara(1) == "/*+ PARALLEL(4) */" && new OpcoesDeParalelismo().HintPara(3) == "/*+ PARALLEL(4) */",
        "o HintPara(meses), o da DRE, não mudou");

    // Uma tabela que falte no hint fica serial em silêncio: os apelidos são conferidos contra o FROM do SQL montado.
    var (conferidos, comProblema) = (0, new List<string>());
    foreach (var (chave, dto) in cenarios.Where(c => c.Value.TipoAnalise is "faturamento" or "resultado"))
    {
        var (s, repo, _) = Montar(limiar: 1);
        var p = await Apurar(s, dto);
        if (p.Tipo != PacoteDaApuracao.TipoResultado) { comProblema.Add($"{chave}: {Mensagem(p)}"); continue; }
        conferidos++;
        var sql = repo.SqlDaApuracao!;
        var from = Regex.Match(sql, @"\bFROM\s+(PCNFSAID\s.*?)\bWHERE\b", RegexOptions.Singleline | RegexOptions.IgnoreCase);
        var noFrom = from.Groups[1].Value.Split(',').Select(x => x.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)[^1].ToUpperInvariant()).ToList();
        var noHint = Regex.Matches(sql, @"PARALLEL\(([A-Z_0-9]+) \d+\)").Select(m => m.Groups[1].Value).ToList();
        if (!from.Success || Hints(sql) != 1 || !noHint.SequenceEqual(noFrom))
            comProblema.Add($"{chave}: FROM [{string.Join(" ", noFrom)}] hint [{string.Join(" ", noHint)}]");
        if (Regex.IsMatch(sql, @"PARALLEL\s*\(\s*\d+\s*\)")) comProblema.Add($"{chave}: PARALLEL sem tabela");
    }
    Afirmar(conferidos >= 40 && comProblema.Count == 0, "em todos os cenários de faturamento e resultado, o hint tem os apelidos do FROM, sem PARALLEL sem tabela",
        $"({conferidos} cenários) {string.Join(" | ", comProblema.Take(3))}");
    Afirmar(Hints(sem) == 0, "limiar 0: nenhum");
    Afirmar(Hints(await Sql(r58, limiar: -1)) == 0, "limiar negativo: nenhum");
    Afirmar(Hints(await Sql(r58, limiar: 2, grau: 1)) == 0, "grau 1: nenhum");
    Afirmar(Hints(await Sql(cenarios["R01"], limiar: 2)) == 0, "1 mês, limiar 2: nenhum");
    Afirmar(Hints(await Sql(cenarios["R01"], limiar: 1)) == 1, "1 mês, limiar 1: um");
    var viraOAno = cenarios["R01"] with { Inicio = new DateOnly(2025, 12, 31), Fim = new DateOnly(2026, 1, 1) };
    Afirmar(Hints(await Sql(viraOAno, limiar: 2)) == 1, "31/12 a 01/01 toca 2 meses: um");
    Afirmar(Hints(await Sql(viraOAno, limiar: 3)) == 0, "e não 3: nenhum");
    Afirmar(Hints(await Sql(r58 with { TipoAnalise = "resultado" }, limiar: 2)) == 1, "RESULTADO também passa pelo faturamento");
    Afirmar(Hints(await Sql(r58 with { TipoAnalise = "venda" }, limiar: 2)) == 0, "VENDA não tem o ramo de faturamento: nenhum");

    var (padrao, repoPadrao, _) = Montar(new RepositorioFalso { Percentual = Cenarios.PercentualDeDespesas(esperadoR01) });
    await Apurar(padrao, cenarios["R01"]);
    var (igual, relato) = Golden.Comparar(esperadoR01, repoPadrao.SqlDaApuracao ?? "");
    Afirmar(igual, "com os padrões e o grau 4 da seção Oracle, o SQL é o do R01", relato);
    Afirmar(repoPadrao.Eventos.SequenceEqual(["inicio percentual", "fim percentual", "inicio apurar", "fim apurar"]),
        "e a sequência é a de hoje: o %Desp termina antes da principal", string.Join(" | ", repoPadrao.Eventos));
}

// ── D. Em paralelo ─────────────────────────────────────────────────────────────────────────
Console.WriteLine("D — PercentualEmParalelo: as duas ao mesmo tempo, o %LB−%DE calculado na API");
{
    var dto = cenarios["R01"];
    var (aquece, _, _) = Montar(paralelo: true);
    await Apurar(aquece, dto);

    var repo = new RepositorioFalso { AtrasoDoPercentual = TimeSpan.FromSeconds(1), AtrasoDaApuracao = TimeSpan.FromSeconds(1) };
    var (s, _, _) = Montar(repo, paralelo: true);
    var relogio = Stopwatch.StartNew();
    var p = await Apurar(s, dto);
    relogio.Stop();
    Afirmar(p.Tipo == PacoteDaApuracao.TipoResultado, "resultado", Mensagem(p));
    // Quem prova a simultaneidade é a ordem dos eventos, abaixo; o tempo é só uma rede, com folga para uma máquina carregada.
    Afirmar(relogio.ElapsedMilliseconds < 1900, "1 s + 1 s em menos de 1,9 s", $"({relogio.ElapsedMilliseconds} ms)");
    Afirmar(repo.Eventos.Take(2).All(e => e.StartsWith("inicio", StringComparison.Ordinal)), "as duas começam antes de qualquer uma terminar",
        string.Join(" | ", repo.Eventos));
    Afirmar(!repo.SqlDaApuracao!.Contains("LB_DE"), "o SQL não leva o LB_DE");
    Afirmar(!repo.ColunasRecebidas!.Any(c => c.Chave == "LB_DE"), "e o repositório não é pedido a lê-lo");

    var r = Resultado(p)!;
    var (s0, _, _) = Montar();
    var hojeR = Resultado(await Apurar(s0, dto))!;
    Afirmar(r.Colunas.SequenceEqual(hojeR.Colunas), "as colunas do resultado são as de hoje, na mesma ordem");
    Afirmar(r.PercentualDespesas == 33.516m, "o percentualDespesas vai no pacote");
    int iRl = Coluna(r, "RECEITA_LIQUIDA"), iLb = Coluna(r, "PERC_LB"), iDe = Coluna(r, "LB_DE");
    Afirmar(r.Linhas.Count == 2 && r.Linhas.All(l => l.Length == r.Colunas.Count
            && (decimal)l[iDe]! == LbMenosDespesas.Calcular((decimal)l[iRl]!, (decimal)l[iLb]!, 33.516m)),
        "o LB_DE das linhas é o do LbMenosDespesas", string.Join(" / ", r.Linhas.Select(l => l[iDe])));
    Afirmar(r.Linhas[0][iDe] is 6.484m && r.Linhas[1][iDe] is 0m, "40 − 33,516 = 6,484; RL negativa = 0");
    Afirmar(MesmasCelulas(r, hojeR), "as outras células são as do caminho sequencial, coluna a coluna");
    Afirmar(r.Rodape.Count == r.Colunas.Count && r.Rodape[iDe] is null, "o rodapé não soma o LB_DE");

    var (sn, _, _) = Montar(new RepositorioFalso { Percentual = null }, paralelo: true);
    var rn = Resultado(await Apurar(sn, dto))!;
    Afirmar(rn.PercentualDespesas == 0m && rn.Linhas[0][Coluna(rn, "LB_DE")] is 40m, "%Desp NULL vale 0");

    // Sem o acesso 15 o %LB não sai, mas a conta do %LB−%DE precisa dele.
    var (s15, repo15, _) = Montar(new RepositorioFalso { Controles = RepositorioFalso.Com(10, 17, 20, 21, 22, 48) }, paralelo: true);
    var r15 = Resultado(await Apurar(s15, dto))!;
    Afirmar(!r15.Colunas.Any(c => c.Chave is "PERC_LB" or "LB" or "CMV") && r15.Linhas.All(l => l.Length == r15.Colunas.Count),
        "sem o 15: nenhuma coluna de custo no resultado", string.Join(",", r15.Colunas.Select(c => c.Chave)));
    Afirmar(r15.Linhas[0][Coluna(r15, "LB_DE")] is 6.484m && repo15.ColunasRecebidas!.Any(c => c.Chave == "PERC_LB"),
        "e o %LB−%DE sai calculado", $"({r15.Linhas[0][Coluna(r15, "LB_DE")]})");
    var (s15h, _, _) = Montar(new RepositorioFalso { Controles = RepositorioFalso.Com(10, 17, 20, 21, 22, 48) });
    var hoje15 = Resultado(await Apurar(s15h, dto))!;
    Afirmar(r15.Colunas.SequenceEqual(hoje15.Colunas) && MesmasCelulas(r15, hoje15), "sem o 15, as células são as do caminho sequencial, coluna a coluna");
    // O que foi lido só para a conta não pode sair em célula nenhuma: é o sigilo do custo.
    var aMais = repo15.ColunasRecebidas!.Where(c => !r15.Colunas.Any(v => v.Chave == c.Chave)).ToList();
    var sigilosos = repo15.LinhasLidas!.SelectMany(l => aMais.Select(c => l[repo15.ColunasRecebidas!.ToList().IndexOf(c)])).ToList();
    Afirmar(aMais.Select(c => c.Chave).SequenceEqual(["PERC_LB"]) && sigilosos.SequenceEqual(new object?[] { 40m, 41m })
        && !r15.Linhas.SelectMany(l => l).Any(sigilosos.Contains), "o %LB lido a mais não aparece no resultado",
        string.Join(",", aMais.Select(c => c.Chave)));

    var sem17 = RepositorioFalso.Com(10, 15, 20, 21, 22, 48);
    var (lig, repoLig, _) = Montar(new RepositorioFalso { Controles = sem17 }, paralelo: true);
    var (des, repoDes, _) = Montar(new RepositorioFalso { Controles = sem17 });
    var pl = Resultado(await Apurar(lig, dto))!;
    await Apurar(des, dto);
    Afirmar(!repoLig.Eventos.Contains("inicio percentual") && repoLig.SqlDaApuracao == repoDes.SqlDaApuracao
        && pl.PercentualDespesas is null && !pl.Colunas.Any(c => c.Chave == "LB_DE"), "sem o acesso 17, a chave ligada não muda nada");
}

// ── E. Falhas ──────────────────────────────────────────────────────────────────────────────
Console.WriteLine("E — a falha de uma cancela a outra, e a mensagem é a da falha original");
{
    var baseQueCaiu = new BaseConfigurada("Epoca", "Época Distribuição", "", new RegrasDaBase());
    var casos = new (string Nome, Func<Exception> Erro, string Trecho)[]
    {
        ("erro do Oracle", () => new InvalidOperationException("ORA-00942: a tabela não existe"), "se o erro continuar"),
        ("base fora do ar", () => new BaseIndisponivelException(baseQueCaiu, "ORA-12541", new Exception("sem listener")), "não respondeu"),
        ("tempo limite", () => new OperationCanceledException("tempo esgotado do ODP.NET"), "tempo limite"),
    };
    foreach (var qualFalha in new[] { "percentual", "apurar" })
    {
        var outra = qualFalha == "percentual" ? "apurar" : "percentual";
        foreach (var (nome, erro, trecho) in casos)
        {
            // Quem não falha espera para sempre: só o cancelamento a termina, e ela demora um pouco a parar (ORA-01013).
            var repo = qualFalha == "percentual"
                ? new RepositorioFalso { ErroNoPercentual = erro, AtrasoDoPercentual = TimeSpan.FromMilliseconds(30), AtrasoDaApuracao = Timeout.InfiniteTimeSpan }
                : new RepositorioFalso { ErroNaApuracao = erro, AtrasoDaApuracao = TimeSpan.FromMilliseconds(30), AtrasoDoPercentual = Timeout.InfiniteTimeSpan };
            var (s, _, log) = Montar(repo, paralelo: true);
            var apuracao = Apurar(s, cenarios["R01"]);
            var terminou = await Task.WhenAny(apuracao, Task.Delay(5000)) == apuracao;
            var p = terminou ? await apuracao : PacoteDaApuracao.Falha("(não terminou)");
            Afirmar(p.Tipo == PacoteDaApuracao.TipoFalha && Mensagem(p).Contains(trecho), $"{qualFalha} falha ({nome}): a mensagem dela", Mensagem(p));
            Afirmar(repo.Eventos.Contains($"cancelado {outra}") && repo.Eventos.Contains($"fim {outra}"),
                $"{qualFalha} falha ({nome}): a outra foi cancelada e já terminou", string.Join(" | ", repo.Eventos));
            Afirmar(log.Entradas.Count == 1 && !log.Entradas.Any(e => (e.Texto + e.Excecao).Contains("ORA-01013")),
                $"{qualFalha} falha ({nome}): uma entrada no log, sem o ORA-01013 do nosso cancelamento");
        }
    }
}

// ── F. Cancelamento do usuário ─────────────────────────────────────────────────────────────
Console.WriteLine("F — cancelar cancela as duas");
{
    var repo = new RepositorioFalso { AtrasoDoPercentual = Timeout.InfiniteTimeSpan, AtrasoDaApuracao = Timeout.InfiniteTimeSpan };
    var (s, _, log) = Montar(repo, paralelo: true);
    using var cts = new CancellationTokenSource();
    _ = Task.Run(async () =>
    {
        // Cancela só depois de as duas começarem.
        for (var i = 0; i < 500 && repo.Eventos.Count < 2; i++) await Task.Delay(10);
        cts.Cancel();
    });
    var pacotes = new List<PacoteDaApuracao>();
    Exception? erro = null;
    try { await foreach (var p in s.ApurarAsync(cenarios["R01"], sessao, cts.Token)) pacotes.Add(p); }
    catch (Exception e) { erro = e; }
    for (var i = 0; i < 100 && repo.Eventos.Count(e => e.StartsWith("fim", StringComparison.Ordinal)) < 2; i++) await Task.Delay(20);
    Afirmar(repo.Eventos.Contains("cancelado percentual") && repo.Eventos.Contains("cancelado apurar"), "as duas canceladas", string.Join(" | ", repo.Eventos));
    Afirmar(erro is OperationCanceledException && !pacotes.Any(p => p.Tipo is PacoteDaApuracao.TipoResultado or PacoteDaApuracao.TipoFalha),
        "OperationCanceledException, sem resultado nem falha", erro?.GetType().Name ?? "sem exceção");
    Afirmar(log.Entradas.Count == 0, "e nada no log");
}

// ── G. Configuração e módulo ───────────────────────────────────────────────────────────────
Console.WriteLine("G — a seção Rentabilidade do appsettings chega ao serviço pela DI");
{
    var arquivo = new ConfigurationBuilder().AddJsonFile(Path.GetFullPath("api-new-kpi/appsettings.json")).Build();
    var secao = arquivo.GetSection("Rentabilidade");
    Afirmar(secao["PercentualEmParalelo"] == "True" && secao["MesesParaParalelizar"] == "3", "o appsettings.json liga o %Desp em paralelo e o hint a partir de 3 meses");
    Afirmar(secao["LimiteDeLinhas"] == "100000", "e traz o limite de 100.000 linhas");

    async Task<string> SqlPelaDi(params (string Chave, string Valor)[] valores)
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(valores.ToDictionary(v => v.Chave, v => (string?)v.Valor)).Build();
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddSingleton<IConfiguration>(config);
        services.AddPersistencia(config);
        new RentabilidadeModule().Instalar(services, config);
        var repo = new RepositorioFalso();
        services.AddSingleton<IRentabilidadeRepository>(repo);
        services.AddSingleton<IBaseAtual>(new BaseFalsa());
        using var provedor = services.BuildServiceProvider(new ServiceProviderOptions { ValidateOnBuild = true, ValidateScopes = true });
        using var escopo = provedor.CreateScope();
        await Apurar(escopo.ServiceProvider.GetRequiredService<RentabilidadeService>(), cenarios["R58"]);
        return repo.SqlDaApuracao ?? "";
    }

    var desligado = await SqlPelaDi(("Oracle:GrauDeParalelismo", "4"));
    Afirmar(Hints(desligado) == 0 && desligado.Contains("LB_DE"), "sem a seção, nada se liga");
    var ligado = await SqlPelaDi(("Rentabilidade:PercentualEmParalelo", "true"), ("Rentabilidade:MesesParaParalelizar", "2"), ("Oracle:GrauDeParalelismo", "4"));
    Afirmar(Hints(ligado) == 1 && !ligado.Contains("LB_DE"), "com a seção, o serviço da DI liga as duas coisas");

    static OpcoesDaRentabilidade? OpcoesDoModulo(string? limite)
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(
            limite is null ? [] : new Dictionary<string, string?> { ["Rentabilidade:LimiteDeLinhas"] = limite }).Build();
        var services = new ServiceCollection();
        new RentabilidadeModule().Instalar(services, config);
        return services.Single(d => d.ServiceType == typeof(OpcoesDaRentabilidade)).ImplementationInstance as OpcoesDaRentabilidade;
    }
    Afirmar(OpcoesDoModulo(null)?.LimiteDeLinhas == 100_000 && OpcoesDoModulo("0")?.LimiteDeLinhas == 0 && OpcoesDoModulo("500")?.LimiteDeLinhas == 500,
        "LimiteDeLinhas: 100.000 sem a chave; 0 e 500 como estão na configuração");
    Exception? naSubida = null;
    try { OpcoesDoModulo("-1"); } catch (Exception e) { naSubida = e; }
    Afirmar(naSubida is InvalidOperationException && naSubida.Message.Contains("LimiteDeLinhas"), "negativo: a API não sobe", naSubida?.Message ?? "subiu");
}

Console.WriteLine(falhas == 0 ? "\nrt16: tudo ok" : $"\nrt16: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;

// ── Falsos ─────────────────────────────────────────────────────────────────────────────────

sealed class RepositorioFalso : IRentabilidadeRepository
{
    public static List<AcessoRentabilidade> Com(params int[] controles) =>
        [.. controles.Select(c => new AcessoRentabilidade { CodControle = c, Acesso = "S" })];

    public List<AcessoRentabilidade> Controles { get; init; } = Com(10, 15, 17, 20, 21, 22, 48);
    public decimal? Percentual { get; init; } = 33.516m;
    public TimeSpan AtrasoDoPercentual { get; init; }
    public TimeSpan AtrasoDaApuracao { get; init; }
    public Func<Exception>? ErroNoPercentual { get; init; }
    public Func<Exception>? ErroNaApuracao { get; init; }

    private readonly List<string> _eventos = [];
    public IReadOnlyList<string> Eventos { get { lock (_eventos) return [.. _eventos]; } }
    public string? SqlDaApuracao { get; private set; }
    public IReadOnlyList<Coluna>? ColunasRecebidas { get; private set; }
    public IReadOnlyList<object?[]>? LinhasLidas { get; private set; }

    private static decimal ValorDe(string chave) => 1000m + chave.Aggregate(0L, (soma, letra) => (soma * 131 + letra) % 1_000_000_007);

    private void Evento(string e) { lock (_eventos) _eventos.Add(e); }

    private async Task Rodar(string nome, TimeSpan atraso, Func<Exception>? erro, CancellationToken ct)
    {
        Evento($"inicio {nome}");
        try
        {
            if (atraso != TimeSpan.Zero) await Task.Delay(atraso, ct);
            if (erro is not null) throw erro();
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            Evento($"cancelado {nome}");
            await Task.Delay(50);
            throw new InvalidOperationException("ORA-01013: user requested cancel of current operation");
        }
        finally { Evento($"fim {nome}"); }
    }

    public async Task<decimal?> ObterPercentualDespesasAsync(string sql, CancellationToken ct)
    {
        await Rodar("percentual", AtrasoDoPercentual, ErroNoPercentual, ct);
        return Percentual;
    }

    public async Task<IReadOnlyList<object?[]>> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, CancellationToken ct)
    {
        SqlDaApuracao = sql;
        ColunasRecebidas = colunas;
        await Rodar("apurar", AtrasoDaApuracao, ErroNaApuracao, ct);
        // Duas linhas, a segunda com receita líquida negativa. Cada coluna tem um valor próprio, derivado da chave.
        return LinhasLidas = [.. new[] { 100m, -5m }.Select((rl, linha) => colunas.Select(c => c.Chave switch
        {
            "RECEITA_LIQUIDA" => (object?)rl,
            "PERC_LB" => 40m + linha,
            _ => c.Tipo == TipoDeColuna.Texto ? $"{c.Chave} {linha}" : ValorDe(c.Chave) + linha,
        }).ToArray())];
    }

    public Task<IReadOnlyList<AcessoRentabilidade>> ObterAcessosAsync(int matricula, CancellationToken ct) =>
        Task.FromResult<IReadOnlyList<AcessoRentabilidade>>(Controles);
    public Task<IReadOnlyList<string>> ObterLiberadosAsync(int matricula, int codTabela, CancellationToken ct) =>
        Task.FromResult<IReadOnlyList<string>>(codTabela == 3 ? ["197"] : ["9999"]);
    public Task<int?> ObterCodUsurAsync(int matricula, CancellationToken ct) => Task.FromResult<int?>(3381);
    public Task<IReadOnlyList<string>> ObterFornecedoresExclusivosAsync(IReadOnlyList<string> filiais, CancellationToken ct) =>
        Task.FromResult<IReadOnlyList<string>>([]);
    public Task<IReadOnlyList<ItemDeBusca>> BuscarAsync(string dimensao, string termo, AcessosDaRentabilidade acessos, CancellationToken ct) =>
        Task.FromResult<IReadOnlyList<ItemDeBusca>>([]);
}

sealed class BaseFalsa : IBaseAtual
{
    public BaseConfigurada Base { get; } = new("Epoca", "Época Distribuição", "",
        new RegrasDaBase { SecaoSemCusto = 1601, DepartamentoForaDoEstoque = 16, FornecedoresForaDoEstoque = [3478] });
}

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
