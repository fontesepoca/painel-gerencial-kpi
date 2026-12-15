-- ============================================================================
-- sp46 — A BASE DE HOMOLOGAÇÃO tem o que a API precisa? (09/12/2026)
--
-- Por quê: a sp42 rodada como EPCTI na homologação deu FALTA SINONIMO em cinco nomes
-- que na produção resolvem: TAB_WEB_PREFERENCIA_TELA, PCEXPISCOFINSITEM,
-- PCFORNECFILIAL, PCTRIBUTACAO e PCTRIBUTACAO_FILTRO_NCM. A homologação é uma cópia
-- mais antiga: pode faltar o sinônimo (criado depois na produção, como a sp43) ou a
-- própria tabela (as da Reforma e a de preferências são recentes).
--
-- RODE COMO EPCTI, NA HOMOLOGAÇÃO. Blocos 0 e 1 só leem. Sem SET e sem DECLARE: o
-- bloco 1 é um SELECT por tabela — rode como script (F5), e cada um mostra o próprio
-- erro sem parar os outros. O bloco 2 é DDL, comentado: só o Gabriel decide rodar.
-- ============================================================================


-- ── 0. ONDE ESTÃO OS OBJETOS (qualquer dono que o EPCTI enxergue) ───────────
-- Sem linha para um nome: ou não existe nesta base, ou o EPCTI não tem permissão
-- nem para vê-lo — aí a pergunta vai ao DBA (DBA_OBJECTS).
SELECT owner, object_name, object_type, status
  FROM all_objects
 WHERE object_name IN ('TAB_WEB_PREFERENCIA_TELA', 'PCEXPISCOFINSITEM', 'PCFORNECFILIAL',
                       'PCTRIBUTACAO', 'PCTRIBUTACAO_FILTRO_NCM',
                       -- a pré-compra, para já saber
                       'TAB_PRE_PEDIDO_CAB', 'TAB_PRE_PEDIDO_ITEM', 'STP_VALIDA_CAB_PEDIDO_COMPRA',
                       'PCSUGESTAOCOMPRAC', 'PCSUGESTAOCOMPRAI')
   AND object_type NOT IN ('TABLE PARTITION', 'TABLE SUBPARTITION')
 ORDER BY object_name, owner;

-- 0b. As permissões do EPCTI nesses objetos (direto ou por papel).
SELECT table_schema AS dono, table_name AS objeto, privilege
  FROM all_tab_privs
 WHERE grantee IN (USER, 'PUBLIC')
   AND table_name IN ('TAB_WEB_PREFERENCIA_TELA', 'PCEXPISCOFINSITEM', 'PCFORNECFILIAL',
                      'PCTRIBUTACAO', 'PCTRIBUTACAO_FILTRO_NCM',
                      'PCSUGESTAOCOMPRAC', 'PCSUGESTAOCOMPRAI')
UNION
SELECT owner, table_name, privilege
  FROM role_tab_privs
 WHERE table_name IN ('TAB_WEB_PREFERENCIA_TELA', 'PCEXPISCOFINSITEM', 'PCFORNECFILIAL',
                      'PCTRIBUTACAO', 'PCTRIBUTACAO_FILTRO_NCM',
                      'PCSUGESTAOCOMPRAC', 'PCSUGESTAOCOMPRAI')
 ORDER BY 2, 1, 3;


-- ── 1. O TESTE DE LEITURA, UM SELECT POR TABELA (rode como script, F5) ──────
-- WHERE 1 = 0 não traz linha: COUNT = 0 é SUCESSO. Falha = ORA-00942.
SELECT 'TAB_WEB_PREFERENCIA_TELA' AS tabela, COUNT(*) AS zero FROM TAB_WEB_PREFERENCIA_TELA WHERE 1 = 0;
SELECT 'PCEXPISCOFINSITEM'        AS tabela, COUNT(*) AS zero FROM PCEXPISCOFINSITEM        WHERE 1 = 0;
SELECT 'PCFORNECFILIAL'           AS tabela, COUNT(*) AS zero FROM PCFORNECFILIAL           WHERE 1 = 0;
SELECT 'PCTRIBUTACAO'             AS tabela, COUNT(*) AS zero FROM PCTRIBUTACAO             WHERE 1 = 0;
SELECT 'PCTRIBUTACAO_FILTRO_NCM'  AS tabela, COUNT(*) AS zero FROM PCTRIBUTACAO_FILTRO_NCM  WHERE 1 = 0;
SELECT 'TAB_PRE_PEDIDO_CAB'       AS tabela, COUNT(*) AS zero FROM TAB_PRE_PEDIDO_CAB       WHERE 1 = 0;
SELECT 'TAB_PRE_PEDIDO_ITEM'      AS tabela, COUNT(*) AS zero FROM TAB_PRE_PEDIDO_ITEM      WHERE 1 = 0;
SELECT 'PCSUGESTAOCOMPRAC'        AS tabela, COUNT(*) AS zero FROM PCSUGESTAOCOMPRAC        WHERE 1 = 0;
SELECT 'PCSUGESTAOCOMPRAI'        AS tabela, COUNT(*) AS zero FROM PCSUGESTAOCOMPRAI        WHERE 1 = 0;


-- ── 2. CRIAR OS SINÔNIMOS QUE FALTAM (DDL — COMENTADO, SÓ O GABRIEL RODA) ───
-- Só para o nome que o bloco 0 mostrou existir no EPOCA. Cria um sinônimo PRIVADO no
-- EPCTI, como a sp43 fez na produção. Não cria tabela nem mexe em dado. Se a tabela
-- não existe nesta base, sinônimo não resolve: a decisão é outra.
--
-- create synonym "PCEXPISCOFINSITEM"       for "EPOCA"."PCEXPISCOFINSITEM";
-- create synonym "PCFORNECFILIAL"          for "EPOCA"."PCFORNECFILIAL";
-- create synonym "PCTRIBUTACAO"            for "EPOCA"."PCTRIBUTACAO";
-- create synonym "PCTRIBUTACAO_FILTRO_NCM" for "EPOCA"."PCTRIBUTACAO_FILTRO_NCM";


-- ── 3. AS DUAS DA REFORMA: EXISTEM, MAS SEM GRANT (09/12/2026) ──────────────
-- Resultado: SELECT em EPOCA.PCTRIBUTACAO e EPOCA.PCTRIBUTACAO_FILTRO_NCM deu
-- ORA-01031 (privilégios insuficientes) — a tabela existe; o ALL_OBJECTS do bloco 0
-- não a mostra porque o EPCTI não tem permissão nenhuma nela. A TAB_WEB_PREFERENCIA_TELA
-- não existe nesta base (preferências desligadas no Development.json).
--
-- GRANT — COMENTADO. Só SELECT (leitura), o mesmo que a produção já tem. Roda quem
-- pode conceder: o dono (EPOCA) ou o DBA. NÃO rodar como EPCTI (não tem poder para isso).
--
-- grant select on "EPOCA"."PCTRIBUTACAO"            to EPCTI;
-- grant select on "EPOCA"."PCTRIBUTACAO_FILTRO_NCM" to EPCTI;
--
-- Depois do grant, como EPCTI, os dois sinônimos do bloco 2 e a conferência:
-- SELECT COUNT(*) FROM PCTRIBUTACAO            WHERE 1 = 0;
-- SELECT COUNT(*) FROM PCTRIBUTACAO_FILTRO_NCM WHERE 1 = 0;
