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

        // O custo médio (18/12/2026): sem escolha na tela, vale o padrão da base da sessão.
        var custoMedio = filtro.CustoMedio ?? _baseAtual.Base.Regras.CustoMedioPadrao;
        var resultado = await _servico.ConsultarAsync(filtro with { CustoMedio = custoMedio }, matricula, cancellationToken);

        if (resultado.Falha)
        {
            return BadRequest(ApiResponse<object>.Falha(resultado.Erro!));
        }

        return Ok(ApiResponse<ConsultaSimuladorDto>.Ok(
            resultado.Valor! with { Base = BaseDto.De(_baseAtual.Base), CustoMedio = custoMedio }));
    }

    /// <summary>
    /// O Relatório Pré-Compra (plano 2026-12-15): todas as linhas da consulta, com os mesmos
    /// filtros, mais os campos da 9815 que a grade não tem. Só leitura; chamado só ao imprimir.
    /// </summary>
    [HttpPost("relatorio")]
    public async Task<IActionResult> Relatorio(
        [FromBody] SimuladorPrecoFiltroDto filtro,
        CancellationToken cancellationToken)
    {
        if (!PodeAbrir())
        {
            return StatusCode(
                StatusCodes.Status403Forbidden,
                ApiResponse<object>.Falha("Você não tem acesso ao simulador de preço."));
        }

        // A matrícula vem do token assinado, como na consulta: ela decide o que a PCLIB libera.
        if (!int.TryParse(User.FindFirst(GeradorDeToken.ClaimMatricula)?.Value, out var matricula))
        {
            return Unauthorized(ApiResponse<object>.Falha("Sessão inválida. Entre novamente."));
        }

        var resultado = await _servico.GerarRelatorioAsync(filtro, matricula, cancellationToken);

        if (resultado.Falha)
        {
            return BadRequest(ApiResponse<object>.Falha(resultado.Erro!));
        }

        return Ok(ApiResponse<RelatorioPreCompraDto>.Ok(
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
    /// <c>TAB_PRE_PEDIDO_*</c>, numa transação.
    /// <para>200 com <c>tipo</c>: <c>gravado</c>, <c>mudou</c> ou <c>repetido</c> — só o primeiro
    /// gravou (os <c>dados</c> de um não-2xx não chegam à tela). 400 formato ou cadastro; 403 filial
    /// fora do token, sessão em outra base ou margem abaixo da tabela sem a permissão; 409 banco ocupado, nada gravado.</para>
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
            User.FindFirst(GeradorDeToken.ClaimNome)?.Value ?? string.Empty,
            filiais,
            PermissoesDoWinthor.PodeReduzirMargem(User),
            cancellationToken);

        if (resultado.Falha)
        {
            return resultado.TipoErro switch
            {
                ResultErrorType.Proibido => StatusCode(StatusCodes.Status403Forbidden, ApiResponse<object>.Falha(resultado.Erro!)),
                ResultErrorType.NaoEncontrado => NotFound(ApiResponse<object>.Falha(resultado.Erro!)),
                ResultErrorType.Conflito => Conflict(ApiResponse<object>.Falha(resultado.Erro!)),
                _ => BadRequest(ApiResponse<object>.Falha(resultado.Erro!)),
            };
        }

        return Ok(ApiResponse<RespostaDaGravacaoDto>.Ok(resultado.Valor!));
    }

    /// <summary>
    /// A lista de pré-pedidos da 9815 (etapa 3, spec 7.1): das filiais do JWT, lançados no período e,
    /// se informado, com o número (D18). 50 por página. Só leitura.
    /// </summary>
    [HttpGet("pre-pedidos")]
    public async Task<IActionResult> ListarPrePedidos(
        [FromQuery] DateOnly? de,
        [FromQuery] DateOnly? ate,
        [FromQuery] long? numero,
        CancellationToken cancellationToken,
        [FromQuery] int pagina = 1)
    {
        if (!PodeAbrir())
        {
            return StatusCode(
                StatusCodes.Status403Forbidden,
                ApiResponse<object>.Falha("Você não tem acesso ao simulador de preço."));
        }

        // As filiais vêm do token assinado, nunca da requisição.
        var filiais = User.FindAll(GeradorDeToken.ClaimFilial).Select(c => c.Value.Trim()).Distinct().ToList();

        var resultado = await _prePedido.ListaAsync(de, ate, numero, pagina, filiais, cancellationToken);

        if (resultado.Falha)
        {
            return BadRequest(ApiResponse<object>.Falha(resultado.Erro!));
        }

        return Ok(ApiResponse<PagedResult<LinhaDaListaDto>>.Ok(resultado.Valor!));
    }

    /// <summary>
    /// Um pré-pedido pelo número (etapa 4, spec 7.1): cabeçalho, itens e os impedimentos de alterar, sem
    /// o filtro de período da lista. 404 se não tem item numa filial do JWT. Só leitura.
    /// </summary>
    [HttpGet("pre-pedidos/{numero:long}")]
    public async Task<IActionResult> ObterPrePedido(
        long numero,
        CancellationToken cancellationToken)
    {
        if (!PodeAbrir())
        {
            return StatusCode(
                StatusCodes.Status403Forbidden,
                ApiResponse<object>.Falha("Você não tem acesso ao simulador de preço."));
        }

        // Matrícula e filiais vêm do token assinado, nunca da requisição.
        if (!int.TryParse(User.FindFirst(GeradorDeToken.ClaimMatricula)?.Value, out var matricula))
        {
            return Unauthorized(ApiResponse<object>.Falha("Sessão inválida. Entre novamente."));
        }

        var filiais = User.FindAll(GeradorDeToken.ClaimFilial).Select(c => c.Value.Trim()).Distinct().ToList();

        var resultado = await _prePedido.ObterAsync(numero, matricula, filiais, cancellationToken);

        if (resultado.Falha)
        {
            return NotFound(ApiResponse<object>.Falha(resultado.Erro!));
        }

        return Ok(ApiResponse<PrePedidoCompletoDto>.Ok(resultado.Valor!));
    }

    /// <summary>
    /// Cancela UM pré-pedido Liberado ou Exportado (etapa 4, spec 7.2), numa transação.
    /// Mexe só no pré-pedido: o pedido do WinThor cancela-se na 275.
    /// <para>200 cancelado; 400 motivo; 403 rotina; 404 fora das filiais; 409 a posição
    /// mudou ou o banco estava ocupado — nada cancelado.</para>
    /// </summary>
    [HttpPost("pre-pedidos/{numero:long}/cancelar")]
    public async Task<IActionResult> CancelarPrePedido(
        long numero,
        [FromBody] CancelarPrePedidoRequest pedido,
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

        var filiais = User.FindAll(GeradorDeToken.ClaimFilial).Select(c => c.Value.Trim()).Distinct().ToList();

        var resultado = await _prePedido.CancelarAsync(
            numero,
            pedido?.Motivo,
            matricula,
            filiais,
            cancellationToken);

        if (resultado.Falha)
        {
            return resultado.TipoErro switch
            {
                ResultErrorType.Proibido => StatusCode(StatusCodes.Status403Forbidden, ApiResponse<object>.Falha(resultado.Erro!)),
                ResultErrorType.NaoEncontrado => NotFound(ApiResponse<object>.Falha(resultado.Erro!)),
                ResultErrorType.Conflito => Conflict(ApiResponse<object>.Falha(resultado.Erro!)),
                _ => BadRequest(ApiResponse<object>.Falha(resultado.Erro!)),
            };
        }

        return Ok(ApiResponse<RespostaDoCancelamentoDto>.Ok(resultado.Valor!));
    }

    /// <summary>
    /// Os itens de um pré-pedido (spec 7.2), de todas as filiais dele, se ele tiver item numa filial do
    /// JWT; senão 404. Só leitura.
    /// </summary>
    [HttpGet("pre-pedidos/{numero:long}/itens")]
    public async Task<IActionResult> ItensDoPrePedido(
        long numero,
        CancellationToken cancellationToken)
    {
        if (!PodeAbrir())
        {
            return StatusCode(
                StatusCodes.Status403Forbidden,
                ApiResponse<object>.Falha("Você não tem acesso ao simulador de preço."));
        }

        var filiais = User.FindAll(GeradorDeToken.ClaimFilial).Select(c => c.Value.Trim()).Distinct().ToList();

        var resultado = await _prePedido.ItensAsync(numero, filiais, cancellationToken);

        if (resultado.Falha)
        {
            return NotFound(ApiResponse<object>.Falha(resultado.Erro!));
        }

        return Ok(ApiResponse<IReadOnlyList<ItemDaListaDto>>.Ok(resultado.Valor!));
    }

    /// <summary>
    /// A folha do pré-pedido para imprimir (spec 2026-12-17-simulador-imprimir-pre-pedido): cabeçalho,
    /// itens de todas as filiais, contatos e prazos, se ele tiver item numa filial do JWT; senão 404. Só leitura.
    /// </summary>
    [HttpGet("pre-pedidos/{numero:long}/impressao")]
    public async Task<IActionResult> ImpressaoDoPrePedido(
        long numero,
        CancellationToken cancellationToken)
    {
        if (!PodeAbrir())
        {
            return StatusCode(
                StatusCodes.Status403Forbidden,
                ApiResponse<object>.Falha("Você não tem acesso ao simulador de preço."));
        }

        var filiais = User.FindAll(GeradorDeToken.ClaimFilial).Select(c => c.Value.Trim()).Distinct().ToList();

        var resultado = await _prePedido.ImpressaoAsync(numero, filiais, cancellationToken);

        if (resultado.Falha)
        {
            return NotFound(ApiResponse<object>.Falha(resultado.Erro!));
        }

        return Ok(ApiResponse<ImpressaoDoPrePedidoDto>.Ok(resultado.Valor!));
    }

    /// <summary>
    /// Os termos de negociação gravados com o pré-pedido (spec 2026-12-29, seção 9), se ele tiver item numa filial do
    /// JWT; senão 404. Sem termo para imprimir, 200 com o <c>motivo</c> e a lista vazia. Só leitura.
    /// </summary>
    [HttpGet("pre-pedidos/{numero:long}/termo")]
    public async Task<IActionResult> TermoDoPrePedido(
        long numero,
        CancellationToken cancellationToken)
    {
        if (!PodeAbrir())
        {
            return StatusCode(
                StatusCodes.Status403Forbidden,
                ApiResponse<object>.Falha("Você não tem acesso ao simulador de preço."));
        }

        var filiais = User.FindAll(GeradorDeToken.ClaimFilial).Select(c => c.Value.Trim()).Distinct().ToList();

        var resultado = await _prePedido.TermosAsync(numero, filiais, cancellationToken);

        if (resultado.Falha)
        {
            return NotFound(ApiResponse<object>.Falha(resultado.Erro!));
        }

        return Ok(ApiResponse<TermosDoPrePedidoDto>.Ok(resultado.Valor!));
    }

    /// <summary>
    /// Exporta UM pré-pedido Liberado para a <c>PCSUGESTAOCOMPRAC/I</c> (etapa 3, spec 7.3), numa transação.
    /// Sem corpo.
    /// <para>200 com <c>tipo</c>: <c>exportado</c>, <c>naoLiberado</c> ou <c>jaTemSugestao</c> — só o primeiro
    /// exportou. 400 produto sem cadastro ou item repetido; 403 rotina; 404 fora das
    /// filiais; 409 banco ocupado, nada exportado.</para>
    /// </summary>
    [HttpPost("pre-pedidos/{numero:long}/exportar")]
    public async Task<IActionResult> ExportarPrePedido(
        long numero,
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

        var filiais = User.FindAll(GeradorDeToken.ClaimFilial).Select(c => c.Value.Trim()).Distinct().ToList();

        var resultado = await _prePedido.ExportarAsync(
            numero,
            matricula,
            filiais,
            cancellationToken);

        if (resultado.Falha)
        {
            return resultado.TipoErro switch
            {
                ResultErrorType.Proibido => StatusCode(StatusCodes.Status403Forbidden, ApiResponse<object>.Falha(resultado.Erro!)),
                ResultErrorType.NaoEncontrado => NotFound(ApiResponse<object>.Falha(resultado.Erro!)),
                ResultErrorType.Conflito => Conflict(ApiResponse<object>.Falha(resultado.Erro!)),
                _ => BadRequest(ApiResponse<object>.Falha(resultado.Erro!)),
            };
        }

        return Ok(ApiResponse<RespostaDaExportacaoDto>.Ok(resultado.Valor!));
    }

    private bool PodeAbrir() =>
        User.FindAll(GeradorDeToken.ClaimRotina)
            .Any(c => c.Value == RotinasDoWinthor.DreGerencial);
}
