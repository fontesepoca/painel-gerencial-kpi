#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false
// rt13b — o conteúdo do GET /opcoes (tarefa 13), sem banco: o que as opções montam a partir dos acessos e do cadastro de filiais.
// Rode da RAIZ com --no-cache e -p:BaseOutputPath="$TEMP/rt13b/". Com --json, imprime a resposta de um usuário só com o 21 e o 17.
using System.Reflection;
using System.Security.Claims;
using System.Text.Json;
using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Features.Autenticacao;
using Epoca.Kpi.Api.Application.Features.DreGerencial;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
using Epoca.Kpi.Api.Controllers;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

var falhas = 0;
void Afirmar(bool ok, string oque, string d = "") { Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque} {d}"); if (!ok) falhas++; }

Console.WriteLine("\n══ rt13b — o conteúdo do /opcoes ══\n");

var cadastro = new[]
{
    new FilialDto("7", "7 - MATRIZ", "ÉPOCA", "1", "MATRIZ", "MG", 1),
    new FilialDto("12", "12 - FILIAL 12", "ÉPOCA", "1", "FILIAL", "MG", 2),
    new FilialDto("25", "25 - OUTRA", "OUTRA", "2", "FILIAL", "SP", 3),
};

AcessosDaRentabilidade Acessos(int[] controles, int codUsur = 0, string[]? fornecedores = null, string[]? supervisores = null) =>
    AcessosDaRentabilidade.De(
        [.. controles.Select(c => new AcessoRentabilidade { CodControle = c, Acesso = "S" })],
        4893, codUsur, fornecedores ?? [], supervisores ?? ["9999"], ["7", "12"]);

// ── quem pode tudo ──
var tudo = OpcoesRentabilidadeDto.Montar(Acessos([10, 15, 17, 20, 21, 22, 48]), ["7", "12"], cadastro);
Afirmar(tudo.Filiais.Select(f => f.CodFilial).SequenceEqual(["7", "12"]), "as filiais são as da sessão, cortadas do cadastro (a 25 fica de fora)");
Afirmar(tudo.Filiais[0].Empresa == "ÉPOCA" && tudo.Filiais[0].Unidade == "MATRIZ", "com a empresa e a unidade da janela de filiais");
Afirmar(tudo.TiposVenda.Count == 15 && tudo.TiposVenda[0] is { Codigo: 1, Rotulo: "TV 1" } && tudo.TiposVenda[14] is { Codigo: 15, Rotulo: "TV 15" }, "os 15 tipos de venda, TV 1 a TV 15");
Afirmar(tudo.Acessos is { VeCusto: true, VeDespesas: true, VeEstoque: true, VeCkt: true } && tudo.Acessos.FiltrosTravados.Count == 0, "tudo liberado: nada travado");
Afirmar(tudo.Padroes.TipoAnalise == "faturamento" && tudo.Padroes.ClienteEspecial == "nao" && tudo.Padroes.DeduzirDevolucao
    && tudo.Padroes.TiposCliente.SequenceEqual(["F", "J"]) && tudo.Padroes.TiposVenda.SequenceEqual([1, 3, 5, 6, 8]) && tudo.Padroes.LimiteGrafico == 10,
    "os padrões da 9815: FATURAMENTO, NÃO, SIM, todos os tipos de cliente, TV 1,3,5,6,8 e 10");

// ── o catálogo ──
Afirmar(tudo.Dimensoes.Count == 40 && tudo.Dimensoes.Select(d => d.Posicao).Distinct().Count() == 40, "o catálogo: as 37 dimensões e as 3 subopções, posições únicas");
var rca = tudo.Dimensoes.Single(d => d.Chave == "rca");
Afirmar(rca is { Codigo: 17, Rotulo: "RCA", TemLupa: true, Filtro: "codigos", Pai: null }, "RCA: código, rótulo, lupa e filtro de códigos");
Afirmar(tudo.Dimensoes.Single(d => d.Chave == "cpf").Pai == "rca", "CPF é subopção do RCA");
Afirmar(tudo.Dimensoes.Single(d => d.Chave == "icms").Filtro == "decimal", "o %ICMS filtra por decimal");
Afirmar(!tudo.Dimensoes.Single(d => d.Chave == "filial").TemLupa, "a filial não tem lupa");
Afirmar(tudo.Dimensoes.Where(d => d.TemLupa).Select(d => d.Chave).Order().SequenceEqual(RentabilidadeService.DimensoesComBusca.Order()), "as lupas são as do serviço");
var json = JsonSerializer.Serialize(tudo, new JsonSerializerOptions(JsonSerializerDefaults.Web));
Afirmar(!json.Contains("MV.") && !json.Contains("PROD.") && !json.Contains("ExpressaoDoFiltro", StringComparison.OrdinalIgnoreCase), "nenhuma expressão de SQL no JSON");

