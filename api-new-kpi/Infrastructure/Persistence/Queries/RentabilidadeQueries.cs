namespace Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

/// <summary>Que restrição de acesso a lupa de uma dimensão recebe (ESPECIFICACAO §4: "já restrito pelos acessos 10, 21 e 22").</summary>
public enum RestricaoDaBusca
{
    Nenhuma,

    /// <summary>Sem o acesso 10: só os fornecedores do PCLIB 3 do usuário.</summary>
    Fornecedores,

    /// <summary>Sem o acesso 21: só a própria matrícula como comprador.</summary>
    Compradores,

    /// <summary>Sem o acesso 22: só o próprio código de RCA.</summary>
    Rcas,
}

/// <summary>
/// As consultas próprias da Rentabilidade: os acessos da sessão, o Exclusivo e as lupas. O SQL da apuração e o do %Desp não
/// moram aqui — são montados por <c>MontadorRentabilidade</c> e <c>PercentualDeDespesas</c>, com o texto da 9815.
///
/// <para><b>Tudo com bind posicional</b> (<c>BindByName = false</c>): a ordem dos <c>Add</c> no repositório é a ordem dos
/// <c>:marcadores</c> aqui, e nome repetido ganha alias próprio (<c>:termo1</c>, <c>:termo2</c>…). Ver
/// <c>docs/plataforma/CONVENCOES_ORACLE.md</c>. Nenhuma tem marcador de base.</para>
/// </summary>
public static class RentabilidadeQueries
{
    /// <summary>PCLIB dos fornecedores liberados (UBase.pas:15050).</summary>
    public const int TabelaDeFornecedores = 3;

    /// <summary>PCLIB dos supervisores liberados (UBase.pas:15768).</summary>
    public const int TabelaDeSupervisores = 7;

    /// <summary>Quantos itens a lupa devolve, no máximo.</summary>
    public const int LimiteDaBusca = 50;

    /// <summary>
    /// Os controles da 9815 do usuário. É o <c>Lib.TemAcesso(n)</c> (LIB.pas:1958-1972), lido de uma vez: <c>ACESSO = 'S'</c> libera,
    /// e linha em branco conta como <c>'N'</c> (o <c>AcessoRentabilidade.Acesso</c> não é anulável).
    /// </summary>
    public static readonly string Acessos = $"""
        SELECT CODCONTROLE       AS CODCONTROLE,
               NVL(ACESSO, 'N')  AS ACESSO
          FROM PCCONTROI
         WHERE CODROTINA  = {AutenticacaoQueries.Rotina}
           AND CODUSUARIO = :matricula
        """;

    /// <summary>
    /// Os fornecedores liberados, como a 9815 os lê sem o acesso 10 (UBase.pas:15050:
    /// <c>SELECT CODIGON FROM PCLIB WHERE CODTABELA = 3 AND CODFUNC = …</c>). <c>TO_CHAR</c> porque o código entra no SQL da
    /// apuração por texto; a ordem é a do banco, como lá.
    /// </summary>
    public static readonly string FornecedoresLiberados = $"""
        SELECT TO_CHAR(CODIGON) AS CODIGO
          FROM PCLIB
         WHERE CODTABELA = {TabelaDeFornecedores}
           AND CODFUNC   = :matricula
        """;

    /// <summary>
    /// Os supervisores liberados, <b>com a junção ao PCSUPERV</b> que a 9815 faz nas duas consultas do PCLIB 7 (UBase.pas:15768-15769
    /// e 15793-15794): um código que não existe no PCSUPERV — inclusive o 9999 — não é enxergado, e o usuário fica restrito. A 9815
    /// pergunta pelo 9999 numa consulta à parte (<c>and codigon = 9999</c>); aqui vem tudo numa só, e
    /// <c>AcessosDaRentabilidade.TodosSupervisores</c> procura o 9999 na lista.
    /// </summary>
    public static readonly string SupervisoresLiberados = $"""
        SELECT TO_CHAR(PCLIB.CODIGON) AS CODIGO
          FROM PCLIB, PCSUPERV
         WHERE PCLIB.CODIGON   = PCSUPERV.CODSUPERVISOR
           AND PCLIB.CODTABELA = {TabelaDeSupervisores}
           AND PCLIB.CODFUNC   = :matricula
        """;

