-- sp79: conferência da cobertura do 65118 em todas as filiais (Gabriel, 18/12/2026).
-- Pergunta: o 65118 aparece com Cob. de 34 meses. O número está certo? A 9815 poderia induzir a
-- comprar demais?
--
-- Rodar em PRODUÇÃO, só leitura. São 4 blocos, e cada um devolve UMA célula JSON.
--   Bloco 1: por filial, o disponível (as três versões), a venda dos meses (data mart e PCEST), o GMês
--            e a cobertura — a mesma conta da tela. E o TOTAL do produto.
--   Bloco 2: a venda dos 3 meses fechados por comprador. A 9815 filtra pelo comprador da sessão:
--            se aparecer mais de um, o GMês da 9815 sai MENOR que o do simulador.
--   Bloco 3: os 12 meses de venda por filial: mostra se a venda caiu ou se o produto é sazonal.
--   Bloco 4: as entradas dos últimos 6 meses por filial (PCMOV, operação de entrada): mostra se o
--            estoque alto veio de uma compra grande.
--
-- RESULTADOS (18/12/2026, Gabriel, PRODUÇÃO):
--   Bloco 1: nenhuma filial dá 34 meses. Cob.: F7 6,4 · F12 2,3 · F25 3,1 · F27 11,1; TOTAL 3,3
--            (Σ Disp 146.843 ÷ Σ GMês 44.988). As demais filiais estão zeradas.
--            F25 tem 73.152 BLOQUEADOS: o Disp do simulador é 132.410; o da 9815 (que desconta o
--            indenizado, não o bloqueado) seria 205.562 (Cob. 4,8 em vez de 3,1).
--            PCEST × data mart: F7 set 660 × 876 (a virada de mês, entrada 16); F25 set 38.412 × 44.904
--            e out 36.360 × 34.416.
--   Bloco 2: a venda da F25 é toda do comprador 3; a das F7, F12 e F27, do 183. Na 9815, cada um vê só
--            a sua parte: o GMês sai MENOR para quem emite com as filiais do outro.
--   Bloco 3: F7 sazonal (jun 2.112 → ago 852 → nov 2.988); F25 estável (34 a 49 mil/mês); F27 caiu de
--            720 (jun) para ~230/mês.
--   Bloco 4: F25 comprou 142.272 em dez (4 notas), 80.064 em ago e 59.904 em set. F7 e F27 não têm
--            compra (E) nos 6 meses: o estoque delas é antigo.

-- ── Bloco 1: a cobertura de cada filial, com as peças da conta ─────────────────────────────────
WITH v AS (
  SELECT f.codfilial,
         SUM(CASE WHEN f.data >= TRUNC(SYSDATE,'MM') THEN f.qde - NVL(f.qde_dev,0) END) AS m0,
         SUM(CASE WHEN f.data <  TRUNC(SYSDATE,'MM')
                   AND f.data >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-1) THEN f.qde - NVL(f.qde_dev,0) END) AS m1,
         SUM(CASE WHEN f.data <  ADD_MONTHS(TRUNC(SYSDATE,'MM'),-1)
                   AND f.data >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-2) THEN f.qde - NVL(f.qde_dev,0) END) AS m2,
         SUM(CASE WHEN f.data <  ADD_MONTHS(TRUNC(SYSDATE,'MM'),-2) THEN f.qde - NVL(f.qde_dev,0) END) AS m3
    FROM tab_ger_dm_fat_prod f
   WHERE f.codprod = 65118
     AND f.condvenda IN (1,3,5,6,8)
     AND f.data >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-3)
     AND f.data <  TRUNC(SYSDATE)
   GROUP BY f.codfilial
),
l AS (
  SELECT es.codfilial,
         NVL(es.qtestger,0)    AS estoque,
         NVL(es.qtreserv,0)    AS reservado,
         NVL(es.qtbloqueada,0) AS bloqueado,
         NVL(es.qtindeniz,0)   AS indenizado,
         NVL(es.qtestger,0) - NVL(es.qtreserv,0) - NVL(es.qtbloqueada,0) AS disp_simulador,
         NVL(es.qtestger,0) - NVL(es.qtreserv,0) - NVL(es.qtindeniz,0)   AS disp_9815,
         NVL(es.qtvendmes1,0) AS pcest_m1, NVL(es.qtvendmes2,0) AS pcest_m2, NVL(es.qtvendmes3,0) AS pcest_m3,
         NVL(v.m0,0) AS m0, NVL(v.m1,0) AS m1, NVL(v.m2,0) AS m2, NVL(v.m3,0) AS m3,
         ROUND((NVL(v.m1,0) + NVL(v.m2,0) + NVL(v.m3,0)) / 3, 2) AS gmes
    FROM pcest es, v
   WHERE es.codprod = 65118
     AND v.codfilial (+) = es.codfilial
)
SELECT JSON_OBJECT(
         'hoje' VALUE TO_CHAR(SYSDATE,'YYYY-MM-DD'),
         'filiais' VALUE JSON_ARRAYAGG(
            JSON_OBJECT('fil' VALUE l.codfilial,
                        'estoque' VALUE l.estoque, 'reservado' VALUE l.reservado,
                        'bloqueado' VALUE l.bloqueado, 'indenizado' VALUE l.indenizado,
                        'disp_simulador' VALUE l.disp_simulador, 'disp_9815' VALUE l.disp_9815,
                        'mes_atual_ate_ontem' VALUE l.m0,
                        'dm_m1' VALUE l.m1, 'dm_m2' VALUE l.m2, 'dm_m3' VALUE l.m3,
                        'pcest_m1' VALUE l.pcest_m1, 'pcest_m2' VALUE l.pcest_m2, 'pcest_m3' VALUE l.pcest_m3,
                        'gmes' VALUE l.gmes,
                        'cob' VALUE CASE WHEN l.gmes > 0 THEN ROUND(GREATEST(l.disp_simulador,0) / l.gmes, 1) END
                        NULL ON NULL)
            ORDER BY TO_NUMBER(l.codfilial) RETURNING CLOB),
         'total_disp' VALUE SUM(GREATEST(l.disp_simulador,0)),
         'total_gmes' VALUE SUM(l.gmes),
         'total_cob' VALUE CASE WHEN SUM(l.gmes) > 0
                                THEN ROUND(SUM(GREATEST(l.disp_simulador,0)) / SUM(l.gmes), 1) END
       NULL ON NULL RETURNING CLOB) AS resultado
  FROM l;

