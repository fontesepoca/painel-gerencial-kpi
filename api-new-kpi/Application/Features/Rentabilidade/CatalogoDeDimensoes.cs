namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>Como o filtro de uma dimensão é digitado na tela.</summary>
public enum TipoDeFiltro { Nenhum, Codigos, Decimal }

/// <summary>Os quatro ramos da apuração. O estoque só entra quando nenhuma dimensão o esconde.</summary>
public enum Ramo { Faturamento, Venda, Devolucao, Estoque }

/// <summary>
/// Uma dimensão de agrupamento da 9815.
/// <c>Colunas</c> são as do SELECT/GROUP BY, com o nome exato do monitor.
/// <c>ExpressaoDoFiltro</c> é a coluna filtrada em cada ramo (o filtro vale mesmo sem a dimensão marcada).
/// Dimensão sem ramo no dicionário não filtra naquele ramo.
/// O ramo <c>Estoque</c> só tem as quatro expressões que o SELECT do <c>pchistest</c> recebe na 9815 (UBase.pas:16444-16461:
/// produto, comprador, fornecedor e fornecedor principal); o CFOP também filtra o estoque, mas por subconsulta no PCMOV, que
/// o montador escreve à parte. O restante não chega ao estoque.
/// </summary>
public sealed record Dimensao(
    string Chave,
    int Codigo,
    string Rotulo,
    int Posicao,
    IReadOnlyList<string> Colunas,
    TipoDeFiltro Filtro,
    IReadOnlyDictionary<Ramo, string> ExpressaoDoFiltro,
    bool EscondeEstoque,
    string? Pai = null);

/// <summary>
/// As 37 dimensões da 9815 e suas subopções, na ORDEM FIXA da grade (UBase.pas, bloco de
/// agrupamento — não a ordem do clique).
///
/// Numeração (<c>Codigo</c>): é a do print R00. Três pontos pedem atenção:
///  • o print numera DIA SEMANA e CLASSE com "25"; o 8 não aparece em lugar nenhum. Aqui a Classe
///    fica com o 8 (único número livre), para os 37 códigos serem únicos. É só rótulo — a ordem
///    das colunas vem de <c>Posicao</c>;
///  • CARREGAMENTO (<c>ckRentCarreg</c>, NUMCAR) existe no fonte mas não aparece no print, nem com o
///    Tempo Real ligado, e nenhum cenário o usa: fica FORA deste catálogo (o print tem exatamente
///    37 linhas numeradas, e Carregamento não é uma delas). Onde ele está foi visto no R08: a caixa
///    "DET. CARREGAMENTO" só aparece, ao lado do 29, depois de marcar o FCont (MEDICOES.md, R08 e R09);
///  • subopções (CNPJ, Categoria do cliente, CPF) não têm número próprio; usam 71, 72 e 171
///    (7.1, 7.2 e 17.1). O "Exclusivo" do fornecedor principal não é dimensão: é um modo do filtro
///    de fornecedor principal (tab_ger_fornec_exclusivo) e não tem coluna de agrupamento.
/// </summary>
public static class CatalogoDeDimensoes
{
    // As chaves que o montador consulta por nome: renomear uma aqui quebra a compilação, e não o SQL em silêncio.
    public const string ChaveData = "data";
    public const string ChaveCfop = "cfop";
    public const string ChaveIcms = "icms";
    public const string ChaveTributacao = "tributacao";
    public const string ChavePedido = "pedido";
    public const string ChaveNf = "nf";

    /// <summary>
    /// As dimensões que o comparativo de períodos recusa: quase nunca se repetem de um período para o outro, e cada linha teria um lado
    /// só (ESPECIFICACAO_COMPARATIVO §4.2). A tela repete a lista em <c>lib/rentabilidade/pedidoComparado.ts</c>.
    /// </summary>
    public static IReadOnlySet<string> SemComparacao { get; } =
        new HashSet<string>(StringComparer.Ordinal) { ChaveData, ChavePedido, ChaveNf };

    private static readonly IReadOnlyDictionary<Ramo, string> SemFiltro = new Dictionary<Ramo, string>();

    private static IReadOnlyDictionary<Ramo, string> Em(string faturamento, string? venda = null,
        string? devolucao = null, string? estoque = null)
    {
        var d = new Dictionary<Ramo, string> { [Ramo.Faturamento] = faturamento };
        if (venda is not null) d[Ramo.Venda] = venda;
        if (devolucao is not null) d[Ramo.Devolucao] = devolucao;
        if (estoque is not null) d[Ramo.Estoque] = estoque;
        return d;
    }

