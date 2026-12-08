-- ============================================================================
-- sp42 — o NOVO usuário da API (EPCTI, desde 08/12/2026) alcança tudo de que a
--        aplicação precisa?
--
-- RODE CONECTADO COMO O USUÁRIO DA STRING DE CONEXÃO DA API (o EPCTI), não como DBA
-- nem como o seu usuário. A pergunta não é "o objeto existe"; é "ESTE usuário o
-- enxerga, pelo nome que a API escreve (sem o dono na frente)".
--
-- Somente leitura: consulta o dicionário (blocos 0 e 1) e tenta LER as tabelas com
-- WHERE 1 = 0, que não traz nenhuma linha (bloco 2). Nenhum INSERT, UPDATE, DELETE,
-- DDL, GRANT ou sinônimo é criado aqui.
--
-- A lista vem do docs/rotinas/simulador-preco/SCHEMA_BANCO.md (08/12/2026): o login,
-- os filtros, as preferências e o simulador; o DRE numa área própria, porque usa o
-- mesmo usuário; e a pré-compra, que ainda não existe, para já saber o que falta.
--
-- O método é o da sp1, que fez a mesma pergunta para o EDI em 18/11/2026.
-- ============================================================================


-- ── 0. COM QUEM ESTOU CONECTADO ─────────────────────────────────────────────
-- usuario = quem entrou. esquema = onde o Oracle procura nome sem dono. Os dois
-- costumam ser iguais; se não forem, há um ALTER SESSION SET CURRENT_SCHEMA (num
-- trigger de logon, por exemplo), e é o ESQUEMA que decide para onde o nome aponta.

SELECT USER                                   AS usuario,
       SYS_CONTEXT('USERENV', 'CURRENT_SCHEMA') AS esquema
  FROM DUAL;


-- ── 1. O DICIONÁRIO: PARA ONDE CADA NOME APONTA, E SE HÁ PERMISSÃO ──────────
-- Uma linha por (objeto, permissão necessária). Os problemas saem primeiro.
--
-- situacao:
--   OK                   o objeto é do próprio esquema, ou há o GRANT;
--   OK (privilégio ANY)  não há GRANT na tabela, mas o usuário tem SELECT ANY TABLE
--                        (ou INSERT/UPDATE/DELETE ANY TABLE, EXECUTE ANY PROCEDURE);
--   FALTA SINONIMO       o nome não resolve: não é do esquema e não há sinônimo;
--   FALTA GRANT          o sinônimo existe, mas falta a permissão.
--
-- O dicionário pode enganar (a sp1 viu isso com a PCFILIAL): uma tabela "FALTA GRANT"
-- aqui pode ler no bloco 2. Para LEITURA, o bloco 2 manda. Para ESCRITA não há bloco
-- 2 de propósito: testar um INSERT, mesmo de zero linhas, dispara trigger de comando.

