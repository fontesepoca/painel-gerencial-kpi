-- rt15b — O paralelo devolve os mesmos números? E a enxuta ainda ganha com ele ligado?
--
-- POR QUE EXISTE
--   Na 2ª passada do R01 da rt15, a soma do 6 (PARALLEL) saiu 85.056,00 acima da do 2, com as
--   mesmas 276.611 linhas. Na 1ª passada, e no R58, elas eram iguais. O SQL dos dois é o mesmo
--   fora o hint, e nada nele depende da ordem de leitura nem da hora. A suspeita é cadastro
--   alterado entre um bloco e o outro; esta conferência prova ou derruba isso.
--
-- COMO
--   SET TRANSACTION READ ONLY: todas as consultas enxergam a MESMA foto do banco, a do começo.
--   Com a mesma foto, diferença entre 2 e 6 só pode vir do paralelo, e a saída diz a coluna.
--
-- O QUE RODA, NESTA ORDEM (R01, cerca de 2 min pela medição da rt15)
--   6   o faturamento com PARALLEL(4). Vai PRIMEIRO de propósito: na rt15 ele rodou sempre por
--       último, com os dados já em memória
--   2   o faturamento sem hint
--   7   o faturamento ENXUTO com PARALLEL(4). É o que decide a tarefa 17: se não ganhar do 6, a
--       enxuta não acrescenta nada ao paralelo
--
-- COMO RODAR
--   Como script (F5 no SQL Developer), com o usuário da API (EPCTI), numa planilha SEM transação
--   aberta. Só lê: não grava nada. Devolva a saída inteira.
--
-- COMO LER
--   "2 x 6: IGUAIS"  o paralelo não muda número, e a diferença da rt15 foi a base viva. O total
--                    do 2 também deve sair diferente de 1501604417,2, o das 15:57.
--   "2 x 6: DIFERE"  o paralelo muda número: a tarefa 16 NÃO liga o hint.
--   "7 x 2"          compara só as colunas que o group by consome.
--   processos=       quantos processos paralelos o banco deu de fato; só interessa no 6 e no 7.
--                    "sem acesso" = o usuário não lê a V$PQ_SESSTAT; o resto vale igual.
--
-- O SQL é o da rt15, com cada coluna somada à parte.

SET SERVEROUTPUT ON SIZE UNLIMITED
SET DEFINE OFF

