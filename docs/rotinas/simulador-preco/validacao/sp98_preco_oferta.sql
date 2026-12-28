-- ============================================================================
-- sp98 — o Preço Oferta (PCPRECOPROM.PRECOFIXO) antes de entrar na grade e no papel (23/12/2026)
--
-- Pedido do Gabriel, 23/12/2026: mostrar o PRECOREVISTA (PCTABPR) e o PRECOFIXO (PCPRECOPROM).
-- O PRECOREVISTA já é lido pela API no Relatório Pré-Compra: não precisa de consulta. A PCPRECOPROM
-- é tabela NOVA para o simulador.
--
-- A regra da 9815 (tracer de 18/12/2026, subconsulta OFERTA):
--   sysdate between ofe.dtiniciovigencia and ofe.dtfimvigencia
--   e a mesma região e filial do vínculo do comprador (TAB_REG_PR_FILIAL).
-- Ela não olha cliente, plano nem outra restrição, e repete a linha do produto se houver duas ofertas.
--
-- QUEM RODA: o Gabriel, COMO O USUÁRIO DA API, na base em que a API está (homologação). Antes de
-- subir, rodar também o bloco 1 na PRODUÇÃO. Só SELECT.
--
-- O QUE CADA BLOCO DECIDE:
--   1 → se o usuário da API lê a tabela (ORA-00942 = falta o grant ou o sinônimo) e se existe mais de
--       uma oferta valendo para o mesmo produto, região e filial.
--   2 → exemplos dessas repetições, para escolher qual preço mostrar. Vazio = não há repetição.
--   3 → as colunas da tabela e os índices: se há restrição (cliente, plano…) e se a busca por
--       produto é rápida.
-- Nenhum bloco devolve nome de serviço, servidor ou usuário.
--
-- RESULTADOS (23/12/2026, rodada pelo Gabriel na PRODUÇÃO). A homologação, que a API lê hoje, é uma cópia que
--   para em 23/10/2026: lá não há oferta valendo. A prova da regra, também na produção, é a sp100.
--   Rodada com o usuário da API: ele lê a PCPRECOPROM na produção.
--   Bloco 1: lê a tabela. 26.475.319 linhas; 25.165 ofertas valendo, 8.391 delas nas filiais e regiões do
--     simulador, para 8.385 combinações de produto, região e filial. Só 6 têm duas ofertas, e em 4 os preços
--     diferem. 1.952 preços têm mais de 2 casas; o maior é 706,10. Nenhum zero ou vazio.
--   Bloco 2: nos 4 produtos (1716 F24, 38834 F7, 59935 e 64173 F27) o menor preço é o da oferta mais nova.
--   Bloco 3: índice PCPRECOPROM_IDX1 (CODPROD, NUMREGIAO, DTINICIOVIGENCIA, DTFIMVIGENCIA). Poucas ofertas têm
--     cliente (CODCLI), supervisor ou ramo; a regra não olha isso, como a 9815.
--
-- DECISÃO DO GABRIEL, 23/12/2026: vale o MAIOR preço, com TRUNC(SYSDATE) entre o início e o fim, a consulta que
--   o analista já usa. O INCLUIR_FRETE, que ela separa, não separa aqui: a grade mostra um preço só.
-- ============================================================================

-- ── 1. o acesso e as repetições ─────────────────────────────────────────────
WITH VIGENTES AS (
    SELECT O.CODPROD, O.NUMREGIAO, O.CODFILIAL, O.PRECOFIXO
      FROM PCPRECOPROM O
     WHERE SYSDATE BETWEEN O.DTINICIOVIGENCIA AND O.DTFIMVIGENCIA
       AND TO_CHAR(O.CODFILIAL) IN ('7', '12', '24', '25', '27', '34')
       AND EXISTS (SELECT 1
                     FROM TAB_REG_PR_FILIAL RF
                    WHERE RF.NUMREGIAO = O.NUMREGIAO
                      AND RF.CODFILIAL = O.CODFILIAL)
),
CHAVES AS (
    SELECT CODPROD, NUMREGIAO, CODFILIAL,
           COUNT(*)                  AS OFERTAS,
           COUNT(DISTINCT PRECOFIXO) AS PRECOS
      FROM VIGENTES
     GROUP BY CODPROD, NUMREGIAO, CODFILIAL
)
SELECT JSON_OBJECT(
         'linhas_na_tabela'       VALUE (SELECT COUNT(*) FROM PCPRECOPROM),
         'vigentes_agora'         VALUE (SELECT COUNT(*) FROM PCPRECOPROM O
                                          WHERE SYSDATE BETWEEN O.DTINICIOVIGENCIA AND O.DTFIMVIGENCIA),
         'vigentes_sem_filial'    VALUE (SELECT COUNT(*) FROM PCPRECOPROM O
                                          WHERE SYSDATE BETWEEN O.DTINICIOVIGENCIA AND O.DTFIMVIGENCIA
                                            AND O.CODFILIAL IS NULL),
         'vigentes_no_simulador'  VALUE (SELECT COUNT(*) FROM VIGENTES),
         'produto_regiao_filial'  VALUE (SELECT COUNT(*) FROM CHAVES),
         'com_mais_de_uma_oferta' VALUE (SELECT COUNT(*) FROM CHAVES WHERE OFERTAS > 1),
         'com_precos_diferentes'  VALUE (SELECT COUNT(*) FROM CHAVES WHERE PRECOS > 1),
         'preco_zero_ou_vazio'    VALUE (SELECT COUNT(*) FROM VIGENTES WHERE NVL(PRECOFIXO, 0) = 0),
         'mais_de_2_casas'        VALUE (SELECT COUNT(*) FROM VIGENTES WHERE PRECOFIXO <> ROUND(PRECOFIXO, 2)),
         'maior_preco'            VALUE (SELECT MAX(PRECOFIXO) FROM VIGENTES),
         -- a data do fim sem hora vale 00:00: no último dia, a regra da 9815 já não acha a oferta
         'fim_hoje_ja_fora'       VALUE (SELECT COUNT(*) FROM PCPRECOPROM O
                                          WHERE TRUNC(O.DTFIMVIGENCIA) = TRUNC(SYSDATE)
                                            AND O.DTFIMVIGENCIA < SYSDATE),
         'inicio_mais_recente'    VALUE (SELECT TO_CHAR(MAX(O.DTINICIOVIGENCIA), 'DD/MM/YYYY') FROM PCPRECOPROM O)
         RETURNING VARCHAR2(4000)) AS BLOCO1
  FROM DUAL;

