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


-- ============================================================================
-- Resultado de 10/12/2026: o 'G' não é "tem ST" (os 10 mais recentes, do fornecedor 18, não têm
-- ST nenhum) nem regra do fornecedor (o mesmo fornecedor tem 'G' e 'N'). Decisão D16 da spec da
-- etapa 2: a web grava sempre 'N'.
-- ============================================================================


-- ── 6. A BASE DO IPI quando o item tem ST e IPI (PRODUÇÃO, 11/12/2026) ──
-- Pergunta da revisão da spec da etapa 2: o IPI da 9815 é sobre o NET (sem ST) ou sobre o custo
-- com ST? O percentual que dá número "redondo" (5; 6,5; 9,75…) é a base certa:
--   pct_sobre_net    = VLIPI ÷ PRNET
--   pct_sobre_com_st = VLIPI ÷ (PRNET + VLST)
-- E a conta clássica do ST com o IPI dentro (st_conta), para ver se fecha com o VLST.
SELECT JSON_ARRAYAGG(
         JSON_OBJECT(
           'pre' VALUE CODPREPEDIDO, 'prod' VALUE CODPROD, 'fil' VALUE CODFILIAL,
           'prcompra' VALUE PRCOMPRA, 'prnet' VALUE PRNET, 'vlst' VALUE VLST, 'vlipi' VALUE VLIPI,
           'pct_sobre_net' VALUE PCT_NET, 'pct_sobre_com_st' VALUE PCT_COM_ST,
           'st_conta' VALUE ST_CONTA, 'tipocalcst' VALUE TIPOCALCST
           NULL ON NULL)
         ORDER BY CODPREPEDIDO DESC, NROITEM
         RETURNING VARCHAR2(4000)) AS bloco6
  FROM (
    SELECT * FROM (
      SELECT I.CODPREPEDIDO, I.NROITEM, I.CODPROD, I.CODFILIAL, I.PRCOMPRA, I.PRNET, I.VLST, I.VLIPI,
             ROUND(I.VLIPI / NULLIF(I.PRNET,0) * 100, 4)                 AS PCT_NET,
             ROUND(I.VLIPI / NULLIF(I.PRNET + I.VLST,0) * 100, 4)        AS PCT_COM_ST,
             ROUND((I.PRNET + I.VLIPI) * (1 + I.PERCIVA/100) * I.PERCALIQINT/100
                   - I.PRNET * I.PERCALIQEXT/100, 4)                     AS ST_CONTA,
             I.TIPOCALCST
        FROM TAB_PRE_PEDIDO_ITEM I
       WHERE I.CODPREPEDIDO > 40000
         AND NVL(I.VLST,0) > 0 AND NVL(I.VLIPI,0) > 0
       ORDER BY I.CODPREPEDIDO DESC, I.NROITEM
    ) WHERE ROWNUM <= 12
  );


-- Resultado do bloco 6 (11/12/2026): os 12 itens (todos com PRNET redondo = NET digitado) dão
-- IPI de 5,0000% sobre o PRNET e 4,2891% sobre PRNET + VLST: o IPI é sobre o NET, sem o ST. E a
-- conta clássica com o IPI dentro fecha com o VLST nos 12.


-- ── 6b. O mesmo, só nos itens de preço NÃO digitado (PRNET quebrado, sem ser redondo) ──
-- O bloco 6 só pegou preço digitado. Aqui, o custo veio da última compra (C = VLULTPCOMPRA, com ST):
-- o IPI é sobre o PRNET (C − ST) ou sobre o C?
SELECT JSON_ARRAYAGG(
         JSON_OBJECT(
           'pre' VALUE CODPREPEDIDO, 'prod' VALUE CODPROD, 'fil' VALUE CODFILIAL,
           'prcompra' VALUE PRCOMPRA, 'prnet' VALUE PRNET, 'vlst' VALUE VLST, 'vlipi' VALUE VLIPI,
           'pct_sobre_net' VALUE PCT_NET, 'pct_sobre_com_st' VALUE PCT_COM_ST,
           'tipocalcst' VALUE TIPOCALCST
           NULL ON NULL)
         ORDER BY CODPREPEDIDO DESC, NROITEM
         RETURNING VARCHAR2(4000)) AS bloco6b
  FROM (
    SELECT * FROM (
      SELECT I.CODPREPEDIDO, I.NROITEM, I.CODPROD, I.CODFILIAL, I.PRCOMPRA, I.PRNET, I.VLST, I.VLIPI,
             ROUND(I.VLIPI / NULLIF(I.PRNET,0) * 100, 4)                 AS PCT_NET,
             ROUND(I.VLIPI / NULLIF(I.PRNET + I.VLST,0) * 100, 4)        AS PCT_COM_ST,
             I.TIPOCALCST
        FROM TAB_PRE_PEDIDO_ITEM I
       WHERE I.CODPREPEDIDO > 40000
         AND NVL(I.VLST,0) > 0 AND NVL(I.VLIPI,0) > 0
         AND MOD(I.PRNET * 100, 1) <> 0
       ORDER BY I.CODPREPEDIDO DESC, I.NROITEM
    ) WHERE ROWNUM <= 12
  );


