-- ============================================================================
-- sp91 — o que a consulta do simulador lê e a homologação nova não tem (21/12/2026)
--
-- Na homologação nova (serviço EPOCAP_HML), o POST /api/simulador-preco/consulta dá
-- ORA-00942 ("a tabela ou view não existe"). A consulta lê as 27 tabelas abaixo — todas as
-- que aparecem em SimuladorPrecoQueries.cs. Este SELECT diz quais o usuário da sessão NÃO
-- enxerga: nem dele, nem por sinônimo (dele ou público).
--
-- QUEM RODA: o Gabriel, como EPCTI (o usuário da API), na HOMOLOGAÇÃO NOVA (_HML). Só SELECT.
-- Para comparar, pode rodar também na produção: lá "faltam" tem de vir vazio.
--
-- Esperado: "faltam" com o nome (ou os nomes) da tabela que derruba a consulta. Suspeitas, por
-- serem da Época e não do WinThor: TAB_GER_DM_FAT_PROD (o data mart da 9815), TAB_REG_PR_FILIAL
-- e PCTRIBUTACAO_FILTRO_NCM.
--
-- RESULTADOS:
--   21/12/2026, como EPCTI, EPOCAP_HML: faltam PCEXPISCOFINSITEM, PCFORNECFILIAL, PCTRIBUTACAO e
--     PCTRIBUTACAO_FILTRO_NCM — os MESMOS quatro da homologação antiga em 09/12 (sp46). TAB_GER_DM_FAT_PROD
--     e TAB_REG_PR_FILIAL estão lá, do EPCTI. Correção: a da sp46 (sinônimos no EPCTI; grant de SELECT do
--     EPOCA nas duas da Reforma, se faltar).
--   sp46 na EPOCAP_HML (21/12/2026, como EPCTI): PCEXPISCOFINSITEM e PCFORNECFILIAL existem no EPOCA e o
--     EPCTI tem todos os privilégios nelas — falta só o sinônimo. PCTRIBUTACAO e PCTRIBUTACAO_FILTRO_NCM
--     não aparecem no ALL_OBJECTS nem no ALL_TAB_PRIVS: ou existem sem grant (como em 09/12) ou não existem.
--     O teste de leitura passou só em CAB, ITEM, PCSUGESTAOCOMPRAC/I e TAB_WEB_PREFERENCIA_TELA.
--   SELECT em EPOCA.PCTRIBUTACAO e EPOCA.PCTRIBUTACAO_FILTRO_NCM: ORA-01031 — existem, sem grant (igual a 09/12).
--     Falta: GRANT SELECT nas duas (DBA ou EPOCA) e os 4 sinônimos no EPCTI.
--   Corrigido (21/12/2026): os 4 sinônimos no EPCTI (2 já existiam: ORA-00955) e o grant das duas da
--     Reforma. Reconferido pelo Gabriel: a consulta do simulador funciona na EPOCAP_HML.
-- ============================================================================
SELECT JSON_OBJECT(
         'servico' VALUE SYS_CONTEXT('USERENV', 'SERVICE_NAME'),
         'usuario' VALUE USER,
         'faltam'  VALUE (SELECT JSON_ARRAYAGG(n.column_value ORDER BY n.column_value RETURNING VARCHAR2(2000))
                            FROM TABLE(sys.odcivarchar2list(
                                   'PCCATEGORIA', 'PCCIDADE', 'PCCONSUM', 'PCDEPTO', 'PCDIASUTEIS', 'PCEST',
                                   'PCEXPISCOFINSITEM', 'PCFILIAL', 'PCFORNEC', 'PCFORNECFILIAL', 'PCLIB',
                                   'PCLINHAPROD', 'PCMOV', 'PCPARCELASC', 'PCPARCELASI', 'PCPRINCIPATIVO',
                                   'PCPRODFILIAL', 'PCPRODUT', 'PCREGIAO', 'PCSECAO', 'PCTABPR', 'PCTABTRIBENT',
                                   'PCTRIBUT', 'PCTRIBUTACAO', 'PCTRIBUTACAO_FILTRO_NCM',
                                   'TAB_GER_DM_FAT_PROD', 'TAB_REG_PR_FILIAL')) n
                           WHERE NOT EXISTS (SELECT 1 FROM all_objects o
                                              WHERE o.owner = USER AND o.object_name = n.column_value
                                                AND o.object_type IN ('TABLE', 'VIEW', 'SYNONYM', 'MATERIALIZED VIEW'))
                             AND NOT EXISTS (SELECT 1 FROM all_synonyms s
                                              WHERE s.owner = 'PUBLIC' AND s.synonym_name = n.column_value)),
         -- Onde cada suspeita está, em qualquer dono: se existir em outro schema, falta só o sinônimo ou o grant.
         'suspeitas_em_qualquer_dono' VALUE (SELECT JSON_ARRAYAGG(JSON_OBJECT('dono' VALUE owner, 'nome' VALUE object_name,
                                                                              'tipo' VALUE object_type)
                                                                  ORDER BY object_name, owner RETURNING VARCHAR2(2000))
                                               FROM all_objects
                                              WHERE object_name IN ('TAB_GER_DM_FAT_PROD', 'TAB_REG_PR_FILIAL',
                                                                    'PCTRIBUTACAO_FILTRO_NCM'))
         NULL ON NULL RETURNING VARCHAR2(4000)) AS o_que_falta
  FROM dual;
