#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// sp22 — as alíquotas RTC na API, sem rede (27/11/2026).
// Regras de docs/superpowers/specs/2026-11-27-simulador-calculadora-rtc-design.md (seção "2. Nossa
// API"), sem banco e sem a calculadora: o repositório, a calculadora e o relógio são falsos.
//
// As respostas falsas seguem os campos registrados em docs/rotinas/simulador-preco/CALCULADORA_RTC.md
// (Testes 1, 3 e 6): estadoItem, erros[].code/title/pointer/detail, gCBS/gIBSUF/gIBSMun com
// pCBS/pIBSUF/pIBSMun, gRed.pRedAliq/pAliqEfet e memoriaCalculo. O ANINHAMENTO não foi registrado
// (o CALCULADORA_RTC.md tem os nomes dos campos, não o JSON inteiro): aqui ele segue o leiaute da
// NF-e da reforma (objetos[].nObj → tribCalc.IBSCBS.gIBSCBS.{gIBSUF,gIBSMun,gCBS}). O serviço
// procura gCBS/gIBSUF/gIBSMun pelo NOME dentro do item, e não pelo caminho, justamente para não
// depender desse aninhamento.
//
// Rode da RAIZ do repositório:
//   dotnet run docs/rotinas/simulador-preco/validacao/sp22_aliquotas_rtc_na_api.cs -p:BaseOutputPath="$TEMP/sp22/"

using System.Text.Json;
using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.SimuladorPreco;
using Epoca.Kpi.Api.Application.Features.SimuladorPreco.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

var falhas = 0;
void Conferir(string afirmacao, bool condicao)
{
    Console.WriteLine($"  {(condicao ? "ok   " : "FALHA")} {afirmacao}");
    if (!condicao) falhas++;
}

const string Indisponivel = "Calculadora da Receita indisponível; preço novo não calculado.";

// Hoje, 27/11/2026, às 10:00 em Brasília.
var hoje = new DateTimeOffset(2026, 11, 27, 13, 0, 0, TimeSpan.Zero);

(AliquotasRtcService Servico, RepositorioFalso Repo, CalculadoraFalsa Calc) Montar(
    CalculadoraFalsa? calc = null,
    RepositorioFalso? repo = null,
    DateTimeOffset? agora = null)
{
    repo ??= new RepositorioFalso([new MunicipioDaFilial { CodIbge = "3118601", Uf = "MG" }]);
    calc ??= new CalculadoraFalsa();
    var servico = new AliquotasRtcService(
        repo,
        calc,
        new MemoryCache(new MemoryCacheOptions()),
        new BaseFalsa(),
        new RelogioFalso(agora ?? hoje),
        NullLogger<AliquotasRtcService>.Instance);
    return (servico, repo, calc);
}

static CombinacaoRtcDto C(string ncm, string cst, string classe) => new(ncm, cst, classe);
static PedidoAliquotasRtcDto P(string filial, params CombinacaoRtcDto[] combinacoes) => new(filial, combinacoes);