    /// <summary>
    /// O código de RCA do usuário (<c>sCodUsuarioComoRCA</c>): <c>nvl(codusur,0)</c> do PCEMPR (UBase.pas:26310, 26314). O token não
    /// o carrega; a 9815 o lê ao abrir a tela, e aqui ele é lido a cada apuração, com os outros acessos.
    /// </summary>
    public const string CodUsur = """
        SELECT NVL(CODUSUR, 0) AS CODUSUR
          FROM PCEMPR
         WHERE MATRICULA = :matricula
        """;

    /// <summary>
    /// O botão Exclusivo (UBase.pas:20264-20310): <c>select codfornecprinc from tab_ger_fornec_exclusivo where codfilial in (…)</c>,
    /// com as filiais do pedido. Os binds são <b>números</b> (<c>:filial0</c>, <c>:filial1</c>…), porque a 9815 escreve a filial
    /// sem aspas (<c>in (7)</c>, monitor do R27): a comparação é a mesma, qualquer que seja o tipo da coluna.
    /// </summary>
    public static string FornecedoresExclusivos(int quantidadeDeFiliais)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(quantidadeDeFiliais);
        var marcadores = string.Join(", ", Enumerable.Range(0, quantidadeDeFiliais).Select(i => $":filial{i}"));
        return $"""
            SELECT TO_CHAR(CODFORNECPRINC) AS CODIGO
              FROM TAB_GER_FORNEC_EXCLUSIVO
             WHERE CODFILIAL IN ({marcadores})
            """;
    }

    // ── Lupas ──────────────────────────────────────────────────────────────────────────────

    /// <param name="Condicao">o filtro fixo da lupa da 9815; <c>null</c> = nenhum.</param>
    private sealed record Lupa(string Tabela, string Codigo, string Nome, string? Condicao, RestricaoDaBusca Restricao = RestricaoDaBusca.Nenhuma);

    /// <summary>
    /// As dimensões que têm lupa na 9815 — os botões <c>edFiltroRent…PropertiesButtonClick</c> (UBase.pas:27696-27966) e o do
    /// produto (<c>edProdMerc</c>, :23763) —, com a tabela, o código e o nome de cada uma. Pedido, NF e CFOP têm filtro mas não têm
    /// lupa. Três foram vistas no monitor (R45: fornecedor, <c>NVL(REVENDA,'X') &lt;&gt; 'T'</c>; R44: RCA, só <c>pcusuari</c>;
    /// R46: produto, <c>NVL(obs2,'X') &lt;&gt; 'FL'</c>). As outras vêm do <c>USelecionaProduto.pas</c>, a mesma janela de seleção
    /// numa versão vizinha — o fonte da que a 9815 usa (<c>SelecionaPadrao</c>) não está no acervo.
    /// </summary>
    private static readonly Dictionary<string, Lupa> Lupas = new(StringComparer.Ordinal)
    {
        ["comprador"] = new("PCEMPR", "MATRICULA", "NOME", "MATRICULA IN (SELECT CODCOMPRADOR FROM PCFORNEC)", RestricaoDaBusca.Compradores),
        ["fornecprinc"] = new("PCFORNEC", "CODFORNEC", "FORNECEDOR", "CODFORNEC IN (SELECT CODFORNECPRINC FROM PCFORNEC)", RestricaoDaBusca.Fornecedores),
        ["fornecedor"] = new("PCFORNEC", "CODFORNEC", "FORNECEDOR", "NVL(REVENDA,'X') <> 'T'", RestricaoDaBusca.Fornecedores),
        ["clienteprinc"] = new("PCCLIENT", "CODCLI", "CLIENTE", "CODCLI IN (SELECT CODCLIPRINC FROM PCCLIENT)"),
        ["cliente"] = new("PCCLIENT", "CODCLI", "CLIENTE", null),
        ["praca"] = new("PCPRACA", "CODPRACA", "PRACA", null),
        ["regiao"] = new("PCREGIAO", "NUMREGIAO", "REGIAO", null),
        ["rota"] = new("PCROTAEXP", "CODROTA", "DESCRICAO", null),
        ["cidade"] = new("PCCIDADE", "CODCIDADE", "NOMECIDADE", null),
        ["gg"] = new("PCGERENTE", "CODGERENTE", "NOMEGERENTE", null),
        ["ga"] = new("PCSUPERV", "CODSUPERVISOR", "NOME", null),
        ["rca"] = new("PCUSUARI", "CODUSUR", "NOME", null, RestricaoDaBusca.Rcas),
        ["produto"] = new("PCPRODUT", "CODPROD", "DESCRICAO", "NVL(OBS2,'X') <> 'FL'"),
        ["ramo"] = new("PCATIVI", "CODATIV", "RAMO", null),
    };

    private static readonly Dictionary<string, string> BuscaLivre =
        Lupas.ToDictionary(l => l.Key, l => MontarBusca(l.Value, restrita: false), StringComparer.Ordinal);

    private static readonly Dictionary<string, string> BuscaRestrita =
        Lupas.Where(l => l.Value.Restricao != RestricaoDaBusca.Nenhuma)
             .ToDictionary(l => l.Key, l => MontarBusca(l.Value, restrita: true), StringComparer.Ordinal);

    /// <summary>As chaves (do <c>CatalogoDeDimensoes</c>) das dimensões com lupa.</summary>
    public static IReadOnlyCollection<string> DimensoesComBusca => Lupas.Keys;

    /// <summary>A restrição de acesso que a lupa da dimensão recebe; <c>null</c> se a dimensão não tem lupa.</summary>
    public static RestricaoDaBusca? RestricaoDe(string dimensao) => Lupas.TryGetValue(dimensao, out var l) ? l.Restricao : null;

    /// <summary>
    /// A consulta da lupa. Binds, nesta ordem: <c>:restricao</c> (só a restrita), <c>:termo1</c> (o código exato),
    /// <c>:termo2</c> (o pedaço do nome) e <c>:termo3</c> (o desempate do <c>ORDER BY</c>, que põe o código exato no topo).
    /// <c>null</c> para dimensão sem lupa, ou restrita quando a dimensão não tem restrição.
    /// </summary>
    public static string? Busca(string dimensao, bool restrita) =>
        (restrita ? BuscaRestrita : BuscaLivre).GetValueOrDefault(dimensao);

    /// <summary>
    /// A lupa da web acha por código <b>e</b> por pedaço do nome (a da 9815 só pelo começo do nome — MEDICOES R44/R45 —, e digitar
    /// o código não achava nada; é melhoria de tela, não muda número). As 50 primeiras, com o código exato no topo e o resto pelo
    /// nome. Duas camadas, porque o <c>ROWNUM</c> é atribuído antes do <c>ORDER BY</c>.
    /// </summary>
    private static string MontarBusca(Lupa l, bool restrita)
    {
        var restricao = !restrita ? "" : l.Restricao switch
        {
            RestricaoDaBusca.Fornecedores =>
                $"\n           AND {l.Codigo} IN (SELECT CODIGON FROM PCLIB WHERE CODTABELA = {TabelaDeFornecedores} AND CODFUNC = :restricao)",
            RestricaoDaBusca.Compradores or RestricaoDaBusca.Rcas => $"\n           AND {l.Codigo} = :restricao",
            _ => throw new InvalidOperationException($"A lupa da tabela {l.Tabela} não tem restrição de acesso."),
        };
        return $"""
            SELECT CODIGO, NOME FROM (
              SELECT TO_CHAR({l.Codigo}) AS CODIGO,
                     TRIM({l.Nome}) AS NOME
                FROM {l.Tabela}
               WHERE {l.Condicao ?? "1 = 1"}{restricao}
                 AND ( TO_CHAR({l.Codigo}) = :termo1
                       OR UPPER({l.Nome}) LIKE '%' || UPPER(:termo2) || '%' )
               ORDER BY CASE WHEN TO_CHAR({l.Codigo}) = :termo3 THEN 0 ELSE 1 END, TRIM({l.Nome})
            )
            WHERE ROWNUM <= {LimiteDaBusca}
            """;
    }
}
