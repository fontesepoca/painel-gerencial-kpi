-- ============================================================================
-- sp26 — VÁRIAS FILIAIS: quanto custa o SQL com os PARES filial:região (01/12/2026)
--
-- Spec docs/superpowers/specs/2026-12-01-simulador-varias-filiais-design.md, Tarefa 1 do
-- plano (GATE). Cada filial usa a região do SEU vínculo; o SQL troca
--     AND TP.NUMREGIAO = :NUMREGIAO        e   AND E.CODFILIAL IN (:CODFILIAL)
-- pelo teste do par (',7:90,27:12,') e da lista de filiais (',7,27,'), e a página passa a
-- contar PRODUTOS (DENSE_RANK), com as filiais de cada produto juntas.
--
-- Somente leitura: só SELECT. Gerado a partir de referencia/sql-v2.sql (o :PCOMPRA vai
-- NULL, como na tela sem preço digitado; o CODFUNC = 1 da referência fica como está).
--
-- CRITÉRIO (Gabriel, 01/12/2026): o BLOCO 3 (3 filiais) pode levar até 2× o BLOCO 1 (hoje).
-- E os BLOCOS 4 e 5 têm de dar 0: com uma filial só, os pares devolvem as mesmas linhas.
--
-- COMO RODAR (SQL Developer):
--   1. Preencha os DEFINE abaixo (as listas entre aspas DUPLAS, com vírgula no começo e no fim). Use um fornecedor que você usa no simulador e filiais em
--      que você tem vínculo; a região de cada filial é a da TAB_REG_PR_FILIAL (a que a tela
--      mostra ao consultar). FILIAL_HOJE e REGIAO_HOJE = a 1ª filial e a região dela.
--   2. Selecione as linhas SET DEFINE e DEFINE e rode (F5), uma vez só. Depois selecione UM
--      bloco por vez (do comentário até o ";") e rode com F5, que busca todas as linhas; o
--      tempo aparece no rodapé ("Task completed in X seconds"). Anote o tempo dos blocos
--      1, 2 e 3, o TOTALLINHAS dos blocos 1 e 3, e o resultado dos blocos 4 e 5.
--   3. Rode de novo (o 2º tempo, com o cache quente, é o que vale para comparar).
-- ============================================================================
SET DEFINE ON
DEFINE FORNECEDOR   = 234
DEFINE FILIAL_HOJE  = 7
DEFINE REGIAO_HOJE  = 90
DEFINE PARES_UMA    = ",7:90,"
DEFINE FILIAIS_UMA  = ",7,"
DEFINE PARES_TRES   = ",7:90,27:12,24:3,"
DEFINE FILIAIS_TRES = ",7,27,24,"

-- BLOCO 1 — HOJE: 1 filial, a região dela, página 1 (100 linhas). Anote o tempo e o TOTALLINHAS.
SELECT X.*, COUNT(*) OVER () AS TOTALLINHAS
  FROM (
    SELECT B.CODFILIAL, B.CODPROD, B.DESCRICAO, B.CLASSEVENDA, B.NCM, B.CODIGO_TRIBUTACAO, B.DESCRICAO_TRIBUTACAO, B.TIPO_IMPOSTO,
           B.VLULTPCOMPRA, B.PERCIPI, B.VLIPI, B.PERCST, B.PERCICMS_ENT, B.PERC_BASE_RED_ENT,
           B.PERCICM_CUSTO, B.VLICMS AS VLICMS_ENT, B.PERPIS AS PERPIS_ENT, B.VLPIS AS VLPIS_ENT,
           B.PERCOFINS AS PERCOFINS_ENT, B.VLCOFINS AS VLCOFINS_ENT, B.PERCFRETEFOB AS PERCFRETEFOB_ENT,
           B.VLFRETEFOB AS VLFRETEFOB_ENT, B.CUSTO_ANTES_CBS, B.PERC_CBS, B.BASE_CBS, B.VLCBS,
           ROUND(NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0),3) AS CUSTO_CALC,
           B.MARGEM, B.PERCICMS_SAID, B.PERPIS AS PERPIS_SAID, B.PERCOFINS AS PERCOFINS_SAID, B.VLST,
           ROUND(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                 NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,6) AS INDICE,
           ROUND((NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0)) /
                 NULLIF(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                        NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,0),3) AS PR_FUTURO,
           ROUND((NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0)) /
                 NULLIF(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                        NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,0) + NVL(B.VLST,0),3) AS PRECOFINAL
      FROM (SELECT E.CODFILIAL, P.CODPROD, P.DESCRICAO, P.CLASSEVENDA, P.NBM AS NCM, CBS.CODIGO_TRIBUTACAO,
                   CBS.DESCRICAO_TRIBUTACAO, PF.CHAVENATURAL AS TIPO_IMPOSTO,
                   NVL(NULL,NVL(E.VLULTPCOMPRA,0)) AS VLULTPCOMPRA,
                   CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                        THEN NVL(TE.PERIPI,0) ELSE 0 END AS PERCIPI,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                              THEN NVL(TE.PERIPI,0) ELSE 0 END / 100,3) AS VLIPI,
                   NVL(TE.PERCST,0) AS PERCST,
                   NVL(PF.PERCICMS_ENT,0) AS PERCICMS_ENT,
                   NVL(PF.PERC_BASE_RED,0) AS PERC_BASE_RED_ENT,
                   DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                          NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) AS PERCICM_CUSTO,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100,3) AS VLICMS,
                   NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0))) AS PERPIS,
                   ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0)))) / 100,3) AS VLPIS,
                   NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0))) AS PERCOFINS,
                   ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0)))) / 100,3) AS VLCOFINS,
                   DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                          NVL(TE.PERCFRETEFOB,0)) AS PERCFRETEFOB,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                                NVL(TE.PERCFRETEFOB,0)) / 100,3) AS VLFRETEFOB,
                   NVL(TP.MARGEM,0) AS MARGEM,
                   NVL(PF.PERCICMS_SAID,0) AS PERCICMS_SAID,
                   NVL(TP.VLST,0) AS VLST,
                   NVL(CBS.PERC_CBS,0) AS PERC_CBS,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                              THEN NVL(TE.PERIPI,0) ELSE 0 END / 100,3) AS BASE_CBS,
                   ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                               THEN NVL(TE.PERIPI,0) ELSE 0 END / 100) *
                          NVL(CBS.PERC_CBS,0) / 100,3) AS VLCBS,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) +
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                              THEN NVL(TE.PERIPI,0) ELSE 0 END / 100 -
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                         (NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0)))) / 100 -
                         (NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0)))) / 100 +
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                                NVL(TE.PERCFRETEFOB,0)) / 100,3) AS CUSTO_ANTES_CBS
              FROM PCPRODUT P, PCTABTRIBENT TE, PCFILIAL FIL, PCFORNEC F, PCFORNECFILIAL FF,
                   PCPRODFILIAL PF, PCCONSUM CON, PCEST E, PCPRINCIPATIVO PA, PCSECAO S,
                   PCDEPTO D, PCLINHAPROD LP, PCCATEGORIA CAT, PCEXPISCOFINSITEM EXP,
                   PCREGIAO REG, PCTABPR TP, PCTRIBUT TR,
                   (SELECT T.CODIGO_TRIBUTACAO, T.DESCRICAO_TRIBUTACAO, N.NCM,
                           REGEXP_REPLACE(TO_CHAR(N.NCM),'[^0-9]','') AS NCM_NORMALIZADO,
                           NVL(T.PERC_CBS,0) AS PERC_CBS
                      FROM PCTRIBUTACAO T, PCTRIBUTACAO_FILTRO_NCM N
                     WHERE T.CODIGO_TRIBUTACAO = N.CODIGO_TRIBUTACAO) CBS
             WHERE P.CODPROD = TE.CODPROD
               AND P.CODEPTO = S.CODEPTO
               AND P.CODSEC = S.CODSEC
               AND P.CODEPTO = D.CODEPTO
               AND TE.UFDESTINO = FIL.UF
               AND TE.UFORIGEM = F.ESTADO
               AND F.CODFORNEC = P.CODFORNEC
               AND F.CODFORNEC = FF.CODFORNEC
               AND P.CODPROD = PF.CODPROD
               AND PF.CODFILIAL = DECODE(NVL(P.CODFILIAL,'99'),'99',FIL.CODIGO,P.CODFILIAL)
               AND PF.CODFILIAL = FIL.CODIGO
               AND PF.CODFILIAL = E.CODFILIAL
               AND PF.CODPROD = E.CODPROD
               AND PF.CODFILIAL = FF.CODFILIAL
               AND P.CODPRINCIPATIVO = PA.CODPRINCIPATIVO(+)
               AND P.CODLINHAPROD = LP.CODLINHA(+)
               AND P.CODCATEGORIA = CAT.CODCATEGORIA(+)
               AND P.CODSEC = CAT.CODSEC(+)
               AND TP.CODST = TR.CODST
               AND TE.CODEXCECAOPISCOFINS = EXP.CODEXCECAO(+)
               AND EXP.TIPOMOVIMENTACAO(+) = '1E'
               AND TE.CODFISCALENT = EXP.CODFISCAL(+)
               AND F.SUFRAMA = EXP.SUFRAMA(+)
               AND F.TIPOPESSOA = EXP.TIPOPESSOA(+)
               AND P.CODPROD = TP.CODPROD
               AND TP.NUMREGIAO = &REGIAO_HOJE
               AND REG.NUMREGIAO = TP.NUMREGIAO
               AND NVL(P.PRECIFICESTRANGEIRA,'N') = 'N'
               AND P.DTEXCLUSAO IS NULL
               AND NVL(PF.FORALINHA,'XX') = 'N'
               AND F.CODFORNEC = DECODE(NVL(&FORNECEDOR,0),0,P.CODFORNEC,&FORNECEDOR)
               AND EXISTS (SELECT 1
                             FROM PCLIB
                            WHERE CODTABELA = TO_CHAR(3)
                              AND (CODIGON = NVL(P.CODFORNEC,CODIGON) OR CODIGON = 999999)
                              AND CODFUNC = 1
                              AND CODIGOA IS NOT NULL)
               AND EXISTS (SELECT 1
                             FROM PCLIB
                            WHERE CODTABELA = TO_CHAR(2)
                              AND (CODIGON = NVL(P.CODEPTO,CODIGON) OR CODIGON = 9999)
                              AND CODFUNC = 1
                              AND CODIGOA IS NOT NULL)
               AND E.CODFILIAL IN ('&FILIAL_HOJE')
               AND REGEXP_REPLACE(TO_CHAR(P.NBM),'[^0-9]','') = CBS.NCM_NORMALIZADO(+)) B
  ) X
 ORDER BY X.CLASSEVENDA NULLS LAST, X.DESCRICAO, X.CODPROD, X.CODIGO_TRIBUTACAO NULLS LAST
