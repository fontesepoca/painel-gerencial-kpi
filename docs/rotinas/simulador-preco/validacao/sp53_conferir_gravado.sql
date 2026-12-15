-- ============================================================================
-- sp53 — o pré-pedido gravado pela web, coluna por coluna (plano 2026-12-11, Task 8)
--
-- Rode na HOMOLOGAÇÃO. Só SELECT. Cada bloco devolve UMA célula em JSON.
-- Troque o número 44266 se for conferir outro.
--
-- 1. O cabeçalho do pré-pedido web.
-- 2. Os itens dele, com o PCEST de hoje ao lado (o que a conta usou).
-- 3. O mesmo produto e filial no último pré-pedido da 9815 (OBS4 começando por "9815"),
--    para comparar as colunas que a web preenche com as que a 9815 preenche.
--
-- RESULTADOS (homologação, 11/12/2026, pré-pedido 44266, o primeiro da web):
--   2. 1 item, 66633 F7, 100 un: PRCOMPRA = PRNET = PRFINAL = 7,125056 (= VLULTPCOMPRA), VLST 0,
--      VLIPI 0, IVA e alíquotas 0, TIPOCALCST N, bonificação e despesas 0, QT_SUGERIDA nula.
--      Bate com a conta da web: o PCEST desse produto na F7 não tem figura de ST (IVA/alíquotas 0).
--   3. A 9815 (44229 e 44101) gravou o mesmo item com NET 7,13 digitado e ST 1,0848, pela figura
--      de SAÍDA (IVA 51,19 / int 18 / ext 12): 7,13 x 1,5119 x 0,18 - 7,13 x 0,12 = 1,084772;
--      PRCOMPRA 8,214772. É a divergência 1 (ST de entrada pelo PCEST, não pela figura de saída)
--      num caso real: aqui o PCEST não tem ST nenhum. O PRNET, que a exportação manda à 220
--      (pcompraliqsugerido), fica quase igual (7,125056 x 7,13); o PRCOMPRA e o VLST, não.
-- ============================================================================


-- ── 1. Cabeçalho ──
SELECT JSON_OBJECT(
         'codprepedido' VALUE C.CODPREPEDIDO, 'codfornec' VALUE C.CODFORNEC, 'codplpag' VALUE C.CODPLPAG,
         'codfunclanc' VALUE C.CODFUNCLANC, 'dtlanc' VALUE TO_CHAR(C.DTLANC, 'DD/MM/YYYY HH24:MI:SS'),
         'posicao' VALUE C.POSICAO, 'motivopos' VALUE C.MOTIVOPOS,
         'obs1' VALUE C.OBS1, 'obs2' VALUE C.OBS2, 'obs3' VALUE C.OBS3, 'obs4' VALUE C.OBS4,
         'codfuncexp' VALUE C.CODFUNCEXP, 'dtexp' VALUE C.DTEXP, 'codfunccancela' VALUE C.CODFUNCCANCELA,
         'codfunclibera' VALUE C.CODFUNCLIBERA
         NULL ON NULL RETURNING VARCHAR2(4000)) AS bloco1
  FROM TAB_PRE_PEDIDO_CAB C
 WHERE C.CODPREPEDIDO = 44266;


