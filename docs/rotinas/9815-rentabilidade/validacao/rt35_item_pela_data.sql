-- rt35 — E se o Oracle ler os itens direto pelo mês, em vez de nota por nota?
--
-- POR QUE EXISTE
--   O rt34 mostrou que, com os dados fora da memória, 71 dos 79 s da execução são de duas tabelas: 44 s
--   na PCMOV e 27 s na PCMOVCOMPLE. A PCMOV é dividida pela data (DTMOV), mas a consulta das vendas não diz
--   a data do item: o Oracle procura os itens nota por nota, espalhados numa tabela de 100 milhões de linhas.
--   No rt34 os 276.896 itens têm a MESMA data da nota. Dizendo a data, ele pode ler só o período.
--
-- O QUE RODA
--   0    como a PCMOV é dividida, o tamanho dos meses e a memória do banco       na hora
--   A    agosto,  filial 7      N1 primeiro (a frio), depois hoje
--   B    julho,   filial 7      N4 primeiro (a frio), depois hoje
--   C    junho,   filial 7      hoje primeiro (a frio), depois P4 e N4
--   D    set a nov, 8 filiais   N4 primeiro (a frio), depois P4, hoje como a API manda, e N4 de novo (R58)
--   E    conferências: o complemento, a devolução e o ano inteiro
--     hoje   a consulta de hoje, 30 tabelas (no D, com o paralelo preso às tabelas, como a API faz)
--     P4     em partes, itens nota por nota, 4 processos
--     N1     em partes, itens pelo mês, 1 processo
--     N4     em partes, itens pelo mês, 4 processos
--   No fim, o caminho que o Oracle usou no N1 e no N4.
--
-- QUANTO CUSTA
--   Só lê: não grava nada. Estimativa de 10 a 15 minutos. Os testes com 4 processos costumam usar 8 no
--   servidor: rode fora do horário de pico.
--
-- COMO RODAR
--   Como script (F5 no SQL Developer), com o usuário da API (EPCTI), numa planilha SEM transação aberta.
--   A saída só aparece no fim. Uma linha com ERRO não para as outras.
--
-- O QUE DEVOLVER: a saída inteira, inclusive o caminho no fim, como texto.
--
-- COMO LER
--   IGUAL          os valores batem com a primeira consulta do mesmo recorte.
--   A frio só vale a PRIMEIRA consulta de cada recorte: as seguintes aproveitam o que ela leu. Compare
--                  o N1 do A e o N4 do B com o hoje do C, que são meses diferentes: veja também itens=.
--   preparo=       o tempo do Oracle escolhendo o caminho, antes de ler qualquer dado.
--   outra_data=0   no ano inteiro: dizer a data do item não perde venda nenhuma. Diferente de zero: a
--                  consulta nova precisa de folga nas datas, e outro_mes diz de quanto.
--   fecp_sem_st=0  o complemento só importa em item com ST, e dá para pensar em ler só esses.
--
-- RESULTADO (29/12/2026 11:32)
--   Todos os valores IGUAIS. Um mês da filial 7, a frio: 14,8 s no N4 (julho) contra 122,8 s na consulta de hoje
--   (junho); com os dados em memória, 6,2 a 8,3 s contra 13,2 s. No D: 77,5 e 93,5 s contra 137,4 s.
--   O preparo cai de 7 a 9 s para 2 s. Com o paralelo preso às 30 tabelas, o de hoje leva 40 s só no preparo.
--   E1: 18 itens têm FECP sem ter ST. O complemento precisa ser lido em todos os itens.
--   E2: 25.386 itens de devolução, todos com a data da nota de entrada.
--   E3: 5.512.051 itens de venda, de janeiro a novembro, nenhum com data diferente da nota.
--   Falta saber quando não compensa: poucos dias, filtro que devolve pouco. É a rt36.
--
-- Os trechos de SQL saíram da consulta oficial do R01, por um gerador. Não edite à mão.

SET SERVEROUTPUT ON SIZE UNLIMITED
SET DEFINE OFF
SET LINESIZE 300