WITH necessarios (area, obj, priv) AS (
  -- login e sessão (a aplicação inteira)
  SELECT '1 login',          'PCEMPR',                  'SELECT'  FROM DUAL UNION ALL
  SELECT '1 login',          'PCCONTRO',                'SELECT'  FROM DUAL UNION ALL
  SELECT '1 login',          'PCCONTROI',               'SELECT'  FROM DUAL UNION ALL
  SELECT '1 login',          'PCLIB',                   'SELECT'  FROM DUAL UNION ALL
  SELECT '1 login',          'DECRYPT',                 'EXECUTE' FROM DUAL UNION ALL
  -- filtros (endpoints do DRE que o simulador reaproveita)
  SELECT '2 filtros',        'FILIAIS',                 'SELECT'  FROM DUAL UNION ALL
  SELECT '2 filtros',        'EMPRESA',                 'SELECT'  FROM DUAL UNION ALL
  SELECT '2 filtros',        'PCFILIAL',                'SELECT'  FROM DUAL UNION ALL
  SELECT '2 filtros',        'PCFORNEC',                'SELECT'  FROM DUAL UNION ALL
  -- preferências (simulação salva, menu Exibição)
  SELECT '3 preferencias',   'TAB_WEB_PREFERENCIA_TELA','SELECT'  FROM DUAL UNION ALL
  SELECT '3 preferencias',   'TAB_WEB_PREFERENCIA_TELA','INSERT'  FROM DUAL UNION ALL
  SELECT '3 preferencias',   'TAB_WEB_PREFERENCIA_TELA','UPDATE'  FROM DUAL UNION ALL
  -- simulador: região, consulta, RTC, partes do termo
  SELECT '4 simulador',      'TAB_REG_PR_FILIAL',       'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCREGIAO',                'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCPRODUT',                'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCPRODFILIAL',            'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCEST',                   'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCTABTRIBENT',            'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCTABPR',                 'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCTRIBUT',                'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCTRIBUTACAO',            'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCTRIBUTACAO_FILTRO_NCM', 'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCEXPISCOFINSITEM',       'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCFORNECFILIAL',          'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCCONSUM',                'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCSECAO',                 'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCDEPTO',                 'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCPRINCIPATIVO',          'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCLINHAPROD',             'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCCATEGORIA',             'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCCIDADE',                'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCPARCELASC',             'SELECT'  FROM DUAL UNION ALL
  SELECT '4 simulador',      'PCPARCELASI',             'SELECT'  FROM DUAL UNION ALL
  -- pré-compra (AINDA NÃO IMPLEMENTADA: só para saber o que vai faltar)
  SELECT '5 pre-compra',     'TAB_PRE_PEDIDO_CAB',      'SELECT'  FROM DUAL UNION ALL
  SELECT '5 pre-compra',     'TAB_PRE_PEDIDO_CAB',      'INSERT'  FROM DUAL UNION ALL
  SELECT '5 pre-compra',     'TAB_PRE_PEDIDO_CAB',      'UPDATE'  FROM DUAL UNION ALL
  SELECT '5 pre-compra',     'TAB_PRE_PEDIDO_ITEM',     'SELECT'  FROM DUAL UNION ALL
  SELECT '5 pre-compra',     'TAB_PRE_PEDIDO_ITEM',     'INSERT'  FROM DUAL UNION ALL
  SELECT '5 pre-compra',     'TAB_PRE_PEDIDO_ITEM',     'DELETE'  FROM DUAL UNION ALL
  SELECT '5 pre-compra',     'STP_VALIDA_CAB_PEDIDO_COMPRA', 'EXECUTE' FROM DUAL UNION ALL
  -- DRE (o mesmo usuário serve as duas rotinas)
  SELECT '6 dre',            'EPCPARDRE',               'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'EPCPARDRE_NAOEXIBIR',     'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'EPCPARDRE_RESP',          'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'CLIENTE_ESPECIAL',        'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCCENTROCUSTO',           'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCCLIENT',                'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCCONTA',                 'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCCONTACENTROCUSTO',      'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCGRUPO',                 'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCLANC',                  'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCLANCADIANTFORNEC',      'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCMOV',                   'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCMOVCIAP',               'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCMOVCOMPLE',             'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCMOVCR',                 'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCNFENT',                 'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCNFSAID',                'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCPEDC',                  'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCPREST',                 'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCPRODCIAP',              'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCRATEIOCENTROCUSTO',     'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCTABDEV',                'SELECT'  FROM DUAL UNION ALL
  SELECT '6 dre',            'PCUSUARI',                'SELECT'  FROM DUAL
),
eu AS (
  SELECT USER usuario, SYS_CONTEXT('USERENV', 'CURRENT_SCHEMA') esquema FROM DUAL
),
-- Objetos do próprio esquema. Sem 'SYNONYM' (o sinônimo privado também aparece em
-- ALL_OBJECTS com o dono do esquema; ele é tratado na CTE de baixo) e agrupado por
-- nome (a tabela particionada aparece uma vez por partição — a sp1 viu isso na PCTABPR).
proprios AS (
  SELECT o.object_name
    FROM all_objects o, eu
   WHERE o.owner = eu.esquema
     AND o.object_type IN ('TABLE', 'VIEW', 'MATERIALIZED VIEW',
                           'FUNCTION', 'PROCEDURE', 'PACKAGE')
   GROUP BY o.object_name
),
sinonimos AS (
  SELECT s.synonym_name, s.owner, s.table_owner, s.table_name,
         ROW_NUMBER() OVER (
           PARTITION BY s.synonym_name
           ORDER BY CASE WHEN s.owner = eu.esquema THEN 0 ELSE 1 END
         ) preferencia
    FROM all_synonyms s, eu
   WHERE s.owner IN (eu.esquema, 'PUBLIC')
),
resolvido AS (
  SELECT n.area, n.obj, n.priv,
         CASE
           WHEN p.object_name IS NOT NULL THEN 'proprio'
           WHEN s.synonym_name IS NULL    THEN '-'
           WHEN s.owner = 'PUBLIC'        THEN 'sinonimo publico'
           ELSE                                'sinonimo privado'
         END                                                    AS como_resolve,
         CASE WHEN p.object_name IS NOT NULL THEN eu.esquema ELSE s.table_owner END AS dono,
         CASE WHEN p.object_name IS NOT NULL THEN n.obj      ELSE s.table_name  END AS nome
    FROM necessarios n
   CROSS JOIN eu
    LEFT JOIN proprios p  ON p.object_name = n.obj
    LEFT JOIN sinonimos s ON s.synonym_name = n.obj AND s.preferencia = 1
),
-- O que foi concedido ao usuário (ou a todos) e aos papéis (roles) que ele tem.
concedidos AS (
  SELECT table_schema AS dono, table_name AS nome, privilege
    FROM all_tab_privs
   WHERE grantee IN (USER, 'PUBLIC')
  UNION
  SELECT owner, table_name, privilege
    FROM role_tab_privs
)
SELECT eu.usuario                                     AS conectado_como,
       r.area,
       r.obj                                          AS objeto,
       r.priv                                         AS precisa,
       r.como_resolve,
       CASE WHEN r.dono IS NOT NULL THEN r.dono || '.' || r.nome END AS aponta_para,
       CASE
         WHEN r.dono IS NULL THEN 'FALTA SINONIMO'
         WHEN r.dono = eu.usuario THEN 'OK'
         WHEN EXISTS (SELECT 1
                        FROM concedidos c
                       WHERE c.dono = r.dono
                         AND c.nome = r.nome
                         AND (c.privilege = r.priv
                              OR (r.priv = 'SELECT' AND c.privilege = 'READ')))
           THEN 'OK'
         WHEN EXISTS (SELECT 1
                        FROM session_privs g
                       WHERE g.privilege = r.priv || ' ANY TABLE'
                          OR (r.priv = 'SELECT'  AND g.privilege = 'READ ANY TABLE')
                          OR (r.priv = 'EXECUTE' AND g.privilege = 'EXECUTE ANY PROCEDURE'))
           THEN 'OK (privilegio ANY)'
         ELSE 'FALTA GRANT'
       END                                            AS situacao
  FROM resolvido r
 CROSS JOIN eu
 -- Em ordem alfabética, "FALTA ..." vem antes de "OK": os problemas saem no topo.
 ORDER BY situacao, area, objeto, precisa;


