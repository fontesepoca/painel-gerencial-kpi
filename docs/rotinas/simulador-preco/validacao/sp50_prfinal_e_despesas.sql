-- ============================================================================
-- sp50 — o que a 9815 grava no PRFINAL e nas colunas de despesa do item do pré-pedido
--
-- Só SELECT: nenhum INSERT, UPDATE, DELETE ou DDL. Como EPCTI.
-- Blocos 1 e 2: PRODUÇÃO (mais histórico). Bloco 3: HOMOLOGAÇÃO (o 44263 do tracer).
--
-- Por que: a etapa 2 (gravar o pré-pedido) precisa saber o que vai em cada coluna da
-- TAB_PRE_PEDIDO_ITEM. PRCOMPRA, PRNET, VLST e VLIPI já estão medidos (sp45 bloco 8, sp48).
-- Falta o PRFINAL — que difere do PRCOMPRA por centavos em parte dos itens (sp45, 8c) — e saber
-- se frete, seguro, despesas, ST fora da nota e pauta já foram usados.
--
-- Cada bloco devolve UMA célula em JSON (Gabriel, 10/12/2026): copie a célula e cole. O nulo
-- chega como null, sem o problema do SQL Developer que não copia nulo.
-- Se a célula vier cortada (CLOB grande), clique nela com o botão direito → "Single Record View"
-- ou exporte; o RETURNING CLOB já evita o limite de 4.000 caracteres.
-- ============================================================================


-- ── 1. O PRFINAL contra o PRCOMPRA, e as colunas de despesa (pré-pedidos > 40000) ──
SELECT JSON_OBJECT(
         'itens'                  VALUE COUNT(*),
         'final_igual_compra'     VALUE SUM(CASE WHEN ABS(NVL(I.PRFINAL,0) - NVL(I.PRCOMPRA,0)) < 0.000001 THEN 1 ELSE 0 END),
         'final_compra_mais_desp' VALUE SUM(CASE WHEN ABS(NVL(I.PRFINAL,0) - (NVL(I.PRCOMPRA,0) + NVL(I.VLFRETE,0) + NVL(I.VLSEGURO,0)
                                                + NVL(I.VLDESPFIN,0) + NVL(I.VLOUTRASDESP,0))) < 0.000001 THEN 1 ELSE 0 END),
         'final_zero'             VALUE SUM(CASE WHEN NVL(I.PRFINAL,0) = 0 THEN 1 ELSE 0 END),
         'com_frete'              VALUE SUM(CASE WHEN NVL(I.VLFRETE,0)      <> 0 OR NVL(I.VLFRETE_NF,0)      <> 0 THEN 1 ELSE 0 END),
         'com_seguro'             VALUE SUM(CASE WHEN NVL(I.VLSEGURO,0)     <> 0 OR NVL(I.VLSEGURO_NF,0)     <> 0 THEN 1 ELSE 0 END),
         'com_despfin'            VALUE SUM(CASE WHEN NVL(I.VLDESPFIN,0)    <> 0 OR NVL(I.VLDESPFIN_NF,0)    <> 0 THEN 1 ELSE 0 END),
         'com_outrasdesp'         VALUE SUM(CASE WHEN NVL(I.VLOUTRASDESP,0) <> 0 OR NVL(I.VLOUTRASDESP_NF,0) <> 0 THEN 1 ELSE 0 END),
         'com_st_fora_nf'         VALUE SUM(CASE WHEN NVL(I.VLST_FORANF,0)  <> 0 THEN 1 ELSE 0 END),
         'com_pauta'              VALUE SUM(CASE WHEN NVL(I.VLPAUTA,0)      <> 0 THEN 1 ELSE 0 END),
         'tipocalcst_nao_n'       VALUE SUM(CASE WHEN NVL(I.TIPOCALCST,'-') <> 'N' THEN 1 ELSE 0 END)
       ) AS bloco1
  FROM TAB_PRE_PEDIDO_ITEM I
 WHERE I.CODPREPEDIDO > 40000;


