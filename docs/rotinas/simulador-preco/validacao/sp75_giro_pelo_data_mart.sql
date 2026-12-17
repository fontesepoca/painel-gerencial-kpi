-- sp75: a venda dos meses pelo data mart da 9815 e os dias úteis
-- (plano 2026-12-17-simulador-giro-e-cobertura, Task 1).
--
-- Rodar em PRODUÇÃO, só leitura. São 4 blocos, e cada um devolve UMA célula JSON.
--   Bloco 1: os tipos das colunas que entram na junção.
--   Bloco 2: os índices das duas tabelas.
--   Bloco 3: o 65118 na filial 7, com as contas da spec calculadas no banco (o gabarito da tela).
--   Bloco 4: o custo da soma para todos os produtos × filiais do fornecedor 234. Anotar o "Elapsed
--            time" do cliente SQL. É o PIOR caso: o fornecedor inteiro de uma vez.
--   Bloco 5: o custo do que a grade faz de verdade: UMA página (100 linhas) com as duas somas novas, a
--            venda e os dias úteis. É o que cada página da grade passa a pagar a mais.
--
-- RESULTADOS (17/12/2026, Gabriel, PRODUÇÃO):
--   Bloco 1: CODFILIAL é VARCHAR2(2) nas duas tabelas, e a grade também usa texto: comparação direta, sem
--            conversão. O data mart é do esquema EPCTI e a PCDIASUTEIS, do EPOCA.
--   Bloco 2: o data mart tem índice por CODPROD (IDX_DM_FAT_PROD_CODPROD e TAB_G_DM_FAT_P_IDX100:
--            CODPROD, CODFORNEC, DATA). A PCDIASUTEIS tem a PK (CODFILIAL, DATA). Não falta índice.
--   Bloco 3: 65118/7: Disp 11.355; meses 876 / 1.392 / 2.988, e dezembro até ontem 1.524; GMês 1.752;
--            dias úteis 12 de 21; Ritmo 2.667; Cob 6,481; Cob ritmo 4,258.
--   Bloco 4: 11.121 pares, 362 com venda, soma de 330.638 (igual nas duas rodadas). Elapsed time: (a informar).
--   Bloco 5, 1ª rodada (ORDER BY codprod crescente): 100 linhas, 0 com venda, dias úteis "12 de 23"
--            (o MAX das filiais: alguma filial tem 23 dias úteis em dezembro; a 7 tem 21, bloco 3).
--            Amostra fraca: os 100 códigos mais antigos não vendem, e a busca no índice volta vazia.
--            Trocado para os códigos mais NOVOS (DESC): 100 linhas, 3 com venda, "12 de 23".
--            O cliente SQL não mostrou o Elapsed time: o bloco 6 mede no próprio banco.
--   Bloco 6 (17/12/2026, produção): bloco 4 = 1,13 s (fornecedor 234 inteiro, 11.121 linhas, soma 378.384
--            com o mês atual); bloco 5 = 0,07 s (uma página de 100 linhas, venda + dias úteis, soma 386,
--            2.264 dias úteis somados). Cada página da grade paga ~0,07 s a mais: dentro do limite.

-- ── Bloco 1: tipos ─────────────────────────────────────────────────────────────────────────────
SELECT JSON_OBJECT(
         'colunas' VALUE JSON_ARRAYAGG(
            JSON_OBJECT('tabela' VALUE c.table_name, 'coluna' VALUE c.column_name,
                        'tipo' VALUE c.data_type, 'tamanho' VALUE c.data_length, 'dono' VALUE c.owner
                        NULL ON NULL)
            ORDER BY c.table_name, c.column_name RETURNING CLOB)
       RETURNING CLOB) AS resultado
  FROM all_tab_columns c
 WHERE (c.table_name = 'TAB_GER_DM_FAT_PROD'
        AND c.column_name IN ('CODFILIAL','CODPROD','DATA','QDE','QDE_DEV','CONDVENDA'))
    OR (c.table_name = 'PCDIASUTEIS'
        AND c.column_name IN ('CODFILIAL','DATA','DIAVENDAS','DIAFINANCEIRO'));

