-- sp74 — Cobertura de estoque ("Cob." do Relatório Pré-Compra): a conta está certa? (17/12/2026)
-- Só leitura. Um bloco, uma célula JSON. Rodar no SQL Developer e colar o resultado.
--
-- A conta do simulador: Cob = Disp / GMes, com
--   Disp = QTESTGER - QTRESERV - QTBLOQUEADA      (PCEST)
--   GMes = ROUND((QTVENDMES1 + QTVENDMES2 + QTVENDMES3) / 3, 2)   (PCEST, meses fechados)
-- Caso do print: 65118 na filial 7 -> 17.403 / 1.000 = 17,4 meses.
--
-- O que este bloco responde:
--   1. a base virou o mês? (hoje no banco x último mês com venda no data mart x QTVENDMES do PCEST)
--   2. o QTVENDMES do PCEST é bruto ou líquido de devolução? (compara com o data mart da 9815, que desconta)
--   3. o disponível muda se trocar QTBLOQUEADA por QTINDENIZ, como a 9815 faz?
--   4. a cobertura calculada do nosso jeito e do jeito da 9815.
--
--   5. o PCMOV por mês (CODOPER 'S' = venda, 'ED' = devolução de cliente), a consulta do Gabriel de 17/12:
--      setembro = 876 e outubro = 672 (o "Atual" da tela). Se o Atual é outubro, a base parou em outubro.
--
-- 17/12/2026: a primeira versão deu ORA-00937 (SUM misturado com subconsulta no mesmo SELECT); corrigida.
--
-- RESULTADOS (17/12/2026, Gabriel, HOMOLOGAÇÃO):
--   * A base parou em outubro: hoje = 2026-12-17, mas o último mês no PCMOV e no data mart é 2026-10.
--   * PCMOV e data mart batem mês a mês (out 672/dev 12, set 876, ago 852, jul 1284).
--   * O PCEST não bate mês a mês: QTVENDMES 0..3 = 672 / 660 / 1068 / 1272, contra set 876, ago 852 e
--     jul 1284. As somas ficam perto (3.000 x 3.012), mas a divisão por mês é outra. Causa não sabida.
--   * O QTVENDMES do PCEST é BRUTO: outubro 672 com QTDEVOLMES 12 separado (o líquido é 660).
--   * Bloqueado e indenizado zerados: os dois jeitos de calcular o disponível dão 17.403.
--   * cob_simulador = 17,4 (a conta da tela confere). cob_jeito_9815 = 33,99, só porque a base parada
--     conta novembro como zero (660 + 876 + 0) / 3 = 512.
--
-- RESULTADOS (17/12/2026, Gabriel, PRODUÇÃO):
--   * PCMOV e data mart batem nos meses fechados (líquido): nov 2.988 (3.000 - 12), out 1.392 (1.404 - 12),
--     set 876. No mês atual o data mart vai até ontem: 1.524, contra PCMOV 1.560 e PCEST 1.548.
--   * O PCEST NÃO bate, também em produção: QTVENDMES 1..3 = 3.012 / 1.404 / 660, contra o PCMOV
--     3.000 / 1.404 / 876. Setembro sai com 216 a menos (-25%), e novembro com 12 a mais.
--   * Cobertura do 65118 na filial 7: a da tela (PCEST) dá 6,71; com o PCEST líquido, 6,74; do jeito
--     da 9815 (data mart líquido), 6,48. GMês 1.692 x 1.752.
--   * Conclusão: o PCEST não serve como fonte por mês. A fonte confiável é o data mart (= 9815 = PCMOV).