DECLARE
  c_hint          CONSTANT VARCHAR2(30) := '/*+ PARALLEL(4) */';
  c_nomes_cheio   CONSTANT VARCHAR2(4000) :=
    'linhas|CODFILIAL|DATA|DIASEM|REF|ANO|NUMPED|NUMNOTA|' ||
    'NUMCAR|CODEMITENTE|EMITENTE|COD_COMPRADOR|COMPRADOR|CODFORNEC|FORNECEDOR|CODCLIPRINC|' ||
    'CLIENTEPRINC|CODCLI|CLIENTE|CGCENT|CODCATCLI|CATEGCLI|BAIRROENT|CODRAMO|' ||
    'RAMO|CODCIDADE|NOMECIDADE|CODPRACA|PRACA|CODMOTORISTA|MOTORISTA|NUMREGIAO|' ||
    'REGIAO|UF|CODROTA|ROTA|CODGA|GA|CODRCA|RCA|' ||
    'CPF|CODEPTO|DEPARTAMENTO|CODSEC|SECAO|CODCATEGORIA|CATEGORIA|CODSUBCATEGORIA|' ||
    'SUBCATEGORIA|CODPROD|PRODUTO|CLASSE|CODCOB|COBRANCA|CONDVENDA|CODPLPAG|' ||
    'PLANOPG|ORIGEMPED|NUMDIAS|VLCUSTOFIN|VLST|VLST_DEV|VLPIS|VLPIS_DEV|' ||
    'VLCOFINS|VLCOFINS_DEV|VLVENDA|VLTABELA|VLBONIFIC|VLDEVOLUCAO|VLCMVDEVOL|VLCUSTOREP|' ||
    'COD_FORN_PRINC|FORNEC_PRINC|CODDISTRIB|DESC_DISTRIB|CODGERENTE|NOMEGERENTE|CODMOTIVO|MOTIVO|' ||
    'CULPARCA|TIPOFJ|QDE|QDECX|QDE_DEV|QDE_BNF|QDE_EST|PESOBRUTO|' ||
    'QTUNIT|QTUNITCX';
  c_nomes_enxuto  CONSTANT VARCHAR2(4000) :=
    'linhas|CODRCA|RCA|NUMDIAS|VLCUSTOFIN|VLST|VLST_DEV|VLPIS|' ||
    'VLPIS_DEV|VLCOFINS|VLCOFINS_DEV|VLVENDA|VLTABELA|VLBONIFIC|VLDEVOLUCAO|VLCMVDEVOL|' ||
    'QDE|QDECX|QDE_DEV|QDE_BNF|QDE_EST|PESOBRUTO|QTUNIT|QTUNITCX|' ||
    'VLCUSTOREP';
  v_cheio         VARCHAR2(32767);
  v_enxuto        VARCHAR2(32767);
  v_2             VARCHAR2(4000);
  v_6             VARCHAR2(4000);
  v_7             VARCHAR2(4000);
  e_transacao     EXCEPTION;
  PRAGMA EXCEPTION_INIT(e_transacao, -1453);

  FUNCTION item(p_lista VARCHAR2, p_pos PLS_INTEGER) RETURN VARCHAR2 IS
  BEGIN
    RETURN REGEXP_SUBSTR(p_lista, '[^|]+', 1, p_pos);
  END;

  FUNCTION valor(p_nomes VARCHAR2, p_valores VARCHAR2, p_nome VARCHAR2) RETURN VARCHAR2 IS
  BEGIN
    FOR i IN 1 .. REGEXP_COUNT(p_nomes, '[^|]+') LOOP
      IF item(p_nomes, i) = p_nome THEN RETURN item(p_valores, i); END IF;
    END LOOP;
    RETURN NULL;
  END;

  -- A soma de todas as colunas, sem a contagem de linhas. É a soma= da rt15, a menos de
  -- centavos: aqui cada coluna é arredondada antes de somar.
  FUNCTION total(p_valores VARCHAR2) RETURN NUMBER IS
    v_total NUMBER := 0;
  BEGIN
    FOR i IN 2 .. REGEXP_COUNT(p_valores, '[^|]+') LOOP
      v_total := v_total + TO_NUMBER(item(p_valores, i));
    END LOOP;
    RETURN v_total;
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

  FUNCTION medir(p_rotulo VARCHAR2, p_sql VARCHAR2, p_hint VARCHAR2) RETURN VARCHAR2 IS
    v_inicio  NUMBER := DBMS_UTILITY.GET_TIME;
    v_valores VARCHAR2(4000);
    v_tempo   NUMBER;
  BEGIN
    EXECUTE IMMEDIATE REPLACE(p_sql, '<<HINT>>', p_hint) INTO v_valores;
    v_tempo := (DBMS_UTILITY.GET_TIME - v_inicio) / 100;
    DBMS_OUTPUT.PUT_LINE(
      RPAD(p_rotulo, 40) || LPAD(TO_CHAR(v_tempo, 'FM999990.00'), 10) || ' s' ||
      '   linhas=' || item(v_valores, 1) || '   soma=' || TO_CHAR(total(v_valores)) ||
      '   processos=' || processos);
    RETURN v_valores;
  EXCEPTION
    WHEN OTHERS THEN
      DBMS_OUTPUT.PUT_LINE(RPAD(p_rotulo, 40) || ' ERRO: ' || SQLERRM);
      RETURN NULL;
  END;

  PROCEDURE comparar(p_titulo VARCHAR2, p_nomes_a VARCHAR2, p_a VARCHAR2, p_nomes_b VARCHAR2, p_b VARCHAR2) IS
    v_nome       VARCHAR2(60);
    v_va         VARCHAR2(60);
    v_vb         VARCHAR2(60);
    v_diferentes PLS_INTEGER := 0;
  BEGIN
    IF p_a IS NULL OR p_b IS NULL THEN
      DBMS_OUTPUT.PUT_LINE(p_titulo || ': NAO COMPARADO (uma das consultas deu erro)');
      RETURN;
    END IF;
    FOR i IN 1 .. REGEXP_COUNT(p_nomes_a, '[^|]+') LOOP
      v_nome := item(p_nomes_a, i);
      v_va := item(p_a, i);
      v_vb := valor(p_nomes_b, p_b, v_nome);
      IF v_va = v_vb THEN
        NULL;
      ELSE
        v_diferentes := v_diferentes + 1;
        DBMS_OUTPUT.PUT_LINE('   ' || RPAD(v_nome, 20) || v_va || '  x  ' || NVL(v_vb, '(vazio)'));
      END IF;
    END LOOP;
    DBMS_OUTPUT.PUT_LINE(p_titulo || ': ' ||
      CASE WHEN v_diferentes = 0 THEN 'IGUAIS' ELSE 'DIFERE em ' || v_diferentes || ' coluna(s)' END ||
      ' (' || REGEXP_COUNT(p_nomes_a, '[^|]+') || ' conferidas)');
  END;