-- ── Bloco 2: índices ───────────────────────────────────────────────────────────────────────────
SELECT JSON_OBJECT(
         'indices' VALUE JSON_ARRAYAGG(
            JSON_OBJECT('tabela' VALUE i.table_name, 'indice' VALUE i.index_name,
                        'posicao' VALUE i.column_position, 'coluna' VALUE i.column_name
                        NULL ON NULL)
            ORDER BY i.table_name, i.index_name, i.column_position RETURNING CLOB)
       NULL ON NULL RETURNING CLOB) AS resultado
  FROM all_ind_columns i
 WHERE i.table_name IN ('TAB_GER_DM_FAT_PROD', 'PCDIASUTEIS');

-- ── Bloco 3: o 65118 na filial 7, as contas no banco ───────────────────────────────────────────
WITH v AS (
  SELECT NVL(SUM(CASE WHEN f.data >= TRUNC(SYSDATE,'MM') THEN f.qde - NVL(f.qde_dev,0) END),0) AS m0,
         NVL(SUM(CASE WHEN f.data <  TRUNC(SYSDATE,'MM')
                       AND f.data >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-1) THEN f.qde - NVL(f.qde_dev,0) END),0) AS m1,
         NVL(SUM(CASE WHEN f.data <  ADD_MONTHS(TRUNC(SYSDATE,'MM'),-1)
                       AND f.data >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-2) THEN f.qde - NVL(f.qde_dev,0) END),0) AS m2,
         NVL(SUM(CASE WHEN f.data <  ADD_MONTHS(TRUNC(SYSDATE,'MM'),-2) THEN f.qde - NVL(f.qde_dev,0) END),0) AS m3
    FROM tab_ger_dm_fat_prod f
   WHERE f.codfilial = '7' AND f.codprod = 65118
     AND f.condvenda IN (1,3,5,6,8)
     AND f.data >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-3)
     AND f.data <  TRUNC(SYSDATE)
),
d AS (
  SELECT COUNT(CASE WHEN u.data < TRUNC(SYSDATE) THEN 1 END) AS passados,
         COUNT(*)                                            AS do_mes
    FROM pcdiasuteis u
   WHERE u.codfilial = 7
     AND NVL(u.diavendas, u.diafinanceiro) = 'S'
     AND u.data >= TRUNC(SYSDATE,'MM')
     AND u.data <  ADD_MONTHS(TRUNC(SYSDATE,'MM'),1)
),
e AS (
  SELECT NVL(es.qtestger,0) - NVL(es.qtreserv,0) - NVL(es.qtbloqueada,0) AS disp
    FROM pcest es
   WHERE es.codfilial = '7' AND es.codprod = 65118
),
c AS (
  SELECT v.*, d.*, e.disp,
         ROUND((v.m1 + v.m2 + v.m3) / 3, 2) AS gmes,
         CASE WHEN d.do_mes > 0 AND d.passados >= 4 AND v.m0 > 0
              THEN v.m0 / d.passados * d.do_mes END AS ritmo
    FROM v, d, e
)
SELECT JSON_OBJECT(
         'hoje' VALUE TO_CHAR(SYSDATE,'YYYY-MM-DD'),
         'disp' VALUE c.disp,
         'mes_atual_ate_ontem' VALUE c.m0, 'mes1' VALUE c.m1, 'mes2' VALUE c.m2, 'mes3' VALUE c.m3,
         'gmes' VALUE c.gmes,
         'dias_uteis_passados' VALUE c.passados, 'dias_uteis_do_mes' VALUE c.do_mes,
         'ritmo' VALUE ROUND(c.ritmo, 2),
         'cob' VALUE CASE WHEN c.gmes > 0 THEN ROUND(GREATEST(c.disp,0) / c.gmes, 3) END,
         'cob_ritmo' VALUE CASE WHEN c.ritmo > 0 THEN ROUND(GREATEST(c.disp,0) / c.ritmo, 3) END
       NULL ON NULL) AS resultado
  FROM c;

