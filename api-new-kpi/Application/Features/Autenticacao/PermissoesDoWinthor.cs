using System.Security.Claims;

namespace Epoca.Kpi.Api.Application.Features.Autenticacao;

/// <summary>
/// As permissões de ITEM do Winthor que mudam o que a pessoa pode fazer dentro de uma tela — ao
/// contrário das <see cref="RotinasDoWinthor"/>, que dizem quais telas ela abre.
///
/// <para>O código é <c>rotina/item</c>. Lista, e não um booleano por permissão, pelo mesmo motivo das
/// rotinas: a próxima entra acrescentando um código, sem mudar o contrato, o BFF e a tela. O front
/// repete o código em <c>lib/travaDaMargem.ts</c>.</para>
/// </summary>
public static class PermissoesDoWinthor
{
    /// <summary>
    /// "Gravar com margem reduzida": item 17 da rotina 201. Libera, no simulador de preço, uma margem
    /// menor que a da <c>PCTABPR</c> (spec 2026-12-22-simulador-trava-da-margem).
    /// </summary>
    public const string MargemReduzida = "201/17";

    /// <summary>Se o token traz a permissão. Sem ela, ou sem token, nega.</summary>
    public static bool PodeReduzirMargem(ClaimsPrincipal usuario) =>
        usuario.HasClaim(GeradorDeToken.ClaimPermissao, MargemReduzida);
}
