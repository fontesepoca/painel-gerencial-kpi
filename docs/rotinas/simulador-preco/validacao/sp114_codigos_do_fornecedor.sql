-- ============================================================================
-- sp114 — o código de fábrica e o código de barras do produto (30/12/2026)
--
-- Para a planilha do pré-pedido (spec 2026-12-30-simulador-exportar-excel): o CODPROD sai como
-- "Código interno", e o fornecedor não o conhece. Qual código do cadastro ele reconhece?
--
-- O QUE JÁ SABEMOS, sem ir ao banco: PCPRODUT.CODFAB existe, a 9815 lê (tracer de 17/12/2026). O CODAUXILIAR é o
-- código de barras no Winthor padrão, mas nenhuma consulta nossa o leu ainda.
--
-- QUEM RODA: o Gabriel, na homologação nova. Só SELECT. Um bloco por vez, na ordem.
-- Não devolve nome de serviço, servidor nem usuário.
--
-- O QUE CADA BLOCO DECIDE:
--   1 → quais colunas de código existem. Só lê o dicionário do Oracle.
--   2 → se estão preenchidas. Menos da metade preenchida = a coluna não entra na planilha.
--       ORA-00904 aqui = o CODAUXILIAR não existe. Também é resposta: basta avisar.
--   3 → como são os valores, em três produtos já conhecidos.
--
-- RESULTADOS (30/12/2026, rodado pelo Gabriel):
--   Bloco 1: CODFAB existe, VARCHAR2(30). CODAUXILIAR existe, e é NUMBER (como o CODAUXILIAR2 e os GTIN).
--   Bloco 2: os dois preenchidos em cerca de 90% dos produtos em linha.
--     Colgate (1): 2.254 produtos, 2.164 com CODFAB (96%), 2.020 com CODAUXILIAR (90%), 1.917 com 8 a 14 dígitos.
--     234 (o do 66632): 1.011 produtos, 938 com CODFAB (93%), 897 com CODAUXILIAR (89%), 891 com 8 a 14 dígitos.
--     Nenhum CODFAB é igual ao CODPROD: é mesmo o código do fornecedor.
--   Bloco 3: 65118 = FBR13461B / 7891024134610 · 65121 = FBR13290C / 7891024132906 · 66632 = 04050 / 7891035040504.
--   Em qual base rodou: a confirmar. A descrição do 66632 veio "ALVEJ VANISH GEL PET 1,5LT S/CLORO", e na base da API
--     (homologação nova) é "ALVEJ VANISH 1,5LT S/CLORO". Os percentuais são os da base em que rodou.
--   Na base da API, pela tela (30/12/2026): os 5 produtos dos 12 pré-pedidos da lista têm os dois códigos, e os do 65118, do
--     65121 e do 66632 são iguais aos do bloco 3.
-- O QUE FICOU: as duas colunas entram na planilha. O CODFAB em texto, por causa do zero na frente (04050). O CODAUXILIAR
--   em número, como está no banco, e só com 8 a 14 dígitos: menor que isso não é código de barras, e sai vazio.
-- ============================================================================

-- ── 1. as colunas de código da PCPRODUT ─────────────────────────────────────
SELECT JSON_ARRAYAGG(
           JSON_OBJECT('coluna' VALUE X.COLUNA, 'tipo' VALUE X.TIPO, 'tamanho' VALUE X.TAMANHO)
           ORDER BY X.COLUNA RETURNING CLOB) AS RESULTADO
  FROM (SELECT DISTINCT C.COLUMN_NAME AS COLUNA, C.DATA_TYPE AS TIPO, C.DATA_LENGTH AS TAMANHO
          FROM ALL_TAB_COLUMNS C
         WHERE C.TABLE_NAME = 'PCPRODUT'
           AND (C.COLUMN_NAME = 'CODFAB' OR C.COLUMN_NAME LIKE 'CODAUX%' OR C.COLUMN_NAME LIKE 'GTIN%')) X;

-- ── 2. quantos produtos em linha têm cada código (Colgate, 234 e o do 66632) ─
SELECT JSON_ARRAYAGG(
           JSON_OBJECT('codfornec' VALUE X.CODFORNEC, 'produtos' VALUE X.PRODUTOS, 'com_codfab' VALUE X.COM_CODFAB,
                       'codfab_igual_ao_codprod' VALUE X.CODFAB_IGUAL, 'com_codauxiliar' VALUE X.COM_BARRAS,
                       'codauxiliar_8_a_14_digitos' VALUE X.BARRAS_VALIDAS)
           ORDER BY X.CODFORNEC RETURNING CLOB) AS RESULTADO
  FROM (SELECT P.CODFORNEC,
               COUNT(*)                                                                     AS PRODUTOS,
               COUNT(TRIM(TO_CHAR(P.CODFAB)))                                               AS COM_CODFAB,
               SUM(CASE WHEN TRIM(TO_CHAR(P.CODFAB)) = TO_CHAR(P.CODPROD) THEN 1 ELSE 0 END) AS CODFAB_IGUAL,
               COUNT(TRIM(TO_CHAR(P.CODAUXILIAR)))                                          AS COM_BARRAS,
               SUM(CASE WHEN REGEXP_LIKE(TRIM(TO_CHAR(P.CODAUXILIAR)), '^[0-9]{8,14}$') THEN 1 ELSE 0 END) AS BARRAS_VALIDAS
          FROM PCPRODUT P
         WHERE (P.CODFORNEC IN (1, 234)
                OR P.CODFORNEC = (SELECT R.CODFORNEC FROM PCPRODUT R WHERE R.CODPROD = 66632))
           AND NVL(P.OBS2, 'N') <> 'FL'
         GROUP BY P.CODFORNEC) X;

-- ── 3. os valores em três produtos ──────────────────────────────────────────
SELECT JSON_ARRAYAGG(
           JSON_OBJECT('codprod' VALUE P.CODPROD, 'descricao' VALUE P.DESCRICAO,
                       'codfab' VALUE TRIM(TO_CHAR(P.CODFAB)), 'codauxiliar' VALUE TRIM(TO_CHAR(P.CODAUXILIAR)),
                       'qtunitcx' VALUE P.QTUNITCX)
           ORDER BY P.CODPROD RETURNING CLOB) AS RESULTADO
  FROM PCPRODUT P
 WHERE P.CODPROD IN (65118, 65121, 66632);
