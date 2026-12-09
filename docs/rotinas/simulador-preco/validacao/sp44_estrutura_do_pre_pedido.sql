-- ============================================================================
-- sp44 — a ESTRUTURA do pré-pedido da 9815, antes de a web gravar nele
--
-- RODE CONECTADO COMO EPCTI (o usuário da API, dono das TAB_PRE_PEDIDO_*).
-- Só lê o dicionário e conta linhas. Nenhum INSERT, UPDATE, DELETE ou DDL.
--
-- Por que: o tracer da aba Pré-Compra da 9815 (08/12/2026, Tracer_precompra_R9815.txt,
-- fora do repositório) mostrou que "Gravar pré-pedido" grava na TAB_PRE_PEDIDO_CAB e na
-- TAB_PRE_PEDIDO_ITEM, numerando por max+1, e chama a STP_VALIDA_CAB_PEDIDO_COMPRA. A spec da
-- gravação pela web precisa de: colunas (tipo, tamanho, obrigatória), chaves, triggers, o que
-- a procedure faz e o que cada letra de POSICAO quer dizer.
--
-- Rode bloco a bloco (cada SELECT é independente) e cole o resultado de cada um.
-- Coluna que pode vir nula sai com NVL(..., '-'): o SQL Developer não copia o nulo para a
-- área de transferência, e a coluna "andaria" para a esquerda no texto colado.
-- ============================================================================


-- ── 1. AS COLUNAS ───────────────────────────────────────────────────────────
SELECT table_name, column_id, column_name, data_type, data_length,
       data_precision, data_scale, nullable, data_default
  FROM user_tab_columns
 WHERE table_name IN ('TAB_PRE_PEDIDO_CAB', 'TAB_PRE_PEDIDO_ITEM')
 ORDER BY table_name, column_id;


-- ── 2. AS CHAVES (PK, FK, UNIQUE, CHECK) ────────────────────────────────────
-- constraint_type: P = chave primária, R = estrangeira, U = única, C = check.
SELECT c.table_name, c.constraint_name, c.constraint_type,
       NVL(cc.column_name, '-')              AS column_name,
       NVL(TO_CHAR(cc.position), '-')        AS position,
       NVL(c.r_constraint_name, '-')         AS r_constraint_name,
       NVL(c.search_condition_vc, '-')       AS search_condition,
       c.status
  FROM user_constraints c
  LEFT JOIN user_cons_columns cc ON cc.constraint_name = c.constraint_name
 WHERE c.table_name IN ('TAB_PRE_PEDIDO_CAB', 'TAB_PRE_PEDIDO_ITEM')
 ORDER BY c.table_name, c.constraint_type, c.constraint_name, cc.position;


-- ── 3. OS ÍNDICES ───────────────────────────────────────────────────────────
SELECT i.table_name, i.index_name, i.uniqueness, ic.column_name, ic.column_position
  FROM user_indexes i
  JOIN user_ind_columns ic ON ic.index_name = i.index_name
 WHERE i.table_name IN ('TAB_PRE_PEDIDO_CAB', 'TAB_PRE_PEDIDO_ITEM')
 ORDER BY i.table_name, i.index_name, ic.column_position;


-- ── 4. OS TRIGGERS ──────────────────────────────────────────────────────────
-- Se vier alguma linha, rode também o 4b com o nome dela e cole o corpo.
SELECT NVL(table_name, '-') AS table_name, trigger_name, trigger_type, triggering_event, status
  FROM user_triggers
 WHERE table_name IN ('TAB_PRE_PEDIDO_CAB', 'TAB_PRE_PEDIDO_ITEM');

-- 4b. O corpo de um trigger (troque o nome):
-- SELECT trigger_body FROM user_triggers WHERE trigger_name = 'NOME_DO_TRIGGER';


-- ── 5. A PROCEDURE QUE A 9815 CHAMA DEPOIS DE GRAVAR ─────────────────────────
SELECT line, NVL(RTRIM(text, CHR(10) || CHR(13)), '-') AS text
  FROM user_source
 WHERE name = 'STP_VALIDA_CAB_PEDIDO_COMPRA'
 ORDER BY line;


-- ── 6. SEQUENCE: JÁ EXISTE ALGUMA PARA O PRÉ-PEDIDO? ─────────────────────────
-- A 9815 numera por max+1. Se houver sequence com nome parecido, ela aparece aqui.
SELECT sequence_name, last_number, increment_by, cache_size
  FROM user_sequences
 WHERE sequence_name LIKE '%PRE%PED%' OR sequence_name LIKE '%PREPED%';