OFFSET 0 ROWS FETCH NEXT 100 ROWS ONLY;

-- BLOCO 2 — PARES com a MESMA filial sozinha, página 1 (100 produtos). Anote o tempo.
SELECT Y.*
  FROM (SELECT X.*,
               DENSE_RANK() OVER (ORDER BY X.CLASSEVENDA NULLS LAST, X.DESCRICAO, X.CODPROD) AS RANKPRODUTO,
               COUNT(*) OVER () AS TOTALLINHAS
          FROM (
        SELECT B.CODFILIAL, B.CODPROD, B.DESCRICAO, B.CLASSEVENDA, B.NCM, B.CODIGO_TRIBUTACAO, B.DESCRICAO_TRIBUTACAO, B.TIPO_IMPOSTO,
               B.VLULTPCOMPRA, B.PERCIPI, B.VLIPI, B.PERCST, B.PERCICMS_ENT, B.PERC_BASE_RED_ENT,
               B.PERCICM_CUSTO, B.VLICMS AS VLICMS_ENT, B.PERPIS AS PERPIS_ENT, B.VLPIS AS VLPIS_ENT,
               B.PERCOFINS AS PERCOFINS_ENT, B.VLCOFINS AS VLCOFINS_ENT, B.PERCFRETEFOB AS PERCFRETEFOB_ENT,
               B.VLFRETEFOB AS VLFRETEFOB_ENT, B.CUSTO_ANTES_CBS, B.PERC_CBS, B.BASE_CBS, B.VLCBS,
               ROUND(NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0),3) AS CUSTO_CALC,
               B.MARGEM, B.PERCICMS_SAID, B.PERPIS AS PERPIS_SAID, B.PERCOFINS AS PERCOFINS_SAID, B.VLST,
               ROUND(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                     NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,6) AS INDICE,
               ROUND((NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0)) /
                     NULLIF(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                            NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,0),3) AS PR_FUTURO,
               ROUND((NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0)) /
                     NULLIF(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                            NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,0) + NVL(B.VLST,0),3) AS PRECOFINAL
          FROM (SELECT E.CODFILIAL, P.CODPROD, P.DESCRICAO, P.CLASSEVENDA, P.NBM AS NCM, CBS.CODIGO_TRIBUTACAO,
                       CBS.DESCRICAO_TRIBUTACAO, PF.CHAVENATURAL AS TIPO_IMPOSTO,
                       NVL(NULL,NVL(E.VLULTPCOMPRA,0)) AS VLULTPCOMPRA,
                       CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                            THEN NVL(TE.PERIPI,0) ELSE 0 END AS PERCIPI,
                       ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                             CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                                  THEN NVL(TE.PERIPI,0) ELSE 0 END / 100,3) AS VLIPI,
                       NVL(TE.PERCST,0) AS PERCST,
                       NVL(PF.PERCICMS_ENT,0) AS PERCICMS_ENT,
                       NVL(PF.PERC_BASE_RED,0) AS PERC_BASE_RED_ENT,
                       DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                              NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) AS PERCICM_CUSTO,
                       ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                             DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                    NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100,3) AS VLICMS,
                       NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0))) AS PERPIS,
                       ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                              NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                              DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                     NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                              ABS(NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0)))) / 100,3) AS VLPIS,
                       NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0))) AS PERCOFINS,
                       ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                              NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                              DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                     NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                              ABS(NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0)))) / 100,3) AS VLCOFINS,
                       DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                              NVL(TE.PERCFRETEFOB,0)) AS PERCFRETEFOB,
                       ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                             DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                                    NVL(TE.PERCFRETEFOB,0)) / 100,3) AS VLFRETEFOB,
                       NVL(TP.MARGEM,0) AS MARGEM,
                       NVL(PF.PERCICMS_SAID,0) AS PERCICMS_SAID,
                       NVL(TP.VLST,0) AS VLST,
                       NVL(CBS.PERC_CBS,0) AS PERC_CBS,
                       ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                             NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                             DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                    NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                             NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                             CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                                  THEN NVL(TE.PERIPI,0) ELSE 0 END / 100,3) AS BASE_CBS,
                       ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                              NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                              DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                     NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                              NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                              CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                                   THEN NVL(TE.PERIPI,0) ELSE 0 END / 100) *
                              NVL(CBS.PERC_CBS,0) / 100,3) AS VLCBS,
                       ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) +
                             NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                             CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                                  THEN NVL(TE.PERIPI,0) ELSE 0 END / 100 -
                             NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                             DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                    NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                             (NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                              NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                              DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                     NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                              ABS(NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0)))) / 100 -
                             (NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                              NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                              DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                     NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                              ABS(NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0)))) / 100 +
                             NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                             DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                                    NVL(TE.PERCFRETEFOB,0)) / 100,3) AS CUSTO_ANTES_CBS
                  FROM PCPRODUT P, PCTABTRIBENT TE, PCFILIAL FIL, PCFORNEC F, PCFORNECFILIAL FF,
                       PCPRODFILIAL PF, PCCONSUM CON, PCEST E, PCPRINCIPATIVO PA, PCSECAO S,
                       PCDEPTO D, PCLINHAPROD LP, PCCATEGORIA CAT, PCEXPISCOFINSITEM EXP,
                       PCREGIAO REG, PCTABPR TP, PCTRIBUT TR,
                       (SELECT T.CODIGO_TRIBUTACAO, T.DESCRICAO_TRIBUTACAO, N.NCM,
                               REGEXP_REPLACE(TO_CHAR(N.NCM),'[^0-9]','') AS NCM_NORMALIZADO,
                               NVL(T.PERC_CBS,0) AS PERC_CBS
                          FROM PCTRIBUTACAO T, PCTRIBUTACAO_FILTRO_NCM N
                         WHERE T.CODIGO_TRIBUTACAO = N.CODIGO_TRIBUTACAO) CBS
                 WHERE P.CODPROD = TE.CODPROD
                   AND P.CODEPTO = S.CODEPTO
                   AND P.CODSEC = S.CODSEC
                   AND P.CODEPTO = D.CODEPTO
                   AND TE.UFDESTINO = FIL.UF
                   AND TE.UFORIGEM = F.ESTADO
                   AND F.CODFORNEC = P.CODFORNEC
                   AND F.CODFORNEC = FF.CODFORNEC
                   AND P.CODPROD = PF.CODPROD
                   AND PF.CODFILIAL = DECODE(NVL(P.CODFILIAL,'99'),'99',FIL.CODIGO,P.CODFILIAL)
                   AND PF.CODFILIAL = FIL.CODIGO
                   AND PF.CODFILIAL = E.CODFILIAL
                   AND PF.CODPROD = E.CODPROD
                   AND PF.CODFILIAL = FF.CODFILIAL
                   AND P.CODPRINCIPATIVO = PA.CODPRINCIPATIVO(+)
                   AND P.CODLINHAPROD = LP.CODLINHA(+)
                   AND P.CODCATEGORIA = CAT.CODCATEGORIA(+)
                   AND P.CODSEC = CAT.CODSEC(+)
                   AND TP.CODST = TR.CODST
                   AND TE.CODEXCECAOPISCOFINS = EXP.CODEXCECAO(+)
                   AND EXP.TIPOMOVIMENTACAO(+) = '1E'
                   AND TE.CODFISCALENT = EXP.CODFISCAL(+)
                   AND F.SUFRAMA = EXP.SUFRAMA(+)
                   AND F.TIPOPESSOA = EXP.TIPOPESSOA(+)
                   AND P.CODPROD = TP.CODPROD
                   AND INSTR('&PARES_UMA', ',' || TO_CHAR(E.CODFILIAL) || ':' || TO_CHAR(TP.NUMREGIAO) || ',') > 0
                   AND REG.NUMREGIAO = TP.NUMREGIAO
                   AND NVL(P.PRECIFICESTRANGEIRA,'N') = 'N'
                   AND P.DTEXCLUSAO IS NULL
                   AND NVL(PF.FORALINHA,'XX') = 'N'
                   AND F.CODFORNEC = DECODE(NVL(&FORNECEDOR,0),0,P.CODFORNEC,&FORNECEDOR)
                   AND EXISTS (SELECT 1
                                 FROM PCLIB
                                WHERE CODTABELA = TO_CHAR(3)
                                  AND (CODIGON = NVL(P.CODFORNEC,CODIGON) OR CODIGON = 999999)
                                  AND CODFUNC = 1
                                  AND CODIGOA IS NOT NULL)
                   AND EXISTS (SELECT 1
                                 FROM PCLIB
                                WHERE CODTABELA = TO_CHAR(2)
                                  AND (CODIGON = NVL(P.CODEPTO,CODIGON) OR CODIGON = 9999)
                                  AND CODFUNC = 1
                                  AND CODIGOA IS NOT NULL)
                   AND INSTR('&FILIAIS_UMA', ',' || TO_CHAR(E.CODFILIAL) || ',') > 0
                   AND REGEXP_REPLACE(TO_CHAR(P.NBM),'[^0-9]','') = CBS.NCM_NORMALIZADO(+)) B
          ) X) Y
 WHERE Y.RANKPRODUTO BETWEEN 1 AND 100
 ORDER BY Y.CLASSEVENDA NULLS LAST, Y.DESCRICAO, Y.CODPROD, TO_NUMBER(Y.CODFILIAL), Y.CODIGO_TRIBUTACAO NULLS LAST;

