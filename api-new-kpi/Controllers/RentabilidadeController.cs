using System.Text.Json;
using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Features.Autenticacao;
using Epoca.Kpi.Api.Application.Features.DreGerencial;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;

namespace Epoca.Kpi.Api.Controllers;

/// <summary>
/// Rentabilidade — sub-aba 2.3 da rotina 9815 do Winthor. Só para quem tem a tela (<see cref="Politicas.Rentabilidade"/>:
/// a DRE sozinha não basta) e só com filiais da sessão (<see cref="FiliaisDaSessaoAttribute"/>). As rotas são as da
/// ESPECIFICACAO §4: <c>/opcoes</c>, <c>/busca/{dimensao}</c> e <c>/apuracao</c> (fluxo NDJSON).
/// </summary>
[ApiController]
[Authorize(Policy = Politicas.Rentabilidade)]
[FiliaisDaSessao]
[Route("api/rentabilidade")]
public sealed class RentabilidadeController : ControllerBase
{
    private static readonly byte[] QuebraDeLinha = "\n"u8.ToArray();

    private const string SessaoSemMatricula = "Sua sessão não traz a matrícula. Entre de novo.";
    private const string CodigoInvalido =
        "Há um código que não é número no PCLIB ou nas filiais da sua sessão. Avise o suporte.";

    private readonly RentabilidadeService _servico;
    private readonly DreGerencialService _cadastroDeFiliais;
    private readonly ILogger<RentabilidadeController> _log;
    private readonly JsonSerializerOptions _json;

    public RentabilidadeController(
        RentabilidadeService servico,
        DreGerencialService cadastroDeFiliais,
        ILogger<RentabilidadeController> log,
        IOptions<JsonOptions> json)
    {
        _servico = servico;
        _cadastroDeFiliais = cadastroDeFiliais;
        _log = log;
        // As MESMAS opções das demais respostas: o pacote tem os nomes e formatos que o front já lê.
        _json = json.Value.JsonSerializerOptions;
    }

    /// <summary>
    /// O que a tela precisa para abrir: as filiais da sessão, os 15 tipos de venda, o catálogo de dimensões, o que a pessoa pode
    /// ver e usar (lido do banco agora, para uma mudança de acesso valer sem novo login) e os padrões da 9815.
    /// </summary>
    [HttpGet("opcoes")]
    public async Task<IActionResult> ObterOpcoes(CancellationToken cancellationToken)
    {
        if (SessaoDaRentabilidade.De(User) is not { } sessao)
            return Unauthorized(ApiResponse<object>.Falha(SessaoSemMatricula));

        AcessosDaRentabilidade acessos;
        try
        {
            acessos = await _servico.ObterAcessosAsync(sessao, cancellationToken);
        }
        catch (ArgumentException e)
        {
            return CodigoInvalidoNosAcessos(e, sessao);
        }

        // As filiais saem do cadastro (a janela de filiais da 9815: empresa, unidade, UF) e são cortadas pelas da sessão.
        var cadastro = await _cadastroDeFiliais.ObterFiliaisAsync(cancellationToken);
        var opcoes = OpcoesRentabilidadeDto.Montar(acessos, sessao.Filiais, cadastro);
        if (opcoes.Falha) return RespostaDaFalha(opcoes);

        var fora = sessao.Filiais.Select(FiliaisDaSessao.Normalizar)
            .Except(opcoes.Valor!.Filiais.Select(f => FiliaisDaSessao.Normalizar(f.CodFilial))).ToList();
        if (fora.Count > 0)
            _log.LogInformation("Rentabilidade: filiais {Filiais} da sessão da matrícula {Matricula} não estão no cadastro da tela e ficaram de fora",
                string.Join(",", fora), sessao.Matricula);

        return Ok(ApiResponse<OpcoesRentabilidadeDto>.Ok(opcoes.Valor!));
    }

    /// <summary>
    /// A lupa de uma dimensão: código e nome, até 50, por código exato ou pedaço do nome, já restrita pelos acessos 10, 21 e 22.
    /// Dimensão sem lupa: 404. <c>GET</c> porque a tela chama isto a cada tecla.
    /// </summary>
    [HttpGet("busca/{dimensao}")]
    public async Task<IActionResult> Buscar(string dimensao, [FromQuery] string? q, CancellationToken cancellationToken)
    {
        if (SessaoDaRentabilidade.De(User) is not { } sessao)
            return Unauthorized(ApiResponse<object>.Falha(SessaoSemMatricula));

        Result<IReadOnlyList<ItemDeBusca>> resultado;
        try
        {
            resultado = await _servico.BuscarAsync(dimensao, q, sessao, cancellationToken);
        }
        catch (ArgumentException e)
        {
            return CodigoInvalidoNosAcessos(e, sessao);
        }

        if (resultado.Falha) return RespostaDaFalha(resultado);

        return Ok(ApiResponse<IReadOnlyList<ItemDeBusca>>.Ok(resultado.Valor!));
    }