-- ── 2. exemplos de produto com mais de uma oferta (até 10) ──────────────────
WITH VIGENTES AS (
    SELECT O.CODPROD, O.NUMREGIAO, O.CODFILIAL, O.PRECOFIXO, O.DTINICIOVIGENCIA, O.DTFIMVIGENCIA
      FROM PCPRECOPROM O
     WHERE SYSDATE BETWEEN O.DTINICIOVIGENCIA AND O.DTFIMVIGENCIA
       AND TO_CHAR(O.CODFILIAL) IN ('7', '12', '24', '25', '27', '34')
       AND EXISTS (SELECT 1
                     FROM TAB_REG_PR_FILIAL RF
                    WHERE RF.NUMREGIAO = O.NUMREGIAO
                      AND RF.CODFILIAL = O.CODFILIAL)
),
REPETIDAS AS (
    SELECT CODPROD, NUMREGIAO, CODFILIAL,
           COUNT(*)                                             AS OFERTAS,
           MIN(PRECOFIXO)                                       AS MENOR,
           MAX(PRECOFIXO)                                       AS MAIOR,
           MIN(PRECOFIXO) KEEP (DENSE_RANK LAST ORDER BY DTINICIOVIGENCIA) AS DA_MAIS_NOVA,
           TO_CHAR(MIN(DTINICIOVIGENCIA), 'DD/MM/YYYY')         AS PRIMEIRO_INICIO,
           TO_CHAR(MAX(DTFIMVIGENCIA), 'DD/MM/YYYY')            AS ULTIMO_FIM
      FROM VIGENTES
     GROUP BY CODPROD, NUMREGIAO, CODFILIAL
    HAVING COUNT(*) > 1
     ORDER BY COUNT(DISTINCT PRECOFIXO) DESC, CODPROD
     FETCH FIRST 10 ROWS ONLY
)
SELECT JSON_ARRAYAGG(
         JSON_OBJECT(
           'prod'         VALUE CODPROD,
           'regiao'       VALUE NUMREGIAO,
           'filial'       VALUE CODFILIAL,
           'ofertas'      VALUE OFERTAS,
           'menor'        VALUE MENOR,
           'maior'        VALUE MAIOR,
           'da_mais_nova' VALUE DA_MAIS_NOVA,
           'inicio'       VALUE PRIMEIRO_INICIO,
           'fim'          VALUE ULTIMO_FIM)
         RETURNING CLOB) AS BLOCO2
  FROM REPETIDAS;

-- ── 3. as colunas (com quantas linhas vazias) e os índices ──────────────────
-- As contagens vêm da estatística do Oracle: são aproximadas, e servem para ver se uma coluna de
-- restrição (cliente, plano, rede…) é usada ou está sempre vazia.
WITH DONOS AS (
    SELECT TABLE_OWNER AS DONO
      FROM ALL_SYNONYMS
     WHERE SYNONYM_NAME = 'PCPRECOPROM'
       AND OWNER IN (USER, 'PUBLIC')
    UNION
    SELECT SYS_CONTEXT('USERENV', 'CURRENT_SCHEMA') FROM DUAL
)
SELECT JSON_OBJECT(
         'colunas' VALUE (SELECT JSON_ARRAYAGG(
                                   C.COLUMN_NAME || ' ' || C.DATA_TYPE || ' distintos=' || C.NUM_DISTINCT || ' vazias=' || C.NUM_NULLS
                                   ORDER BY C.COLUMN_ID RETURNING CLOB)
                            FROM ALL_TAB_COLUMNS C
                           WHERE C.TABLE_NAME = 'PCPRECOPROM'
                             AND C.OWNER IN (SELECT DONO FROM DONOS)) FORMAT JSON,
         'indices' VALUE (SELECT JSON_ARRAYAGG(
                                   I.INDEX_NAME || ' #' || I.COLUMN_POSITION || ' ' || I.COLUMN_NAME
                                   ORDER BY I.INDEX_NAME, I.COLUMN_POSITION RETURNING CLOB)
                            FROM ALL_IND_COLUMNS I
                           WHERE I.TABLE_NAME = 'PCPRECOPROM'
                             AND I.TABLE_OWNER IN (SELECT DONO FROM DONOS)) FORMAT JSON
         RETURNING CLOB) AS BLOCO3
  FROM DUAL;
