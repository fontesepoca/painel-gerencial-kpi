-- ============================================================================
-- sp90 — recriar a TAB_PRE_PEDIDO_PRAZO na HOMOLOGAÇÃO NOVA (21/12/2026)
--
-- A homologação passa a apontar para uma base nova. A TAB_PRE_PEDIDO_PRAZO (o plano de pagamento
-- por filial do pré-pedido) só existia na homologação antiga, criada em 16/12/2026 pela sp69:
-- na base nova ela não vem. Este script é a sp69 (blocos 1, 2 e 4) num arquivo só, para a base nova.
--
-- QUEM RODA O QUÊ — todos como EPCTI (o usuário da API e dono das tabelas), na HOMOLOGAÇÃO NOVA:
--   bloco 1 — só lê: confirma a base e diz o que já existe nela. Cole o resultado de volta.
--   bloco 2 — DDL: cria a tabela. Só depois que o bloco 1 conferir (ver "Esperado" no bloco 1).
--   bloco 3 — só lê: confere a tabela criada. Cole o resultado de volta.
-- CONFIRA NA BARRA DE CONEXÃO QUE ESTÁ NA HOMOLOGAÇÃO NOVA antes de cada bloco. Nunca na produção.
--
-- Nenhuma tabela PC* é tocada. O DDL cria uma tabela nova da Época, no schema EPCTI.
--
-- RESULTADOS:
--   Bloco 1, 1ª vez (21/12/2026): rodado por engano na PRODUÇÃO (base EPOCAP, serviço sem "_HML"). Só
--     leitura, nada mudou. Lá a PRAZO não existe (= 0), como esperado: a produção ainda precisa dela.
--   Bloco 1 na homologação nova (21/12/2026, como EPCTI; serviço EPOCAP_HML): CAB, ITEM e STP = 1;
--     PRAZO = 1 (o Gabriel já tinha criado); TAB_WEB_PREFERENCIA_TELA = 0 → recriar com a sp47.
--     Tipos iguais aos de 16/12: CODPREPEDIDO NUMBER(12) N, CODPLPAG NUMBER(4) Y, CODFILIAL VARCHAR2(3) Y.
--   ATENÇÃO: a produção e a homologação têm o MESMO nome de base (EPOCAP). Quem diz qual é qual é o
--     serviço: a homologação termina em _HML.
--   Bloco 2: rodado pelo Gabriel em 21/12/2026 na homologação nova (sem querer, junto com o bloco 1; era o próximo passo).
--   Bloco 3 (21/12/2026, como EPCTI) — CONFERE: CODPREPEDIDO NUMBER(12), CODFILIAL VARCHAR2(3), CODPLPAG NUMBER(4),
--     as três N; PK_TAB_PRE_PEDIDO_PRAZO (CODPREPEDIDO, CODFILIAL); privilégios vazios (EPCTI é o dono).
--     O bloco 3 não mostra o serviço: o Gabriel informou que rodou na homologação (_HML).
--   Produção: a tabela NÃO foi criada lá (o Gabriel confirmou, 21/12/2026). Continua faltando antes do deploy.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. Onde estou e o que já existe na base nova. Só SELECT.
--    Esperado:
--      - usuario = EPCTI; servico terminando em _HML (a base se chama EPOCAP nas duas: o serviço é que diz);
--      - existem: TAB_PRE_PEDIDO_CAB, TAB_PRE_PEDIDO_ITEM e STP_VALIDA_CAB_PEDIDO_COMPRA = 1;
--        TAB_PRE_PEDIDO_PRAZO = 0 (se já for 1, NÃO rode o bloco 2: pule para o bloco 3);
--      - TAB_WEB_PREFERENCIA_TELA = 1 se a base for cópia da produção depois de 25/11/2026.
--        Se vier 0, as preferências de tela também precisam ser recriadas (sp47);
--      - tipos iguais aos de 16/12: CODPREPEDIDO NUMBER(12), CODPLPAG NUMBER(4), CODFILIAL VARCHAR2(3).
--        Se algum mudou, pare e cole o resultado: o bloco 2 copia esses tipos.
-- ----------------------------------------------------------------------------
SELECT JSON_OBJECT(
         'usuario' VALUE USER,
         'base'    VALUE SYS_CONTEXT('USERENV', 'DB_NAME'),
         'servico' VALUE SYS_CONTEXT('USERENV', 'SERVICE_NAME'),
         'existem' VALUE JSON_OBJECT(
           'TAB_PRE_PEDIDO_CAB' VALUE (SELECT COUNT(*) FROM all_objects WHERE owner = 'EPCTI' AND object_name = 'TAB_PRE_PEDIDO_CAB'),
           'TAB_PRE_PEDIDO_ITEM' VALUE (SELECT COUNT(*) FROM all_objects WHERE owner = 'EPCTI' AND object_name = 'TAB_PRE_PEDIDO_ITEM'),
           'TAB_PRE_PEDIDO_PRAZO' VALUE (SELECT COUNT(*) FROM all_objects WHERE owner = 'EPCTI' AND object_name = 'TAB_PRE_PEDIDO_PRAZO'),
           'STP_VALIDA_CAB_PEDIDO_COMPRA' VALUE (SELECT COUNT(*) FROM all_objects WHERE owner = 'EPCTI' AND object_name = 'STP_VALIDA_CAB_PEDIDO_COMPRA'),
           'TAB_WEB_PREFERENCIA_TELA' VALUE (SELECT COUNT(*) FROM all_objects WHERE owner = 'EPCTI' AND object_name = 'TAB_WEB_PREFERENCIA_TELA')),
         'tipos' VALUE (SELECT JSON_ARRAYAGG(
                                  JSON_OBJECT('tabela' VALUE table_name, 'coluna' VALUE column_name,
                                              'tipo' VALUE data_type, 'tamanho' VALUE char_length,
                                              'precisao' VALUE data_precision, 'escala' VALUE data_scale,
                                              'nulo' VALUE nullable NULL ON NULL)
                                  ORDER BY table_name, column_name RETURNING VARCHAR2(2000))
                          FROM all_tab_columns
                         WHERE owner = 'EPCTI'
                           AND (   (table_name = 'TAB_PRE_PEDIDO_CAB'  AND column_name IN ('CODPREPEDIDO', 'CODPLPAG'))
                                OR (table_name = 'TAB_PRE_PEDIDO_ITEM' AND column_name = 'CODFILIAL')))
         NULL ON NULL RETURNING VARCHAR2(4000)) AS bloco1
  FROM dual;


