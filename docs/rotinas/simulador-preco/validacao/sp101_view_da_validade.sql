-- ============================================================================
-- sp101 — a view da validade do produto (28/12/2026)
--
-- Pedido do Gabriel, 23/12/2026: "veja se tem uma VIEW que valida a validade do produto".
--
-- O QUE JÁ SABEMOS, sem ir ao banco: existe, e a 9815 usa. É a VW_DTVALIDADE_HARPIA (tracer de 17/12/2026,
-- subconsulta VENC). A 9815 tira dela o "Prox Vencimento", a data de validade mais próxima do que há em estoque:
--   select CODFILIAL, CODPROD, min(DTVAL) as DTVAL, (min(DTVAL) - trunc(sysdate)) dias
--     from vw_dtvalidade_harpia
--    where QTEST > 0 group by CODFILIAL, CODPROD
-- É outra informação, não a do "Venc" do papel: o Venc são as UNIDADES já vencidas, e sai da PCESTENDERECO.
--
-- QUEM RODA: o Gabriel, na PRODUÇÃO, com o usuário da API. Só SELECT. Um bloco por vez.
-- Não devolve nome de serviço, servidor, usuário nem do link de banco (só diz se há um).
--
-- O QUE CADA BLOCO DECIDE:
--   1 → se o usuário da API enxerga a view pelo nome, que colunas ela tem, de onde ela tira os dados e se há
--       outras views de validade por produto. Só lê o dicionário do Oracle: roda mesmo sem acesso à view.
--   2 → se os dados servem: quantos produtos com estoque têm validade, quantos vencem logo, e se a data bate com
--       a dos endereços do depósito (PCESTENDERECO). Fornecedor 234, seis filiais.
--       ORA-00942 aqui = falta o grant ou o sinônimo. Também é resposta: basta avisar.
--       Anotar o tempo do bloco 2: se for lento, a view não pode entrar na consulta da grade.
--
-- RESULTADOS:
--   Bloco 1 (28/12/2026, rodado pelo Gabriel): é uma VIEW e o usuário da sessão a lê pelo nome (le_pelo_nome = sim).
--     Colunas: CODFILIAL, CODPROD, DTVAL, QTEST e os endereços de picking (unidade e caixa: rua, prédio, nível, apto).
--     ATENÇÃO: o CODPROD é VARCHAR2 na view e NUMBER no Winthor. O Oracle converte sozinho, como na 9815, mas a
--       conversão pode impedir o uso de índice: o tempo do bloco 2 é que diz se ela serve para a grade.
--     le_de veio vazio: o usuário da sessão não enxerga de quais tabelas a view lê. O bloco 2 responde pela comparação
--       com os endereços do depósito.
--     Outra view com validade por produto, entre as que ele enxerga: só a VW_DADOS_ENDERECO.
--     Na HOMOLOGAÇÃO (28/12/2026): resultado idêntico, le_pelo_nome = sim. Isso prova só que a view EXISTE lá: este bloco
--       lê o dicionário. No mesmo dia, ao ler a view de verdade, a API recebeu ORA-02019: a view lê outro banco, por um
--       database link que a homologação não tem. Ver a sp103.
--   Bloco 2 (28/12/2026, rodado pelo Gabriel em 0,4 s: a view é rápida). Fornecedor 234, produto x filial com estoque:
--     396 com estoque, 219 com validade na view (55%): F7 111 de 127 (87%) · F24 108 de 141 (77%) · F27 0 de 128.
--       Na F27, nenhum produto do 234 tem validade na view. F12, F25 e F34 não têm estoque do 234: não foram testadas.
--     Das 219: 1 já vencida, nenhuma vence em até 90 dias, 218 depois disso.
--     Os endereços (PCESTENDERECO) têm validade em só 19, todas da F7. Nas 15 que estão nos dois, NENHUMA data é igual.
--       Ex.: 25281 F7: view 06/06/2027, endereço 01/10/2025. As 4 restantes só existem no endereço.
--     O QUE ISSO DIZ DO "Venc" DO PAPEL: ele soma os endereços com data vencida, como a 9815. Pela regra, na produção o
--       25281 F7 deve sair com unidades vencidas (o papel de lá não foi visto), enquanto a view diz que a validade mais
--       próxima é 06/2027. Qual dos dois está certo, o banco não diz: é conferir no depósito.
--       No PDF da 9815 do 234 (homologação, 18/12/2026) o VENC é 0 em tudo.
-- ============================================================================

