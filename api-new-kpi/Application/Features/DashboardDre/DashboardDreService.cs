using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.DashboardDre.Dtos;
using Epoca.Kpi.Api.Application.Features.DreGerencial;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre;

/// <summary>
/// O dashboard do DRE (07/12/2026): três respostas montadas sobre <b>a mesma apuração</b> que a
/// tela do DRE usa. Nada aqui consulta o banco por conta própria — o número só pode ser o da
/// 9815, com as regras da base do login.
///
/// <para>Cada chamada é uma apuração em <c>comparar-anos</c>: o <c>Bloco 0</c> é o período atual e
/// o <c>Bloco 1</c>, a base. O front pede "anterior" e "ano-anterior" em sequência — nunca em
/// paralelo, para não disputar o pool de conexões.</para>
/// </summary>
public sealed class DashboardDreService
{
    // As três telas apuram em C. Custo Principal: é a análise em que o DRE aplica as regras de
    // base (§9 créditos promovidos, §24 8101 depois do RO), então RO e Despesas Operacionais
    // batem com a 9815, e a chaveOrdem de cada linha é a mesma nas três telas.
    private const string AnaliseDaExecutiva = "ccusto-principal";
    private const string AnaliseDosCentros = "ccusto-principal";
    private const string AnaliseDaInvestigacao = "ccusto-principal";

    private readonly DreGerencialService _dre;
    private readonly IDreGerencialRepository _repositorio;
    private readonly IBaseAtual _baseAtual;
    private readonly ILogger<DashboardDreService> _log;

    public DashboardDreService(
        DreGerencialService dre,
        IDreGerencialRepository repositorio,
        IBaseAtual baseAtual,
        ILogger<DashboardDreService> log)
    {
        _dre = dre;
        _repositorio = repositorio;
        _baseAtual = baseAtual;
        _log = log;
    }

    public async Task<Result<ExecutivaDto>> ExecutivaAsync(FiltroDashboardDto f, CancellationToken ct)
    {
        var contasTask = ContasDoEquilibrioAsync(f, ct);
        var lida = await ApurarAsync(f, AnaliseDaExecutiva, ct);
        if (lida.Falha) return Result<ExecutivaDto>.Invalido(lida.Erro!);

        var pe = Equilibrio(f, lida.Valor!, await contasTask);
        return Result<ExecutivaDto>.Ok(MontadorDoDashboard.Executiva(lida.Valor!, f.Comparacao, Base(), pe));
    }

    public async Task<Result<CentrosDto>> CentrosAsync(FiltroDashboardDto f, CancellationToken ct)
    {
        var lida = await ApurarAsync(f, AnaliseDosCentros, ct);
        return lida.Falha
            ? Result<CentrosDto>.Invalido(lida.Erro!)
            : Result<CentrosDto>.Ok(MontadorDoDashboard.Centros(lida.Valor!, f.Comparacao, Base()));
    }

    public async Task<Result<InvestigacaoDto>> InvestigacaoAsync(
        FiltroDashboardDto f,
        decimal? pisoAbsoluto,
        decimal? pisoPercentual,
        CancellationToken ct)
    {
        var lida = await ApurarAsync(f, AnaliseDaInvestigacao, ct);
        if (lida.Falha) return Result<InvestigacaoDto>.Invalido(lida.Erro!);

        return Result<InvestigacaoDto>.Ok(MontadorDoDashboard.Investigacao(
            lida.Valor!, f.Comparacao, AnaliseDaInvestigacao, f.DataInicio, f.DataFim,
            pisoAbsoluto ?? DiagnosticoDeOscilacoes.PisoAbsolutoPadrao,
            pisoPercentual ?? DiagnosticoDeOscilacoes.PisoPercentualPadrao,
            Base()));
    }

    /// <summary>
    /// As três telas de UMA apuração (08/12/2026) — o que o front pede ao clicar em Apurar. As
    /// três análises são a mesma constante, então a leitura serve às três; pedir as três rotas
    /// separadas custaria três apurações iguais, ~5 conexões cada, de um pool de 20.
    /// </summary>
    public async Task<Result<PainelDto>> PainelAsync(FiltroDashboardDto f, CancellationToken ct)
    {
        // As contas do Ponto de Equilíbrio começam JUNTO com a apuração: são duas varreduras
        // de PCLANC a mais (principal e base), e em paralelo não somam no tempo do painel.
        var contasTask = ContasDoEquilibrioAsync(f, ct);
        var lida = await ApurarAsync(f, AnaliseDaInvestigacao, ct);
        if (lida.Falha) return Result<PainelDto>.Invalido(lida.Erro!);

        var pe = Equilibrio(f, lida.Valor!, await contasTask);
        return Result<PainelDto>.Ok(MontadorDoDashboard.Painel(
            lida.Valor!, f.Comparacao, AnaliseDaInvestigacao, f.DataInicio, f.DataFim,
            DiagnosticoDeOscilacoes.PisoAbsolutoPadrao, DiagnosticoDeOscilacoes.PisoPercentualPadrao,
            Base(), pe));
    }

