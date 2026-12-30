-- ============================================================================
-- sp112 — criar a TAB_PRE_PEDIDO_TERMO (29/12/2026)
--
-- Guarda o que o comprador escolheu em cada pré-pedido (verba, bonificação, cenário, condições) e o termo de
-- negociação, para a alteração trazer tudo de volta e para imprimir o termo pela consulta. Hoje isso se perde.
-- Spec: docs/superpowers/specs/2026-12-29-simulador-alterar-com-as-escolhas-e-termo-gravado-design.md, seção 6.
--
-- QUEM RODA O QUÊ — todos como EPCTI (o usuário da API e dono das tabelas), na HOMOLOGAÇÃO:
--   (a homologação NOVA, a que a API usa: serviço EPOCAP_HML)
--   bloco 1 — só lê: diz o que já existe e os tipos de hoje. Cole o resultado de volta.
--   bloco 2 — DDL: cria a tabela. Só depois que o bloco 1 conferir.
--   bloco 3 — só lê: confere a tabela criada. Cole o resultado de volta.
-- ANTES DE CADA BLOCO, confira na barra de conexão que o serviço termina em _HML: a produção e a homologação têm
-- o mesmo nome de base. Rode UM bloco por vez. A produção fica para antes do deploy, junto com a sp90.
--
-- Nenhuma tabela PC* é tocada. A API só fará SELECT e INSERT nesta tabela, nunca UPDATE nem DELETE.
--
-- RESULTADOS:
--   30/12/2026, blocos 1, 2 e 3, como EPCTI: a tabela foi criada e o bloco 3 CONFERE (as quatro colunas NOT NULL, a
--     chave CODPREPEDIDO + NROTERMO, a trava do JSON, 0 linhas), mas na homologação ANTIGA, informou o Gabriel. O sinal
--     foi TAB_PRE_PEDIDO_PRAZO = 0: a homologação nova tem essa tabela, com linhas. A tabela criada lá está vazia e
--     ninguém a usa. (A sp69 tinha criado a PRAZO na antiga em 16/12: ou aquela base foi refeita, ou era outra.)
--   30/12/2026, homologação NOVA, blocos 1, 2 e 3, como EPCTI — CONFERE: antes, CAB, ITEM e PRAZO = 1 e TERMO = 0, com
--     CODPREPEDIDO NUMBER(12) e CODFILIAL VARCHAR2(3); depois, as quatro colunas NOT NULL, a chave CODPREPEDIDO +
--     NROTERMO, a trava do JSON e 0 linhas. O bloco 1 rodado foi o de antes do campo "homologacao_nova": o que separa
--     esta base das outras duas é a PRAZO = 1.
--   Produção: FALTA RODAR, antes do deploy.
--   Desde então os blocos 1 e 3 dizem se é a base certa ("homologacao_nova": "S"), sem mostrar o nome do serviço.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. O que já existe. Só SELECT.
--    Esperado: homologacao_nova = S (se for N, PARE: é outra base); e_o_epcti = S;
--    TAB_PRE_PEDIDO_CAB, TAB_PRE_PEDIDO_ITEM e TAB_PRE_PEDIDO_PRAZO = 1;
--    TAB_PRE_PEDIDO_TERMO = 0 (se já for 1, NÃO rode o bloco 2: pule para o bloco 3);
--    CODPREPEDIDO NUMBER(12) e CODFILIAL VARCHAR2(3). Se um tipo mudou, pare e cole o resultado: o bloco 2 os copia.
-- ----------------------------------------------------------------------------
SELECT JSON_OBJECT(
         'homologacao_nova' VALUE CASE WHEN SUBSTR(UPPER(SYS_CONTEXT('USERENV', 'SERVICE_NAME')), 1, 10) = 'EPOCAP_HML' THEN 'S' ELSE 'N' END,
         'e_o_epcti' VALUE CASE WHEN USER = 'EPCTI' THEN 'S' ELSE 'N' END,
         'existem' VALUE JSON_OBJECT(
           'TAB_PRE_PEDIDO_CAB' VALUE (SELECT COUNT(*) FROM all_tables WHERE owner = 'EPCTI' AND table_name = 'TAB_PRE_PEDIDO_CAB'),
           'TAB_PRE_PEDIDO_ITEM' VALUE (SELECT COUNT(*) FROM all_tables WHERE owner = 'EPCTI' AND table_name = 'TAB_PRE_PEDIDO_ITEM'),
           'TAB_PRE_PEDIDO_PRAZO' VALUE (SELECT COUNT(*) FROM all_tables WHERE owner = 'EPCTI' AND table_name = 'TAB_PRE_PEDIDO_PRAZO'),
           'TAB_PRE_PEDIDO_TERMO' VALUE (SELECT COUNT(*) FROM all_tables WHERE owner = 'EPCTI' AND table_name = 'TAB_PRE_PEDIDO_TERMO')),
         'tipos' VALUE (SELECT JSON_ARRAYAGG(
                                  JSON_OBJECT('tabela' VALUE table_name, 'coluna' VALUE column_name,
                                              'tipo' VALUE data_type, 'tamanho' VALUE char_length,
                                              'precisao' VALUE data_precision NULL ON NULL)
                                  ORDER BY table_name, column_name RETURNING VARCHAR2(2000))
                          FROM all_tab_columns
                         WHERE owner = 'EPCTI'
                           AND (   (table_name = 'TAB_PRE_PEDIDO_CAB'  AND column_name = 'CODPREPEDIDO')
                                OR (table_name = 'TAB_PRE_PEDIDO_ITEM' AND column_name = 'CODFILIAL')))
         NULL ON NULL RETURNING VARCHAR2(4000)) AS bloco1
  FROM dual;


