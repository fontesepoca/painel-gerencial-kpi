-- sp81: o Custo médio da grade — Winthor (PCEST.CUSTOFIN) e a média das 3 últimas entradas
-- (spec 2026-12-18-simulador-custo-medio-design).
--
-- Rodar em PRODUÇÃO, só leitura. São 5 blocos, e cada um devolve UMA célula JSON.
--   Bloco 1: as colunas de custo e preço do PCMOV (qual é o "custo da entrada").
--   Bloco 2: os índices do PCMOV (a busca é por produto, filial e data).
--   Bloco 3: as 5 últimas entradas de compra (CODOPER = 'E') do 65118 nas filiais 7 e 25, com as colunas
--            candidatas, e o PCEST de hoje (CUSTOFIN, CUSTOULTENT, VALORULTENT) para comparar.
--   Bloco 4: a média ponderada das 3 últimas entradas do 65118 nas filiais 7 e 25, por coluna candidata,
--            ao lado do CUSTOFIN.
--   Bloco 5: o tempo da busca para UMA página da grade (100 linhas do fornecedor 234), medido no banco.
--            No SQL Developer, rodar como script (F5), com a barra "/" na linha de baixo.
--
-- RESULTADOS (18/12/2026, Gabriel, PRODUÇÃO):
--   Bloco 1: o PCMOV tem PUNIT, PUNITCONT, PUNITNF, CUSTOFIN, CUSTOFINANT, CUSTOULTENT, CUSTOULTENTFIN,
--            CUSTOULTENTMED, CUSTONFSEMST, CUSTOREAL, CUSTOREP e as versões "ANT".
--   Bloco 2: IDX_PCMOV_99 (CODPROD, CODOPER, DTCANCEL, DTMOV, CODFILIAL) serve à busca. Não falta índice.
--   Bloco 3, 1ª versão: ORA-00937 (corrigido abaixo).
--   Bloco 3, corrigido: o CUSTOFIN do PCMOV é o custo médio do estoque DEPOIS da entrada — cada nota
--            parte do CUSTOFINANT e anda um pouco (F25: 7,7546 → 7,8166 → 7,9164 → 7,9407 → 7,9955 →
--            8,0709 = PCEST). Tirar a média dele seria média de médias. O custo DA NOTA, na mesma base
--            do CUSTOFIN (financeiro), é o CUSTOULTENTFIN: F25 8,21602 nas 5 notas (= PUNITCONT 6,4349
--            + ST 1,7812); F7 5,7715 (o PUNIT 7,2198 é o preço da nota, antes dos créditos).
--            DECISÃO: a média das 3 entradas usa o PCMOV.CUSTOULTENTFIN (ponderada pela QT).
--            F25: 8,2160 (3 entradas) contra CUSTOFIN 8,0709 — o custo de compra está acima do médio.
--            F7: 5,7715 (1 entrada, de 25/02) contra 5,7572.
--            De quebra: a nota de 17/12 da F25 tem 73.152 un. = o bloqueado da F25 na sp79 (a carga
--            de dezembro ainda em conferência).
--   Bloco 6 (prova do custo por nota, fornecedor 234): 38 notas em 15 pares com custos diferentes.
--            puxa_certo = 'S' em TODAS; o estoque de antes implícito é positivo e do tamanho do estoque
--            das filiais (0 a 360 un.), e vazio só onde o médio não andou (custo da nota = médio).
--            A ordem também confere: o médio DEPOIS de uma nota é o médio ANTES da seguinte (ex.: 38423/24:
--            28,060319 → 28,06032; 28,859079 → 28,859079), inclusive no desempate de duas notas no mesmo
--            dia (31960/27, 07/12). VALIDADO: o CUSTOULTENTFIN é o custo de cada nota.
--            Exemplo do uso: 31960/7, CUSTOFIN 75,05 e as 3 últimas notas a 81,05 (+8%).
--   Bloco 4: F25: 3 entradas, 112.896 un.; média PUNIT 8,2160 · PUNITCONT 6,4349 · CUSTOFIN 8,0393;
--            PCEST.CUSTOFIN 8,0709. F7: 1 entrada só, 12 un.; PUNIT 7,2198 (= Ult.Pr 7,22 do papel) ·
--            CUSTOFIN 5,7572; PCEST.CUSTOFIN 5,7572.
--   Bloco 5: 0,24 s por página (100 linhas, 19 com entrada de compra). Mais que o giro (0,07 s); só
--            paga quem escolhe a opção das 3 entradas.