-- ── 2. Os itens em que o PRFINAL NÃO é o PRCOMPRA (os 40 mais recentes) ──
-- dif_pct = quanto o PRFINAL passa do PRCOMPRA, em %: se for sempre o frete FOB do fornecedor
-- ou do produto, aparece aqui.
SELECT JSON_ARRAYAGG(
         JSON_OBJECT(
           'pre' VALUE CODPREPEDIDO, 'fornec' VALUE CODFORNEC, 'prod' VALUE CODPROD,
           'filial' VALUE CODFILIAL, 'dtlanc' VALUE DTLANC,
           'prcompra' VALUE PRCOMPRA, 'prnet' VALUE PRNET, 'prfinal' VALUE PRFINAL,
           'dif_pct' VALUE DIF_PCT, 'vlst' VALUE VLST, 'vlipi' VALUE VLIPI,
           'vlfrete' VALUE VLFRETE, 'vlfrete_nf' VALUE VLFRETE_NF, 'tipocalcst' VALUE TIPOCALCST
           NULL ON NULL)
         ORDER BY CODPREPEDIDO DESC, NROITEM
         RETURNING CLOB) AS bloco2
  FROM (
    SELECT * FROM (
      SELECT I.CODPREPEDIDO, I.NROITEM, C.CODFORNEC, I.CODPROD, I.CODFILIAL,
             TO_CHAR(C.DTLANC,'DD/MM/YYYY') AS DTLANC,
             I.PRCOMPRA, I.PRNET, I.PRFINAL,
             ROUND((I.PRFINAL / NULLIF(I.PRCOMPRA,0) - 1) * 100, 4) AS DIF_PCT,
             I.VLST, I.VLIPI, I.VLFRETE, I.VLFRETE_NF, I.TIPOCALCST
        FROM TAB_PRE_PEDIDO_ITEM I
        JOIN TAB_PRE_PEDIDO_CAB C ON C.CODPREPEDIDO = I.CODPREPEDIDO
       WHERE I.CODPREPEDIDO > 40000
         AND ABS(NVL(I.PRFINAL,0) - NVL(I.PRCOMPRA,0)) >= 0.000001
       ORDER BY I.CODPREPEDIDO DESC, I.NROITEM
    ) WHERE ROWNUM <= 40
  );


-- (10/12/2026: o CLOB aparecia como <CLOB> no SQL Developer; um item cabe em VARCHAR2.)
-- ── 3. O 44263 do tracer (rode na HOMOLOGAÇÃO): o item inteiro, para comparar com a web ──
SELECT JSON_ARRAYAGG(
         JSON_OBJECT(
           'nroitem' VALUE I.NROITEM, 'prod' VALUE I.CODPROD, 'filial' VALUE I.CODFILIAL,
           'qtpedida' VALUE I.QTPEDIDA, 'prcompra' VALUE I.PRCOMPRA, 'prnet' VALUE I.PRNET,
           'prfinal' VALUE I.PRFINAL, 'vlst' VALUE I.VLST, 'vlipi' VALUE I.VLIPI,
           'perciva' VALUE I.PERCIVA, 'percaliqint' VALUE I.PERCALIQINT,
           'percaliqext' VALUE I.PERCALIQEXT, 'tipocalcst' VALUE I.TIPOCALCST,
           'qt_sugerida' VALUE I.QT_SUGERIDA
           NULL ON NULL)
         ORDER BY I.NROITEM
         RETURNING VARCHAR2(4000)) AS bloco3
  FROM TAB_PRE_PEDIDO_ITEM I
 WHERE I.CODPREPEDIDO = 44263;


-- ============================================================================
-- Resultado de 10/12/2026 (produção): 37.455 itens; 36.544 com PRFINAL = PRCOMPRA (97,6%);
-- 2 com PRFINAL zero; nenhum com frete, seguro ou despesas; 1.499 com ST fora da nota;
-- 764 com pauta; 2.765 com TIPOCALCST <> 'N'. Os 40 do bloco 2 são todos 'G', com VLST 0,
-- PRNET redondo e o PRFINAL de 0,006% a 0,29% acima do PRCOMPRA.
-- Os blocos 4 e 5 olham o 'G' de perto. PRODUÇÃO.
-- ============================================================================


