-- ============================================================================
-- sp66 — conferência do SQL dos campos da 9815 (Task 2 do plano 2026-12-15-simulador-relatorio-pre-compra).
-- Só SELECT. É o RelatorioPreCompraQueries.Extras com os binds trocados pelos valores do print
-- (fornecedor 234, filiais 7/24/27/34, região 1 do vínculo em todas, sp65).
--
-- Bloco 1: os dois produtos do print. Esperado (66632):
--   PesoBr 1,673 · Cx 6 · Palet 72 · Alt 4 · Las 18 · Pick 20 · Repos 7 · ICMS ST · Cla E
--   F27: %CKT 2,55 · última entrada 24,32 / 876 / 08/10/26 · P: 852 · Tr: 0
--   PV 33,98 nas 4 filiais · MC F7 42,22 · F24 35,67 · F27 34,15 · F34 100,0
-- Bloco 2: a consulta inteira do 234 nas 4 filiais. Anote o TEMPO que o bloco leva.
--   (Desde a revisão final de 15/12/2026 a API filtra também pelos produtos da grade —
--   AND INSTR(:produtos, ...) —, em lotes. Sem esse filtro, este bloco é o PIOR caso: o tempo
--   da API fica abaixo dele.)
--
-- RESULTADOS: (a preencher)
-- ============================================================================

-- 1
SELECT JSON_ARRAYAGG(JSON_OBJECT('codprod' VALUE CODPROD, 'codfilial' VALUE CODFILIAL, 'pesobruto' VALUE PESOBRUTO, 'qtunitcx' VALUE QTUNITCX, 'qttotpal' VALUE QTTOTPAL, 'alturapal' VALUE ALTURAPAL, 'lastropal' VALUE LASTROPAL, 'capacidadepicking' VALUE CAPACIDADEPICKING, 'repos' VALUE REPOS, 'piscofins' VALUE PISCOFINS, 'icms' VALUE ICMS, 'percckt' VALUE PERCCKT, 'classe' VALUE CLASSE, 'valorultent' VALUE VALORULTENT, 'qtultent' VALUE QTULTENT, 'dtultent' VALUE TO_CHAR(DTULTENT,'DD/MM/YY'), 'custofin' VALUE CUSTOFIN, 'pendente' VALUE PENDENTE, 'transito' VALUE TRANSITO, 'qtavaria' VALUE QTAVARIA, 'qtfuro' VALUE QTFURO, 'qtvencido' VALUE QTVENCIDO, 'prvenda' VALUE PRVENDA, 'margem' VALUE MARGEM, 'precosugfornec' VALUE PRECOSUGFORNEC, 'prconcorrente' VALUE PRCONCORRENTE RETURNING VARCHAR2(2000)) ORDER BY CODPROD, TO_NUMBER(CODFILIAL)
                     RETURNING VARCHAR2(32000)) AS BLOCO1
  FROM (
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
                   AND INSTR(',7:1,24:1,27:1,34:1,', ',' || TO_CHAR(E.CODFILIAL) || ':' || TO_CHAR(TP.NUMREGIAO) || ',') > 0)
                                                 AS PRVENDA,
               (SELECT MAX(TP.PRECOREVISTA)
                  FROM PCTABPR TP
                 WHERE TP.CODPROD = P.CODPROD
                   AND INSTR(',7:1,24:1,27:1,34:1,', ',' || TO_CHAR(E.CODFILIAL) || ':' || TO_CHAR(TP.NUMREGIAO) || ',') > 0)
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
           AND INSTR(',7,24,27,34,', ',' || TO_CHAR(E.CODFILIAL) || ',') > 0
           AND INSTR(',' || '234' || ',', ',' || TO_CHAR(P.CODFORNEC) || ',') > 0) X
       )
 WHERE CODPROD IN (66632, 66635);

-- 2
SELECT COUNT(*) AS LINHAS, COUNT(DISTINCT CODPROD) AS PRODUTOS
  FROM (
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
                   AND INSTR(',7:1,24:1,27:1,34:1,', ',' || TO_CHAR(E.CODFILIAL) || ':' || TO_CHAR(TP.NUMREGIAO) || ',') > 0)
                                                 AS PRVENDA,
               (SELECT MAX(TP.PRECOREVISTA)
                  FROM PCTABPR TP
                 WHERE TP.CODPROD = P.CODPROD
                   AND INSTR(',7:1,24:1,27:1,34:1,', ',' || TO_CHAR(E.CODFILIAL) || ':' || TO_CHAR(TP.NUMREGIAO) || ',') > 0)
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
           AND INSTR(',7,24,27,34,', ',' || TO_CHAR(E.CODFILIAL) || ',') > 0
           AND INSTR(',' || '234' || ',', ',' || TO_CHAR(P.CODFORNEC) || ',') > 0) X
       );
