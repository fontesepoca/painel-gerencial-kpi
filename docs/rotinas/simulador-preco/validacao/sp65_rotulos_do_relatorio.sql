-- ============================================================================
-- sp65 — os rótulos do Relatório Pré-Compra que ainda não sei ler (Task 1 do plano
-- 2026-12-15-simulador-relatorio-pre-compra). Só SELECT. Rode com o usuário da API (qualquer ambiente).
-- Uma célula JSON por bloco.
--
-- Cada candidato sai lado a lado; o que bater com o print da 9815 (fornecedor 234, 15/12/2026) é o campo.
-- Esperado pelo print:
--   66632 (ALVEJ VANISH 1,5LT S/CLORO): Repos 7 · ICMS "ST" nas 4 filiais
--     F7:  P: 0   Tr: 0  GMês 34 · PV 33,98 MC 42,22
--     F24: P: 0   Tr: 0  GMês 25 · PV 33,98 MC 35,67
--     F27: P: 852 Tr: 0  GMês 34 · PV 33,98 MC 34,15
--     F34: P: 0   Tr: 0  GMês 0  · PV 33,98 MC 100,0
--   66635 (ALVEJ VANISH 1,5LT WHITE): Repos 21
--     F24: P: 510 · F7: PV 31,87 MC 38,39
--   Cabeçalho: Contato JOSE EUCLIDES · (31)98478-3609 · (11)3783-7000 · Pz Pgto 007
--
-- C1 P:       QTPEDIDA ou QTPENDENTE (PCEST)
-- C2 Tr:      QTTRANSITO ou QTTRANSF (PCEST)
-- C3 Repos:   TEMREPOS (PCPRODUT; tempo de reposição em dias?) ou QTMINSUGCOMPRA
-- C4 ICMS:    CHAVENATURAL (PCPRODFILIAL, o "TipoImposto" da 9815)
-- C5 PV/MC:   PVENDA da PCTABPR na região 83 (a "Aba 1" fixa do tracer) e na região do vínculo;
--             MC = (1 − CUSTOFIN ÷ PV) × 100, como no tracer
-- C6 Pz Pgto: DESCRICAO do plano (PCPARCELASC pelo F.CODPARCELA) e os prazos do fornecedor
--
-- RESULTADOS (15/12/2026, Gabriel):
--   C1 P:      = QTPEDIDA (66632 F27 852; 66635 F24 510 — iguais ao print). QTPENDENTE deu 6: não é.
--   C2 Tr:     QTTRANSITO e QTTRANSF zerados nos dois: não decide. Usar QTTRANSITO; conferir na Task 7
--              num produto com valor.
--   C3 Repos   = TEMREPOS (7 e 21).
--   C4 ICMS    = PCPRODFILIAL.CHAVENATURAL ("ST").
--   C5 PV/MC   = TPR.PVENDA1 da região do vínculo (TABPRPVENDA1 do tracer) e Margem_de_Custo =
--              (1 − CUSTOFIN ÷ PVENDA1) × 100, arredondada em 3. Nem o PVENDA da 83 (nulo) nem o PVENDA do
--              vínculo (30,398) dão 33,98; a MC do print fecha com PV 33,98 nas 4 filiais (F7 19,634 → 42,22;
--              F24 21,857 → 35,67; F27 22,374 → 34,15; F34 custo 0 → 100,0). Conferir o PVENDA1 na Task 2.
--   C6 Pz Pgto = PCPARCELASC.DESCRICAO pelo F.CODPARCELA ("007", plano 5).
--   Cabeçalho: REPRES "JOSE EUCLIDES", TELREP "(31)98478-3609", TELFAB "(11)3783-7000" — iguais ao print.
-- ============================================================================

-- 1  (por produto e filial)
SELECT JSON_ARRAYAGG(
         JSON_OBJECT(
           'prod' VALUE e.codprod, 'fil' VALUE e.codfilial,
           'qtpedida' VALUE NVL(e.qtpedida, 0), 'qtpendente' VALUE NVL(e.qtpendente, 0),
           'qttransito' VALUE NVL(e.qttransito, 0), 'qttransf' VALUE NVL(e.qttransf, 0),
           'temrepos' VALUE pr.temrepos, 'qtminsug' VALUE pr.qtminsugcompra,
           'chavenatural' VALUE pf.chavenatural,
           'custofin' VALUE NVL(e.custofin, 0),
           'pv_reg83' VALUE (SELECT MAX(t.pvenda) FROM pctabpr t WHERE t.codprod = e.codprod AND t.numregiao = 83),
           'pv_vinculo' VALUE (SELECT MAX(t.pvenda) FROM pctabpr t, tab_reg_pr_filial r
                                WHERE t.codprod = e.codprod AND t.numregiao = r.numregiao
                                  AND r.codfilial = e.codfilial AND r.matricula = 5476),
           'reg_vinculo' VALUE (SELECT MAX(r.numregiao) FROM tab_reg_pr_filial r
                                 WHERE r.codfilial = e.codfilial AND r.matricula = 5476)
           RETURNING VARCHAR2(1000))
         ORDER BY e.codprod, TO_NUMBER(e.codfilial)
         RETURNING VARCHAR2(4000)) AS bloco1
  FROM pcest e, pcprodut pr, pcprodfilial pf
 WHERE e.codprod = pr.codprod
   AND pf.codprod (+) = e.codprod
   AND pf.codfilial (+) = e.codfilial
   AND e.codprod IN (66632, 66635)
   AND e.codfilial IN ('7', '24', '27', '34');

-- 2  (o cabeçalho do fornecedor)
SELECT JSON_OBJECT(
         'repres' VALUE f.repres, 'telrep' VALUE f.telrep, 'telfab' VALUE f.telfab,
         'codparcela' VALUE f.codparcela, 'desc_parcela' VALUE par.descricao,
         'prazo1' VALUE f.prazo1, 'prazoentrega' VALUE f.prazoentrega
         RETURNING VARCHAR2(1000)) AS bloco2
  FROM pcfornec f, pcparcelasc par
 WHERE f.codparcela = par.codparcela (+)
   AND f.codfornec = 234;
