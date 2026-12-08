-- ============================================================================
-- sp43: os SINÔNIMOS (e talvez os GRANTs) que faltam ao EPCTI para o simulador
--         (base ÉPOCA)
--
-- *** NÃO É PARA RODAR SEM REVISÃO. *** Quem decide e executa é o Gabriel / o DBA.
--
-- Por que: em 08/12/2026 o usuário da API passou de EDI para EPCTI. A sp42 (bloco 1),
-- rodada como EPCTI, deu tudo OK, menos duas tabelas, as duas "FALTA SINONIMO":
--   PCEXPISCOFINSITEM  e  PCFORNECFILIAL
-- As duas são do EPOCA (a sp7 deu o grant delas ao EDI) e estão no FROM da consulta do
-- simulador. A API escreve `FROM PCFORNECFILIAL`, sem dono: sem sinônimo, ORA-00942.
--
-- RESULTADO DO BLOCO 0 (Gabriel, 08/12/2026): os dois COUNT deram 0, e o dicionário mostrou
-- o grant ao EPCTI nas duas, com TODOS os privilégios (SELECT, INSERT, UPDATE, DELETE, ALTER,
-- INDEX, REFERENCES, DEBUG, FLASHBACK…). Falta só o sinônimo: o bloco 1 NÃO é necessário.
--
-- BLOCO 2 rodado pelo Gabriel em 08/12/2026 (create synonym, sem OR REPLACE), e o bloco 3
-- devolveu 0 nas duas: o nome resolve. ZERO É O RESULTADO CERTO: com WHERE 1 = 0 a contagem é
-- sempre 0; o que indicaria problema é um ERRO (ORA-00942), não o número.
--
-- QUEM RODA O QUÊ:
--   bloco 0: como EPCTI. Só SELECT. Diz se falta só o sinônimo ou também o grant;
--   bloco 1: SÓ SE o bloco 0 der ORA-00942 ou ORA-01031. Como EPOCA ou DBA;
--   bloco 2: como EPCTI. Cria os dois apelidos no schema do EPCTI;
--   bloco 3: como EPCTI, para conferir. Só SELECT.
--
-- Nenhum comando aqui altera tabela nem dado: o GRANT dá permissão de LEITURA, e o
-- CREATE SYNONYM só cria um nome novo no schema do EPCTI. A 9815 também conecta como
-- EPCTI; para ela, o nome novo não muda nada, a não ser que ela já use esses dois
-- nomes sem dono, e aí hoje ela estaria dando erro.
-- ============================================================================


-- ── 0. FALTA SÓ O SINÔNIMO? — como EPCTI (só SELECT) ────────────────────────
-- Lê pelo NOME COMPLETO (EPOCA.xxx), que não passa por sinônimo. `WHERE 1 = 0` não traz
-- nenhuma linha. Rode um de cada vez.
--   devolve 0               -> o grant já existe; pule o bloco 1, vá ao 2;
--   ORA-00942 ou ORA-01031  -> falta o grant: bloco 1 antes do 2.

SELECT COUNT(*) FROM EPOCA.PCEXPISCOFINSITEM WHERE 1 = 0;
SELECT COUNT(*) FROM EPOCA.PCFORNECFILIAL    WHERE 1 = 0;

-- O mesmo, pelo dicionário: linha com SELECT = o grant existe.
SELECT grantee, table_schema, table_name, privilege
  FROM all_tab_privs
 WHERE table_schema = 'EPOCA'
   AND table_name IN ('PCEXPISCOFINSITEM', 'PCFORNECFILIAL')
   AND grantee IN ('EPCTI', 'PUBLIC');


-- ── 1. O GRANT — como EPOCA ou DBA, SÓ SE O BLOCO 0 FALHOU ──────────────────
-- grant SELECT on "EPOCA"."PCEXPISCOFINSITEM" to "EPCTI";
-- grant SELECT on "EPOCA"."PCFORNECFILIAL"    to "EPCTI";


-- ── 2. OS SINÔNIMOS — como EPCTI ────────────────────────────────────────────
-- create synonym "PCEXPISCOFINSITEM" for "EPOCA"."PCEXPISCOFINSITEM";
-- create synonym "PCFORNECFILIAL"    for "EPOCA"."PCFORNECFILIAL";


-- ── 3. A CONFERÊNCIA — como EPCTI (só SELECT) ───────────────────────────────
-- Pelo nome SEM dono, como a API faz. Os dois devolvem 0. Depois, rode de novo o bloco 1
-- da sp42: as duas linhas passam a "sinonimo privado … OK".

SELECT COUNT(*) FROM PCEXPISCOFINSITEM WHERE 1 = 0;
SELECT COUNT(*) FROM PCFORNECFILIAL    WHERE 1 = 0;
