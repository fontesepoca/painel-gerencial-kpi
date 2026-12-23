-- rt16b — Por que o PARALLEL deixou a apuração mais lenta, e se dá para prendê-lo ao faturamento.
--
-- POR QUE EXISTE
--   O rt14 com as opções da tarefa 16 ligadas deu os mesmos números, mas levou 4.184 s contra
--   1.175 s. O R07 é o R01 sem o ramo de devolução: ele levou 8 s, e o R01, 124 s. A suspeita é
--   que o /*+ PARALLEL(4) */, escrito no SELECT do faturamento, valha para a consulta INTEIRA e
--   estrague o plano da devolução. A rt15 não veria isso: ela mediu o faturamento sozinho.
--
-- O QUE RODA (R01, com o SQL que a API envia; de 4 a 6 minutos, e a saída só aparece no fim)
--   0   o que o banco ainda guarda das apurações do rt14: prova que as opções estavam ligadas
--   2   o tempo das três versões, na ordem A C B C A, na mesma foto do banco:
--         A  sem PARALLEL
--         B  PARALLEL(4), como a API manda hoje com a opção ligada
--         C  PARALLEL preso às tabelas do faturamento, uma a uma
--       O A é o primeiro e o último porque o cache o ajuda muito: um é o pior caso, o outro o melhor.
--
-- COMO RODAR
--   Como script (F5 no SQL Developer), com o usuário da API (EPCTI), numa planilha SEM transação
--   aberta, fora do horário de pico. Só lê: não grava nada. Devolva a saída inteira.
--
-- RESULTADO (23/12/2026 08:39)
--   A 74,78 s · C 54,93 s · B 84,87 s · C 36,22 s · A 13,52 s, todos IGUAIS, com 275 linhas.
--   O B usou 16 processos e o C, 8: o hint sem tabela passa do faturamento e abre outro trecho em
--   paralelo. Preso às tabelas, ele é mais rápido que o B, mas perde do A com os dados em memória:
--   num mês, o PARALLEL não compensa de nenhum jeito. O período longo é a rt16c.
--   A 1ª versão deste script também comparava os planos; a PLAN_TABLE do EPCTI é antiga, sem a
--   OBJECT_ALIAS, e essa parte saiu.
--   processos= é o da última consulta paralela da sessão: no A, é resíduo da anterior.
--   "IGUAIS" compara linhas e a soma de cada coluna com a primeira consulta que rodou.
--
-- O SQL sai do MontadorRentabilidade (R01, todos os acessos, LB_DE na API). Não edite à mão.

SET SERVEROUTPUT ON SIZE UNLIMITED
SET DEFINE OFF

