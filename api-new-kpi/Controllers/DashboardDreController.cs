using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Features.Autenticacao;
using Epoca.Kpi.Api.Application.Features.DashboardDre;
using Epoca.Kpi.Api.Application.Features.DashboardDre.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Epoca.Kpi.Api.Controllers;

/// <summary>
/// Dashboard do DRE — mesma rotina 9815, mesmos números. Ver DashboardDreService. A permissão é
/// a da 9815 também: sem a claim, 403 (ver <see cref="Politicas"/>).
/// </summary>
[ApiController]
[Authorize(Policy = Politicas.DreGerencial)]
[FiliaisDaSessao]
[Route("api/dashboard-dre")]
public sealed class DashboardDreController : ControllerBase
{
    private readonly DashboardDreService _servico;

    public DashboardDreController(DashboardDreService servico) => _servico = servico;

    /// <summary>As três telas de uma só apuração — o que o botão Apurar pede (08/12/2026).</summary>
    [HttpPost("painel")]
    public async Task<IActionResult> Painel([FromBody] FiltroDashboardDto filtro, CancellationToken ct) =>
        Responder(await _servico.PainelAsync(filtro, ct));

    [HttpPost("executiva")]
    public async Task<IActionResult> Executiva([FromBody] FiltroDashboardDto filtro, CancellationToken ct) =>
        Responder(await _servico.ExecutivaAsync(filtro, ct));

    [HttpPost("centros")]
    public async Task<IActionResult> Centros([FromBody] FiltroDashboardDto filtro, CancellationToken ct) =>
        Responder(await _servico.CentrosAsync(filtro, ct));

    /// <summary>As duas pontes (Lucro Líquido e Resultado Operacional) e as oscilações, numa única apuração.</summary>
    [HttpPost("investigacao")]
    public async Task<IActionResult> Investigacao(
        [FromBody] FiltroDashboardDto filtro,
        [FromQuery] decimal? pisoAbsoluto = null,
        [FromQuery] decimal? pisoPercentual = null,
        CancellationToken ct = default) =>
        Responder(await _servico.InvestigacaoAsync(filtro, pisoAbsoluto, pisoPercentual, ct));

    private IActionResult Responder<T>(Result<T> resultado)
    {
        if (!resultado.Falha) return Ok(ApiResponse<T>.Ok(resultado.Valor!));

        var resposta = ApiResponse<object>.Falha(resultado.Erro!);
        return resultado.TipoErro switch
        {
            ResultErrorType.NaoEncontrado => NotFound(resposta),
            ResultErrorType.Proibido => StatusCode(StatusCodes.Status403Forbidden, resposta),
            ResultErrorType.Conflito => Conflict(resposta),
            _ => BadRequest(resposta),
        };
    }
}
