#:project ../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// tb4 — a permissão "gravar com margem reduzida" no login (22/12/2026): item 17 da rotina 201.
// Spec docs/superpowers/specs/2026-12-22-simulador-trava-da-margem-design.md, D1 (só o item 17: a
// rotina 201 na PCCONTRO não é exigida). Sem banco: o repositório é falso.
//   A — o SQL do login: a coluna nova, só na PCCONTROI, sem mexer nos binds.
//   B — o serviço: a permissão vai na sessão e no token assinado; sem ela, a pessoa entra igual.
//   C — a outra base leva a permissão DELA, não a da base escolhida.
//
// Rode da RAIZ do repositório:
//   dotnet run docs/plataforma/validacao/tb4_permissao_da_margem_no_login.cs -p:BaseOutputPath="$TEMP/tb4/"

using System.Security.Claims;
using System.Text.RegularExpressions;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.Autenticacao;
using Epoca.Kpi.Api.Application.Features.Autenticacao.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence.Queries;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;

var falhas = 0;
void Conferir(string afirmacao, bool condicao)
{
    Console.WriteLine($"  {(condicao ? "ok   " : "FALHA")} {afirmacao}");
    if (!condicao) falhas++;
}

Console.WriteLine("A — o SQL do login");
{
    var sql = Regex.Replace(AutenticacaoQueries.Credenciais, @"\s+", " ");
    var coluna = Regex.Match(sql, @"CASE WHEN EXISTS \((?<sub>(?:(?!CASE WHEN).)*?)\) THEN 'S' ELSE 'N' END AS TemMargemReduzida").Groups["sub"].Value;
    Conferir("há a coluna TemMargemReduzida", coluna.Length > 0);
    Conferir("lê a PCCONTROI: rotina 201, controle 17, ACESSO 'S'",
        coluna.Contains("FROM PCCONTROI") && coluna.Contains("CODROTINA = 201") && coluna.Contains("CODCONTROLE = 17") && coluna.Contains("ACESSO = 'S'"));
    Conferir("é da pessoa que está entrando", coluna.Contains("CODUSUARIO = E.MATRICULA"));
    Conferir("a rotina 201 aparece uma vez só: a PCCONTRO dela não é exigida (D1)", Regex.Matches(sql, @"\b201\b").Count == 1);
    Conferir("os binds seguem :senha e :login, um de cada, nessa ordem",
        Regex.Matches(sql, @":\w+").Select(m => m.Value).SequenceEqual([":senha", ":login"]));
    Conferir("o DRE continua com a rotina 9815 e o controle 3",
        sql.Contains("C.CODROTINA = 9815") && sql.Contains("I.CODROTINA = 9815") && sql.Contains("I.CODCONTROLE = 3 "));
}

var configuracao = new ConfigurationBuilder()
    .AddJsonFile(Path.GetFullPath(Path.Combine("api-new-kpi", "appsettings.json")), optional: false)
    .AddInMemoryCollection(new Dictionary<string, string?>
    {
        ["ConnectionStrings:OracleEpoca"] = "teste",
        ["ConnectionStrings:OracleMinasRural"] = "teste",
    })
    .Build();
var bases = new RegistroDeBases(configuracao, NullLogger<RegistroDeBases>.Instance);
var tokens = new GeradorDeToken(Options.Create(new OpcoesDeToken { Chave = new string('x', 64) }));

static CredenciaisWinthor Pessoa(int matricula, string? margem = null, string rotina = "S") => margem is null
    // Sem a coluna: o que uma consulta antiga devolveria. Tem de negar.
    ? new() { Matricula = matricula, Nome = "FULANO", NomeGuerra = "FULANO", TemSenha = "S", Ativo = "S", SenhaConfere = "S", TemRotina = rotina, TemControle = "S" }
    : new() { Matricula = matricula, Nome = "FULANO", NomeGuerra = "FULANO", TemSenha = "S", Ativo = "S", SenhaConfere = "S", TemRotina = rotina, TemControle = "S", TemMargemReduzida = margem };