-- Resultado do bloco 6b (11/12/2026): no preço NÃO digitado, nenhum % é redondo (4,9787; 3,1259;
-- 4,025…). E o VLST e o VLIPI são VALORES FIXOS repetidos entre produtos de PRNET diferentes:
-- 2243, 2244, 2245 e 44921 (F27, 44579) têm VLST 2,772 e VLIPI 2,288 com PRNET 45,955519 e
-- 46,116225. Sempre PRNET = PRCOMPRA − VLST − VLIPI. Hipótese: no preço não digitado, a 9815 copia
-- o ST e o IPI em R$ da ÚLTIMA ENTRADA (PCEST), em vez de calcular. Os blocos 7 conferem.


-- ── 7a. As colunas do PCEST da última entrada e de IPI (o nome exato) ──
SELECT JSON_ARRAYAGG(column_name ORDER BY column_id RETURNING VARCHAR2(4000)) AS bloco7a
  FROM all_tab_columns
 WHERE table_name = 'PCEST'
   AND (column_name LIKE '%ULTENT%' OR column_name LIKE '%IPI%' OR column_name LIKE '%ULTPCOMPRA%');


-- ── 7b. O PCEST de HOJE dos produtos do bloco 6b, ao lado do que a 9815 gravou ──
-- Se VLSTULTENT bater com o VLST gravado, a hipótese se confirma para o ST. Para o IPI, veja no
-- 7a se há uma coluna de IPI da última entrada e acrescente-a aqui (E.<coluna>).
-- O PCEST pode ter mudado desde novembro (nova entrada): diferença em produto com entrada nova
-- não derruba a hipótese.
SELECT JSON_ARRAYAGG(
         JSON_OBJECT(
           'pre' VALUE I.CODPREPEDIDO, 'prod' VALUE I.CODPROD, 'fil' VALUE I.CODFILIAL,
           'gravou_vlst' VALUE I.VLST, 'gravou_vlipi' VALUE I.VLIPI,
           'gravou_c' VALUE I.PRCOMPRA - I.VLIPI,
           'hoje_vlultpcompra' VALUE E.VLULTPCOMPRA, 'hoje_vlstultent' VALUE E.VLSTULTENT,
           'hoje_iva' VALUE E.IVAULTENT, 'hoje_int' VALUE E.ALIQICMS1ULTENT, 'hoje_ext' VALUE E.ALIQICMS2ULTENT,
           'hoje_dtultent' VALUE TO_CHAR(E.DTULTENT,'DD/MM/YYYY')
           NULL ON NULL)
         ORDER BY I.CODPREPEDIDO DESC, I.NROITEM
         RETURNING VARCHAR2(4000)) AS bloco7b
  FROM TAB_PRE_PEDIDO_ITEM I
  JOIN PCEST E ON E.CODPROD = I.CODPROD AND E.CODFILIAL = I.CODFILIAL
 WHERE (I.CODPREPEDIDO, I.CODPROD) IN ((44579,2243),(44579,44921),(44578,19567),(44578,9921),
                                      (44578,55909),(44486,64233),(44486,64234),(44486,64231));


-- Resultado dos blocos 7 (11/12/2026): a hipótese "copia o R$ da última entrada" NÃO se confirma.
-- O PCEST tem VLIPIULTENT, PERCIPIULTENT e BASEIPIULTENT (7a). No 7b, os produtos da F7 (44486)
-- têm o ST da última entrada ZERADO e a 9815 gravou ST 2,0454 — o ST veio de outra fonte (a figura
-- de saída, como o 66632: divergência 1). O IPI do 64234 é 3,25% do custo com ST (C = VLULTPCOMPRA
-- = 12,776133), como o simulador faz. Os da F27 tiveram entrada nova depois do pré-pedido e não
-- servem de prova. Os valores repetidos entre produtos (64231 e 64234 gravaram o mesmo) ficam sem
-- explicação. Conclusão para a etapa 2: IPI sobre C no preço não digitado (como hoje) e sobre o NET
-- no preço digitado (bloco 6); o PRNET (o único que vai ao WinThor) não depende do IPI.