DECLARE
  c_tabelas CONSTANT VARCHAR2(400) :=
    'NFS RCA GA PL CLI MV MVC PROD PF FORN COMPR CLIPRINC CID PCA REG ROTA DEP SEC CAT SUBCAT ' ||
    'RAMO EMIT CAR MOT PED FORNECPRINC DIST GER COB CATCLI';
  c_rodada  CONSTANT VARCHAR2(20) := TO_CHAR(SYSDATE, 'HH24MISS');
  v_filiais VARCHAR2(200);
  v_ini     VARCHAR2(10);
  v_fim     VARCHAR2(10);

  TYPE t_valores IS TABLE OF NUMBER INDEX BY VARCHAR2(128);
  TYPE t_textos  IS TABLE OF VARCHAR2(4000) INDEX BY PLS_INTEGER;
  v_base      t_valores;
  v_planos    t_textos;
  v_hoje      VARCHAR2(32767);
  v_partes    VARCHAR2(32767);
  v_pela_nota VARCHAR2(32767);
  v_pela_data VARCHAR2(32767);
  v_da_api    VARCHAR2(1000);
  v_quatro    CONSTANT VARCHAR2(100) := 'PARALLEL(NFS 4) PARALLEL(MV 4) PARALLEL(MVC 4)';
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
      'SELECT plan_table_output FROM TABLE(DBMS_XPLAN.DISPLAY_CURSOR(:1, :2, ''ALLSTATS +PARTITION''))'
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

  -- Roda e lê linha a linha, como a API. Colunas M_ são comparadas com a primeira do recorte; I_ só aparecem.
  PROCEDURE medir(p_rotulo VARCHAR2, p_sql VARCHAR2, p_hint VARCHAR2 DEFAULT '', p_plano BOOLEAN DEFAULT FALSE) IS
    v_sql     VARCHAR2(32767);
    -- a mesma marca na rodada inteira: a 2ª vez do mesmo texto aproveita o preparo, como na API
    v_marca   VARCHAR2(60) := 'rt35_' || c_rodada || CASE WHEN p_plano THEN '_' || TO_CHAR(SYSTIMESTAMP, 'HH24MISSFF3') END;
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
    v_preparo NUMBER;
  BEGIN
    v_sql := REPLACE(REPLACE(REPLACE(p_sql, '<<FILIAIS>>', v_filiais), '<<INI>>', v_ini), '<<FIM>>', v_fim);
    v_sql := REPLACE(v_sql, '<<MARCA>>', v_marca);
    v_sql := REPLACE(v_sql, '<<HINT>>', p_hint || CASE WHEN p_plano THEN ' GATHER_PLAN_STATISTICS' END);

    v_blocos := contador('session logical reads');
    v_disco  := contador('physical reads');
    v_cpu    := DBMS_UTILITY.GET_CPU_TIME;
    v_inicio := DBMS_UTILITY.GET_TIME;

    v_cursor := DBMS_SQL.OPEN_CURSOR;
    DBMS_SQL.PARSE(v_cursor, v_sql, DBMS_SQL.NATIVE);
    DBMS_SQL.DESCRIBE_COLUMNS(v_cursor, v_colunas, v_desc);
    v_preparo := (DBMS_UTILITY.GET_TIME - v_inicio) / 100;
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
          v_difere := v_difere || CHR(10) || '        ' || RPAD(SUBSTR(v_nome, 3), 12) || ' referencia=' || numero(v_base(v_nome)) ||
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

    diga(RPAD(p_rotulo, 38) || LPAD(TO_CHAR(v_tempo, 'FM999990.00'), 9) || ' s   preparo=' || TO_CHAR(v_preparo, 'FM999990.00') || '   cpu=' || TO_CHAR(v_cpu, 'FM999990.00') ||
         '   blocos=' || NVL(TO_CHAR(v_blocos), '?') || '   do disco=' || NVL(TO_CHAR(v_disco), '?') ||
         '   linhas=' || v_linhas || v_infos || v_difere);
  EXCEPTION
    WHEN OTHERS THEN
      diga(RPAD(p_rotulo, 38) || ' ERRO: ' || SQLERRM);
      IF v_cursor IS NOT NULL AND DBMS_SQL.IS_OPEN(v_cursor) THEN DBMS_SQL.CLOSE_CURSOR(v_cursor); END IF;
  END;

  PROCEDURE recorte(p_titulo VARCHAR2, p_filiais VARCHAR2, p_ini VARCHAR2, p_fim VARCHAR2) IS
  BEGIN
    v_filiais := p_filiais;
    v_ini     := p_ini;
    v_fim     := p_fim;
    v_base.DELETE; -- a primeira consulta do recorte vira a referencia
    diga(' ');
    diga(p_titulo || ': filiais ' || p_filiais || ', de ' || p_ini || ' a ' || p_fim);
  END;

  PROCEDURE inventario IS
    v_nome   VARCHAR2(128);
    v_valor  NUMBER;
    v_cursor SYS_REFCURSOR;
  BEGIN
    FOR t IN (SELECT table_name, subpartitioning_type, def_subpartition_count
                FROM all_part_tables WHERE table_name IN ('PCMOV','PCNFSAID') ORDER BY table_name) LOOP
      diga('0  ' || RPAD(t.table_name, 10) || ' subparticao=' || t.subpartitioning_type || ' x ' || t.def_subpartition_count);
    END LOOP;
    FOR k IN (SELECT DISTINCT name, column_name FROM all_subpart_key_columns
               WHERE name IN ('PCMOV','PCNFSAID') AND TRIM(object_type) = 'TABLE' ORDER BY name) LOOP
      diga('0  ' || RPAD(k.name, 10) || ' subparticao por ' || k.column_name);
    END LOOP;
    FOR p IN (SELECT partition_name, partition_position, num_rows, blocks
                FROM all_tab_partitions WHERE table_name = 'PCMOV'
               ORDER BY partition_position DESC FETCH FIRST 9 ROWS ONLY) LOOP
      diga('0  PCMOV      parte ' || p.partition_position || ' (' || p.partition_name || ')  linhas=' || p.num_rows || '  blocos=' || p.blocks);
    END LOOP;
    FOR c IN (SELECT table_name, column_name FROM all_tab_columns
               WHERE table_name IN ('PCMOV','PCMOVCOMPLE') AND column_name LIKE '%FECP%' ORDER BY table_name, column_name) LOOP
      diga('0  coluna     ' || c.table_name || '.' || c.column_name);
    END LOOP;
    OPEN v_cursor FOR 'SELECT name, bytes FROM v$sgainfo WHERE name IN (''Buffer Cache Size'',''Maximum SGA Size'')';
    LOOP
      FETCH v_cursor INTO v_nome, v_valor;
      EXIT WHEN v_cursor%NOTFOUND;
      diga('0  memoria    ' || v_nome || ' = ' || ROUND(v_valor / 1048576) || ' MB');
    END LOOP;
    CLOSE v_cursor;
  EXCEPTION
    WHEN OTHERS THEN diga('0  ERRO: ' || SQLERRM);
  END;