async Task<LoginResponse> Entrar(CredenciaisWinthor principal, CredenciaisWinthor? outra = null)
{
    var servico = new AutenticacaoService(new RepositorioFalso(principal, outra), bases, tokens, NullLogger<AutenticacaoService>.Instance);
    var r = await servico.EntrarAsync(new LoginRequest("fulano", "senha", "Epoca"));
    return r.Valor ?? throw new InvalidOperationException($"login recusado: {r.Erro}");
}

static ClaimsPrincipal Do(string token) => new(new ClaimsIdentity(new JsonWebTokenHandler().ReadJsonWebToken(token).Claims, "teste"));

Console.WriteLine("B — o serviço e o token");
{
    var com = await Entrar(Pessoa(144, "S"));
    Conferir("o código é 201/17", PermissoesDoWinthor.MargemReduzida == "201/17");
    Conferir("com o item 17: a permissão está na sessão", com.Usuario.Permissoes.SequenceEqual([PermissoesDoWinthor.MargemReduzida]));
    Conferir("…e no token assinado", PermissoesDoWinthor.PodeReduzirMargem(Do(com.Token)));

    var sem = await Entrar(Pessoa(144, "N"));
    Conferir("sem o item 17: entra igual, com a 9815", sem.Usuario.Rotinas.SequenceEqual(["9815"]));
    Conferir("…sem a permissão na sessão nem no token", sem.Usuario.Permissoes.Count == 0 && !PermissoesDoWinthor.PodeReduzirMargem(Do(sem.Token)));

    var antiga = await Entrar(Pessoa(144));
    Conferir("coluna ausente nega", antiga.Usuario.Permissoes.Count == 0);

    static ClaimsPrincipal Com(string tipo, string valor) => new(new ClaimsIdentity([new Claim(tipo, valor)], "teste"));
    Conferir("código parecido não vale", !PermissoesDoWinthor.PodeReduzirMargem(Com(GeradorDeToken.ClaimPermissao, "201/170")));
    Conferir("a claim de rotina 201 não vale (a PCCONTRO não decide)", !PermissoesDoWinthor.PodeReduzirMargem(Com(GeradorDeToken.ClaimRotina, "201")));
}

Console.WriteLine("C — cada base com a permissão dela");
{
    var a = await Entrar(Pessoa(144, "S"), Pessoa(77, "N"));
    Conferir("tem na Época, não tem no Minas Rural",
        a.Usuario.Permissoes.Count == 1 && a.OutrasBases.Single().Usuario.Permissoes.Count == 0
        && !PermissoesDoWinthor.PodeReduzirMargem(Do(a.OutrasBases.Single().Token)));
    var b = await Entrar(Pessoa(144, "N"), Pessoa(77, "S"));
    Conferir("não tem na Época, tem no Minas Rural",
        b.Usuario.Permissoes.Count == 0 && PermissoesDoWinthor.PodeReduzirMargem(Do(b.OutrasBases.Single().Token)));
}

Console.WriteLine(falhas == 0 ? "\n✓ tb4 passou" : $"\n✗ tb4: {falhas} falha(s)");
return falhas == 0 ? 0 : 1;

/// <summary>A Época responde `principal`; o Minas Rural responde `outra`.</summary>
sealed class RepositorioFalso(CredenciaisWinthor principal, CredenciaisWinthor? outra) : IAutenticacaoRepository
{
    public Task<CredenciaisWinthor?> VerificarCredenciaisAsync(
        BaseConfigurada baseAlvo, string nomeGuerra, string senha, CancellationToken cancellationToken = default) =>
        Task.FromResult(baseAlvo.Id == "Epoca" ? principal : outra);

    public Task<IReadOnlyList<string>> ObterFiliaisDoUsuarioAsync(
        BaseConfigurada baseAlvo, int matricula, CancellationToken cancellationToken = default) =>
        Task.FromResult<IReadOnlyList<string>>(["1", "7"]);
}