DECLARE
  c_todos   CONSTANT VARCHAR2(100) := '/*+ PARALLEL(4) */';
  c_tabelas CONSTANT VARCHAR2(400) :=
    'NFS RCA GA PL CLI MV MVC PROD PF FORN COMPR CLIPRINC CID PCA REG ROTA DEP SEC CAT SUBCAT ' ||
    'RAMO EMIT CAR MOT PED FORNECPRINC DIST GER COB CATCLI';
  v_so_fat    VARCHAR2(1000);
  v_sql       VARCHAR2(32767);
  v_primeira  VARCHAR2(4000);
  e_transacao EXCEPTION;
  PRAGMA EXCEPTION_INIT(e_transacao, -1453);

  PROCEDURE diga(p_texto VARCHAR2) IS
  BEGIN
    DBMS_OUTPUT.PUT_LINE(p_texto);
  END;

  FUNCTION com(p_hint VARCHAR2) RETURN VARCHAR2 IS
  BEGIN
    RETURN REPLACE(v_sql, '<<HINT>>', p_hint);
  END;

  PROCEDURE apuracoes_do_rt14 IS
    v_consultas NUMBER;
    v_paralelas NUMBER;
    v_sem_lb_de NUMBER;
    v_processos NUMBER;
    v_primeiro  DATE;
    v_ultimo    DATE;
  BEGIN
    EXECUTE IMMEDIATE q'~
      SELECT COUNT(*),
             COUNT(CASE WHEN sql_fulltext LIKE '%PARALLEL(4)%' THEN 1 END),
             COUNT(CASE WHEN sql_fulltext NOT LIKE '%LB_DE%' THEN 1 END),
             NVL(SUM(px_servers_executions), 0), MIN(last_active_time), MAX(last_active_time)
        FROM v$sql
       WHERE parsing_schema_name = USER
         AND command_type = 3
         AND last_active_time > SYSDATE - 2
         AND sql_fulltext LIKE '%RECEITA_LIQUIDA%'
         AND sql_fulltext NOT LIKE '%v$sql%'~'
      INTO v_consultas, v_paralelas, v_sem_lb_de, v_processos, v_primeiro, v_ultimo;
    diga('0  apuracoes guardadas=' || v_consultas || '   com PARALLEL=' || v_paralelas ||
         '   sem LB_DE=' || v_sem_lb_de || '   processos usados=' || v_processos ||
         '   de ' || TO_CHAR(v_primeiro, 'dd/mm hh24:mi') || ' a ' || TO_CHAR(v_ultimo, 'dd/mm hh24:mi'));
  EXCEPTION
    WHEN OTHERS THEN diga('0  sem leitura da V$SQL: ' || SQLERRM);
  END;

  FUNCTION processos RETURN VARCHAR2 IS
    v_n NUMBER;
  BEGIN
    EXECUTE IMMEDIATE
      'SELECT MAX(last_query) FROM v$pq_sesstat WHERE statistic = ''Server Threads''' INTO v_n;
    RETURN TO_CHAR(v_n);
  EXCEPTION
    WHEN OTHERS THEN RETURN 'sem acesso';
  END;

  -- Lê o resultado linha a linha, como a API: embrulhar a consulta num COUNT mudaria o plano.
  PROCEDURE medir(p_rotulo VARCHAR2, p_sql VARCHAR2) IS
    TYPE t_somas IS TABLE OF NUMBER INDEX BY PLS_INTEGER;
    v_cursor  INTEGER;
    v_colunas INTEGER;
    v_desc    DBMS_SQL.DESC_TAB;
    v_somas   t_somas;
    v_numero  NUMBER;
    v_texto   VARCHAR2(4000);
    v_linhas  PLS_INTEGER := 0;
    v_marca   VARCHAR2(4000);
    v_inicio  NUMBER := DBMS_UTILITY.GET_TIME;
    v_tempo   NUMBER;
    v_nada    INTEGER;
  BEGIN
    v_cursor := DBMS_SQL.OPEN_CURSOR;
    DBMS_SQL.PARSE(v_cursor, p_sql, DBMS_SQL.NATIVE);
    DBMS_SQL.DESCRIBE_COLUMNS(v_cursor, v_colunas, v_desc);
    FOR i IN 1 .. v_colunas LOOP
      v_somas(i) := 0;
      IF v_desc(i).col_type = 2 THEN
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
          v_somas(i) := v_somas(i) + NVL(v_numero, 0);
        ELSE
          DBMS_SQL.COLUMN_VALUE(v_cursor, i, v_texto);
          v_somas(i) := v_somas(i) + NVL(LENGTH(v_texto), 0);
        END IF;
      END LOOP;
    END LOOP;
    v_tempo := (DBMS_UTILITY.GET_TIME - v_inicio) / 100;
    DBMS_SQL.CLOSE_CURSOR(v_cursor);

    v_marca := v_linhas;
    FOR i IN 1 .. v_colunas LOOP
      v_marca := v_marca || '|' || ROUND(v_somas(i), 2);
    END LOOP;
    IF v_primeira IS NULL THEN v_primeira := v_marca; END IF;
    diga('2  ' || RPAD(p_rotulo, 26) || LPAD(TO_CHAR(v_tempo, 'FM999990.00'), 9) || ' s   linhas=' || v_linhas ||
         '   processos=' || processos || '   ' || CASE WHEN v_marca = v_primeira THEN 'IGUAIS' ELSE 'DIFERE' END);
    IF v_marca <> v_primeira THEN
      diga('      primeira: ' || v_primeira);
      diga('      esta:     ' || v_marca);
    END IF;
  EXCEPTION
    WHEN OTHERS THEN
      diga('2  ' || RPAD(p_rotulo, 26) || ' ERRO: ' || SQLERRM);
      IF v_cursor IS NOT NULL AND DBMS_SQL.IS_OPEN(v_cursor) THEN DBMS_SQL.CLOSE_CURSOR(v_cursor); END IF;
  END;
