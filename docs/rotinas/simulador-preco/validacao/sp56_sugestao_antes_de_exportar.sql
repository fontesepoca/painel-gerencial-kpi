-- ============================================================================
-- sp56 — antes do código da exportação do pré-pedido (plano 2026-12-11-simulador-exportar, Task 1)
--
-- Rode na HOMOLOGAÇÃO, com o mesmo usuário da API. Só SELECT. Cada bloco devolve UMA célula em JSON.
--
-- 1. Chaves e índices da PCSUGESTAOCOMPRAC e da PCSUGESTAOCOMPRAI. Esperado (sp45): PK da C em
--    (NUMSUGESTAO); PK da I em (NUMSUGESTAO, CODPROD, PCOMPRALIQSUGERIDO). Ver se há índice com
--    CODEDITAL (a conferência "já tem sugestão?" filtra por ela).
-- 2. Pré-pedidos (CODEDITAL) com mais de uma sugestão na mesma filial — o caso em que o INSERT dos
--    itens da 9815 acharia dois números. Esperado: poucos ou nenhum.
-- 3. Pré-pedidos LIBERADOS ('L') que já têm sugestão — os que a web vai recusar (D17).
--
-- RESULTADOS (homologação, 11/12/2026):
--   1. PK da C em (NUMSUGESTAO) e PK da I em (NUMSUGESTAO, CODPROD, PCOMPRALIQSUGERIDO), como a sp45.
--      NENHUM índice com CODEDITAL: a conferência "já tem sugestão?" (D17) lê a PCSUGESTAOCOMPRAC
--      inteira. Aceito: uma leitura por exportação, dentro da transação.
--   2. 20 casos — o teto do FETCH FIRST 20 (o COUNT foi feito depois do corte; há pelo menos 20).
--      Mesmo pré-pedido com 2 a 5 sugestões na mesma filial, inclusive o 44264 (4 na filial 7).
--      É o caso em que o INSERT dos itens da 9815 falharia (ORA-01427) e que a web recusa antes (D17).
--   3. 0: nenhum Liberado com sugestão hoje.
-- ============================================================================


-- ── 1. Chaves e índices ──
SELECT JSON_ARRAYAGG(
         JSON_OBJECT(
           'tabela'  VALUE x.table_name,
           'indice'  VALUE x.index_name,
           'unico'   VALUE x.uniqueness,
           'colunas' VALUE x.colunas
         ) ORDER BY x.table_name, x.index_name
         RETURNING VARCHAR2(4000)) AS resultado
  FROM (SELECT i.table_name, i.index_name, i.uniqueness,
               LISTAGG(c.column_name, ',') WITHIN GROUP (ORDER BY c.column_position) AS colunas
          FROM all_indexes i
          JOIN all_ind_columns c ON c.index_owner = i.owner AND c.index_name = i.index_name
         WHERE i.table_name IN ('PCSUGESTAOCOMPRAC', 'PCSUGESTAOCOMPRAI')
         GROUP BY i.table_name, i.index_name, i.uniqueness) x;


-- ── 2. Mais de uma sugestão do mesmo pré-pedido na mesma filial ──
SELECT JSON_OBJECT(
         'casos'    VALUE COUNT(*),
         'exemplos' VALUE JSON_ARRAYAGG(
                            JSON_OBJECT('codedital' VALUE y.codedital, 'filial' VALUE y.codfilial,
                                        'quantas' VALUE y.quantas)
                            RETURNING VARCHAR2(3000))
         RETURNING VARCHAR2(4000)) AS resultado
  FROM (SELECT s.codedital, s.codfilial, COUNT(*) AS quantas
          FROM pcsugestaocomprac s
         WHERE s.codedital IS NOT NULL
         GROUP BY s.codedital, s.codfilial
        HAVING COUNT(*) > 1
         FETCH FIRST 20 ROWS ONLY) y;


-- ── 3. Liberados que já têm sugestão ──
SELECT JSON_OBJECT(
         'casos'    VALUE COUNT(*),
         'exemplos' VALUE JSON_ARRAYAGG(
                            JSON_OBJECT('prepedido' VALUE z.codprepedido,
                                        'lancado'   VALUE TO_CHAR(z.dtlanc, 'DD/MM/YYYY'),
                                        'sugestoes' VALUE z.sugestoes,
                                        'com_item'  VALUE z.com_item)
                            RETURNING VARCHAR2(3000))
         RETURNING VARCHAR2(4000)) AS resultado
  FROM (SELECT c.codprepedido, c.dtlanc,
               (SELECT COUNT(*) FROM pcsugestaocomprac s WHERE s.codedital = c.codprepedido) AS sugestoes,
               (SELECT COUNT(*) FROM pcsugestaocomprac s
                 WHERE s.codedital = c.codprepedido
                   AND EXISTS (SELECT 1 FROM pcsugestaocomprai i WHERE i.numsugestao = s.numsugestao)) AS com_item
          FROM tab_pre_pedido_cab c
         WHERE c.posicao = 'L'
           AND EXISTS (SELECT 1 FROM pcsugestaocomprac s WHERE s.codedital = c.codprepedido)
         ORDER BY c.codprepedido DESC
         FETCH FIRST 20 ROWS ONLY) z;
