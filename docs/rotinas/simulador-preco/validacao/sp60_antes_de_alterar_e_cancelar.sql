-- ============================================================================
-- sp60 — antes da spec da etapa 4 (alterar e cancelar o pré-pedido)
--
-- Rode na HOMOLOGAÇÃO, com o mesmo usuário da API. Só SELECT. Cada bloco devolve UMA célula em JSON.
--
-- 1. Tipo e tamanho das colunas que o cancelar grava na TAB_PRE_PEDIDO_CAB (MOTIVOPOS é texto livre,
--    Gabriel 14/12/2026: o tamanho vira o limite do campo na tela) e se aceitam nulo.
-- 2. Como a 9815 preenche o MOTIVOPOS hoje: quantos cancelados têm motivo, o maior tamanho usado e
--    5 exemplos recentes. Diz se o motivo é obrigatório na prática.
-- 3. (plano da etapa 4, Task 1) Entre os pré-pedidos LIBERADOS ('L'), quantos cairiam em cada bloqueio
--    de alterar (D18): algum item com bonificação, frete, seguro, despesas, ST fora da nota ou pauta
--    diferente de zero; TIPOCALCST nulo; TIPOCALCST diferente de 'N'; produto repetido na filial.
--    Diz se o nulo do TIPOCALCST é comum (aí conta como 'N') e quantos Liberados ficariam bloqueados.
-- 4. (Task 3) O SQL de ImpedimentosDosItens, igual ao da API, com o 44266 no lugar dos binds. Esperado:
--    COMEXTRAS 0 e REPETIDOS nulo (o 44266 foi gravado pela web).
--
-- RESULTADOS (homologação, 14/12/2026):
--   1. MOTIVOPOS VARCHAR2(200), nulo aceito; CODFUNCCANCELA NUMBER, DTCANCELA DATE, POSICAO CHAR(1).
--   3. 15.877 Liberados; 69 (0,43%) cairiam em algum bloqueio de alterar: 44 com extras (bonificação,
--      frete, seguro, despesas, ST fora da nota ou pauta), 27 com TIPOCALCST diferente de 'N', nenhum com
--      produto repetido na filial (alguns têm mais de um motivo). TIPOCALCST nulo: nenhum (o NVL para 'N'
--      fica só de guarda). A regra D18 quase não trava pedido da 9815.
--   4. 44266: COMEXTRAS 0 e REPETIDOS nulo, como esperado. O SQL de ImpedimentosDosItens roda e lê certo.
--   2. 219 cancelados, 209 com motivo (10 sem), o maior com 81 caracteres. Exemplos: "AAAAAE", "FAIL",
--      "erro ao gerar pediddo", "pedido de teste". Texto livre, quase sempre preenchido.
-- ============================================================================

-- 1
SELECT JSON_ARRAYAGG(
         JSON_OBJECT('coluna' VALUE column_name, 'tipo' VALUE data_type,
                     'tamanho' VALUE char_length, 'bytes' VALUE data_length,
                     'nulo' VALUE nullable)
         ORDER BY column_id RETURNING VARCHAR2(4000)) AS bloco1
  FROM all_tab_columns
 WHERE table_name = 'TAB_PRE_PEDIDO_CAB'
   AND column_name IN ('MOTIVOPOS', 'CODFUNCCANCELA', 'DTCANCELA', 'POSICAO');

-- 2  (1ª versão deu ORA-00937: contagem e subconsulta no mesmo SELECT; agora em duas partes)
SELECT JSON_OBJECT(
         'cancelados' VALUE t.cancelados,
         'com_motivo' VALUE t.com_motivo,
         'maior'      VALUE t.maior,
         'exemplos'   VALUE e.exemplos
         RETURNING VARCHAR2(4000)) AS bloco2
  FROM (SELECT COUNT(*) AS cancelados, COUNT(motivopos) AS com_motivo, MAX(LENGTH(motivopos)) AS maior
          FROM tab_pre_pedido_cab
         WHERE posicao = 'C') t,
       (SELECT JSON_ARRAYAGG(JSON_OBJECT('n' VALUE codprepedido,
                 'dt' VALUE TO_CHAR(dtcancela, 'dd/mm/yyyy'), 'motivo' VALUE motivopos)
                 RETURNING VARCHAR2(3000)) AS exemplos
          FROM (SELECT codprepedido, dtcancela, motivopos
                  FROM tab_pre_pedido_cab
                 WHERE posicao = 'C' AND motivopos IS NOT NULL
                 ORDER BY NVL(dtcancela, dtlanc) DESC
                 FETCH FIRST 5 ROWS ONLY)) e;

