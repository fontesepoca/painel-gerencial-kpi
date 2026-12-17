-- ============================================================================
-- sp69 — prazo de pagamento por filial no pré-pedido (spec 2026-12-16-simulador-prazo-por-filial)
--
-- Cada bloco devolve UMA célula em JSON (embrulhada num JSON_OBJECT, para nunca voltar nula).
-- Bloco 1: o Gabriel roda, como EPCTI, na HOMOLOGAÇÃO. Só SELECT. Cole o resultado de volta.
-- Bloco 2: RASCUNHO para o DBA. NÃO rodar antes de o bloco 1 confirmar os tipos.
-- Bloco 3: o Gabriel roda depois do teste de gravação pela web. Só SELECT.
-- Bloco 4: confere a tabela criada (colunas, chave e quem tem acesso). Só SELECT.
--
-- RESULTADOS:
--   Bloco 1 (homologação, 16/12/2026, como EPCTI): CODPREPEDIDO NUMBER(12,0) não nulo; CODPLPAG NUMBER(4,0)
--     aceita nulo; CODFILIAL (item) VARCHAR2(3) aceita nulo; tabela_nova_ja_existe = 0. Tipos aplicados no bloco 2.
--   Bloco 2: tabela criada pelo Gabriel/DBA em 16/12/2026 (homologação). 
--   Bloco 4 (16/12/2026, como EPCTI, o usuário da API) — CONFERE: CODPREPEDIDO NUMBER(12), CODFILIAL VARCHAR2(3),
--     CODPLPAG NUMBER(4), as três N; PK_TAB_PRE_PEDIDO_PRAZO (CODPREPEDIDO, CODFILIAL); privilégios vazios porque
--     a API conecta como EPCTI, o dono: GRANT não necessário.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. Os tipos das colunas que a tabela nova copia, e se o nome já existe.
--    Esperado: CODFILIAL texto (VARCHAR2 ou CHAR) no item; CODPLPAG e CODPREPEDIDO NUMBER no cabeçalho;
--    tabela_nova_ja_existe = 0.
-- ----------------------------------------------------------------------------
SELECT JSON_OBJECT(
         'colunas' VALUE (SELECT JSON_ARRAYAGG(
                                     JSON_OBJECT('tabela' VALUE table_name, 'coluna' VALUE column_name,
                                                 'tipo' VALUE data_type, 'tamanho' VALUE char_length,
                                                 'bytes' VALUE data_length, 'precisao' VALUE data_precision,
                                                 'escala' VALUE data_scale, 'nulo' VALUE nullable NULL ON NULL)
                                     ORDER BY table_name, column_name RETURNING VARCHAR2(2000))
                              FROM all_tab_columns
                             WHERE owner = 'EPCTI'
                               AND (   (table_name = 'TAB_PRE_PEDIDO_CAB'  AND column_name IN ('CODPREPEDIDO', 'CODPLPAG'))
                                    OR (table_name = 'TAB_PRE_PEDIDO_ITEM' AND column_name = 'CODFILIAL'))),
         'tabela_nova_ja_existe' VALUE (SELECT COUNT(*) FROM all_objects WHERE object_name = 'TAB_PRE_PEDIDO_PRAZO')
         NULL ON NULL RETURNING VARCHAR2(4000)) AS bloco1
  FROM dual;


-- ----------------------------------------------------------------------------
-- 2. RASCUNHO DO DDL — para o DBA, no schema EPCTI.
--    Tipos copiados das colunas de origem pelo bloco 1 (16/12/2026). Aqui as três são NOT NULL.
--    <<USUARIO_DA_API>>: o usuário Oracle da API. Se a API conectar como EPCTI, o GRANT não é necessário.
-- ----------------------------------------------------------------------------
-- CREATE TABLE EPCTI.TAB_PRE_PEDIDO_PRAZO (
--   CODPREPEDIDO  NUMBER(12)     NOT NULL,
--   CODFILIAL     VARCHAR2(3)   NOT NULL,
--   CODPLPAG      NUMBER(4)     NOT NULL,
--   CONSTRAINT PK_TAB_PRE_PEDIDO_PRAZO PRIMARY KEY (CODPREPEDIDO, CODFILIAL)
-- );
--
-- COMMENT ON TABLE  EPCTI.TAB_PRE_PEDIDO_PRAZO           IS 'Plano de pagamento por filial do pré-pedido (Simulador web). O CODPLPAG do cabeçalho guarda o da menor filial.';
-- COMMENT ON COLUMN EPCTI.TAB_PRE_PEDIDO_PRAZO.CODPLPAG  IS 'Plano da PCPARCELASC escolhido para a filial.';
--
-- (GRANT não necessário: a API conecta como EPCTI, o dono — bloco 4, 16/12/2026.)


-- ----------------------------------------------------------------------------
-- 3. Depois do teste pela web: o pré-pedido gravado com duas filiais.
--    Troque <<NUMERO>> pelo número gravado.
--    Esperado: prazos com uma entrada por filial dos itens, com o plano escolhido em cada uma;
--    plano_cabecalho igual ao da menor filial (TO_NUMBER); filiais_sem_prazo = 0.
-- ----------------------------------------------------------------------------
SELECT JSON_OBJECT(
         'n'               VALUE cab.codprepedido,
         'plano_cabecalho' VALUE cab.codplpag,
         'prazos'          VALUE (SELECT JSON_ARRAYAGG(JSON_OBJECT('filial' VALUE TRIM(pz.codfilial),
                                                                  'plano'  VALUE pz.codplpag)
                                                      ORDER BY TO_NUMBER(pz.codfilial) RETURNING VARCHAR2(2000))
                                    FROM tab_pre_pedido_prazo pz
                                   WHERE pz.codprepedido = cab.codprepedido),
         'filiais_dos_itens' VALUE (SELECT COUNT(DISTINCT it.codfilial) FROM tab_pre_pedido_item it
                                       WHERE it.codprepedido = cab.codprepedido),
         'filiais_sem_prazo' VALUE (SELECT COUNT(DISTINCT it.codfilial) FROM tab_pre_pedido_item it
                                       WHERE it.codprepedido = cab.codprepedido
                                         AND NOT EXISTS (SELECT 1 FROM tab_pre_pedido_prazo p2
                                                          WHERE p2.codprepedido = it.codprepedido
                                                            AND p2.codfilial    = it.codfilial))
         NULL ON NULL RETURNING VARCHAR2(4000)) AS bloco3
  FROM tab_pre_pedido_cab cab
 WHERE cab.codprepedido = <<NUMERO>>;


-- ----------------------------------------------------------------------------
-- 4. A tabela criada: colunas, chave primária e privilégios.
--    Esperado: as 3 colunas com nulo = N; a PK PK_TAB_PRE_PEDIDO_PRAZO com CODPREPEDIDO, CODFILIAL;
--    em privilegios, o usuário da API com SELECT e INSERT (vazio se a API conecta como EPCTI, o dono).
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
         NULL ON NULL RETURNING VARCHAR2(4000)) AS bloco4
  FROM dual;
