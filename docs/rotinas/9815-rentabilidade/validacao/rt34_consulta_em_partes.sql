-- rt34 — A consulta dividida em partes: onde está o tempo, e quanto dá para ganhar?
--
-- POR QUE EXISTE
--   O faturamento é 78% a 88% do tempo da Rentabilidade (rt15), e hoje sai de UMA consulta que junta
--   30 tabelas. A ideia do Gabriel (29/12/2026): dividir em partes principais e deixar uma parte da
--   conta para a API. Este script mede cada parte sozinha, antes de mexer em qualquer código:
--     os fatos       notas (PCNFSAID) + itens (PCMOV) + complemento (PCMOVCOMPLE), já somados
--     os cadastros   produto, cliente e RCA, cada um lido uma vez, com os nomes
--     a junção       o nome de cada código, no Oracle (medida aqui) ou na API
--
-- O QUE RODA (R01: filial 7, 01/11 a 30/11/2026, por RCA)
--   0    tabelas, índices e partições                       na hora
--   1    como é hoje, 30 tabelas                            a referência dos valores
--   1P   como é hoje, com 4 processos
--   2    só as notas
--   3    notas + itens
--   3b   a data e a filial do item são as da nota?          diz se dá para ler a PCMOV pela data dela
--   4    os fatos: 5 tabelas, por RCA                       o MÍNIMO: nenhuma divisão fica abaixo disto
--   4P   os fatos, com 4 processos
--   5    os fatos por código                                quantas linhas viajariam até a API
--   6    os três cadastros prontos
--   7    em partes: fatos + cadastros prontos, por RCA      tem de dar os MESMOS valores da 1
--   7P   em partes, com 4 processos
--   Depois repete 7P, 7, 4P, 4, 1P e 1 ao contrário, com os dados já em memória. No fim, o caminho que
--   o Oracle usou na 1 e na 7, com as leituras de cada tabela.
--
-- QUANTO CUSTA
--   Só lê: não grava nada. Estimativa de 5 a 10 minutos. Os testes com P costumam usar 8
--   processos do servidor por alguns segundos: rode fora do horário de pico.
--
-- COMO RODAR
--   Como script (F5 no SQL Developer), com o usuário da API (EPCTI), numa planilha SEM transação
--   aberta. A saída só aparece no fim. Se faltar algum privilégio, a linha diz qual, e o resto continua.
--   Para medir outro recorte, mude só as constantes c_filiais, c_ini e c_fim.
--
-- O QUE DEVOLVER: a saída inteira, inclusive o caminho no fim, como texto.
--
-- COMO LER
--   7 IGUAL        a divisão está certa. O tempo dela contra o da 1 é o ganho.
--   4 DIFERE       é esperado se algum cadastro tira linha (cliente especial, produto sem filial). A
--                  diferença mostra o que a junção dos nomes tem de reproduzir.
--   4 perto da 1   o tempo está em ler os itens, e não nos cadastros: dividir por tabela não resolve;
--                  o ganho vem de vários processos ou de outro jeito de ler a PCMOV (a 3b diz se dá).
--   4 bem abaixo   o tempo está nos cadastros: dividir resolve, e a 5 diz se a API aguenta as linhas.
--   blocos=        o trabalho pedido, com ou sem os dados em memória. do disco= é a parte lenta.
--                  Nos testes com P os dois podem sair incompletos, porque o trabalho é de outros processos.
--
-- RESULTADO (29/12/2026 11:13)
--   7 em partes: IGUAL em tudo, 7,0 e 7,2 s, contra 14,5 s da 1 com os dados em memória. Os fatos sozinhos
--   levam 5,1 s, e 1,7 s com 4 processos: nenhum cadastro tirou linha neste recorte.
--   A frio, a 1 levou 88,3 s, e dividir por tabela não muda isso: dos 79,3 s de execução, 43,8 s foram na
--   PCMOV e 26,8 s na PCMOVCOMPLE. Os outros 9,0 s ficaram fora da execução (provável: escolher o caminho).
--   5 por código: 270.807 linhas para 276.896 itens. Mandar os fatos por código para a API não reduz nada.
--   3b: os 276.896 itens têm a mesma data e a mesma filial da nota, e a PCMOV é dividida pela DTMOV. A
--   consulta não diz essa data, e o Oracle procura os itens nota por nota. É o que a rt35 mede.
--   1P: 51,1 s com os dados em memória, pior que os 14,5 s sem paralelo, com 46 s de CPU no processo principal.
--
-- Os trechos de SQL saíram da consulta oficial do R01, por um gerador. Não edite à mão.

SET SERVEROUTPUT ON SIZE UNLIMITED
SET DEFINE OFF
SET LINESIZE 300