-- ── 1. a view, as colunas, a origem e as outras candidatas ──────────────────
WITH A_VIEW AS (
    SELECT O.OWNER, O.OBJECT_NAME, O.OBJECT_TYPE
      FROM ALL_OBJECTS O
     WHERE O.OBJECT_NAME = 'VW_DTVALIDADE_HARPIA'
       AND O.OBJECT_TYPE IN ('VIEW', 'MATERIALIZED VIEW', 'TABLE')
),
ORIGEM AS (
    SELECT DISTINCT D.REFERENCED_NAME AS NOME,
           CASE WHEN D.REFERENCED_LINK_NAME IS NULL THEN 0 ELSE 1 END AS POR_LINK
      FROM ALL_DEPENDENCIES D
     WHERE D.NAME = 'VW_DTVALIDADE_HARPIA'
       AND D.REFERENCED_TYPE <> 'NON-EXISTENT'
),
-- view com uma coluna de validade E o código do produto: deixa de fora as de título a pagar e a receber
CANDIDATAS AS (
    SELECT C.TABLE_NAME AS NOME,
           LISTAGG(C.COLUMN_NAME, ' ') WITHIN GROUP (ORDER BY C.COLUMN_ID) AS COLUNAS
      FROM ALL_TAB_COLUMNS C
     WHERE (C.COLUMN_NAME LIKE 'DTVAL%' OR C.COLUMN_NAME LIKE '%VALIDADE%')
       AND EXISTS (SELECT 1 FROM ALL_VIEWS V
                    WHERE V.OWNER = C.OWNER AND V.VIEW_NAME = C.TABLE_NAME)
       AND EXISTS (SELECT 1 FROM ALL_TAB_COLUMNS P
                    WHERE P.OWNER = C.OWNER AND P.TABLE_NAME = C.TABLE_NAME AND P.COLUMN_NAME = 'CODPROD')
     GROUP BY C.OWNER, C.TABLE_NAME
     ORDER BY C.TABLE_NAME
     FETCH FIRST 30 ROWS ONLY
)
SELECT JSON_OBJECT(
         'tipo'         VALUE (SELECT LISTAGG(OBJECT_TYPE, ', ') WITHIN GROUP (ORDER BY OBJECT_TYPE) FROM A_VIEW),
         'le_pelo_nome' VALUE CASE WHEN EXISTS (
                                     SELECT 1
                                       FROM A_VIEW W
                                      WHERE W.OWNER = SYS_CONTEXT('USERENV', 'CURRENT_SCHEMA')
                                         OR EXISTS (SELECT 1 FROM ALL_SYNONYMS S
                                                     WHERE S.SYNONYM_NAME = W.OBJECT_NAME
                                                       AND S.TABLE_OWNER = W.OWNER
                                                       AND S.TABLE_NAME = W.OBJECT_NAME
                                                       AND S.OWNER IN (SYS_CONTEXT('USERENV', 'CURRENT_SCHEMA'), 'PUBLIC')))
                                   THEN 'sim' ELSE 'nao' END,
         'colunas'      VALUE (SELECT JSON_ARRAYAGG(C.COLUMN_NAME || ' ' || C.DATA_TYPE
                                                    ORDER BY C.COLUMN_ID RETURNING VARCHAR2(4000))
                                 FROM ALL_TAB_COLUMNS C
                                WHERE C.TABLE_NAME = 'VW_DTVALIDADE_HARPIA') FORMAT JSON,
         'le_de'        VALUE (SELECT JSON_ARRAYAGG(O.NOME || CASE WHEN O.POR_LINK = 1 THEN ' (por link)' END
                                                    ORDER BY O.NOME RETURNING VARCHAR2(4000))
                                 FROM ORIGEM O) FORMAT JSON,
         'candidatas'   VALUE (SELECT JSON_ARRAYAGG(K.NOME || ': ' || K.COLUNAS
                                                    ORDER BY K.NOME RETURNING CLOB)
                                 FROM CANDIDATAS K) FORMAT JSON
         RETURNING CLOB) AS BLOCO1
  FROM DUAL;