BEGIN
  SET TRANSACTION READ ONLY; -- falha se houver transacao aberta

  SELECT '/*+ ' || LISTAGG('PARALLEL(' || REGEXP_SUBSTR(c_tabelas, '[^ ]+', 1, LEVEL) || ' 4)', ' ')
                     WITHIN GROUP (ORDER BY LEVEL) || ' */'
    INTO v_so_fat
    FROM dual
 CONNECT BY LEVEL <= REGEXP_COUNT(c_tabelas, '[^ ]+');

  v_sql := q'~
select
        '' as Rank,
CODRCA, RCA,
RECEITA_BRUTA,ABAT_DESC,Perc_Desc,DEVOLUCAO,Perc_Dev,RECEITA_LIQUIDA,Perc_Part,  VLST_LIQ, CMV, CMV_DEV, CMV_LIQ,LB, PERC_LB,MKP,PzMedio, QDE,QDE_DEV,QDE_BNF
   ,liv_deb, Decode(qtunit,0,0, DECODE( (QDE-QDE_DEV),0,0, ( (RECEITA_LIQUIDA / (QDE-QDE_DEV)) / qtunit ) ) ) AS PUNIT_MED,
   pesobruto, DECODE((QDE-QDE_DEV),0,0, (RECEITA_LIQUIDA / (QDE-QDE_DEV) ) )  AS PUNIT_MED_CX, QDECX
 FROM (
 select
A.CODRCA, A.RCA,
        vltabela as RECEITA_BRUTA
        ,vldesconto as ABAT_DESC
        ,ROUND((CASE WHEN vltabela > 0 THEN ( vldesconto / vltabela ) * 100 ELSE 0 END  ),5)  Perc_Desc
        ,vldevolucao as DEVOLUCAO
        ,ROUND((CASE WHEN vltabela > 0 THEN ( vldevolucao / vltabela ) * 100 ELSE 0 END  ),5)  Perc_Dev
        ,Venda_Liq as RECEITA_LIQUIDA
        ,ROUND((CASE WHEN sum(Venda_Liq) over (partition by '') > 0 THEN ( Venda_Liq / sum(Venda_Liq) over (partition by '') ) * 100 ELSE 0 END  ),5)  Perc_Part
        ,VLST_LIQ, VLPIS_LIQ,  VLCOFINS_LIQ
        ,vlcustofin as CMV
        ,vlcmvdevol as CMV_DEV
        ,(vlcustofin - vlcmvdevol) CMV_LIQ
        ,( ( vltabela - vldevolucao - vldesconto) - vlcustofin + vlcmvdevol - VLST_LIQ ) LB
        ,( CASE
            WHEN Venda_Liq > 0.0099 THEN ROUND( (( ( vltabela - vldevolucao - vldesconto) - vlcustofin + vlcmvdevol  - VLST_LIQ ) / Venda_Liq) * 100 , 5)
            WHEN Venda_Liq < 0 THEN ROUND( (( ( vltabela - vldevolucao - vldesconto) - vlcustofin + vlcmvdevol  - VLST_LIQ ) / Venda_Liq) * -100 , 5)
            WHEN (Venda_Liq between 0 and 0.0099)  AND (vlcustofin > 0) THEN -100
            WHEN (Venda_Liq between 0 and 0.0099)  AND (vlcustofin < 0) THEN 100
            ELSE 0 END )  PERC_LB
        ,( CASE WHEN (vlcustofin - vlcmvdevol) > 0 THEN
            ROUND((( ( vltabela - vldevolucao - vldesconto) - vlcustofin + vlcmvdevol  - VLST_LIQ - VLPIS_LIQ - VLCOFINS_LIQ ) / (vlcustofin - vlcmvdevol))*100,5) ELSE 0 END ) MKP
        ,( CASE WHEN vltabela > 0 THEN ROUND((NUMDIAS / vltabela),0) ELSE 0 END )  PzMedio
        , QDE, QDECX, QDE_DEV, QDE_BNF
      ,vlbonific as liv_deb, pesobruto, qtunit, qtunitcx
 FROM (
         select
CODRCA, RCA,
                sum(NVL(NUMDIAS,0)) NUMDIAS,
                sum(NVL(vlcustofin,0)) vlcustofin, sum(NVL(vlvenda,0)) vlvenda, sum(NVL(vltabela,0)) vltabela,
                sum(NVL(vldevolucao,0)) vldevolucao, sum(NVL(vlcmvdevol,0)) vlcmvdevol,
                ( sum(NVL(vltabela,0)) - sum(NVL(vldevolucao,0)) - (sum(NVL(vltabela,0)) - sum(NVL(vlvenda,0))) - (sum(NVL(VLST,0)) - sum(NVL(VLST_DEV,0))) ) Venda_Liq,
                (sum(NVL(vltabela,0)) - sum(NVL(vlvenda,0))) vldesconto,
                sum(NVL(VLST,0))     - sum(NVL(VLST_DEV,0))      as VLST_LIQ,
                sum(NVL(VLPIS,0))    - sum(NVL(VLPIS_dev,0))     as VLPIS_LIQ,
                sum(NVL(vlcofins,0)) - sum(NVL(vlcofins_dev,0))  as VLCOFINS_LIQ,
                sum(nvl(vlbonific,0)) vlbonific,
                sum(nvl(QDE,0)) QDE, sum(nvl(QDECX,0)) QDECX, sum(nvl(QDE_DEV,0)) QDE_DEV, sum(nvl(QDE_BNF,0)) QDE_BNF, sum(nvl(pesobruto,0)) as pesobruto, max(nvl(qtunit,0)) as qtunit, max(nvl(qtunitcx,0)) as qtunitcx
         FROM (
                   (    SELECT NFE.codfilial,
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
                           AND NFE.CODFILIAL IN ('7')
                           AND NFE.TIPODESCARGA IN ('6','7')
                           AND MV.DTCANCEL IS NULL AND (NVL(NFE.OBS,'X') <> 'NF CANCELADA')
                         AND nvl(PED.CONDVENDA,1) IN ('1','3','5','6','8')
 AND NFE.DTENT >= To_Date('01/11/2026','dd/mm/yyyy')
 AND NFE.DTENT <= To_Date('30/11/2026','dd/mm/yyyy')
 AND MV.CODFISCAL IN (1202,1411,1949,2202,2411,2949)
                   )
             union all
                   (  SELECT <<HINT>> NFS.CODFILIAL,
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
                         AND NFS.CODFILIAL     IN ('7')
                         And (( CLI.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil IN ('7') AND mostra_dre = 'N')) OR ( CLI.CodCliPrinc is null ) OR (NFS.CONDVENDA in (5,10)) )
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
                         AND NFS.DTSAIDA >= To_Date('01/11/2026','dd/mm/yyyy')
                         AND NFS.DTSAIDA <= To_Date('30/11/2026','dd/mm/yyyy')
  AND prod.CODSEC <> 1601
  )
              )
         group by CODRCA, RCA
      ) A
 )
 ORDER BY RECEITA_LIQUIDA desc
~';

  diga('rt16b - R01, SQL da API  (' || TO_CHAR(SYSDATE, 'dd/mm/yyyy hh24:mi') || ')');
  apuracoes_do_rt14;

  medir('A  sem PARALLEL', com(''));
  medir('C  so no faturamento', com(v_so_fat));
  medir('B  PARALLEL na consulta', com(c_todos));
  medir('C  so no faturamento', com(v_so_fat));
  medir('A  sem PARALLEL', com(''));
  COMMIT; -- encerra a transacao de leitura; nao ha nada gravado
EXCEPTION
  WHEN e_transacao THEN
    diga('Ha uma transacao aberta nesta planilha. Abra uma nova conexao e rode la.');
  WHEN OTHERS THEN
    COMMIT;
    diga('ERRO: ' || SQLERRM);
END;
/
