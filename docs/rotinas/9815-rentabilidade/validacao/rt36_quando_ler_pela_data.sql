-- rt36 — Quando ler os itens pela data, quando deixar o Oracle escolher, e quanto custa ter muitas linhas.
--
-- POR QUE EXISTE
--   O rt35 mostrou que ler os itens pela data ganha no mês inteiro. Ler o mês inteiro pode não compensar quando
--   o período é de um dia, ou quando o filtro devolve pouco. Este script mede esses casos, e mais três coisas de
--   que o desenho da consulta nova depende: a devolução, a data em outros anos e o resultado com muitas linhas.
--
-- O QUE RODA
--   A1 A2  um dia, filial 7                        12/05 e 29/05/2026
--   B      uma semana, filial 7                    06 a 10/04/2026
--   C1     um mês com filtro: o RCA com mais notas            março
--   C2     um mês com filtro: os três produtos mais vendidos  fevereiro
--   C3     um mês com filtro: o maior fornecedor              janeiro
--   D      a devolução, 3 meses e 8 filiais        junho a agosto
--   E      a data do item contra a da nota, em todas as notas desde 2022
--   F      um mês, 8 filiais: por RCA e depois por cliente e produto     maio
--     hoje   a consulta de hoje, 30 tabelas
--     L      em partes, com a data dita e o Oracle escolhendo o caminho. Roda a frio e de novo no fim
--     N4     em partes, itens lidos pela data, 4 processos
--   Os códigos do C1, C2 e C3 são escolhidos na hora, e a saída mostra quais são.
--
-- QUANTO CUSTA
--   Só lê: não grava nada. Estimativa de 5 a 8 minutos. Os testes com 4 processos costumam usar 8 no servidor:
--   rode fora do horário de pico.
--
-- COMO RODAR
--   Como script (F5 no SQL Developer), com o usuário da API (EPCTI), numa planilha SEM transação aberta.
--   A saída só aparece no fim. Uma linha com ERRO não para as outras.
--
-- O QUE DEVOLVER: a saída inteira, como texto.
--
-- COMO LER
--   IGUAL          os valores batem com a primeira consulta do mesmo recorte.
--   O L roda primeiro, com os dados fora da memória: o hoje, que vem depois, já aproveita o que ele leu.
--   1a linha=      quanto o Oracle levou até devolver a primeira linha. O resto é a entrega das outras.
--   outra_data=0   dizer a data do item não perde venda nenhuma daquele ano.
--
-- RESULTADO (29/12/2026 12:14)
--   Todos os valores IGUAIS. Pela data, um dia, uma semana e um mês com filtro levaram de 5,5 a 14,0 s. A de hoje
--   empata nos recortes pequenos, com tudo em memória, e perde no filtro por produto (98,0 s contra 12,5 s) e por
--   fornecedor (48,4 s contra 14,0 s).
--   L: deixar o Oracle escolher custa de 5 a 7 s só no preparo, como a de hoje. Não compensa.
--   D: a devolução em partes ganha pouco: 19,9 s a frio, 21,2 s a de hoje, 12,5 s em partes de novo.
--   E: há itens de notas VÁLIDAS com outra data: 690 entre os 20.000 examinados, de 2022 a 2025, de -6 a 2 dias.
--      Dizer só a data do período os perderia. A consulta nova precisa buscá-los à parte.
--   F: 478.886 linhas por cliente e produto: a primeira em 6,5 s, a última em 12,8 s.
--
-- Os trechos de SQL saíram da consulta oficial do R01, por um gerador. Não edite à mão.

SET SERVEROUTPUT ON SIZE UNLIMITED
SET DEFINE OFF
SET LINESIZE 300

