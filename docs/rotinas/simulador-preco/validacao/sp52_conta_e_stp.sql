-- ============================================================================
-- sp52 — antes de a API gravar o pré-pedido (spec 2026-12-11, etapa 2; plano, Task 3)
--
-- Rode na HOMOLOGAÇÃO, como EPCTI. Só SELECT: nenhum INSERT, UPDATE, DELETE ou DDL.
-- Cada bloco devolve UMA célula em JSON: copie e cole.
--
-- 1. Os parâmetros da STP_VALIDA_CAB_PEDIDO_COMPRA (a API chama depois dos itens, D9).
-- 2. O fonte da STP: se houver COMMIT ou ROLLBACK ATIVO, ou PRAGMA AUTONOMOUS_TRANSACTION, ela
--    gravaria a meio caminho da transação da API — a spec volta ao Gabriel.
-- 3. As colunas da PCPARCELASC (a lista de planos do quadro, D5).
-- 4. A conta da API (PrePedidoQueries.ContaDoItem) contra os casos de casos_da_conta_pre_pedido.json.
--    O trecho entre "conta:inicio" e "conta:fim" é o MESMO texto da API (o sp54 confere).
--
-- RESULTADOS (homologação, 11/12/2026):
--   1. um parâmetro só: PNUMPED NUMBER IN (com default).
--   2. o COMMIT da linha 20 está dentro de um comentário /* */ (o bloco 2 só via "--"). O bloco 5
--      mostrou o fonte: a STP só conta os itens com QTPEDIDA acima da QT_SUGERIDA; o UPDATE da
--      POSICAO ('A') e o COMMIT estão comentados. Hoje ela não escreve nada, e com QT_SUGERIDA
--      nula (D10) a contagem dá 0. No erro, chama a STP_ENVIA_RECADO (recado à matrícula 9316).
--      A transação da API fica como na spec: cabeçalho, itens, STP, COMMIT da API.
--   3. PCPARCELASC: CODPARCELA, DESCRICAO, TIPOPARCELA, QTDMAXPARCELA, DIFPARCELA, DIABASE,
--      DTCADASTRO, DTEXCLUSAO, CODFUNCCAD, CODFUNCALT, CODROTINA. DESCRICAO traz o prazo ("005").
--   4. os 4 casos iguais aos de casos_da_conta_pre_pedido.json: a conta da API bate com o front.
-- ============================================================================


-- ── 1. Os parâmetros da STP ──
SELECT JSON_ARRAYAGG(
         JSON_OBJECT('pos' VALUE position, 'nome' VALUE argument_name, 'tipo' VALUE data_type,
                     'in_out' VALUE in_out, 'default' VALUE defaulted NULL ON NULL)
         ORDER BY position RETURNING VARCHAR2(4000)) AS bloco1
  FROM user_arguments
 WHERE object_name = 'STP_VALIDA_CAB_PEDIDO_COMPRA';


-- ── 2. COMMIT, ROLLBACK e AUTONOMOUS_TRANSACTION no fonte da STP ──
-- comentado = a linha começa por "--" (depois de espaços). Um bloco /* */ aparece como "nao":
-- confira o texto da linha.
SELECT JSON_ARRAYAGG(
         JSON_OBJECT('linha' VALUE line,
                     'comentado' VALUE CASE WHEN REGEXP_LIKE(text, '^\s*--') THEN 'sim' ELSE 'nao' END,
                     'texto' VALUE SUBSTR(TRIM(REPLACE(text, CHR(10))), 1, 120))
         ORDER BY line RETURNING VARCHAR2(4000)) AS bloco2
  FROM user_source
 WHERE name = 'STP_VALIDA_CAB_PEDIDO_COMPRA'
   AND REGEXP_LIKE(UPPER(text), 'COMMIT|ROLLBACK|AUTONOMOUS_TRANSACTION');


-- ── 3. As colunas da PCPARCELASC e uma amostra (os 5 primeiros planos) ──
SELECT JSON_ARRAYAGG(column_name ORDER BY column_id RETURNING VARCHAR2(4000)) AS bloco3a
  FROM all_tab_columns
 WHERE table_name = 'PCPARCELASC';

SELECT JSON_ARRAYAGG(JSON_OBJECT(* NULL ON NULL) RETURNING VARCHAR2(4000)) AS bloco3b
  FROM (SELECT * FROM PCPARCELASC ORDER BY CODPARCELA FETCH FIRST 5 ROWS ONLY);