    private static Dimensao D(string chave, int codigo, string rotulo, int posicao, string[] colunas,
        TipoDeFiltro filtro, IReadOnlyDictionary<Ramo, string>? expr, bool escondeEstoque, string? pai = null)
        => new(chave, codigo, rotulo, posicao, colunas, filtro, expr ?? SemFiltro, escondeEstoque, pai);

    private static Dimensao Cod(string chave, int codigo, string rotulo, int posicao, string[] colunas,
        IReadOnlyDictionary<Ramo, string> expr, bool escondeEstoque)
        => D(chave, codigo, rotulo, posicao, colunas, TipoDeFiltro.Codigos, expr, escondeEstoque);

    private static Dimensao Sem(string chave, int codigo, string rotulo, int posicao, string[] colunas,
        bool escondeEstoque, string? pai = null)
        => D(chave, codigo, rotulo, posicao, colunas, TipoDeFiltro.Nenhum, null, escondeEstoque, pai);

    public static IReadOnlyList<Dimensao> Todas { get; } =
    [
        Sem("filial", 1, "Filial", 1, ["CODFILIAL"], false),
        Sem("segmento", 2, "Segmento logístico", 2, ["CODDISTRIB", "DESC_DISTRIB"], true),
        Cod("comprador", 3, "Comprador", 3, ["COD_COMPRADOR", "COMPRADOR"],
            Em("COMPR.matricula", "COMPR.matricula", "COMPR.matricula", "COMPR.matricula"), false),
        Cod("fornecprinc", 4, "Fornec. princ.", 4, ["COD_FORN_PRINC", "FORNEC_PRINC"],
            Em("FORN.codfornecprinc", "FORN.codfornecprinc", "FORN.codfornecprinc", "FORN.codfornecprinc"), false),
        Cod("fornecedor", 5, "Fornecedor", 5, ["CODFORNEC", "FORNECEDOR"],
            Em("PROD.codfornec", "PROD.codfornec", "PROD.codfornec", "PROD.codfornec"), false),
        Cod("clienteprinc", 6, "Cliente principal", 6, ["CODCLIPRINC", "CLIENTEPRINC"],
            Em("CLI.codcliprinc", "CLI.codcliprinc", "CLI.codcliprinc"), true),
        Cod("cliente", 7, "Cliente", 7, ["CODCLI", "CLIENTE"],
            Em("CLI.CODCLI", "CLI.CODCLI", "CLI.CODCLI"), true),
        Sem("cnpj", 71, "CNPJ/CPF do cliente", 8, ["CGCENT"], true, pai: "cliente"),
        Sem("categoriacliente", 72, "Categoria do cliente", 9, ["CODCATCLI", "CATEGCLI"], true, pai: "cliente"),
        Sem("motivo", 34, "Motivo", 10, ["CODMOTIVO", "MOTIVO", "CULPARCA"], true),
        Sem("uf", 9, "UF", 11, ["UF"], true),
        Cod("praca", 10, "Praça", 12, ["CODPRACA", "PRACA"],
            Em("CLI.codpraca", "CLI.codpraca", "CLI.codpraca"), true),
        Cod("regiao", 11, "Região", 13, ["NUMREGIAO", "REGIAO"],
            Em("MV.numregiao", "PED.numregiao", "MV.numregiao"), true),
        Cod("rota", 12, "Rota", 14, ["CODROTA", "ROTA"],
            Em("PCA.rota", "PCA.rota", "PCA.rota"), true),
        Cod("cidade", 13, "Cidade", 15, ["CODCIDADE", "NOMECIDADE"],
            Em("CLI.codcidade", "CLI.codcidade", "CLI.codcidade"), true),
        Sem("bairro", 14, "Bairro", 16, ["BAIRROENT"], true),
        Cod("gg", 15, "Gerente geral (GG)", 17, ["CODGERENTE", "NOMEGERENTE"],
            Em("GA.codgerente", "GA.codgerente", "GA.codgerente"), true),
        Cod("ga", 16, "Gerente de área (GA)", 18, ["CODGA", "GA"],
            Em("GA.CODSUPERVISOR", "GA.CODSUPERVISOR", "GA.CODSUPERVISOR"), true),
        Cod("rca", 17, "RCA", 19, ["CODRCA", "RCA"],
            Em("RCA.CODUSUR", "PED.CodUsur", "NFE.CODUSURDEVOL"), true),
        Sem("cpf", 171, "CPF do RCA", 20, ["CPF"], true, pai: "rca"),
        Sem("departamento", 19, "Departamento", 21, ["CODEPTO", "DEPARTAMENTO"], false),
        Sem("secao", 20, "Seção", 22, ["CODSEC", "SECAO"], false),
        Sem("categoria", 21, "Categoria", 23, ["CODCATEGORIA", "CATEGORIA"], false),
        Sem("subcategoria", 22, "Subcategoria", 24, ["CODSUBCATEGORIA", "SUBCATEGORIA"], false),
        Cod("produto", 18, "Produto", 25, ["CODPROD", "PRODUTO"],
            Em("PROD.codprod", "PROD.codprod", "PROD.codprod", "PROD.codprod"), false),
        Cod("ramo", 23, "Ramo de atividade", 26, ["CODRAMO", "RAMO"],
            Em("CLI.codatv1", "CLI.codatv1", "CLI.codatv1"), true),
        Sem(ChaveData, 24, "Data", 27, ["DATA"], true),
        Sem("diasemana", 25, "Dia da semana", 28, ["DIASEM"], true),
        Sem("classe", 8, "Classe", 29, ["CLASSE"], false),
        Sem("emitente", 26, "Emitente", 30, ["CODEMITENTE", "EMITENTE"], true),
        // Pedido e NF: o Delphi filtra com "=" (um número só), não com IN.
        Cod(ChavePedido, 27, "Número do pedido", 31, ["NUMPED"],
            Em("NFS.numped", "PED.numped", "MV.numped"), true),
        Cod(ChaveNf, 28, "Número da NF", 32, ["NUMNOTA"],
            Em("NFS.numnota", "PED.numnota", "NFE.numnota"), true),
        Sem("motorista", 29, "Motorista", 33, ["CODMOTORISTA", "MOTORISTA"], true),
        Sem("cobranca", 30, "Cobrança", 34, ["CODCOB", "COBRANCA"], true),
        Sem("plano", 32, "Plano de pagamento", 35, ["CODPLPAG", "PLANOPG"], true),
        Sem("origem", 31, "Origem da venda", 36, ["ORIGEMPED"], true),
        // O tipo de venda é filtrado pelo combo da tela (CONDVENDA IN ...), não por este campo.
        Sem("tipovenda", 33, "Tipo de venda", 37, ["CONDVENDA"], true),
        // CFOP e %ICMS: só Tempo Real, e só faturamento e devolução (a venda não os filtra).
        Cod(ChaveCfop, 35, "CFOP", 38, ["CFOP"],
            Em("MV.CODFISCAL", devolucao: "MV.CODFISCAL"), true),
        D(ChaveIcms, 36, "%ICMS", 39, ["PERCICM"], TipoDeFiltro.Decimal,
            Em("MV.percicm", devolucao: "MV.percicm"), true),
        Sem(ChaveTributacao, 37, "Tributação", 40, ["TRIBUTACAO"], true),
    ];