-- ── 2. Itens, com o PCEST de hoje ──
SELECT JSON_ARRAYAGG(JSON_OBJECT(
         'nroitem' VALUE I.NROITEM, 'codprod' VALUE I.CODPROD, 'codfilial' VALUE I.CODFILIAL,
         'qtpedida' VALUE I.QTPEDIDA, 'prcompra' VALUE I.PRCOMPRA, 'prnet' VALUE I.PRNET, 'prfinal' VALUE I.PRFINAL,
         'vlst' VALUE I.VLST, 'vlipi' VALUE I.VLIPI, 'perciva' VALUE I.PERCIVA,
         'percaliqint' VALUE I.PERCALIQINT, 'percaliqext' VALUE I.PERCALIQEXT, 'tipocalcst' VALUE I.TIPOCALCST,
         'bnf' VALUE NVL(I.BNFDIN,0) + NVL(I.BNFDIN_PERC,0) + NVL(I.BNFMERC,0) + NVL(I.BNFMERC_PERC,0),
         'desp' VALUE NVL(I.VLFRETE,0) + NVL(I.VLSEGURO,0) + NVL(I.VLDESPFIN,0) + NVL(I.VLOUTRASDESP,0)
                    + NVL(I.VLFRETE_NF,0) + NVL(I.VLSEGURO_NF,0) + NVL(I.VLDESPFIN_NF,0) + NVL(I.VLOUTRASDESP_NF,0),
         'vlst_foranf' VALUE I.VLST_FORANF, 'vlpauta' VALUE I.VLPAUTA, 'qt_sugerida' VALUE I.QT_SUGERIDA,
         'pcest_vlultpcompra' VALUE E.VLULTPCOMPRA, 'pcest_iva' VALUE E.IVAULTENT,
         'pcest_int' VALUE E.ALIQICMS1ULTENT, 'pcest_ext' VALUE E.ALIQICMS2ULTENT,
         'pcest_percipi' VALUE E.PERCIPIULTENT
         NULL ON NULL) ORDER BY I.NROITEM RETURNING VARCHAR2(4000)) AS bloco2
  FROM TAB_PRE_PEDIDO_ITEM I
  LEFT JOIN PCEST E ON E.CODPROD = I.CODPROD AND E.CODFILIAL = I.CODFILIAL
 WHERE I.CODPREPEDIDO = 44266;


-- ── 3. O mesmo produto e filial no último pré-pedido da 9815 ──
SELECT JSON_ARRAYAGG(JSON_OBJECT(
         'codprepedido' VALUE X.CODPREPEDIDO, 'dtlanc' VALUE TO_CHAR(X.DTLANC, 'DD/MM/YYYY'), 'posicao' VALUE X.POSICAO,
         'codplpag' VALUE X.CODPLPAG, 'codprod' VALUE X.CODPROD, 'codfilial' VALUE X.CODFILIAL,
         'qtpedida' VALUE X.QTPEDIDA, 'prcompra' VALUE X.PRCOMPRA, 'prnet' VALUE X.PRNET, 'prfinal' VALUE X.PRFINAL,
         'vlst' VALUE X.VLST, 'vlipi' VALUE X.VLIPI, 'perciva' VALUE X.PERCIVA,
         'percaliqint' VALUE X.PERCALIQINT, 'percaliqext' VALUE X.PERCALIQEXT, 'tipocalcst' VALUE X.TIPOCALCST,
         'qt_sugerida' VALUE X.QT_SUGERIDA
         NULL ON NULL) RETURNING VARCHAR2(4000)) AS bloco3
  FROM (SELECT C.CODPREPEDIDO, C.DTLANC, C.POSICAO, C.CODPLPAG, I.CODPROD, I.CODFILIAL, I.QTPEDIDA,
               I.PRCOMPRA, I.PRNET, I.PRFINAL, I.VLST, I.VLIPI, I.PERCIVA, I.PERCALIQINT, I.PERCALIQEXT,
               I.TIPOCALCST, I.QT_SUGERIDA
          FROM TAB_PRE_PEDIDO_CAB C
          JOIN TAB_PRE_PEDIDO_ITEM I ON I.CODPREPEDIDO = C.CODPREPEDIDO
          JOIN TAB_PRE_PEDIDO_ITEM W ON W.CODPROD = I.CODPROD AND W.CODFILIAL = I.CODFILIAL AND W.CODPREPEDIDO = 44266
         WHERE C.OBS4 LIKE '9815%'
         ORDER BY C.DTLANC DESC
         FETCH FIRST 3 ROWS ONLY) X;
