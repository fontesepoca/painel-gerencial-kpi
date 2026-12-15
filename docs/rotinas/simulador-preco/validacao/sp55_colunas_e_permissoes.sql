-- ============================================================================
-- sp55 — antes do primeiro teste da gravação do pré-pedido (plano 2026-12-11, Task 6)
--
-- Rode na HOMOLOGAÇÃO, conectado COM O MESMO USUÁRIO DA API. Só SELECT.
-- Cada bloco devolve UMA célula em JSON.
--
-- 1. As colunas que o PrePedidoQueries.InserirCabecalho/InserirItem usam e que NÃO existem.
--    Esperado: [] nos dois (ou nulo = nenhuma faltando).
-- 2. O que o usuário pode fazer nas duas tabelas e na STP. Esperado: INSERT e SELECT nas
--    tabelas (ou dono = o próprio usuário) e EXECUTE na STP.
--
-- RESULTADOS (homologação, 11/12/2026):
--   1. faltando nulo: todas as colunas do INSERT existem.
--   2. usuário EPCTI, dono das duas tabelas e da STP (grants nulos: dono não precisa). OK.
-- ============================================================================


-- ── 1. Colunas que faltam ──
WITH esperadas AS (
    SELECT 'TAB_PRE_PEDIDO_CAB' AS t, COLUMN_VALUE AS c FROM TABLE(sys.odcivarchar2list(
        'CODPREPEDIDO','CODFORNEC','CODPLPAG','CODFUNCLANC','DTLANC','POSICAO','OBS1','OBS2','OBS3','OBS4'))
    UNION ALL
    SELECT 'TAB_PRE_PEDIDO_ITEM', COLUMN_VALUE FROM TABLE(sys.odcivarchar2list(
        'CODPREPEDIDO','NROITEM','CODPROD','CODFILIAL','QTPEDIDA','PRCOMPRA','PRNET','PRFINAL',
        'VLST','VLIPI','PERCIVA','PERCALIQINT','PERCALIQEXT',
        'BNFDIN','BNFDIN_PERC','BNFMERC','BNFMERC_PERC',
        'VLFRETE','VLSEGURO','VLDESPFIN','VLOUTRASDESP',
        'VLFRETE_NF','VLSEGURO_NF','VLDESPFIN_NF','VLOUTRASDESP_NF',
        'VLST_FORANF','VLPAUTA','TIPOCALCST','QT_SUGERIDA'))
)
SELECT JSON_OBJECT(
         'usuario' VALUE USER,
         'faltando' VALUE (SELECT JSON_ARRAYAGG(e.t || '.' || e.c RETURNING VARCHAR2(4000))
                             FROM esperadas e
                            WHERE NOT EXISTS (SELECT 1 FROM all_tab_columns a
                                               WHERE a.table_name = e.t AND a.column_name = e.c))
         NULL ON NULL RETURNING VARCHAR2(4000)) AS bloco1
  FROM DUAL;


-- ── 2. Permissões ──
SELECT JSON_OBJECT(
         'usuario' VALUE USER,
         'donos'   VALUE (SELECT JSON_ARRAYAGG(object_name || '@' || owner RETURNING VARCHAR2(4000))
                            FROM all_objects
                           WHERE object_name IN ('TAB_PRE_PEDIDO_CAB','TAB_PRE_PEDIDO_ITEM','STP_VALIDA_CAB_PEDIDO_COMPRA')),
         'grants'  VALUE (SELECT JSON_ARRAYAGG(table_name || ':' || privilege RETURNING VARCHAR2(4000))
                            FROM all_tab_privs
                           WHERE grantee IN (USER, 'PUBLIC')
                             AND table_name IN ('TAB_PRE_PEDIDO_CAB','TAB_PRE_PEDIDO_ITEM','STP_VALIDA_CAB_PEDIDO_COMPRA'))
         NULL ON NULL RETURNING VARCHAR2(4000)) AS bloco2
  FROM DUAL;
