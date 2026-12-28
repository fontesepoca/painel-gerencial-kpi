namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>Um campo que se pode contar sem repetir, com o nome dele no SQL da apuração (<c>CODCLI</c>).</summary>
public sealed record Contagem(string Campo, string Rotulo);

/// <summary>
/// O que uma coluna calculada pode usar (ESPECIFICACAO_COLUNAS_CALCULADAS §4.3). É uma lista fechada: o que não está aqui
/// não é lido, não é gravado e não entra no SQL.
/// </summary>
public static class CatalogoDaConta
{
    /// <summary>O começo da chave de uma contagem no resultado: <c>CONT_CODCLI</c>.</summary>
    public const string PrefixoDaContagem = "CONT_";

    /// <summary>Os 25 campos do "Contar" da 9815, na ordem da janela dela.</summary>
    public static IReadOnlyList<Contagem> Contagens { get; } =
    [
        new("CODCLI", "Clientes"),
        new("CODCLIPRINC", "Clientes princ."),
        new("CODRAMO", "Ramos"),
        new("CODGERENTE", "Ger. gerais"),
        new("CODGA", "Ger. de área"),
        new("CODRCA", "RCAs"),
        new("CODCIDADE", "Cidades"),
        new("CODPRACA", "Praças"),
        new("CODROTA", "Rotas"),
        new("NUMREGIAO", "Regiões"),
        new("UF", "UFs"),
        new("CODMOTORISTA", "Motoristas"),
        new("CODPROD", "Mix"),
        new("CODEPTO", "Departamentos"),
        new("CODSEC", "Seções"),
        new("CODCATEGORIA", "Categorias"),
        new("CODSUBCATEGORIA", "Subcategorias"),
        new("COD_COMPRADOR", "Compradores"),
        new("CODFORNEC", "Fornecedores"),
        new("COD_FORN_PRINC", "Fornec. princ."),
        new("CODCOB", "Cobranças"),
        new("CODPLPAG", "Planos de pag."),
        new("NUMPED", "Pedidos"),
        new("NUMNOTA", "Notas"),
        new("CODEMITENTE", "Emitentes"),
    ];

    /// <summary>
    /// As colunas da grade que entram numa conta: as 19 da janela da 9815 e o <c>VLST_LIQ</c>, que ela não lista mas aceita, e
    /// que há gente usando. O nome no SQL é o da chave, sem diferenciar maiúsculas.
    /// </summary>
    public static IReadOnlyList<Coluna> Colunas { get; } =
    [
        .. new[]
        {
            "RECEITA_BRUTA", "ABAT_DESC", "Perc_Desc", "DEVOLUCAO", "Perc_Dev", "RECEITA_LIQUIDA", "VLST_LIQ", "CMV", "CMV_DEV",
            "CMV_LIQ", "LB", "PERC_LB", "MKP", "PzMedio", "QDE", "QDECX", "QDE_DEV", "QDE_BNF", "pesobruto", "liv_deb",
        }.Select(chave => CatalogoDeColunas.Metricas.Single(c => c.Chave == chave)),
    ];

    public static Contagem? ContagemPor(string? campo) =>
        Contagens.FirstOrDefault(c => string.Equals(c.Campo, campo, StringComparison.OrdinalIgnoreCase));

    /// <summary>Uma das <see cref="Colunas"/> ou, só na web, a CBS e o IBS. Reconhecidas em qualquer base, mas oferecidas só na que os desconta.</summary>
    public static Coluna? ColunaPor(string? nome) =>
        Colunas.Concat(CbsEIbs.Colunas).FirstOrDefault(c => string.Equals(c.Chave, nome, StringComparison.OrdinalIgnoreCase));

    /// <summary>A coluna do resultado que traz a contagem. A tela a usa nas contas e não a mostra.</summary>
    public static Coluna ColunaDa(Contagem contagem) =>
        new(PrefixoDaContagem + contagem.Campo, contagem.Rotulo, TipoDeColuna.Quantidade, 0, null);
}
