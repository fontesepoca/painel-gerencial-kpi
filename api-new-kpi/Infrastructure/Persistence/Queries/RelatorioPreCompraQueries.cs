namespace Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

/// <summary>
/// As consultas do Relatório Pré-Compra (plano 2026-12-15, Task 2). Somente leitura — tabela
/// legada do Winthor nunca é escrita. Só os campos que a grade NÃO tem: o resto sai da própria
/// consulta da grade (Ruling de 15/12/2026, "sem divergência" entre a tela e o papel).
/// </summary>
public static class RelatorioPreCompraQueries
{
    /// <summary>
    /// Por produto e filial, dos produtos que a grade trouxe (um lote em :produtos, revisão final de
    /// 15/12/2026: antes era o fornecedor inteiro, com 5 subconsultas por linha jogadas fora no C#). Expressões copiadas da consulta da apuração do
    /// tracer da 9815 de 15/12/2026; os rótulos P:, Tr:, Repos, ICMS, PV/MC conferidos pela sp65.
    ///
    /// Ordem dos binds (o ODP.NET liga por POSIÇÃO): :pares1 e :pares2 no SELECT interno, depois
    /// :filiais, :fornecedores e :produtos no WHERE. A sp66 confere a ordem contra os parametros.Add.
    ///
    /// Furo (QT_FuroEstoque): na 9815 vem da subconsulta AVAR, que filtra DEPOSITO = 0 e soma só
    /// DEPOSITO IN (92) — sempre zero. Aqui sai 0 direto: o mesmo número, sem a varredura.
    /// Pelo mesmo motivo a avaria é só o QTINDENIZ (o QT_ARecuperar da AVAR também é zero).
    /// </summary>
    public const string Extras = """
        SELECT X.*,
               CASE WHEN NVL(X.PRVENDA, 0) = 0 THEN NULL
                    ELSE ROUND((1 - (X.CUSTOFIN / X.PRVENDA)) * 100, 3) END AS MARGEM
          FROM (SELECT E.CODFILIAL                       AS CODFILIAL,
                       P.CODPROD                         AS CODPROD,
                       NVL(P.PESOBRUTO, 0)               AS PESOBRUTO,
                       NVL(P.QTUNITCX, 1)                AS QTUNITCX,
                       PF.QTTOTPAL                       AS QTTOTPAL,
                       PF.ALTURAPAL                      AS ALTURAPAL,
                       PF.LASTROPAL                      AS LASTROPAL,
                       CASE WHEN NVL(FIL.USAWMS, 'N') = 'S'
                            THEN NVL((SELECT SUM(K.CAPACIDADE)
                                        FROM PCPRODUTPICKING K
                                       WHERE K.CODPROD = P.CODPROD
                                         AND K.CODFILIAL = E.CODFILIAL), 0)
                            ELSE NVL(P.CAPACIDADEPICKING, 0) END AS CAPACIDADEPICKING,
                       P.TEMREPOS                        AS REPOS,
                       DECODE(TE.PISCOFINSRETIDO, 'S', 'RET', 'N', 'D/C', 'ND') AS PISCOFINS,
                       PF.CHAVENATURAL                   AS ICMS,
                       PF.PERC_CKT                       AS PERCCKT,
                       NVL(PF.CLASSE, P.CLASSE)          AS CLASSE,
                       NVL(E.VALORULTENT, 0)             AS VALORULTENT,
                       E.QTULTENT                        AS QTULTENT,
                       E.DTULTENT                        AS DTULTENT,
                       NVL(E.CUSTOFIN, 0)                AS CUSTOFIN,
                       NVL(E.QTPEDIDA, 0)                AS PENDENTE,
                       NVL(E.QTTRANSITO, 0)              AS TRANSITO,
                       NVL(E.QTINDENIZ, 0)               AS QTAVARIA,
                       0                                 AS QTFURO,
                       NVL((SELECT SUM(EE.QT)
                              FROM PCENDERECO EN, PCESTENDERECO EE
                             WHERE NVL(EE.QT, 0) > 0
                               AND EE.CODENDERECO = EN.CODENDERECO
                               AND EN.STATUS = 'N'
                               AND EE.DTVAL < SYSDATE
                               AND EE.DTVAL > (SYSDATE - 3650)
                               AND EN.CODFILIAL = E.CODFILIAL
                               AND EE.CODPROD = P.CODPROD), 0) AS QTVENCIDO,
                       (SELECT MAX(TP.PVENDA1)
                          FROM PCTABPR TP
                         WHERE TP.CODPROD = P.CODPROD
                           AND INSTR(:pares1, ',' || TO_CHAR(E.CODFILIAL) || ':' || TO_CHAR(TP.NUMREGIAO) || ',') > 0)
                                                         AS PRVENDA,
                       (SELECT MAX(TP.PRECOREVISTA)
                          FROM PCTABPR TP
                         WHERE TP.CODPROD = P.CODPROD
                           AND INSTR(:pares2, ',' || TO_CHAR(E.CODFILIAL) || ':' || TO_CHAR(TP.NUMREGIAO) || ',') > 0)
                                                         AS PRECOSUGFORNEC,
                       (SELECT ROUND(AVG(C.PUNIT), 2)
                          FROM PCCOTA C
                         WHERE C.DATA > TRUNC(SYSDATE) - 30
                           AND C.CODFILIAL = E.CODFILIAL
                           AND C.CODPROD = P.CODPROD)    AS PRCONCORRENTE
                  FROM PCEST E, PCPRODUT P, PCPRODFILIAL PF, PCFILIAL FIL, PCFORNEC F, PCTABTRIBENT TE
                 WHERE E.CODPROD = P.CODPROD
                   AND PF.CODPROD (+) = E.CODPROD
                   AND PF.CODFILIAL (+) = E.CODFILIAL
                   AND FIL.CODIGO = E.CODFILIAL
                   AND F.CODFORNEC = P.CODFORNEC
                   AND TE.CODPROD (+) = P.CODPROD
                   AND TE.UFDESTINO (+) = FIL.UF
                   AND TE.UFORIGEM (+) = F.ESTADO
                   AND INSTR(:filiais, ',' || TO_CHAR(E.CODFILIAL) || ',') > 0
                   AND INSTR(',' || :fornecedores || ',', ',' || TO_CHAR(P.CODFORNEC) || ',') > 0
                   AND INSTR(:produtos, ',' || TO_CHAR(E.CODPROD) || ',') > 0) X
        """;