-- BLOCO 3 — PARES com 3 filiais, página 1 (100 produtos, todas as filiais deles). Anote o tempo e o TOTALLINHAS.
SELECT Y.*
  FROM (SELECT X.*,
               DENSE_RANK() OVER (ORDER BY X.CLASSEVENDA NULLS LAST, X.DESCRICAO, X.CODPROD) AS RANKPRODUTO,
               COUNT(*) OVER () AS TOTALLINHAS
          FROM (
        SELECT B.CODFILIAL, B.CODPROD, B.DESCRICAO, B.CLASSEVENDA, B.NCM, B.CODIGO_TRIBUTACAO, B.DESCRICAO_TRIBUTACAO, B.TIPO_IMPOSTO,
               B.VLULTPCOMPRA, B.PERCIPI, B.VLIPI, B.PERCST, B.PERCICMS_ENT, B.PERC_BASE_RED_ENT,
               B.PERCICM_CUSTO, B.VLICMS AS VLICMS_ENT, B.PERPIS AS PERPIS_ENT, B.VLPIS AS VLPIS_ENT,
               B.PERCOFINS AS PERCOFINS_ENT, B.VLCOFINS AS VLCOFINS_ENT, B.PERCFRETEFOB AS PERCFRETEFOB_ENT,
               B.VLFRETEFOB AS VLFRETEFOB_ENT, B.CUSTO_ANTES_CBS, B.PERC_CBS, B.BASE_CBS, B.VLCBS,
               ROUND(NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0),3) AS CUSTO_CALC,
               B.MARGEM, B.PERCICMS_SAID, B.PERPIS AS PERPIS_SAID, B.PERCOFINS AS PERCOFINS_SAID, B.VLST,
               ROUND(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                     NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,6) AS INDICE,
               ROUND((NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0)) /
                     NULLIF(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                            NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,0),3) AS PR_FUTURO,
               ROUND((NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0)) /
                     NULLIF(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                            NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,0) + NVL(B.VLST,0),3) AS PRECOFINAL
          FROM (SELECT E.CODFILIAL, P.CODPROD, P.DESCRICAO, P.CLASSEVENDA, P.NBM AS NCM, CBS.CODIGO_TRIBUTACAO,
                       CBS.DESCRICAO_TRIBUTACAO, PF.CHAVENATURAL AS TIPO_IMPOSTO,
                       NVL(NULL,NVL(E.VLULTPCOMPRA,0)) AS VLULTPCOMPRA,
                       CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                            THEN NVL(TE.PERIPI,0) ELSE 0 END AS PERCIPI,
                       ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                             CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                                  THEN NVL(TE.PERIPI,0) ELSE 0 END / 100,3) AS VLIPI,
                       NVL(TE.PERCST,0) AS PERCST,
                       NVL(PF.PERCICMS_ENT,0) AS PERCICMS_ENT,
                       NVL(PF.PERC_BASE_RED,0) AS PERC_BASE_RED_ENT,
                       DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                              NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) AS PERCICM_CUSTO,
                       ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                             DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                    NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100,3) AS VLICMS,
                       NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0))) AS PERPIS,
                       ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                              NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                              DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                     NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                              ABS(NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0)))) / 100,3) AS VLPIS,
                       NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0))) AS PERCOFINS,
                       ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                              NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                              DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                     NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                              ABS(NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0)))) / 100,3) AS VLCOFINS,
                       DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                              NVL(TE.PERCFRETEFOB,0)) AS PERCFRETEFOB,
                       ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                             DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                                    NVL(TE.PERCFRETEFOB,0)) / 100,3) AS VLFRETEFOB,
                       NVL(TP.MARGEM,0) AS MARGEM,
                       NVL(PF.PERCICMS_SAID,0) AS PERCICMS_SAID,
                       NVL(TP.VLST,0) AS VLST,
                       NVL(CBS.PERC_CBS,0) AS PERC_CBS,
                       ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                             NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                             DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                    NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                             NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                             CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                                  THEN NVL(TE.PERIPI,0) ELSE 0 END / 100,3) AS BASE_CBS,
                       ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                              NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                              DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                     NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                              NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                              CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                                   THEN NVL(TE.PERIPI,0) ELSE 0 END / 100) *
                              NVL(CBS.PERC_CBS,0) / 100,3) AS VLCBS,
                       ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) +
                             NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                             CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                                  THEN NVL(TE.PERIPI,0) ELSE 0 END / 100 -
                             NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                             DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                    NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                             (NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                              NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                              DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                     NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                              ABS(NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0)))) / 100 -
                             (NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                              NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                              DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                     NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                              ABS(NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0)))) / 100 +
                             NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                             DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                                    NVL(TE.PERCFRETEFOB,0)) / 100,3) AS CUSTO_ANTES_CBS
                  FROM PCPRODUT P, PCTABTRIBENT TE, PCFILIAL FIL, PCFORNEC F, PCFORNECFILIAL FF,
                       PCPRODFILIAL PF, PCCONSUM CON, PCEST E, PCPRINCIPATIVO PA, PCSECAO S,
                       PCDEPTO D, PCLINHAPROD LP, PCCATEGORIA CAT, PCEXPISCOFINSITEM EXP,
                       PCREGIAO REG, PCTABPR TP, PCTRIBUT TR,
                       (SELECT T.CODIGO_TRIBUTACAO, T.DESCRICAO_TRIBUTACAO, N.NCM,
                               REGEXP_REPLACE(TO_CHAR(N.NCM),'[^0-9]','') AS NCM_NORMALIZADO,
                               NVL(T.PERC_CBS,0) AS PERC_CBS
                          FROM PCTRIBUTACAO T, PCTRIBUTACAO_FILTRO_NCM N
                         WHERE T.CODIGO_TRIBUTACAO = N.CODIGO_TRIBUTACAO) CBS
                 WHERE P.CODPROD = TE.CODPROD
                   AND P.CODEPTO = S.CODEPTO
                   AND P.CODSEC = S.CODSEC
                   AND P.CODEPTO = D.CODEPTO
                   AND TE.UFDESTINO = FIL.UF
                   AND TE.UFORIGEM = F.ESTADO
                   AND F.CODFORNEC = P.CODFORNEC
                   AND F.CODFORNEC = FF.CODFORNEC
                   AND P.CODPROD = PF.CODPROD
                   AND PF.CODFILIAL = DECODE(NVL(P.CODFILIAL,'99'),'99',FIL.CODIGO,P.CODFILIAL)
                   AND PF.CODFILIAL = FIL.CODIGO
                   AND PF.CODFILIAL = E.CODFILIAL
                   AND PF.CODPROD = E.CODPROD
                   AND PF.CODFILIAL = FF.CODFILIAL
                   AND P.CODPRINCIPATIVO = PA.CODPRINCIPATIVO(+)
                   AND P.CODLINHAPROD = LP.CODLINHA(+)
                   AND P.CODCATEGORIA = CAT.CODCATEGORIA(+)
                   AND P.CODSEC = CAT.CODSEC(+)
                   AND TP.CODST = TR.CODST
                   AND TE.CODEXCECAOPISCOFINS = EXP.CODEXCECAO(+)
                   AND EXP.TIPOMOVIMENTACAO(+) = '1E'
                   AND TE.CODFISCALENT = EXP.CODFISCAL(+)
                   AND F.SUFRAMA = EXP.SUFRAMA(+)
                   AND F.TIPOPESSOA = EXP.TIPOPESSOA(+)
                   AND P.CODPROD = TP.CODPROD
                   AND INSTR('&PARES_TRES', ',' || TO_CHAR(E.CODFILIAL) || ':' || TO_CHAR(TP.NUMREGIAO) || ',') > 0
                   AND REG.NUMREGIAO = TP.NUMREGIAO
                   AND NVL(P.PRECIFICESTRANGEIRA,'N') = 'N'
                   AND P.DTEXCLUSAO IS NULL
                   AND NVL(PF.FORALINHA,'XX') = 'N'
                   AND F.CODFORNEC = DECODE(NVL(&FORNECEDOR,0),0,P.CODFORNEC,&FORNECEDOR)
                   AND EXISTS (SELECT 1
                                 FROM PCLIB
                                WHERE CODTABELA = TO_CHAR(3)
                                  AND (CODIGON = NVL(P.CODFORNEC,CODIGON) OR CODIGON = 999999)
                                  AND CODFUNC = 1
                                  AND CODIGOA IS NOT NULL)
                   AND EXISTS (SELECT 1
                                 FROM PCLIB
                                WHERE CODTABELA = TO_CHAR(2)
                                  AND (CODIGON = NVL(P.CODEPTO,CODIGON) OR CODIGON = 9999)
                                  AND CODFUNC = 1
                                  AND CODIGOA IS NOT NULL)
                   AND INSTR('&FILIAIS_TRES', ',' || TO_CHAR(E.CODFILIAL) || ',') > 0
                   AND REGEXP_REPLACE(TO_CHAR(P.NBM),'[^0-9]','') = CBS.NCM_NORMALIZADO(+)) B
          ) X) Y
 WHERE Y.RANKPRODUTO BETWEEN 1 AND 100
 ORDER BY Y.CLASSEVENDA NULLS LAST, Y.DESCRICAO, Y.CODPROD, TO_NUMBER(Y.CODFILIAL), Y.CODIGO_TRIBUTACAO NULLS LAST;