    /// <summary>
    /// A apuração, em fluxo NDJSON (ESPECIFICACAO_MUITAS_LINHAS §4.2): <c>inicio</c>, <c>cabecalho</c>, <c>linhas</c> em blocos e <c>fim</c>,
    /// com o <c>aguarde</c> a cada 15 s de silêncio; ou <c>falha</c>, em qualquer ponto. Pode levar minutos.
    ///
    /// <para><b>Pedido inválido por si só</b> (sem período, sem agrupamento, dimensão fora do catálogo…) é 400 com a razão,
    /// antes de abrir o fluxo (§4.3). O que só se sabe com os acessos da sessão — lidos do banco — e o que falha na consulta
    /// saem como <c>falha</c> dentro do fluxo.</para>
    ///
    /// <para><b>Cada pacote sai na hora</b> (<c>FlushAsync</c>), e o <c>no-transform</c> impede o Next de comprimir: compressão em
    /// blocos seguraria o batimento, e a conexão pareceria parada justamente quando está trabalhando. Como no lote da DRE.</para>
    /// </summary>
    [HttpPost("apuracao")]
    public async Task Apurar([FromBody] ApuracaoRentabilidadeDto pedido, CancellationToken cancellationToken)
    {
        if (SessaoDaRentabilidade.De(User) is not { } sessao)
        {
            await Recusar(StatusCodes.Status401Unauthorized, SessaoSemMatricula, cancellationToken);
            return;
        }

        var previa = PedidoRentabilidade.De(pedido, veEstoque: false);
        if (previa.Falha)
        {
            await Recusar(StatusCodes.Status400BadRequest, previa.Erro!, cancellationToken);
            return;
        }

        Response.ContentType = "application/x-ndjson; charset=utf-8";
        Response.Headers.CacheControl = "no-store, no-transform";
        HttpContext.Features.Get<IHttpResponseBodyFeature>()?.DisableBuffering();

        async Task Escrever(PacoteDaApuracao pacote)
        {
            await JsonSerializer.SerializeAsync(Response.Body, pacote, _json, cancellationToken);
            await Response.Body.WriteAsync(QuebraDeLinha, cancellationToken);
            await Response.Body.FlushAsync(cancellationToken);
        }

        try
        {
            await foreach (var pacote in _servico.ApurarAsync(pedido, sessao, cancellationToken))
                await Escrever(pacote);
        }
        catch (Exception e) when (!cancellationToken.IsCancellationRequested)
        {
            // Depois do primeiro byte não há mais status a mudar: o erro vai como pacote, e a tela mostra a mensagem.
            _log.LogError(e, "Fluxo da apuração da Rentabilidade interrompido");
            await Escrever(PacoteDaApuracao.Falha("A apuração parou por um erro no servidor."));
        }
    }

    private async Task Recusar(int status, string mensagem, CancellationToken cancellationToken)
    {
        Response.StatusCode = status;
        await Response.WriteAsJsonAsync(ApiResponse<object>.Falha(mensagem), _json, cancellationToken);
    }

    private ObjectResult RespostaDaFalha<T>(Result<T> resultado)
    {
        var resposta = ApiResponse<object>.Falha(resultado.Erro!);
        return resultado.TipoErro switch
        {
            ResultErrorType.NaoEncontrado => NotFound(resposta),
            ResultErrorType.Proibido => StatusCode(StatusCodes.Status403Forbidden, resposta),
            ResultErrorType.Conflito => Conflict(resposta),
            _ => BadRequest(resposta),
        };
    }

    private ObjectResult CodigoInvalidoNosAcessos(ArgumentException e, SessaoDaRentabilidade sessao)
    {
        _log.LogError(e, "Rentabilidade: código inválido nos acessos da matrícula {Matricula}", sessao.Matricula);
        return StatusCode(StatusCodes.Status500InternalServerError, ApiResponse<object>.Falha(CodigoInvalido));
    }
}