-- ── Bloco 1: colunas de custo do PCMOV ─────────────────────────────────────────────────────────
SELECT JSON_OBJECT(
         'colunas' VALUE JSON_ARRAYAGG(
            JSON_OBJECT('coluna' VALUE c.column_name, 'tipo' VALUE c.data_type NULL ON NULL)
            ORDER BY c.column_name RETURNING CLOB)
       NULL ON NULL RETURNING CLOB) AS resultado
  FROM all_tab_columns c
 WHERE c.table_name = 'PCMOV'
   AND (c.column_name LIKE '%CUST%' OR c.column_name LIKE 'PUNIT%' OR c.column_name LIKE 'PTABELA%'
        OR c.column_name LIKE 'VLULT%' OR c.column_name IN ('QT','QTCONT','ST','DTMOV','NUMNOTA','NUMTRANSENT'));

-- ── Bloco 2: índices do PCMOV ──────────────────────────────────────────────────────────────────
SELECT JSON_OBJECT(
         'indices' VALUE JSON_ARRAYAGG(
            JSON_OBJECT('indice' VALUE i.index_name, 'posicao' VALUE i.column_position,
                        'coluna' VALUE i.column_name NULL ON NULL)
            ORDER BY i.index_name, i.column_position RETURNING CLOB)
       NULL ON NULL RETURNING CLOB) AS resultado
  FROM all_ind_columns i
 WHERE i.table_name = 'PCMOV';

-- ── Bloco 3: as 5 últimas entradas de compra do 65118 nas filiais 7 e 25 ───────────────────────
-- 1ª versão deu ORA-00937 (o JSON_ARRAYAGG do PCEST dentro de um SELECT que já agregava). Agora são
-- duas subconsultas separadas, juntadas no fim. Também traz as colunas de custo "da entrada" que o
-- bloco 1 mostrou, para saber se o CUSTOFIN do PCMOV é o custo DA NOTA ou o custo médio DEPOIS dela.
SELECT JSON_OBJECT('pcest' VALUE p.pc FORMAT JSON, 'entradas' VALUE e.en FORMAT JSON RETURNING CLOB) AS resultado
  FROM (SELECT JSON_ARRAYAGG(
                 JSON_OBJECT('fil' VALUE es.codfilial, 'custofin' VALUE es.custofin,
                             'custoultent' VALUE es.custoultent, 'valorultent' VALUE es.valorultent,
                             'dtultent' VALUE TO_CHAR(es.dtultent,'YYYY-MM-DD') NULL ON NULL)
                 ORDER BY es.codfilial RETURNING CLOB) AS pc
          FROM pcest es
         WHERE es.codprod = 65118 AND es.codfilial IN ('7','25')) p,
       (SELECT JSON_ARRAYAGG(
                 JSON_OBJECT('fil' VALUE x.codfilial, 'data' VALUE TO_CHAR(x.dtmov,'YYYY-MM-DD'),
                             'nota' VALUE x.numnota, 'qt' VALUE x.qt,
                             'punit' VALUE x.punit, 'punitcont' VALUE x.punitcont, 'punitnf' VALUE x.punitnf,
                             'custofin' VALUE x.custofin, 'custofinant' VALUE x.custofinant,
                             'custoultent' VALUE x.custoultent, 'custoultentfin' VALUE x.custoultentfin,
                             'custoultentmed' VALUE x.custoultentmed, 'custonfsemst' VALUE x.custonfsemst,
                             'st' VALUE x.st NULL ON NULL)
                 ORDER BY x.codfilial, x.dtmov DESC RETURNING CLOB) AS en
          FROM (SELECT y.*, ROW_NUMBER() OVER (PARTITION BY y.codfilial ORDER BY y.dtmov DESC, y.numtransent DESC) AS n
                  FROM (SELECT m.codfilial, m.dtmov, m.numnota, m.numtransent, m.qt, m.punit, m.punitcont, m.punitnf,
                               m.custofin, m.custofinant, m.custoultent, m.custoultentfin, m.custoultentmed,
                               m.custonfsemst, m.st
                          FROM pcmov m
                         WHERE m.codprod = 65118
                           AND m.codfilial IN ('7','25')
                           AND m.codoper = 'E'
                           AND m.dtcancel IS NULL) y) x
         WHERE x.n <= 5) e;

