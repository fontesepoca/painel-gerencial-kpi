using System.Security.Claims;

namespace Epoca.Kpi.Api.Application.Features.Autenticacao;

/// <summary>
/// Um pedido que diz quais filiais consultar — apuração, detalhe, lote. Marcar o DTO
/// com isto é o que põe o pedido sob <see cref="FiliaisDaSessaoAttribute"/>.
/// </summary>
public interface IPedidoComFiliais
{
    IReadOnlyList<string> Filiais { get; }
}

/// <summary>
/// As filiais que a sessão pode consultar, lidas do token (claim <c>filial</c>, uma por filial
/// do <c>PCLIB</c>, gravadas no login).
///
/// <para><b>Fecha o segundo furo de 08/12/2026.</b> A tela já mostrava só as filiais da pessoa
/// (<c>useFiliais</c>), mas a API apurava qualquer código que viesse no corpo: com a 9815 e a
/// filial 7 liberada, montar a chamada à mão com a 25 trazia a 25.</para>
///
/// <para><b>A comparação normaliza</b> do mesmo jeito que o front (<c>normalizarCodigo</c>):
/// cadastro e <c>PCLIB</c> não prometem a mesma grafia, e <c>"07"</c> contra <c>"7"</c> não
/// pode virar "sem acesso à filial 7".</para>
/// </summary>
public static class FiliaisDaSessao
{
    public static string Normalizar(string codigo)
    {
        var texto = codigo.Trim();
        return long.TryParse(texto, out var numero) ? numero.ToString() : texto.ToUpperInvariant();
    }

    /// <summary>As filiais do pedido que a sessão NÃO pode consultar, na grafia do pedido.</summary>
    public static IReadOnlyList<string> Proibidas(IEnumerable<string> pedidas, ClaimsPrincipal usuario)
    {
        var permitidas = usuario.FindAll(GeradorDeToken.ClaimFilial)
            .Select(c => Normalizar(c.Value))
            .ToHashSet();

        return pedidas
            .Where(f => !permitidas.Contains(Normalizar(f ?? string.Empty)))
            .Distinct()
            .ToList();
    }
}
