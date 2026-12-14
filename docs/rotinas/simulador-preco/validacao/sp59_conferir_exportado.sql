-- ============================================================================
-- sp59 — a lista e a exportação da web, contra a 9815 (plano 2026-12-11-simulador-exportar, Task 7)
--
-- Rode na HOMOLOGAÇÃO. Só SELECT. Cada bloco devolve UMA célula em JSON.
-- Antes do bloco 2: exporte o 44266 pela página /simulador-preco/pre-pedidos (o teste é seu).
-- Troque 44266 se exportar outro.
--
-- 1. A consulta do tracer da lista (spec, apêndice), no período de 01/12 a 11/12/2026, com as filiais
--    do tracer (7,27,12,24,25,34) — troque pelas suas se forem outras. Esperado: as mesmas linhas,
--    posições e totais que a página mostra no mesmo período.
-- 2. As sugestões e os itens criados pela web para o 44266, lado a lado com a 42643 da 9815 (o 44263,
--    exportado em 08/12/2026), coluna por coluna.
-- 3. O cabeçalho do 44266 depois de exportar. Esperado: POSICAO 'E', CODFUNCEXP = sua matrícula, DTEXP de hoje.
--
-- RESULTADOS (homologação, 11/12/2026, 1ª rodada — ANTES da exportação de teste):
--   1. 44266 L 712,5056 · 44265 C 10.515,7048 · 44264 E 223,7384 · 44263 C 1.118,692: as mesmas linhas,
--      posições e totais que a página mostra em 01–11/12 (conferida no painel). A lista bate com o tracer.
--   2. Só as da 9815 para o 44263: 42643 (filial 7, 1 item: 66632, 50 un, 18,969839) e 42644 (filial 7,
--      SEM item) — uma sugestão órfã da própria 9815 na mesma filial, o caso das divergências 8 e 11.
--      Nada do 44266 ainda.
--   3. 44266 ainda L, CODFUNCEXP e DTEXP nulos: a exportação de teste não tinha sido feita.
-- 2ª rodada (homologação, 14/12/2026, depois de o Gabriel exportar o 44266 pela página):
--   1. 44266 passou a E; o resto igual.
--   2. Sugestão 42651 da web: CODEDITAL 44266, filial 7, fornecedor 234, CODUSUARIOSUGESTAO 5476 (quem
--      lançou) e DATASUGESTAO 11/12/2026 11:35:32 (o lançamento) — as mesmas regras da 42643 da 9815.
--      Item: 66633, QTSUGERIDA 100, PCOMPRALIQSUGERIDO 7,125056 (o PRNET). Uma sugestão por filial,
--      sem órfã (a 9815 deixou a 42644, sem item, no 44263).
--   3. 44266 em E, CODFUNCEXP 5476, DTEXP 14/12/2026 09:34:29.
--   O Gabriel importou o pedido a partir da sugestão 42651 no WinThor. Etapa 3 conferida.
-- ============================================================================


-- ── 1. A lista do tracer ──
SELECT JSON_ARRAYAGG(JSON_OBJECT(
         'n' VALUE x.codprepedido, 'pos' VALUE x.posicao, 'fornec' VALUE x.codfornec,
         'plano' VALUE x.codplpag, 'total' VALUE x.total)
         ORDER BY x.codprepedido DESC RETURNING VARCHAR2(4000)) AS bloco1
  FROM (
 SELECT cab.codprepedido, cab.posicao, cab.codfornec, cab.codplpag,
        (select sum(qtpedida*prfinal) from TAB_PRE_PEDIDO_ITEM item where item.codprepedido =  cab.codprepedido) as Total
   FROM tab_pre_pedido_cab cab, pcfornec forn, pcempr com, pcparcelasc pl
  WHERE cab.codfornec      = forn.codfornec
    AND forn.codcomprador  = com.matricula
    AND cab.codplpag       = pl.codparcela
    AND cab.codprepedido in (select codprepedido from TAB_PRE_PEDIDO_ITEM where codfilial in (7,27,12,24,25,34) )
    AND TRUNC(cab.dtlanc) >= To_Date('01/12/2026','dd/mm/yyyy')
    AND TRUNC(cab.dtlanc) <= To_Date('11/12/2026','dd/mm/yyyy')
       ) x;


-- ── 2. Sugestões e itens: web (44266) e 9815 (44263) ──
SELECT JSON_ARRAYAGG(JSON_OBJECT(
         'origem' VALUE CASE C.CODEDITAL WHEN 44266 THEN 'web' ELSE '9815' END,
         'numsugestao' VALUE C.NUMSUGESTAO, 'codedital' VALUE C.CODEDITAL, 'codfornec' VALUE C.CODFORNEC,
         'codfilial' VALUE C.CODFILIAL, 'codusuariosugestao' VALUE C.CODUSUARIOSUGESTAO,
         'datasugestao' VALUE TO_CHAR(C.DATASUGESTAO, 'DD/MM/YYYY HH24:MI:SS'),
         'itens' VALUE (SELECT JSON_ARRAYAGG(JSON_OBJECT(
                                 'codprod' VALUE I.CODPROD, 'qtsugerida' VALUE I.QTSUGERIDA,
                                 'pcompraliqsugerido' VALUE I.PCOMPRALIQSUGERIDO)
                                 ORDER BY I.CODPROD RETURNING VARCHAR2(1500))
                          FROM PCSUGESTAOCOMPRAI I
                         WHERE I.NUMSUGESTAO = C.NUMSUGESTAO)
         NULL ON NULL)
         ORDER BY C.CODEDITAL DESC, C.NUMSUGESTAO RETURNING VARCHAR2(4000)) AS bloco2
  FROM PCSUGESTAOCOMPRAC C
 WHERE C.CODEDITAL IN (44266, 44263);


-- ── 3. O cabeçalho exportado ──
SELECT JSON_OBJECT(
         'codprepedido' VALUE C.CODPREPEDIDO, 'posicao' VALUE C.POSICAO,
         'codfuncexp' VALUE C.CODFUNCEXP, 'dtexp' VALUE TO_CHAR(C.DTEXP, 'DD/MM/YYYY HH24:MI:SS'),
         'codfunclanc' VALUE C.CODFUNCLANC, 'dtlanc' VALUE TO_CHAR(C.DTLANC, 'DD/MM/YYYY HH24:MI:SS')
         NULL ON NULL RETURNING VARCHAR2(4000)) AS bloco3
  FROM TAB_PRE_PEDIDO_CAB C
 WHERE C.CODPREPEDIDO = 44266;
