-- ============================================================================
-- sp103 — o próximo vencimento com o MESMO SQL da API (28/12/2026)
--
-- POR QUE: na homologação a VW_DTVALIDADE_HARPIA dá ORA-02019. Ela lê outro banco, por database link, e esse link não
-- existe lá. O bloco 1 da sp101 não pegou isso: ele só lê o dicionário. Então a coluna só mostra data na produção, e é
-- na produção que o SQL novo se confere, antes de subir.
--
-- QUEM RODA: o Gabriel, na PRODUÇÃO, com o usuário da API. Só SELECT, um bloco só. ANOTAR O TEMPO.
-- Não devolve nome de serviço, servidor, usuário nem do link.
--
-- O miolo (VENC) é o SimuladorPrecoQueries.ProximosVencimentos, com os dois binds escritos por extenso. Os 100 produtos
-- são do fornecedor 234, o tamanho de uma página da grade. O 25281 entra sempre: na sp101, a F7 dele deu 06/06/2027.
--
-- O QUE ESPERAR:
--   linhas > 0, F7 e F24 com data, F27 sem nenhuma; p25281_f7 = 06/06/2027 (se o lote não girou desde então);
--   repetidas = 0. Tempo perto de 0,4 s. Acima de 5 s, a API desiste e a coluna sai "indisponível".
--   ORA-02019 ou ORA-00942 aqui = o usuário da API não lê a view na produção: avisar.
--
-- RESULTADOS (28/12/2026, rodado pelo Gabriel na PRODUÇÃO): como esperado.
--   linhas = 153, sem_data = 0, repetidas = 0, p25281_f7 = 06/06/2027 (igual à sp101).
--   F7: 80 produtos com data, a primeira em 01/04/2027. F24: 73, a primeira em 15/05/2027. F27: nenhum, como na sp101.
--   F12, F25 e F34: nenhum; não tinham estoque do 234 na sp101.
--   Nestes 100 produtos nada sai colorido hoje: a data mais próxima está a 94 dias, e o âmbar começa em 90.
--   Usuário: o mesmo da API (confirmado pelo Gabriel em 28/12/2026). Tempo: não informado; acima de 5 s, a coluna sai
--   "indisponível" e a grade abre.
-- ============================================================================
WITH PRODUTOS AS (
    SELECT ',' || LISTAGG(TO_CHAR(P.CODPROD), ',') WITHIN GROUP (ORDER BY P.CODPROD) || ',' AS LISTA
      FROM (SELECT CODPROD
              FROM PCPRODUT
             WHERE CODFORNEC = 234
             ORDER BY CASE WHEN CODPROD = 25281 THEN 0 ELSE 1 END, CODPROD DESC
             FETCH FIRST 100 ROWS ONLY) P
),
VENC AS (
    SELECT X.CODFILIAL AS CODFILIAL, X.CODPROD AS CODPROD, MIN(X.DTVAL) AS PROXVENCIMENTO
      FROM (SELECT H.CODFILIAL,
                   TO_NUMBER(H.CODPROD DEFAULT NULL ON CONVERSION ERROR) AS CODPROD,
                   H.DTVAL
              FROM VW_DTVALIDADE_HARPIA H
             WHERE H.QTEST > 0
               AND INSTR(',7,12,24,25,27,34,', ',' || H.CODFILIAL || ',') > 0) X
     WHERE INSTR((SELECT LISTA FROM PRODUTOS), ',' || TO_CHAR(X.CODPROD) || ',') > 0
     GROUP BY X.CODFILIAL, X.CODPROD
),
POR_FILIAL AS (
    SELECT CODFILIAL, COUNT(*) AS QTD, MIN(PROXVENCIMENTO) AS PRIMEIRA
      FROM VENC
     GROUP BY CODFILIAL
)
SELECT JSON_OBJECT(
         'linhas'     VALUE (SELECT COUNT(*) FROM VENC),
         'sem_data'   VALUE (SELECT COUNT(*) FROM VENC WHERE PROXVENCIMENTO IS NULL),
         'repetidas'  VALUE (SELECT COUNT(*) - COUNT(DISTINCT TRIM(CODFILIAL) || '|' || CODPROD) FROM VENC),
         'p25281_f7'  VALUE (SELECT TO_CHAR(MIN(PROXVENCIMENTO), 'DD/MM/YYYY') FROM VENC WHERE CODPROD = 25281 AND TRIM(CODFILIAL) = '7'),
         'por_filial' VALUE (SELECT JSON_ARRAYAGG('F' || CODFILIAL || ' com_data=' || QTD || ' primeira=' || TO_CHAR(PRIMEIRA, 'DD/MM/YYYY')
                                                  ORDER BY CODFILIAL RETURNING VARCHAR2(2000))
                               FROM POR_FILIAL) FORMAT JSON
         RETURNING VARCHAR2(4000)) AS VENCIMENTO
  FROM DUAL;
