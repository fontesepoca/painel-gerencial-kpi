using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.Autenticacao;
using Epoca.Kpi.Api.Application.Features.SimuladorPreco;
using Epoca.Kpi.Api.Application.Features.SimuladorPreco.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Epoca.Kpi.Api.Controllers;

/// <summary>
/// Simulador de preço — só consulta. O recálculo com o preço digitado é feito na tela (D1).
///
/// <para><b>A permissão é cobrada AQUI, e não só na tela.</b> O DRE ainda barra a rotina apenas
/// pela página (AUTENTICACAO.md, "o bloqueio de permissão é de TELA"); este controller já nasce
/// lendo o claim <c>rotina</c> do token, para quem montar a chamada à mão não alcançar os
/// dados. A rotina exigida é a do DRE (decisão D4).</para>
/// </summary>
[ApiController]
[Authorize]
[Route("api/simulador-preco")]
public sealed class SimuladorPrecoController : ControllerBase
{
    private readonly SimuladorPrecoService _servico;
    private readonly AliquotasRtcService _servicoRtc;
    private readonly IBaseAtual _baseAtual;
    private readonly PrePedidoService _prePedido;

    public SimuladorPrecoController(
        SimuladorPrecoService servico,
        AliquotasRtcService servicoRtc,
        IBaseAtual baseAtual,
        PrePedidoService prePedido)
    {
        _servico = servico;
        _servicoRtc = servicoRtc;
        _baseAtual = baseAtual;
        _prePedido = prePedido;
    }

    /// <summary>
    /// Os produtos da filial e da região, com impostos, custo e preço futuro, como o SQL v1 os
    /// calcula com o preço de compra padrão dele.
    /// </summary>
    [HttpPost("consulta")]
    public async Task<IActionResult> Consultar(
        [FromBody] SimuladorPrecoFiltroDto filtro,
        CancellationToken cancellationToken)
    {
        if (!PodeAbrir())
        {
            return StatusCode(
                StatusCodes.Status403Forbidden,
                ApiResponse<object>.Falha("Você não tem acesso ao simulador de preço."));
        }

        // A matrícula vem do token assinado, nunca do corpo: é ela que decide o que a PCLIB
        // libera (D3), e aceitá-la do cliente seria deixar cada um escolher a própria permissão.
        if (!int.TryParse(User.FindFirst(GeradorDeToken.ClaimMatricula)?.Value, out var matricula))
        {
            return Unauthorized(ApiResponse<object>.Falha("Sessão inválida. Entre novamente."));
        }

        var resultado = await _servico.ConsultarAsync(filtro, matricula, cancellationToken);

        if (resultado.Falha)
        {
            return BadRequest(ApiResponse<object>.Falha(resultado.Erro!));
        }

        return Ok(ApiResponse<ConsultaSimuladorDto>.Ok(
            resultado.Valor! with { Base = BaseDto.De(_baseAtual.Base) }));
    }

    /// <summary>
    /// As filiais em que o comprador logado tem região vinculada na TAB_REG_PR_FILIAL, e qual
    /// (spec 2026-11-25-simulador-regiao-pelo-vinculo-do-comprador). A tela oferece só estas.
    /// </summary>
    [HttpGet("vinculos")]
    public async Task<IActionResult> Vinculos(CancellationToken cancellationToken)
    {
        if (!PodeAbrir())
        {
            return StatusCode(
                StatusCodes.Status403Forbidden,
                ApiResponse<object>.Falha("Você não tem acesso ao simulador de preço."));
        }

        // A matrícula vem do token assinado, nunca da URL: cada um vê só os próprios vínculos.
        if (!int.TryParse(User.FindFirst(GeradorDeToken.ClaimMatricula)?.Value, out var matricula))
        {
            return Unauthorized(ApiResponse<object>.Falha("Sessão inválida. Entre novamente."));
        }

        var resultado = await _servico.ObterVinculosAsync(matricula, cancellationToken);
        return Ok(ApiResponse<IReadOnlyList<VinculoDeRegiaoDto>>.Ok(resultado.Valor!));
    }

    /// <summary>
    /// As alíquotas da Reforma Tributária das combinações NCM + CST + classe de uma página, para
    /// o município da filial (spec 2026-11-27-simulador-calculadora-rtc). A calculadora fora do
    /// ar NÃO é erro: volta 200 com <c>disponivel: false</c>.
    /// </summary>
    [HttpPost("aliquotas-rtc")]
    public async Task<IActionResult> AliquotasRtc(
        [FromBody] PedidoAliquotasRtcDto pedido,
        CancellationToken cancellationToken)
    {
        if (!PodeAbrir())
        {
            return StatusCode(
                StatusCodes.Status403Forbidden,
                ApiResponse<object>.Falha("Você não tem acesso ao simulador de preço."));
        }

        // Mesma regra do consulta: sessão sem matrícula numérica no token é sessão inválida.
        if (!int.TryParse(User.FindFirst(GeradorDeToken.ClaimMatricula)?.Value, out _))
        {
            return Unauthorized(ApiResponse<object>.Falha("Sessão inválida. Entre novamente."));
        }

        var resultado = await _servicoRtc.ConsultarAsync(pedido, cancellationToken);

        if (resultado.Falha)
        {
            return BadRequest(ApiResponse<object>.Falha(resultado.Erro!));
        }

        return Ok(ApiResponse<RespostaAliquotasRtcDto>.Ok(resultado.Valor!));
    }

