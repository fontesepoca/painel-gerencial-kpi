-- sp45 — A exportação do pré-pedido para o WinThor: PCSUGESTAOCOMPRAC / PCSUGESTAOCOMPRAI
--
-- Por quê: o tracer do EXPORTAR da 9815 (homologação, 08/12/2026, pré-pedido 44263) mostrou que
-- exportar = gravar uma "sugestão de compra" por filial nessas duas tabelas do WinThor. A 220
-- lê a sugestão e gera o PCPEDIDO, que guarda o pré-pedido em CODEDITAL.
--
-- Só SELECT. Rodar como EPCTI, NO AMBIENTE DE HOMOLOGAÇÃO (é lá que o 44263 existe).
-- Tudo com NVL, porque o SQL Developer não copia null.

-- ── 0. O EPCTI ENXERGA AS DUAS TABELAS? DE QUEM SÃO? ─────────────────────────
SELECT owner, object_name, object_type
  FROM all_objects
 WHERE object_name IN ('PCSUGESTAOCOMPRAC', 'PCSUGESTAOCOMPRAI')
 ORDER BY object_name, owner;

SELECT NVL(table_owner, '-') AS dono, synonym_name, NVL(table_name, '-') AS tabela
  FROM user_synonyms
 WHERE synonym_name IN ('PCSUGESTAOCOMPRAC', 'PCSUGESTAOCOMPRAI');

SELECT table_name, privilege
  FROM all_tab_privs
 WHERE table_name IN ('PCSUGESTAOCOMPRAC', 'PCSUGESTAOCOMPRAI')
   AND grantee = USER
 ORDER BY table_name, privilege;

-- ── 1. COLUNAS ───────────────────────────────────────────────────────────────
SELECT table_name, column_id, column_name, data_type,
       NVL(TO_CHAR(data_precision), '-') AS precisao, NVL(TO_CHAR(data_scale), '-') AS escala,
       data_length AS tamanho, nullable
  -- sem DATA_DEFAULT: é LONG e dá ORA-00932 em SUBSTR/NVL (rodada de 08/12/2026)
  FROM all_tab_columns
 WHERE table_name IN ('PCSUGESTAOCOMPRAC', 'PCSUGESTAOCOMPRAI')
 ORDER BY table_name, column_id;

-- ── 2. CHAVES E RESTRIÇÕES ───────────────────────────────────────────────────
SELECT c.table_name, c.constraint_name, c.constraint_type,
       NVL(cc.column_name, '-') AS coluna, NVL(TO_CHAR(cc.position), '-') AS posicao,
       NVL(c.r_constraint_name, '-') AS referencia
  FROM all_constraints c
  LEFT JOIN all_cons_columns cc
         ON cc.owner = c.owner AND cc.constraint_name = c.constraint_name
 WHERE c.table_name IN ('PCSUGESTAOCOMPRAC', 'PCSUGESTAOCOMPRAI')
   AND c.constraint_type IN ('P', 'U', 'R')
 ORDER BY c.table_name, c.constraint_type, c.constraint_name, cc.position;

-- ── 3. TRIGGERS (tabela do WinThor pode ter) ─────────────────────────────────
SELECT owner, trigger_name, table_name, triggering_event, status
  FROM all_triggers
 WHERE table_name IN ('PCSUGESTAOCOMPRAC', 'PCSUGESTAOCOMPRAI')
 ORDER BY table_name, trigger_name;

-- ── 4. O QUE A EXPORTAÇÃO DO 44263 GRAVOU ────────────────────────────────────
SELECT TO_CHAR(c.numsugestao) AS numsugestao, NVL(TO_CHAR(c.codedital), '-') AS codedital,
       NVL(TO_CHAR(c.codfornec), '-') AS codfornec, NVL(TO_CHAR(c.codfilial), '-') AS codfilial,
       NVL(TO_CHAR(c.codusuariosugestao), '-') AS usuario,
       NVL(TO_CHAR(c.datasugestao, 'DD/MM/YYYY HH24:MI'), '-') AS data
  FROM pcsugestaocomprac c
 WHERE c.codedital = 44263;

