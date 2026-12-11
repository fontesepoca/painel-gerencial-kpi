namespace Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

/// <summary>
/// O pré-pedido da pré-compra (spec <c>docs/superpowers/specs/2026-12-11-simulador-gravar-pre-pedido-design.md</c>).
/// Escreve SÓ em <c>TAB_PRE_PEDIDO_CAB</c> e <c>TAB_PRE_PEDIDO_ITEM</c> e chama a
/// <c>STP_VALIDA_CAB_PEDIDO_COMPRA</c>; nenhuma <c>PC*</c> (o guarda sp54 confere). Binds posicionais
/// (<c>BindByName = false</c>): a ordem dos parâmetros é a dos placeholders.
/// </summary>
public static class PrePedidoQueries
{
    /// <summary>
    /// A conta de UM item com o <c>PCEST</c> de hoje (D12, D13, D19): a mesma de
    /// <c>client-new-kpi/lib/stEntrada.ts</c>, 6 casas. O <c>NUMBER</c> do Oracle é decimal exato, como o
    /// <c>decimalExato</c> do front.
    /// <list type="bullet">
    /// <item>NET não digitado (<c>:pNet</c> nulo): <c>C = VLULTPCOMPRA</c>; ST = <c>C × (1+iva) × int − C × ext</c>;
    /// NET = <c>C − ST</c>; IPI = <c>C × ipi</c>.</item>
    /// <item>NET digitado <c>N</c>: ST = <c>(N + N × ipi) × (1+iva) × int − N × ext</c>; custo = <c>N + ST</c>;
    /// IPI = <c>N × ipi</c>.</item>
    /// </list>
    /// <para>O trecho entre <c>-- conta:inicio</c> e <c>-- conta:fim</c> é o MESMO texto do bloco 4 da
    /// <c>sp52_conta_e_stp.sql</c>, que o Gabriel roda contra os casos de
    /// <c>casos_da_conta_pre_pedido.json</c> (o sp54 confere que não divergem). Sem linha = o produto
    /// não tem <c>PCEST</c> na filial.</para>
    /// <para>Binds: <c>:pNet</c> (NUMBER, nulo = não digitado), <c>:pIpi</c> (NUMBER), <c>:pProd</c>, <c>:pFilial</c>.</para>
    /// </summary>
    public const string ContaDoItem = """
        WITH A AS (
            SELECT E.CODPROD                         AS CODPROD,
                   P.CODFORNEC                       AS CODFORNECPRODUTO,
                   NVL(E.VLULTPCOMPRA, 0)            AS VLULTPCOMPRA,
                   NVL(E.IVAULTENT, 0)               AS PERCIVA,
                   NVL(E.ALIQICMS1ULTENT, 0)         AS PERCALIQINT,
                   NVL(E.ALIQICMS2ULTENT, 0)         AS PERCALIQEXT,
                   CAST(:pNet AS NUMBER)             AS NETDIG,
                   NVL(CAST(:pIpi AS NUMBER), 0)     AS PIPI
              FROM PCEST E
              JOIN PCPRODUT P ON P.CODPROD = E.CODPROD
             WHERE E.CODPROD = :pProd
               AND E.CODFILIAL = :pFilial
        ),
        -- conta:inicio
        B AS (
            SELECT A.*,
                   CASE WHEN A.NETDIG IS NULL
                        THEN ROUND(A.VLULTPCOMPRA * (1 + A.PERCIVA / 100) * A.PERCALIQINT / 100
                                   - A.VLULTPCOMPRA * A.PERCALIQEXT / 100, 6)
                        ELSE ROUND((A.NETDIG + A.NETDIG * A.PIPI / 100) * (1 + A.PERCIVA / 100) * A.PERCALIQINT / 100
                                   - A.NETDIG * A.PERCALIQEXT / 100, 6)
                   END AS STENTRADA
              FROM A
        )
        SELECT B.CODPROD                                                         AS CODPROD,
               B.CODFORNECPRODUTO                                               AS CODFORNECPRODUTO,
               B.VLULTPCOMPRA                                                    AS VLULTPCOMPRA,
               B.PERCIVA                                                         AS PERCIVA,
               B.PERCALIQINT                                                     AS PERCALIQINT,
               B.PERCALIQEXT                                                     AS PERCALIQEXT,
               CASE WHEN B.NETDIG IS NULL THEN B.VLULTPCOMPRA ELSE B.NETDIG + B.STENTRADA END AS CUSTO,
               CASE WHEN B.NETDIG IS NULL THEN B.VLULTPCOMPRA - B.STENTRADA ELSE B.NETDIG END AS NET,
               B.STENTRADA                                                       AS STENTRADA,
               ROUND(B.STENTRADA, 4)                                             AS VLST4,
               ROUND(NVL(B.NETDIG, B.VLULTPCOMPRA) * B.PIPI / 100, 6)           AS VLIPI
          FROM B
        -- conta:fim
        """;

