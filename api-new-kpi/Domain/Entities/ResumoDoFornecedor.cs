namespace Epoca.Kpi.Api.Domain.Entities;

// O resumo do fornecedor no Relatório Pré-Compra (spec 2026-12-18-simulador-resumo-do-fornecedor).
// Uma classe por consulta de ResumoDoFornecedorQueries; as propriedades têm os nomes dos aliases.

/// <summary>Resumo Faturamento e Verbas / Estoque: uma linha do data mart por filial.</summary>
public class FaturamentoDoResumo
{
    public string CodFilial { get; init; } = string.Empty;
    /// <summary>O prazo de FNC_PRAZO_PG_FORNEC, o do estoque máximo (a função devolve texto: "90").</summary>
    public string? Prazo { get; init; }
    public decimal VlRecebVenc { get; init; }
    public decimal VlRecebAberto { get; init; }
    public decimal VlCustoRep { get; init; }
    public decimal VlPrVenda { get; init; }
    public decimal MesesEst { get; init; }
    public decimal MesesEstGer { get; init; }

    public decimal VlVendAtual { get; init; }
    public decimal VlVendAnt1 { get; init; }
    public decimal VlVendAnt2 { get; init; }
    public decimal VlVendAnt3 { get; init; }
    public decimal CmvAtual { get; init; }
    public decimal CmvAnt1 { get; init; }
    public decimal CmvAnt2 { get; init; }
    public decimal CmvAnt3 { get; init; }
    public decimal PercLbAtual { get; init; }
    public decimal PercLbAnt1 { get; init; }
    public decimal PercLbAnt2 { get; init; }
    public decimal PercLbAnt3 { get; init; }
    public decimal PercLbGerAtual { get; init; }
    public decimal PercLbGerAnt1 { get; init; }
    public decimal PercLbGerAnt2 { get; init; }
    public decimal PercLbGerAnt3 { get; init; }
    public decimal PesoAtual { get; init; }
    public decimal PesoAnt1 { get; init; }
    public decimal PesoAnt2 { get; init; }
    public decimal PesoAnt3 { get; init; }
    public decimal AgregadoAtual { get; init; }
    public decimal AgregadoAnt1 { get; init; }
    public decimal AgregadoAnt2 { get; init; }
    public decimal AgregadoAnt3 { get; init; }
    public decimal AgregadoGerAtual { get; init; }
    public decimal AgregadoGerAnt1 { get; init; }
    public decimal AgregadoGerAnt2 { get; init; }
    public decimal AgregadoGerAnt3 { get; init; }
    public decimal PercCktAtual { get; init; }
    public decimal PercCktAnt1 { get; init; }
    public decimal PercCktAnt2 { get; init; }
    public decimal PercCktAnt3 { get; init; }
}

/// <summary>Resumo Estoque: filial × ICMS × PIS/COFINS.</summary>
public class EstoqueDoResumo
{
    public string CodFilial { get; init; } = string.Empty;
    public string Icms { get; init; } = string.Empty;
    public string PisCofins { get; init; } = string.Empty;
    public decimal VlCustoRep { get; init; }
    public decimal VlPrVenda { get; init; }
}

/// <summary>Resumo Impostos: filial × tipo de operação × PIS/COFINS, nos 3 meses.</summary>
public class ImpostoDoResumo
{
    public string CodFilial { get; init; } = string.Empty;
    public string? TipoOp { get; init; }
    public string? CstPisCof { get; init; }
    public decimal? LbIdeal { get; init; }

    public decimal VlFatAtual { get; init; }
    public decimal VlCustoFinAtual { get; init; }
    public decimal? PLbAtual { get; init; }
    public decimal StAtual { get; init; }
    public decimal? PStAtual { get; init; }
    public decimal VlPisCofAtual { get; init; }
    public decimal? PPisCofAtual { get; init; }

    public decimal VlFatAnt1 { get; init; }
    public decimal VlCustoFinAnt1 { get; init; }
    public decimal? PLbAnt1 { get; init; }
    public decimal StAnt1 { get; init; }
    public decimal? PStAnt1 { get; init; }
    public decimal VlPisCofAnt1 { get; init; }
    public decimal? PPisCofAnt1 { get; init; }

    public decimal VlFatAnt2 { get; init; }
    public decimal VlCustoFinAnt2 { get; init; }
    public decimal? PLbAnt2 { get; init; }
    public decimal StAnt2 { get; init; }
    public decimal? PStAnt2 { get; init; }
    public decimal VlPisCofAnt2 { get; init; }
    public decimal? PPisCofAnt2 { get; init; }
}

/// <summary>Os meses de estoque em quantidade: o disponível e a venda dos 3 meses fechados, por filial.</summary>
public class GiroDoResumo
{
    public string CodFilial { get; init; } = string.Empty;
    public decimal Disp { get; init; }
    public decimal Venda3m { get; init; }
}

/// <summary>O que o repositório leu para o resumo de UM fornecedor.</summary>
public record ResumoLido(
    IReadOnlyList<FaturamentoDoResumo> Faturamento,
    IReadOnlyList<EstoqueDoResumo> Estoque,
    IReadOnlyList<ImpostoDoResumo> Impostos,
    IReadOnlyList<GiroDoResumo> Giro);