SELECT TO_CHAR(i.numsugestao) AS numsugestao, TO_CHAR(i.codprod) AS codprod,
       NVL(TO_CHAR(i.qtsugerida), '-') AS qtsugerida,
       NVL(TO_CHAR(i.pcompraliqsugerido), '-') AS pcompraliqsugerido
  FROM pcsugestaocomprai i
 WHERE i.numsugestao IN (SELECT numsugestao FROM pcsugestaocomprac WHERE codedital = 44263);

-- ── 5. A 220 JÁ GEROU O PEDIDO? ──────────────────────────────────────────────
SELECT TO_CHAR(numped) AS numped, NVL(TO_CHAR(codfilial), '-') AS codfilial,
       NVL(TO_CHAR(codfornec), '-') AS codfornec,
       NVL(TO_CHAR(codparcela), '-') AS codparcela,
       NVL(TO_CHAR(dtemissao, 'DD/MM/YYYY'), '-') AS emissao,
       NVL(obs2, '-') AS obs2, NVL(obs3, '-') AS obs3
  FROM pcpedido
 WHERE codedital = 44263;

-- ── 6. QUEM MAIS GRAVA SUGESTÃO (a numeração é dividida?) ────────────────────
-- Sugestões sem CODEDITAL vêm de outra rotina do WinThor, e disputam o mesmo max+1.
SELECT CASE WHEN codedital IS NULL THEN 'sem pré-pedido' ELSE 'da 9815' END AS origem,
       COUNT(*) AS qtd,
       NVL(TO_CHAR(MAX(datasugestao), 'DD/MM/YYYY'), '-') AS ultima
  FROM pcsugestaocomprac
 GROUP BY CASE WHEN codedital IS NULL THEN 'sem pré-pedido' ELSE 'da 9815' END;

-- ── 7. O PRAZO DO PEDIDO VEM DE ONDE? ────────────────────────────────────────
-- A sugestão não leva prazo. Compara o plano do pré-pedido, o do fornecedor e o do pedido.
SELECT TO_CHAR(cab.codprepedido) AS prepedido, NVL(TO_CHAR(cab.codplpag), '-') AS plano_pre,
       NVL(TO_CHAR(f.codparcela), '-') AS plano_fornec,
       NVL(TO_CHAR(p.codparcela), '-') AS plano_pedido
  FROM tab_pre_pedido_cab cab
  JOIN pcfornec f ON f.codfornec = cab.codfornec
  LEFT JOIN pcpedido p ON p.codedital = cab.codprepedido
 WHERE cab.codprepedido = 44263;

-- ── 8. COMO A 9815 MONTA OS PREÇOS DO ITEM (pode rodar em produção: só lê) ──
-- No tracer: PRCOMPRA 22,37384 (= o nosso custo de compra), VLST 3,404, PRNET 18,96984,
-- PRFINAL 22,37384, sem IPI e sem bonificação. Falta ver o IPI e as bonificações.
-- dif_net   = PRCOMPRA - VLST - VLIPI - PRNET  → 0 em todas? então PRNET tira ST e IPI.
-- dif_final = PRCOMPRA - PRFINAL                → o que a bonificação desconta.
SELECT CASE WHEN NVL(vlipi, 0) > 0 THEN 'com IPI' ELSE 'sem IPI' END AS ipi,
       CASE WHEN NVL(bnfdin, 0) + NVL(bnfmerc, 0) > 0 THEN 'com bonif.' ELSE 'sem bonif.' END AS bonif,
       COUNT(*) AS itens,
       SUM(CASE WHEN ABS(NVL(prcompra,0) - NVL(vlst,0) - NVL(vlipi,0) - NVL(prnet,0)) < 0.0001
                THEN 1 ELSE 0 END) AS net_tira_st_e_ipi,
       SUM(CASE WHEN ABS(NVL(prcompra,0) - NVL(vlst,0) - NVL(prnet,0)) < 0.0001
                THEN 1 ELSE 0 END) AS net_tira_so_st,
       SUM(CASE WHEN ABS(NVL(prcompra,0) - NVL(prfinal,0)) < 0.0001 THEN 1 ELSE 0 END) AS final_igual_compra
  FROM tab_pre_pedido_item
 WHERE codprepedido > 40000
 GROUP BY CASE WHEN NVL(vlipi, 0) > 0 THEN 'com IPI' ELSE 'sem IPI' END,
          CASE WHEN NVL(bnfdin, 0) + NVL(bnfmerc, 0) > 0 THEN 'com bonif.' ELSE 'sem bonif.' END
 ORDER BY 1, 2;