-- ── 4. A conta da API contra os quatro casos (CODPROD = o número do caso no JSON) ──
-- Esperado (casos_da_conta_pre_pedido.json):
--   1: custo 4,420719 · net 3,197064 · st 1,223655 · vlst4 1,2237 · ipi 0
--   2: custo 22,37384 · net 22,37384 · st 0 · vlst4 0 · ipi 0
--   3: custo 23,33952 · net 18 · st 5,33952 · vlst4 5,3395 · ipi 0,9
--   4: custo 4,420719 · net 3,197064 · st 1,223655 · vlst4 1,2237 · ipi 0,221036
SELECT JSON_ARRAYAGG(
         JSON_OBJECT('caso' VALUE CODPROD, 'custo' VALUE CUSTO, 'net' VALUE NET, 'st' VALUE STENTRADA,
                     'vlst4' VALUE VLST4, 'ipi' VALUE VLIPI)
         ORDER BY CODPROD RETURNING VARCHAR2(4000)) AS bloco4
  FROM (
        WITH A AS (
            SELECT 1 AS CODPROD, 0 AS CODFORNECPRODUTO, 4.420719 AS VLULTPCOMPRA, 58.72 AS PERCIVA, 25 AS PERCALIQINT, 12 AS PERCALIQEXT, CAST(NULL AS NUMBER) AS NETDIG, 0 AS PIPI FROM DUAL
            UNION ALL SELECT 2, 0, 22.37384, 0, 0, 0, NULL, 0 FROM DUAL
            UNION ALL SELECT 3, 0, 4.420719, 58.72, 25, 12, 18, 5 FROM DUAL
            UNION ALL SELECT 4, 0, 4.420719, 58.72, 25, 12, NULL, 5 FROM DUAL
        ),
        -- conta:inicio
        B AS (
            SELECT A.*,
                   CASE WHEN A.NETDIG IS NULL
                        THEN ROUND(A.VLULTPCOMPRA * (1 + A.PERCIVA / 100) * A.PERCALIQINT / 100
                                   - A.VLULTPCOMPRA * A.PERCALIQEXT / 100, 6)
                        ELSE ROUND((A.NETDIG + A.NETDIG * A.PIPI / 100) * (1 + A.PERCIVA / 100) * A.PERCALIQINT / 100
                                   - A.NETDIG * A.PERCALIQEXT / 100, 6)
                   END AS STENTRADA
              FROM A
        )
        SELECT B.CODPROD                                                         AS CODPROD,
               B.CODFORNECPRODUTO                                               AS CODFORNECPRODUTO,
               B.VLULTPCOMPRA                                                    AS VLULTPCOMPRA,
               B.PERCIVA                                                         AS PERCIVA,
               B.PERCALIQINT                                                     AS PERCALIQINT,
               B.PERCALIQEXT                                                     AS PERCALIQEXT,
               CASE WHEN B.NETDIG IS NULL THEN B.VLULTPCOMPRA ELSE B.NETDIG + B.STENTRADA END AS CUSTO,
               CASE WHEN B.NETDIG IS NULL THEN B.VLULTPCOMPRA - B.STENTRADA ELSE B.NETDIG END AS NET,
               B.STENTRADA                                                       AS STENTRADA,
               ROUND(B.STENTRADA, 4)                                             AS VLST4,
               ROUND(NVL(B.NETDIG, B.VLULTPCOMPRA) * B.PIPI / 100, 6)           AS VLIPI
          FROM B
        -- conta:fim
  );


-- ── 5. O fonte inteiro da STP, em pedaços de 15 linhas (uma linha de resultado por pedaço) ──
-- O bloco 2 achou um COMMIT ativo. Para decidir a ordem da gravação é preciso ver o que a STP
-- lê, o que ela escreve (só TAB_PRE_PEDIDO_CAB, ou alguma PC*?) e o que vem depois do COMMIT.
-- Copie todas as linhas do resultado.
SELECT CEIL(line / 15) AS pedaco,
       JSON_ARRAYAGG(SUBSTR(RTRIM(REPLACE(text, CHR(10))), 1, 200) ORDER BY line RETURNING VARCHAR2(4000)) AS bloco5
  FROM user_source
 WHERE name = 'STP_VALIDA_CAB_PEDIDO_COMPRA'
 GROUP BY CEIL(line / 15)
 ORDER BY pedaco;
