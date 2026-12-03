-- ============================================================================
-- sp36 — as PARTES do Termo de Negociação (base ÉPOCA)
--         spec 2026-12-03-pre-compra-carrinho-e-termo, seção 6.4
--
-- Só leitura: dois SELECTs, nenhum INSERT/UPDATE/DELETE/DDL.
--
-- O termo tem duas partes: a COMPRADORA (a filial da Época) e o FORNECEDOR.
-- Para cada uma: razão social, CNPJ, IE, endereço, cidade e UF.
--
-- CONFERIDO PELO GABRIEL EM 03/12/2026: o bloco 0 confirmou as colunas, e os
-- blocos 1 e 2 rodaram OK. Depois disso entrou o NÚMERO do endereço
-- (PCFILIAL.NUMERO, NUMBER — por isso o TO_CHAR —, e PCFORNEC.NUMEROEND), que o
-- bloco 0 mostrou existirem. A API usa estes dois SELECTs (SimuladorPrecoQueries,
-- PartesFiliais e PartesFornecedores).
--
-- *** O TEXTO ORIGINAL DA CONFERÊNCIA ***
-- Os nomes de coluna abaixo são os que o Winthor costuma usar, mas NÃO foram
-- conferidos nesta base. Rode cada bloco (como EDI) e veja:
--   1. se roda sem ORA-00904 ("identificador inválido") — se der, a coluna tem
--      outro nome: o bloco 0 lista as colunas de verdade;
--   2. se as colunas trazem o que o nome promete (ENDERECO da filial é a rua?
--      ENDER do fornecedor é a rua? Há NUMERO / BAIRRO / CEP separados que o
--      termo deveria mostrar?);
--   3. se a filial 7 e o fornecedor 815 vêm com uma linha só cada.
--
-- As listas vão como TEXTO separado por vírgula, o mesmo idioma do
-- `:fornecedores` da consulta principal (INSTR com vírgulas nas pontas). No SQL
-- Developer, troque :filiais por '7,12' e :fornecedores por '815,902'.
-- Apelidos sem sublinhado (A7).
-- ============================================================================


-- ── Bloco 0 — as colunas que existem (só para conferir os nomes) ────────────
SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, DATA_LENGTH
  FROM ALL_TAB_COLUMNS
 WHERE TABLE_NAME IN ('PCFILIAL', 'PCFORNEC')
   AND (   COLUMN_NAME LIKE '%RAZAO%'  OR COLUMN_NAME LIKE '%FANTASIA%'
        OR COLUMN_NAME LIKE '%CGC%'    OR COLUMN_NAME LIKE '%CNPJ%'
        OR COLUMN_NAME = 'IE'          OR COLUMN_NAME LIKE 'INSC%'
        OR COLUMN_NAME LIKE 'ENDER%'   OR COLUMN_NAME LIKE 'NUMERO%'
        OR COLUMN_NAME LIKE 'BAIRRO%'  OR COLUMN_NAME LIKE 'CIDADE%'
        OR COLUMN_NAME LIKE 'CEP%'     OR COLUMN_NAME IN ('UF', 'ESTADO', 'FORNECEDOR'))
 ORDER BY TABLE_NAME, COLUMN_NAME;


-- ── Bloco 1 — as filiais (a parte compradora) ───────────────────────────────
-- PCFILIAL.CODIGO é texto no Winthor (como o :codFilial do MunicipioDaFilial).
SELECT F.CODIGO      AS CODIGO,
       F.RAZAOSOCIAL AS RAZAOSOCIAL,
       F.CGC         AS CNPJ,
       F.IE          AS IE,
       F.ENDERECO    AS ENDERECO,
       TO_CHAR(F.NUMERO) AS NUMERO,
       F.BAIRRO      AS BAIRRO,
       F.CEP         AS CEP,
       F.CIDADE      AS CIDADE,
       F.UF          AS UF
  FROM PCFILIAL F
 WHERE INSTR(',' || :filiais || ',', ',' || TRIM(F.CODIGO) || ',') > 0
 ORDER BY TO_NUMBER(F.CODIGO);


-- ── Bloco 2 — os fornecedores ────────────────────────────────────────────────
-- PCFORNEC.FORNECEDOR é a razão social; a UF fica em ESTADO e a rua em ENDER.
SELECT TO_CHAR(F.CODFORNEC) AS CODIGO,
       F.FORNECEDOR         AS RAZAOSOCIAL,
       F.CGC                AS CNPJ,
       F.IE                 AS IE,
       F.ENDER              AS ENDERECO,
       F.NUMEROEND          AS NUMERO,
       F.BAIRRO             AS BAIRRO,
       F.CEP                AS CEP,
       F.CIDADE             AS CIDADE,
       F.ESTADO             AS UF
  FROM PCFORNEC F
 WHERE INSTR(',' || :fornecedores || ',', ',' || TO_CHAR(F.CODFORNEC) || ',') > 0
 ORDER BY F.CODFORNEC;
