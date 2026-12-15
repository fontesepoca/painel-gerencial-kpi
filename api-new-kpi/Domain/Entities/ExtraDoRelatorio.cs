namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>
/// Os campos do "9815 - Relatório Pré-Compra" que a grade do simulador não tem, por produto e
/// filial (plano 2026-12-15, Task 2). As expressões são as da consulta da apuração do tracer
/// (<c>docs/rotinas/simulador-preco/referencia/tracer-9815-impressao-2026-12-15.txt</c>); o que
/// a grade já mostra sai no papel com o valor da grade, nunca daqui.
/// </summary>
public class ExtraDoRelatorio
{
    public string CodFilial { get; init; } = string.Empty;
    public decimal CodProd { get; init; }
    public decimal PesoBruto { get; init; }
    public decimal QtUnitCx { get; init; }
    public decimal? QtTotPal { get; init; }
    public decimal? AlturaPal { get; init; }
    public decimal? LastroPal { get; init; }
    public decimal CapacidadePicking { get; init; }
    public decimal? Repos { get; init; }
    public string PisCofins { get; init; } = string.Empty;
    public string? Icms { get; init; }
    public decimal? PercCkt { get; init; }
    /// <summary>O "Cla" da 9815: <c>NVL(PF.CLASSE, P.CLASSE)</c> — não é a curva ABC da grade.</summary>
    public string? Classe { get; init; }
    public decimal ValorUltEnt { get; init; }
    public decimal? QtUltEnt { get; init; }
    public DateTime? DtUltEnt { get; init; }
    public decimal CustoFin { get; init; }
    public decimal Pendente { get; init; }
    public decimal Transito { get; init; }
    public decimal QtAvaria { get; init; }
    public decimal QtFuro { get; init; }
    public decimal QtVencido { get; init; }
    public decimal? PrVenda { get; init; }
    public decimal? Margem { get; init; }
    public decimal? PrecoSugFornec { get; init; }
    public decimal? PrConcorrente { get; init; }
}