-- ── 2. O TESTE DE VERDADE (só LEITURA) ──────────────────────────────────────
-- Tenta ler cada tabela pelo nome que a API usa, como a API faz. `WHERE 1 = 0` não
-- traz nenhuma linha: só prova que o nome resolve e que há permissão de leitura.
-- O que falhar sai com o erro do Oracle (ORA-00942 = nome não resolve ou falta grant).
--
-- No SQL Developer: rode como script (F5) com a aba Dbms Output ligada.

SET SERVEROUTPUT ON SIZE UNLIMITED

DECLARE
  TYPE lista IS TABLE OF VARCHAR2(30);
  objetos lista := lista(
    -- login e filtros
    'PCEMPR', 'PCCONTRO', 'PCCONTROI', 'PCLIB', 'FILIAIS', 'EMPRESA', 'PCFILIAL', 'PCFORNEC',
    -- preferências
    'TAB_WEB_PREFERENCIA_TELA',
    -- simulador
    'TAB_REG_PR_FILIAL', 'PCREGIAO', 'PCPRODUT', 'PCPRODFILIAL', 'PCEST', 'PCTABTRIBENT',
    'PCTABPR', 'PCTRIBUT', 'PCTRIBUTACAO', 'PCTRIBUTACAO_FILTRO_NCM', 'PCEXPISCOFINSITEM',
    'PCFORNECFILIAL', 'PCCONSUM', 'PCSECAO', 'PCDEPTO', 'PCPRINCIPATIVO', 'PCLINHAPROD',
    'PCCATEGORIA', 'PCCIDADE', 'PCPARCELASC', 'PCPARCELASI',
    -- pré-compra (só a leitura)
    'TAB_PRE_PEDIDO_CAB', 'TAB_PRE_PEDIDO_ITEM',
    -- DRE
    'EPCPARDRE', 'EPCPARDRE_NAOEXIBIR', 'EPCPARDRE_RESP', 'CLIENTE_ESPECIAL', 'PCCENTROCUSTO',
    'PCCLIENT', 'PCCONTA', 'PCCONTACENTROCUSTO', 'PCGRUPO', 'PCLANC', 'PCLANCADIANTFORNEC',
    'PCMOV', 'PCMOVCIAP', 'PCMOVCOMPLE', 'PCMOVCR', 'PCNFENT', 'PCNFSAID', 'PCPEDC', 'PCPREST',
    'PCPRODCIAP', 'PCRATEIOCENTROCUSTO', 'PCTABDEV', 'PCUSUARI'
  );
  n   NUMBER;
  ok  PLS_INTEGER := 0;
  mal PLS_INTEGER := 0;