DECLARE
  c_rodada    CONSTANT VARCHAR2(20) := TO_CHAR(SYSDATE, 'HH24MISS');
  c_uma       CONSTANT VARCHAR2(20) := q'['7']';
  c_oito      CONSTANT VARCHAR2(60) := q'['7','12','24','25','27','34','35','28']';
  -- N4: lê os itens pela data, em 4 processos, e junta os cadastros prontos
  c_pela_data CONSTANT VARCHAR2(400) :=
    'LEADING(NFS MV MVC) FULL(MV) USE_HASH(MV) USE_NL(MVC) USE_HASH(CP) USE_HASH(CC) USE_HASH(CR) USE_HASH(PL) USE_HASH(REG) ' ||
    'NO_PUSH_PRED(CP) NO_PUSH_PRED(CC) NO_PUSH_PRED(CR) PARALLEL(NFS 4) PARALLEL(MV 4) PARALLEL(MVC 4)';

  TYPE t_valores IS TABLE OF NUMBER INDEX BY VARCHAR2(128);
  TYPE t_textos  IS TABLE OF VARCHAR2(4000) INDEX BY PLS_INTEGER;
  v_base      t_valores;
  v_planos    t_textos;
  v_filiais   VARCHAR2(200);
  v_ini       VARCHAR2(10);
  v_fim       VARCHAR2(10);
  v_f_hoje    VARCHAR2(400); -- o filtro, na consulta de hoje
  v_f_fato    VARCHAR2(400); -- o mesmo filtro, na nota ou no item
  v_f_cp      VARCHAR2(400); -- e nos cadastros de produto e de RCA
  v_f_cr      VARCHAR2(400);
  v_campos    VARCHAR2(200);
  v_campos_h  VARCHAR2(200);
  v_numero    PLS_INTEGER := 0;
  v_hoje      VARCHAR2(32767);
  v_partes    VARCHAR2(32767);
  v_codigos   VARCHAR2(200);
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

  FUNCTION segundos(p_inicio NUMBER) RETURN VARCHAR2 IS
  BEGIN
    RETURN TO_CHAR((DBMS_UTILITY.GET_TIME - p_inicio) / 100, 'FM999990.00');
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

  -- Guarda como o Oracle chegou às notas e aos itens na consulta marcada, para sair no fim.
  PROCEDURE guardar_plano(p_rotulo VARCHAR2, p_marca VARCHAR2) IS
    v_id     VARCHAR2(13);
    v_filho  NUMBER;
    v_linha  VARCHAR2(4000);
    v_cursor SYS_REFCURSOR;
  BEGIN
    v_planos(v_planos.COUNT + 1) := '-- ' || p_rotulo;
    EXECUTE IMMEDIATE
      'SELECT sql_id, child_number FROM (SELECT sql_id, child_number FROM v$sql ' ||
      'WHERE INSTR(sql_text, :1) > 0 ORDER BY last_active_time DESC) WHERE ROWNUM = 1'
      INTO v_id, v_filho USING p_marca;
    OPEN v_cursor FOR
      'SELECT plan_table_output FROM TABLE(DBMS_XPLAN.DISPLAY_CURSOR(:1, :2, ''BASIC +ROWS +PARTITION''))'
      USING v_id, v_filho;
    LOOP
      FETCH v_cursor INTO v_linha;
      EXIT WHEN v_cursor%NOTFOUND;
      IF SUBSTR(v_linha, 1, 1) = '|' AND (INSTR(v_linha, 'PCMOV') > 0 OR INSTR(v_linha, 'PCNFSAID') > 0) THEN
        v_planos(v_planos.COUNT + 1) := v_linha;
      END IF;
    END LOOP;
    CLOSE v_cursor;
  EXCEPTION
    WHEN OTHERS THEN v_planos(v_planos.COUNT + 1) := 'nao deu para ler: ' || SQLERRM;
  END;

  -- Roda e lê linha a linha, como a API. As somas são comparadas com a primeira consulta do recorte.
  PROCEDURE medir(p_rotulo VARCHAR2, p_sql VARCHAR2, p_hint VARCHAR2 DEFAULT '', p_plano BOOLEAN DEFAULT FALSE) IS
    v_sql      VARCHAR2(32767) := p_sql;
    v_marca    VARCHAR2(60);
    v_cursor   INTEGER;
    v_colunas  INTEGER;
    v_desc     DBMS_SQL.DESC_TAB;
    v_somas    t_valores;
    v_numerico NUMBER;
    v_texto    VARCHAR2(4000);
    v_linhas   PLS_INTEGER := 0;
    v_nada     INTEGER;
    v_inicio   NUMBER;
    v_disco    NUMBER;
    v_nome     VARCHAR2(128);
    v_difere   VARCHAR2(4000);
    v_preparo  VARCHAR2(20);
    v_primeira VARCHAR2(20);
    v_tempo    VARCHAR2(20);
    v_fim_da_linha VARCHAR2(100);
  BEGIN
    -- uma marca por medição: todas pagam o preparo, como a API a cada filtro novo
    v_numero := v_numero + 1;
    v_marca  := 'rt36_' || c_rodada || '_' || TO_CHAR(v_numero, 'FM000');
    v_sql := REPLACE(REPLACE(REPLACE(v_sql, '<<F_HOJE>>', v_f_hoje), '<<F_FATO>>', v_f_fato), '<<F_CP>>', v_f_cp);
    v_sql := REPLACE(REPLACE(REPLACE(v_sql, '<<F_CR>>', v_f_cr), '<<CAMPOS_HOJE>>', v_campos_h), '<<CAMPOS>>', v_campos);
    v_sql := REPLACE(REPLACE(REPLACE(v_sql, '<<FILIAIS>>', v_filiais), '<<INI>>', v_ini), '<<FIM>>', v_fim);
    v_sql := REPLACE(REPLACE(v_sql, '<<MARCA>>', v_marca), '<<HINT>>', p_hint);

    v_disco  := contador('physical reads');
    v_inicio := DBMS_UTILITY.GET_TIME;
    v_cursor := DBMS_SQL.OPEN_CURSOR;
    DBMS_SQL.PARSE(v_cursor, v_sql, DBMS_SQL.NATIVE);
    DBMS_SQL.DESCRIBE_COLUMNS(v_cursor, v_colunas, v_desc);
    v_preparo := segundos(v_inicio);
    FOR i IN 1 .. v_colunas LOOP
      IF v_desc(i).col_type = 2 THEN
        v_somas(v_desc(i).col_name) := 0;
        DBMS_SQL.DEFINE_COLUMN(v_cursor, i, v_numerico);
      ELSE
        DBMS_SQL.DEFINE_COLUMN(v_cursor, i, v_texto, 4000);
      END IF;
    END LOOP;
    v_nada := DBMS_SQL.EXECUTE(v_cursor);
    WHILE DBMS_SQL.FETCH_ROWS(v_cursor) > 0 LOOP
      v_linhas := v_linhas + 1;
      IF v_linhas = 1 THEN v_primeira := segundos(v_inicio); END IF;
      FOR i IN 1 .. v_colunas LOOP
        IF v_desc(i).col_type = 2 THEN
          DBMS_SQL.COLUMN_VALUE(v_cursor, i, v_numerico);
          v_somas(v_desc(i).col_name) := v_somas(v_desc(i).col_name) + NVL(v_numerico, 0);
        ELSE
          DBMS_SQL.COLUMN_VALUE(v_cursor, i, v_texto);
        END IF;
      END LOOP;
    END LOOP;
    v_tempo := segundos(v_inicio);
    v_disco := contador('physical reads') - v_disco;
    DBMS_SQL.CLOSE_CURSOR(v_cursor);
    IF p_plano THEN guardar_plano(p_rotulo, v_marca); END IF;

    IF v_base.COUNT = 0 THEN
      v_base := v_somas;
      v_fim_da_linha := '   itens=' || numero(v_somas('M_ITENS')) || '   (referencia)';
    ELSE
      v_nome := v_somas.FIRST;
      WHILE v_nome IS NOT NULL LOOP
        IF SUBSTR(v_nome, 1, 2) = 'M_' THEN
          IF NOT v_base.EXISTS(v_nome) THEN
            v_difere := v_difere || CHR(10) || '        ' || SUBSTR(v_nome, 3) || ' nao existe na referencia';
          ELSIF ABS(v_base(v_nome) - v_somas(v_nome)) > 0.005 THEN
            v_difere := v_difere || CHR(10) || '        ' || RPAD(SUBSTR(v_nome, 3), 12) || ' referencia=' || numero(v_base(v_nome)) ||
                        '   aqui=' || numero(v_somas(v_nome)) || '   diferenca=' || numero(v_somas(v_nome) - v_base(v_nome));
          END IF;
        END IF;
        v_nome := v_somas.NEXT(v_nome);
      END LOOP;
      v_fim_da_linha := '   ' || CASE WHEN v_difere IS NULL THEN 'IGUAL' ELSE 'DIFERE' END;
    END IF;

    diga(RPAD(p_rotulo, 40) || LPAD(v_tempo, 8) || ' s   preparo=' || v_preparo || '   1a linha=' || NVL(v_primeira, '-') ||
         '   do disco=' || NVL(TO_CHAR(v_disco), '?') || '   linhas=' || v_linhas || v_fim_da_linha || v_difere);
  EXCEPTION
    WHEN OTHERS THEN
      diga(RPAD(p_rotulo, 40) || ' ERRO: ' || SQLERRM);
      IF v_cursor IS NOT NULL AND DBMS_SQL.IS_OPEN(v_cursor) THEN DBMS_SQL.CLOSE_CURSOR(v_cursor); END IF;
  END;

  -- Começa um recorte: sem filtro, por RCA, e a primeira consulta dele vira a referência.
  PROCEDURE recorte(p_titulo VARCHAR2, p_filiais VARCHAR2, p_ini VARCHAR2, p_fim VARCHAR2) IS
  BEGIN
    v_filiais  := p_filiais;
    v_ini      := p_ini;
    v_fim      := p_fim;
    v_f_hoje   := '';
    v_f_fato   := '';
    v_f_cp     := '';
    v_f_cr     := '';
    v_campos   := 'CR.CODRCA, CR.RCA';
    v_campos_h := 'CODRCA, RCA';
    v_base.DELETE;
    diga(' ');
    diga(p_titulo || ' (de ' || p_ini || ' a ' || p_fim || ')');
  END;

  PROCEDURE comparar(p_nome VARCHAR2) IS
  BEGIN
    medir(p_nome || '  L     o Oracle escolhe, a frio', v_partes, '', TRUE);
    medir(p_nome || '  hoje  30 tabelas', v_hoje);
    medir(p_nome || '  N4    pela data, 4 processos', v_partes, c_pela_data);
    medir(p_nome || '  L     o Oracle escolhe, em memoria', v_partes);
  END;

  -- Um código ou uma lista de códigos, para o filtro.
  FUNCTION escolher(p_sql VARCHAR2) RETURN VARCHAR2 IS
    v_achado VARCHAR2(200);
  BEGIN
    EXECUTE IMMEDIATE p_sql INTO v_achado;
    RETURN v_achado;
  END;

  -- E: compara a data de cada item com a da nota. Só índices; se achar diferença, vê de que notas ela é.
  PROCEDURE conferir_datas IS
    v_cursor SYS_REFCURSOR;
    v_ano    VARCHAR2(10);
    v_itens  NUMBER;
    v_outra  NUMBER;
    v_mes    NUMBER;
    v_menor  NUMBER;
    v_maior  NUMBER;
    v_total  NUMBER := 0;
    v_tipo   VARCHAR2(40);
    v_nota   VARCHAR2(40);
    v_inicio NUMBER := DBMS_UTILITY.GET_TIME;
    c_de     CONSTANT VARCHAR2(400) :=
      ' FROM PCNFSAID NFS, PCMOV MV WHERE NFS.NUMTRANSVENDA = MV.NUMTRANSVENDA AND NFS.DTSAIDA >= To_Date(''01/01/2022'',''dd/mm/yyyy'')';
    c_hint   CONSTANT VARCHAR2(200) :=
      '/*+ PARALLEL(4) INDEX_FFS(MV PCMOV_IDX45) INDEX_FFS(NFS PCNFSAID_IDX68) USE_HASH(MV) */ ';
  BEGIN
    diga(' ');
    diga('E  a data do item contra a da nota, todas as notas desde 2022');
    OPEN v_cursor FOR
      'SELECT ' || c_hint || 'TO_CHAR(TRUNC(NFS.DTSAIDA,''YYYY''),''YYYY''), COUNT(*), ' ||
      'SUM(CASE WHEN MV.DTMOV IS NULL OR TRUNC(MV.DTMOV) <> TRUNC(NFS.DTSAIDA) THEN 1 ELSE 0 END), ' ||
      'SUM(CASE WHEN MV.DTMOV IS NULL OR TRUNC(MV.DTMOV,''MM'') <> TRUNC(NFS.DTSAIDA,''MM'') THEN 1 ELSE 0 END), ' ||
      'MIN(TRUNC(MV.DTMOV) - TRUNC(NFS.DTSAIDA)), MAX(TRUNC(MV.DTMOV) - TRUNC(NFS.DTSAIDA))' || c_de ||
      ' GROUP BY TRUNC(NFS.DTSAIDA,''YYYY'') ORDER BY 1';
    LOOP
      FETCH v_cursor INTO v_ano, v_itens, v_outra, v_mes, v_menor, v_maior;
      EXIT WHEN v_cursor%NOTFOUND;
      v_total := v_total + v_outra;
      diga('   ' || v_ano || '   itens=' || v_itens || '   outra_data=' || v_outra || '   outro_mes=' || v_mes ||
           '   dias de ' || v_menor || ' a ' || v_maior);
    END LOOP;
    CLOSE v_cursor;
    diga('   ' || segundos(v_inicio) || ' s');
    IF v_total = 0 THEN RETURN; END IF;

    diga('   de que notas sao (ate 20.000 itens):');
    OPEN v_cursor FOR
      'SELECT /*+ LEADING(D) USE_NL(N) */ TO_CHAR(N.DTSAIDA,''YYYY''), ''tipo '' || N.CONDVENDA, ' ||
      'CASE WHEN N.DTCANCEL IS NULL THEN ''valida'' ELSE ''cancelada'' END, COUNT(*), MIN(D.DIAS), MAX(D.DIAS) ' ||
      'FROM (SELECT ' || c_hint || 'NFS.NUMTRANSVENDA AS NUMERO, TRUNC(MV.DTMOV) - TRUNC(NFS.DTSAIDA) AS DIAS' || c_de ||
      ' AND (MV.DTMOV IS NULL OR TRUNC(MV.DTMOV) <> TRUNC(NFS.DTSAIDA)) AND ROWNUM <= 20000) D, PCNFSAID N ' ||
      'WHERE N.NUMTRANSVENDA = D.NUMERO ' ||
      'GROUP BY TO_CHAR(N.DTSAIDA,''YYYY''), N.CONDVENDA, CASE WHEN N.DTCANCEL IS NULL THEN ''valida'' ELSE ''cancelada'' END ' ||
      'ORDER BY 1, 4 DESC';
    LOOP
      FETCH v_cursor INTO v_ano, v_tipo, v_nota, v_itens, v_menor, v_maior;
      EXIT WHEN v_cursor%NOTFOUND;
      diga('   ' || v_ano || '   ' || RPAD(v_tipo, 8) || ' ' || RPAD(v_nota, 10) || ' itens=' || v_itens ||
           '   dias de ' || v_menor || ' a ' || v_maior);
    END LOOP;
    CLOSE v_cursor;
    diga('   ' || segundos(v_inicio) || ' s');
  EXCEPTION
    WHEN OTHERS THEN diga('E  ERRO: ' || SQLERRM);
  END;
