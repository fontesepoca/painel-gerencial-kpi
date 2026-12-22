#:project ../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// dc118 — a trava da 9815 na API (08/12/2026). Até aqui bastava estar logado para chamar
// /api/dre-gerencial; agora a política exige a claim `rotina` = 9815.
//   dotnet run docs/plataforma/validacao/dc118_trava_da_9815_na_api.cs -p:BaseOutputPath="$TEMP/dc118/"
//
// Confere: a política com a configuração de verdade (AddAutenticacaoJwt); por reflexão, TODO
// controller fora da lista dos abertos com política, filtro de filiais e nenhuma ação anônima —
// um controller novo que esqueça a trava derruba este teste —; e o token emitido pelo
// GeradorDeToken carregando a claim que a política lê. Não toca no banco.
//
// E o segundo furo, fechado no mesmo dia: filial fora das claims `filial` do token dá 403
// (FiliaisDaSessaoAttribute), com a mesma normalização do front ("07" == "7").

using System.Reflection;
using System.Security.Claims;
using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Features.Autenticacao;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;
using Epoca.Kpi.Api.Configurations;
using Epoca.Kpi.Api.Controllers;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using System.Text;

var falhas = 0;
var n = 0;
void Afirmar(bool ok, string oque, string detalhe = "")
{
    n++;
    Console.WriteLine($"  {(ok ? "ok   " : "FALHA")} {oque}{(detalhe.Length > 0 ? "   " + detalhe : "")}");
    if (!ok) falhas++;
}

Console.WriteLine("\n══ dc118 — a trava da 9815 na API ══\n");

// Chave de teste, gerada aqui: nada sai deste processo.
var chave = Convert.ToBase64String(Guid.NewGuid().ToByteArray()) + Convert.ToBase64String(Guid.NewGuid().ToByteArray());
var config = new ConfigurationBuilder()
    .AddInMemoryCollection(new Dictionary<string, string?> { ["Jwt:Chave"] = chave })
    .Build();

var servicos = new ServiceCollection();
servicos.AddLogging();
servicos.AddAutenticacaoJwt(config);
var provedor = servicos.BuildServiceProvider();
var autorizacao = provedor.GetRequiredService<IAuthorizationService>();

ClaimsPrincipal Pessoa(params string[] rotinas)
{
    var claims = new List<Claim> { new(GeradorDeToken.ClaimMatricula, "1") };
    claims.AddRange(rotinas.Select(r => new Claim(GeradorDeToken.ClaimRotina, r)));
    return new ClaimsPrincipal(new ClaimsIdentity(claims, "teste"));
}

async Task<bool> Pode(ClaimsPrincipal p) =>
    (await autorizacao.AuthorizeAsync(p, null, Politicas.DreGerencial)).Succeeded;

// ── a política ──
Afirmar(await Pode(Pessoa("9815")), "com a 9815: passa");
Afirmar(!await Pode(Pessoa()), "logado sem rotina nenhuma: barrado");
Afirmar(!await Pode(Pessoa("9816", "98150")), "outra rotina, ou código parecido: barrado");
Afirmar(await Pode(Pessoa("1234", "9815")), "a 9815 entre outras rotinas: passa");
Afirmar(!await Pode(new ClaimsPrincipal(new ClaimsIdentity([new Claim(GeradorDeToken.ClaimRotina, "9815")]))),
    "claim sem autenticação: barrado");

// ── os controllers ──
// Os abertos de propósito: o login (anônimo até entrar), a saúde do serviço e as preferências da
// própria pessoa, que não mostram número de rotina. TODO o resto serve dados de rotina e precisa
// de política com rotina, filtro de filiais e nenhuma ação anônima — inclusive o que for criado
// depois: um controller novo sem a trava falha aqui, sem ninguém precisar lembrar de listá-lo.
var abertos = new[] { "AutenticacaoController", "HealthController", "PreferenciasController" };
var protegidos = typeof(DreGerencialController).Assembly.GetTypes()
    .Where(t => t is { IsClass: true, IsAbstract: false } && typeof(ControllerBase).IsAssignableFrom(t))
    .Where(t => !abertos.Contains(t.Name))
    .OrderBy(t => t.Name)
    .ToList();
Afirmar(protegidos.Contains(typeof(DreGerencialController)), "o DreGerencialController está entre os protegidos",
    string.Join(", ", protegidos.Select(t => t.Name)));
Afirmar(typeof(DreGerencialController).GetCustomAttribute<AuthorizeAttribute>()?.Policy == Politicas.DreGerencial,
    "DreGerencialController: a política da 9815");

foreach (var tipo in protegidos)
{
    var noController = tipo.GetCustomAttributes<AuthorizeAttribute>().ToList();
    Afirmar(noController.Count == 1 && !string.IsNullOrEmpty(noController[0].Policy),
        $"{tipo.Name}: política de rotina no controller", noController.FirstOrDefault()?.Policy ?? "nenhuma");

    var escapam = tipo.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly)
        .Where(m => m.GetCustomAttribute<AllowAnonymousAttribute>() is not null)
        .Select(m => m.Name).ToList();
    Afirmar(escapam.Count == 0, $"{tipo.Name}: nenhuma ação anônima", string.Join(", ", escapam));
}