BEGIN
  DBMS_OUTPUT.PUT_LINE('Conectado como: ' || USER
                       || '  (esquema: ' || SYS_CONTEXT('USERENV', 'CURRENT_SCHEMA') || ')');
  FOR i IN 1 .. objetos.COUNT LOOP
    BEGIN
      EXECUTE IMMEDIATE 'SELECT COUNT(*) FROM ' || objetos(i) || ' WHERE 1 = 0' INTO n;
      ok := ok + 1;
    EXCEPTION
      WHEN OTHERS THEN
        mal := mal + 1;
        DBMS_OUTPUT.PUT_LINE(RPAD(objetos(i), 30) || SQLERRM);
    END;
  END LOOP;
  DBMS_OUTPUT.PUT_LINE(ok || ' leem, ' || mal || ' falham (de ' || objetos.COUNT || ').');
END;
/


-- ── 3. ONDE ESTÁ O OBJETO QUE FALTOU ────────────────────────────────────────
-- Para cada nome que falhou no bloco 2, troque a lista abaixo e rode. Mostra QUEM é o
-- dono e se ele aparece para este usuário. Sem linha nenhuma: ou o objeto não existe
-- nesta base, ou o usuário não tem permissão nem para vê-lo no dicionário — aí a
-- pergunta vai para quem administra o Oracle, que enxerga tudo (DBA_OBJECTS).

SELECT owner, object_name, object_type, status
  FROM all_objects
 WHERE object_name IN ('PCCIDADE', 'PCTRIBUTACAO')   -- <- troque pelos que falharam
   AND object_type NOT IN ('TABLE PARTITION', 'TABLE SUBPARTITION')
 ORDER BY object_name, owner;