-- ── 2. os dados servem? (fornecedor 234, seis filiais) ──────────────────────
WITH PRODUTOS AS (
    SELECT P.CODPROD
      FROM PCPRODUT P
     WHERE P.CODFORNEC = 234
),
COM_ESTOQUE AS (
    SELECT TO_CHAR(E.CODFILIAL) AS CODFILIAL, E.CODPROD
      FROM PCEST E
     WHERE E.CODPROD IN (SELECT CODPROD FROM PRODUTOS)
       AND TO_CHAR(E.CODFILIAL) IN ('7', '12', '24', '25', '27', '34')
       AND NVL(E.QTESTGER, 0) > 0
),
-- a mesma conta da 9815
DA_VIEW AS (
    SELECT TO_CHAR(V.CODFILIAL) AS CODFILIAL, V.CODPROD, MIN(V.DTVAL) AS DTVAL
      FROM VW_DTVALIDADE_HARPIA V
     WHERE V.QTEST > 0
       AND V.CODPROD IN (SELECT CODPROD FROM PRODUTOS)
       AND TO_CHAR(V.CODFILIAL) IN ('7', '12', '24', '25', '27', '34')
     GROUP BY TO_CHAR(V.CODFILIAL), V.CODPROD
),
-- a mesma data pelos endereços do depósito, de onde sai o "Venc" do papel
DO_ENDERECO AS (
    SELECT TO_CHAR(EN.CODFILIAL) AS CODFILIAL, EE.CODPROD, MIN(EE.DTVAL) AS DTVAL
      FROM PCENDERECO EN, PCESTENDERECO EE
     WHERE EE.CODENDERECO = EN.CODENDERECO
       AND EN.STATUS = 'N'
       AND NVL(EE.QT, 0) > 0
       AND EE.DTVAL IS NOT NULL
       AND EE.CODPROD IN (SELECT CODPROD FROM PRODUTOS)
       AND TO_CHAR(EN.CODFILIAL) IN ('7', '12', '24', '25', '27', '34')
     GROUP BY TO_CHAR(EN.CODFILIAL), EE.CODPROD
),
JUNTO AS (
    SELECT C.CODFILIAL, C.CODPROD, V.DTVAL AS DT_VIEW, D.DTVAL AS DT_ENDERECO
      FROM COM_ESTOQUE C
      LEFT JOIN DA_VIEW V     ON V.CODFILIAL = C.CODFILIAL AND V.CODPROD = C.CODPROD
      LEFT JOIN DO_ENDERECO D ON D.CODFILIAL = C.CODFILIAL AND D.CODPROD = C.CODPROD
),
POR_FILIAL AS (
    SELECT CODFILIAL, COUNT(*) AS ESTOQUE, COUNT(DT_VIEW) AS NA_VIEW, COUNT(DT_ENDERECO) AS NO_ENDERECO
      FROM JUNTO
     GROUP BY CODFILIAL
),
EXEMPLOS AS (
    SELECT CODFILIAL, CODPROD, DT_VIEW, DT_ENDERECO
      FROM JUNTO
     WHERE DT_VIEW >= TRUNC(SYSDATE)
     ORDER BY DT_VIEW, CODPROD, CODFILIAL
     FETCH FIRST 8 ROWS ONLY
)
SELECT JSON_OBJECT(
         'com_estoque'     VALUE (SELECT COUNT(*) FROM JUNTO),
         'com_validade'    VALUE (SELECT COUNT(DT_VIEW) FROM JUNTO),
         'ja_vencida'      VALUE (SELECT COUNT(*) FROM JUNTO WHERE DT_VIEW < TRUNC(SYSDATE)),
         'vencida_10_anos' VALUE (SELECT COUNT(*) FROM JUNTO WHERE DT_VIEW < TRUNC(SYSDATE) - 3650),
         'ate_30_dias'     VALUE (SELECT COUNT(*) FROM JUNTO
                                   WHERE DT_VIEW >= TRUNC(SYSDATE) AND DT_VIEW <= TRUNC(SYSDATE) + 30),
         'de_31_a_90'      VALUE (SELECT COUNT(*) FROM JUNTO
                                   WHERE DT_VIEW > TRUNC(SYSDATE) + 30 AND DT_VIEW <= TRUNC(SYSDATE) + 90),
         'mais_de_90'      VALUE (SELECT COUNT(*) FROM JUNTO WHERE DT_VIEW > TRUNC(SYSDATE) + 90),
         'igual_endereco'  VALUE (SELECT COUNT(*) FROM JUNTO WHERE TRUNC(DT_VIEW) = TRUNC(DT_ENDERECO)),
         'difere_endereco' VALUE (SELECT COUNT(*) FROM JUNTO WHERE TRUNC(DT_VIEW) <> TRUNC(DT_ENDERECO)),
         'so_na_view'      VALUE (SELECT COUNT(*) FROM JUNTO WHERE DT_VIEW IS NOT NULL AND DT_ENDERECO IS NULL),
         'so_no_endereco'  VALUE (SELECT COUNT(*) FROM JUNTO WHERE DT_VIEW IS NULL AND DT_ENDERECO IS NOT NULL),
         'por_filial'      VALUE (SELECT JSON_ARRAYAGG('F' || CODFILIAL || ' estoque=' || ESTOQUE || ' view=' || NA_VIEW
                                                       || ' endereco=' || NO_ENDERECO
                                                       ORDER BY TO_NUMBER(CODFILIAL) RETURNING VARCHAR2(2000))
                                    FROM POR_FILIAL) FORMAT JSON,
         'exemplos'        VALUE (SELECT JSON_ARRAYAGG(
                                           JSON_OBJECT('prod'     VALUE CODPROD,
                                                       'filial'   VALUE CODFILIAL,
                                                       'view'     VALUE TO_CHAR(DT_VIEW, 'DD/MM/YYYY'),
                                                       'endereco' VALUE TO_CHAR(DT_ENDERECO, 'DD/MM/YYYY'))
                                           ORDER BY DT_VIEW, CODPROD, CODFILIAL RETURNING VARCHAR2(3000))
                                    FROM EXEMPLOS) FORMAT JSON
         RETURNING VARCHAR2(4000)) AS BLOCO2
  FROM DUAL;