DECLARE
  c_filiais CONSTANT VARCHAR2(200) := q'['7']';
  c_ini     CONSTANT VARCHAR2(10)  := '01/11/2026';
  c_fim     CONSTANT VARCHAR2(10)  := '30/11/2026';

  TYPE t_valores IS TABLE OF NUMBER INDEX BY VARCHAR2(128);
  TYPE t_textos  IS TABLE OF VARCHAR2(4000) INDEX BY PLS_INTEGER;
  v_base      t_valores;
  v_planos    t_textos;
  v_hoje      VARCHAR2(32767);
  v_fatos     VARCHAR2(32767);
  v_partes    VARCHAR2(32767);
  e_transacao EXCEPTION;
  PRAGMA EXCEPTION_INIT(e_transacao, -1453);

  PROCEDURE diga(p_texto VARCHAR2) IS
  BEGIN
    DBMS_OUTPUT.PUT_LINE(p_texto);
  END;

  FUNCTION numero(p_valor NUMBER) RETURN VARCHAR2 IS
  BEGIN
    RETURN TO_CHAR(ROUND(p_valor, 2));
  END;

  -- Contador da sessão. NULL quando o usuário não enxerga a V$MYSTAT.
  FUNCTION contador(p_nome VARCHAR2) RETURN NUMBER IS
    v_n NUMBER;
  BEGIN
    EXECUTE IMMEDIATE
      'SELECT m.value FROM v$mystat m, v$statname n WHERE n.statistic# = m.statistic# AND n.name = :1'
      INTO v_n USING p_nome;
    RETURN v_n;
  EXCEPTION
    WHEN OTHERS THEN RETURN NULL;
  END;

  -- Guarda o caminho que o Oracle usou na consulta marcada, para sair no fim.
  PROCEDURE guardar_plano(p_rotulo VARCHAR2, p_marca VARCHAR2) IS
    v_id     VARCHAR2(13);
    v_filho  NUMBER;
    v_linha  VARCHAR2(4000);
    v_cursor SYS_REFCURSOR;
  BEGIN
    v_planos(v_planos.COUNT + 1) := ' ';
    v_planos(v_planos.COUNT + 1) := '===== o caminho de: ' || p_rotulo || ' =====';
    EXECUTE IMMEDIATE
      'SELECT sql_id, child_number FROM (SELECT sql_id, child_number FROM v$sql ' ||
      'WHERE INSTR(sql_text, :1) > 0 ORDER BY last_active_time DESC) WHERE ROWNUM = 1'
      INTO v_id, v_filho USING p_marca;
    OPEN v_cursor FOR
      'SELECT plan_table_output FROM TABLE(DBMS_XPLAN.DISPLAY_CURSOR(:1, :2, ''ALLSTATS LAST +PARTITION''))'
      USING v_id, v_filho;
    LOOP
      FETCH v_cursor INTO v_linha;
      EXIT WHEN v_cursor%NOTFOUND;
      v_planos(v_planos.COUNT + 1) := v_linha;
    END LOOP;
    CLOSE v_cursor;
  EXCEPTION
    WHEN OTHERS THEN v_planos(v_planos.COUNT + 1) := 'nao deu para ler: ' || SQLERRM;
  END;

  -- Roda e lê linha a linha, como a API. Colunas M_ são comparadas com a consulta 1; I_ só aparecem.
  PROCEDURE medir(p_rotulo VARCHAR2, p_sql VARCHAR2, p_hint VARCHAR2 DEFAULT '', p_plano BOOLEAN DEFAULT FALSE) IS
    v_sql     VARCHAR2(32767);
    v_marca   VARCHAR2(60) := 'rt34_' || TO_CHAR(SYSTIMESTAMP, 'HH24MISSFF3');
    v_cursor  INTEGER;
    v_colunas INTEGER;
    v_desc    DBMS_SQL.DESC_TAB;
    v_somas   t_valores;
    v_numero  NUMBER;
    v_texto   VARCHAR2(4000);
    v_linhas  PLS_INTEGER := 0;
    v_nada    INTEGER;
    v_inicio  NUMBER;
    v_cpu     NUMBER;
    v_blocos  NUMBER;
    v_disco   NUMBER;
    v_nome    VARCHAR2(128);
    v_infos   VARCHAR2(4000);
    v_difere  VARCHAR2(4000);
    v_compara BOOLEAN := FALSE;
    v_tempo   NUMBER;
  BEGIN
    v_sql := REPLACE(REPLACE(REPLACE(p_sql, '<<FILIAIS>>', c_filiais), '<<INI>>', c_ini), '<<FIM>>', c_fim);
    v_sql := REPLACE(v_sql, '<<MARCA>>', v_marca);
    v_sql := REPLACE(v_sql, '<<HINT>>', p_hint || CASE WHEN p_plano THEN ' GATHER_PLAN_STATISTICS' END);

    v_blocos := contador('session logical reads');
    v_disco  := contador('physical reads');
    v_cpu    := DBMS_UTILITY.GET_CPU_TIME;
    v_inicio := DBMS_UTILITY.GET_TIME;

    v_cursor := DBMS_SQL.OPEN_CURSOR;
    DBMS_SQL.PARSE(v_cursor, v_sql, DBMS_SQL.NATIVE);
    DBMS_SQL.DESCRIBE_COLUMNS(v_cursor, v_colunas, v_desc);
    FOR i IN 1 .. v_colunas LOOP
      IF v_desc(i).col_type = 2 THEN
        v_somas(v_desc(i).col_name) := 0;
        DBMS_SQL.DEFINE_COLUMN(v_cursor, i, v_numero);
      ELSE
        DBMS_SQL.DEFINE_COLUMN(v_cursor, i, v_texto, 4000);
      END IF;
    END LOOP;
    v_nada := DBMS_SQL.EXECUTE(v_cursor);
    WHILE DBMS_SQL.FETCH_ROWS(v_cursor) > 0 LOOP
      v_linhas := v_linhas + 1;
      FOR i IN 1 .. v_colunas LOOP
        IF v_desc(i).col_type = 2 THEN
          DBMS_SQL.COLUMN_VALUE(v_cursor, i, v_numero);
          v_somas(v_desc(i).col_name) := v_somas(v_desc(i).col_name) + NVL(v_numero, 0);
        ELSE
          DBMS_SQL.COLUMN_VALUE(v_cursor, i, v_texto);
        END IF;
      END LOOP;
    END LOOP;
    v_tempo  := (DBMS_UTILITY.GET_TIME - v_inicio) / 100;
    v_cpu    := (DBMS_UTILITY.GET_CPU_TIME - v_cpu) / 100;
    v_blocos := contador('session logical reads') - v_blocos;
    v_disco  := contador('physical reads') - v_disco;
    DBMS_SQL.CLOSE_CURSOR(v_cursor);
    IF p_plano THEN guardar_plano(p_rotulo, v_marca); END IF;

    v_nome := v_somas.FIRST;
    WHILE v_nome IS NOT NULL LOOP
      IF SUBSTR(v_nome, 1, 2) = 'I_' THEN
        v_infos := v_infos || '   ' || LOWER(SUBSTR(v_nome, 3)) || '=' || numero(v_somas(v_nome));
      ELSIF SUBSTR(v_nome, 1, 2) = 'M_' THEN
        v_compara := TRUE;
        IF v_base.EXISTS(v_nome) AND ABS(v_base(v_nome) - v_somas(v_nome)) > 0.005 THEN
          v_difere := v_difere || CHR(10) || '        ' || RPAD(SUBSTR(v_nome, 3), 12) || ' hoje=' || numero(v_base(v_nome)) ||
                      '   aqui=' || numero(v_somas(v_nome)) || '   diferenca=' || numero(v_somas(v_nome) - v_base(v_nome));
        END IF;
      END IF;
      v_nome := v_somas.NEXT(v_nome);
    END LOOP;
    IF v_compara AND v_base.COUNT = 0 THEN
      v_base  := v_somas;
      v_infos := v_infos || '   itens=' || numero(v_somas('M_ITENS')) || '   (referencia)';
    ELSIF v_compara THEN
      v_infos := v_infos || '   ' || CASE WHEN v_difere IS NULL THEN 'IGUAL' ELSE 'DIFERE' END;
    END IF;

    diga(RPAD(p_rotulo, 38) || LPAD(TO_CHAR(v_tempo, 'FM999990.00'), 9) || ' s   cpu=' || TO_CHAR(v_cpu, 'FM999990.00') ||
         '   blocos=' || NVL(TO_CHAR(v_blocos), '?') || '   do disco=' || NVL(TO_CHAR(v_disco), '?') ||
         '   linhas=' || v_linhas || v_infos || v_difere);
  EXCEPTION
    WHEN OTHERS THEN
      diga(RPAD(p_rotulo, 38) || ' ERRO: ' || SQLERRM);
      IF v_cursor IS NOT NULL AND DBMS_SQL.IS_OPEN(v_cursor) THEN DBMS_SQL.CLOSE_CURSOR(v_cursor); END IF;
  END;

  PROCEDURE inventario IS
    TYPE t_dois IS RECORD (nome VARCHAR2(128), valor VARCHAR2(4000));
    v_dois   t_dois;
    v_cursor SYS_REFCURSOR;
  BEGIN
    diga('0  AS TABELAS');
    FOR t IN (SELECT owner, table_name, num_rows, blocks, last_analyzed, partitioned
                FROM all_tables
               WHERE table_name IN ('PCNFSAID','PCMOV','PCMOVCOMPLE','PCNFENT','PCPEDC','PCCLIENT','PCPRODUT','PCPRODFILIAL',
                                    'PCFORNEC','PCUSUARI','PCCARREG','PCPRACA','PCCIDADE','PCREGIAO','PCPLPAG')
               ORDER BY blocks DESC NULLS LAST) LOOP
      diga('   ' || RPAD(t.owner || '.' || t.table_name, 32) || ' linhas=' || RPAD(NVL(TO_CHAR(t.num_rows), '?'), 12) ||
           ' blocos=' || RPAD(NVL(TO_CHAR(t.blocks), '?'), 10) || ' estatistica de ' ||
           NVL(TO_CHAR(t.last_analyzed, 'dd/mm/yyyy'), 'nunca') || '   particionada=' || t.partitioned);
    END LOOP;
    FOR p IN (SELECT t.owner, t.table_name, t.partitioning_type, t.partition_count, k.column_name
                FROM all_part_tables t, all_part_key_columns k
               WHERE k.owner = t.owner AND k.name = t.table_name AND TRIM(k.object_type) = 'TABLE'
                 AND t.table_name IN ('PCNFSAID','PCMOV','PCMOVCOMPLE')
               ORDER BY t.table_name, k.column_position) LOOP
      diga('   particao de ' || p.table_name || ': ' || p.partitioning_type || ' por ' || p.column_name || ', ' || p.partition_count || ' partes');
    END LOOP;
    diga('0  OS INDICES');
    FOR i IN (SELECT i.table_name, i.index_name, i.uniqueness, i.clustering_factor, i.partitioned, i.status,
                     (SELECT LISTAGG(c.column_name, ', ') WITHIN GROUP (ORDER BY c.column_position)
                        FROM all_ind_columns c
                       WHERE c.index_owner = i.owner AND c.index_name = i.index_name) colunas
                FROM all_indexes i
               WHERE i.table_name IN ('PCNFSAID','PCMOV','PCMOVCOMPLE')
               ORDER BY i.table_name, i.index_name) LOOP
      diga('   ' || RPAD(i.table_name, 13) || RPAD(i.index_name, 32) || RPAD(i.uniqueness, 11) || ' (' || i.colunas || ')  espalhamento=' ||
           i.clustering_factor || CASE WHEN i.partitioned = 'YES' THEN '  particionado' END ||
           CASE WHEN i.status NOT IN ('VALID','N/A') THEN '  ' || i.status END);
    END LOOP;
    diga('0  A MEMORIA DO BANCO');
    BEGIN
      OPEN v_cursor FOR
        'SELECT name, display_value FROM v$parameter WHERE name IN (''sga_target'',''db_cache_size'',''memory_target'',' ||
        '''pga_aggregate_target'',''cpu_count'',''optimizer_index_cost_adj'',''optimizer_index_caching'',''db_block_size'') ORDER BY name';
      LOOP
        FETCH v_cursor INTO v_dois;
        EXIT WHEN v_cursor%NOTFOUND;
        diga('   ' || v_dois.nome || ' = ' || v_dois.valor);
      END LOOP;
      CLOSE v_cursor;
    EXCEPTION
      WHEN OTHERS THEN diga('   sem leitura da V$PARAMETER: ' || SQLERRM);
    END;
  EXCEPTION
    WHEN OTHERS THEN diga('0  ERRO: ' || SQLERRM);
  END;
BEGIN
  SET TRANSACTION READ ONLY; -- a mesma foto para todas; falha se houver transacao aberta

  diga('rt34 - filiais ' || c_filiais || ', de ' || c_ini || ' a ' || c_fim || '  (' || TO_CHAR(SYSDATE, 'dd/mm/yyyy hh24:mi') || ')');
  inventario;

  v_hoje := q'~SELECT /*+ <<HINT>> */ /* <<MARCA>> */
       CODRCA, RCA, COUNT(*) AS M_ITENS,
       SUM(NUMDIAS) AS M_NUMDIAS,
       SUM(VLCUSTOFIN) AS M_VLCUSTOFIN,
       SUM(VLST) AS M_VLST,
       SUM(VLPIS) AS M_VLPIS,
       SUM(VLCOFINS) AS M_VLCOFINS,
       SUM(VLVENDA) AS M_VLVENDA,
       SUM(VLTABELA) AS M_VLTABELA,
       SUM(VLBONIFIC) AS M_VLBONIFIC,
       SUM(QDE) AS M_QDE,
       SUM(QDECX) AS M_QDECX,
       SUM(QDE_BNF) AS M_QDE_BNF,
       SUM(PESOBRUTO) AS M_PESOBRUTO
  FROM (
SELECT NFS.CODFILIAL,
                             NFS.DTSAIDA as data, DECODE (TO_CHAR (NFS.DTSAIDA, 'D'),1, 'Domingo',2, 'Segunda',3, 'Terça',4, 'Quarta',5, 'Quinta',6, 'Sexta',7, 'Sábado') as DIASEM,
                             Extract( MONTH FROM To_Date(NFS.DTSAIDA)) as REF,
                             Extract( YEAR FROM To_Date(NFS.DTSAIDA)) ano,
                             NFS.numped, NFS.numnota, NFS.NUMCAR, NFS.codemitente, EMIT.nome EMITENTE,
                             COMPR.matricula COD_COMPRADOR, COMPR.nome COMPRADOR,
                             FORN.codfornec, FORN.fornecedor,
                             CLIPRINC.codcli CODCLIPRINC, CLIPRINC.cliente CLIENTEPRINC,
                             CLI.codcli, CLI.cliente, Cli.CGCENT, CLI.LISTAPLPAG as CODCATCLI, CATCLI.Descricao as CategCli, CLi.BAIRROENT, RAMO.codativ CODRAMO, RAMO.ramo,
                             CID.codcidade, CID.nomecidade, PCA.codpraca, PCA.praca,
                             CAR.codmotorista, MOT.nome AS MOTORISTA,
                             REG.numregiao, REG.regiao, CID.uf,
                             ROTA.codrota, ROTA.descricao ROTA,
                             GA.codsupervisor AS CODGA, GA.nome GA, RCA.codusur AS CODRCA, RCA.nome RCA, RCA.CPF,
                             DEP.codepto, DEP.descricao DEPARTAMENTO, SEC.codsec, SEC.descricao AS SECAO, CAT.codcategoria, CAT.categoria, SUBCAT.codsubcategoria, SUBCAT.subcategoria,
                             MV.codprod, PROD.descricao PRODUTO, nvl(PF.CLASSE,PROD.classe) as classe, NFS.CODCOB, COB.COBRANCA, NFS.CONDVENDA, PL.CODPLPAG, PL.descricao PLANOPG,
                             DECODE(NVL(PED.ORIGEMPED,''),'R','BALCAO RESERVA','T','TELEMARKETING','F','FORCA DE VENDAS','B','BALCAO','W','WEB','NAO IDENTIFICADO') AS ORIGEMPED,
                             (NVL(PL.NUMDIAS,0)*  ((NVL(MV.PUNIT,0)+NVL(MV.pbonific,0)) * NVL(MV.QT,0))) NUMDIAS,
                            case when PROD.CODSEC = 1601 then 0 else  ( (decode(MV.custofin,0,MV.custofinest, MV.custofin)-nvl(MV.st,0)-nvl(MVC.vlfecp,0)) * MV.qt) end VLCUSTOFIN,
                             ( (nvl(MV.st,0)+nvl(MVC.vlfecp,0)) * MV.qt) VLST, 0 as VLST_DEV,
                             (  ( mv.VLPIS - (mv.custocont * mv.PERPIS/100) ) * MV.qt  ) as VLPIS, 0 AS VLPIS_dev,
                             (  ( mv.vlcofins - (mv.custocont * mv.PERCOFINS/100) ) * MV.qt ) as vlcofins, 0 AS vlcofins_dev,
                             ( ROUND(  DECODE(NFS.CONDVENDA , 4, (MV.punitcont * MV.qtcont) , (MV.punit * MV.qt))  ,2) ) as VLVENDA,
                             ( DECODE(NFS.CONDVENDA , 4, (MV.punitcont * MV.qtcont) , (MV.ptabela * MV.qt) ) ) as VLTABELA,
                             (DECODE(NFS.CONDVENDA , 5, MV.pbonific*MV.qt, 6, MV.pbonific*MV.qt, 11, MV.pbonific*MV.qt, 12,MV.pbonific*MV.qt, 0)) VLBONIFIC,
                             0 AS VLDEVOLUCAO, 0 AS VLCMVDEVOL, 0 as VLCUSTOREP,
                             FORNECPRINC.codfornec AS COD_FORN_PRINC, FORNECPRINC.fornecedor FORNEC_PRINC,
                             DIST.coddistrib, DIST.descricao as DESC_DISTRIB,
                             ger.codgerente, ger.nomegerente,  null as CODMOTIVO, null as MOTIVO, null as CULPARCA, cli.TIPOFJ,
                             ( DECODE(NFS.CONDVENDA , 4, MV.qtcont ,MV.qt ) ) AS QDE, ( ( DECODE(NFS.CONDVENDA , 4, MV.qtcont ,MV.qt ) ) / prod.qtunitcx) as QDECX, 0 as QDE_DEV,
                             (DECODE(NFS.CONDVENDA , 5, MV.qt, 6, MV.qt, 11, MV.qt, 12, MV.qt, 0)) QDE_BNF,  0 as QDE_EST,
                             (( DECODE(NFS.CONDVENDA , 4, MV.qtcont ,MV.qt ) ) *  PROD.pesobruto) as pesobruto , PROD.qtunit, PROD.qtunitcx
                        FROM PCNFSAID   NFS, PCUSUARI   RCA, PCSUPERV   GA, PCPLPAG   PL,
                             PCCLIENT   CLI, PCMOV MV, PCMOVCOMPLE MVC, PCPRODUT   PROD, PCPRODFILIAL PF,
                             PCFORNEC   FORN, PCEMPR   COMPR, PCCLIENT   CLIPRINC, PCCIDADE   cid,
                             PCPRACA   PCA, PCREGIAO   REG, PCROTAEXP   ROTA,
                             PCDEPTO   DEP, PCSECAO   SEC, PCCATEGORIA   CAT, PCSUBCATEGORIA   SUBCAT,
                             PCATIVI   RAMO, PCEMPR   EMIT, PCCARREG   CAR, PCEMPR   MOT, PCPEDC   PED,
                             PCFORNEC  FORNECPRINC, PCDISTRIB  dist, PCGERENTE  GER, PCCOB  COB, TAB_CATEGORIA_CLI CATCLI
                       WHERE NFS.CODUSUR       = RCA.CODUSUR
                         AND RCA.CODSUPERVISOR = GA.CODSUPERVISOR
                         AND NFS.CODPLPAG      = PL.CODPLPAG
                         AND NFS.CODCLI        = CLI.CODCLI
                         AND CLI.codatv1       = RAMO.codativ
                         AND NFS.numnota       = MV.numnota
                         AND NFS.numtransvenda = MV.numtransvenda
                         AND NFS.codemitente   = EMIT.matricula (+)
                         AND NFS.CODCOB        = COB.codcob (+)
                         AND NFS.numcar        = CAR.numcar (+)
                         AND CAR.codmotorista  = MOT.matricula (+)
                         AND FORN.codfornecprinc = FORNECPRINC.codfornec (+)
                         AND PROD.coddistrib    = DIST.coddistrib (+)
                         AND GA.codgerente      = GER.codgerente (+)
                         AND PROD.codprod      = MV.codprod
                         AND mv.numtransitem   = mvc.numtransitem (+)
                         AND PROD.codfornec    = FORN.codfornec
                         AND nvl(PF.CODCOMPRADOR,FORN.codcomprador) = COMPR.matricula
                         AND MV.CODPROD        = PF.CODPROD
                         AND NFS.CODFILIAL     = PF.CODFILIAL
                         AND CLI.codcliprinc   = CLIPRINC.codcli
                         AND CLI.codcidade     = CID.codcidade
                         AND CLI.codpraca      = PCA.codpraca
                         AND MV.numregiao      = REG.numregiao
                         AND PCA.rota          = ROTA.codrota
                         AND NFS.CODFILIAL     IN (<<FILIAIS>>)
                         And (( CLI.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil IN (<<FILIAIS>>) AND mostra_dre = 'N')) OR ( CLI.CodCliPrinc is null ) OR (NFS.CONDVENDA in (5,10)) )
                         AND PROD.codepto      = DEP.codepto
                         AND PROD.codsec       = SEC.codsec (+)
                         AND PROD.codcategoria = CAT.codcategoria (+)
                         AND PROD.codsubcategoria = SUBCAT.codsubcategoria (+)
                         AND PROD.codcategoria = SUBCAT.codcategoria (+)
                         AND NFS.numped        = PED.numped (+)
                         AND CLI.LISTAPLPAG    = CATCLI.SIGLA (+)
                         AND ( (NVL(NFS.VLTABELA,0) > 0) OR (NVL(NFS.VLTOTGER,0) > 0)  OR (NVL(NFS.VLTOTAL,0) > 0) OR (NVL(NFS.VLCUSTOFIN,0) > 0) )
                         AND MV.DTCANCEL  IS NULL
                         AND NFS.DTCANCEL IS NULL
                         AND MV.CODFISCAL IN (5102,5502,5114,5115,5403,6403,5405,5117,5119,5910,5922,6108,6922,6102,6114,6115,6117,6119,6404,6910)
                         AND NFS.CONDVENDA IN ('1','3','5','6','8')
                         AND NFS.DTSAIDA >= To_Date('<<INI>>','dd/mm/yyyy')
                         AND NFS.DTSAIDA <= To_Date('<<FIM>>','dd/mm/yyyy')
  AND prod.CODSEC <> 1601
  )
 GROUP BY CODRCA, RCA~';

  v_fatos := q'~SELECT /*+ <<HINT>> */ /* <<MARCA>> */
       NFS.CODUSUR AS CODRCA, COUNT(*) AS M_ITENS,
       SUM((NVL(PL.NUMDIAS,0)*  ((NVL(MV.PUNIT,0)+NVL(MV.pbonific,0)) * NVL(MV.QT,0)))) AS M_NUMDIAS,
       SUM(case when PROD.CODSEC = 1601 then 0 else  ( (decode(MV.custofin,0,MV.custofinest, MV.custofin)-nvl(MV.st,0)-nvl(MVC.vlfecp,0)) * MV.qt) end) AS M_VLCUSTOFIN,
       SUM(( (nvl(MV.st,0)+nvl(MVC.vlfecp,0)) * MV.qt)) AS M_VLST,
       SUM((  ( mv.VLPIS - (mv.custocont * mv.PERPIS/100) ) * MV.qt  )) AS M_VLPIS,
       SUM((  ( mv.vlcofins - (mv.custocont * mv.PERCOFINS/100) ) * MV.qt )) AS M_VLCOFINS,
       SUM(( ROUND(  DECODE(NFS.CONDVENDA , 4, (MV.punitcont * MV.qtcont) , (MV.punit * MV.qt))  ,2) )) AS M_VLVENDA,
       SUM(( DECODE(NFS.CONDVENDA , 4, (MV.punitcont * MV.qtcont) , (MV.ptabela * MV.qt) ) )) AS M_VLTABELA,
       SUM((DECODE(NFS.CONDVENDA , 5, MV.pbonific*MV.qt, 6, MV.pbonific*MV.qt, 11, MV.pbonific*MV.qt, 12,MV.pbonific*MV.qt, 0))) AS M_VLBONIFIC,
       SUM(( DECODE(NFS.CONDVENDA , 4, MV.qtcont ,MV.qt ) )) AS M_QDE,
       SUM(( ( DECODE(NFS.CONDVENDA , 4, MV.qtcont ,MV.qt ) ) / prod.qtunitcx)) AS M_QDECX,
       SUM((DECODE(NFS.CONDVENDA , 5, MV.qt, 6, MV.qt, 11, MV.qt, 12, MV.qt, 0))) AS M_QDE_BNF,
       SUM((( DECODE(NFS.CONDVENDA , 4, MV.qtcont ,MV.qt ) ) *  PROD.pesobruto)) AS M_PESOBRUTO
  FROM PCNFSAID NFS, PCMOV MV, PCMOVCOMPLE MVC, PCPRODUT PROD, PCPLPAG PL
 WHERE NFS.numnota       = MV.numnota
   AND NFS.numtransvenda = MV.numtransvenda
   AND mv.numtransitem   = mvc.numtransitem (+)
   AND PROD.codprod      = MV.codprod
   AND NFS.CODPLPAG      = PL.CODPLPAG
   AND NFS.CODFILIAL     IN (<<FILIAIS>>)
   AND ( (NVL(NFS.VLTABELA,0) > 0) OR (NVL(NFS.VLTOTGER,0) > 0)  OR (NVL(NFS.VLTOTAL,0) > 0) OR (NVL(NFS.VLCUSTOFIN,0) > 0) )
   AND NFS.DTCANCEL IS NULL
   AND NFS.CONDVENDA IN ('1','3','5','6','8')
   AND NFS.DTSAIDA >= To_Date('<<INI>>','dd/mm/yyyy')
   AND NFS.DTSAIDA <= To_Date('<<FIM>>','dd/mm/yyyy')
   AND MV.DTCANCEL  IS NULL
   AND MV.CODFISCAL IN (5102,5502,5114,5115,5403,6403,5405,5117,5119,5910,5922,6108,6922,6102,6114,6115,6117,6119,6404,6910)
   AND prod.CODSEC <> 1601
 GROUP BY NFS.CODUSUR~';

  v_partes := q'~SELECT /*+ <<HINT>> LEADING(NFS MV MVC) USE_HASH(CP) USE_HASH(CC) USE_HASH(CR) USE_HASH(PL) USE_HASH(REG)
           NO_PUSH_PRED(CP) NO_PUSH_PRED(CC) NO_PUSH_PRED(CR) */ /* <<MARCA>> */
       CR.CODRCA, CR.RCA, COUNT(*) AS M_ITENS,
       SUM((NVL(PL.NUMDIAS,0)*  ((NVL(MV.PUNIT,0)+NVL(MV.pbonific,0)) * NVL(MV.QT,0)))) AS M_NUMDIAS,
       SUM(case when CP.CODSEC = 1601 then 0 else  ( (decode(MV.custofin,0,MV.custofinest, MV.custofin)-nvl(MV.st,0)-nvl(MVC.vlfecp,0)) * MV.qt) end) AS M_VLCUSTOFIN,
       SUM(( (nvl(MV.st,0)+nvl(MVC.vlfecp,0)) * MV.qt)) AS M_VLST,
       SUM((  ( mv.VLPIS - (mv.custocont * mv.PERPIS/100) ) * MV.qt  )) AS M_VLPIS,
       SUM((  ( mv.vlcofins - (mv.custocont * mv.PERCOFINS/100) ) * MV.qt )) AS M_VLCOFINS,
       SUM(( ROUND(  DECODE(NFS.CONDVENDA , 4, (MV.punitcont * MV.qtcont) , (MV.punit * MV.qt))  ,2) )) AS M_VLVENDA,
       SUM(( DECODE(NFS.CONDVENDA , 4, (MV.punitcont * MV.qtcont) , (MV.ptabela * MV.qt) ) )) AS M_VLTABELA,
       SUM((DECODE(NFS.CONDVENDA , 5, MV.pbonific*MV.qt, 6, MV.pbonific*MV.qt, 11, MV.pbonific*MV.qt, 12,MV.pbonific*MV.qt, 0))) AS M_VLBONIFIC,
       SUM(( DECODE(NFS.CONDVENDA , 4, MV.qtcont ,MV.qt ) )) AS M_QDE,
       SUM(( ( DECODE(NFS.CONDVENDA , 4, MV.qtcont ,MV.qt ) ) / CP.qtunitcx)) AS M_QDECX,
       SUM((DECODE(NFS.CONDVENDA , 5, MV.qt, 6, MV.qt, 11, MV.qt, 12, MV.qt, 0))) AS M_QDE_BNF,
       SUM((( DECODE(NFS.CONDVENDA , 4, MV.qtcont ,MV.qt ) ) *  CP.pesobruto)) AS M_PESOBRUTO
  FROM PCNFSAID NFS, PCMOV MV, PCMOVCOMPLE MVC, PCPLPAG PL, PCREGIAO REG,
       (SELECT /*+ NO_MERGE */
               PF.CODFILIAL, PROD.CODPROD, PROD.CODSEC, PROD.qtunit, PROD.qtunitcx, PROD.pesobruto,
               PROD.descricao PRODUTO, nvl(PF.CLASSE,PROD.classe) as classe,
               FORN.codfornec, FORN.fornecedor, COMPR.matricula COD_COMPRADOR, COMPR.nome COMPRADOR,
               DEP.codepto, DEP.descricao DEPARTAMENTO, SEC.descricao AS SECAO,
               CAT.codcategoria, CAT.categoria, SUBCAT.codsubcategoria, SUBCAT.subcategoria,
               FORNECPRINC.codfornec AS COD_FORN_PRINC, FORNECPRINC.fornecedor FORNEC_PRINC,
               DIST.coddistrib, DIST.descricao as DESC_DISTRIB
          FROM PCPRODUT PROD, PCPRODFILIAL PF, PCFORNEC FORN, PCEMPR COMPR, PCDEPTO DEP, PCSECAO SEC,
               PCCATEGORIA CAT, PCSUBCATEGORIA SUBCAT, PCFORNEC FORNECPRINC, PCDISTRIB DIST
         WHERE PROD.CODPROD       = PF.CODPROD
           AND PF.CODFILIAL      IN (<<FILIAIS>>)
           AND PROD.codfornec    = FORN.codfornec
           AND nvl(PF.CODCOMPRADOR,FORN.codcomprador) = COMPR.matricula
           AND PROD.codepto      = DEP.codepto
           AND PROD.codsec       = SEC.codsec (+)
           AND PROD.codcategoria = CAT.codcategoria (+)
           AND PROD.codsubcategoria = SUBCAT.codsubcategoria (+)
           AND PROD.codcategoria = SUBCAT.codcategoria (+)
           AND FORN.codfornecprinc = FORNECPRINC.codfornec (+)
           AND PROD.coddistrib    = DIST.coddistrib (+)
           AND prod.CODSEC <> 1601) CP,
       (SELECT /*+ NO_MERGE */
               CLI.codcli, CLI.cliente, Cli.CGCENT, CLI.LISTAPLPAG as CODCATCLI, CATCLI.Descricao as CategCli, CLi.BAIRROENT,
               RAMO.codativ CODRAMO, RAMO.ramo, CLIPRINC.codcli CODCLIPRINC, CLIPRINC.cliente CLIENTEPRINC,
               CID.codcidade, CID.nomecidade, CID.uf, PCA.codpraca, PCA.praca, ROTA.codrota, ROTA.descricao ROTA, cli.TIPOFJ,
               DECODE(ESP.codcli, NULL, 'S', 'N') AS ENTRA
          FROM PCCLIENT CLI, PCATIVI RAMO, PCCLIENT CLIPRINC, PCCIDADE CID, PCPRACA PCA, PCROTAEXP ROTA, TAB_CATEGORIA_CLI CATCLI,
               (select 0 as codcli from dual union select codcli from cliente_especial where codfil IN (<<FILIAIS>>) AND mostra_dre = 'N') ESP
         WHERE CLI.codatv1       = RAMO.codativ
           AND CLI.codcliprinc   = CLIPRINC.codcli
           AND CLI.codcidade     = CID.codcidade
           AND CLI.codpraca      = PCA.codpraca
           AND PCA.rota          = ROTA.codrota
           AND CLI.LISTAPLPAG    = CATCLI.SIGLA (+)
           AND CLI.codcliprinc   = ESP.codcli (+)) CC,
       (SELECT /*+ NO_MERGE */
               RCA.codusur AS CODRCA, RCA.nome RCA, RCA.CPF, GA.codsupervisor AS CODGA, GA.nome GA, ger.codgerente, ger.nomegerente
          FROM PCUSUARI RCA, PCSUPERV GA, PCGERENTE GER
         WHERE RCA.CODSUPERVISOR = GA.CODSUPERVISOR
           AND GA.codgerente      = GER.codgerente (+)) CR
 WHERE NFS.numnota       = MV.numnota
   AND NFS.numtransvenda = MV.numtransvenda
   AND mv.numtransitem   = mvc.numtransitem (+)
   AND NFS.CODPLPAG      = PL.CODPLPAG
   AND MV.numregiao      = REG.numregiao
   AND MV.CODPROD        = CP.CODPROD
   AND NFS.CODFILIAL     = CP.CODFILIAL
   AND NFS.CODCLI        = CC.codcli
   AND NFS.CODUSUR       = CR.CODRCA
   AND NFS.CODFILIAL     IN (<<FILIAIS>>)
   AND ( (NVL(NFS.VLTABELA,0) > 0) OR (NVL(NFS.VLTOTGER,0) > 0)  OR (NVL(NFS.VLTOTAL,0) > 0) OR (NVL(NFS.VLCUSTOFIN,0) > 0) )
   AND NFS.DTCANCEL IS NULL
   AND NFS.CONDVENDA IN ('1','3','5','6','8')
   AND NFS.DTSAIDA >= To_Date('<<INI>>','dd/mm/yyyy')
   AND NFS.DTSAIDA <= To_Date('<<FIM>>','dd/mm/yyyy')
   AND MV.DTCANCEL  IS NULL
   AND MV.CODFISCAL IN (5102,5502,5114,5115,5403,6403,5405,5117,5119,5910,5922,6108,6922,6102,6114,6115,6117,6119,6404,6910)
   AND ( CC.ENTRA = 'S' OR NFS.CONDVENDA in (5,10) )
 GROUP BY CR.CODRCA, CR.RCA~';

  diga('PRIMEIRA VOLTA');
  medir('1   como e hoje, 30 tabelas', v_hoje, '', TRUE);
  medir('1P  como e hoje, 4 processos', v_hoje, 'PARALLEL(4)');

  medir('2   so as notas', q'~SELECT COUNT(*) AS I_NOTAS, SUM(NFS.VLTOTAL) AS I_VLTOTAL
  FROM PCNFSAID NFS
 WHERE NFS.CODFILIAL     IN (<<FILIAIS>>)
   AND ( (NVL(NFS.VLTABELA,0) > 0) OR (NVL(NFS.VLTOTGER,0) > 0)  OR (NVL(NFS.VLTOTAL,0) > 0) OR (NVL(NFS.VLCUSTOFIN,0) > 0) )
   AND NFS.DTCANCEL IS NULL
   AND NFS.CONDVENDA IN ('1','3','5','6','8')
   AND NFS.DTSAIDA >= To_Date('<<INI>>','dd/mm/yyyy')
   AND NFS.DTSAIDA <= To_Date('<<FIM>>','dd/mm/yyyy')~');

  medir('3   notas + itens', q'~SELECT COUNT(*) AS I_ITENS, SUM(MV.punit * MV.qt) AS I_VENDA
  FROM PCNFSAID NFS, PCMOV MV
 WHERE NFS.numnota       = MV.numnota
   AND NFS.numtransvenda = MV.numtransvenda
   AND NFS.CODFILIAL     IN (<<FILIAIS>>)
   AND ( (NVL(NFS.VLTABELA,0) > 0) OR (NVL(NFS.VLTOTGER,0) > 0)  OR (NVL(NFS.VLTOTAL,0) > 0) OR (NVL(NFS.VLCUSTOFIN,0) > 0) )
   AND NFS.DTCANCEL IS NULL
   AND NFS.CONDVENDA IN ('1','3','5','6','8')
   AND NFS.DTSAIDA >= To_Date('<<INI>>','dd/mm/yyyy')
   AND NFS.DTSAIDA <= To_Date('<<FIM>>','dd/mm/yyyy')
   AND MV.DTCANCEL  IS NULL
   AND MV.CODFISCAL IN (5102,5502,5114,5115,5403,6403,5405,5117,5119,5910,5922,6108,6922,6102,6114,6115,6117,6119,6404,6910)~');

  medir('3b  data e filial do item', q'~SELECT COUNT(*) AS I_ITENS,
       SUM(CASE WHEN TRUNC(MV.DTMOV) = TRUNC(NFS.DTSAIDA) THEN 1 ELSE 0 END) AS I_MESMA_DATA,
       MIN(MV.DTMOV - NFS.DTSAIDA) AS I_DIAS_MENOR, MAX(MV.DTMOV - NFS.DTSAIDA) AS I_DIAS_MAIOR,
       SUM(CASE WHEN MV.CODFILIAL = NFS.CODFILIAL THEN 1 ELSE 0 END) AS I_MESMA_FILIAL
  FROM PCNFSAID NFS, PCMOV MV
 WHERE NFS.numnota       = MV.numnota
   AND NFS.numtransvenda = MV.numtransvenda
   AND NFS.CODFILIAL     IN (<<FILIAIS>>)
   AND ( (NVL(NFS.VLTABELA,0) > 0) OR (NVL(NFS.VLTOTGER,0) > 0)  OR (NVL(NFS.VLTOTAL,0) > 0) OR (NVL(NFS.VLCUSTOFIN,0) > 0) )
   AND NFS.DTCANCEL IS NULL
   AND NFS.CONDVENDA IN ('1','3','5','6','8')
   AND NFS.DTSAIDA >= To_Date('<<INI>>','dd/mm/yyyy')
   AND NFS.DTSAIDA <= To_Date('<<FIM>>','dd/mm/yyyy')
   AND MV.DTCANCEL  IS NULL
   AND MV.CODFISCAL IN (5102,5502,5114,5115,5403,6403,5405,5117,5119,5910,5922,6108,6922,6102,6114,6115,6117,6119,6404,6910)~');

  medir('4   os fatos, 5 tabelas', v_fatos);
  medir('4P  os fatos, 4 processos', v_fatos, 'PARALLEL(4)');

  medir('5   os fatos por codigo', q'~SELECT COUNT(*) AS I_LINHAS_PARA_A_API, SUM(ITENS) AS I_ITENS, SUM(F_VLVENDA) AS I_VENDA,
       SUM(F_CUSTO) + SUM(F_BASE_PRAZO) + SUM(F_VLST) + SUM(F_VLPIS) + SUM(F_VLCOFINS) + SUM(F_VLTABELA) +
       SUM(F_VLBONIFIC) + SUM(F_QDE) + SUM(F_QDE_BNF) AS I_RESTO
  FROM (
SELECT NFS.CODFILIAL, NFS.CODUSUR, NFS.CODPLPAG, NFS.CONDVENDA, NFS.CODCLI, MV.numregiao, MV.CODPROD, COUNT(*) AS ITENS,
       SUM(((NVL(MV.PUNIT,0)+NVL(MV.pbonific,0)) * NVL(MV.QT,0))) AS F_BASE_PRAZO,
       SUM(( (decode(MV.custofin,0,MV.custofinest, MV.custofin)-nvl(MV.st,0)-nvl(MVC.vlfecp,0)) * MV.qt)) AS F_CUSTO,
       SUM(( (nvl(MV.st,0)+nvl(MVC.vlfecp,0)) * MV.qt)) AS F_VLST,
       SUM((  ( mv.VLPIS - (mv.custocont * mv.PERPIS/100) ) * MV.qt  )) AS F_VLPIS,
       SUM((  ( mv.vlcofins - (mv.custocont * mv.PERCOFINS/100) ) * MV.qt )) AS F_VLCOFINS,
       SUM(( ROUND(  DECODE(NFS.CONDVENDA , 4, (MV.punitcont * MV.qtcont) , (MV.punit * MV.qt))  ,2) )) AS F_VLVENDA,
       SUM(( DECODE(NFS.CONDVENDA , 4, (MV.punitcont * MV.qtcont) , (MV.ptabela * MV.qt) ) )) AS F_VLTABELA,
       SUM((DECODE(NFS.CONDVENDA , 5, MV.pbonific*MV.qt, 6, MV.pbonific*MV.qt, 11, MV.pbonific*MV.qt, 12,MV.pbonific*MV.qt, 0))) AS F_VLBONIFIC,
       SUM(( DECODE(NFS.CONDVENDA , 4, MV.qtcont ,MV.qt ) )) AS F_QDE,
       SUM((DECODE(NFS.CONDVENDA , 5, MV.qt, 6, MV.qt, 11, MV.qt, 12, MV.qt, 0))) AS F_QDE_BNF
  FROM PCNFSAID NFS, PCMOV MV, PCMOVCOMPLE MVC
 WHERE NFS.numnota       = MV.numnota
   AND NFS.numtransvenda = MV.numtransvenda
   AND mv.numtransitem   = mvc.numtransitem (+)
   AND NFS.CODFILIAL     IN (<<FILIAIS>>)
   AND ( (NVL(NFS.VLTABELA,0) > 0) OR (NVL(NFS.VLTOTGER,0) > 0)  OR (NVL(NFS.VLTOTAL,0) > 0) OR (NVL(NFS.VLCUSTOFIN,0) > 0) )
   AND NFS.DTCANCEL IS NULL
   AND NFS.CONDVENDA IN ('1','3','5','6','8')
   AND NFS.DTSAIDA >= To_Date('<<INI>>','dd/mm/yyyy')
   AND NFS.DTSAIDA <= To_Date('<<FIM>>','dd/mm/yyyy')
   AND MV.DTCANCEL  IS NULL
   AND MV.CODFISCAL IN (5102,5502,5114,5115,5403,6403,5405,5117,5119,5910,5922,6108,6922,6102,6114,6115,6117,6119,6404,6910)
 GROUP BY NFS.CODFILIAL, NFS.CODUSUR, NFS.CODPLPAG, NFS.CONDVENDA, NFS.CODCLI, MV.numregiao, MV.CODPROD
  )~');

  medir('6   cadastro de produto', q'~SELECT COUNT(*) AS I_LINHAS, SUM(NVL(LENGTH(PRODUTO),0) + NVL(LENGTH(FORNECEDOR),0) + NVL(LENGTH(COMPRADOR),0) + NVL(LENGTH(DEPARTAMENTO),0) + NVL(LENGTH(SECAO),0) + NVL(LENGTH(CATEGORIA),0) + NVL(LENGTH(SUBCATEGORIA),0) + NVL(LENGTH(FORNEC_PRINC),0) + NVL(LENGTH(DESC_DISTRIB),0)) AS I_LETRAS
  FROM (
        SELECT /*+ NO_MERGE */
               PF.CODFILIAL, PROD.CODPROD, PROD.CODSEC, PROD.qtunit, PROD.qtunitcx, PROD.pesobruto,
               PROD.descricao PRODUTO, nvl(PF.CLASSE,PROD.classe) as classe,
               FORN.codfornec, FORN.fornecedor, COMPR.matricula COD_COMPRADOR, COMPR.nome COMPRADOR,
               DEP.codepto, DEP.descricao DEPARTAMENTO, SEC.descricao AS SECAO,
               CAT.codcategoria, CAT.categoria, SUBCAT.codsubcategoria, SUBCAT.subcategoria,
               FORNECPRINC.codfornec AS COD_FORN_PRINC, FORNECPRINC.fornecedor FORNEC_PRINC,
               DIST.coddistrib, DIST.descricao as DESC_DISTRIB
          FROM PCPRODUT PROD, PCPRODFILIAL PF, PCFORNEC FORN, PCEMPR COMPR, PCDEPTO DEP, PCSECAO SEC,
               PCCATEGORIA CAT, PCSUBCATEGORIA SUBCAT, PCFORNEC FORNECPRINC, PCDISTRIB DIST
         WHERE PROD.CODPROD       = PF.CODPROD
           AND PF.CODFILIAL      IN (<<FILIAIS>>)
           AND PROD.codfornec    = FORN.codfornec
           AND nvl(PF.CODCOMPRADOR,FORN.codcomprador) = COMPR.matricula
           AND PROD.codepto      = DEP.codepto
           AND PROD.codsec       = SEC.codsec (+)
           AND PROD.codcategoria = CAT.codcategoria (+)
           AND PROD.codsubcategoria = SUBCAT.codsubcategoria (+)
           AND PROD.codcategoria = SUBCAT.codcategoria (+)
           AND FORN.codfornecprinc = FORNECPRINC.codfornec (+)
           AND PROD.coddistrib    = DIST.coddistrib (+)
           AND prod.CODSEC <> 1601
       )~');

  medir('6   cadastro de cliente', q'~SELECT COUNT(*) AS I_LINHAS, SUM(NVL(LENGTH(CLIENTE),0) + NVL(LENGTH(CGCENT),0) + NVL(LENGTH(CATEGCLI),0) + NVL(LENGTH(BAIRROENT),0) + NVL(LENGTH(RAMO),0) + NVL(LENGTH(CLIENTEPRINC),0) + NVL(LENGTH(NOMECIDADE),0) + NVL(LENGTH(PRACA),0) + NVL(LENGTH(ROTA),0) + NVL(LENGTH(ENTRA),0)) AS I_LETRAS
  FROM (
        SELECT /*+ NO_MERGE */
               CLI.codcli, CLI.cliente, Cli.CGCENT, CLI.LISTAPLPAG as CODCATCLI, CATCLI.Descricao as CategCli, CLi.BAIRROENT,
               RAMO.codativ CODRAMO, RAMO.ramo, CLIPRINC.codcli CODCLIPRINC, CLIPRINC.cliente CLIENTEPRINC,
               CID.codcidade, CID.nomecidade, CID.uf, PCA.codpraca, PCA.praca, ROTA.codrota, ROTA.descricao ROTA, cli.TIPOFJ,
               DECODE(ESP.codcli, NULL, 'S', 'N') AS ENTRA
          FROM PCCLIENT CLI, PCATIVI RAMO, PCCLIENT CLIPRINC, PCCIDADE CID, PCPRACA PCA, PCROTAEXP ROTA, TAB_CATEGORIA_CLI CATCLI,
               (select 0 as codcli from dual union select codcli from cliente_especial where codfil IN (<<FILIAIS>>) AND mostra_dre = 'N') ESP
         WHERE CLI.codatv1       = RAMO.codativ
           AND CLI.codcliprinc   = CLIPRINC.codcli
           AND CLI.codcidade     = CID.codcidade
           AND CLI.codpraca      = PCA.codpraca
           AND PCA.rota          = ROTA.codrota
           AND CLI.LISTAPLPAG    = CATCLI.SIGLA (+)
           AND CLI.codcliprinc   = ESP.codcli (+)
       )~');

  medir('6   cadastro de RCA', q'~SELECT COUNT(*) AS I_LINHAS, SUM(NVL(LENGTH(RCA),0) + NVL(LENGTH(CPF),0) + NVL(LENGTH(GA),0) + NVL(LENGTH(NOMEGERENTE),0)) AS I_LETRAS
  FROM (
        SELECT /*+ NO_MERGE */
               RCA.codusur AS CODRCA, RCA.nome RCA, RCA.CPF, GA.codsupervisor AS CODGA, GA.nome GA, ger.codgerente, ger.nomegerente
          FROM PCUSUARI RCA, PCSUPERV GA, PCGERENTE GER
         WHERE RCA.CODSUPERVISOR = GA.CODSUPERVISOR
           AND GA.codgerente      = GER.codgerente (+)
       )~');

  medir('7   em partes', v_partes, '', TRUE);
  medir('7P  em partes, 4 processos', v_partes, 'PARALLEL(4)');

  diga('SEGUNDA VOLTA, AO CONTRARIO');
  medir('7P  em partes, 4 processos', v_partes, 'PARALLEL(4)');
  medir('7   em partes', v_partes);
  medir('4P  os fatos, 4 processos', v_fatos, 'PARALLEL(4)');
  medir('4   os fatos, 5 tabelas', v_fatos);
  medir('1P  como e hoje, 4 processos', v_hoje, 'PARALLEL(4)');
  medir('1   como e hoje, 30 tabelas', v_hoje);

  FOR i IN 1 .. v_planos.COUNT LOOP
    diga(v_planos(i));
  END LOOP;
  COMMIT; -- encerra a transacao de leitura; nao ha nada gravado
EXCEPTION
  WHEN e_transacao THEN
    diga('Ha uma transacao aberta nesta planilha. Abra uma nova conexao e rode la.');
  WHEN OTHERS THEN
    COMMIT;
    diga('ERRO: ' || SQLERRM);
END;
/
