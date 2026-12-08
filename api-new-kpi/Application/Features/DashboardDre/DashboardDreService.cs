using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.DashboardDre.Dtos;
using Epoca.Kpi.Api.Application.Features.DreGerencial;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;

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
    private readonly IBaseAtual _baseAtual;

    public DashboardDreService(DreGerencialService dre, IBaseAtual baseAtual)
    {
        _dre = dre;
        _baseAtual = baseAtual;
    }

    public async Task<Result<ExecutivaDto>> ExecutivaAsync(FiltroDashboardDto f, CancellationToken ct)
    {
        var lida = await ApurarAsync(f, AnaliseDaExecutiva, ct);
        return lida.Falha
            ? Result<ExecutivaDto>.Invalido(lida.Erro!)
            : Result<ExecutivaDto>.Ok(MontadorDoDashboard.Executiva(lida.Valor!, f.Comparacao, Base()));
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

        var l = lida.Valor!;
        var pa = pisoAbsoluto ?? DiagnosticoDeOscilacoes.PisoAbsolutoPadrao;
        var pp = pisoPercentual ?? DiagnosticoDeOscilacoes.PisoPercentualPadrao;
        var atual = l.Periodos(0);
        var basep = l.Periodos(1);

        return Result<InvestigacaoDto>.Ok(new InvestigacaoDto(
            f.Comparacao, AnaliseDaInvestigacao,
            atual.Count == 0 ? f.DataInicio : atual.Min(p => p.DataInicio),
            atual.Count == 0 ? f.DataFim : atual.Max(p => p.DataFim),
            basep.Count == 0 ? null : basep.Min(p => p.DataInicio),
            basep.Count == 0 ? null : basep.Max(p => p.DataFim),
            PonteDeVariacao.Ambas(l),
            DiagnosticoDeOscilacoes.Calcular(l, pa, pp, DiagnosticoDeOscilacoes.LimitePadrao),
            pa, pp,
            l.Apuracao.Avisos, l.Apuracao.ApuradoEm, l.Apuracao.DuracaoMs, Base()));
    }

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
