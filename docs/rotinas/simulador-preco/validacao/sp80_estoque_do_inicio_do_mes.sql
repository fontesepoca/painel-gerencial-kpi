-- EM BACKLOG (Gabriel, 18/12/2026): a Rotação e o Estoque médio ficam para depois. Esta query ainda
-- não foi rodada; é o primeiro passo quando o assunto voltar.
--
-- sp80: de onde tirar o estoque do INÍCIO de cada mês, para a Rotação do estoque (Gabriel, 18/12/2026).
-- Rotação = venda do período ÷ estoque médio; estoque médio = (estoque inicial + estoque final) ÷ 2.
-- O PCEST só guarda o estoque de HOJE. Precisamos de um histórico de estoque do Winthor ou de
-- reconstruir pelo PCMOV (estoque de hoje − entradas + saídas desde a data).
--
-- Rodar em PRODUÇÃO, só leitura. São 4 blocos, e cada um devolve UMA célula JSON.
--   Bloco 1: as tabelas do banco que parecem histórico de estoque (têm CODPROD, CODFILIAL, uma data e
--            uma quantidade de estoque). Se existir uma, ela é a fonte mais simples.
--   Bloco 2: os índices do PCMOV (a reconstrução lê o PCMOV por produto e data: precisa de índice).
--   Bloco 3: o 65118 na filial 7, as movimentações dos últimos 4 meses por tipo de operação (E = entra,
--            S = sai). Mostra quais operações mexem no estoque.
--   Bloco 4: a reconstrução do estoque do dia 1 de cada um dos últimos 4 meses do 65118/7, e a
--            Rotação de cada mês fechado. Se o bloco 1 achar um histórico, o próximo passo compara os dois.
--
-- RESULTADOS: (a preencher com o que o Gabriel colar)

-- ── Bloco 1: candidatos a histórico de estoque ─────────────────────────────────────────────────
SELECT JSON_OBJECT(
         'candidatas' VALUE JSON_ARRAYAGG(
            JSON_OBJECT('dono' VALUE t.owner, 'tabela' VALUE t.table_name,
                        'colunas_de_data' VALUE t.datas, 'colunas_de_estoque' VALUE t.estoques,
                        'linhas_estimadas' VALUE t.linhas NULL ON NULL)
            ORDER BY t.table_name RETURNING CLOB)
       NULL ON NULL RETURNING CLOB) AS resultado
  FROM (SELECT c.owner, c.table_name,
               LISTAGG(CASE WHEN c.data_type = 'DATE' THEN c.column_name END, ',')
                 WITHIN GROUP (ORDER BY c.column_name) AS datas,
               LISTAGG(CASE WHEN c.column_name LIKE 'QTEST%' OR c.column_name LIKE 'QTDEEST%'
                              OR c.column_name LIKE 'ESTOQUE%' OR c.column_name LIKE 'QTSALDO%'
                            THEN c.column_name END, ',')
                 WITHIN GROUP (ORDER BY c.column_name) AS estoques,
               MAX(tb.num_rows) AS linhas
          FROM all_tab_columns c, all_tables tb
         WHERE tb.owner = c.owner
           AND tb.table_name = c.table_name
           AND c.owner NOT IN ('SYS','SYSTEM','XDB','MDSYS','CTXSYS','WMSYS','ORDSYS','OLAPSYS')
         GROUP BY c.owner, c.table_name
        HAVING COUNT(CASE WHEN c.column_name = 'CODPROD' THEN 1 END) > 0
           AND COUNT(CASE WHEN c.column_name = 'CODFILIAL' THEN 1 END) > 0
           AND COUNT(CASE WHEN c.data_type = 'DATE' THEN 1 END) > 0
           AND COUNT(CASE WHEN c.column_name LIKE 'QTEST%' OR c.column_name LIKE 'QTDEEST%'
                            OR c.column_name LIKE 'ESTOQUE%' OR c.column_name LIKE 'QTSALDO%' THEN 1 END) > 0) t;

-- ── Bloco 2: os índices do PCMOV ───────────────────────────────────────────────────────────────
SELECT JSON_OBJECT(
         'indices' VALUE JSON_ARRAYAGG(
            JSON_OBJECT('indice' VALUE i.index_name, 'posicao' VALUE i.column_position,
                        'coluna' VALUE i.column_name NULL ON NULL)
            ORDER BY i.index_name, i.column_position RETURNING CLOB)
       NULL ON NULL RETURNING CLOB) AS resultado
  FROM all_ind_columns i
 WHERE i.table_name = 'PCMOV';

