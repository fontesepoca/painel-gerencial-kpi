namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// A CBS e o IBS descontados da Receita Líquida e do Lucro Bruto, como o ST (DIVERGENCIAS nº 10). Só na base com a regra
/// <c>DescontaCbsIbs</c>.
///
/// <para><b>A 9815 não os conhece.</b> Os <see cref="BlocosDaRentabilidade"/> continuam sendo a cópia do SQL dela, e a regra entra aqui,
/// sobre o texto já montado: desligada, o SQL é o da 9815, letra por letra.</para>
/// </summary>
public static class CbsEIbs
{
    /// <summary>As duas colunas da grade. Ficam fora do <see cref="CatalogoDeColunas.Metricas"/>, que é a grade da 9815.</summary>
    public static IReadOnlyList<Coluna> Colunas { get; } =
    [
        new("VLCBS_LIQ", "CBS Líq.", TipoDeColuna.Valor, 2, null),
        new("VLIBS_LIQ", "IBS Líq.", TipoDeColuna.Valor, 2, null),
    ];

    /// <summary>A lista com as duas logo depois do ST.</summary>
    public static IEnumerable<Coluna> DepoisDoSt(IEnumerable<Coluna> colunas) =>
        colunas.SelectMany(c => c.Chave == "VLST_LIQ" ? [c, .. Colunas] : new[] { c });

    /// <summary>
    /// O que cada ramo projeta logo depois do ST, na mesma posição em todos: num UNION ALL é ela que casa as colunas. O
    /// <c>PCMOV</c> e o <c>PCPEDI</c> guardam o imposto por unidade, como o ST.
    /// </summary>
    private static readonly (string DoSt, string Novas)[] Ramos =
    [
        // devolução: nela o Winthor deixa a VLIBS zerada e grava o IBS só nas partes do estado e do município (medido em 28/12/2026)
        (StDaDevolucao,
            "0 as VLCBS, (nvl(MV.vlcbs,0) * MV.qt) as VLCBS_DEV, 0 as VLIBS, (nvl(nullif(MV.vlibs,0), nvl(MV.vibsuf,0)+nvl(MV.vibsmun,0)) * MV.qt) as VLIBS_DEV,"),
        // faturamento
        ("( (nvl(MV.st,0)+nvl(MVC.vlfecp,0)) * MV.qt) VLST, 0 as VLST_DEV,",
            "(nvl(MV.vlcbs,0) * MV.qt) as VLCBS, 0 as VLCBS_DEV, (nvl(MV.vlibs,0) * MV.qt) as VLIBS, 0 as VLIBS_DEV,"),
        // venda
        ("( (nvl(IPED.st,0) + nvl(IPED.vlfecp,0) ) * IPED.qt) VLST, 0 as VLST_DEV,",
            "(nvl(IPED.vlcbs,0) * IPED.qt) as VLCBS, 0 as VLCBS_DEV, (nvl(IPED.vlibs,0) * IPED.qt) as VLIBS, 0 as VLIBS_DEV,"),
        // estoque
        ("0 as VLST, 0 as VLST_DEV,", Zerados),
    ];

    private const string StDaDevolucao = "0 as VLST, ( (nvl(MV.st,0)+nvl(MVC.vlfecp,0)) * MV.qt) as VLST_DEV,";
    private const string Zerados = "0 as VLCBS, 0 as VLCBS_DEV, 0 as VLIBS, 0 as VLIBS_DEV,";

    /// <summary>O SQL da apuração com as duas colunas e o desconto delas.</summary>
    /// <param name="sql">o SQL da 9815, já montado.</param>
    /// <param name="porVenda">
    /// a análise por Venda, que lê os pedidos. Eles vêm sem a CBS e o IBS (medido em 28/12/2026), então os da devolução ficam de fora:
    /// devolvê-los somaria à receita um imposto que não saiu dela.
    /// </param>
    public static string Descontar(string sql, bool porVenda)
    {
        // Um ramo que ficasse sem as colunas desencontraria o UNION ALL: todo VLST_DEV projetado tem de ter sido achado.
        var projetados = Contar(sql, " as VLST_DEV,");
        var achados = 0;
        foreach (var (doSt, novas) in Ramos)
        {
            achados += Contar(sql, doSt);
            sql = sql.Replace(doSt, $"{doSt} {(porVenda && doSt == StDaDevolucao ? Zerados : novas)}", StringComparison.Ordinal);
        }
        if (achados != projetados) throw Desencontro("o ST dos ramos", projetados, achados);

        // O agregador: a soma de cada um, e os dois fora da Receita Líquida.
        sql = Depois(sql, "- (sum(NVL(VLST,0)) - sum(NVL(VLST_DEV,0)))", " - (sum(NVL(VLCBS,0)) - sum(NVL(VLCBS_DEV,0))) - (sum(NVL(VLIBS,0)) - sum(NVL(VLIBS_DEV,0)))");
        sql = Depois(sql, "as VLST_LIQ,", " sum(NVL(VLCBS,0)) - sum(NVL(VLCBS_DEV,0)) as VLCBS_LIQ, sum(NVL(VLIBS,0)) - sum(NVL(VLIBS_DEV,0)) as VLIBS_LIQ,");
        // O SELECT médio: o Lucro Bruto, as duas faixas do % LB e o % MKP refazem a conta cada um.
        sql = Depois(sql, "- VLST_LIQ", " - VLCBS_LIQ - VLIBS_LIQ", vezes: 4);
        sql = Depois(sql, ",VLST_LIQ,", " VLCBS_LIQ, VLIBS_LIQ,");
        // E o externo.
        return Depois(sql, "Perc_Part,  VLST_LIQ,", " VLCBS_LIQ, VLIBS_LIQ,");
    }

    /// <summary>Põe um texto depois de outro, que tem de aparecer exatamente <paramref name="vezes"/> vezes.</summary>
    private static string Depois(string sql, string trecho, string novo, int vezes = 1)
    {
        var achados = Contar(sql, trecho);
        return achados == vezes ? sql.Replace(trecho, trecho + novo, StringComparison.Ordinal) : throw Desencontro(trecho, vezes, achados);
    }

    private static int Contar(string sql, string trecho) => sql.Split(trecho).Length - 1;

    private static InvalidOperationException Desencontro(string trecho, int esperados, int achados) =>
        new($"O desconto de CBS e IBS esperava {esperados} de \"{trecho}\" no SQL e achou {achados}: o texto dos blocos mudou.");
}
