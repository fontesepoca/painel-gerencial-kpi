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
    /// <summary>Uma conta de 200 partes tem uns 10 KB.</summary>
    private const int TamanhoMaximoDoCorpo = 32 * 1024;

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

    /// <summary>Cria uma coluna, já ativa.</summary>
    [HttpPost]
    [RequestSizeLimit(TamanhoMaximoDoCorpo)]
    [ProducesResponseType(typeof(ApiResponse<ColunaCalculadaDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<object>), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Criar([FromBody] NovaColunaCalculadaDto nova, CancellationToken cancellationToken)
    {
        if (SessaoDaRentabilidade.De(User) is not { } sessao) return SemMatricula();
        return Resposta(await _servico.CriarAsync(sessao.Matricula, nova, cancellationToken));
    }

    /// <summary>Muda o nome, a conta ou se está ativa: só o que vier no corpo. 404 se a coluna não é (mais) da pessoa.</summary>
    [HttpPut("{codigo:int}")]
    [RequestSizeLimit(TamanhoMaximoDoCorpo)]
    [ProducesResponseType(typeof(ApiResponse<ColunaCalculadaDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<object>), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiResponse<object>), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Alterar(int codigo, [FromBody] MudancaDaColunaCalculadaDto mudanca, CancellationToken cancellationToken)
    {
        if (SessaoDaRentabilidade.De(User) is not { } sessao) return SemMatricula();
        return Resposta(await _servico.AlterarAsync(sessao.Matricula, codigo, mudanca, cancellationToken));
    }

    /// <summary>Exclui a coluna, das duas telas. Devolve o código excluído.</summary>
    [HttpDelete("{codigo:int}")]
    [ProducesResponseType(typeof(ApiResponse<int>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<object>), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Excluir(int codigo, CancellationToken cancellationToken)
    {
        if (SessaoDaRentabilidade.De(User) is not { } sessao) return SemMatricula();
        return Resposta(await _servico.ExcluirAsync(sessao.Matricula, codigo, cancellationToken));
    }

    private IActionResult Resposta<T>(Result<T> resultado) => resultado switch
    {
        { Sucesso: true } => Ok(ApiResponse<T>.Ok(resultado.Valor!)),
        { TipoErro: ResultErrorType.NaoEncontrado } => NotFound(ApiResponse<object>.Falha(resultado.Erro!)),
        { TipoErro: ResultErrorType.Conflito } => Conflict(ApiResponse<object>.Falha(resultado.Erro!)),
        _ => BadRequest(ApiResponse<object>.Falha(resultado.Erro!)),
    };

    // 403, e não 401, como nas preferências: um 401 encerraria a sessão no BFF, e entrar de novo não traria a matrícula.
    private ObjectResult SemMatricula() =>
        StatusCode(StatusCodes.Status403Forbidden, ApiResponse<object>.Falha("Sessão sem matrícula. Entre novamente."));
}
