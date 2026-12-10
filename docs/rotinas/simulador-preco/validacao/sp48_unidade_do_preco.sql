-- ============================================================================
-- sp48 — Em que UNIDADE a 9815 grava preço e quantidade no pré-pedido? (09/12/2026)
--
-- Por quê: produto 43438, filial 7 (CERA LIQ BRILHO FACIL 12X750ML). O pré-pedido 44259
-- gravou PRCOMPRA 17,363440; o simulador, na homologação, mostra custo de compra 126,7783
-- (PCEST.VLULTPCOMPRA). O 66632 batia (22,3738 nos dois). Hipóteses: a 9815 grava por
-- UNIDADE e o simulador mostra por CAIXA (ou o contrário); ou o preço mudou desde o
-- pré-pedido. A conta não fecha em 12 (126,78 / 17,36 = 7,3), então falta dado.
--
-- Só SELECT. Rodar como EPCTI na HOMOLOGAÇÃO. Tudo com NVL.
-- ============================================================================


-- ── 1. O PRODUTO: unidade, embalagem, quantos por caixa ─────────────────────
SELECT TO_CHAR(codprod) AS codprod, descricao,
       NVL(unidade, '-') AS unidade, NVL(embalagem, '-') AS embalagem,
       NVL(TO_CHAR(qtunit), '-') AS qtunit,
       NVL(unidademaster, '-') AS unidademaster, NVL(TO_CHAR(qtunitcx), '-') AS qtunitcx
  FROM pcprodut
 WHERE codprod IN (43438, 66632, 604, 35728);


-- ── 2. O CUSTO QUE O SIMULADOR LÊ (PCEST da filial) ─────────────────────────
SELECT TO_CHAR(codprod) AS codprod, codfilial,
       NVL(TO_CHAR(vlultpcompra), '-')     AS vlultpcompra,
       NVL(TO_CHAR(dtultent, 'DD/MM/YYYY'), '-') AS dtultent
  FROM pcest
 WHERE (codprod = 43438 AND codfilial = '7')
    OR (codprod = 66632 AND codfilial = '7')
    OR (codprod = 604   AND codfilial = '27')
    OR (codprod = 35728 AND codfilial = '7');


-- ── 3. O QUE A 9815 GRAVOU (quantidade e preço) E QUANDO ────────────────────
SELECT TO_CHAR(i.codprepedido) AS pre, TO_CHAR(i.codprod) AS codprod, i.codfilial,
       NVL(TO_CHAR(c.dtlanc, 'DD/MM/YYYY'), '-') AS dtlanc,
       TO_CHAR(i.qtpedida) AS qtpedida, TO_CHAR(i.prcompra) AS prcompra,
       NVL(TO_CHAR(i.vlst), '-') AS vlst, NVL(TO_CHAR(i.vlipi), '-') AS vlipi
  FROM tab_pre_pedido_item i
  JOIN tab_pre_pedido_cab c ON c.codprepedido = i.codprepedido
 WHERE (i.codprepedido = 44259 AND i.codprod = 43438)
    OR (i.codprepedido = 44254 AND i.codprod = 604)
    OR (i.codprepedido = 44248 AND i.codprod = 35728)
    OR (i.codprepedido = 44263 AND i.codprod = 66632);


-- ── 4. COMO A 9815 CALCULA O VLST (09/12/2026) ──────────────────────────────
-- O simulador mostra para o 66632 F7 ST = 3,5810 (vem da PCTABPR.VLST, o ST da tabela de
-- preço de VENDA). A 9815 gravou 3,404. E 3,404 fecha com o ST de ENTRADA, pelas colunas
-- que o próprio item guarda (66632: custo 22,37384, IVA 51,19, alíquotas 18 e 12):
--   22,37384 × (1 + 51,19/100) × 18/100 − 22,37384 × 12/100 = 3,40400
-- Hipótese: VLST = C × (1 + PERCIVA/100) × PERCALIQINT/100 − C × PERCALIQEXT/100.
-- Falta saber se C é o custo SEM IPI (PRCOMPRA − VLIPI) ou COM IPI (PRCOMPRA − VLST).
-- Conta quantos itens com ST fecham em cada versão (diferença < 1 centavo).
-- Pode rodar em produção (só lê) — tem muito mais casos.
SELECT COUNT(*) AS itens_com_st,
       SUM(CASE WHEN ABS(vlst - ((prcompra - vlst - NVL(vlipi,0)) * (1 + NVL(perciva,0)/100) * NVL(percaliqint,0)/100
                                 - (prcompra - vlst - NVL(vlipi,0)) * NVL(percaliqext,0)/100)) < 0.01
                THEN 1 ELSE 0 END) AS base_sem_ipi_sem_st,
       SUM(CASE WHEN ABS(vlst - ((prcompra - vlst) * (1 + NVL(perciva,0)/100) * NVL(percaliqint,0)/100
                                 - (prcompra - vlst - NVL(vlipi,0)) * NVL(percaliqext,0)/100)) < 0.01
                THEN 1 ELSE 0 END) AS base_com_ipi_sem_st,
       SUM(CASE WHEN ABS(vlst - ((prcompra - NVL(vlipi,0)) * (1 + NVL(perciva,0)/100) * NVL(percaliqint,0)/100
                                 - (prcompra - NVL(vlipi,0)) * NVL(percaliqext,0)/100)) < 0.01
                THEN 1 ELSE 0 END) AS base_custo_com_st
  FROM tab_pre_pedido_item
 WHERE codprepedido > 40000
   AND NVL(vlst, 0) > 0
   AND NVL(tipocalcst, 'N') = 'N';