-- ── Bloco 4: a média ponderada das 3 últimas entradas, por coluna candidata ─────────────────────
SELECT JSON_OBJECT(
         'medias' VALUE JSON_ARRAYAGG(
            JSON_OBJECT('fil' VALUE z.codfilial, 'entradas' VALUE z.entradas, 'qt_total' VALUE z.qt,
                        'media_punit' VALUE z.m_punit, 'media_punitcont' VALUE z.m_punitcont,
                        'media_custofin' VALUE z.m_custofin,
                        'custofin_pcest' VALUE (SELECT es.custofin FROM pcest es
                                                 WHERE es.codprod = 65118 AND es.codfilial = z.codfilial)
                        NULL ON NULL)
            ORDER BY z.codfilial RETURNING CLOB)
       NULL ON NULL RETURNING CLOB) AS resultado
  FROM (SELECT x.codfilial, COUNT(*) AS entradas, SUM(x.qt) AS qt,
               ROUND(SUM(x.qt * x.punit) / NULLIF(SUM(x.qt),0), 4)     AS m_punit,
               ROUND(SUM(x.qt * x.punitcont) / NULLIF(SUM(x.qt),0), 4) AS m_punitcont,
               ROUND(SUM(x.qt * x.custofin) / NULLIF(SUM(x.qt),0), 4)  AS m_custofin
          FROM (SELECT m.codfilial, m.qt, m.punit, m.punitcont, m.custofin,
                       ROW_NUMBER() OVER (PARTITION BY m.codfilial ORDER BY m.dtmov DESC, m.numtransent DESC) AS n
                  FROM pcmov m
                 WHERE m.codprod = 65118
                   AND m.codfilial IN ('7','25')
                   AND m.codoper = 'E'
                   AND m.dtcancel IS NULL) x
         WHERE x.n <= 3
         GROUP BY x.codfilial) z;

-- ── Bloco 5: o tempo da busca para uma página da grade (centésimos de segundo) ─────────────────
WITH
  FUNCTION medir RETURN VARCHAR2 IS
    t0 PLS_INTEGER; t1 PLS_INTEGER;
    linhas NUMBER; com_entrada NUMBER; soma NUMBER;
  BEGIN
    t0 := DBMS_UTILITY.GET_TIME;
    SELECT COUNT(*), COUNT(v.media), NVL(SUM(v.media),0) INTO linhas, com_entrada, soma
      FROM (SELECT codfilial, codprod
              FROM (SELECT es.codfilial, es.codprod
                      FROM pcest es, pcprodut p
                     WHERE p.codprod = es.codprod
                       AND p.codfornec = 234
                     ORDER BY es.codprod DESC, es.codfilial)
             WHERE ROWNUM <= 100) pg,
           LATERAL (SELECT SUM(u.qt * u.punit) / NULLIF(SUM(u.qt),0) AS media
                      FROM (SELECT m.qt, m.punit
                              FROM pcmov m
                             WHERE m.codprod = pg.codprod
                               AND m.codfilial = pg.codfilial
                               AND m.codoper = 'E'
                               AND m.dtcancel IS NULL
                             ORDER BY m.dtmov DESC, m.numtransent DESC
                             FETCH FIRST 3 ROWS ONLY) u) v;
    t1 := DBMS_UTILITY.GET_TIME;
    RETURN JSON_OBJECT('segundos' VALUE (t1 - t0) / 100, 'linhas' VALUE linhas,
                       'com_entrada' VALUE com_entrada, 'soma' VALUE ROUND(soma, 2));
  END;