-- 3
SELECT JSON_OBJECT(
         'liberados'      VALUE COUNT(*),
         'com_extras'     VALUE SUM(CASE WHEN x.extras > 0 THEN 1 ELSE 0 END),
         'tipo_nulo'      VALUE SUM(CASE WHEN x.tipo_nulo > 0 THEN 1 ELSE 0 END),
         'tipo_nao_n'     VALUE SUM(CASE WHEN x.tipo_outro > 0 THEN 1 ELSE 0 END),
         'com_repetido'   VALUE SUM(CASE WHEN x.repetidos > 0 THEN 1 ELSE 0 END),
         'algum_bloqueio' VALUE SUM(CASE WHEN x.extras + x.tipo_outro + x.repetidos > 0 THEN 1 ELSE 0 END)
         RETURNING VARCHAR2(4000)) AS bloco3
  FROM (SELECT c.codprepedido,
               (SELECT COUNT(*) FROM tab_pre_pedido_item i
                 WHERE i.codprepedido = c.codprepedido
                   AND (NVL(i.bnfdin,0) <> 0 OR NVL(i.bnfdin_perc,0) <> 0 OR NVL(i.bnfmerc,0) <> 0 OR NVL(i.bnfmerc_perc,0) <> 0
                     OR NVL(i.vlfrete,0) <> 0 OR NVL(i.vlseguro,0) <> 0 OR NVL(i.vldespfin,0) <> 0 OR NVL(i.vloutrasdesp,0) <> 0
                     OR NVL(i.vlfrete_nf,0) <> 0 OR NVL(i.vlseguro_nf,0) <> 0 OR NVL(i.vldespfin_nf,0) <> 0 OR NVL(i.vloutrasdesp_nf,0) <> 0
                     OR NVL(i.vlst_foranf,0) <> 0 OR NVL(i.vlpauta,0) <> 0)) AS extras,
               (SELECT COUNT(*) FROM tab_pre_pedido_item i
                 WHERE i.codprepedido = c.codprepedido AND i.tipocalcst IS NULL) AS tipo_nulo,
               (SELECT COUNT(*) FROM tab_pre_pedido_item i
                 WHERE i.codprepedido = c.codprepedido AND i.tipocalcst <> 'N') AS tipo_outro,
               (SELECT COUNT(*) FROM (SELECT i.codprod, i.codfilial FROM tab_pre_pedido_item i
                                       WHERE i.codprepedido = c.codprepedido
                                       GROUP BY i.codprod, i.codfilial HAVING COUNT(*) > 1)) AS repetidos
          FROM tab_pre_pedido_cab c
         WHERE c.posicao = 'L') x;

-- 4
SELECT E.COMEXTRAS AS ComExtras,
       R.REPETIDOS AS Repetidos
  FROM (SELECT COUNT(*) AS COMEXTRAS
          FROM TAB_PRE_PEDIDO_ITEM I
         WHERE I.CODPREPEDIDO = 44266
           AND (
       NVL(I.BNFDIN, 0) <> 0
         OR NVL(I.BNFDIN_PERC, 0) <> 0
         OR NVL(I.BNFMERC, 0) <> 0
         OR NVL(I.BNFMERC_PERC, 0) <> 0
         OR NVL(I.VLFRETE, 0) <> 0
         OR NVL(I.VLSEGURO, 0) <> 0
         OR NVL(I.VLDESPFIN, 0) <> 0
         OR NVL(I.VLOUTRASDESP, 0) <> 0
         OR NVL(I.VLFRETE_NF, 0) <> 0
         OR NVL(I.VLSEGURO_NF, 0) <> 0
         OR NVL(I.VLDESPFIN_NF, 0) <> 0
         OR NVL(I.VLOUTRASDESP_NF, 0) <> 0
         OR NVL(I.VLST_FORANF, 0) <> 0
         OR NVL(I.VLPAUTA, 0) <> 0
             OR NVL(I.TIPOCALCST, 'N') <> 'N')) E,
       (SELECT LISTAGG(X.CODPROD || '/' || TRIM(X.CODFILIAL), ',')
                 WITHIN GROUP (ORDER BY TO_NUMBER(X.CODFILIAL), X.CODPROD) AS REPETIDOS
          FROM (SELECT I.CODPROD, I.CODFILIAL
                  FROM TAB_PRE_PEDIDO_ITEM I
                 WHERE I.CODPREPEDIDO = 44266
                 GROUP BY I.CODPROD, I.CODFILIAL
                HAVING COUNT(*) > 1) X) R;