    /// <summary>As contas do principal e da base, ou o motivo de não haver cálculo.</summary>
    private sealed record ContasDoEquilibrio(
        IReadOnlyList<DespesaPorConta>? Atual,
        IReadOnlyList<DespesaPorConta>? Base,
        string? Motivo);

    private async Task<ContasDoEquilibrio> ContasDoEquilibrioAsync(FiltroDashboardDto f, CancellationToken ct)
    {
        // Com fornecedor, o DRE rateia a despesa pela participação dele, e a lista por conta não
        // tem esse rateio: as variáveis sairiam do DRE inteiro e as fixas, do rateado.
        if (f.Fornecedores is { Count: > 0 })
            return new(null, null,
                "Não é calculado com filtro de fornecedor: o DRE rateia as despesas pela participação " +
                "do fornecedor, e a separação em fixas e variáveis é por conta, sem esse rateio.");

        var regime = RegimeDre.Resolver(f.Regime);
        var periodoBase = PeriodosDoDashboard.Resolver(f.DataInicio, f.DataFim, f.Comparacao, f.BaseInicio, f.BaseFim);
        // Pedido inválido: a apuração devolve o erro; aqui só não há o que calcular.
        if (regime is null || periodoBase.Falha) return new(null, null, "Pedido inválido.");

        try
        {
            var atualTask = _repositorio.ObterDespesasPorContaAsync(f.Filiais, f.DataInicio, f.DataFim, regime, ct);
            var baseTask = _repositorio.ObterDespesasPorContaAsync(
                f.Filiais, periodoBase.Valor.Inicio, periodoBase.Valor.Fim, regime, ct);
            await Task.WhenAll(atualTask, baseTask);
            return new(await atualTask, await baseTask, null);
        }
        catch (Exception erro) when (erro is not OperationCanceledException)
        {
            // O cartão é um a mais na tela: se a consulta dele falhar, o painel continua de pé
            // e o cartão diz que não calculou.
            _log.LogError(erro, "Falha ao consultar as contas do Ponto de Equilíbrio.");
            return new(null, null, "Não foi possível consultar as contas do cálculo. Clique em Apurar para tentar de novo.");
        }
    }

    private PontoDeEquilibrioDto Equilibrio(FiltroDashboardDto f, LeituraDaApuracao l, ContasDoEquilibrio c) =>
        c.Atual is null
            ? PontoDeEquilibrio.Indisponivel(c.Motivo ?? "Não calculado.")
            : PontoDeEquilibrio.Calcular(
                l, c.Atual, c.Base, _baseAtual.Base.Regras.CentrosDepoisDoOperacional, f.OcultarBaixas,
                _baseAtual.Base.Regras.PosOperacionaisAntesDoSubTotalDa(AnaliseDaInvestigacao));

    private async Task<Result<LeituraDaApuracao>> ApurarAsync(FiltroDashboardDto f, string analise, CancellationToken ct)
    {
        var periodoBase = PeriodosDoDashboard.Resolver(
            f.DataInicio, f.DataFim, f.Comparacao, f.BaseInicio, f.BaseFim);
        if (periodoBase.Falha) return Result<LeituraDaApuracao>.Invalido(periodoBase.Erro!);

        var filtro = new DespesasFiltroDto(
            f.Filiais, f.DataInicio, f.DataFim, f.Regime, analise,
            Modo: "comparar-anos",
            Anos: null,
            ComparacaoInicio: periodoBase.Valor.Inicio,
            ComparacaoFim: periodoBase.Valor.Fim,
            Fornecedores: f.Fornecedores);

        var apuracao = await _dre.ApurarAsync(filtro, ct);
        return apuracao.Falha
            ? Result<LeituraDaApuracao>.Invalido(apuracao.Erro!)
            : Result<LeituraDaApuracao>.Ok(new LeituraDaApuracao(apuracao.Valor!, f.OcultarBaixas));
    }

    private BaseDto Base() => BaseDto.De(_baseAtual.Base);
}