    /// <summary>
    /// As partes do Termo de Negociação da pré-compra (spec 2026-12-03-pre-compra-carrinho-e-termo,
    /// 6.4): razão social, CNPJ, IE e endereço das filiais e dos fornecedores pedidos, da base da
    /// sessão. Só leitura. Código sem cadastro não vem — o termo imprime o campo em branco.
    /// </summary>
    /// <param name="filiais">Códigos separados por vírgula: <c>7,12</c>.</param>
    /// <param name="fornecedores">Códigos separados por vírgula: <c>815,902</c>.</param>
    [HttpGet("partes")]
    public async Task<IActionResult> Partes(
        [FromQuery] string? filiais,
        [FromQuery] string? fornecedores,
        CancellationToken cancellationToken)
    {
        if (!PodeAbrir())
        {
            return StatusCode(
                StatusCodes.Status403Forbidden,
                ApiResponse<object>.Falha("Você não tem acesso ao simulador de preço."));
        }

        if (!int.TryParse(User.FindFirst(GeradorDeToken.ClaimMatricula)?.Value, out _))
        {
            return Unauthorized(ApiResponse<object>.Falha("Sessão inválida. Entre novamente."));
        }

        var resultado = await _servico.ObterPartesDoTermoAsync(filiais, fornecedores, cancellationToken);

        if (resultado.Falha)
        {
            return BadRequest(ApiResponse<object>.Falha(resultado.Erro!));
        }

        return Ok(ApiResponse<PartesDoTermoDto>.Ok(resultado.Valor!));
    }

    /// <summary>
    /// Os planos de pagamento para o quadro de gravação do pré-pedido, com o plano padrão do
    /// fornecedor marcado (spec 2026-12-11, D5). Só leitura: vale em qualquer base.
    /// </summary>
    [HttpGet("planos-de-pagamento")]
    public async Task<IActionResult> PlanosDePagamento(
        [FromQuery] int fornecedor,
        CancellationToken cancellationToken)
    {
        if (!PodeAbrir())
        {
            return StatusCode(
                StatusCodes.Status403Forbidden,
                ApiResponse<object>.Falha("Você não tem acesso ao simulador de preço."));
        }

        if (!int.TryParse(User.FindFirst(GeradorDeToken.ClaimMatricula)?.Value, out _))
        {
            return Unauthorized(ApiResponse<object>.Falha("Sessão inválida. Entre novamente."));
        }

        var resultado = await _prePedido.PlanosDePagamentoAsync(fornecedor, cancellationToken);

        if (resultado.Falha)
        {
            return resultado.TipoErro == ResultErrorType.NaoEncontrado
                ? NotFound(ApiResponse<object>.Falha(resultado.Erro!))
                : BadRequest(ApiResponse<object>.Falha(resultado.Erro!));
        }

        return Ok(ApiResponse<PlanosDePagamentoDto>.Ok(resultado.Valor!));
    }

    /// <summary>
    /// Confere e grava o pré-pedido de UM fornecedor (spec 2026-12-11, 7.2). Grava só nas
    /// <c>TAB_PRE_PEDIDO_*</c>, numa transação, e só com <c>GravaPrePedido</c> ligado na base.
    /// <para>200 com <c>tipo</c>: <c>gravado</c>, <c>mudou</c> ou <c>repetido</c> — só o primeiro
    /// gravou (os <c>dados</c> de um não-2xx não chegam à tela). 400 formato ou cadastro; 403 base
    /// desligada ou filial fora do token; 409 banco ocupado, nada gravado.</para>
    /// </summary>
    [HttpPost("pre-pedidos")]
    public async Task<IActionResult> GravarPrePedido(
        [FromBody] GravarPrePedidoRequest pedido,
        CancellationToken cancellationToken)
    {
        if (!PodeAbrir())
        {
            return StatusCode(
                StatusCodes.Status403Forbidden,
                ApiResponse<object>.Falha("Você não tem acesso ao simulador de preço."));
        }

        // Matrícula e filiais vêm do token assinado, nunca do corpo.
        if (!int.TryParse(User.FindFirst(GeradorDeToken.ClaimMatricula)?.Value, out var matricula))
        {
            return Unauthorized(ApiResponse<object>.Falha("Sessão inválida. Entre novamente."));
        }

        // O carrinho é por base (a chave do localStorage leva a base). Se a sessão trocou de base em
        // outra aba, o carrinho desta tela é de outra base: recusa antes de qualquer leitura.
        if (!string.Equals(pedido.Base, _baseAtual.Base.Id, StringComparison.Ordinal))
        {
            return StatusCode(
                StatusCodes.Status403Forbidden,
                ApiResponse<object>.Falha(
                    $"A sessão está na base {_baseAtual.Base.Rotulo}, e este carrinho é de outra. Recarregue a página."));
        }

        var filiais = User.FindAll(GeradorDeToken.ClaimFilial).Select(c => c.Value.Trim()).ToHashSet();

        var resultado = await _prePedido.GravarAsync(
            pedido,
            matricula,
            filiais,
            _baseAtual.Base.GravaPrePedido,
            cancellationToken);

        if (resultado.Falha)
        {
            return resultado.TipoErro switch
            {
                ResultErrorType.Proibido => StatusCode(StatusCodes.Status403Forbidden, ApiResponse<object>.Falha(resultado.Erro!)),
                ResultErrorType.Conflito => Conflict(ApiResponse<object>.Falha(resultado.Erro!)),
                _ => BadRequest(ApiResponse<object>.Falha(resultado.Erro!)),
            };
        }

        return Ok(ApiResponse<RespostaDaGravacaoDto>.Ok(resultado.Valor!));
    }

    private bool PodeAbrir() =>
        User.FindAll(GeradorDeToken.ClaimRotina)
            .Any(c => c.Value == RotinasDoWinthor.DreGerencial);
}
