namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>O que, nos itens, impede alterar o pré-pedido (D18 da etapa 4).</summary>
public sealed class ImpedimentosDoPrePedido
{
    /// <summary>Itens com bonificação, frete, despesas, ST fora da nota, pauta ou `TIPOCALCST` diferente de 'N'.</summary>
    public int ComExtras { get; init; }

    /// <summary>Produtos repetidos na mesma filial, "codprod/codfilial" separados por vírgula; nulo se nenhum.</summary>
    public string? Repetidos { get; init; }
}
