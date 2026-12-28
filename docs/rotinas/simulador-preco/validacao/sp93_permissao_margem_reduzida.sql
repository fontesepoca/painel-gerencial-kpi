-- ============================================================================
-- sp93 — quem pode reduzir a margem: item 17 da rotina 201 (22/12/2026)
--
-- A trava da margem do simulador lê a permissão na PCCONTROI (o item), com ACESSO = 'S', como o
-- DRE. A rotina 201 na PCCONTRO NÃO é exigida (Gabriel, 22/12/2026: o simulador complementa a
-- 201, não a substitui); ela aparece aqui só para a comparação. O banco não guarda o nome do item: o 17 é
-- "gravar com margem reduzida" na tela da rotina 530, informado pelo Gabriel em 22/12/2026.
--
-- QUEM RODA: o Gabriel, como o usuário da API. Só SELECT. Rode na PRODUÇÃO (é o cadastro que
-- vale) e, se o simulador for usado lá, também no MINAS RURAL.
--
-- O QUE CADA BLOCO DECIDE:
--   1 → quantos dos que abrem o simulador têm a permissão: "rotina_e_item" + "so_o_item".
--   2 → a mesma conta, pessoa por pessoa, para o Gabriel comparar com a tela da 530. Tem nome e
--       matrícula: fica com ele, não precisa ser colado no chat.
--   3 → a margem da PCTABPR nas regiões do simulador. Onde ela é zero ou vazia, a trava só
--       impede margem negativa: se forem muitos produtos, a regra precisa de outra decisão.
--   4 → se a margem zero é de produto parado (sem estoque, sem saída, sem preço) ou de produto vivo.
--
-- RESULTADOS (só os totais; os nomes do bloco 2 não vêm para cá):
--   Bloco 1, 22/12/2026 (produção ou homologação: a confirmar com o Gabriel): 27 abrem o simulador;
--     14 têm a rotina 201 e o item 17; 2 só a rotina; 1 só o item; 10 nenhum dos dois.
--     Com a regra decidida (só o item 17): 15 podem reduzir a margem e 12 ficam travados.
--   Bloco 3, 22/12/2026: 15 regiões, 604.249 linhas produto x região. Nenhuma vazia, nenhuma negativa.
--     Zero em 101.210 (16,7%), em 8 regiões — 1: 11,9% · 2: 38,5% · 3: 11,9% · 15: 12,3% · 21: 11,5% · 41: 67,0% · 43: 39,9% · 75: 13,8%.
--     A menor margem acima de zero é 15 em TODAS as regiões (a maior, 35): zero parece "não preenchido".
--     A conta inclui produto fora de linha só na filial, que a grade não traz.
--   Bloco 4, 22/12/2026: das 188.330 linhas que a grade traz, 21.308 têm margem zero (11,3%). Delas, 19.444 (91,3%) nem
--     preço têm; só 591 (2,8%) têm estoque e 485 tiveram saída em 90 dias. Margem zero é, quase sempre, produto parado.
--     A exceção é a região 2: 514 das 591 linhas com estoque (87,0%), ou 8,6% do que ela tem em estoque.
-- ============================================================================

-- ── 1. quantos, por combinação ───────────────────────────────────────────────
WITH PESSOAS AS (
    SELECT E.MATRICULA,
           CASE WHEN EXISTS (SELECT 1 FROM PCCONTRO C
                              WHERE C.CODUSUARIO = E.MATRICULA AND C.CODROTINA = 201
                                AND C.ACESSO = 'S') THEN 1 ELSE 0 END AS TEM_ROTINA,
           CASE WHEN EXISTS (SELECT 1 FROM PCCONTROI I
                              WHERE I.CODUSUARIO = E.MATRICULA AND I.CODROTINA = 201
                                AND I.CODCONTROLE = 17
                                AND I.ACESSO = 'S') THEN 1 ELSE 0 END AS TEM_ITEM
      FROM PCEMPR E
     WHERE E.SITUACAO = 'A'
       AND EXISTS (SELECT 1 FROM PCCONTRO C
                    WHERE C.CODUSUARIO = E.MATRICULA AND C.CODROTINA = 9815 AND C.ACESSO = 'S')
       AND EXISTS (SELECT 1 FROM PCCONTROI I
                    WHERE I.CODUSUARIO = E.MATRICULA AND I.CODROTINA = 9815
                      AND I.CODCONTROLE = 3 AND I.ACESSO = 'S')
)
SELECT JSON_OBJECT(
         'abrem_simulador' VALUE COUNT(*),
         'rotina_e_item'   VALUE NVL(SUM(TEM_ROTINA * TEM_ITEM), 0),
         'so_a_rotina'     VALUE NVL(SUM(TEM_ROTINA * (1 - TEM_ITEM)), 0),
         'so_o_item'       VALUE NVL(SUM((1 - TEM_ROTINA) * TEM_ITEM), 0),
         'nenhum'          VALUE NVL(SUM((1 - TEM_ROTINA) * (1 - TEM_ITEM)), 0)
         RETURNING VARCHAR2(4000)) AS BLOCO1
  FROM PESSOAS;