-- BLOCO 4 — o que HOJE devolve e os PARES não (consulta inteira, sem página). Esperado: 0.
SELECT COUNT(*) AS SO_HOJE FROM (
    SELECT B.CODFILIAL, B.CODPROD, B.DESCRICAO, B.CLASSEVENDA, B.NCM, B.CODIGO_TRIBUTACAO, B.DESCRICAO_TRIBUTACAO, B.TIPO_IMPOSTO,
           B.VLULTPCOMPRA, B.PERCIPI, B.VLIPI, B.PERCST, B.PERCICMS_ENT, B.PERC_BASE_RED_ENT,
           B.PERCICM_CUSTO, B.VLICMS AS VLICMS_ENT, B.PERPIS AS PERPIS_ENT, B.VLPIS AS VLPIS_ENT,
           B.PERCOFINS AS PERCOFINS_ENT, B.VLCOFINS AS VLCOFINS_ENT, B.PERCFRETEFOB AS PERCFRETEFOB_ENT,
           B.VLFRETEFOB AS VLFRETEFOB_ENT, B.CUSTO_ANTES_CBS, B.PERC_CBS, B.BASE_CBS, B.VLCBS,
           ROUND(NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0),3) AS CUSTO_CALC,
           B.MARGEM, B.PERCICMS_SAID, B.PERPIS AS PERPIS_SAID, B.PERCOFINS AS PERCOFINS_SAID, B.VLST,
           ROUND(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                 NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,6) AS INDICE,
           ROUND((NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0)) /
                 NULLIF(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                        NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,0),3) AS PR_FUTURO,
           ROUND((NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0)) /
                 NULLIF(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                        NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,0) + NVL(B.VLST,0),3) AS PRECOFINAL
      FROM (SELECT E.CODFILIAL, P.CODPROD, P.DESCRICAO, P.CLASSEVENDA, P.NBM AS NCM, CBS.CODIGO_TRIBUTACAO,
                   CBS.DESCRICAO_TRIBUTACAO, PF.CHAVENATURAL AS TIPO_IMPOSTO,
                   NVL(NULL,NVL(E.VLULTPCOMPRA,0)) AS VLULTPCOMPRA,
                   CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                        THEN NVL(TE.PERIPI,0) ELSE 0 END AS PERCIPI,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                              THEN NVL(TE.PERIPI,0) ELSE 0 END / 100,3) AS VLIPI,
                   NVL(TE.PERCST,0) AS PERCST,
                   NVL(PF.PERCICMS_ENT,0) AS PERCICMS_ENT,
                   NVL(PF.PERC_BASE_RED,0) AS PERC_BASE_RED_ENT,
                   DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                          NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) AS PERCICM_CUSTO,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100,3) AS VLICMS,
                   NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0))) AS PERPIS,
                   ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0)))) / 100,3) AS VLPIS,
                   NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0))) AS PERCOFINS,
                   ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0)))) / 100,3) AS VLCOFINS,
                   DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                          NVL(TE.PERCFRETEFOB,0)) AS PERCFRETEFOB,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                                NVL(TE.PERCFRETEFOB,0)) / 100,3) AS VLFRETEFOB,
                   NVL(TP.MARGEM,0) AS MARGEM,
                   NVL(PF.PERCICMS_SAID,0) AS PERCICMS_SAID,
                   NVL(TP.VLST,0) AS VLST,
                   NVL(CBS.PERC_CBS,0) AS PERC_CBS,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                              THEN NVL(TE.PERIPI,0) ELSE 0 END / 100,3) AS BASE_CBS,
                   ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                               THEN NVL(TE.PERIPI,0) ELSE 0 END / 100) *
                          NVL(CBS.PERC_CBS,0) / 100,3) AS VLCBS,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) +
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                              THEN NVL(TE.PERIPI,0) ELSE 0 END / 100 -
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                         (NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0)))) / 100 -
                         (NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0)))) / 100 +
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                                NVL(TE.PERCFRETEFOB,0)) / 100,3) AS CUSTO_ANTES_CBS
              FROM PCPRODUT P, PCTABTRIBENT TE, PCFILIAL FIL, PCFORNEC F, PCFORNECFILIAL FF,
                   PCPRODFILIAL PF, PCCONSUM CON, PCEST E, PCPRINCIPATIVO PA, PCSECAO S,
                   PCDEPTO D, PCLINHAPROD LP, PCCATEGORIA CAT, PCEXPISCOFINSITEM EXP,
                   PCREGIAO REG, PCTABPR TP, PCTRIBUT TR,
                   (SELECT T.CODIGO_TRIBUTACAO, T.DESCRICAO_TRIBUTACAO, N.NCM,
                           REGEXP_REPLACE(TO_CHAR(N.NCM),'[^0-9]','') AS NCM_NORMALIZADO,
                           NVL(T.PERC_CBS,0) AS PERC_CBS
                      FROM PCTRIBUTACAO T, PCTRIBUTACAO_FILTRO_NCM N
                     WHERE T.CODIGO_TRIBUTACAO = N.CODIGO_TRIBUTACAO) CBS
             WHERE P.CODPROD = TE.CODPROD
               AND P.CODEPTO = S.CODEPTO
               AND P.CODSEC = S.CODSEC
               AND P.CODEPTO = D.CODEPTO
               AND TE.UFDESTINO = FIL.UF
               AND TE.UFORIGEM = F.ESTADO
               AND F.CODFORNEC = P.CODFORNEC
               AND F.CODFORNEC = FF.CODFORNEC
               AND P.CODPROD = PF.CODPROD
               AND PF.CODFILIAL = DECODE(NVL(P.CODFILIAL,'99'),'99',FIL.CODIGO,P.CODFILIAL)
               AND PF.CODFILIAL = FIL.CODIGO
               AND PF.CODFILIAL = E.CODFILIAL
               AND PF.CODPROD = E.CODPROD
               AND PF.CODFILIAL = FF.CODFILIAL
               AND P.CODPRINCIPATIVO = PA.CODPRINCIPATIVO(+)
               AND P.CODLINHAPROD = LP.CODLINHA(+)
               AND P.CODCATEGORIA = CAT.CODCATEGORIA(+)
               AND P.CODSEC = CAT.CODSEC(+)
               AND TP.CODST = TR.CODST
               AND TE.CODEXCECAOPISCOFINS = EXP.CODEXCECAO(+)
               AND EXP.TIPOMOVIMENTACAO(+) = '1E'
               AND TE.CODFISCALENT = EXP.CODFISCAL(+)
               AND F.SUFRAMA = EXP.SUFRAMA(+)
               AND F.TIPOPESSOA = EXP.TIPOPESSOA(+)
               AND P.CODPROD = TP.CODPROD
               AND TP.NUMREGIAO = &REGIAO_HOJE
               AND REG.NUMREGIAO = TP.NUMREGIAO
               AND NVL(P.PRECIFICESTRANGEIRA,'N') = 'N'
               AND P.DTEXCLUSAO IS NULL
               AND NVL(PF.FORALINHA,'XX') = 'N'
               AND F.CODFORNEC = DECODE(NVL(&FORNECEDOR,0),0,P.CODFORNEC,&FORNECEDOR)
               AND EXISTS (SELECT 1
                             FROM PCLIB
                            WHERE CODTABELA = TO_CHAR(3)
                              AND (CODIGON = NVL(P.CODFORNEC,CODIGON) OR CODIGON = 999999)
                              AND CODFUNC = 1
                              AND CODIGOA IS NOT NULL)
               AND EXISTS (SELECT 1
                             FROM PCLIB
                            WHERE CODTABELA = TO_CHAR(2)
                              AND (CODIGON = NVL(P.CODEPTO,CODIGON) OR CODIGON = 9999)
                              AND CODFUNC = 1
                              AND CODIGOA IS NOT NULL)
               AND E.CODFILIAL IN ('&FILIAL_HOJE')
               AND REGEXP_REPLACE(TO_CHAR(P.NBM),'[^0-9]','') = CBS.NCM_NORMALIZADO(+)) B
  MINUS
    SELECT B.CODFILIAL, B.CODPROD, B.DESCRICAO, B.CLASSEVENDA, B.NCM, B.CODIGO_TRIBUTACAO, B.DESCRICAO_TRIBUTACAO, B.TIPO_IMPOSTO,
           B.VLULTPCOMPRA, B.PERCIPI, B.VLIPI, B.PERCST, B.PERCICMS_ENT, B.PERC_BASE_RED_ENT,
           B.PERCICM_CUSTO, B.VLICMS AS VLICMS_ENT, B.PERPIS AS PERPIS_ENT, B.VLPIS AS VLPIS_ENT,
           B.PERCOFINS AS PERCOFINS_ENT, B.VLCOFINS AS VLCOFINS_ENT, B.PERCFRETEFOB AS PERCFRETEFOB_ENT,
           B.VLFRETEFOB AS VLFRETEFOB_ENT, B.CUSTO_ANTES_CBS, B.PERC_CBS, B.BASE_CBS, B.VLCBS,
           ROUND(NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0),3) AS CUSTO_CALC,
           B.MARGEM, B.PERCICMS_SAID, B.PERPIS AS PERPIS_SAID, B.PERCOFINS AS PERCOFINS_SAID, B.VLST,
           ROUND(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                 NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,6) AS INDICE,
           ROUND((NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0)) /
                 NULLIF(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                        NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,0),3) AS PR_FUTURO,
           ROUND((NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0)) /
                 NULLIF(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                        NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,0) + NVL(B.VLST,0),3) AS PRECOFINAL
      FROM (SELECT E.CODFILIAL, P.CODPROD, P.DESCRICAO, P.CLASSEVENDA, P.NBM AS NCM, CBS.CODIGO_TRIBUTACAO,
                   CBS.DESCRICAO_TRIBUTACAO, PF.CHAVENATURAL AS TIPO_IMPOSTO,
                   NVL(NULL,NVL(E.VLULTPCOMPRA,0)) AS VLULTPCOMPRA,
                   CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                        THEN NVL(TE.PERIPI,0) ELSE 0 END AS PERCIPI,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                              THEN NVL(TE.PERIPI,0) ELSE 0 END / 100,3) AS VLIPI,
                   NVL(TE.PERCST,0) AS PERCST,
                   NVL(PF.PERCICMS_ENT,0) AS PERCICMS_ENT,
                   NVL(PF.PERC_BASE_RED,0) AS PERC_BASE_RED_ENT,
                   DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                          NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) AS PERCICM_CUSTO,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100,3) AS VLICMS,
                   NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0))) AS PERPIS,
                   ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0)))) / 100,3) AS VLPIS,
                   NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0))) AS PERCOFINS,
                   ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0)))) / 100,3) AS VLCOFINS,
                   DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                          NVL(TE.PERCFRETEFOB,0)) AS PERCFRETEFOB,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                                NVL(TE.PERCFRETEFOB,0)) / 100,3) AS VLFRETEFOB,
                   NVL(TP.MARGEM,0) AS MARGEM,
                   NVL(PF.PERCICMS_SAID,0) AS PERCICMS_SAID,
                   NVL(TP.VLST,0) AS VLST,
                   NVL(CBS.PERC_CBS,0) AS PERC_CBS,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                              THEN NVL(TE.PERIPI,0) ELSE 0 END / 100,3) AS BASE_CBS,
                   ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                               THEN NVL(TE.PERIPI,0) ELSE 0 END / 100) *
                          NVL(CBS.PERC_CBS,0) / 100,3) AS VLCBS,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) +
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                              THEN NVL(TE.PERIPI,0) ELSE 0 END / 100 -
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                         (NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0)))) / 100 -
                         (NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0)))) / 100 +
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                                NVL(TE.PERCFRETEFOB,0)) / 100,3) AS CUSTO_ANTES_CBS
              FROM PCPRODUT P, PCTABTRIBENT TE, PCFILIAL FIL, PCFORNEC F, PCFORNECFILIAL FF,
                   PCPRODFILIAL PF, PCCONSUM CON, PCEST E, PCPRINCIPATIVO PA, PCSECAO S,
                   PCDEPTO D, PCLINHAPROD LP, PCCATEGORIA CAT, PCEXPISCOFINSITEM EXP,
                   PCREGIAO REG, PCTABPR TP, PCTRIBUT TR,
                   (SELECT T.CODIGO_TRIBUTACAO, T.DESCRICAO_TRIBUTACAO, N.NCM,
                           REGEXP_REPLACE(TO_CHAR(N.NCM),'[^0-9]','') AS NCM_NORMALIZADO,
                           NVL(T.PERC_CBS,0) AS PERC_CBS
                      FROM PCTRIBUTACAO T, PCTRIBUTACAO_FILTRO_NCM N
                     WHERE T.CODIGO_TRIBUTACAO = N.CODIGO_TRIBUTACAO) CBS
             WHERE P.CODPROD = TE.CODPROD
               AND P.CODEPTO = S.CODEPTO
               AND P.CODSEC = S.CODSEC
               AND P.CODEPTO = D.CODEPTO
               AND TE.UFDESTINO = FIL.UF
               AND TE.UFORIGEM = F.ESTADO
               AND F.CODFORNEC = P.CODFORNEC
               AND F.CODFORNEC = FF.CODFORNEC
               AND P.CODPROD = PF.CODPROD
               AND PF.CODFILIAL = DECODE(NVL(P.CODFILIAL,'99'),'99',FIL.CODIGO,P.CODFILIAL)
               AND PF.CODFILIAL = FIL.CODIGO
               AND PF.CODFILIAL = E.CODFILIAL
               AND PF.CODPROD = E.CODPROD
               AND PF.CODFILIAL = FF.CODFILIAL
               AND P.CODPRINCIPATIVO = PA.CODPRINCIPATIVO(+)
               AND P.CODLINHAPROD = LP.CODLINHA(+)
               AND P.CODCATEGORIA = CAT.CODCATEGORIA(+)
               AND P.CODSEC = CAT.CODSEC(+)
               AND TP.CODST = TR.CODST
               AND TE.CODEXCECAOPISCOFINS = EXP.CODEXCECAO(+)
               AND EXP.TIPOMOVIMENTACAO(+) = '1E'
               AND TE.CODFISCALENT = EXP.CODFISCAL(+)
               AND F.SUFRAMA = EXP.SUFRAMA(+)
               AND F.TIPOPESSOA = EXP.TIPOPESSOA(+)
               AND P.CODPROD = TP.CODPROD
               AND INSTR('&PARES_UMA', ',' || TO_CHAR(E.CODFILIAL) || ':' || TO_CHAR(TP.NUMREGIAO) || ',') > 0
               AND REG.NUMREGIAO = TP.NUMREGIAO
               AND NVL(P.PRECIFICESTRANGEIRA,'N') = 'N'
               AND P.DTEXCLUSAO IS NULL
               AND NVL(PF.FORALINHA,'XX') = 'N'
               AND F.CODFORNEC = DECODE(NVL(&FORNECEDOR,0),0,P.CODFORNEC,&FORNECEDOR)
               AND EXISTS (SELECT 1
                             FROM PCLIB
                            WHERE CODTABELA = TO_CHAR(3)
                              AND (CODIGON = NVL(P.CODFORNEC,CODIGON) OR CODIGON = 999999)
                              AND CODFUNC = 1
                              AND CODIGOA IS NOT NULL)
               AND EXISTS (SELECT 1
                             FROM PCLIB
                            WHERE CODTABELA = TO_CHAR(2)
                              AND (CODIGON = NVL(P.CODEPTO,CODIGON) OR CODIGON = 9999)
                              AND CODFUNC = 1
                              AND CODIGOA IS NOT NULL)
               AND INSTR('&FILIAIS_UMA', ',' || TO_CHAR(E.CODFILIAL) || ',') > 0
               AND REGEXP_REPLACE(TO_CHAR(P.NBM),'[^0-9]','') = CBS.NCM_NORMALIZADO(+)) B
);

