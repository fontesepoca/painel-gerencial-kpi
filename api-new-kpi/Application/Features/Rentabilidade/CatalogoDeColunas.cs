namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

public enum TipoDeColuna { Texto, Valor, Percentual, Quantidade, Dias }

/// <summary>
/// Uma coluna de métrica da grade. <c>Acesso</c> é o <c>codcontrole</c> do PCCONTROI (rotina 9815)
/// que libera a coluna; <c>null</c> = livre. <c>Casas</c> são as da grade Delphi (print do R01 e do R55).
/// </summary>
public sealed record Coluna(string Chave, string Rotulo, TipoDeColuna Tipo, int Casas, int? Acesso);

/// <summary>
/// As colunas depois das de agrupamento, na ordem e com as chaves do SELECT externo do R01.
/// Rótulos = os do print/exportação (R01 e R22); exceções: "Preço caixa" e "Preço unit." (decisão de
/// 17/12/2026, §10.13: a web mantém Pr.CX como "Preço caixa").
/// Nos tipos Venda/"Só devolução" a 9815 troca "Fat." por "Ven." em QDE e QDE CX — isso é do serviço.
/// </summary>
public static class CatalogoDeColunas
{
    private static Coluna V(string chave, string rotulo, int? acesso = null)
        => new(chave, rotulo, TipoDeColuna.Valor, 2, acesso);
    private static Coluna P(string chave, string rotulo, int? acesso = null)
        => new(chave, rotulo, TipoDeColuna.Percentual, 3, acesso);
    private static Coluna Q(string chave, string rotulo, int casas)
        => new(chave, rotulo, TipoDeColuna.Quantidade, casas, null);

    /// <summary>As chaves de que o montador depende para encaixar o estoque na grade (<c>ComEstoque</c>).</summary>
    public const string ChaveQdeCx = "QDECX";
    public const string ChaveQdeBnf = "QDE_BNF";

    public static IReadOnlyList<Coluna> Metricas { get; } =
    [
        V("RECEITA_BRUTA", "Receita Bruta"),
        Q(ChaveQdeCx, "QDE CX Fat.", 2),
        Q("QDE", "QDE Fat.", 0),
        V("ABAT_DESC", "Abat./Desc."),
        P("Perc_Desc", "% Desc."),
        V("DEVOLUCAO", "Devolução"),
        Q("QDE_DEV", "QDE Dev.", 0),
        P("Perc_Dev", "% Dev."),
        V("RECEITA_LIQUIDA", "Receita Líq."),
        P("Perc_Part", "% P. RL"),
        V("VLST_LIQ", "ST Liq."),
        V("CMV", "CMV", 15),
        V("CMV_DEV", "CMV Dev.", 15),
        V("CMV_LIQ", "CMV Liq.", 15),
        V("LB", "Lucro Bruto", 15),
        P("PERC_LB", "% LB", 15),
        P("MKP", "% MKP", 15),
        new("PzMedio", "Pz. Médio", TipoDeColuna.Dias, 0, null),
        Q(ChaveQdeBnf, "QDE BNF", 0),
        V("liv_deb", "Bonificação"),
        V("PUNIT_MED", "Preço unit."),
        Q("pesobruto", "Peso Br.", 2),
        V("PUNIT_MED_CX", "Preço caixa"),
        P("LB_DE", "%LB-%DE", 17),
    ];

    /// <summary>Colunas do bloco de estoque (R22), que vêm antes/entre as de métrica na grade. Acesso 20.</summary>
    public static IReadOnlyList<Coluna> Estoque { get; } =
    [
        new("vlestoque", "Vl.Estoque", TipoDeColuna.Valor, 2, 20),
        new("QDE_EST", "QDE Est.", TipoDeColuna.Quantidade, 0, 20),
        new("Perc_Part_est", "% P. Est.", TipoDeColuna.Percentual, 3, 20),
    ];
}