-- ----------------------------------------------------------------------------
-- 2. CRIA A TABELA. Só depois do bloco 1 conferir. DDL não tem ROLLBACK: rode uma vez só.
--    Sem GRANT: a API conecta como EPCTI, o dono.
--    O IS JSON é a mesma trava da TAB_WEB_PREFERENCIA_TELA: o banco recusa um texto que não seja JSON.
-- ----------------------------------------------------------------------------
CREATE TABLE EPCTI.TAB_PRE_PEDIDO_TERMO (
  CODPREPEDIDO  NUMBER(12)    NOT NULL,
  NROTERMO      NUMBER(4)     NOT NULL,
  CODFILIAL     VARCHAR2(3)   NOT NULL,
  DADOS         CLOB          NOT NULL,
  CONSTRAINT PK_TAB_PRE_PEDIDO_TERMO PRIMARY KEY (CODPREPEDIDO, NROTERMO),
  CONSTRAINT CK_TAB_PRE_PEDIDO_TERMO_JSON CHECK (DADOS IS JSON)
);

COMMENT ON TABLE  EPCTI.TAB_PRE_PEDIDO_TERMO          IS 'Termo de negociação do pré-pedido (Simulador web): uma linha por termo, com o que o comprador escolheu.';
COMMENT ON COLUMN EPCTI.TAB_PRE_PEDIDO_TERMO.NROTERMO IS 'Ordem do termo no pré-pedido, a partir de 1. Uma filial tem mais de um quando há outro cenário ou região.';
COMMENT ON COLUMN EPCTI.TAB_PRE_PEDIDO_TERMO.DADOS    IS 'JSON com cenário, região, condições, partes e itens. Leitura em colunas: JSON_TABLE.';


-- ----------------------------------------------------------------------------
-- 3. Confere a tabela criada. Só SELECT.
--    Esperado: homologacao_nova = S; 4 colunas, todas com nulo = N (NUMBER 12, NUMBER 4, VARCHAR2 3, CLOB); a chave com CODPREPEDIDO e
--    NROTERMO, nessa ordem; trava_json = 1; linhas = 0.
-- ----------------------------------------------------------------------------
SELECT JSON_OBJECT(
         'homologacao_nova' VALUE CASE WHEN SUBSTR(UPPER(SYS_CONTEXT('USERENV', 'SERVICE_NAME')), 1, 10) = 'EPOCAP_HML' THEN 'S' ELSE 'N' END,
         'colunas' VALUE (SELECT JSON_ARRAYAGG(JSON_OBJECT('coluna' VALUE column_name, 'tipo' VALUE data_type,
                                                         'tamanho' VALUE char_length, 'precisao' VALUE data_precision,
                                                         'nulo' VALUE nullable NULL ON NULL)
                                             ORDER BY column_id RETURNING VARCHAR2(1000))
                              FROM all_tab_columns
                             WHERE owner = 'EPCTI' AND table_name = 'TAB_PRE_PEDIDO_TERMO'),
         'chave' VALUE (SELECT JSON_ARRAYAGG(cc.column_name ORDER BY cc.position RETURNING VARCHAR2(500))
                            FROM all_constraints c, all_cons_columns cc
                           WHERE c.owner = 'EPCTI' AND c.table_name = 'TAB_PRE_PEDIDO_TERMO' AND c.constraint_type = 'P'
                             AND cc.owner = c.owner AND cc.constraint_name = c.constraint_name),
         'trava_json' VALUE (SELECT COUNT(*) FROM all_constraints
                              WHERE owner = 'EPCTI' AND constraint_name = 'CK_TAB_PRE_PEDIDO_TERMO_JSON' AND status = 'ENABLED'),
         'linhas' VALUE (SELECT COUNT(*) FROM EPCTI.TAB_PRE_PEDIDO_TERMO)
         NULL ON NULL RETURNING VARCHAR2(4000)) AS bloco3
  FROM dual;
