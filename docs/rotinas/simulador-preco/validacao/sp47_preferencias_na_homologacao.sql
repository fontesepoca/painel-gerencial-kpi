-- ============================================================================
-- sp47 — recriar a TAB_WEB_PREFERENCIA_TELA na HOMOLOGAÇÃO, igual à produção (09/12/2026)
--
-- A homologação é uma cópia anterior a 25/11/2026, quando a tabela nasceu na produção
-- (docs/plataforma/validacao/pr0_tab_web_preferencia_tela.sql). Sem ela, as preferências
-- ficam desligadas no appsettings.Development.json.
--
-- O usuário da API agora é o EPCTI, que é o DONO da tabela: não precisa de grant nem de
-- sinônimo (o pr0 tinha os dois porque o usuário da API era o EDI).
--
-- QUEM RODA O QUÊ:
--   bloco 1 — como EPCTI, na PRODUÇÃO (só lê: copia o DDL de verdade);
--   bloco 2 — como EPCTI, na HOMOLOGAÇÃO (DDL: cria a tabela);
--   bloco 3 — como EPCTI, na HOMOLOGAÇÃO (confere e termina em ROLLBACK).
-- CONFIRA NA BARRA DE CONEXÃO EM QUE BASE ESTÁ antes de cada bloco.
--
-- RODADA 2 — HOMOLOGAÇÃO NOVA (21/12/2026, serviço EPOCAP_HML; a produção também se chama EPOCAP,
-- o serviço é que distingue). Pelo Gabriel, como EPCTI:
--   bloco 1 (produção): o DDL e os comentários iguais aos de 09/12 — nada mudou na produção.
--   2a (homologação nova): TS_DADOS com cota ilimitada. 2b: tabela e comentários criados.
--   bloco 3: {"exibicao":{"confirmados":true},"ordem":{"grupo-contas":["a","b"]}} — CONFERE; ROLLBACK feito.
-- ============================================================================


-- ── 1. NA PRODUÇÃO: O DDL EXATO (só leitura) ────────────────────────────────
-- DBMS_METADATA só DEVOLVE o texto do CREATE; não cria nem altera nada. Compare com o
-- bloco 2: se houver diferença (tamanho, constraint, tablespace), vale o da produção.
SELECT DBMS_METADATA.GET_DDL('TABLE', 'TAB_WEB_PREFERENCIA_TELA') AS ddl FROM DUAL;

SELECT column_name, NVL(comments, '-') AS comentario
  FROM user_col_comments
 WHERE table_name = 'TAB_WEB_PREFERENCIA_TELA'
UNION ALL
SELECT '(tabela)', NVL(comments, '-')
  FROM user_tab_comments
 WHERE table_name = 'TAB_WEB_PREFERENCIA_TELA';


-- ── 2. NA HOMOLOGAÇÃO: CRIAR (DDL) ──────────────────────────────────────────
-- Resultado do bloco 1 na produção (09/12/2026): colunas, PK, check e comentários iguais
-- ao pr0. A diferença é só física: tabela, índice da PK e CLOB no tablespace TS_DADOS, e o
-- CLOB como SECUREFILE com CACHE. O CREATE abaixo copia isso; os STORAGE(...) do GET_DDL
-- são os padrões do Oracle e ficam de fora.

-- 2a. Antes: o TS_DADOS existe aqui e o EPCTI tem cota nele? (só leitura)
--     Sem linha = não existe/sem cota: troque TS_DADOS pelo tablespace padrão do EPCTI
--     (SELECT default_tablespace FROM user_users) e avise.
SELECT tablespace_name,
       CASE WHEN max_bytes = -1 THEN 'ilimitada' ELSE TO_CHAR(max_bytes) END AS cota
  FROM user_ts_quotas
 WHERE tablespace_name = 'TS_DADOS';

-- 2b. A tabela.
CREATE TABLE TAB_WEB_PREFERENCIA_TELA (
  MATRICULA     NUMBER        NOT NULL,
  TELA          VARCHAR2(60)  NOT NULL,
  PREFERENCIAS  CLOB          NOT NULL,
  DTCADASTRO    DATE DEFAULT SYSDATE NOT NULL,
  DTALTERACAO   DATE,

  CONSTRAINT CK_TAB_WEB_PREFERENCIA_JSON CHECK (PREFERENCIAS IS JSON),
  CONSTRAINT PK_TAB_WEB_PREFERENCIA_TELA PRIMARY KEY (MATRICULA, TELA)
    USING INDEX TABLESPACE TS_DADOS
)
TABLESPACE TS_DADOS
LOB (PREFERENCIAS) STORE AS SECUREFILE (TABLESPACE TS_DADOS ENABLE STORAGE IN ROW CACHE);

COMMENT ON TABLE  TAB_WEB_PREFERENCIA_TELA              IS 'Preferencias de exibicao por usuario e tela do painel web';
COMMENT ON COLUMN TAB_WEB_PREFERENCIA_TELA.MATRICULA    IS 'PCEMPR.MATRICULA, vinda do token. Sem FK de proposito';
COMMENT ON COLUMN TAB_WEB_PREFERENCIA_TELA.TELA         IS 'Rota da tela, ex.: dre-gerencial';
COMMENT ON COLUMN TAB_WEB_PREFERENCIA_TELA.PREFERENCIAS IS 'JSON das opcoes. Opcao ausente assume o padrao da tela';


-- ── 3. NA HOMOLOGAÇÃO: CONFERIR (termina em ROLLBACK, nada fica gravado) ────
-- O SELECT tem de trazer as duas seções juntas:
--   {"exibicao":{"confirmados":true},"ordem":{"grupo-contas":["a","b"]}}

INSERT INTO TAB_WEB_PREFERENCIA_TELA (MATRICULA, TELA, PREFERENCIAS)
VALUES (0, 'teste', '{"exibicao":{"confirmados":true}}');

UPDATE TAB_WEB_PREFERENCIA_TELA
   SET PREFERENCIAS = JSON_MERGEPATCH(PREFERENCIAS, '{"ordem":{"grupo-contas":["a","b"]}}' RETURNING CLOB),
       DTALTERACAO  = SYSDATE
 WHERE MATRICULA = 0 AND TELA = 'teste';

SELECT PREFERENCIAS FROM TAB_WEB_PREFERENCIA_TELA WHERE MATRICULA = 0 AND TELA = 'teste';

ROLLBACK;

-- Depois: tirar "Bases": { "Epoca": { "PreferenciasNoBanco": false } } do
-- appsettings.Development.json e reiniciar a API.