-- ── 2. pessoa por pessoa (m = matrícula, n = nome de guerra, r = rotina 201, i = item 17) ──
SELECT JSON_ARRAYAGG(
         JSON_OBJECT(
           'm' VALUE E.MATRICULA,
           'n' VALUE TRIM(E.NOME_GUERRA),
           'r' VALUE CASE WHEN EXISTS (SELECT 1 FROM PCCONTRO C
                                        WHERE C.CODUSUARIO = E.MATRICULA AND C.CODROTINA = 201
                                          AND C.ACESSO = 'S') THEN 'S' ELSE 'N' END,
           'i' VALUE CASE WHEN EXISTS (SELECT 1 FROM PCCONTROI I
                                        WHERE I.CODUSUARIO = E.MATRICULA AND I.CODROTINA = 201
                                          AND I.CODCONTROLE = 17
                                          AND I.ACESSO = 'S') THEN 'S' ELSE 'N' END)
         ORDER BY E.MATRICULA RETURNING VARCHAR2(4000)) AS BLOCO2
  FROM PCEMPR E
 WHERE E.SITUACAO = 'A'
   AND EXISTS (SELECT 1 FROM PCCONTRO C
                WHERE C.CODUSUARIO = E.MATRICULA AND C.CODROTINA = 9815 AND C.ACESSO = 'S')
   AND EXISTS (SELECT 1 FROM PCCONTROI I
                WHERE I.CODUSUARIO = E.MATRICULA AND I.CODROTINA = 9815
                  AND I.CODCONTROLE = 3 AND I.ACESSO = 'S');

-- ── 3. a margem da tabela de preço, nas regiões vinculadas ao simulador ──────
SELECT JSON_ARRAYAGG(
         JSON_OBJECT(
           'regiao'       VALUE NUMREGIAO,
           'produtos'     VALUE PRODUTOS,
           'vazia'        VALUE VAZIA,
           'zero'         VALUE ZERO,
           'negativa'     VALUE NEGATIVA,
           'menor_acima_de_zero' VALUE MENOR,
           'maior'        VALUE MAIOR)
         ORDER BY NUMREGIAO RETURNING VARCHAR2(4000)) AS BLOCO3
  FROM (SELECT TP.NUMREGIAO                                       AS NUMREGIAO,
               COUNT(*)                                           AS PRODUTOS,
               COUNT(CASE WHEN TP.MARGEM IS NULL THEN 1 END)      AS VAZIA,
               COUNT(CASE WHEN TP.MARGEM = 0 THEN 1 END)          AS ZERO,
               COUNT(CASE WHEN TP.MARGEM < 0 THEN 1 END)          AS NEGATIVA,
               MIN(CASE WHEN TP.MARGEM > 0 THEN TP.MARGEM END)    AS MENOR,
               MAX(TP.MARGEM)                                     AS MAIOR
          FROM PCTABPR TP
          JOIN PCPRODUT P ON P.CODPROD = TP.CODPROD
         WHERE P.DTEXCLUSAO IS NULL
           AND NVL(TRIM(P.OBS2), '-') <> 'FL'
           AND TP.NUMREGIAO IN (SELECT V.NUMREGIAO FROM TAB_REG_PR_FILIAL V WHERE V.NUMREGIAO IS NOT NULL)
         GROUP BY TP.NUMREGIAO);

-- ── 4. a margem zero é produto parado? (22/12/2026, pergunta do Gabriel) ─────
-- Só o que a grade traz (FORALINHA = 'N' na filial), nas filiais e regiões vinculadas. Uma linha é
-- produto x filial x região.
--   zero_com_estoque → margem 0 e PCEST.QTESTGER > 0
--   zero_saida_90d   → margem 0 e última saída nos últimos 90 dias
--   zero_sem_preco   → margem 0 e PVENDA1 zero ou vazio (nunca precificado naquela região)
--   com_estoque      → todas as linhas com estoque, qualquer margem, para comparar
SELECT JSON_ARRAYAGG(
         JSON_OBJECT(
           'regiao'                 VALUE NUMREGIAO,
           'linhas'                 VALUE LINHAS,
           'com_estoque'            VALUE COMESTOQUE,
           'zero'                   VALUE ZERO,
           'zero_com_estoque'       VALUE ZEROCOMESTOQUE,
           'zero_saida_90d'         VALUE ZEROSAIDA,
           'zero_sem_preco'         VALUE ZEROSEMPRECO)
         ORDER BY NUMREGIAO RETURNING VARCHAR2(4000)) AS BLOCO4
  FROM (SELECT TP.NUMREGIAO                                                              AS NUMREGIAO,
               COUNT(*)                                                                  AS LINHAS,
               COUNT(CASE WHEN E.QTESTGER > 0 THEN 1 END)                                AS COMESTOQUE,
               COUNT(CASE WHEN TP.MARGEM = 0 THEN 1 END)                                 AS ZERO,
               COUNT(CASE WHEN TP.MARGEM = 0 AND E.QTESTGER > 0 THEN 1 END)              AS ZEROCOMESTOQUE,
               COUNT(CASE WHEN TP.MARGEM = 0 AND E.DTULTSAIDA >= TRUNC(SYSDATE) - 90 THEN 1 END) AS ZEROSAIDA,
               COUNT(CASE WHEN TP.MARGEM = 0 AND NVL(TP.PVENDA1, 0) = 0 THEN 1 END)      AS ZEROSEMPRECO
          FROM (SELECT DISTINCT TO_CHAR(V.CODFILIAL) AS CODFILIAL, V.NUMREGIAO
                  FROM TAB_REG_PR_FILIAL V
                 WHERE V.NUMREGIAO IS NOT NULL) VINC
          JOIN PCTABPR TP      ON TP.NUMREGIAO = VINC.NUMREGIAO
          JOIN PCPRODUT P      ON P.CODPROD = TP.CODPROD
          JOIN PCEST E         ON E.CODPROD = TP.CODPROD AND E.CODFILIAL = VINC.CODFILIAL
          JOIN PCPRODFILIAL PF ON PF.CODPROD = TP.CODPROD AND PF.CODFILIAL = VINC.CODFILIAL
         WHERE P.DTEXCLUSAO IS NULL
           AND NVL(TRIM(P.OBS2), '-') <> 'FL'
           AND NVL(PF.FORALINHA, 'XX') = 'N'
         GROUP BY TP.NUMREGIAO);