WITH est AS (
  SELECT e.codfilial, e.codprod,
         NVL(e.qtestger,0) qtestger, NVL(e.qtreserv,0) qtreserv, NVL(e.qtbloqueada,0) qtbloqueada, NVL(e.qtindeniz,0) qtindeniz,
         NVL(e.qtvendmes,0) v0, NVL(e.qtvendmes1,0) v1, NVL(e.qtvendmes2,0) v2, NVL(e.qtvendmes3,0) v3,
         NVL(e.qtdevolmes,0) d0, NVL(e.qtdevolmes1,0) d1, NVL(e.qtdevolmes2,0) d2, NVL(e.qtdevolmes3,0) d3
    FROM pcest e
   WHERE e.codfilial = '7' AND e.codprod = 65118
),
dm AS (  -- o data mart da 9815, por mês da data, sem o filtro de comprador
  SELECT TRUNC(f.data,'MM') mes,
         SUM(f.qde) qde, SUM(f.qde_dev) qde_dev, SUM(f.qde) - SUM(f.qde_dev) liquida
    FROM tab_ger_dm_fat_prod f
   WHERE f.codfilial = '7' AND f.codprod = 65118
     AND f.condvenda IN (1,3,5,6,8)
     AND f.data >= ADD_MONTHS(TRUNC(SYSDATE,'MM'), -8)
   GROUP BY TRUNC(f.data,'MM')
),
mov AS (  -- o PCMOV por mês: venda (S) e devolução de cliente (ED), sem as canceladas
  SELECT TRUNC(m.dtmov,'MM') mes,
         SUM(CASE WHEN m.codoper = 'S'  THEN m.qt ELSE 0 END) venda,
         SUM(CASE WHEN m.codoper = 'ED' THEN m.qt ELSE 0 END) devolucao
    FROM pcmov m
   WHERE m.codfilial = '7' AND m.codprod = 65118
     AND m.codoper IN ('S','ED')
     AND m.dtcancel IS NULL
     AND m.dtmov >= ADD_MONTHS(TRUNC(SYSDATE,'MM'), -8)
   GROUP BY TRUNC(m.dtmov,'MM')
),
dm3 AS (  -- a média da 9815: os três meses fechados antes do mês de hoje do banco
  SELECT SUM(liquida) liquida3
    FROM dm
   WHERE mes BETWEEN ADD_MONTHS(TRUNC(SYSDATE,'MM'),-3) AND ADD_MONTHS(TRUNC(SYSDATE,'MM'),-1)
)
SELECT JSON_OBJECT(
         'hoje_no_banco'  VALUE TO_CHAR(SYSDATE,'YYYY-MM-DD'),
         'ultimo_mes_dm'  VALUE (SELECT TO_CHAR(MAX(mes),'YYYY-MM') FROM dm),
         'ultimo_mes_mov' VALUE (SELECT TO_CHAR(MAX(mes),'YYYY-MM') FROM mov),
         'pcest' VALUE (SELECT JSON_OBJECT(
                   'qtestger' VALUE qtestger, 'qtreserv' VALUE qtreserv, 'qtbloqueada' VALUE qtbloqueada, 'qtindeniz' VALUE qtindeniz,
                   'qtvendmes_0a3'  VALUE JSON_ARRAY(v0, v1, v2, v3),
                   'qtdevolmes_0a3' VALUE JSON_ARRAY(d0, d1, d2, d3)) FROM est),
         'dm_por_mes' VALUE (SELECT JSON_ARRAYAGG(JSON_OBJECT('mes' VALUE TO_CHAR(mes,'YYYY-MM'), 'qde' VALUE qde,
                                                              'qde_dev' VALUE qde_dev, 'liquida' VALUE liquida)
                                                  ORDER BY mes DESC RETURNING CLOB) FROM dm),
         'pcmov_por_mes' VALUE (SELECT JSON_ARRAYAGG(JSON_OBJECT('mes' VALUE TO_CHAR(mes,'YYYY-MM'), 'venda' VALUE venda,
                                                                 'devolucao' VALUE devolucao)
                                                     ORDER BY mes DESC RETURNING CLOB) FROM mov),
         'cob_simulador' VALUE (SELECT CASE WHEN (v1+v2+v3) > 0
                                            THEN ROUND((qtestger - qtreserv - qtbloqueada) / ROUND((v1+v2+v3)/3, 2), 2) END FROM est),
         'cob_pcest_liquido' VALUE (SELECT CASE WHEN ((v1-d1)+(v2-d2)+(v3-d3)) > 0
                                            THEN ROUND((qtestger - qtreserv - qtbloqueada) / ROUND(((v1-d1)+(v2-d2)+(v3-d3))/3, 2), 2) END FROM est),
         'cob_jeito_9815' VALUE (SELECT CASE WHEN dm3.liquida3 > 0
                                            THEN ROUND((est.qtestger - est.qtreserv - est.qtindeniz) / ROUND(dm3.liquida3/3, 2), 2) END
                                   FROM est, dm3)
         NULL ON NULL
         RETURNING CLOB) AS resultado
  FROM dual;