-- 8b. Dez exemplos com bonificação, para entender o PRFINAL.
SELECT * FROM (
  SELECT TO_CHAR(codprepedido) AS pre, TO_CHAR(codprod) AS prod, TO_CHAR(qtpedida) AS qt,
         TO_CHAR(prcompra) AS prcompra, NVL(TO_CHAR(vlst), '-') AS vlst, NVL(TO_CHAR(vlipi), '-') AS vlipi,
         TO_CHAR(prnet) AS prnet,
         NVL(TO_CHAR(bnfdin), '-') AS bnfdin, NVL(TO_CHAR(bnfdin_perc), '-') AS bnfdin_perc,
         NVL(TO_CHAR(bnfmerc), '-') AS bnfmerc, NVL(TO_CHAR(bnfmerc_perc), '-') AS bnfmerc_perc,
         TO_CHAR(prfinal) AS prfinal
    FROM tab_pre_pedido_item
   WHERE codprepedido > 40000
     AND NVL(bnfdin, 0) + NVL(bnfmerc, 0) > 0
   ORDER BY codprepedido DESC
) WHERE ROWNUM <= 10;

-- 8c. Os que NÃO seguem PRNET = PRCOMPRA - VLST - VLIPI (≈ 1.550 na produção, 08/12/2026):
-- o que mais eles têm? Frete, seguro, despesas, pauta?
SELECT * FROM (
  SELECT TO_CHAR(codprepedido) AS pre, TO_CHAR(codprod) AS prod, codfilial AS fil,
         TO_CHAR(prcompra) AS prcompra, NVL(TO_CHAR(vlst), '-') AS vlst, NVL(TO_CHAR(vlipi), '-') AS vlipi,
         TO_CHAR(prnet) AS prnet, TO_CHAR(prfinal) AS prfinal,
         TO_CHAR(ROUND(NVL(prcompra,0) - NVL(vlst,0) - NVL(vlipi,0) - NVL(prnet,0), 6)) AS sobra,
         NVL(TO_CHAR(vlfrete), '-') AS frete, NVL(TO_CHAR(vlfrete_nf), '-') AS frete_nf,
         NVL(TO_CHAR(vldespfin), '-') AS despfin, NVL(TO_CHAR(vloutrasdesp), '-') AS outras,
         NVL(TO_CHAR(vlpauta), '-') AS pauta, NVL(tipocalcst, '-') AS tipocalcst
    FROM tab_pre_pedido_item
   WHERE codprepedido > 40000
     AND ABS(NVL(prcompra,0) - NVL(vlst,0) - NVL(vlipi,0) - NVL(prnet,0)) >= 0.0001
   ORDER BY codprepedido DESC
) WHERE ROWNUM <= 15;

-- 8d. Quantos pré-pedidos usaram bonificação, em toda a história?
SELECT COUNT(*) AS itens_com_bonif, NVL(TO_CHAR(MAX(c.dtlanc), 'DD/MM/YYYY'), '-') AS ultimo
  FROM tab_pre_pedido_item i
  JOIN tab_pre_pedido_cab c ON c.codprepedido = i.codprepedido
 WHERE NVL(i.bnfdin, 0) + NVL(i.bnfmerc, 0) + NVL(i.bnfdin_perc, 0) + NVL(i.bnfmerc_perc, 0) > 0;