-- 4b. De onde vêm IVA e alíquotas: a PCTABTRIBENT do produto, pela UF do fornecedor
--     (origem) e da filial (destino) — a mesma ligação que a consulta do simulador usa.
--     Compare com o que o item 44263 / 66632 / F7 guardou (IVA 51,19 · int 18 · ext 12).
-- JSON_OBJECT(*) devolve a linha inteira como texto, com null escrito "null" (o SQL
-- Developer não copia null); DBMS_LOB.SUBSTR tira o texto do CLOB.
SELECT DBMS_LOB.SUBSTR(JSON_OBJECT(te.* RETURNING CLOB), 4000, 1)    AS parte1,
       DBMS_LOB.SUBSTR(JSON_OBJECT(te.* RETURNING CLOB), 4000, 4001) AS parte2
  FROM pctabtribent te
  JOIN pcprodut p  ON p.codprod  = te.codprod
  JOIN pcfornec f  ON f.codfornec = p.codfornec
  JOIN pcfilial fil ON fil.codigo = '7'
 WHERE te.codprod   = 66632
   AND te.uforigem  = f.estado
   AND te.ufdestino = fil.uf;


-- ── 5. DE ONDE A 9815 TIROU O IVA 51,19 / 18 / 12 DO 66632? (09/12/2026) ─────
-- O bloco 4b mostrou a PCTABTRIBENT SP→MG do 66632 com IVA, alíquotas e PERCST ZERADOS,
-- mas o item 44263 gravou IVA 51,19 · int 18 · ext 12. Rodar na HOMOLOGAÇÃO (o 44263 só
-- existe lá). Só SELECT.

-- 5a. Estado do fornecedor do pré-pedido (234, pela sugestão 42643) e do fornecedor
--     principal do produto — a 9815 pode ligar pelo primeiro, o simulador liga pelo segundo.
SELECT 'pre-pedido' AS origem, TO_CHAR(f.codfornec) AS codfornec, NVL(f.estado, '-') AS uf
  FROM pcfornec f WHERE f.codfornec = 234
UNION ALL
SELECT 'produto', TO_CHAR(f.codfornec), NVL(f.estado, '-')
  FROM pcprodut p JOIN pcfornec f ON f.codfornec = p.codfornec
 WHERE p.codprod = 66632
UNION ALL
SELECT 'filial 7', '-', NVL(fil.uf, '-')
  FROM pcfilial fil WHERE fil.codigo = '7';

-- 5b. Todas as linhas da PCTABTRIBENT do 66632, em qualquer UF.
SELECT uforigem, ufdestino,
       TO_CHAR(NVL(perciva, 0))     AS perciva,
       TO_CHAR(NVL(percaliqint, 0)) AS percaliqint,
       TO_CHAR(NVL(percaliqext, 0)) AS percaliqext,
       TO_CHAR(NVL(percst, 0))      AS percst,
       NVL(tipocalcst, '-')         AS tipocalcst,
       NVL(sittribut, '-')          AS sittribut
  FROM pctabtribent
 WHERE codprod = 66632
 ORDER BY uforigem, ufdestino;


