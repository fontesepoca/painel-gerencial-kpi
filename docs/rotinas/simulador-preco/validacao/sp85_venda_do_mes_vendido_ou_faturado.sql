-- sp85 — A venda do mês atual da grade ("Atual") é o VENDIDO (pedido) ou o FATURADO (nota)? (18/12/2026)
-- Só leitura. Um bloco, uma célula JSON. Rodar no SQL Developer (produção ou homologação) e colar o resultado.
--
-- O que a grade usa hoje (SimuladorPrecoQueries.ConsultaPaginada, desde 17/12/2026):
--   QTVENDMES = SUM(QDE - QDE_DEV) do data mart da 9815 (TAB_GER_DM_FAT_PROD), DATA do mês atual até ONTEM.
-- Pela leitura do código, isso é FATURADO: o data mart soma nota por nota, pela data da nota, e já bateu
-- com o PCMOV (CODOPER 'S', que só nasce no faturamento) nos meses fechados (sp74).
--
-- Este bloco prova no mês atual, para o 65118 na filial 7 (troque os dois valores em "par" se quiser):
--   dm_ate_ontem             o número da grade
--   faturado_pcmov_ate_ontem as notas de venda no PCMOV até ontem, líquidas da devolução (ED)
--   faturado_pcmov_hoje      as notas de hoje (o data mart só as terá amanhã)
--   vendido_pedidos          os pedidos DIGITADOS no mês (PCPEDC.DATA), não cancelados, mesmas CONDVENDA
--   vendido_nao_faturado     desses, os que ainda não faturaram (POSICAO fora de 'F')
--   por_dia                  data mart x PCMOV x pedidos, dia a dia no mês
-- Leitura: se dm_ate_ontem = faturado_pcmov_ate_ontem (e não = vendido_pedidos), a grade traz FATURADO.
--
-- RESULTADOS: (a preencher com o que o Gabriel colar)

WITH par AS (SELECT '7' AS codfilial, 65118 AS codprod FROM dual),
dm AS (
  SELECT TRUNC(f.data) dia, SUM(f.qde - NVL(f.qde_dev,0)) qt
    FROM tab_ger_dm_fat_prod f, par
   WHERE f.codfilial = par.codfilial AND f.codprod = par.codprod
     AND f.data >= TRUNC(SYSDATE,'MM') AND f.data < TRUNC(SYSDATE)
   GROUP BY TRUNC(f.data)
),
mov AS (
  SELECT TRUNC(m.dtmov) dia,
         SUM(CASE WHEN m.codoper = 'S' THEN m.qt WHEN m.codoper = 'ED' THEN -m.qt ELSE 0 END) qt
    FROM pcmov m, par
   WHERE m.codfilial = par.codfilial AND m.codprod = par.codprod
     AND m.codoper IN ('S','ED') AND m.dtcancel IS NULL
     AND m.dtmov >= TRUNC(SYSDATE,'MM')
   GROUP BY TRUNC(m.dtmov)
),
ped AS (
  SELECT TRUNC(c.data) dia,
         SUM(i.qt) qt,
         SUM(CASE WHEN NVL(c.posicao,'X') <> 'F' THEN i.qt ELSE 0 END) qt_nao_faturado
    FROM pcpedc c, pcpedi i, par
   WHERE i.numped = c.numped
     AND c.codfilial = par.codfilial AND i.codprod = par.codprod
     AND NVL(c.posicao,'X') <> 'C'
     AND c.condvenda IN (1,3,5,6,8)
     AND c.data >= TRUNC(SYSDATE,'MM')
   GROUP BY TRUNC(c.data)
),
dias AS (SELECT dia FROM dm UNION SELECT dia FROM mov UNION SELECT dia FROM ped)
SELECT JSON_OBJECT(
         'hoje'                     VALUE TO_CHAR(SYSDATE,'YYYY-MM-DD'),
         'dm_ate_ontem'             VALUE (SELECT NVL(SUM(qt),0) FROM dm),
         'faturado_pcmov_ate_ontem' VALUE (SELECT NVL(SUM(qt),0) FROM mov WHERE dia < TRUNC(SYSDATE)),
         'faturado_pcmov_hoje'      VALUE (SELECT NVL(SUM(qt),0) FROM mov WHERE dia = TRUNC(SYSDATE)),
         'vendido_pedidos'          VALUE (SELECT NVL(SUM(qt),0) FROM ped),
         'vendido_nao_faturado'     VALUE (SELECT NVL(SUM(qt_nao_faturado),0) FROM ped),
         'por_dia' VALUE (
            SELECT JSON_ARRAYAGG(JSON_OBJECT(
                     'dia' VALUE TO_CHAR(d.dia,'YYYY-MM-DD'),
                     'dm'  VALUE (SELECT qt FROM dm  WHERE dm.dia  = d.dia),
                     'mov' VALUE (SELECT qt FROM mov WHERE mov.dia = d.dia),
                     'ped' VALUE (SELECT qt FROM ped WHERE ped.dia = d.dia)
                     ABSENT ON NULL) ORDER BY d.dia RETURNING CLOB)
              FROM dias d)
         RETURNING CLOB) AS resultado
  FROM dual;
