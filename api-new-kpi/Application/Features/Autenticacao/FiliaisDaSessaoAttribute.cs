using Epoca.Kpi.Api.Application.Common;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace Epoca.Kpi.Api.Application.Features.Autenticacao;

/// <summary>
/// Recusa com 403 o pedido que traz filial fora das da sessão (<see cref="FiliaisDaSessao"/>).
///
/// <para><b>Um filtro, e não uma checagem em cada serviço:</b> todo argumento que implementa
/// <see cref="IPedidoComFiliais"/> passa por aqui antes da ação, nos controllers marcados. Uma
/// rota nova com filiais fica coberta sem ninguém lembrar de conferir — basta o DTO declarar a
/// interface, e o dc118 confere que todos declaram.</para>
///
/// <para>Roda antes da ação, então vale também para o lote, que escreve a resposta em fluxo:
/// a recusa sai como JSON comum, antes do primeiro byte do NDJSON.</para>
/// </summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class FiliaisDaSessaoAttribute : Attribute, IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext contexto, ActionExecutionDelegate proximo)
    {
        foreach (var pedido in contexto.ActionArguments.Values.OfType<IPedidoComFiliais>())
        {
            // Lista nula é erro do pedido, não de permissão: a validação do serviço responde.
            if (pedido.Filiais is null) continue;

            var proibidas = FiliaisDaSessao.Proibidas(pedido.Filiais, contexto.HttpContext.User);
            if (proibidas.Count == 0) continue;

            var lista = string.Join(", ", proibidas);
            contexto.Result = new ObjectResult(ApiResponse<object>.Falha(
                proibidas.Count == 1
                    ? $"Você não tem acesso à filial {lista}. Peça a liberação no Winthor e entre de novo."
                    : $"Você não tem acesso às filiais {lista}. Peça a liberação no Winthor e entre de novo."))
            {
                StatusCode = StatusCodes.Status403Forbidden,
            };
            return;
        }

        await proximo();
    }
}