SELECT medir() AS resultado FROM dual
/

-- ── Bloco 6: o CUSTOULTENTFIN é mesmo o custo DE CADA NOTA? (Gabriel, 18/12/2026) ──────────────────
-- No 65118 as notas tinham todas o mesmo custo (8,21602), e isso não prova nada. Aqui: até 15 pares
-- produto × filial do fornecedor 234 cujas 3 últimas entradas de compra têm custos DIFERENTES entre si.
-- Para cada nota, duas provas:
--   a) a nota "puxa" o custo médio na direção dela: se CUSTOULTENTFIN > CUSTOFINANT, o CUSTOFIN depois
--      sobe; se menor, desce ('puxa_certo' = 'S').
--   b) o estoque de antes que a média ponderada exige: qt × (CUSTOULTENTFIN − CUSTOFIN) ÷ (CUSTOFIN −
--      CUSTOFINANT). Tem de dar um número positivo e plausível (o estoque da filial antes da nota).
-- Se o CUSTOULTENTFIN fosse outra coisa (o de uma nota antiga, por exemplo), as duas provas falham.
SELECT JSON_OBJECT(
         'notas' VALUE JSON_ARRAYAGG(
            JSON_OBJECT('prod' VALUE x.codprod, 'fil' VALUE x.codfilial, 'ordem' VALUE x.n,
                        'data' VALUE TO_CHAR(x.dtmov,'YYYY-MM-DD'), 'qt' VALUE x.qt,
                        'custo_nota' VALUE x.custoultentfin, 'medio_antes' VALUE x.custofinant,
                        'medio_depois' VALUE x.custofin,
                        'puxa_certo' VALUE CASE WHEN SIGN(x.custoultentfin - x.custofinant) = SIGN(x.custofin - x.custofinant)
                                                THEN 'S' ELSE 'N' END,
                        'estoque_antes_implicito' VALUE CASE WHEN x.custofin <> x.custofinant
                                                             THEN ROUND(x.qt * (x.custoultentfin - x.custofin) / (x.custofin - x.custofinant)) END
                        NULL ON NULL)
            ORDER BY x.codprod, x.codfilial, x.n RETURNING CLOB)
       NULL ON NULL RETURNING CLOB) AS resultado
  FROM (SELECT t.*, DENSE_RANK() OVER (ORDER BY t.codprod, t.codfilial) AS par
          FROM (SELECT m.codprod, m.codfilial, m.dtmov, m.qt, m.custoultentfin, m.custofinant, m.custofin,
                       ROW_NUMBER() OVER (PARTITION BY m.codprod, m.codfilial ORDER BY m.dtmov DESC, m.numtransent DESC) AS n,
                       COUNT(DISTINCT m.custoultentfin) OVER (PARTITION BY m.codprod, m.codfilial) AS custos
                  FROM pcmov m, pcprodut p
                 WHERE p.codprod = m.codprod
                   AND p.codfornec = 234
                   AND m.codoper = 'E'
                   AND m.dtcancel IS NULL
                   AND m.dtmov >= ADD_MONTHS(TRUNC(SYSDATE), -6)) t
         WHERE t.n <= 3
           AND t.custos >= 2) x
 WHERE x.par <= 15;
