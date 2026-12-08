namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>
/// A despesa de C. Custo Principal aberta por CONTA, com a marcação fixa/variável do cadastro
/// (<c>PCCONTA.FIXAVARIAVEL</c>) — o insumo do Ponto de Equilíbrio do dashboard (08/12/2026).
///
/// <para>Sai da MESMA consulta da apuração (<c>ConsultasPorConta</c>), então as chaves e flags
/// são as de <see cref="DespesaDre"/>: é por elas que se sabe se o lançamento caiu nas despesas
/// operacionais.</para>
/// </summary>
public class DespesaPorConta
{
    /// <summary>A chave da análise: o centro de custo principal (ou a conta, no bloco órfão).</summary>
    public string GrupoConta { get; init; } = string.Empty;

    public string? ContaSubida { get; init; }
    public string AntesRo { get; init; } = "N";
    public string AntesLl { get; init; } = "N";
    public string AntesLf { get; init; } = "N";
    public string MesAno { get; init; } = string.Empty;

    /// <summary><c>decimal</c> como em <see cref="DetalheDre.CodConta"/>: é o tipo que o ODP.NET entrega para NUMBER.</summary>
    public decimal CodConta { get; init; }
    public string Conta { get; init; } = string.Empty;

    /// <summary>
    /// <c>PCCONTA.FIXAVARIAVEL</c> como está no cadastro: <c>F</c>, <c>V</c> ou nulo. Conferido em
    /// 08/12/2026: o cadastro da Época tem marcações contraditórias, e o Gabriel decidiu usá-lo
    /// assim mesmo, mostrando na tela o que foi considerado.
    /// </summary>
    public string? FixaVariavel { get; init; }

    /// <summary>Valor do período. Despesa vem negativa, como em <see cref="DespesaDre"/>.</summary>
    public decimal VlRealizado { get; init; }

    /// <summary>A parte de baixa estornada ou da rotina 737 — ver <see cref="DespesaDre.VpagoOcultavel"/>.</summary>
    public decimal VpagoOcultavel { get; init; }
}
