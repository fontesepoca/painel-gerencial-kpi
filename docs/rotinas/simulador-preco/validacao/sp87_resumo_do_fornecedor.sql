-- sp87: o resumo do fornecedor no Relatório Pré-Compra — acesso, tipos e gabarito do 234
-- (spec 2026-12-18-simulador-resumo-do-fornecedor).
--
-- Só leitura. Rodar CONECTADO COMO O USUÁRIO ORACLE DA API, primeiro em homologação e depois em
-- produção: o bloco 1 mostra o que ESSE usuário enxerga. Cada bloco devolve UMA célula JSON.
--   Bloco 1: o usuário enxerga as três tabelas e a função do resumo? (dono e tipo de cada uma)
--   Bloco 2: os tipos das colunas de junção (a 9815 usa TO_NUMBER em CODFILIAL e CODFORNEC).
--   Bloco 3: a linha do data mart do 234 nas filiais do PDF, e o prazo de pagamento da função.
--
-- O que o PDF da 9815 de 18/12/2026 (homologação, folhas 45 e 46) mostra para conferir o bloco 3:
--   Verbas: Vencido   7 = 19.999,99 · 12 = 0,00 · 24 = 9.445,08 · 27 = 15.000,00
--           A Vencer  7 = 0,00      · 12 = 0,00 · 24 = 1.000,00 · 27 = 0,00
--   Estoque: Custo Rep 7 = 619.735 · 27 = 571.468;  Pr.Venda 7 = 1.027.177 · 27 = 749.207
--   Faturamento outubro (RL Fat): 7 = 367.020 · 24 = 649.507 · 27 = 477.779
--   Pz Pgto: 007
--
-- RESULTADOS (18/12/2026, Gabriel, homologação e produção, iguais nos blocos 1 e 2):
--   Bloco 1: usuário EPCTI; as três tabelas e a função são do EPCTI e estão válidas. Acesso ok.
--   Bloco 2: CODFILIAL é VARCHAR2(2) nas três; CODFORNEC, CODPROD, CODRCA e NUMREGIAO são NUMBER; DATA é DATE.
--   Bloco 3, homologação: bate com o PDF. Vencido = VL_RECEB_VENC (7: 19.999,99; 24: 9.445,08; 27: 15.000),
--            A Vencer = VL_RECEB_ABERTO (24: 1.000), Custo Rep 7 = 619.735,27, Pr.Venda 7 = 1.027.177,48,
--            outubro = VLVENDMES2_SEM_CKT (7: 367.020,41). Novembro e dezembro vazios. DPK_ANT1 nulo. Prazo 90.
--   Bloco 3, produção: os quatro meses preenchidos (7: dez 389.128,84, nov 457.862,68 sem CKT e 459.224,19
--            com CKT); verba vencida da filial 7 = -0,01; prazo 90.

-- ── Bloco 1: acesso ─────────────────────────────────────────────
SELECT JSON_OBJECT(
         'usuario' VALUE USER,
         'objetos' VALUE (
            SELECT JSON_ARRAYAGG(
                     JSON_OBJECT('nome' VALUE o.object_name, 'dono' VALUE o.owner,
                                 'tipo' VALUE o.object_type, 'situacao' VALUE o.status)
                     ORDER BY o.object_name, o.owner RETURNING CLOB)
              FROM all_objects o
             WHERE o.object_name IN ('TAB_GER_DM_PRECOMPRA_FORNEC', 'TAB_GER_FATO_FAT',
                                     'TAB_GER_FATO_DEV', 'FNC_PRAZO_PG_FORNEC')
                AND o.object_type IN ('TABLE', 'VIEW', 'SYNONYM', 'FUNCTION'))
         RETURNING CLOB) AS resultado
  FROM dual;

-- ── Bloco 2: tipos das colunas de junção ────────────────────────
SELECT JSON_OBJECT(
         'colunas' VALUE JSON_ARRAYAGG(
            JSON_OBJECT('tabela' VALUE c.table_name, 'coluna' VALUE c.column_name,
                        'tipo' VALUE c.data_type, 'tamanho' VALUE c.data_length, 'dono' VALUE c.owner)
            ORDER BY c.table_name, c.column_name RETURNING CLOB)
       RETURNING CLOB) AS resultado
  FROM all_tab_columns c
 WHERE c.table_name IN ('TAB_GER_DM_PRECOMPRA_FORNEC', 'TAB_GER_FATO_FAT', 'TAB_GER_FATO_DEV')
   AND c.column_name IN ('CODFILIAL', 'CODFORNEC', 'CODPROD', 'DATA', 'NUMREGIAO', 'CODRCA');

-- ── Bloco 3: o 234 no data mart e o prazo ───────────────────────
SELECT JSON_OBJECT(
         'prazo' VALUE FNC_PRAZO_PG_FORNEC(234),
         'filiais' VALUE (
            SELECT JSON_ARRAYAGG(
                     JSON_OBJECT(
                       'fil'          VALUE DM.CODFILIAL,
                       'receb_venc'   VALUE DM.VL_RECEB_VENC,
                       'receb_aberto' VALUE DM.VL_RECEB_ABERTO,
                       'recebido'     VALUE DM.VLR_RECEBIDO,
                       'aplicar'      VALUE DM.VLR_APLICAR,
                       'aplicado'     VALUE DM.VLR_APLICADO,
                       'custo_rep'    VALUE DM.VLCUSTOREP,
                       'pr_venda'     VALUE DM.VL_PR_VENDA,
                       'fat_atual'    VALUE DM.VLVENDMES_SEM_CKT,
                       'fat_ant1'     VALUE DM.VLVENDMES1_SEM_CKT,
                       'fat_ant2'     VALUE DM.VLVENDMES2_SEM_CKT,
                       'fat_ant3'     VALUE DM.VLVENDMES3_SEM_CKT,
                       'fat_com_ckt_ant1' VALUE DM.VLVENDMES1,
                       'cmv_ant2'     VALUE DM.CMV_ANT2,
                       'peso_ant2'    VALUE DM.PESO_ANT2,
                       'dpk_atual'    VALUE DM.DPK_ATUAL,
                       'dpk_ant1'     VALUE DM.DPK_ANT1)
                     ORDER BY TO_NUMBER(DM.CODFILIAL) RETURNING CLOB)
              FROM TAB_GER_DM_PRECOMPRA_FORNEC DM
             WHERE DM.CODFORNEC = 234
               AND DM.CODFILIAL IN (7, 12, 24, 25, 27, 28, 34, 35, 1))
         RETURNING CLOB) AS resultado
  FROM dual;