-- ----------------------------------------------------------------------------
-- 2. CRIA A TABELA — igual à da homologação antiga (sp69, bloco 4 de 16/12/2026).
--    Só depois do bloco 1 conferir. DDL não tem ROLLBACK: rode uma vez só.
--    Sem GRANT: a API conecta como EPCTI, o dono.
-- ----------------------------------------------------------------------------
CREATE TABLE EPCTI.TAB_PRE_PEDIDO_PRAZO (
  CODPREPEDIDO  NUMBER(12)    NOT NULL,
  CODFILIAL     VARCHAR2(3)   NOT NULL,
  CODPLPAG      NUMBER(4)     NOT NULL,
  CONSTRAINT PK_TAB_PRE_PEDIDO_PRAZO PRIMARY KEY (CODPREPEDIDO, CODFILIAL)
);

COMMENT ON TABLE  EPCTI.TAB_PRE_PEDIDO_PRAZO           IS 'Plano de pagamento por filial do pré-pedido (Simulador web). O CODPLPAG do cabeçalho guarda o da menor filial.';
COMMENT ON COLUMN EPCTI.TAB_PRE_PEDIDO_PRAZO.CODPLPAG  IS 'Plano da PCPARCELASC escolhido para a filial.';


-- ----------------------------------------------------------------------------
-- 3. Confere a tabela criada. Só SELECT.
--    Esperado: as 3 colunas com nulo = N (CODPREPEDIDO NUMBER 12, CODFILIAL VARCHAR2 3, CODPLPAG NUMBER 4);
--    a chave PK_TAB_PRE_PEDIDO_PRAZO com CODPREPEDIDO e CODFILIAL, nessa ordem; privilegios vazio
--    (a API conecta como EPCTI, o dono); usuario_desta_sessao = EPCTI.
-- ----------------------------------------------------------------------------
SELECT JSON_OBJECT(
         'colunas' VALUE (SELECT JSON_ARRAYAGG(JSON_OBJECT('coluna' VALUE column_name, 'tipo' VALUE data_type,
                                                         'tamanho' VALUE char_length, 'precisao' VALUE data_precision,
                                                         'nulo' VALUE nullable NULL ON NULL)
                                             ORDER BY column_id RETURNING VARCHAR2(1000))
                              FROM all_tab_columns
                             WHERE owner = 'EPCTI' AND table_name = 'TAB_PRE_PEDIDO_PRAZO'),
         'chave' VALUE (SELECT JSON_ARRAYAGG(JSON_OBJECT('constraint' VALUE cc.constraint_name, 'coluna' VALUE cc.column_name)
                                           ORDER BY cc.position RETURNING VARCHAR2(1000))
                            FROM all_constraints c, all_cons_columns cc
                           WHERE c.owner = 'EPCTI' AND c.table_name = 'TAB_PRE_PEDIDO_PRAZO' AND c.constraint_type = 'P'
                             AND cc.owner = c.owner AND cc.constraint_name = c.constraint_name),
         'privilegios' VALUE (SELECT JSON_ARRAYAGG(JSON_OBJECT('quem' VALUE grantee, 'privilegio' VALUE privilege)
                                                 ORDER BY grantee, privilege RETURNING VARCHAR2(1000))
                                  FROM all_tab_privs
                                 WHERE table_schema = 'EPCTI' AND table_name = 'TAB_PRE_PEDIDO_PRAZO'),
         'usuario_desta_sessao' VALUE USER
         NULL ON NULL RETURNING VARCHAR2(4000)) AS bloco3
  FROM dual;