-- BLOCO 5 — o que os PARES devolvem e HOJE não. Esperado: 0.
SELECT COUNT(*) AS SO_PARES FROM (
    SELECT B.CODFILIAL, B.CODPROD, B.DESCRICAO, B.CLASSEVENDA, B.NCM, B.CODIGO_TRIBUTACAO, B.DESCRICAO_TRIBUTACAO, B.TIPO_IMPOSTO,
           B.VLULTPCOMPRA, B.PERCIPI, B.VLIPI, B.PERCST, B.PERCICMS_ENT, B.PERC_BASE_RED_ENT,
           B.PERCICM_CUSTO, B.VLICMS AS VLICMS_ENT, B.PERPIS AS PERPIS_ENT, B.VLPIS AS VLPIS_ENT,
           B.PERCOFINS AS PERCOFINS_ENT, B.VLCOFINS AS VLCOFINS_ENT, B.PERCFRETEFOB AS PERCFRETEFOB_ENT,
           B.VLFRETEFOB AS VLFRETEFOB_ENT, B.CUSTO_ANTES_CBS, B.PERC_CBS, B.BASE_CBS, B.VLCBS,
           ROUND(NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0),3) AS CUSTO_CALC,
           B.MARGEM, B.PERCICMS_SAID, B.PERPIS AS PERPIS_SAID, B.PERCOFINS AS PERCOFINS_SAID, B.VLST,
           ROUND(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                 NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,6) AS INDICE,
           ROUND((NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0)) /
                 NULLIF(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                        NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,0),3) AS PR_FUTURO,
           ROUND((NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0)) /
                 NULLIF(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                        NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,0) + NVL(B.VLST,0),3) AS PRECOFINAL
      FROM (SELECT E.CODFILIAL, P.CODPROD, P.DESCRICAO, P.CLASSEVENDA, P.NBM AS NCM, CBS.CODIGO_TRIBUTACAO,
                   CBS.DESCRICAO_TRIBUTACAO, PF.CHAVENATURAL AS TIPO_IMPOSTO,
                   NVL(NULL,NVL(E.VLULTPCOMPRA,0)) AS VLULTPCOMPRA,
                   CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                        THEN NVL(TE.PERIPI,0) ELSE 0 END AS PERCIPI,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                              THEN NVL(TE.PERIPI,0) ELSE 0 END / 100,3) AS VLIPI,
                   NVL(TE.PERCST,0) AS PERCST,
                   NVL(PF.PERCICMS_ENT,0) AS PERCICMS_ENT,
                   NVL(PF.PERC_BASE_RED,0) AS PERC_BASE_RED_ENT,
                   DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                          NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) AS PERCICM_CUSTO,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100,3) AS VLICMS,
                   NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0))) AS PERPIS,
                   ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0)))) / 100,3) AS VLPIS,
                   NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0))) AS PERCOFINS,
                   ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0)))) / 100,3) AS VLCOFINS,
                   DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                          NVL(TE.PERCFRETEFOB,0)) AS PERCFRETEFOB,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                                NVL(TE.PERCFRETEFOB,0)) / 100,3) AS VLFRETEFOB,
                   NVL(TP.MARGEM,0) AS MARGEM,
                   NVL(PF.PERCICMS_SAID,0) AS PERCICMS_SAID,
                   NVL(TP.VLST,0) AS VLST,
                   NVL(CBS.PERC_CBS,0) AS PERC_CBS,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                              THEN NVL(TE.PERIPI,0) ELSE 0 END / 100,3) AS BASE_CBS,
                   ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                               THEN NVL(TE.PERIPI,0) ELSE 0 END / 100) *
                          NVL(CBS.PERC_CBS,0) / 100,3) AS VLCBS,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) +
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                              THEN NVL(TE.PERIPI,0) ELSE 0 END / 100 -
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                         (NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0)))) / 100 -
                         (NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0)))) / 100 +
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                                NVL(TE.PERCFRETEFOB,0)) / 100,3) AS CUSTO_ANTES_CBS
              FROM PCPRODUT P, PCTABTRIBENT TE, PCFILIAL FIL, PCFORNEC F, PCFORNECFILIAL FF,
                   PCPRODFILIAL PF, PCCONSUM CON, PCEST E, PCPRINCIPATIVO PA, PCSECAO S,
                   PCDEPTO D, PCLINHAPROD LP, PCCATEGORIA CAT, PCEXPISCOFINSITEM EXP,
                   PCREGIAO REG, PCTABPR TP, PCTRIBUT TR,
                   (SELECT T.CODIGO_TRIBUTACAO, T.DESCRICAO_TRIBUTACAO, N.NCM,
                           REGEXP_REPLACE(TO_CHAR(N.NCM),'[^0-9]','') AS NCM_NORMALIZADO,
                           NVL(T.PERC_CBS,0) AS PERC_CBS
                      FROM PCTRIBUTACAO T, PCTRIBUTACAO_FILTRO_NCM N
                     WHERE T.CODIGO_TRIBUTACAO = N.CODIGO_TRIBUTACAO) CBS
             WHERE P.CODPROD = TE.CODPROD
               AND P.CODEPTO = S.CODEPTO
               AND P.CODSEC = S.CODSEC
               AND P.CODEPTO = D.CODEPTO
               AND TE.UFDESTINO = FIL.UF
               AND TE.UFORIGEM = F.ESTADO
               AND F.CODFORNEC = P.CODFORNEC
               AND F.CODFORNEC = FF.CODFORNEC
               AND P.CODPROD = PF.CODPROD
               AND PF.CODFILIAL = DECODE(NVL(P.CODFILIAL,'99'),'99',FIL.CODIGO,P.CODFILIAL)
               AND PF.CODFILIAL = FIL.CODIGO
               AND PF.CODFILIAL = E.CODFILIAL
               AND PF.CODPROD = E.CODPROD
               AND PF.CODFILIAL = FF.CODFILIAL
               AND P.CODPRINCIPATIVO = PA.CODPRINCIPATIVO(+)
               AND P.CODLINHAPROD = LP.CODLINHA(+)
               AND P.CODCATEGORIA = CAT.CODCATEGORIA(+)
               AND P.CODSEC = CAT.CODSEC(+)
               AND TP.CODST = TR.CODST
               AND TE.CODEXCECAOPISCOFINS = EXP.CODEXCECAO(+)
               AND EXP.TIPOMOVIMENTACAO(+) = '1E'
               AND TE.CODFISCALENT = EXP.CODFISCAL(+)
               AND F.SUFRAMA = EXP.SUFRAMA(+)
               AND F.TIPOPESSOA = EXP.TIPOPESSOA(+)
               AND P.CODPROD = TP.CODPROD
               AND INSTR('&PARES_UMA', ',' || TO_CHAR(E.CODFILIAL) || ':' || TO_CHAR(TP.NUMREGIAO) || ',') > 0
               AND REG.NUMREGIAO = TP.NUMREGIAO
               AND NVL(P.PRECIFICESTRANGEIRA,'N') = 'N'
               AND P.DTEXCLUSAO IS NULL
               AND NVL(PF.FORALINHA,'XX') = 'N'
               AND F.CODFORNEC = DECODE(NVL(&FORNECEDOR,0),0,P.CODFORNEC,&FORNECEDOR)
               AND EXISTS (SELECT 1
                             FROM PCLIB
                            WHERE CODTABELA = TO_CHAR(3)
                              AND (CODIGON = NVL(P.CODFORNEC,CODIGON) OR CODIGON = 999999)
                              AND CODFUNC = 1
                              AND CODIGOA IS NOT NULL)
               AND EXISTS (SELECT 1
                             FROM PCLIB
                            WHERE CODTABELA = TO_CHAR(2)
                              AND (CODIGON = NVL(P.CODEPTO,CODIGON) OR CODIGON = 9999)
                              AND CODFUNC = 1
                              AND CODIGOA IS NOT NULL)
               AND INSTR('&FILIAIS_UMA', ',' || TO_CHAR(E.CODFILIAL) || ',') > 0
               AND REGEXP_REPLACE(TO_CHAR(P.NBM),'[^0-9]','') = CBS.NCM_NORMALIZADO(+)) B
  MINUS
    SELECT B.CODFILIAL, B.CODPROD, B.DESCRICAO, B.CLASSEVENDA, B.NCM, B.CODIGO_TRIBUTACAO, B.DESCRICAO_TRIBUTACAO, B.TIPO_IMPOSTO,
           B.VLULTPCOMPRA, B.PERCIPI, B.VLIPI, B.PERCST, B.PERCICMS_ENT, B.PERC_BASE_RED_ENT,
           B.PERCICM_CUSTO, B.VLICMS AS VLICMS_ENT, B.PERPIS AS PERPIS_ENT, B.VLPIS AS VLPIS_ENT,
           B.PERCOFINS AS PERCOFINS_ENT, B.VLCOFINS AS VLCOFINS_ENT, B.PERCFRETEFOB AS PERCFRETEFOB_ENT,
           B.VLFRETEFOB AS VLFRETEFOB_ENT, B.CUSTO_ANTES_CBS, B.PERC_CBS, B.BASE_CBS, B.VLCBS,
           ROUND(NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0),3) AS CUSTO_CALC,
           B.MARGEM, B.PERCICMS_SAID, B.PERPIS AS PERPIS_SAID, B.PERCOFINS AS PERCOFINS_SAID, B.VLST,
           ROUND(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                 NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,6) AS INDICE,
           ROUND((NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0)) /
                 NULLIF(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                        NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,0),3) AS PR_FUTURO,
           ROUND((NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0)) /
                 NULLIF(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                        NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,0) + NVL(B.VLST,0),3) AS PRECOFINAL
      FROM (SELECT E.CODFILIAL, P.CODPROD, P.DESCRICAO, P.CLASSEVENDA, P.NBM AS NCM, CBS.CODIGO_TRIBUTACAO,
                   CBS.DESCRICAO_TRIBUTACAO, PF.CHAVENATURAL AS TIPO_IMPOSTO,
                   NVL(NULL,NVL(E.VLULTPCOMPRA,0)) AS VLULTPCOMPRA,
                   CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                        THEN NVL(TE.PERIPI,0) ELSE 0 END AS PERCIPI,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                              THEN NVL(TE.PERIPI,0) ELSE 0 END / 100,3) AS VLIPI,
                   NVL(TE.PERCST,0) AS PERCST,
                   NVL(PF.PERCICMS_ENT,0) AS PERCICMS_ENT,
                   NVL(PF.PERC_BASE_RED,0) AS PERC_BASE_RED_ENT,
                   DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                          NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) AS PERCICM_CUSTO,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100,3) AS VLICMS,
                   NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0))) AS PERPIS,
                   ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0)))) / 100,3) AS VLPIS,
                   NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0))) AS PERCOFINS,
                   ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0)))) / 100,3) AS VLCOFINS,
                   DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                          NVL(TE.PERCFRETEFOB,0)) AS PERCFRETEFOB,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                                NVL(TE.PERCFRETEFOB,0)) / 100,3) AS VLFRETEFOB,
                   NVL(TP.MARGEM,0) AS MARGEM,
                   NVL(PF.PERCICMS_SAID,0) AS PERCICMS_SAID,
                   NVL(TP.VLST,0) AS VLST,
                   NVL(CBS.PERC_CBS,0) AS PERC_CBS,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                              THEN NVL(TE.PERIPI,0) ELSE 0 END / 100,3) AS BASE_CBS,
                   ROUND((NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                               THEN NVL(TE.PERIPI,0) ELSE 0 END / 100) *
                          NVL(CBS.PERC_CBS,0) / 100,3) AS VLCBS,
                   ROUND(NVL(NULL,NVL(E.VLULTPCOMPRA,0)) +
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                              THEN NVL(TE.PERIPI,0) ELSE 0 END / 100 -
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                         (NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0)))) / 100 -
                         (NVL(NULL,NVL(E.VLULTPCOMPRA,0)) -
                          NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                          DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                 NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                          ABS(NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0)))) / 100 +
                         NVL(NULL,NVL(E.VLULTPCOMPRA,0)) *
                         DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                                NVL(TE.PERCFRETEFOB,0)) / 100,3) AS CUSTO_ANTES_CBS
              FROM PCPRODUT P, PCTABTRIBENT TE, PCFILIAL FIL, PCFORNEC F, PCFORNECFILIAL FF,
                   PCPRODFILIAL PF, PCCONSUM CON, PCEST E, PCPRINCIPATIVO PA, PCSECAO S,
                   PCDEPTO D, PCLINHAPROD LP, PCCATEGORIA CAT, PCEXPISCOFINSITEM EXP,
                   PCREGIAO REG, PCTABPR TP, PCTRIBUT TR,
                   (SELECT T.CODIGO_TRIBUTACAO, T.DESCRICAO_TRIBUTACAO, N.NCM,
                           REGEXP_REPLACE(TO_CHAR(N.NCM),'[^0-9]','') AS NCM_NORMALIZADO,
                           NVL(T.PERC_CBS,0) AS PERC_CBS
                      FROM PCTRIBUTACAO T, PCTRIBUTACAO_FILTRO_NCM N
                     WHERE T.CODIGO_TRIBUTACAO = N.CODIGO_TRIBUTACAO) CBS
             WHERE P.CODPROD = TE.CODPROD
               AND P.CODEPTO = S.CODEPTO
               AND P.CODSEC = S.CODSEC
               AND P.CODEPTO = D.CODEPTO
               AND TE.UFDESTINO = FIL.UF
               AND TE.UFORIGEM = F.ESTADO
               AND F.CODFORNEC = P.CODFORNEC
               AND F.CODFORNEC = FF.CODFORNEC
               AND P.CODPROD = PF.CODPROD
               AND PF.CODFILIAL = DECODE(NVL(P.CODFILIAL,'99'),'99',FIL.CODIGO,P.CODFILIAL)
               AND PF.CODFILIAL = FIL.CODIGO
               AND PF.CODFILIAL = E.CODFILIAL
               AND PF.CODPROD = E.CODPROD
               AND PF.CODFILIAL = FF.CODFILIAL
               AND P.CODPRINCIPATIVO = PA.CODPRINCIPATIVO(+)
               AND P.CODLINHAPROD = LP.CODLINHA(+)
               AND P.CODCATEGORIA = CAT.CODCATEGORIA(+)
               AND P.CODSEC = CAT.CODSEC(+)
               AND TP.CODST = TR.CODST
               AND TE.CODEXCECAOPISCOFINS = EXP.CODEXCECAO(+)
               AND EXP.TIPOMOVIMENTACAO(+) = '1E'
               AND TE.CODFISCALENT = EXP.CODFISCAL(+)
               AND F.SUFRAMA = EXP.SUFRAMA(+)
               AND F.TIPOPESSOA = EXP.TIPOPESSOA(+)
               AND P.CODPROD = TP.CODPROD
               AND TP.NUMREGIAO = &REGIAO_HOJE
               AND REG.NUMREGIAO = TP.NUMREGIAO
               AND NVL(P.PRECIFICESTRANGEIRA,'N') = 'N'
               AND P.DTEXCLUSAO IS NULL
               AND NVL(PF.FORALINHA,'XX') = 'N'
               AND F.CODFORNEC = DECODE(NVL(&FORNECEDOR,0),0,P.CODFORNEC,&FORNECEDOR)
               AND EXISTS (SELECT 1
                             FROM PCLIB
                            WHERE CODTABELA = TO_CHAR(3)
                              AND (CODIGON = NVL(P.CODFORNEC,CODIGON) OR CODIGON = 999999)
                              AND CODFUNC = 1
                              AND CODIGOA IS NOT NULL)
               AND EXISTS (SELECT 1
                             FROM PCLIB
                            WHERE CODTABELA = TO_CHAR(2)
                              AND (CODIGON = NVL(P.CODEPTO,CODIGON) OR CODIGON = 9999)
                              AND CODFUNC = 1
                              AND CODIGOA IS NOT NULL)
               AND E.CODFILIAL IN ('&FILIAL_HOJE')
               AND REGEXP_REPLACE(TO_CHAR(P.NBM),'[^0-9]','') = CBS.NCM_NORMALIZADO(+)) B
);