// ── quem só tem o 17 e o 21: RCA e fornecedor travados ──
var restrito = OpcoesRentabilidadeDto.Montar(Acessos([17, 21], codUsur: 123, fornecedores: ["197", "198"]), ["7"], cadastro);
Afirmar(restrito.Acessos is { VeCusto: false, VeDespesas: true, VeEstoque: false, VeCkt: false }, "só o 17: só as despesas");
Afirmar(restrito.Acessos.FiltrosTravados.OrderBy(k => k.Key).Select(k => $"{k.Key}={k.Value}").SequenceEqual(["fornecedor=197,198", "rca=123"]),
    "sem o 10 e sem o 22: fornecedor (PCLIB 3) e RCA (codusur) travados; sem o GA, porque o RCA o dispensa");
Afirmar(restrito.Filiais.Count == 1, "uma filial só");

// ── sem o 21: o comprador é a matrícula; o GA com o PCLIB 7 restrito ──
var comprador = OpcoesRentabilidadeDto.Montar(Acessos([10, 22], supervisores: ["31", "32"]), ["7"], cadastro);
Afirmar(comprador.Acessos.FiltrosTravados.OrderBy(k => k.Key).Select(k => $"{k.Key}={k.Value}").SequenceEqual(["comprador=4893", "ga=31,32"]),
    "sem o 21: comprador = matrícula; com o RCA livre e o PCLIB 7 restrito: GA = supervisores");

// ── PCLIB 7 vazio: sem filtro de GA ──
var semSupervisor = OpcoesRentabilidadeDto.Montar(Acessos([10, 21, 22], supervisores: []), ["7"], cadastro);
Afirmar(semSupervisor.Acessos.FiltrosTravados.Count == 0, "PCLIB 7 vazio = campo vazio = sem filtro de GA");

// ── filial da sessão fora do cadastro (dblink, 20/31/91): não aparece, como na DRE (DIVERGENCIAS nº 2) ──
var incompleto = OpcoesRentabilidadeDto.Montar(Acessos([10]), ["7", "07", "99"], cadastro);
Afirmar(incompleto.Filiais.Select(f => f.CodFilial).SequenceEqual(["7"]), "filial fora do cadastro não aparece, e o \"07\" não duplica a 7",
    string.Join(",", incompleto.Filiais.Select(f => f.CodFilial)));

// ── pelo controller: o que ficou de fora vai para o log, e a falha do cadastro não vira tela sem filial ──
(RentabilidadeController Controller, LogFalso Log) Controller(string[] filiais, Func<Task<IReadOnlyList<Filial>>> lerCadastro)
{
    var log = new LogFalso();
    var rentabilidade = DispatchProxy.Create<IRentabilidadeRepository, RentabilidadeFalsa>();
    var dre = DispatchProxy.Create<IDreGerencialRepository, DreFalsa>();
    ((DreFalsa)(object)dre).LerCadastro = lerCadastro;
    var controller = new RentabilidadeController(
        new RentabilidadeService(rentabilidade, null!, TimeProvider.System, NullLogger<RentabilidadeService>.Instance),
        new DreGerencialService(dre, null!, NullLogger<DreGerencialService>.Instance), log, Options.Create(new JsonOptions()));
    var usuario = new ClaimsPrincipal(new ClaimsIdentity(
        [new Claim(GeradorDeToken.ClaimMatricula, "4893"), .. filiais.Select(f => new Claim(GeradorDeToken.ClaimFilial, f))], "teste"));
    controller.ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = usuario } };
    return (controller, log);
}
IReadOnlyList<Filial> doBanco = [new Filial { CodFilial = "7", Label = "7 - MATRIZ" }, new Filial { CodFilial = "12", Label = "12 - FILIAL 12" }];