var valida = C("33051000", "000", "000001");
var reducao100 = C("96190000", "200", "200013");
var xampu200003 = C("33051000", "200", "200003");

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("A — filial e quantidade de combinações");
{
    var (s, repo, calc) = Montar();
    foreach (var filial in new[] { "", "   ", "7a", "1-2" })
    {
        var r = await s.ConsultarAsync(P(filial, valida), default);
        Conferir($"filial \"{filial}\" recusada", r.Falha && r.TipoErro == ResultErrorType.Validacao);
    }
    var nula = await s.ConsultarAsync(new PedidoAliquotasRtcDto(null!, [valida]), default);
    Conferir("filial nula recusada", nula.Falha && nula.TipoErro == ResultErrorType.Validacao);

    var zero = await s.ConsultarAsync(P("1"), default);
    Conferir("0 combinações recusado", zero.Falha && zero.TipoErro == ResultErrorType.Validacao);
    var semLista = await s.ConsultarAsync(new PedidoAliquotasRtcDto("1", null!), default);
    Conferir("lista nula recusada", semLista.Falha && semLista.TipoErro == ResultErrorType.Validacao);

    var muitas = Enumerable.Range(0, 101).Select(i => C($"{10000000 + i}", "000", "000001")).ToArray();
    var r101 = await s.ConsultarAsync(P("1", muitas), default);
    Conferir("101 combinações recusado", r101.Falha && r101.TipoErro == ResultErrorType.Validacao);
    Conferir("nada foi ao banco nem à calculadora", repo.Chamadas == 0 && calc.Corpos.Count == 0);

    var r100 = await s.ConsultarAsync(P("1", muitas[..100]), default);
    Conferir("100 combinações passam (o tamanho da página)",
        r100.Sucesso && r100.Valor!.Itens.Count == 100 && AliquotasRtcService.LimiteDeCombinacoes == 100);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("B — combinação fora do formato: erro nosso, sem ir à calculadora");
{
    var (s, _, calc) = Montar();
    var ncm7 = C("3305100", "000", "000001");
    var cst2 = C("33051000", "00", "000001");
    var classe5 = C("33051000", "000", "00001");
    var letra = C("3305100A", "000", "000001");
    var r = await s.ConsultarAsync(P("1", ncm7, valida, cst2, classe5, letra), default);
    Conferir("Ok e disponível", r.Sucesso && r.Valor!.Disponivel);
    var itens = r.Valor!.Itens;
    Conferir("5 itens na resposta", itens.Count == 5);
    foreach (var (combinacao, rotulo) in new[] { (ncm7, "NCM com 7"), (cst2, "CST com 2"), (classe5, "classe com 5"), (letra, "NCM com letra") })
    {
        var item = itens.Single(i => i.Ncm == combinacao.Ncm && i.Cst == combinacao.Cst && i.CClassTrib == combinacao.CClassTrib);
        Conferir($"{rotulo}: INCONSISTENCIA_ENTRADA, erro nosso, sem tributos",
            item.Estado == "INCONSISTENCIA_ENTRADA"
            && item.Erro is { Codigo: AliquotasRtcService.CodigoFormatoInvalido }
            && !string.IsNullOrWhiteSpace(item.Erro.Mensagem)
            && item.Cbs is null && item.IbsUf is null && item.IbsMun is null);
    }
    Conferir("a válida foi calculada", itens.Single(i => i.Cst == "000" && i.Ncm == "33051000" && i.CClassTrib == "000001").Estado == "CALCULADO");
    var enviados = ItensEnviados(calc.Corpos.Single());
    Conferir("a calculadora recebeu só a válida",
        enviados.Count == 1 && enviados[0].GetProperty("ncm").GetString() == "33051000"
        && enviados[0].GetProperty("cst").GetString() == "000");

    var (s2, repo2, calc2) = Montar();
    var soRuins = await s2.ConsultarAsync(P("1", ncm7, cst2), default);
    Conferir("todas fora do formato: Ok, sem chamar a calculadora",
        soRuins.Sucesso && soRuins.Valor!.Disponivel && soRuins.Valor.Itens.Count == 2 && calc2.Corpos.Count == 0);
    Conferir("todas fora do formato: nem o município vai ao banco", repo2.Chamadas == 0);

    // Filial sem município, mas nenhuma combinação no formato: os erros de formato, não o do IBGE.
    var (s3, _, _) = Montar(repo: new RepositorioFalso([]));
    var soRuinsSemIbge = await s3.ConsultarAsync(P("99", ncm7), default);
    Conferir("todas fora do formato numa filial sem IBGE: Ok com os erros de formato",
        soRuinsSemIbge.Sucesso && soRuinsSemIbge.Valor!.Itens.Single().Erro?.Codigo == AliquotasRtcService.CodigoFormatoInvalido);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("C — a mesma combinação 3 vezes: uma pergunta, um item");
{
    var (s, _, calc) = Montar();
    var r = await s.ConsultarAsync(P("1", valida, C(" 33051000 ", "000", "000001"), valida, reducao100), default);
    var enviados = ItensEnviados(calc.Corpos.Single());
    Conferir("o corpo enviado tem 2 itens (as distintas)", enviados.Count == 2);
    Conferir("os números ligam a resposta à combinação: 1 e 2",
        enviados.Select(e => e.GetProperty("numero").GetInt32()).SequenceEqual([1, 2]));
    Conferir("a resposta tem 2 itens, na ordem do pedido",
        r.Sucesso && r.Valor!.Itens.Count == 2
        && r.Valor.Itens[0].CClassTrib == "000001" && r.Valor.Itens[1].CClassTrib == "200013");
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("D — a resposta do Teste 6: um CALCULADO e um INCONSISTENCIA_ENTRADA (REG-011)");
{
    var calc = new CalculadoraFalsa
    {
        PorItem = (pedido, indice) => Combinacao(pedido) == ("33051000", "200", "200003")
            ? ItemInconsistente(Numero(pedido), indice, "REG-011", "NCM não vinculada",
                "NCM de código 33051000 não vinculada à Classificação Tributária de código 200003 (CBS e IBS)")
            : ItemCalculado(Numero(pedido), pCbs: "0.90", pIbsUf: "0.10", pIbsMun: "0.00",
                fundamento: "Tributação integral, LC 214/2025"),
    };
    var (s, _, _) = Montar(calc);
    var r = await s.ConsultarAsync(P("1", valida, xampu200003), default);
    Conferir("Ok e disponível", r.Sucesso && r.Valor!.Disponivel && r.Valor.Mensagem is null);
    var ok = r.Valor!.Itens[0];
    var ruim = r.Valor.Itens[1];
    Conferir("válido: CALCULADO", ok.Estado == "CALCULADO" && ok.Erro is null);
    Conferir("válido: CBS 0,90 · IBS UF 0,10 · IBS Mun 0",
        ok.Cbs?.Aliquota == 0.90m && ok.IbsUf?.Aliquota == 0.10m && ok.IbsMun?.Aliquota == 0m);
    Conferir("válido: o fundamento é a memoriaCalculo", ok.Fundamento == "Tributação integral, LC 214/2025");
    Conferir("inválido: INCONSISTENCIA_ENTRADA com REG-011 e o detail da Receita",
        ruim.Estado == "INCONSISTENCIA_ENTRADA" && ruim.Erro?.Codigo == "REG-011"
        && ruim.Erro.Mensagem.Contains("200003"));
    Conferir("inválido: sem tributos", ruim.Cbs is null && ruim.IbsUf is null && ruim.IbsMun is null);
    Conferir("inválido: devolve a combinação pedida",
        ruim.Ncm == "33051000" && ruim.Cst == "200" && ruim.CClassTrib == "200003");
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("E — a redução de cada tributo");
{
    // Variante 1: gRed com pRedAliq "60.00" na CBS e no IBS UF; IBS Mun "0.00" sem gRed.
    var calc = new CalculadoraFalsa
    {
        PorItem = (pedido, _) => ItemCalculado(Numero(pedido), pCbs: "0.90", pIbsUf: "0.10", pIbsMun: "0.00",
            gRed: """{ "pRedAliq": "60.00", "pAliqEfet": "0.36" }""", gRedIbsUf: """{ "pRedAliq": "60.00", "pAliqEfet": "0.04" }"""),
    };
    var (s, _, _) = Montar(calc);
    var r = await s.ConsultarAsync(P("1", C("30049099", "200", "200034")), default);
    var item = r.Valor!.Itens.Single();
    Conferir("gRed.pRedAliq \"60.00\" → Reducao 60 (CBS)", item.Cbs is { Aliquota: 0.90m, Reducao: 60m });
    Conferir("gRed.pRedAliq \"60.00\" → Reducao 60 (IBS UF)", item.IbsUf is { Aliquota: 0.10m, Reducao: 60m });
    // Exceção do IBS municipal (spec, 27/11/2026): sem gRed próprio, vale a redução do IBS UF.
    Conferir("IBS Mun \"0.00\" sem gRed próprio → a redução do IBS UF (60)", item.IbsMun is { Aliquota: 0m, Reducao: 60m });

    // Variante 2: sem gRed e alíquota > 0 → 0.
    var (s2, _, _) = Montar();
    var r2 = await s2.ConsultarAsync(P("1", valida), default);
    var item2 = r2.Valor!.Itens.Single();
    Conferir("sem gRed e alíquota > 0 → Reducao 0", item2.Cbs is { Aliquota: 0.90m, Reducao: 0m } && item2.IbsUf is { Reducao: 0m });
    Conferir("item normal de 2026: IBS Mun \"0.00\" sem gRed → Reducao 0 (o 0,00 é da lei, não isenção)",
        item2.IbsMun is { Aliquota: 0m, Reducao: 0m });

    // Variante 2b: o gIBSMun com gRed próprio vale o pRedAliq dele.
    var calc2b = new CalculadoraFalsa
    {
        PorItem = (pedido, _) => ItemCalculado(Numero(pedido), pCbs: "0.90", pIbsUf: "0.10", pIbsMun: "0.00",
            gRedIbsMun: """{ "pRedAliq": "30.00", "pAliqEfet": "0.00" }"""),
    };
    var (s2b, _, _) = Montar(calc2b);
    var r2b = await s2b.ConsultarAsync(P("1", valida), default);
    var item2b = r2b.Valor!.Itens.Single();
    Conferir("gIBSMun com gRed próprio → o pRedAliq dele (30), e não o do IBS UF (0)",
        item2b.IbsMun is { Aliquota: 0m, Reducao: 30m } && item2b.IbsUf is { Reducao: 0m });

    // Variante 3: a classe 200013 do Teste 3 (gRed 100, pAliqEfet 0.00) e uma isenção com tudo "0.00".
    var calc3 = new CalculadoraFalsa
    {
        PorItem = (pedido, _) => Combinacao(pedido).Cst == "200"
            ? ItemCalculado(Numero(pedido), pCbs: "0.90", pIbsUf: "0.10", pIbsMun: "0.00",
                gRed: """{ "pRedAliq": "100.00", "pAliqEfet": "0.00" }""", gRedIbsUf: """{ "pRedAliq": "100.00", "pAliqEfet": "0.00" }""",
                fundamento: "Alíquota zero, Art. 147")
            : ItemCalculado(Numero(pedido), pCbs: "0.00", pIbsUf: "0.00", pIbsMun: "0.00"),
    };
    var (s3, _, _) = Montar(calc3);
    var r3 = await s3.ConsultarAsync(P("1", reducao100, C("10063021", "400", "400001")), default);
    var teste3 = r3.Valor!.Itens[0];
    var isencao = r3.Valor.Itens[1];
    Conferir("Teste 3 (200013): CBS 0,90 com redução 100",
        teste3.Cbs is { Aliquota: 0.90m, Reducao: 100m } && teste3.IbsUf is { Aliquota: 0.10m, Reducao: 100m });
    Conferir("Teste 3 (200013): fundamento Art. 147", teste3.Fundamento == "Alíquota zero, Art. 147");
    Conferir("Teste 3 (200013): IBS Mun segue o IBS UF (100)", teste3.IbsMun is { Aliquota: 0m, Reducao: 100m });
    Conferir("isento (CBS e IBS UF \"0.00\"): Reducao 100 nos três tributos",
        isencao.Cbs is { Aliquota: 0m, Reducao: 100m } && isencao.IbsUf is { Aliquota: 0m, Reducao: 100m }
        && isencao.IbsMun is { Aliquota: 0m, Reducao: 100m });

    // TODO(Teste 7, Task 1 do Gabriel): colar aqui o JSON de resposta do Teste 7 (produto de CST
    // 400 ou 410 do cadastro, em /api/calculadora/observabilidade/regime-geral) e conferir a
    // redução que o serviço devolve. Ele decide se a isenção vem como gRed 100 ou como pCBS
    // "0.00" — a regra acima cobre os dois, mas o caso real ainda não foi visto.
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("F — calculadora fora do ar ou com 5xx: Ok, disponível false, sem exceção");
foreach (var (rotulo, calc) in new (string, CalculadoraFalsa)[]
{
    ("sem resposta (Status nulo)", new CalculadoraFalsa { Fixa = new RespostaDaCalculadora(null, null) }),
    ("503", new CalculadoraFalsa { Fixa = new RespostaDaCalculadora(503, "<html>Service Unavailable</html>") }),
    ("500 com corpo vazio", new CalculadoraFalsa { Fixa = new RespostaDaCalculadora(500, "") }),
    ("200 com corpo que não é JSON", new CalculadoraFalsa { Fixa = new RespostaDaCalculadora(200, "<html>proxy</html>") }),
    ("a calculadora lançou", new CalculadoraFalsa { Lancar = true }),
    // Número que não cabe num decimal, ou escrito com vírgula: a resposta inteira é "indisponível",
    // nunca 500 nem "1,80" lido como 180 e guardado 6 horas.
    ("pCBS \"9999…\" (estoura o decimal)", new CalculadoraFalsa { Fixa = new RespostaDaCalculadora(200, CorpoComPCbs("\"99999999999999999999999999999999\"")) }),
    ("pCBS 1e400 (número JSON)", new CalculadoraFalsa { Fixa = new RespostaDaCalculadora(200, CorpoComPCbs("1e400")) }),
    ("pCBS \"1,80\" (vírgula)", new CalculadoraFalsa { Fixa = new RespostaDaCalculadora(200, CorpoComPCbs("\"1,80\"")) }),
    // 4xx que não é "pedido recusado": a falha é da calculadora (ou do UrlBase), não do pedido.
    ("429", new CalculadoraFalsa { Fixa = new RespostaDaCalculadora(429, """{ "detail": "Muitas requisições" }""") }),
    ("404", new CalculadoraFalsa { Fixa = new RespostaDaCalculadora(404, """{ "detail": "Not Found" }""") }),
    ("408", new CalculadoraFalsa { Fixa = new RespostaDaCalculadora(408, null) }),
})
{
    var (s, _, _) = Montar(calc);
    try
    {
        var r = await s.ConsultarAsync(P("1", valida), default);
        Conferir($"{rotulo}: Ok, Disponivel false e a mensagem combinada",
            r.Sucesso && !r.Valor!.Disponivel && r.Valor.Mensagem == Indisponivel);
    }
    catch (Exception e)
    {
        Conferir($"{rotulo}: sem exceção (lançou {e.GetType().Name})", false);
    }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("G — 422 da chamada inteira (erro global): disponível false com o detail");
{
    const string detalhe = "Município de código 3144805 não pertence à UF de sigla SP";
    var calc = new CalculadoraFalsa
    {
        Fixa = new RespostaDaCalculadora(422,
            $$"""{ "type": "about:blank", "title": "Requisição inválida", "status": 422, "detail": "{{detalhe}}" }"""),
    };
    var (s, _, _) = Montar(calc);
    var r = await s.ConsultarAsync(P("1", valida), default);
    Conferir("Ok com Disponivel false", r.Sucesso && !r.Valor!.Disponivel);
    Conferir("a mensagem traz o detail", r.Valor!.Mensagem is not null && r.Valor.Mensagem.Contains(detalhe));
    await s.ConsultarAsync(P("1", valida), default);
    Conferir("o 422 não fica no cache: a seguinte chama de novo", calc.Corpos.Count == 2);

    const string detalhe400 = "[municipio: não deve ser nulo]";
    var calc400 = new CalculadoraFalsa
    {
        Fixa = new RespostaDaCalculadora(400, $$"""{ "status": 400, "detail": "{{detalhe400}}" }"""),
    };
    var (s400, _, _) = Montar(calc400);
    var r400 = await s400.ConsultarAsync(P("1", valida), default);
    Conferir("400 continua \"recusado\", com o detail",
        r400.Sucesso && !r400.Valor!.Disponivel && r400.Valor.Mensagem is not null
        && r400.Valor.Mensagem.Contains("recusou") && r400.Valor.Mensagem.Contains(detalhe400));
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("H — o cache");
{
    var (s, repo, calc) = Montar();
    var r1 = await s.ConsultarAsync(P("1", valida, reducao100), default);
    var r2 = await s.ConsultarAsync(P("1", valida, reducao100), default);
    Conferir("segunda chamada igual: a calculadora contou 1 chamada", calc.Corpos.Count == 1);
    Conferir("e a resposta é a mesma",
        r2.Sucesso && r2.Valor!.Disponivel && r2.Valor.Itens.Count == 2
        && r2.Valor.Itens[0] == r1.Valor!.Itens[0] && r2.Valor.Itens[1] == r1.Valor.Itens[1]);
    Conferir("o município da filial foi ao banco uma vez só", repo.Chamadas == 1);

    await s.ConsultarAsync(P("1", valida, xampu200003), default);
    Conferir("pedido com uma nova: só a nova vai à calculadora",
        calc.Corpos.Count == 2 && ItensEnviados(calc.Corpos[1]) is [var unico]
        && unico.GetProperty("cClassTrib").GetString() == "200003");

    // Inválidos da calculadora também ficam no cache (D5, item 4).
    var calcRuim = new CalculadoraFalsa
    {
        PorItem = (pedido, indice) => ItemInconsistente(Numero(pedido), indice, "REG-011", "NCM não vinculada", "NCM não vinculada"),
    };
    var (sr, _, _) = Montar(calcRuim);
    await sr.ConsultarAsync(P("1", xampu200003), default);
    var ruim2 = await sr.ConsultarAsync(P("1", xampu200003), default);
    Conferir("o inválido da calculadora também fica no cache",
        calcRuim.Corpos.Count == 1 && ruim2.Valor!.Itens.Single().Erro?.Codigo == "REG-011");

    // Depois de um indisponível, a seguinte chama de novo.
    var calcF = new CalculadoraFalsa { Fixa = new RespostaDaCalculadora(503, null) };
    var (sf, _, _) = Montar(calcF);
    var f1 = await sf.ConsultarAsync(P("1", valida), default);
    calcF.Fixa = null;
    var f2 = await sf.ConsultarAsync(P("1", valida), default);
    Conferir("indisponível não fica no cache: a seguinte chama de novo e calcula",
        !f1.Valor!.Disponivel && calcF.Corpos.Count == 2 && f2.Valor!.Disponivel && f2.Valor.Itens.Single().Estado == "CALCULADO");

    // Outra filial com o mesmo município: o cache da combinação é por município, não por filial.
    var repo2 = new RepositorioFalso([new MunicipioDaFilial { CodIbge = "3118601", Uf = "MG" }]);
    var (s2, _, calc2) = Montar(repo: repo2);
    await s2.ConsultarAsync(P("1", valida), default);
    await s2.ConsultarAsync(P("7", valida), default);
    Conferir("filial 7: o município vai ao banco (cache por base + filial)", repo2.Chamadas == 2);
    Conferir("filial 7 no mesmo município: a combinação sai do cache", calc2.Corpos.Count == 1);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("I — a filial sem um código IBGE único");
{
    const string mensagem = "A filial 99 não tem um código IBGE único no cadastro (PCFILIAL × PCCIDADE).";
    foreach (var (rotulo, municipios) in new (string, MunicipioDaFilial[])[]
    {
        ("nenhum município", []),
        ("dois municípios", [new() { CodIbge = "3118601", Uf = "MG" }, new() { CodIbge = "3106200", Uf = "MG" }]),
        ("código IBGE nulo", [new() { CodIbge = null, Uf = "MG" }]),
        ("UF nula", [new() { CodIbge = "3118601", Uf = null }]),
    })
    {
        var (s, _, calc) = Montar(repo: new RepositorioFalso(municipios));
        var r = await s.ConsultarAsync(P("99", valida), default);
        Conferir($"{rotulo}: Invalido com a mensagem da spec",
            r.Falha && r.TipoErro == ResultErrorType.Validacao && r.Erro == mensagem && calc.Corpos.Count == 0);
    }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("J — o corpo enviado à calculadora");
{
    var (s, repo, calc) = Montar(agora: new DateTimeOffset(2027, 3, 15, 12, 0, 0, TimeSpan.Zero));
    await s.ConsultarAsync(P(" 1 ", valida), default);
    var corpo = JsonDocument.Parse(calc.Corpos.Single()).RootElement;
    Conferir("versao \"0.0.1\"", corpo.GetProperty("versao").GetString() == "0.0.1");
    Conferir("tpDoc 55", corpo.GetProperty("tpDoc").GetInt32() == 55);
    Conferir("municipio da filial (número)", corpo.GetProperty("municipio").ValueKind == JsonValueKind.Number
        && corpo.GetProperty("municipio").GetInt64() == 3118601);
    Conferir("uf da filial", corpo.GetProperty("uf").GetString() == "MG");
    Conferir("a filial foi ao banco sem espaços", repo.Filiais.Single() == "1");
    var dh = corpo.GetProperty("dhFatoGerador").GetString()!;
    Conferir($"em 15/03/2027 sai 31/12/2026 ({dh})", dh.StartsWith("2026-12-31T") && dh.EndsWith("-03:00"));
    var item = ItensEnviados(calc.Corpos.Single()).Single();
    Conferir("baseCalculo 100, quantidade 1, unidade UN",
        item.GetProperty("baseCalculo").GetDecimal() == 100m && item.GetProperty("quantidade").GetDecimal() == 1m
        && item.GetProperty("unidade").GetString() == "UN");
    Conferir("ncm, cst e cClassTrib como texto",
        item.GetProperty("ncm").GetString() == "33051000" && item.GetProperty("cst").GetString() == "000"
        && item.GetProperty("cClassTrib").GetString() == "000001");
    Conferir("nada além do corpo mínimo (nenhum preço, cliente ou fornecedor)",
        corpo.EnumerateObject().Select(p => p.Name).Order().SequenceEqual(
            new[] { "dhFatoGerador", "id", "itens", "municipio", "tpDoc", "uf", "versao" }.Order())
        && item.EnumerateObject().Select(p => p.Name).Order().SequenceEqual(
            new[] { "baseCalculo", "cClassTrib", "cst", "ncm", "numero", "quantidade", "unidade" }.Order()));

    // 27/11/2026 às 02:00 UTC ainda é 26/11 em Brasília.
    var (s2, _, calc2) = Montar(agora: new DateTimeOffset(2026, 11, 27, 2, 0, 0, TimeSpan.Zero));
    await s2.ConsultarAsync(P("1", valida), default);
    var dh2 = JsonDocument.Parse(calc2.Corpos.Single()).RootElement.GetProperty("dhFatoGerador").GetString()!;
    Conferir($"a data é a de Brasília: 02:00 UTC de 27/11 é 26/11 ({dh2})", dh2.StartsWith("2026-11-26T"));
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("K — erro do banco ao ler o município (ORA-00942 no PCCIDADE): Invalido, nunca 500");
{
    const string mensagem = "Não foi possível ler o cadastro de cidades (PCCIDADE) para a filial 99.";
    var repo = new RepositorioFalso([new MunicipioDaFilial { CodIbge = "3118601", Uf = "MG" }])
    {
        Erro = new DbExceptionFalsa("ORA-00942: table or view does not exist", 942),
    };
    var (s, _, calc) = Montar(repo: repo);
    var invalidoComAMensagem = false;
    Exception? lancada = null;
    try
    {
        var r = await s.ConsultarAsync(P("99", valida), default);
        invalidoComAMensagem = r.Falha && r.TipoErro == ResultErrorType.Validacao && r.Erro == mensagem;
    }
    catch (Exception e) { lancada = e; }
    Conferir($"DbException no banco: sem exceção ({lancada?.GetType().Name ?? "ok"})", lancada is null);
    Conferir("Invalido com a mensagem do PCCIDADE, sem ir à calculadora", invalidoComAMensagem && calc.Corpos.Count == 0);

    repo.Erro = null;
    var depois = await s.ConsultarAsync(P("99", valida), default);
    Conferir("a falha não fica no cache: corrigido o grant, a seguinte já calcula",
        repo.Chamadas == 2 && depois.Sucesso && depois.Valor!.Disponivel && calc.Corpos.Count == 1);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("L — UrlBase malformada: nunca quebra a injeção de dependência");
{
    foreach (var errada in new[] { "errada", "10.122.65.45:8080/api", "localhost:8080/api", "ftp://10.122.65.45/api" })
    {
        Conferir($"Normalizar(\"{errada}\") é nulo", Epoca.Kpi.Api.Infrastructure.Services.CalculadoraRtcHttp.Normalizar(errada) is null);
    }
    Conferir("Normalizar de uma URL boa põe a barra no fim",
        Epoca.Kpi.Api.Infrastructure.Services.CalculadoraRtcHttp.Normalizar("http://10.122.65.45:8080/api")?.ToString()
            == "http://10.122.65.45:8080/api/");
    Conferir("Normalizar de vazio é nulo",
        Epoca.Kpi.Api.Infrastructure.Services.CalculadoraRtcHttp.Normalizar("  ") is null);

    // O módulo de verdade, com a UrlBase errada: resolver a calculadora não pode lançar.
    var configuracao = new Microsoft.Extensions.Configuration.ConfigurationBuilder()
        .AddInMemoryCollection(new Dictionary<string, string?> { ["CalculadoraRtc:UrlBase"] = "10.122.65.45:8080/api" })
        .Build();
    var servicos = new Microsoft.Extensions.DependencyInjection.ServiceCollection();
    servicos.AddLogging();
    new SimuladorPrecoModule().Instalar(servicos, configuracao);
    using var provedor = servicos.BuildServiceProvider();
    RespostaDaCalculadora? resposta = null;
    Exception? lancada = null;
    try
    {
        var calculadora = provedor.GetRequiredService<ICalculadoraRtc>();
        resposta = await calculadora.RegimeGeralAsync("{}", default);
    }
    catch (Exception e) { lancada = e; }
    Conferir($"UrlBase errada: a calculadora resolve sem lançar ({lancada?.GetType().Name ?? "ok"})", lancada is null);
    Conferir("e responde \"sem resposta\" (Status nulo)", resposta is { Status: null });
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("M — item CALCULADO sem algum grupo de tributo: não fica no cache");
{
    var calc = new CalculadoraFalsa
    {
        // Sem o gIBSMun: o formato mudou, ou o item veio pela metade.
        PorItem = (pedido, _) => $$"""
            { "nObj": {{Numero(pedido)}}, "estadoItem": "CALCULADO", "erros": [],
              "tribCalc": { "IBSCBS": { "gIBSCBS": { "gIBSUF": { "pIBSUF": "0.10" }, "gCBS": { "pCBS": "0.90" } } } } }
            """,
    };
    var (s, _, _) = Montar(calc);
    var r1 = await s.ConsultarAsync(P("1", valida), default);
    var r2 = await s.ConsultarAsync(P("1", valida), default);
    Conferir("a primeira volta com o IBS municipal nulo", r1.Sucesso && r1.Valor!.Itens.Single().IbsMun is null);
    Conferir("a segunda pergunta à calculadora de novo", calc.Corpos.Count == 2 && r2.Sucesso);
}

Console.WriteLine(falhas == 0 ? "\n✓ sp22 passou" : $"\n✗ sp22: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;

// ── Ajudantes ────────────────────────────────────────────────────────────────────────────────

static List<JsonElement> ItensEnviados(string corpo) =>
    JsonDocument.Parse(corpo).RootElement.GetProperty("itens").EnumerateArray().Select(e => e.Clone()).ToList();

/// <summary>Um 200 com um item só, e o pCBS escrito como veio (texto entre aspas ou número cru).</summary>
static string CorpoComPCbs(string pCbsCru) => $$"""
    { "objetos": [ { "nObj": 1, "estadoItem": "CALCULADO", "erros": [],
      "tribCalc": { "IBSCBS": { "gIBSCBS": {
        "gIBSUF": { "pIBSUF": "0.10" }, "gIBSMun": { "pIBSMun": "0.00" }, "gCBS": { "pCBS": {{pCbsCru}} } } } } } ] }
    """;

static int Numero(JsonElement itemDoPedido) => itemDoPedido.GetProperty("numero").GetInt32();

static (string Ncm, string Cst, string Classe) Combinacao(JsonElement itemDoPedido) => (
    itemDoPedido.GetProperty("ncm").GetString()!,
    itemDoPedido.GetProperty("cst").GetString()!,
    itemDoPedido.GetProperty("cClassTrib").GetString()!);

/// <summary>
/// Um item CALCULADO. Os campos e os valores em texto são os registrados (Testes 1 e 3); o
/// aninhamento tribCalc.IBSCBS.gIBSCBS é suposto (ver o cabeçalho).
/// </summary>
static string ItemCalculado(int numero, string pCbs, string pIbsUf, string pIbsMun,
    string? gRed = null, string? gRedIbsUf = null, string? fundamento = null, string? gRedIbsMun = null) =>
    $$"""
    {
      "nObj": {{numero}},
      "estadoItem": "CALCULADO",
      "calculoSimulado": false,
      "erros": [],
      "tribCalc": {
        "IBSCBS": {
          "CST": "000",
          "cClassTrib": "000001",
          "gIBSCBS": {
            "vBC": "100.00",
            "gIBSUF": { "pIBSUF": "{{pIbsUf}}"{{(gRedIbsUf is null ? "" : $", \"gRed\": {gRedIbsUf}")}}, "vIBSUF": "0.00" },
            "gIBSMun": { "pIBSMun": "{{pIbsMun}}"{{(gRedIbsMun is null ? "" : $", \"gRed\": {gRedIbsMun}")}}, "vIBSMun": "0.00" },
            "vIBS": "0.00",
            "gCBS": { "pCBS": "{{pCbs}}"{{(gRed is null ? "" : $", \"gRed\": {gRed}")}}, "vCBS": "0.00" }
          }
        }
      }{{(fundamento is null ? "" : $", \"memoriaCalculo\": \"{fundamento}\"")}}
    }
    """;

/// <summary>Um item INCONSISTENCIA_ENTRADA, com o erro no formato do Teste 6.</summary>
static string ItemInconsistente(int numero, int indice, string code, string title, string detail) =>
    $$"""
    {
      "nObj": {{numero}},
      "estadoItem": "INCONSISTENCIA_ENTRADA",
      "erros": [ { "code": "{{code}}", "title": "{{title}}", "pointer": "#/itens/{{indice}}/ncm", "detail": "{{detail}}" } ]
    }
    """;

/// <summary>Devolve <c>municipios</c> e anota cada filial pedida.</summary>
sealed class RepositorioFalso(IReadOnlyList<MunicipioDaFilial> municipios) : ISimuladorPrecoRepository
{
    public int Chamadas => Filiais.Count;
    public List<string> Filiais { get; } = [];

    /// <summary>Com valor, a leitura do município lança este erro (ex.: ORA-00942).</summary>
    public Exception? Erro { get; set; }

    public Task<IReadOnlyList<MunicipioDaFilial>> ObterMunicipioDaFilialAsync(string codFilial, CancellationToken cancellationToken = default)
    {
        Filiais.Add(codFilial);
        if (Erro is not null) return Task.FromException<IReadOnlyList<MunicipioDaFilial>>(Erro);
        return Task.FromResult(municipios);
    }
    public Task<IReadOnlyList<ExtraDoRelatorio>> ObterExtrasDoRelatorioAsync(
        IReadOnlyList<FilialRegiao> pares, IReadOnlyList<int> fornecedores, IReadOnlyList<decimal> produtos, CancellationToken cancellationToken = default) =>
        throw new NotSupportedException("A sp22 não usa.");

    public Task<ResumoLido> ObterResumoDoFornecedorAsync(
        int codFornec, IReadOnlyList<FilialRegiao> pares, CancellationToken cancellationToken = default) =>
        throw new NotSupportedException("A sp22 não usa.");

    public Task<IReadOnlyList<FornecedorDoRelatorio>> ObterFornecedoresDoRelatorioAsync(
        IReadOnlyList<int> fornecedores, CancellationToken cancellationToken = default) =>
        throw new NotSupportedException("A sp22 não usa.");

    public Task<(IReadOnlyList<ParteDoTermo> Filiais, IReadOnlyList<ParteDoTermo> Fornecedores)> ObterPartesDoTermoAsync(
        IReadOnlyList<string> filiais, IReadOnlyList<int> fornecedores, CancellationToken cancellationToken = default) =>
        throw new NotSupportedException("A sp22 não usa.");


    public Task<IReadOnlyList<VinculoDeRegiao>> ObterVinculosDeRegiaoAsync(int matricula, CancellationToken cancellationToken = default) =>
        throw new NotSupportedException("A sp22 não usa.");

    public Task<(IReadOnlyList<ProdutoSimulado> Itens, int TotalProdutos, int TotalLinhas)> ConsultarPaginaAsync(
        IReadOnlyList<FilialRegiao> pares, bool incluirForaDeLinha, IReadOnlyList<int>? fornecedores, int matricula, int pagina, int produtosPorPagina,
        string? busca, IReadOnlyList<string>? classes, IReadOnlyList<string>? codigos, bool tresEntradas = false, CancellationToken cancellationToken = default) =>
        throw new NotSupportedException("A sp22 não usa.");
}

/// <summary>
/// Anota cada corpo recebido. Com <see cref="Fixa"/>, devolve sempre ela; sem, responde 200 com um
/// item por item do pedido (<see cref="PorItem"/>, ou CBS 0,90 · IBS UF 0,10 · IBS Mun 0,00).
/// </summary>
sealed class CalculadoraFalsa : ICalculadoraRtc
{
    public List<string> Corpos { get; } = [];
    public RespostaDaCalculadora? Fixa { get; set; }
    public bool Lancar { get; init; }

    /// <summary>(item do pedido, índice dele no pedido) → JSON do item da resposta.</summary>
    public Func<JsonElement, int, string>? PorItem { get; init; }

    public Task<RespostaDaCalculadora> RegimeGeralAsync(string corpoJson, CancellationToken ct)
    {
        Corpos.Add(corpoJson);
        if (Lancar) throw new HttpRequestException("conexão recusada");
        if (Fixa is not null) return Task.FromResult(Fixa);

        var itens = JsonDocument.Parse(corpoJson).RootElement.GetProperty("itens").EnumerateArray()
            .Select((item, indice) => PorItem is null
                ? ItemPadrao(item.GetProperty("numero").GetInt32())
                : PorItem(item, indice));
        return Task.FromResult(new RespostaDaCalculadora(200, $$"""{ "objetos": [ {{string.Join(",", itens)}} ] }"""));
    }

    private static string ItemPadrao(int numero) => $$"""
        { "nObj": {{numero}}, "estadoItem": "CALCULADO", "erros": [],
          "tribCalc": { "IBSCBS": { "gIBSCBS": {
            "gIBSUF": { "pIBSUF": "0.10" }, "gIBSMun": { "pIBSMun": "0.00" }, "gCBS": { "pCBS": "0.90" } } } },
          "memoriaCalculo": "Tributação integral, LC 214/2025" }
        """;
}

/// <summary>Um erro de banco como o do ODP.NET (<c>OracleException</c> também é um <see cref="DbException"/>).</summary>
sealed class DbExceptionFalsa(string mensagem, int codigo) : System.Data.Common.DbException(mensagem, codigo);

sealed class BaseFalsa : IBaseAtual
{
    public BaseConfigurada Base { get; } = new("teste", "Base de teste", "", new RegrasDaBase());
}

sealed class RelogioFalso(DateTimeOffset agora) : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => agora.ToUniversalTime();
}