BEGIN
  SET TRANSACTION READ ONLY; -- a mesma foto para todas; falha se houver transacao aberta

  diga('rt35 - os itens pela data  (' || TO_CHAR(SYSDATE, 'dd/mm/yyyy hh24:mi') || ')');
  inventario;

  SELECT LISTAGG('PARALLEL(' || REGEXP_SUBSTR(c_tabelas, '[^ ]+', 1, LEVEL) || ' 4)', ' ') WITHIN GROUP (ORDER BY LEVEL)
    INTO v_da_api
    FROM dual
 CONNECT BY LEVEL <= REGEXP_COUNT(c_tabelas, '[^ ]+');

  v_hoje := q'~SELECT /* <<MARCA>> */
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
SELECT /*+ <<HINT>> */ NFS.CODFILIAL,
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

  v_partes := q'~SELECT /*+ <<HINT>> LEADING(NFS MV MVC) <<LEITURA>> USE_HASH(CP) USE_HASH(CC) USE_HASH(CR) USE_HASH(PL) USE_HASH(REG)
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
   <<DATA_DO_ITEM>>
   AND ( CC.ENTRA = 'S' OR NFS.CONDVENDA in (5,10) )
 GROUP BY CR.CODRCA, CR.RCA~';

  v_pela_nota := REPLACE(REPLACE(v_partes, '<<LEITURA>>', ''), '<<DATA_DO_ITEM>>', '');
  v_pela_data := REPLACE(REPLACE(v_partes, '<<LEITURA>>', 'FULL(MV) USE_HASH(MV) USE_NL(MVC)'), '<<DATA_DO_ITEM>>',
    'AND MV.DTMOV >= To_Date(''<<INI>>'',''dd/mm/yyyy'') AND MV.DTMOV <= To_Date(''<<FIM>>'',''dd/mm/yyyy'')');

  recorte('A', q'['7']', '01/08/2026', '31/08/2026');
  medir('N1    itens pelo mes, 1 processo', v_pela_data, '', TRUE);
  medir('hoje  30 tabelas', v_hoje);
  medir('N1    itens pelo mes, 1 processo', v_pela_data);

  recorte('B', q'['7']', '01/07/2026', '31/07/2026');
  medir('N4    itens pelo mes, 4 processos', v_pela_data, v_quatro);
  medir('hoje  30 tabelas', v_hoje);
  medir('N4    itens pelo mes, 4 processos', v_pela_data, v_quatro);

  recorte('C', q'['7']', '01/06/2026', '30/06/2026');
  medir('hoje  30 tabelas', v_hoje);
  medir('P4    itens pela nota, 4 processos', v_pela_nota, v_quatro);
  medir('N4    itens pelo mes, 4 processos', v_pela_data, v_quatro);
  medir('hoje  30 tabelas', v_hoje);

  recorte('D', q'['7','12','24','25','27','34','35','28']', '01/09/2026', '30/11/2026');
  medir('N4    itens pelo mes, 4 processos', v_pela_data, v_quatro, TRUE);
  medir('P4    itens pela nota, 4 processos', v_pela_nota, v_quatro);
  medir('hoje  como a API manda', v_hoje, v_da_api);
  medir('N4    itens pelo mes, 4 processos', v_pela_data, v_quatro);

  recorte('E', q'['7']', '01/11/2026', '30/11/2026');
  medir('E1    o complemento', q'~SELECT COUNT(*) AS I_ITENS,
       SUM(CASE WHEN NVL(MV.st,0) <> 0 THEN 1 ELSE 0 END) AS I_COM_ST,
       SUM(CASE WHEN MVC.numtransitem IS NULL THEN 1 ELSE 0 END) AS I_SEM_COMPLEMENTO,
       SUM(CASE WHEN NVL(MVC.vlfecp,0) <> 0 THEN 1 ELSE 0 END) AS I_COM_FECP,
       SUM(CASE WHEN NVL(MVC.vlfecp,0) <> 0 AND NVL(MV.st,0) = 0 THEN 1 ELSE 0 END) AS I_FECP_SEM_ST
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
   AND MV.CODFISCAL IN (5102,5502,5114,5115,5403,6403,5405,5117,5119,5910,5922,6108,6922,6102,6114,6115,6117,6119,6404,6910)~');
  recorte('E', q'['7','12','24','25','27','34','35','28']', '01/09/2026', '30/11/2026');
  medir('E2    a data na devolucao', q'~SELECT COUNT(*) AS I_ITENS,
       SUM(CASE WHEN TRUNC(MV.DTMOV) = TRUNC(NFE.DTENT) THEN 1 ELSE 0 END) AS I_MESMA_DATA,
       MIN(MV.DTMOV - NFE.DTENT) AS I_DIAS_MENOR, MAX(MV.DTMOV - NFE.DTENT) AS I_DIAS_MAIOR
  FROM PCNFENT NFE, PCMOV MV
 WHERE NFE.numnota       = MV.numnota
   AND NFE.numtransent   = MV.numtransent
   AND NFE.CODFILIAL IN (<<FILIAIS>>)
   AND NFE.TIPODESCARGA IN ('6','7')
   AND MV.DTCANCEL IS NULL
   AND (NVL(NFE.OBS,'X') <> 'NF CANCELADA')
   AND NFE.DTENT >= To_Date('<<INI>>','dd/mm/yyyy')
   AND NFE.DTENT <= To_Date('<<FIM>>','dd/mm/yyyy')~');
  diga('E3 em todas as filiais, de 01/01 a 30/11/2026:');
  medir('E3    a data na venda, o ano todo', q'~SELECT /*+ PARALLEL(4) INDEX_FFS(MV PCMOV_IDX45) USE_HASH(MV) */
       COUNT(*) AS I_ITENS,
       SUM(CASE WHEN TRUNC(MV.DTMOV) <> TRUNC(NFS.DTSAIDA) OR MV.DTMOV IS NULL THEN 1 ELSE 0 END) AS I_OUTRA_DATA,
       SUM(CASE WHEN TRUNC(MV.DTMOV,'MM') <> TRUNC(NFS.DTSAIDA,'MM') THEN 1 ELSE 0 END) AS I_OUTRO_MES,
       MIN(MV.DTMOV - NFS.DTSAIDA) AS I_DIAS_MENOR, MAX(MV.DTMOV - NFS.DTSAIDA) AS I_DIAS_MAIOR
  FROM PCNFSAID NFS, PCMOV MV
 WHERE NFS.numtransvenda = MV.numtransvenda
   AND NFS.DTCANCEL IS NULL
   AND NFS.CONDVENDA IN ('1','3','5','6','8')
   AND NFS.DTSAIDA >= To_Date('01/01/2026','dd/mm/yyyy')
   AND NFS.DTSAIDA <= To_Date('30/11/2026','dd/mm/yyyy')~');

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
