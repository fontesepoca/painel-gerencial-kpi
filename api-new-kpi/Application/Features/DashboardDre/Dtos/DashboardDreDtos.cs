using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.Autenticacao;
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
    DateOnly? BaseFim = null) : IPedidoComFiliais;

/// <summary>Variação contra a base. <c>Percentual</c> em pontos (25 = +25%); nulo se a base é zero.</summary>
public record VariacaoDto(decimal Base, decimal Absoluta, decimal? Percentual);

/// <summary>
/// Um cartão. <c>MaiorEMelhor</c> diz a que lado a cor aponta: receita e lucro, sim; despesa,
/// não. <c>Pendente</c> é o cartão sem número — hoje, o Ponto de Equilíbrio quando não pôde ser
/// calculado, com o motivo em <c>Nota</c>.
/// </summary>
public record KpiDto(
    string Codigo,
    string Rotulo,
    bool MaiorEMelhor,
    bool Pendente,
    decimal? Valor,
    decimal? MargemPercentual,
    VariacaoDto? Variacao,
    string? Nota = null);

/// <summary>
/// Um lado (principal ou base) do Ponto de Equilíbrio. Valores de despesa em MÓDULO (gasto).
/// <c>Conciliacao</c> é o que as Despesas Operacionais do DRE têm e a lista de contas fixas não
/// explica — entra nas fixas, porque fixas = despesas operacionais − variáveis.
/// Percentuais em pontos (52 = 52%).
/// </summary>
public record LadoDoEquilibrioDto(
    decimal ReceitaLiquida,
    decimal LucroBruto,
    decimal Cmv,
    decimal DespesasOperacionais,
    decimal Variaveis,
    decimal Fixas,
    decimal Conciliacao,
    decimal MargemDeContribuicao,
    decimal? IndiceDeContribuicao,
    decimal? PontoDeEquilibrio,
    decimal? MargemDeSeguranca);

/// <summary>
/// Uma conta usada no cálculo. <c>Classificacao</c> é <c>fixa</c> ou <c>variavel</c>;
/// <c>SemMarcacao</c> diz que o <c>PCCONTA.FIXAVARIAVEL</c> está em branco e a conta contou como
/// fixa por padrão. Valores em módulo; <c>Base</c> é nulo quando não há período base.
/// </summary>
public record ContaDoEquilibrioDto(
    long CodConta,
    string Conta,
    string Classificacao,
    bool SemMarcacao,
    decimal Atual,
    decimal? Base);

/// <summary>O Ponto de Equilíbrio (08/12/2026) — o cartão e o modal "Ver contas do cálculo".</summary>
public record PontoDeEquilibrioDto(
    bool Disponivel,
    string? Motivo,
    LadoDoEquilibrioDto? Atual,
    LadoDoEquilibrioDto? Base,
    VariacaoDto? Variacao,
    IReadOnlyList<ContaDoEquilibrioDto> Contas);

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
    BaseDto? Base,
    PontoDeEquilibrioDto? PontoDeEquilibrio = null);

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