-- ── 7. AS SITUAÇÕES (POSICAO) E O TAMANHO ────────────────────────────────────
-- O tracer mostrou D (o "editar" marca o antigo) e C (cancelado). Aqui aparecem todas.
SELECT NVL(posicao, '(nulo)')                              AS posicao,
       COUNT(*)                                             AS qtd,
       NVL(TO_CHAR(MIN(dtlanc), 'DD/MM/YYYY'), '-')         AS primeiro,
       NVL(TO_CHAR(MAX(dtlanc), 'DD/MM/YYYY'), '-')         AS ultimo,
       MIN(codprepedido)                                    AS menor_numero,
       MAX(codprepedido)                                    AS maior_numero
  FROM tab_pre_pedido_cab
 GROUP BY posicao
 ORDER BY posicao;


-- ── 8. QUANTOS ITENS UM PRÉ-PEDIDO COSTUMA TER, E QUANTAS FILIAIS ────────────
SELECT COUNT(*)                                    AS pre_pedidos,
       NVL(TO_CHAR(ROUND(AVG(itens), 1)), '-')     AS itens_media,
       NVL(TO_CHAR(MAX(itens)), '-')               AS itens_max,
       NVL(TO_CHAR(ROUND(AVG(filiais), 1)), '-')   AS filiais_media,
       NVL(TO_CHAR(MAX(filiais)), '-')             AS filiais_max
  FROM (SELECT codprepedido, COUNT(*) AS itens, COUNT(DISTINCT codfilial) AS filiais
          FROM tab_pre_pedido_item
         GROUP BY codprepedido);


-- ── 9. QUEM USA A TABELA, ALÉM DA 9815 ──────────────────────────────────────
-- Views, procedures e packages que citam as duas tabelas (ex.: a exportação para a 220).
SELECT name, type, referenced_name
  FROM user_dependencies
 WHERE referenced_name IN ('TAB_PRE_PEDIDO_CAB', 'TAB_PRE_PEDIDO_ITEM')
 ORDER BY referenced_name, type, name;


-- ── 10. A OUTRA PROCEDURE QUE MEXE NO CABEÇALHO ─────────────────────────────
-- O bloco 9 (08/12/2026) mostrou a PRC_ATUALIZA_VENC_PED_COMPRA citando a
-- TAB_PRE_PEDIDO_CAB. Ela pode mudar a POSICAO de um pré-pedido sozinha (vencimento).
SELECT line, NVL(RTRIM(text, CHR(10) || CHR(13)), '-') AS text
  FROM user_source
 WHERE name = 'PRC_ATUALIZA_VENC_PED_COMPRA'
 ORDER BY line;


-- ── 11. QUEM CHAMA ESSA PROCEDURE (JOB AGENDADO?) ───────────────────────────
-- Dois jeitos de agendar no Oracle: o antigo (DBMS_JOB) e o novo (Scheduler).
-- Nenhuma linha nos dois = ninguém agenda; ela é chamada por alguma rotina.
SELECT TO_CHAR(job) AS job, NVL(what, '-') AS what, NVL(interval, '-') AS intervalo,
       NVL(TO_CHAR(next_date, 'DD/MM/YYYY HH24:MI'), '-') AS proxima, NVL(broken, '-') AS quebrado
  FROM user_jobs
 WHERE UPPER(what) LIKE '%VENC_PED%';

SELECT job_name, NVL(job_action, '-') AS acao, NVL(repeat_interval, '-') AS repeticao,
       NVL(TO_CHAR(enabled), '-') AS ligado, NVL(state, '-') AS estado
  FROM user_scheduler_jobs
 WHERE UPPER(job_action) LIKE '%VENC_PED%';

-- ── 12. CABEÇALHOS SEM ITEM, POR POSIÇÃO ─────────────────────────────────────
-- 44.599 cabeçalhos, mas só 28.867 com itens: de onde vêm os vazios?
SELECT NVL(c.posicao, '-') AS posicao,
       COUNT(*) AS sem_item,
       NVL(TO_CHAR(MIN(c.dtlanc), 'DD/MM/YYYY'), '-') AS primeiro,
       NVL(TO_CHAR(MAX(c.dtlanc), 'DD/MM/YYYY'), '-') AS ultimo
  FROM tab_pre_pedido_cab c
 WHERE NOT EXISTS (SELECT 1 FROM tab_pre_pedido_item i WHERE i.codprepedido = c.codprepedido)
 GROUP BY c.posicao
 ORDER BY c.posicao;
