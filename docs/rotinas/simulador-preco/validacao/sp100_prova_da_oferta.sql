-- ============================================================================
-- sp100 — a prova do Preço oferta com dado real (23/12/2026)
--
-- Por que existe: a base que a API lê na homologação para em 23/10/2026 (última entrada), e as ofertas que a
-- sp98 encontrou começam em dezembro. Lá, o Preço oferta sai zero em tudo, e está certo. Esta consulta roda o
-- MESMO trecho da API (a sp99 confere que é igual) nos quatro produtos que têm duas ofertas de preços diferentes.
--
-- QUEM RODA: o Gabriel, na PRODUÇÃO, onde rodou a sp98, com o usuário da API. Só SELECT.
-- Não devolve nome de serviço, servidor, usuário nem de cliente.
--
-- O QUE ESPERAR em "itens" (o maior preço de cada um, medido pela sp98 em 23/12/2026):
--   1716 F24 = 134,82 · 38834 F7 = 91,50 · 59935 F27 = 7,59 · 64173 F27 = 24,79
--   (as ofertas da F27 terminam em 31/12/2026; depois disso, null é o certo.)
-- E ainda:
--   base_ate       → a última entrada de mercadoria: diz se a base é a cópia de outubro ou uma atual.
--   valendo        → ofertas valendo hoje nas seis filiais.
--   so_de_alguns   → quantas delas são só de um cliente, supervisor ou ramo (a regra não separa).
--   por_regiao     → em que região estão as ofertas de cada filial. A grade só mostra a da região do comprador.
--
-- RESULTADOS (28/12/2026, rodada pelo Gabriel na PRODUÇÃO): os quatro preços saíram como esperado.
--   itens: 1716 F24 = 134,82 · 38834 F7 = 91,50 · 59935 F27 = 7,59 · 64173 F27 = 24,79. O revista dos quatro é
--     vazio no cadastro: na grade sai 0, no papel "-".
--   base_ate: 24/12/2026. so_de_alguns: 0, nenhuma oferta restrita entre as que valem.
--   valendo: 25.149 nas seis filiais. A lista por_regiao soma o mesmo número: está completa.
--     F7  → r1 4.546 · r90 4.543 · r49 934 · r20 43
--     F12 → r21 2.168 · r72 2.164 · r71 2.161 · r56 2.157 · r70 2.140 · r91 1.327 · r81 24 · r58 1
--     F24 → r85 143 · F25 → r52 222 · r104 222 · r103 217 · r43 217 · F27 → r44 634 · r48 624 · F34 → r75 662
--   Na região 1 só há oferta na F7. Quem tem a região 1 nas outras cinco vê zero nelas, como na 9815.
-- ============================================================================
WITH G AS (
    SELECT 38834 AS CODPROD, '7' AS CODFILIAL FROM DUAL UNION ALL
    SELECT 1716, '24' FROM DUAL UNION ALL
    SELECT 59935, '27' FROM DUAL UNION ALL
    SELECT 64173, '27' FROM DUAL
),
VALENDO AS (
    SELECT O.CODFILIAL, O.NUMREGIAO,
           CASE WHEN O.CODCLI IS NOT NULL OR O.CODSUPERVISOR IS NOT NULL OR O.CODATIV IS NOT NULL
                THEN 1 ELSE 0 END AS RESTRITA
      FROM PCPRECOPROM O
     WHERE TRUNC(SYSDATE) BETWEEN O.DTINICIOVIGENCIA AND O.DTFIMVIGENCIA
       AND O.CODFILIAL IN ('7', '12', '24', '25', '27', '34')
),
POR_REGIAO AS (
    SELECT CODFILIAL, NUMREGIAO, COUNT(*) AS QTD
      FROM VALENDO
     GROUP BY CODFILIAL, NUMREGIAO
     ORDER BY COUNT(*) DESC
     FETCH FIRST 20 ROWS ONLY
)
SELECT JSON_OBJECT(
         'base_ate'     VALUE (SELECT TO_CHAR(MAX(E.DTULTENT), 'DD/MM/YYYY')
                                 FROM PCEST E
                                WHERE E.CODFILIAL = '7' AND E.DTULTENT <= SYSDATE),
         'valendo'      VALUE (SELECT COUNT(*) FROM VALENDO),
         'so_de_alguns' VALUE (SELECT COUNT(*) FROM VALENDO WHERE RESTRITA = 1),
         'por_regiao'   VALUE (SELECT JSON_ARRAYAGG('F' || CODFILIAL || ' r' || NUMREGIAO || '=' || QTD
                                                    ORDER BY QTD DESC RETURNING VARCHAR2(2000))
                                 FROM POR_REGIAO) FORMAT JSON,
         'itens'        VALUE (SELECT JSON_ARRAYAGG(
                                        JSON_OBJECT('prod'    VALUE G.CODPROD,
                                                    'filial'  VALUE G.CODFILIAL,
                                                    'regiao'  VALUE TP2.NUMREGIAO,
                                                    'revista' VALUE TP2.PRECOREVISTA,
                                                    'oferta'  VALUE OFE.PRECOOFERTA)
                                        ORDER BY G.CODPROD RETURNING VARCHAR2(2000))
                                 FROM G
         OUTER APPLY (SELECT MAX(TP.NUMREGIAO) AS NUMREGIAO,
                             ROUND(MAX(TP.PRECOREVISTA), 6) AS PRECOREVISTA
                        FROM PCTABPR TP
                       WHERE TP.CODPROD = G.CODPROD
                         AND INSTR(',7:1,24:85,27:44,', ',' || G.CODFILIAL || ':' || TO_CHAR(TP.NUMREGIAO) || ',') > 0) TP2
         OUTER APPLY (SELECT ROUND(MAX(O.PRECOFIXO), 6) AS PRECOOFERTA
                        FROM PCPRECOPROM O
                       WHERE O.CODPROD = G.CODPROD
                         AND O.NUMREGIAO = TP2.NUMREGIAO
                         AND O.CODFILIAL = G.CODFILIAL
                         AND TRUNC(SYSDATE) BETWEEN O.DTINICIOVIGENCIA AND O.DTFIMVIGENCIA) OFE) FORMAT JSON
         RETURNING VARCHAR2(4000)) AS RESULTADO
  FROM DUAL;