BEGIN
  SET TRANSACTION READ ONLY; -- a mesma foto para todas; falha se houver transacao aberta

  diga('rt36 - quando ler pela data  (' || TO_CHAR(SYSDATE, 'dd/mm/yyyy hh24:mi') || ')');

  v_hoje := q'~SELECT /* <<MARCA>> */
       <<CAMPOS_HOJE>>, COUNT(*) AS M_ITENS,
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
  AND prod.CODSEC <> 1601<<F_HOJE>>
  )
 GROUP BY <<CAMPOS_HOJE>>~';

  v_partes := q'~SELECT /*+ <<HINT>> */ /* <<MARCA>> */
       <<CAMPOS>>, COUNT(*) AS M_ITENS,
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
           AND prod.CODSEC <> 1601<<F_CP>>) CP,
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
           AND GA.codgerente      = GER.codgerente (+)<<F_CR>>) CR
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
   AND MV.DTMOV >= To_Date('<<INI>>','dd/mm/yyyy') AND MV.DTMOV <= To_Date('<<FIM>>','dd/mm/yyyy')
   AND MV.DTCANCEL  IS NULL
   AND MV.CODFISCAL IN (5102,5502,5114,5115,5403,6403,5405,5117,5119,5910,5922,6108,6922,6102,6114,6115,6117,6119,6404,6910)
   AND ( CC.ENTRA = 'S' OR NFS.CONDVENDA in (5,10) )<<F_FATO>>
 GROUP BY <<CAMPOS>>~';

  recorte('A1 um dia, filial 7', c_uma, '12/05/2026', '12/05/2026');
  comparar('A1');
  recorte('A2 um dia, filial 7', c_uma, '29/05/2026', '29/05/2026');
  comparar('A2');
  recorte('B  uma semana, filial 7', c_uma, '06/04/2026', '10/04/2026');
  comparar('B ');

  BEGIN
    v_codigos := escolher(q'~SELECT TO_CHAR(CODUSUR) FROM (
      SELECT CODUSUR FROM PCNFSAID
       WHERE CODFILIAL = '7' AND DTCANCEL IS NULL AND CONDVENDA IN (1,3,5,6,8)
         AND DTSAIDA >= To_Date('01/03/2026','dd/mm/yyyy') AND DTSAIDA <= To_Date('31/03/2026','dd/mm/yyyy')
       GROUP BY CODUSUR ORDER BY COUNT(*) DESC) WHERE ROWNUM = 1~');
    recorte('C1 o RCA ' || v_codigos || ', um mes, filial 7', c_uma, '01/03/2026', '31/03/2026');
    v_f_hoje := ' AND RCA.CODUSUR IN (' || v_codigos || ')';
    v_f_fato := ' AND NFS.CODUSUR IN (' || v_codigos || ')';
    v_f_cr   := v_f_hoje;
    comparar('C1');

    v_codigos := escolher(q'~SELECT LISTAGG(CODPROD, ',') WITHIN GROUP (ORDER BY CODPROD) FROM (
      SELECT M.CODPROD FROM PCMOV M, PCPRODUT P
       WHERE P.CODPROD = M.CODPROD AND P.CODSEC <> 1601 AND M.CODFILIAL = '7' AND M.DTMOV = To_Date('10/02/2026','dd/mm/yyyy')
       GROUP BY M.CODPROD ORDER BY COUNT(*) DESC) WHERE ROWNUM <= 3~');
    recorte('C2 os produtos ' || v_codigos || ', um mes, filial 7', c_uma, '01/02/2026', '28/02/2026');
    v_f_hoje := ' AND PROD.codprod IN (' || v_codigos || ')';
    v_f_fato := ' AND MV.CODPROD IN (' || v_codigos || ')';
    v_f_cp   := v_f_hoje;
    comparar('C2');

    v_codigos := escolher(q'~SELECT TO_CHAR(CODFORNEC) FROM (
      SELECT P.CODFORNEC FROM PCMOV M, PCPRODUT P
       WHERE P.CODPROD = M.CODPROD AND P.CODSEC <> 1601 AND M.CODFILIAL = '7' AND M.DTMOV = To_Date('13/01/2026','dd/mm/yyyy')
       GROUP BY P.CODFORNEC ORDER BY COUNT(*) DESC) WHERE ROWNUM = 1~');
    recorte('C3 o fornecedor ' || v_codigos || ', um mes, filial 7', c_uma, '01/01/2026', '31/01/2026');
    v_f_hoje := ' AND PROD.codfornec IN (' || v_codigos || ')';
    v_f_cp   := v_f_hoje;
    comparar('C3');
  EXCEPTION
    WHEN OTHERS THEN diga('C  ERRO ao escolher os codigos: ' || SQLERRM);
  END;

  recorte('D  a devolucao, 8 filiais', c_oito, '01/06/2026', '31/08/2026');
  medir('D   em partes, a frio', q'~SELECT /*+ LEADING(NFE MV MVC PED) USE_HASH(CP) USE_HASH(CC) USE_HASH(CR) USE_HASH(REG) USE_HASH(ESP)
           NO_PUSH_PRED(CP) NO_PUSH_PRED(CC) NO_PUSH_PRED(CR) */ /* <<MARCA>> */
       CR.CODRCA, CR.RCA, COUNT(*) AS M_ITENS,
       SUM(( (nvl(MV.st,0)+nvl(MVC.vlfecp,0)) * MV.qt)) AS M_VLST_DEV,
       SUM((  ( mv.VLPIS - (mv.custocont * mv.PERPIS/100) ) * MV.qt  )) AS M_VLPIS_DEV,
       SUM((  ( mv.vlcofins - (mv.custocont * mv.PERCOFINS/100) ) * MV.qt )) AS M_VLCOFINS_DEV,
       SUM(( (DECODE(PED.CONDVENDA , 5, MV.pbonific*MV.qt, 6, MV.pbonific*MV.qt, 11, MV.pbonific*MV.qt, 12,MV.pbonific*MV.qt, 0))*-1 )) AS M_VLBONIFIC,
       SUM(( round( NVL(nvl(MV.QT,mv.QTCONT),0)*NVL(nvl(MV.punit,mv.punitcont),0) ,2))) AS M_VLDEVOLUCAO,
       SUM(case when CP.CODSEC = 1601 then 0 else ( (decode(MV.custofin,0,MV.custofinest, MV.custofin)-nvl(MV.st,0)) * MV.qt) end) AS M_VLCMVDEVOL,
       SUM(nvl((NVL(MV.QT,mv.qtcont)),0)) AS M_QDE_DEV,
       SUM(((NVL(MV.QT,0))*CP.pesobruto*-1)) AS M_PESOBRUTO
  FROM PCNFENT NFE, PCMOV MV, PCMOVCOMPLE MVC, PCPEDC PED, PCREGIAO REG,
       (select clie.codcli, ce.codfil, ce.mostra_dre from cliente_especial ce, pcclient clie where clie.codcliprinc = ce.codcli) esp,
       (SELECT /*+ NO_MERGE */
               PF.CODFILIAL, PF.CODPROD, PROD.CODSEC, PROD.qtunit, PROD.qtunitcx, PROD.pesobruto,
               PROD.descricao PRODUTO, nvl(PF.CLASSE,PROD.classe) as classe,
               FORN.codfornec, FORN.fornecedor, COMPR.matricula COD_COMPRADOR, COMPR.nome COMPRADOR,
               DEP.codepto, DEP.descricao DEPARTAMENTO, SEC.descricao AS SECAO,
               CAT.codcategoria, CAT.categoria, SUBCAT.codsubcategoria, SUBCAT.subcategoria,
               FORNECPRINC.codfornec AS COD_FORN_PRINC, FORNECPRINC.fornecedor FORNEC_PRINC,
               DIST.coddistrib, DIST.descricao as DESC_DISTRIB
          FROM PCPRODFILIAL PF, PCPRODUT PROD, PCFORNEC FORN, PCEMPR COMPR, PCDEPTO DEP, PCSECAO SEC,
               PCCATEGORIA CAT, PCSUBCATEGORIA SUBCAT, PCFORNEC FORNECPRINC, PCDISTRIB DIST
         WHERE PF.CODPROD        = PROD.CODPROD (+)
           AND PF.CODFILIAL      IN (<<FILIAIS>>)
           AND PROD.codfornec    = FORN.codfornec   (+)
           AND nvl(PF.CODCOMPRADOR,FORN.codcomprador) = COMPR.matricula
           AND PROD.codepto      = DEP.codepto   (+)
           AND PROD.codsec       = SEC.codsec (+)
           AND PROD.codcategoria = CAT.codcategoria (+)
           AND PROD.codsubcategoria = SUBCAT.codsubcategoria (+)
           AND PROD.codcategoria = SUBCAT.codcategoria (+)
           AND FORN.codfornecprinc = FORNECPRINC.codfornec (+)
           AND PROD.coddistrib    = DIST.coddistrib (+)) CP,
       (SELECT /*+ NO_MERGE */
               CLI.codcli, CLI.cliente, Cli.CGCENT, CLI.LISTAPLPAG as CODCATCLI, CATCLI.Descricao as CategCli, CLi.BAIRROENT,
               RAMO.codativ CODRAMO, RAMO.ramo, CLIPRINC.codcli CODCLIPRINC, CLIPRINC.cliente CLIENTEPRINC,
               CID.codcidade, CID.nomecidade, CID.uf, PCA.codpraca, PCA.praca, ROTA.codrota, ROTA.descricao ROTA, cli.TIPOFJ
          FROM PCCLIENT CLI, PCATIVI RAMO, PCCLIENT CLIPRINC, PCCIDADE CID, PCPRACA PCA, PCROTAEXP ROTA, TAB_CATEGORIA_CLI CATCLI
         WHERE CLI.codatv1       = RAMO.codativ
           AND CLI.codcliprinc   = CLIPRINC.codcli
           AND CLI.codcidade     = CID.codcidade
           AND CLI.codpraca      = PCA.codpraca
           AND PCA.rota          = ROTA.codrota
           AND CLI.LISTAPLPAG    = CATCLI.SIGLA (+)) CC,
       (SELECT /*+ NO_MERGE */
               RCA.codusur AS CODRCA, RCA.nome RCA, RCA.CPF, GA.codsupervisor AS CODGA, GA.nome GA, ger.codgerente, ger.nomegerente
          FROM PCUSUARI RCA, PCSUPERV GA, PCGERENTE GER
         WHERE RCA.CODSUPERVISOR = GA.CODSUPERVISOR
           AND GA.codgerente      = GER.codgerente (+)) CR
 WHERE NFE.numnota       = MV.numnota
   AND NFE.numtransent   = MV.numtransent
   AND mv.numtransitem   = mvc.numtransitem (+)
   AND MV.numped         = PED.numped    (+)
   AND MV.numregiao     = REG.numregiao
   AND MV.CODPROD        = CP.CODPROD
   AND NFE.CODFILIAL     = CP.CODFILIAL
   AND NFE.codfornec     = CC.codcli
   AND NFE.CODUSURDEVOL  = CR.CODRCA
   AND NFE.codfornec     = esp.codcli (+)
   AND NFE.CODFILIAL     = esp.codfil (+)
   AND nvl(esp.mostra_dre,'S') = 'S'
   AND NFE.CODFILIAL IN (<<FILIAIS>>)
   AND NFE.TIPODESCARGA IN ('6','7')
   AND MV.DTCANCEL IS NULL AND (NVL(NFE.OBS,'X') <> 'NF CANCELADA')
   AND nvl(PED.CONDVENDA,1) IN ('1','3','5','6','8')
   AND NFE.DTENT >= To_Date('<<INI>>','dd/mm/yyyy')
   AND NFE.DTENT <= To_Date('<<FIM>>','dd/mm/yyyy')
   AND MV.CODFISCAL IN (1202,1411,1949,2202,2411,2949)
 GROUP BY CR.CODRCA, CR.RCA~');
  medir('D   hoje', q'~SELECT /* <<MARCA>> */
       CODRCA, RCA, COUNT(*) AS M_ITENS,
       SUM(VLST_DEV) AS M_VLST_DEV,
       SUM(VLPIS_DEV) AS M_VLPIS_DEV,
       SUM(VLCOFINS_DEV) AS M_VLCOFINS_DEV,
       SUM(VLBONIFIC) AS M_VLBONIFIC,
       SUM(VLDEVOLUCAO) AS M_VLDEVOLUCAO,
       SUM(VLCMVDEVOL) AS M_VLCMVDEVOL,
       SUM(QDE_DEV) AS M_QDE_DEV,
       SUM(PESOBRUTO) AS M_PESOBRUTO
  FROM (
SELECT NFE.codfilial,
                               NFE.DTENT as DATA, DECODE (TO_CHAR (NFE.DTENT, 'D'),1, 'Domingo',2, 'Segunda',3, 'Terça',4, 'Quarta',5, 'Quinta',6, 'Sexta',7, 'Sábado') as DIASEM,
                               Extract( MONTH FROM To_Date(NFE.DTENT)) as REF,
                               Extract( YEAR FROM To_Date(NFE.DTENT)) ano,
                               MV.numped, NFE.numnota, PED.NUMCAR, NFE.codfunclanc as codemitente, EMIT.nome EMITENTE,
                               COMPR.matricula COD_COMPRADOR, COMPR.nome COMPRADOR, FORN.codfornec, FORN.fornecedor,
                               CLIPRINC.codcli CODCLIPRINC, CLIPRINC.cliente CLIENTEPRINC, CLI.codcli, CLI.cliente, Cli.CGCENT, CLI.LISTAPLPAG as CODCATCLI, CATCLI.Descricao as CategCli, Cli.BAIRROENT,
                               RAMO.codativ CODRAMO, RAMO.ramo, CID.codcidade, CID.nomecidade, PCA.codpraca, PCA.praca,
                               CAR.codmotorista, MOT.nome AS MOTORISTA, REG.numregiao, REG.regiao, CID.uf, ROTA.codrota, ROTA.descricao ROTA,
                               GA.codsupervisor AS CODGA, GA.nome GA, RCA.codusur AS CODRCA, RCA.nome RCA, RCA.CPF,
                               DEP.codepto, DEP.descricao DEPARTAMENTO, SEC.codsec, SEC.descricao AS SECAO, CAT.codcategoria, CAT.categoria, SUBCAT.codsubcategoria, SUBCAT.subcategoria,
                               MV.codprod, PROD.descricao PRODUTO,
                               nvl(PF.CLASSE,PROD.classe) as classe, COB.CODCOB, COB.COBRANCA, PED.CONDVENDA,
                               PL.CODPLPAG, PL.descricao PLANOPG,
                               DECODE(NVL(PED.ORIGEMPED,''),'R','BALCAO RESERVA','T','TELEMARKETING','F','FORCA DE VENDAS','B','BALCAO','W','WEB','NAO IDENTIFICADO') AS ORIGEMPED,
                               0 AS NUMDIAS, 0 AS VLCUSTOFIN,
                               0 as VLST, ( (nvl(MV.st,0)+nvl(MVC.vlfecp,0)) * MV.qt) as VLST_DEV,
                               0 as VLPIS, (  ( mv.VLPIS - (mv.custocont * mv.PERPIS/100) ) * MV.qt  ) AS VLPIS_dev,
                               0 as vlcofins, (  ( mv.vlcofins - (mv.custocont * mv.PERCOFINS/100) ) * MV.qt ) AS vlcofins_dev,
                               0 AS VLVENDA, 0 AS VLTABELA,
                               ( (DECODE(PED.CONDVENDA , 5, MV.pbonific*MV.qt, 6, MV.pbonific*MV.qt, 11, MV.pbonific*MV.qt, 12,MV.pbonific*MV.qt, 0))*-1 ) AS VLBONIFIC,
                               ( round( NVL(nvl(MV.QT,mv.QTCONT),0)*NVL(nvl(MV.punit,mv.punitcont),0) ,2)) VLDEVOLUCAO,
                               case when PROD.CODSEC = 1601 then 0 else ( (decode(MV.custofin,0,MV.custofinest, MV.custofin)-nvl(MV.st,0)) * MV.qt) end VLCMVDEVOL, 0 as VLCUSTOREP,
                               FORNECPRINC.codfornec AS COD_FORN_PRINC, FORNECPRINC.fornecedor FORNEC_PRINC,
                               DIST.coddistrib, DIST.descricao as DESC_DISTRIB,
                               ger.codgerente, ger.nomegerente, MOTIVO.CODDEVOL as CODMOTIVO, MOTIVO.MOTIVO, MOTIVO.ESTORNACOMISSAO as CULPARCA,  CLI.TIPOFJ,
                               0 AS QDE, 0 as QDECX, nvl((NVL(MV.QT,mv.qtcont)),0) as QDE_DEV, 0 as QDE_BNF, 0 as QDE_EST, ((NVL(MV.QT,0))*PROD.pesobruto*-1) as pesobruto , PROD.qtunit, PROD.qtunitcx
                          FROM PCNFENT  NFE,PCUSUARI  RCA, PCSUPERV  GA, pcclient  CLI, PCATIVI  RAMO,
                               PCMOV MV, PCMOVCOMPLE MVC, PCPRODUT  PROD, PCPRODFILIAL  PF, PCFORNEC  FORN, PCEMPR  COMPR, PCEMPR  EMIT,
                               PCDEPTO  DEP, PCSECAO  SEC, PCCATEGORIA  CAT, PCSUBCATEGORIA  SUBCAT,
                               PCCLIENT  CLIPRINC, PCCIDADE  cid, PCPRACA  PCA, PCREGIAO  REG,
                               PCROTAEXP  ROTA, PCCARREG  CAR, PCEMPR  MOT, PCTABDEV MOTIVO,
                               PCPEDC  PED, PCCOB  COB,  PCPLPAG   PL,
                               PCFORNEC  FORNECPRINC, PCDISTRIB  dist, PCGERENTE  GER, TAB_CATEGORIA_CLI CATCLI,
                               (select clie.codcli, ce.codfil, ce.mostra_dre from cliente_especial ce, pcclient clie where clie.codcliprinc = ce.codcli) esp
                         WHERE NFE.CODUSURDEVOL  = RCA.CODUSUR
                           AND MV.codprod        = PROD.codprod     (+)
                           AND PROD.codfornec    = FORN.codfornec   (+)
                           AND nvl(PF.CODCOMPRADOR,FORN.codcomprador) = COMPR.matricula
                           AND MV.CODPROD        = PF.CODPROD
                           AND NFE.CODFILIAL     = PF.CODFILIAL
                           AND NFE.codfunclanc   = EMIT.matricula (+)
                           and NFE.codfornec     = CLI.codcli
                           AND NFE.CODDEVOL      = MOTIVO.CODDEVOL (+)
                           AND CLI.codcliprinc   = CLIPRINC.codcli
                           AND CLI.codcidade     = CID.codcidade
                           AND CLI.codpraca      = PCA.codpraca
                           AND CLI.codatv1       = RAMO.codativ
                           AND MV.numregiao     = REG.numregiao
                           AND PCA.rota          = ROTA.codrota
                           AND NFE.numnota       = MV.numnota      (+)
                           AND NFE.numtransent   = MV.numtransent  (+)
                           AND mv.numtransitem   = mvc.numtransitem (+)
                           AND RCA.CODSUPERVISOR = GA.CODSUPERVISOR
                           AND FORN.codfornecprinc = FORNECPRINC.codfornec (+)
                           AND PROD.coddistrib    = DIST.coddistrib (+)
                           AND GA.codgerente      = GER.codgerente (+)
                           AND MV.numcar         = CAR.numcar    (+)
                           AND CAR.codmotorista  = MOT.matricula (+)
                           AND MV.numped         = PED.numped    (+)
                           AND PED.CodPlPag      = PL.CodPlPag   (+)
                           AND PED.codcob        = COB.codcob    (+)
                           AND PROD.codepto      = DEP.codepto   (+)
                           AND PROD.codsec       = SEC.codsec (+)
                           AND PROD.codcategoria = CAT.codcategoria (+)
                           AND PROD.codsubcategoria = SUBCAT.codsubcategoria (+)
                           AND PROD.codcategoria = SUBCAT.codcategoria (+)
                           AND CLI.LISTAPLPAG    = CATCLI.SIGLA (+)
                           AND NFE.codfornec     = esp.codcli (+)
                           AND NFE.CODFILIAL     = esp.codfil (+)
                           AND nvl(esp.mostra_dre,'S') = 'S'
                           AND NFE.CODFILIAL IN (<<FILIAIS>>)
                           AND NFE.TIPODESCARGA IN ('6','7')
                           AND MV.DTCANCEL IS NULL AND (NVL(NFE.OBS,'X') <> 'NF CANCELADA')
                         AND nvl(PED.CONDVENDA,1) IN ('1','3','5','6','8')
 AND NFE.DTENT >= To_Date('<<INI>>','dd/mm/yyyy')
 AND NFE.DTENT <= To_Date('<<FIM>>','dd/mm/yyyy')
 AND MV.CODFISCAL IN (1202,1411,1949,2202,2411,2949)
  )
 GROUP BY CODRCA, RCA~');
  medir('D   em partes, em memoria', q'~SELECT /*+ LEADING(NFE MV MVC PED) USE_HASH(CP) USE_HASH(CC) USE_HASH(CR) USE_HASH(REG) USE_HASH(ESP)
           NO_PUSH_PRED(CP) NO_PUSH_PRED(CC) NO_PUSH_PRED(CR) */ /* <<MARCA>> */
       CR.CODRCA, CR.RCA, COUNT(*) AS M_ITENS,
       SUM(( (nvl(MV.st,0)+nvl(MVC.vlfecp,0)) * MV.qt)) AS M_VLST_DEV,
       SUM((  ( mv.VLPIS - (mv.custocont * mv.PERPIS/100) ) * MV.qt  )) AS M_VLPIS_DEV,
       SUM((  ( mv.vlcofins - (mv.custocont * mv.PERCOFINS/100) ) * MV.qt )) AS M_VLCOFINS_DEV,
       SUM(( (DECODE(PED.CONDVENDA , 5, MV.pbonific*MV.qt, 6, MV.pbonific*MV.qt, 11, MV.pbonific*MV.qt, 12,MV.pbonific*MV.qt, 0))*-1 )) AS M_VLBONIFIC,
       SUM(( round( NVL(nvl(MV.QT,mv.QTCONT),0)*NVL(nvl(MV.punit,mv.punitcont),0) ,2))) AS M_VLDEVOLUCAO,
       SUM(case when CP.CODSEC = 1601 then 0 else ( (decode(MV.custofin,0,MV.custofinest, MV.custofin)-nvl(MV.st,0)) * MV.qt) end) AS M_VLCMVDEVOL,
       SUM(nvl((NVL(MV.QT,mv.qtcont)),0)) AS M_QDE_DEV,
       SUM(((NVL(MV.QT,0))*CP.pesobruto*-1)) AS M_PESOBRUTO
  FROM PCNFENT NFE, PCMOV MV, PCMOVCOMPLE MVC, PCPEDC PED, PCREGIAO REG,
       (select clie.codcli, ce.codfil, ce.mostra_dre from cliente_especial ce, pcclient clie where clie.codcliprinc = ce.codcli) esp,
       (SELECT /*+ NO_MERGE */
               PF.CODFILIAL, PF.CODPROD, PROD.CODSEC, PROD.qtunit, PROD.qtunitcx, PROD.pesobruto,
               PROD.descricao PRODUTO, nvl(PF.CLASSE,PROD.classe) as classe,
               FORN.codfornec, FORN.fornecedor, COMPR.matricula COD_COMPRADOR, COMPR.nome COMPRADOR,
               DEP.codepto, DEP.descricao DEPARTAMENTO, SEC.descricao AS SECAO,
               CAT.codcategoria, CAT.categoria, SUBCAT.codsubcategoria, SUBCAT.subcategoria,
               FORNECPRINC.codfornec AS COD_FORN_PRINC, FORNECPRINC.fornecedor FORNEC_PRINC,
               DIST.coddistrib, DIST.descricao as DESC_DISTRIB
          FROM PCPRODFILIAL PF, PCPRODUT PROD, PCFORNEC FORN, PCEMPR COMPR, PCDEPTO DEP, PCSECAO SEC,
               PCCATEGORIA CAT, PCSUBCATEGORIA SUBCAT, PCFORNEC FORNECPRINC, PCDISTRIB DIST
         WHERE PF.CODPROD        = PROD.CODPROD (+)
           AND PF.CODFILIAL      IN (<<FILIAIS>>)
           AND PROD.codfornec    = FORN.codfornec   (+)
           AND nvl(PF.CODCOMPRADOR,FORN.codcomprador) = COMPR.matricula
           AND PROD.codepto      = DEP.codepto   (+)
           AND PROD.codsec       = SEC.codsec (+)
           AND PROD.codcategoria = CAT.codcategoria (+)
           AND PROD.codsubcategoria = SUBCAT.codsubcategoria (+)
           AND PROD.codcategoria = SUBCAT.codcategoria (+)
           AND FORN.codfornecprinc = FORNECPRINC.codfornec (+)
           AND PROD.coddistrib    = DIST.coddistrib (+)) CP,
       (SELECT /*+ NO_MERGE */
               CLI.codcli, CLI.cliente, Cli.CGCENT, CLI.LISTAPLPAG as CODCATCLI, CATCLI.Descricao as CategCli, CLi.BAIRROENT,
               RAMO.codativ CODRAMO, RAMO.ramo, CLIPRINC.codcli CODCLIPRINC, CLIPRINC.cliente CLIENTEPRINC,
               CID.codcidade, CID.nomecidade, CID.uf, PCA.codpraca, PCA.praca, ROTA.codrota, ROTA.descricao ROTA, cli.TIPOFJ
          FROM PCCLIENT CLI, PCATIVI RAMO, PCCLIENT CLIPRINC, PCCIDADE CID, PCPRACA PCA, PCROTAEXP ROTA, TAB_CATEGORIA_CLI CATCLI
         WHERE CLI.codatv1       = RAMO.codativ
           AND CLI.codcliprinc   = CLIPRINC.codcli
           AND CLI.codcidade     = CID.codcidade
           AND CLI.codpraca      = PCA.codpraca
           AND PCA.rota          = ROTA.codrota
           AND CLI.LISTAPLPAG    = CATCLI.SIGLA (+)) CC,
       (SELECT /*+ NO_MERGE */
               RCA.codusur AS CODRCA, RCA.nome RCA, RCA.CPF, GA.codsupervisor AS CODGA, GA.nome GA, ger.codgerente, ger.nomegerente
          FROM PCUSUARI RCA, PCSUPERV GA, PCGERENTE GER
         WHERE RCA.CODSUPERVISOR = GA.CODSUPERVISOR
           AND GA.codgerente      = GER.codgerente (+)) CR
 WHERE NFE.numnota       = MV.numnota
   AND NFE.numtransent   = MV.numtransent
   AND mv.numtransitem   = mvc.numtransitem (+)
   AND MV.numped         = PED.numped    (+)
   AND MV.numregiao     = REG.numregiao
   AND MV.CODPROD        = CP.CODPROD
   AND NFE.CODFILIAL     = CP.CODFILIAL
   AND NFE.codfornec     = CC.codcli
   AND NFE.CODUSURDEVOL  = CR.CODRCA
   AND NFE.codfornec     = esp.codcli (+)
   AND NFE.CODFILIAL     = esp.codfil (+)
   AND nvl(esp.mostra_dre,'S') = 'S'
   AND NFE.CODFILIAL IN (<<FILIAIS>>)
   AND NFE.TIPODESCARGA IN ('6','7')
   AND MV.DTCANCEL IS NULL AND (NVL(NFE.OBS,'X') <> 'NF CANCELADA')
   AND nvl(PED.CONDVENDA,1) IN ('1','3','5','6','8')
   AND NFE.DTENT >= To_Date('<<INI>>','dd/mm/yyyy')
   AND NFE.DTENT <= To_Date('<<FIM>>','dd/mm/yyyy')
   AND MV.CODFISCAL IN (1202,1411,1949,2202,2411,2949)
 GROUP BY CR.CODRCA, CR.RCA~');

  conferir_datas;

  recorte('F  um mes, 8 filiais', c_oito, '01/05/2026', '31/05/2026');
  medir('F   N4 por RCA', v_partes, c_pela_data);
  v_campos := 'CC.codcli, CC.cliente, CP.CODPROD, CP.PRODUTO';
  medir('F   N4 por cliente e produto', v_partes, c_pela_data);

  diga(' ');
  diga('O CAMINHO QUE O ORACLE ESCOLHEU NO L');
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