-- ── 6. O IVA 51,19 VEM DA TRIBUTAÇÃO DE SAÍDA? (09/12/2026) ─────────────────
-- O bloco 5b não tem 51,19 em nenhuma UF da PCTABTRIBENT do 66632. Suspeita: a 9815 lê a
-- figura de SAÍDA (PCTRIBUT, pela PCTABPR.CODST da região), que tem IVA e alíquotas.
-- HOMOLOGAÇÃO. Só SELECT. JSON_OBJECT para não depender do nome das colunas (null = "null").
SELECT TO_CHAR(tp.numregiao) AS numregiao,
       TO_CHAR(NVL(tp.codst, 0)) AS codst,
       TO_CHAR(NVL(tp.vlst, 0))  AS vlst_tabpr,
       DBMS_LOB.SUBSTR(JSON_OBJECT(tr.* RETURNING CLOB), 4000, 1) AS pctribut
  FROM pctabpr tp
  LEFT JOIN pctribut tr ON tr.codst = tp.codst
 WHERE tp.codprod = 66632
 ORDER BY tp.numregiao;


-- ── 7. JÁ EXISTE UMA COLUNA DE ST DE ENTRADA? (10/12/2026) ──────────────────
-- Gabriel: "o ST de entrada creio que já é uma coluna atual do banco". HOMOLOGAÇÃO. Só SELECT.

-- 7a. Colunas com "ST" no nome nas tabelas que o simulador já lê.
SELECT table_name, column_name, data_type
  FROM all_tab_columns
 WHERE owner = 'EPOCA'
   AND table_name IN ('PCEST', 'PCPRODFILIAL', 'PCTABPR', 'PCPRODUT', 'PCTABTRIBENT')
   AND (column_name LIKE '%ST%' AND column_name NOT LIKE '%CUST%' AND column_name NOT LIKE '%EST%'
        OR column_name LIKE '%SUBST%' OR column_name LIKE '%ESTENT%')
 ORDER BY table_name, column_name;

-- 7b. A linha do PCEST do 66632 na filial 7 inteira, para achar o 3,404 (ou parecido).
SELECT DBMS_LOB.SUBSTR(JSON_OBJECT(e.* RETURNING CLOB), 4000, 1)    AS parte1,
       DBMS_LOB.SUBSTR(JSON_OBJECT(e.* RETURNING CLOB), 4000, 4001) AS parte2
  FROM pcest e
 WHERE e.codprod = 66632
   AND e.codfilial = '7';


-- ── 8. ST DA ÚLTIMA ENTRADA NO PCEST × FIGURA DA REGIÃO (10/12/2026) ────────
-- O gestor validou: PCEST.IVAULTENT, ALIQICMS1ULTENT, ALIQICMS2ULTENT e VLSTULTENT (65120, F25),
-- com %ST = (1 + IVA) × int − ext e ST = VLULTPCOMPRA × %ST (4,420719 × 27,68% = 1,223655).
-- Compara com a figura de saída da região (PCTABPR.CODST → PCTRIBUT), que a 9815 gravou no 44263.
-- HOMOLOGAÇÃO. Só SELECT.
SELECT TO_CHAR(e.codprod) AS codprod, TO_CHAR(e.codfilial) AS filial,
       TO_CHAR(NVL(e.vlultpcompra, 0))    AS vlultpcompra,
       TO_CHAR(NVL(e.ivaultent, 0))       AS ivaultent,
       TO_CHAR(NVL(e.aliqicms1ultent, 0)) AS aliqint_ultent,
       TO_CHAR(NVL(e.aliqicms2ultent, 0)) AS aliqext_ultent,
       TO_CHAR(NVL(e.vlstultent, 0))      AS vlstultent,
       TO_CHAR(ROUND(NVL(e.vlultpcompra,0) * ((1 + NVL(e.ivaultent,0)/100) * NVL(e.aliqicms1ultent,0)/100
                                             - NVL(e.aliqicms2ultent,0)/100), 6)) AS st_pela_formula,
       NVL(TO_CHAR(e.dtultent, 'DD/MM/YYYY'), '-') AS dtultent
  FROM pcest e
 WHERE (e.codprod = 66632 AND e.codfilial = '7')
    OR (e.codprod = 65120 AND e.codfilial = '25')
    OR (e.codprod = 35728 AND e.codfilial = '7');

-- 8b. Em quantos produtos o VLSTULTENT fecha com a fórmula sobre o VLULTPCOMPRA (dif. < 1 centavo)?
SELECT COUNT(*) AS com_st,
       SUM(CASE WHEN ABS(vlstultent - vlultpcompra * ((1 + NVL(ivaultent,0)/100) * NVL(aliqicms1ultent,0)/100
                                                     - NVL(aliqicms2ultent,0)/100)) < 0.01
                THEN 1 ELSE 0 END) AS fecha_sobre_vlultpcompra
  FROM pcest
 WHERE NVL(vlstultent, 0) > 0
   AND NVL(vlultpcompra, 0) > 0;
