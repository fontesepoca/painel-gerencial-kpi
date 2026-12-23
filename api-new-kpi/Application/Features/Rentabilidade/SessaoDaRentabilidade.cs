using System.Security.Claims;
using Epoca.Kpi.Api.Application.Features.Autenticacao;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// Quem apura: a matrícula e as filiais liberadas, as duas lidas do token (<see cref="GeradorDeToken"/>). O resto do que a sessão
/// pode — os controles do PCCONTROI, o PCLIB 3 e 7, o código de RCA — o serviço lê do banco a cada apuração (ESPECIFICACAO §3.4),
/// para uma mudança de acesso valer sem novo login.
/// </summary>
/// <param name="Filiais">as mesmas da trava de filiais da API (<see cref="FiliaisDaSessao"/>). Com o tipo RESULTADO, a filial da
/// nota é limitada a elas (DIVERGENCIAS nº 3).</param>
public sealed record SessaoDaRentabilidade(int Matricula, IReadOnlyList<string> Filiais)
{
    /// <summary>A sessão do token; <c>null</c> se ele não traz uma matrícula numérica (o controller responde 401).</summary>
    public static SessaoDaRentabilidade? De(ClaimsPrincipal usuario)
    {
        if (!int.TryParse(usuario.FindFirst(GeradorDeToken.ClaimMatricula)?.Value, out var matricula)) return null;

        var filiais = usuario.FindAll(GeradorDeToken.ClaimFilial)
            .Select(c => c.Value.Trim())
            .Where(f => f.Length > 0)
            .Distinct()
            .ToList();

        return new SessaoDaRentabilidade(matricula, filiais);
    }
}