-- ── 4. Itens 'G' recentes: onde está o ST (fora da nota?) e a pauta ──
-- st_conta = a conta clássica sobre o PRNET: (PRNET + VLIPI) × (1 + IVA) × int − PRNET × ext.
SELECT JSON_ARRAYAGG(
         JSON_OBJECT(
           'pre' VALUE CODPREPEDIDO, 'prod' VALUE CODPROD, 'fil' VALUE CODFILIAL,
           'prcompra' VALUE PRCOMPRA, 'prnet' VALUE PRNET, 'prfinal' VALUE PRFINAL,
           'vlst' VALUE VLST, 'st_fora' VALUE VLST_FORANF, 'pauta' VALUE VLPAUTA, 'vlipi' VALUE VLIPI,
           'iva' VALUE PERCIVA, 'int' VALUE PERCALIQINT, 'ext' VALUE PERCALIQEXT,
           'st_conta' VALUE ST_CONTA
           NULL ON NULL)
         ORDER BY CODPREPEDIDO DESC, NROITEM
         RETURNING VARCHAR2(4000)) AS bloco4
  FROM (
    SELECT * FROM (
      SELECT I.CODPREPEDIDO, I.NROITEM, I.CODPROD, I.CODFILIAL,
             I.PRCOMPRA, I.PRNET, I.PRFINAL, I.VLST, I.VLST_FORANF, I.VLPAUTA, I.VLIPI,
             I.PERCIVA, I.PERCALIQINT, I.PERCALIQEXT,
             ROUND((NVL(I.PRNET,0) + NVL(I.VLIPI,0)) * (1 + NVL(I.PERCIVA,0)/100) * NVL(I.PERCALIQINT,0)/100
                   - NVL(I.PRNET,0) * NVL(I.PERCALIQEXT,0)/100, 6) AS ST_CONTA
        FROM TAB_PRE_PEDIDO_ITEM I
       WHERE I.CODPREPEDIDO > 40000
         AND I.TIPOCALCST = 'G'
       ORDER BY I.CODPREPEDIDO DESC, I.NROITEM
    ) WHERE ROWNUM <= 10
  );


-- ── 5. Quem é 'G': por fornecedor (o fornecedor é sempre 'G', ou mistura?) ──
SELECT JSON_ARRAYAGG(
         JSON_OBJECT('fornec' VALUE CODFORNEC, 'itens_g' VALUE ITENS_G, 'itens_n' VALUE ITENS_N,
                     'com_st_fora' VALUE COM_FORA, 'com_pauta' VALUE COM_PAUTA, 'ultimo' VALUE ULTIMO)
         ORDER BY ITENS_G DESC
         RETURNING VARCHAR2(4000)) AS bloco5
  FROM (
    SELECT * FROM (
      SELECT C.CODFORNEC,
             SUM(CASE WHEN I.TIPOCALCST = 'G' THEN 1 ELSE 0 END)                    AS ITENS_G,
             SUM(CASE WHEN NVL(I.TIPOCALCST,'N') = 'N' THEN 1 ELSE 0 END)           AS ITENS_N,
             SUM(CASE WHEN NVL(I.VLST_FORANF,0) <> 0 THEN 1 ELSE 0 END)             AS COM_FORA,
             SUM(CASE WHEN NVL(I.VLPAUTA,0) <> 0 THEN 1 ELSE 0 END)                 AS COM_PAUTA,
             MAX(I.CODPREPEDIDO)                                                    AS ULTIMO
        FROM TAB_PRE_PEDIDO_ITEM I
        JOIN TAB_PRE_PEDIDO_CAB C ON C.CODPREPEDIDO = I.CODPREPEDIDO
       WHERE I.CODPREPEDIDO > 40000
       GROUP BY C.CODFORNEC
      HAVING SUM(CASE WHEN I.TIPOCALCST = 'G' OR NVL(I.VLST_FORANF,0) <> 0 OR NVL(I.VLPAUTA,0) <> 0 THEN 1 ELSE 0 END) > 0
       ORDER BY 2 DESC
    ) WHERE ROWNUM <= 25
  );