-- ── Bloco 4: custo da soma para um fornecedor grande (anotar o Elapsed time) ────────────────────
WITH pares AS (
  SELECT es.codfilial, es.codprod
    FROM pcest es, pcprodut p
   WHERE p.codprod = es.codprod
     AND p.codfornec = 234
),
s AS (
  SELECT pr.codfilial, pr.codprod, v.m0, v.m1, v.m2, v.m3
    FROM pares pr
   OUTER APPLY (SELECT SUM(CASE WHEN f.data >= TRUNC(SYSDATE,'MM') THEN f.qde - NVL(f.qde_dev,0) END) AS m0,
                       SUM(CASE WHEN f.data <  TRUNC(SYSDATE,'MM')
                                 AND f.data >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-1) THEN f.qde - NVL(f.qde_dev,0) END) AS m1,
                       SUM(CASE WHEN f.data <  ADD_MONTHS(TRUNC(SYSDATE,'MM'),-1)
                                 AND f.data >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-2) THEN f.qde - NVL(f.qde_dev,0) END) AS m2,
                       SUM(CASE WHEN f.data <  ADD_MONTHS(TRUNC(SYSDATE,'MM'),-2) THEN f.qde - NVL(f.qde_dev,0) END) AS m3
                  FROM tab_ger_dm_fat_prod f
                 WHERE f.codprod = pr.codprod
                   AND f.codfilial = pr.codfilial
                   AND f.condvenda IN (1,3,5,6,8)
                   AND f.data >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-3)
                   AND f.data <  TRUNC(SYSDATE)) v
)
SELECT JSON_OBJECT(
         'linhas' VALUE COUNT(*),
         'com_venda' VALUE COUNT(CASE WHEN NVL(m1,0) + NVL(m2,0) + NVL(m3,0) > 0 THEN 1 END),
         'soma_3_meses' VALUE NVL(SUM(NVL(m1,0) + NVL(m2,0) + NVL(m3,0)),0)
       NULL ON NULL) AS resultado
  FROM s;

-- ── Bloco 5: uma página da grade (100 linhas) com as duas somas novas (anotar o Elapsed time) ─────
WITH pagina AS (
  SELECT codfilial, codprod
    FROM (SELECT es.codfilial, es.codprod
            FROM pcest es, pcprodut p
           WHERE p.codprod = es.codprod
             AND p.codfornec = 234
           ORDER BY es.codprod DESC, es.codfilial)
   WHERE ROWNUM <= 100
),
s AS (
  SELECT pg.codfilial, pg.codprod, v.m1, v.m2, v.m3, d.passados, d.do_mes
    FROM pagina pg
   OUTER APPLY (SELECT SUM(CASE WHEN f.data <  TRUNC(SYSDATE,'MM')
                                 AND f.data >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-1) THEN f.qde - NVL(f.qde_dev,0) END) AS m1,
                       SUM(CASE WHEN f.data <  ADD_MONTHS(TRUNC(SYSDATE,'MM'),-1)
                                 AND f.data >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-2) THEN f.qde - NVL(f.qde_dev,0) END) AS m2,
                       SUM(CASE WHEN f.data <  ADD_MONTHS(TRUNC(SYSDATE,'MM'),-2) THEN f.qde - NVL(f.qde_dev,0) END) AS m3
                  FROM tab_ger_dm_fat_prod f
                 WHERE f.codprod = pg.codprod
                   AND f.codfilial = pg.codfilial
                   AND f.condvenda IN (1,3,5,6,8)
                   AND f.data >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-3)
                   AND f.data <  TRUNC(SYSDATE)) v
   OUTER APPLY (SELECT COUNT(CASE WHEN du.data < TRUNC(SYSDATE) THEN 1 END) AS passados,
                       COUNT(*) AS do_mes
                  FROM pcdiasuteis du
                 WHERE du.codfilial = pg.codfilial
                   AND NVL(du.diavendas, du.diafinanceiro) = 'S'
                   AND du.data >= TRUNC(SYSDATE,'MM')
                   AND du.data <  ADD_MONTHS(TRUNC(SYSDATE,'MM'),1)) d
)
SELECT JSON_OBJECT(
         'linhas' VALUE COUNT(*),
         'com_venda' VALUE COUNT(CASE WHEN NVL(m1,0) + NVL(m2,0) + NVL(m3,0) > 0 THEN 1 END),
         'dias_uteis' VALUE MAX(passados) || ' de ' || MAX(do_mes)
       NULL ON NULL) AS resultado
  FROM s;

