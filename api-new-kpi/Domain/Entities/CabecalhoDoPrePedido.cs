namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>O cabeçalho de um pré-pedido pelo número (etapa 4, spec 7.1).</summary>
public sealed class CabecalhoDoPrePedido
{
    public long CodPrePedido { get; init; }
    public string Posicao { get; init; } = string.Empty;
    public int CodFornec { get; init; }

    /// <summary>Nulo quando o fornecedor não está na <c>PCFORNEC</c>.</summary>
    public string? Fornecedor { get; init; }

    public int CodPlPag { get; init; }

    /// <summary>A data de emissão do termo impresso pela consulta (spec 2026-12-29, seção 9).</summary>
    public DateTime? DtLanc { get; init; }
    public string? Obs1 { get; init; }
    public string? Obs2 { get; init; }
    public string? Obs3 { get; init; }
}