    /// <summary>
    /// Os planos de pagamento do quadro de gravação (D5), ordenados pelo código. As colunas saíram
    /// da sp52, bloco 3 (11/12/2026). O plano excluído (<c>DTEXCLUSAO</c> preenchida) não é
    /// oferecido; se for o padrão do fornecedor, o quadro abre sem plano marcado.
    /// </summary>
    public const string PlanosDePagamento = """
        SELECT P.CODPARCELA          AS CODIGO,
               NVL(TRIM(P.DESCRICAO), TO_CHAR(P.CODPARCELA)) AS DESCRICAO
          FROM PCPARCELASC P
         WHERE P.DTEXCLUSAO IS NULL
         ORDER BY P.CODPARCELA
        """;

    /// <summary>
    /// O plano padrão do fornecedor, que o quadro já deixa marcado (D5). Nenhuma linha quando o
    /// fornecedor não existe; <c>CODPARCELA</c> nulo quando ele não tem plano.
    /// Bind: <c>:pFornec</c>.
    /// </summary>
    public const string PlanoDoFornecedor = """
        SELECT F.CODPARCELA AS CODPARCELA
          FROM PCFORNEC F
         WHERE F.CODFORNEC = :pFornec
        """;

    /// <summary>
    /// O plano existe e não foi excluído (spec 7.3: <c>CODPLPAG</c> existente na <c>PCPARCELASC</c>).
    /// Bind: <c>:pPlPag</c>.
    /// </summary>
    public const string PlanoExiste = """
        SELECT COUNT(*)
          FROM PCPARCELASC P
         WHERE P.CODPARCELA = :pPlPag
           AND P.DTEXCLUSAO IS NULL
        """;

    /// <summary>
    /// O próximo número, como a 9815: <c>max + 1</c>, sem sequence (sp44). Dois ao mesmo tempo pegam
    /// o mesmo; o segundo bate no <c>ORA-00001</c> do cabeçalho e o repositório tenta de novo.
    /// </summary>
    public const string ProximoNumero = """
        SELECT NVL(MAX(C.CODPREPEDIDO), 0) + 1
          FROM TAB_PRE_PEDIDO_CAB C
        """;

    /// <summary>
    /// O cabeçalho (spec 7.3). <c>POSICAO 'L'</c>; exportação, cancelamento e liberação nulos.
    /// Binds, nesta ordem: <c>:pNum, :pFornec, :pPlPag, :pFunc, :pObs1, :pObs2, :pObs3, :pObs4</c>.
    /// </summary>
    public const string InserirCabecalho = """
        INSERT INTO TAB_PRE_PEDIDO_CAB
               (CODPREPEDIDO, CODFORNEC, CODPLPAG, CODFUNCLANC, DTLANC, POSICAO, OBS1, OBS2, OBS3, OBS4)
        VALUES (:pNum, :pFornec, :pPlPag, :pFunc, SYSDATE, 'L', :pObs1, :pObs2, :pObs3, :pObs4)
        """;

    /// <summary>
    /// Um item (spec 7.3). Bonificação, frete, seguro, despesas, ST fora da nota e pauta zerados
    /// (D4; sp50), <c>TIPOCALCST 'N'</c> (D16), <c>QT_SUGERIDA</c> nula (D10).
    /// Binds, nesta ordem: <c>:pNum, :pNroItem, :pProd, :pFilial, :pQt, :pPrCompra, :pPrNet,
    /// :pPrFinal, :pVlSt, :pVlIpi, :pIva, :pAliqInt, :pAliqExt</c>.
    /// </summary>
    public const string InserirItem = """
        INSERT INTO TAB_PRE_PEDIDO_ITEM
               (CODPREPEDIDO, NROITEM, CODPROD, CODFILIAL, QTPEDIDA,
                PRCOMPRA, PRNET, PRFINAL,
                VLST, VLIPI, PERCIVA, PERCALIQINT, PERCALIQEXT,
                BNFDIN, BNFDIN_PERC, BNFMERC, BNFMERC_PERC,
                VLFRETE, VLSEGURO, VLDESPFIN, VLOUTRASDESP,
                VLFRETE_NF, VLSEGURO_NF, VLDESPFIN_NF, VLOUTRASDESP_NF,
                VLST_FORANF, VLPAUTA, TIPOCALCST, QT_SUGERIDA)
        VALUES (:pNum, :pNroItem, :pProd, :pFilial, :pQt,
                :pPrCompra, :pPrNet, :pPrFinal,
                :pVlSt, :pVlIpi, :pIva, :pAliqInt, :pAliqExt,
                0, 0, 0, 0,
                0, 0, 0, 0,
                0, 0, 0, 0,
                0, 0, 'N', NULL)
        """;

    /// <summary>
    /// A STP que a 9815 chama ao gravar (D9). Hoje só conta itens acima da sugestão; o UPDATE da
    /// posição e o COMMIT dela estão comentados (sp52, bloco 5). Bind: <c>:pNum</c>.
    /// </summary>
    public const string ChamarStp = """
        BEGIN STP_VALIDA_CAB_PEDIDO_COMPRA(:pNum); END;
        """;

    /// <summary>A posição depois da STP. Bind: <c>:pNum</c>.</summary>
    public const string PosicaoDoCabecalho = """
        SELECT C.POSICAO
          FROM TAB_PRE_PEDIDO_CAB C
         WHERE C.CODPREPEDIDO = :pNum
        """;
}
