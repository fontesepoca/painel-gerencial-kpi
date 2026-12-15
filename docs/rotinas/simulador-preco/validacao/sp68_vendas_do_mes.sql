-- ============================================================================
-- sp68 — a venda do mês: PCEST (a grade e o relatório) × tab_ger_dm_fat_prod (a 9815).
-- Só SELECT. Produto 66632, fornecedor 234, filiais 7/24/27/34, 2026.
--
-- A 9815 (tracer de 15/12/2026, F7-24-27-34) soma por MÊS da data na tab_ger_dm_fat_prod,
-- CONDVENDA IN (1,3,5,6,8), descontando a devolução (qde − qde_dev), e filtra cod_comprador = 34.
-- Giro_Mes = round((Nov + Out + Set) / 3, 2), já líquidos de devolução.
-- O simulador lê PCEST.QTVENDMES (mês atual), QTVENDMES1..3 (os três anteriores).
--
-- Tela da 9815 (Dez · Nov · Out):  F7 0·0·0   F24 0·0·30   F27 0·0·42   F34 0·0·0
-- Nosso papel  (Dez · Nov · Out · Set): F7 0·48·114·18   F24 30·40·6·0   F27 42·20·318·30
--
-- RESULTADOS (15/12/2026, HOMOLOGAÇÃO):
--   Bloco 1 (dm, filial · mês · líq. todos · líq. comprador 34 · bruta · compradores):
--     7·9·102·102·102·1   24·10·30·30·30·1   24·9·46·46·46·1   27·10·42·42·42·1   27·9·59·59·59·1
--     → nenhuma linha de novembro nem de dezembro; o filtro do comprador não muda nada (1 comprador).
--   Bloco 2 (PCEST: mês, mês1..3, devol, devol1..3):
--     7: 0·48·114·18 dev 0·0·36·0   24: 30·40·6·0 dev 0·0·120·0   27: 42·20·318·30 dev 0·0·6·0   34: zeros
--   Leitura: a base de homologação é uma cópia que parou em OUTUBRO. O "mês atual" da PCEST
--   (QTVENDMES) é outubro: F24 30 e F27 42 = outubro do dm, exatos. O papel rotula pela data de
--   emissão e chama esse mês de "Dez" — rótulo errado em homologação. Setembro não bate
--   (dm 102/46/59 × PCEST QTVENDMES1 48/40/20): as duas fontes contam diferente.
-- ============================================================================

-- Bloco 1: a tab_ger_dm_fat_prod por mês, COM e SEM o filtro do comprador.
SELECT F.CODFILIAL,
       EXTRACT(MONTH FROM F.DATA)                                         AS MES,
       SUM(F.QDE - F.QDE_DEV)                                             AS LIQ_TODOS,
       SUM(CASE WHEN F.COD_COMPRADOR = 34 THEN F.QDE - F.QDE_DEV END)     AS LIQ_COMPRADOR_34,
       SUM(F.QDE)                                                         AS QDE_BRUTA,
       COUNT(DISTINCT F.COD_COMPRADOR)                                    AS COMPRADORES
  FROM TAB_GER_DM_FAT_PROD F
 WHERE F.CONDVENDA IN (1, 3, 5, 6, 8)
   AND F.CODFORNEC = 234
   AND F.CODPROD = 66632
   AND F.CODFILIAL IN ('7', '24', '27', '34')
   AND F.DATA BETWEEN TO_DATE('01/09/2026', 'DD/MM/YYYY') AND TO_DATE('15/12/2026', 'DD/MM/YYYY')
 GROUP BY F.CODFILIAL, EXTRACT(MONTH FROM F.DATA)
 ORDER BY TO_NUMBER(F.CODFILIAL), MES DESC;

-- Bloco 2: a PCEST, o que a grade usa.
SELECT E.CODFILIAL, E.QTVENDMES AS DEZ, E.QTVENDMES1 AS NOV, E.QTVENDMES2 AS OUT_, E.QTVENDMES3 AS SET_,
       E.QTDEVOLMES, E.QTDEVOLMES1, E.QTDEVOLMES2, E.QTDEVOLMES3
  FROM PCEST E
 WHERE E.CODPROD = 66632
   AND E.CODFILIAL IN ('7', '24', '27', '34')
 ORDER BY TO_NUMBER(E.CODFILIAL);
