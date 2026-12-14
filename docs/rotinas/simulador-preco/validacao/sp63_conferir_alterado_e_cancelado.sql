-- ============================================================================
-- sp63 — cancelar e alterar pela web, contra a 9815 (plano 2026-12-14-simulador-alterar-cancelar, Task 8)
--
-- Rode na HOMOLOGAÇÃO. Só SELECT. Cada bloco devolve UMA célula em JSON.
-- Antes: pela página /simulador-preco/pre-pedidos, cancele um pré-pedido e altere outro (o teste é seu).
-- Troque os números marcados com <<…>> pelos do seu teste:
--   <<CANCELADO_WEB>>  o que você cancelou pela web
--   <<CANCELADO_9815>> um cancelado pela 9815, para comparar (a sp60 bloco 2 mostrou exemplos)
--   <<ANTIGO>>         o que você alterou (deve ficar 'D')
--   <<NOVO>>           o número que a web gravou no lugar dele
--
-- 1. Os dois cancelados lado a lado, nas colunas do cancelamento. Esperado: o da web com POSICAO 'C',
--    CODFUNCCANCELA = sua matrícula, DTCANCELA de hoje e MOTIVOPOS = o motivo digitado; o resto do
--    cabeçalho como estava (exportação e liberação intactas).
-- 2. O alterado e o novo. Esperado: o antigo com POSICAO 'D' e nada mais mudado; o novo com POSICAO 'L'
--    (ou 'A', se a STP mandar à análise), o mesmo fornecedor, o plano e as observações do quadro, a
--    OBS4 "Simulador web :: Pré-Pedido Nro. <<NOVO>>" e os itens com as quantidades da alteração.
--
-- RESULTADOS (homologação, 14/12/2026; teste pela web conduzido no painel, cada gravação autorizada pelo Gabriel):
--   Números: 44269 gravado (A, 66633 qtd 1); alterado para 44270 (qtd 2); 44270 cancelado (Liberado);
--   44264 cancelado (Exportado). O da 9815 para comparar: 44265 (o cancelado mais recente sem OBS4 da web).
--   Bloco 1 — CONFERE. Os dois da web: POSICAO 'C', CODFUNCCANCELA 5476, DTCANCELA 14/12 14:15,
--     MOTIVOPOS = o motivo digitado; o 44264 manteve CODFUNCEXP/DTEXP de 08/12 (exportação intacta), como
--     o 44265 da 9815 (exportado em 09/12 08:18, cancelado 08:23). CODFUNCLIBERA/DTLIBERA nulos nos três.
--   Bloco 2 — CONFERE. Antigo 44269: POSICAO 'D' e nada mais mudado (sem cancelamento, OBS1 e OBS4 dele,
--     item qtd 1). Novo 44270: mesmo fornecedor 234 e plano 5, OBS1 herdada do antigo, OBS2 digitada no
--     quadro, OBS4 "Simulador web :: Pré-Pedido Nro. 44270", item 66633 filial 7 qtd 2, preços iguais
--     (7,125056). Aparece 'C' porque foi cancelado depois, no teste do cancelamento.
--   Os marcadores <<…>> dão ORA-00936 se ficarem no texto: troque TODOS antes de rodar.
-- ============================================================================


-- ── 1. Cancelados: web e 9815 ──
SELECT JSON_ARRAYAGG(JSON_OBJECT(
         'origem' VALUE CASE C.CODPREPEDIDO WHEN <<CANCELADO_WEB>> THEN 'web' ELSE '9815' END,
         'n' VALUE C.CODPREPEDIDO, 'pos' VALUE C.POSICAO, 'fornec' VALUE C.CODFORNEC,
         'codfunccancela' VALUE C.CODFUNCCANCELA,
         'dtcancela' VALUE TO_CHAR(C.DTCANCELA, 'DD/MM/YYYY HH24:MI:SS'),
         'motivopos' VALUE C.MOTIVOPOS,
         'codfuncexp' VALUE C.CODFUNCEXP, 'dtexp' VALUE TO_CHAR(C.DTEXP, 'DD/MM/YYYY HH24:MI:SS'),
         'codfunclibera' VALUE C.CODFUNCLIBERA, 'dtlibera' VALUE TO_CHAR(C.DTLIBERA, 'DD/MM/YYYY HH24:MI:SS'),
         'dtlanc' VALUE TO_CHAR(C.DTLANC, 'DD/MM/YYYY HH24:MI:SS'))
         ORDER BY C.CODPREPEDIDO RETURNING VARCHAR2(4000)) AS bloco1
  FROM TAB_PRE_PEDIDO_CAB C
 WHERE C.CODPREPEDIDO IN (<<CANCELADO_WEB>>, <<CANCELADO_9815>>);


-- ── 2. Alterado (antigo) e novo, com os itens ──
SELECT JSON_ARRAYAGG(JSON_OBJECT(
         'papel' VALUE CASE C.CODPREPEDIDO WHEN <<ANTIGO>> THEN 'antigo' ELSE 'novo' END,
         'n' VALUE C.CODPREPEDIDO, 'pos' VALUE C.POSICAO, 'fornec' VALUE C.CODFORNEC,
         'plano' VALUE C.CODPLPAG, 'codfunclanc' VALUE C.CODFUNCLANC,
         'dtlanc' VALUE TO_CHAR(C.DTLANC, 'DD/MM/YYYY HH24:MI:SS'),
         'codfunccancela' VALUE C.CODFUNCCANCELA, 'motivopos' VALUE C.MOTIVOPOS,
         'obs1' VALUE C.OBS1, 'obs2' VALUE C.OBS2, 'obs3' VALUE C.OBS3, 'obs4' VALUE C.OBS4,
         'itens' VALUE (SELECT JSON_ARRAYAGG(JSON_OBJECT(
                                 'item' VALUE I.NROITEM, 'codprod' VALUE I.CODPROD,
                                 'filial' VALUE TRIM(I.CODFILIAL), 'qt' VALUE I.QTPEDIDA,
                                 'prcompra' VALUE I.PRCOMPRA, 'prnet' VALUE I.PRNET, 'prfinal' VALUE I.PRFINAL)
                                 ORDER BY I.NROITEM RETURNING VARCHAR2(3000))
                          FROM TAB_PRE_PEDIDO_ITEM I
                         WHERE I.CODPREPEDIDO = C.CODPREPEDIDO))
         ORDER BY C.CODPREPEDIDO RETURNING VARCHAR2(4000)) AS bloco2
  FROM TAB_PRE_PEDIDO_CAB C
 WHERE C.CODPREPEDIDO IN (<<ANTIGO>>, <<NOVO>>);
