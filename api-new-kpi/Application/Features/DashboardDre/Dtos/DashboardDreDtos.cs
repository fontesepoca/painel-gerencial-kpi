using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre.Dtos;

/// <summary>
/// O pedido do dashboard. <c>Comparacao</c> é <c>anterior</c>, <c>ano-anterior</c> ou
/// <c>personalizado</c>. <c>BaseInicio</c>/<c>BaseFim</c> (08/12/2026), quando vêm, SÃO a base —
/// a pessoa a escolhe livre do período principal; sem elas, a base sai da regra da comparação.
/// </summary>
public record FiltroDashboardDto(
    IReadOnlyList<string> Filiais,
    DateOnly DataInicio,
    DateOnly DataFim,
    string Regime,
    string Comparacao,
    bool OcultarBaixas = true,
    IReadOnlyList<decimal>? Fornecedores = null,
    DateOnly? BaseInicio = null,
    DateOnly? BaseFim = null);

/// <summary>Variação contra a base. <c>Percentual</c> em pontos (25 = +25%); nulo se a base é zero.</summary>
public record VariacaoDto(decimal Base, decimal Absoluta, decimal? Percentual);

/// <summary>
/// Um cartão. <c>MaiorEMelhor</c> diz a que lado a cor aponta: receita e lucro, sim; despesa,
/// não. <c>Pendente</c> é o EBITDA, que o DRE não calcula.
/// </summary>
public record KpiDto(
    string Codigo,
    string Rotulo,
    bool MaiorEMelhor,
    bool Pendente,
    decimal? Valor,
    decimal? MargemPercentual,
    VariacaoDto? Variacao);

public record PontoDeSerieDto(
    string Rotulo,
    DateOnly Inicio,
    decimal ReceitaLiquida,
    decimal ResultadoOperacional,
    decimal LucroLiquido,
    decimal? MargemBruta,
    decimal? MargemOperacional,
    decimal? MargemLiquida);

/// <summary><c>PercentualAv</c> no período atual: sobre a Receita Bruta nas cinco deduções, sobre a Líquida no resto.</summary>
public record LinhaDaMatrizDto(
    string ChaveOrdem,
    string Descricao,
    string? Papel,
    bool Calculada,
    bool NaoSoma,
    decimal Atual,
    decimal? Base,
    decimal? VariacaoAbsoluta,
    decimal? VariacaoPercentual,
    decimal? PercentualAv,
    DetalheDisponivelDto? Detalhe);

public record FatiaDeCustoDto(string Descricao, decimal Valor, decimal PercentualDoTotal);

public record ExecutivaDto(
    string Comparacao,
    DateOnly Inicio,
    DateOnly Fim,
    DateOnly? BaseInicio,
    DateOnly? BaseFim,
    IReadOnlyList<KpiDto> Kpis,
    IReadOnlyList<PontoDeSerieDto> Serie,
    IReadOnlyList<LinhaDaMatrizDto> Matriz,
    IReadOnlyList<FatiaDeCustoDto> Composicao,
    IReadOnlyList<string> Avisos,
    DateTimeOffset ApuradoEm,
    long DuracaoMs,
    BaseDto? Base);

/// <summary>Gasto (valor em módulo) de um centro ou conta da análise. Só entra quem tem despesa.</summary>
public record CentroDto(
    string ChaveOrdem,
    string Descricao,
    decimal Atual,
    decimal? Base,
    decimal? VariacaoAbsoluta,
    decimal? VariacaoPercentual,
    decimal PercentualDoTotal,
    DetalheDisponivelDto? Detalhe);

public record CentrosDto(
    string Comparacao,
    DateOnly Inicio,
    DateOnly Fim,
    DateOnly? BaseInicio,
    DateOnly? BaseFim,
    decimal TotalAtual,
    decimal? TotalBase,
    IReadOnlyList<CentroDto> Centros,
    IReadOnlyList<string> Avisos,
    DateTimeOffset ApuradoEm,
    long DuracaoMs,
    BaseDto? Base);

public record BarraDePonteDto(string Rotulo, string? ChaveOrdem, decimal Delta, DetalheDisponivelDto? Detalhe);

/// <summary>Do valor da base ao atual: <c>ValorBase + Σ Barras.Delta = ValorAtual</c>.</summary>
public record PonteDto(string Totalizador, decimal ValorBase, decimal ValorAtual, IReadOnlyList<BarraDePonteDto> Barras);

/// <summary>
/// <c>Nova</c>: a base é zero. <c>Recorrente</c>: a conta tinha valor em pelo menos metade dos
/// meses do período base.
/// </summary>
public record OscilacaoDto(
    string ChaveOrdem,
    string Descricao,
    decimal Atual,
    decimal Base,
    decimal Delta,
    decimal? DeltaPercentual,
    bool Nova,
    bool Recorrente,
    DetalheDisponivelDto? Detalhe);

public record InvestigacaoDto(
    string Comparacao,
    string Analise,
    DateOnly Inicio,
    DateOnly Fim,
    DateOnly? BaseInicio,
    DateOnly? BaseFim,
    /// <summary>A ponte do Lucro Líquido e a do Resultado Operacional (vazio sem período base).</summary>
    IReadOnlyList<PonteDto> Pontes,
    IReadOnlyList<OscilacaoDto> Oscilacoes,
    decimal PisoAbsoluto,
    decimal PisoPercentual,
    IReadOnlyList<string> Avisos,
    DateTimeOffset ApuradoEm,
    long DuracaoMs,
    BaseDto? Base);

/// <summary>
/// As três telas de UMA apuração (08/12/2026). As três pediam a mesma apuração — mesmos filtros,
/// mesma análise, comparar-anos —, e só a montagem mudava; o painel apura uma vez e monta as três,
/// que o front guarda e as abas só leem.
/// </summary>
public record PainelDto(ExecutivaDto Executiva, CentrosDto Centros, InvestigacaoDto Investigacao);