-- ── Bloco 2: a venda dos 3 meses fechados por comprador (o filtro da 9815) ─────────────────────
SELECT JSON_OBJECT(
         'por_comprador' VALUE JSON_ARRAYAGG(
            JSON_OBJECT('fil' VALUE x.codfilial, 'comprador' VALUE x.cod_comprador, 'venda_3_meses' VALUE x.venda
                        NULL ON NULL)
            ORDER BY TO_NUMBER(x.codfilial), x.cod_comprador RETURNING CLOB)
       NULL ON NULL RETURNING CLOB) AS resultado
  FROM (SELECT f.codfilial, f.cod_comprador, SUM(f.qde - NVL(f.qde_dev,0)) AS venda
          FROM tab_ger_dm_fat_prod f
         WHERE f.codprod = 65118
           AND f.condvenda IN (1,3,5,6,8)
           AND f.data >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-3)
           AND f.data <  TRUNC(SYSDATE,'MM')
         GROUP BY f.codfilial, f.cod_comprador) x;

-- ── Bloco 3: 12 meses de venda por filial (queda ou sazonalidade) ──────────────────────────────
SELECT JSON_OBJECT(
         'meses' VALUE JSON_ARRAYAGG(
            JSON_OBJECT('fil' VALUE x.codfilial, 'mes' VALUE x.mes, 'venda' VALUE x.venda NULL ON NULL)
            ORDER BY TO_NUMBER(x.codfilial), x.mes RETURNING CLOB)
       NULL ON NULL RETURNING CLOB) AS resultado
  FROM (SELECT f.codfilial, TO_CHAR(f.data,'YYYY-MM') AS mes, SUM(f.qde - NVL(f.qde_dev,0)) AS venda
          FROM tab_ger_dm_fat_prod f
         WHERE f.codprod = 65118
           AND f.condvenda IN (1,3,5,6,8)
           AND f.data >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-12)
           AND f.data <  TRUNC(SYSDATE)
         GROUP BY f.codfilial, TO_CHAR(f.data,'YYYY-MM')) x;

-- ── Bloco 4: as entradas dos últimos 6 meses por filial (de onde veio o estoque) ────────────────
SELECT JSON_OBJECT(
         'entradas' VALUE JSON_ARRAYAGG(
            JSON_OBJECT('fil' VALUE x.codfilial, 'mes' VALUE x.mes, 'operacao' VALUE x.codoper,
                        'quantidade' VALUE x.qt, 'notas' VALUE x.notas NULL ON NULL)
            ORDER BY TO_NUMBER(x.codfilial), x.mes, x.codoper RETURNING CLOB)
       NULL ON NULL RETURNING CLOB) AS resultado
  FROM (SELECT m.codfilial, TO_CHAR(m.dtmov,'YYYY-MM') AS mes, m.codoper,
               SUM(m.qt) AS qt, COUNT(DISTINCT m.numnota) AS notas
          FROM pcmov m
         WHERE m.codprod = 65118
           AND m.codoper LIKE 'E%'
           AND m.dtmov >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-6)
           AND m.dtcancel IS NULL
         GROUP BY m.codfilial, TO_CHAR(m.dtmov,'YYYY-MM'), m.codoper) x;