BEGIN
  SET TRANSACTION READ ONLY;
  DBMS_OUTPUT.PUT_LINE('rt15b - R01, mesma foto do banco  (' || TO_CHAR(SYSDATE, 'dd/mm/yyyy hh24:mi') || ')');

  v_cheio := q'~
SELECT <<HINT>>
       COUNT(*)
       ||'|'|| ROUND(SUM(NVL(LENGTH("CODFILIAL"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("DATA"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("DIASEM"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("REF"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("ANO"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("NUMPED"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("NUMNOTA"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("NUMCAR"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CODEMITENTE"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("EMITENTE"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("COD_COMPRADOR"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("COMPRADOR"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("CODFORNEC"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("FORNECEDOR"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CODCLIPRINC"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("CLIENTEPRINC"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CODCLI"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CLIENTE"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("CGCENT"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CODCATCLI"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CATEGCLI"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("BAIRROENT"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CODRAMO"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("RAMO"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("CODCIDADE"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("NOMECIDADE"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CODPRACA"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("PRACA"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CODMOTORISTA"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("MOTORISTA"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("NUMREGIAO"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("REGIAO"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("UF"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("CODROTA"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("ROTA"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CODGA"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("GA"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CODRCA"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("RCA"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("CPF"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CODEPTO"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("DEPARTAMENTO"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("CODSEC"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("SECAO"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CODCATEGORIA"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("CATEGORIA"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CODSUBCATEGORIA"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("SUBCATEGORIA"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("CODPROD"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("PRODUTO"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CLASSE"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("CODCOB"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("COBRANCA"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CONDVENDA"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("CODPLPAG"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("PLANOPG"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("ORIGEMPED"),0)),2)
       ||'|'|| ROUND(SUM(NVL(NUMDIAS,0)),2) ||'|'|| ROUND(SUM(NVL(VLCUSTOFIN,0)),2) ||'|'|| ROUND(SUM(NVL(VLST,0)),2)
       ||'|'|| ROUND(SUM(NVL(VLST_DEV,0)),2) ||'|'|| ROUND(SUM(NVL(VLPIS,0)),2) ||'|'|| ROUND(SUM(NVL(VLPIS_DEV,0)),2)
       ||'|'|| ROUND(SUM(NVL(VLCOFINS,0)),2) ||'|'|| ROUND(SUM(NVL(VLCOFINS_DEV,0)),2) ||'|'|| ROUND(SUM(NVL(VLVENDA,0)),2)
       ||'|'|| ROUND(SUM(NVL(VLTABELA,0)),2) ||'|'|| ROUND(SUM(NVL(VLBONIFIC,0)),2) ||'|'|| ROUND(SUM(NVL(VLDEVOLUCAO,0)),2)
       ||'|'|| ROUND(SUM(NVL(VLCMVDEVOL,0)),2) ||'|'|| ROUND(SUM(NVL(VLCUSTOREP,0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("COD_FORN_PRINC"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("FORNEC_PRINC"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CODDISTRIB"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("DESC_DISTRIB"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("CODGERENTE"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("NOMEGERENTE"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CODMOTIVO"),0)),2)
       ||'|'|| ROUND(SUM(NVL(LENGTH("MOTIVO"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("CULPARCA"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("TIPOFJ"),0)),2)
       ||'|'|| ROUND(SUM(NVL(QDE,0)),2) ||'|'|| ROUND(SUM(NVL(QDECX,0)),2) ||'|'|| ROUND(SUM(NVL(QDE_DEV,0)),2)
       ||'|'|| ROUND(SUM(NVL(QDE_BNF,0)),2) ||'|'|| ROUND(SUM(NVL(QDE_EST,0)),2) ||'|'|| ROUND(SUM(NVL(PESOBRUTO,0)),2)
       ||'|'|| ROUND(SUM(NVL(QTUNIT,0)),2) ||'|'|| ROUND(SUM(NVL(QTUNITCX,0)),2)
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
~';

  v_enxuto := q'~
SELECT <<HINT>>
       COUNT(*)
       ||'|'|| ROUND(SUM(NVL(LENGTH("CODRCA"),0)),2) ||'|'|| ROUND(SUM(NVL(LENGTH("RCA"),0)),2) ||'|'|| ROUND(SUM(NVL(NUMDIAS,0)),2)
       ||'|'|| ROUND(SUM(NVL(VLCUSTOFIN,0)),2) ||'|'|| ROUND(SUM(NVL(VLST,0)),2) ||'|'|| ROUND(SUM(NVL(VLST_DEV,0)),2)
       ||'|'|| ROUND(SUM(NVL(VLPIS,0)),2) ||'|'|| ROUND(SUM(NVL(VLPIS_DEV,0)),2) ||'|'|| ROUND(SUM(NVL(VLCOFINS,0)),2)
       ||'|'|| ROUND(SUM(NVL(VLCOFINS_DEV,0)),2) ||'|'|| ROUND(SUM(NVL(VLVENDA,0)),2) ||'|'|| ROUND(SUM(NVL(VLTABELA,0)),2)
       ||'|'|| ROUND(SUM(NVL(VLBONIFIC,0)),2) ||'|'|| ROUND(SUM(NVL(VLDEVOLUCAO,0)),2) ||'|'|| ROUND(SUM(NVL(VLCMVDEVOL,0)),2)
       ||'|'|| ROUND(SUM(NVL(QDE,0)),2) ||'|'|| ROUND(SUM(NVL(QDECX,0)),2) ||'|'|| ROUND(SUM(NVL(QDE_DEV,0)),2)
       ||'|'|| ROUND(SUM(NVL(QDE_BNF,0)),2) ||'|'|| ROUND(SUM(NVL(QDE_EST,0)),2) ||'|'|| ROUND(SUM(NVL(PESOBRUTO,0)),2)
       ||'|'|| ROUND(SUM(NVL(QTUNIT,0)),2) ||'|'|| ROUND(SUM(NVL(QTUNITCX,0)),2) ||'|'|| ROUND(SUM(NVL(VLCUSTOREP,0)),2)
  FROM (
SELECT RCA.codusur AS CODRCA, RCA.nome RCA,
       (NVL(PL.NUMDIAS,0)*  ((NVL(MV.PUNIT,0)+NVL(MV.pbonific,0)) * NVL(MV.QT,0))) NUMDIAS,
       case when PROD.CODSEC = 1601 then 0 else  ( (decode(MV.custofin,0,MV.custofinest, MV.custofin)-nvl(MV.st,0)-nvl(MVC.vlfecp,0)) * MV.qt) end VLCUSTOFIN,
       ( (nvl(MV.st,0)+nvl(MVC.vlfecp,0)) * MV.qt) VLST, 0 as VLST_DEV,
       (  ( mv.VLPIS - (mv.custocont * mv.PERPIS/100) ) * MV.qt  ) as VLPIS, 0 AS VLPIS_dev,
       (  ( mv.vlcofins - (mv.custocont * mv.PERCOFINS/100) ) * MV.qt ) as vlcofins, 0 AS vlcofins_dev,
       ( ROUND(  DECODE(NFS.CONDVENDA , 4, (MV.punitcont * MV.qtcont) , (MV.punit * MV.qt))  ,2) ) as VLVENDA,
       ( DECODE(NFS.CONDVENDA , 4, (MV.punitcont * MV.qtcont) , (MV.ptabela * MV.qt) ) ) as VLTABELA,
       (DECODE(NFS.CONDVENDA , 5, MV.pbonific*MV.qt, 6, MV.pbonific*MV.qt, 11, MV.pbonific*MV.qt, 12,MV.pbonific*MV.qt, 0)) VLBONIFIC,
       0 AS VLDEVOLUCAO, 0 AS VLCMVDEVOL, 0 as VLCUSTOREP,
       ( DECODE(NFS.CONDVENDA , 4, MV.qtcont ,MV.qt ) ) AS QDE, ( ( DECODE(NFS.CONDVENDA , 4, MV.qtcont ,MV.qt ) ) / prod.qtunitcx) as QDECX, 0 as QDE_DEV,
       (DECODE(NFS.CONDVENDA , 5, MV.qt, 6, MV.qt, 11, MV.qt, 12, MV.qt, 0)) QDE_BNF,  0 as QDE_EST,
       (( DECODE(NFS.CONDVENDA , 4, MV.qtcont ,MV.qt ) ) *  PROD.pesobruto) as pesobruto , PROD.qtunit, PROD.qtunitcx
  FROM PCNFSAID   NFS, PCUSUARI   RCA, PCSUPERV   GA, PCPLPAG   PL,
       PCCLIENT   CLI, PCMOV MV, PCMOVCOMPLE MVC, PCPRODUT   PROD, PCPRODFILIAL PF,
       PCFORNEC   FORN, PCEMPR   COMPR, PCCLIENT   CLIPRINC, PCCIDADE   cid,
       PCPRACA   PCA, PCREGIAO   REG, PCROTAEXP   ROTA,
       PCDEPTO   DEP, PCATIVI   RAMO
 WHERE NFS.CODUSUR       = RCA.CODUSUR
   AND RCA.CODSUPERVISOR = GA.CODSUPERVISOR
   AND NFS.CODPLPAG      = PL.CODPLPAG
   AND NFS.CODCLI        = CLI.CODCLI
   AND CLI.codatv1       = RAMO.codativ
   AND NFS.numnota       = MV.numnota
   AND NFS.numtransvenda = MV.numtransvenda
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
   AND ( (NVL(NFS.VLTABELA,0) > 0) OR (NVL(NFS.VLTOTGER,0) > 0)  OR (NVL(NFS.VLTOTAL,0) > 0) OR (NVL(NFS.VLCUSTOFIN,0) > 0) )
   AND MV.DTCANCEL  IS NULL
   AND NFS.DTCANCEL IS NULL
   AND MV.CODFISCAL IN (5102,5502,5114,5115,5403,6403,5405,5117,5119,5910,5922,6108,6922,6102,6114,6115,6117,6119,6404,6910)
   AND NFS.CONDVENDA IN ('1','3','5','6','8')
   AND NFS.DTSAIDA >= To_Date('01/11/2026','dd/mm/yyyy')
   AND NFS.DTSAIDA <= To_Date('30/11/2026','dd/mm/yyyy')
   AND prod.CODSEC <> 1601
  )
~';

  v_6 := medir('6  faturamento PARALLEL(4)', v_cheio, c_hint);
  v_2 := medir('2  faturamento', v_cheio, '');
  v_7 := medir('7  faturamento enxuto PARALLEL(4)', v_enxuto, c_hint);

  comparar('2 x 6', c_nomes_cheio, v_2, c_nomes_cheio, v_6);
  comparar('7 x 2', c_nomes_enxuto, v_7, c_nomes_cheio, v_2);

  COMMIT; -- encerra a transacao de leitura; nao ha nada gravado
EXCEPTION
  WHEN e_transacao THEN
    DBMS_OUTPUT.PUT_LINE('Ha uma transacao aberta nesta planilha. Abra uma nova conexao e rode la.');
END;
/