    private static readonly Dictionary<string, Dimensao> PorChave =
        Todas.ToDictionary(d => d.Chave, StringComparer.Ordinal);

    public static Dimensao? Por(string chave) => PorChave.GetValueOrDefault(chave);

    /// <summary>Títulos das colunas que não são nem o código nem o nome da dimensão.</summary>
    private static readonly Dictionary<string, string> TitulosAvulsos = new(StringComparer.Ordinal)
    {
        ["CULPARCA"] = "Culpa do RCA",
    };

    /// <summary>
    /// O título que a grade, o gráfico e a planilha mostram para a coluna <paramref name="indice"/> da dimensão — o
    /// nome da coluna no SQL (CODCLI, CGCENT) continua sendo a chave. Coluna única leva o rótulo da dimensão
    /// ("CNPJ/CPF do cliente"); com código e nome, o código vira "Cód." e o nome leva o rótulo ("Cód." · "Cliente").
    /// </summary>
    public static string TituloDaColuna(Dimensao dimensao, int indice)
    {
        var nome = dimensao.Colunas[indice];
        if (dimensao.Colunas.Count == 1) return dimensao.Rotulo;
        return indice switch
        {
            0 => "Cód.",
            1 => dimensao.Rotulo,
            _ => TitulosAvulsos.GetValueOrDefault(nome, nome),
        };
    }
}
