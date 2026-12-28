using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Features.Autenticacao;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Epoca.Kpi.Api.Controllers;

/// <summary>
/// As colunas calculadas da Rentabilidade, por usuário. O acesso é o da tela, e a matrícula vem sempre do token: ninguém lê nem muda a
/// coluna de outra pessoa.
/// </summary>
[ApiController]
[Authorize(Policy = Politicas.Rentabilidade)]
[Route("api/rentabilidade/colunas-calculadas")]
public sealed class ColunasCalculadasController : ControllerBase
{
    private readonly ColunasCalculadasService _servico;

    public ColunasCalculadasController(ColunasCalculadasService servico) => _servico = servico;

    /// <summary>As colunas da pessoa, com a conta em partes, e a lista do que uma conta pode usar.</summary>
    [HttpGet]
    [ProducesResponseType(typeof(ApiResponse<ColunasCalculadasDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> Listar(CancellationToken cancellationToken)
    {
        if (SessaoDaRentabilidade.De(User) is not { } sessao) return SemMatricula();
        return Ok(ApiResponse<ColunasCalculadasDto>.Ok(await _servico.ListarAsync(sessao.Matricula, cancellationToken)));
    }

    // 403, e não 401, como nas preferências: um 401 encerraria a sessão no BFF, e entrar de novo não traria a matrícula.
    private ObjectResult SemMatricula() =>
        StatusCode(StatusCodes.Status403Forbidden, ApiResponse<object>.Falha("Sessão sem matrícula. Entre novamente."));
}