    /// <summary>
    /// O cabeçalho de cada fornecedor (sp65 bloco 2: REPRES, TELREP, TELFAB e a descrição do plano
    /// de pagamento). Um bind: a lista "234,500".
    /// </summary>
    /// <summary>Tamanho máximo de um lote de :produtos — o limite de um VARCHAR2 em bind de SQL.</summary>
    public const int TamanhoDoLoteDeProdutos = 4000;

    /// <summary>
    /// Os códigos em lotes ",123,456," de até <see cref="TamanhoDoLoteDeProdutos"/> caracteres, sem
    /// repetir nem partir código. Ordenados, para o mesmo pedido gerar os mesmos lotes.
    /// </summary>
    public static IReadOnlyList<string> LotesDeProdutos(IEnumerable<decimal> codigos)
    {
        var lotes = new List<string>();
        var atual = new System.Text.StringBuilder(",");
        foreach (var codigo in codigos.Distinct().Order())
        {
            var texto = codigo.ToString(System.Globalization.CultureInfo.InvariantCulture) + ",";
            if (atual.Length > 1 && atual.Length + texto.Length > TamanhoDoLoteDeProdutos)
            {
                lotes.Add(atual.ToString());
                atual.Clear().Append(',');
            }
            atual.Append(texto);
        }
        if (atual.Length > 1) lotes.Add(atual.ToString());
        return lotes;
    }

    public const string Fornecedores = """
        SELECT F.CODFORNEC     AS CODFORNEC,
               F.FORNECEDOR    AS FORNECEDOR,
               F.REPRES        AS CONTATO,
               F.TELREP        AS TELREP,
               F.TELFAB        AS TELFAB,
               PAR.DESCRICAO   AS PRAZOPAGAMENTO
          FROM PCFORNEC F, PCPARCELASC PAR
         WHERE F.CODPARCELA = PAR.CODPARCELA (+)
           AND INSTR(',' || :fornecedores || ',', ',' || TO_CHAR(F.CODFORNEC) || ',') > 0
         ORDER BY F.CODFORNEC
        """;
}