var (c1, log1) = Controller(["7", "1", "01", "31"], () => Task.FromResult(doBanco));
var r1 = (await c1.ObterOpcoes(CancellationToken.None) as OkObjectResult)?.Value as ApiResponse<OpcoesRentabilidadeDto>;
Afirmar(r1?.Dados?.Filiais.Select(f => f.CodFilial).SequenceEqual(["7"]) == true, "/opcoes: só a 7; a 1 (dblink) e a 31 não aparecem");
Afirmar(log1.Linhas is [var linha] && linha.Contains("1,31") && !linha.Contains("01") && linha.Contains("4893"), "e uma linha no log, com os códigos que ficaram de fora", string.Join(" | ", log1.Linhas));
var (c2, log2) = Controller(["7", "12"], () => Task.FromResult(doBanco));
await c2.ObterOpcoes(CancellationToken.None);
Afirmar(log2.Linhas.Count == 0, "todas no cadastro: nada no log");

var (c3, _) = Controller(["7"], () => Task.FromException<IReadOnlyList<Filial>>(new InvalidOperationException("a base caiu")));
Exception? subiu = null;
try { await c3.ObterOpcoes(CancellationToken.None); } catch (Exception e) { subiu = e; }
Afirmar(subiu?.Message == "a base caiu", "cadastro que lança: a exceção sobe até o middleware, como no /filiais da DRE", subiu?.Message ?? "(respondeu)");
var falhou = OpcoesRentabilidadeDto.Montar(Acessos([10]), ["7"], Result<IReadOnlyList<FilialDto>>.Conflito("O cadastro de filiais não pôde ser lido."));
Afirmar(falhou.Falha && falhou.TipoErro == ResultErrorType.Conflito && falhou.Erro == "O cadastro de filiais não pôde ser lido.", "cadastro que devolve falha: a mesma razão e o mesmo tipo, sem lista vazia", falhou.Erro ?? "(sem erro)");

if (args.Contains("--json"))
{
    var opcoesDoExemplo = OpcoesRentabilidadeDto.Montar(Acessos([17, 21], codUsur: 123), ["7"], cadastro);
    var enfeitado = new JsonSerializerOptions(JsonSerializerDefaults.Web) { WriteIndented = true };
    Console.WriteLine(JsonSerializer.Serialize(opcoesDoExemplo, enfeitado));
}

Console.WriteLine(falhas == 0 ? "\n✓ rt13b passou\n" : $"\n✗ {falhas} falha(s)\n");
return falhas == 0 ? 0 : 1;

// ── Falsos ── só o que o /opcoes usa; o resto lança, para o teste não passar por engano.
public class RentabilidadeFalsa : DispatchProxy
{
    protected override object? Invoke(MethodInfo? metodo, object?[]? args) => metodo!.Name switch
    {
        nameof(IRentabilidadeRepository.ObterAcessosAsync) =>
            Task.FromResult<IReadOnlyList<AcessoRentabilidade>>([.. new[] { 10, 21, 22 }.Select(c => new AcessoRentabilidade { CodControle = c, Acesso = "S" })]),
        nameof(IRentabilidadeRepository.ObterCodUsurAsync) => Task.FromResult<int?>(0),
        nameof(IRentabilidadeRepository.ObterLiberadosAsync) => Task.FromResult<IReadOnlyList<string>>(["9999"]),
        _ => throw new NotSupportedException(metodo.Name),
    };
}

public class DreFalsa : DispatchProxy
{
    public Func<Task<IReadOnlyList<Filial>>> LerCadastro { get; set; } = null!;

    protected override object? Invoke(MethodInfo? metodo, object?[]? args) =>
        metodo!.Name == nameof(IDreGerencialRepository.ObterFiliaisAsync) ? LerCadastro() : throw new NotSupportedException(metodo.Name);
}

public sealed class LogFalso : ILogger<RentabilidadeController>
{
    public List<string> Linhas { get; } = [];
    public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
    public bool IsEnabled(LogLevel logLevel) => true;
    public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
        Linhas.Add(formatter(state, exception));
}