-- ── Bloco 3: as operações que mexem no estoque do 65118/7 (últimos 4 meses) ────────────────────
SELECT JSON_OBJECT(
         'operacoes' VALUE JSON_ARRAYAGG(
            JSON_OBJECT('mes' VALUE x.mes, 'operacao' VALUE x.codoper,
                        'quantidade' VALUE x.qt, 'linhas' VALUE x.linhas NULL ON NULL)
            ORDER BY x.mes, x.codoper RETURNING CLOB)
       NULL ON NULL RETURNING CLOB) AS resultado
  FROM (SELECT TO_CHAR(m.dtmov,'YYYY-MM') AS mes, m.codoper, SUM(m.qt) AS qt, COUNT(*) AS linhas
          FROM pcmov m
         WHERE m.codprod = 65118
           AND m.codfilial = '7'
           AND m.dtmov >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-3)
           AND m.dtcancel IS NULL
         GROUP BY TO_CHAR(m.dtmov,'YYYY-MM'), m.codoper) x;

-- ── Bloco 4: o estoque do dia 1 de cada mês, reconstruído, e a Rotação de cada mês fechado ───────
-- Estoque no dia 1 do mês = estoque de hoje − (entradas − saídas) desde o dia 1.
-- Entradas = operações que começam com E; saídas = com S. O bloco 3 diz se alguma não mexe no estoque.
WITH hoje AS (
  SELECT NVL(es.qtestger,0) AS estoque
    FROM pcest es
   WHERE es.codprod = 65118 AND es.codfilial = '7'
),
meses AS (
  SELECT ADD_MONTHS(TRUNC(SYSDATE,'MM'), -LEVEL + 1) AS inicio
    FROM dual CONNECT BY LEVEL <= 4
),
saldo AS (
  SELECT ms.inicio,
         NVL(SUM(CASE WHEN m.codoper LIKE 'E%' THEN m.qt
                      WHEN m.codoper LIKE 'S%' THEN -m.qt END),0) AS liquido_desde
    FROM meses ms, pcmov m
   WHERE m.codprod (+) = 65118
     AND m.codfilial (+) = '7'
     AND m.dtcancel (+) IS NULL
     AND m.dtmov (+) >= ms.inicio
   GROUP BY ms.inicio
),
venda AS (
  SELECT TRUNC(f.data,'MM') AS inicio, SUM(f.qde - NVL(f.qde_dev,0)) AS vendido
    FROM tab_ger_dm_fat_prod f
   WHERE f.codprod = 65118 AND f.codfilial = '7'
     AND f.condvenda IN (1,3,5,6,8)
     AND f.data >= ADD_MONTHS(TRUNC(SYSDATE,'MM'),-3)
   GROUP BY TRUNC(f.data,'MM')
),
r AS (
  SELECT s.inicio, h.estoque - s.liquido_desde AS estoque_dia_1
    FROM saldo s, hoje h
),
c AS (
  SELECT r.inicio, r.estoque_dia_1,
         LEAD(r.estoque_dia_1) OVER (ORDER BY r.inicio) AS estoque_dia_1_seguinte,
         NVL(v.vendido,0) AS vendido
    FROM r, venda v
   WHERE v.inicio (+) = r.inicio
)
SELECT JSON_OBJECT(
         'estoque_hoje' VALUE (SELECT estoque FROM hoje),
         'meses' VALUE JSON_ARRAYAGG(
            JSON_OBJECT('mes' VALUE TO_CHAR(c.inicio,'YYYY-MM'),
                        'estoque_inicial' VALUE c.estoque_dia_1,
                        'estoque_final' VALUE c.estoque_dia_1_seguinte,
                        'vendido' VALUE c.vendido,
                        'estoque_medio' VALUE (c.estoque_dia_1 + c.estoque_dia_1_seguinte) / 2,
                        'rotacao' VALUE CASE WHEN c.estoque_dia_1 + c.estoque_dia_1_seguinte > 0
                                             THEN ROUND(c.vendido / ((c.estoque_dia_1 + c.estoque_dia_1_seguinte) / 2), 3) END
                        NULL ON NULL)
            ORDER BY c.inicio RETURNING CLOB)
       NULL ON NULL RETURNING CLOB) AS resultado
  FROM c;