-- ── Bloco 6: o tempo dos blocos 4 e 5 medido no próprio banco (centésimos de segundo) ───────────
-- Uma função dentro do SELECT (Oracle 12c+): roda as duas somas e devolve quanto cada uma levou.
-- Só leitura. No SQL Developer, rodar como script (F5) com a barra "/" na linha de baixo.
WITH
  FUNCTION medir RETURN VARCHAR2 IS
    t0 PLS_INTEGER; t1 PLS_INTEGER; t2 PLS_INTEGER;
    soma4 NUMBER; soma5 NUMBER; dias5 NUMBER;
  BEGIN
    t0 := DBMS_UTILITY.GET_TIME;
    SELECT NVL(SUM(v.s), 0) INTO soma4
      FROM pcest es, pcprodut p,
           LATERAL (SELECT SUM(f.qde - NVL(f.qde_dev,0)) AS s
                      FROM tab_ger_dm_fat_prod f
                     WHERE f.codprod = es.codprod
                       AND f.codfilial = es.codfilial
                       AND f.condvenda IN (1,3,5,6,8)
                       AND f.data >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-3)
                       AND f.data <  TRUNC(SYSDATE)) v
     WHERE p.codprod = es.codprod
       AND p.codfornec = 234;
    t1 := DBMS_UTILITY.GET_TIME;
    SELECT NVL(SUM(v.s), 0), NVL(SUM(d.n), 0) INTO soma5, dias5
      FROM (SELECT codfilial, codprod
              FROM (SELECT es.codfilial, es.codprod
                      FROM pcest es, pcprodut p
                     WHERE p.codprod = es.codprod
                       AND p.codfornec = 234
                     ORDER BY es.codprod DESC, es.codfilial)
             WHERE ROWNUM <= 100) pg,
           LATERAL (SELECT SUM(f.qde - NVL(f.qde_dev,0)) AS s
                      FROM tab_ger_dm_fat_prod f
                     WHERE f.codprod = pg.codprod
                       AND f.codfilial = pg.codfilial
                       AND f.condvenda IN (1,3,5,6,8)
                       AND f.data >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-3)
                       AND f.data <  TRUNC(SYSDATE)) v,
           LATERAL (SELECT COUNT(*) AS n
                      FROM pcdiasuteis du
                     WHERE du.codfilial = pg.codfilial
                       AND NVL(du.diavendas, du.diafinanceiro) = 'S'
                       AND du.data >= TRUNC(SYSDATE,'MM')
                       AND du.data <  ADD_MONTHS(TRUNC(SYSDATE,'MM'),1)) d;
    t2 := DBMS_UTILITY.GET_TIME;
    RETURN JSON_OBJECT('bloco4_segundos' VALUE (t1 - t0) / 100, 'bloco4_soma' VALUE soma4,
                       'bloco5_segundos' VALUE (t2 - t1) / 100, 'bloco5_soma' VALUE soma5,
                       'bloco5_dias' VALUE dias5 NULL ON NULL);
  END;
SELECT medir() AS resultado FROM dual
/