// ── o token de verdade ──
var gerador = new GeradorDeToken(Options.Create(new OpcoesDeToken { Chave = chave }));
async Task<ClaimsPrincipal> Ler(IReadOnlyList<string> rotinas)
{
    var usuario = new Epoca.Kpi.Api.Application.Features.Autenticacao.Dtos.UsuarioDto(
        1, "Teste", "TESTE", ["7"], rotinas, [], new Epoca.Kpi.Api.Application.Common.Bases.BaseDto("epoca", "Época"));
    var (token, _) = gerador.Emitir(usuario);
    var r = await new JsonWebTokenHandler().ValidateTokenAsync(token, new TokenValidationParameters
    {
        ValidIssuer = "epoca-analytics-api", ValidAudience = "epoca-analytics",
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(chave)),
    });
    return new ClaimsPrincipal(r.ClaimsIdentity);
}

Afirmar(await Pode(await Ler(["9815"])), "token emitido com a 9815: passa");
Afirmar(!await Pode(await Ler([])), "token emitido sem rotina: barrado");

// ── as filiais (segundo furo, mesmo dia) ──
Console.WriteLine();
ClaimsPrincipal ComFiliais(params string[] filiais) => new(new ClaimsIdentity(
    filiais.Select(f => new Claim(GeradorDeToken.ClaimFilial, f)).Append(new Claim(GeradorDeToken.ClaimRotina, "9815")),
    "teste"));

async Task<(bool passou, int? status, string? mensagem)> Filtrar(ClaimsPrincipal usuario, object? pedido)
{
    var http = new DefaultHttpContext { User = usuario };
    var acao = new ActionContext(http, new RouteData(), new ActionDescriptor());
    var argumentos = new Dictionary<string, object?> { ["filtro"] = pedido, ["cancellationToken"] = CancellationToken.None };
    var contexto = new ActionExecutingContext(acao, [], argumentos, controller: null!);
    var passou = false;
    await new FiliaisDaSessaoAttribute().OnActionExecutionAsync(contexto, () =>
    {
        passou = true;
        return Task.FromResult(new ActionExecutedContext(acao, [], controller: null!));
    });
    var r = contexto.Result as ObjectResult;
    return (passou, r?.StatusCode, (r?.Value as ApiResponse<object>)?.Mensagem);
}

DespesasFiltroDto Painel(params string[] filiais) =>
    new(filiais, new DateOnly(2026, 11, 1), new DateOnly(2026, 11, 30), "competencia", "grupo-contas");

var (ok1, _, _) = await Filtrar(ComFiliais("7"), Painel("7"));
Afirmar(ok1, "a própria filial: passa");
var (ok2, st2, msg2) = await Filtrar(ComFiliais("7"), Painel("7", "25"));
Afirmar(!ok2 && st2 == 403, "uma filial alheia no meio: 403, e a ação não roda");
Afirmar(msg2 is not null && msg2.Contains("filial 25") && !msg2.Contains("7,"), "a mensagem nomeia só a alheia", msg2 ?? "");
var (ok3, _, _) = await Filtrar(ComFiliais("7", "1"), Painel("07", " 1 "));
Afirmar(ok3, "\"07\" e \" 1 \" contra 7 e 1: mesma filial, passa");
var (ok4, _, _) = await Filtrar(ComFiliais("ab"), Painel("AB"));
Afirmar(ok4, "código não numérico compara sem caixa");
var (ok5, st5, _) = await Filtrar(ComFiliais(), Painel("7"));
Afirmar(!ok5 && st5 == 403, "token sem filial nenhuma: 403");
var (ok6, _, _) = await Filtrar(ComFiliais("7"), Painel());
Afirmar(ok6, "lista vazia: passa (a validação do serviço é quem responde)");
var (ok7, _, _) = await Filtrar(ComFiliais("7"), null);
Afirmar(ok7, "corpo nulo: passa (idem)");
var (ok8, st8, _) = await Filtrar(ComFiliais("7"),
    new LoteFiltroDto(["25"], "competencia", "grupo", [], []));
Afirmar(!ok8 && st8 == 403, "o lote também é barrado");

// Toda ação dos controllers protegidos que recebe um corpo com Filiais tem de declarar a
// interface — senão o filtro não enxerga o pedido e o furo volta calado.
foreach (var tipo in protegidos)
{
    Afirmar(tipo.GetCustomAttribute<FiliaisDaSessaoAttribute>() is not null, $"{tipo.Name}: o filtro no controller");
    var descobertos = tipo.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly)
        .SelectMany(m => m.GetParameters())
        .Where(p => p.ParameterType.GetProperty("Filiais") is not null
                    && !typeof(IPedidoComFiliais).IsAssignableFrom(p.ParameterType))
        .Select(p => p.ParameterType.Name).Distinct().ToList();
    Afirmar(descobertos.Count == 0, $"{tipo.Name}: todo pedido com Filiais declara IPedidoComFiliais",
        string.Join(", ", descobertos));
}

Console.WriteLine(falhas == 0 ? $"\n✓ dc118 passou — {n} conferências\n" : $"\n✗ {falhas} falha(s) de {n}\n");
return falhas == 0 ? 0 : 1;
