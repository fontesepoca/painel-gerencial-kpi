-- rt15 — O tempo de cada bloco da consulta da Rentabilidade, cronometrado dentro do banco.
--
-- Molde: dc45_tempo_de_cada_bloco.sql, da DRE. Decide, com números, quais das tarefas 16
-- (%Desp em paralelo, hint PARALLEL) e 17 (consulta enxuta) valem o esforço.
--
-- QUANTO CUSTA (estimativa da revisão, NÃO medida)
--   R01: cerca de 4 min por passada. R58: cerca de 15 a 25 min por passada. As duas passadas
--   dos dois somam cerca de 40 a 60 min, menos com o cache quente.
--   Isto roda em PRODUÇÃO: rode FORA DO HORÁRIO DE PICO. O 6 ocupa processos paralelos do banco.
--   O R58 não imprime NADA até o bloco dele terminar. NÃO CANCELE o bloco do R58 antes de ele
--   imprimir: a saída se perde.
--
-- COMO RODAR
--   Com o MESMO usuário que a API usa (EPCTI), em SQL*Plus, SQLcl ou SQL Developer, como
--   script (F5 no SQL Developer), não comando a comando. As duas linhas SET abaixo ligam a
--   saída do servidor; se a sua ferramenta não mostrar DBMS_OUTPUT, avise que isto volta como
--   SELECT.
--
--   RODE O R01 PRIMEIRO; O R58 PODE FICAR PARA DEPOIS. Cada cenário é um bloco PL/SQL
--   independente (do DECLARE até a barra /), com o seu próprio medir, e roda sozinho: basta
--   levar junto as duas linhas SET. No SQL Developer, selecione as linhas SET e o bloco e
--   tecle F5; no SQL*Plus, cole as linhas SET e o bloco, ou salve-os num arquivo à parte.
--   Rodando o arquivo inteiro, o R01 vem primeiro e imprime antes de o R58 começar.
--
--   Rode cada cenário DUAS VEZES, uma logo depois da outra. A segunda passada mostra o que o
--   cache não resolve, e é ela que vale para a decisão: dentro de uma passada, quem roda
--   depois do 2 (2c e 5) já encontra os blocos das tabelas em memória.
--
--   GUARDE A SAÍDA EM ARQUIVO, para ela vir inteira: antes de cada passada, SPOOL <arquivo>
--   (por exemplo, SPOOL rt15_r01_passada1.txt) e, depois que o bloco terminar, SPOOL OFF. Use
--   um nome por passada, para a segunda não sobrescrever a primeira.
--
-- O QUE DEVOLVER
--   As DUAS saídas, inteiras, com linhas= e soma=, inclusive se alguma linha trouxer ERRO.
--
-- O QUE CADA LINHA MEDE
--   1   só o ramo de devolução do union all
--   2   só o ramo de faturamento, somando todas as colunas que ele produz
--   3   só o ramo de estoque (só o R58 tem; o R01 é uma consulta de dois ramos)
--   4   o %Desp, inteiro, como a rotina envia
--   2c  CONTROLE: o mesmo SQL do 2, somando só as colunas que o group by da consulta real
--       consome. Sem coluna referenciada, o Oracle pode eliminar sozinho uma junção externa de
--       chave única: a consulta real já teria essa poda, e o 2 não.
--   5   o faturamento enxuto à mão (ver abaixo)
--   6   o 2 com /*+ PARALLEL(4) */
--
-- COMO LER
--   PARALELO: o ganho do 6 se mede contra o 2. Na 2ª passada, o 6 pode ler do disco, sem o
--   cache, o que tende a desfavorecê-lo.
--   ENXUTA: o ganho do 5 se mede contra o 2c, NÃO contra o 2. O 2 é obrigado a fazer todas as
--   junções e pode estar mais lento que a consulta real.
--   linhas= e soma= de 6 têm de ser iguais aos de 2.
--   linhas= e soma= de 5 têm de ser iguais aos de 2c. Se não forem, alguma junção podada muda o
--   resultado (chave não única), e o ganho do 5 não vale.
--   O SUM dos textos e das datas é pelo LENGTH: serve só para obrigar o Oracle a produzir a
--   coluna. soma= não é número de negócio.
--
-- O SQL
--   Literais, sem bind, porque é assim que os monitores mostram a 9815 enviando. Os ramos 1, 2,
--   3 e o %Desp são recortes do texto de referencia-oficial/<R>/consulta.sql e percentual.sql.
--   Vão por EXECUTE IMMEDIATE com q'~ ~' para o texto chegar ao Oracle sem o PL/SQL reescrever,
--   e para o erro de uma consulta não derrubar as outras.
--
-- O QUE SAIU DA ENXUTA (5), e por quê
--   O agrupamento é RCA no R01 e Produto no R58; nenhum dos dois usa as tabelas abaixo, nem
--   as medidas, nem os filtros. Só saem junções EXTERNAS (+); todas as internas ficam, porque
--   filtram linhas, e com elas todos os predicados de filtro.
--     EMIT (PCEMPR)        só EMIT.nome (emitente)
--     COB (PCCOB)          só COB.COBRANCA
--     CAR (PCCARREG)       só CAR.codmotorista, que leva ao MOT
--     MOT (PCEMPR)         só MOT.nome (motorista)
--     FORNECPRINC          só código e nome do fornecedor principal
--     DIST (PCDISTRIB)     só código e descrição do distribuidor
--     GER (PCGERENTE)      só código e nome do gerente
--     SEC (PCSECAO)        só SEC.codsec e SEC.descricao (o filtro 1601 é em PROD.CODSEC)
--     CAT (PCCATEGORIA)    só código e descrição da categoria
--     SUBCAT               só código e descrição da subcategoria
--     PED (PCPEDC)         só PED.ORIGEMPED (no faturamento, a CONDVENDA é da nota)
--     CATCLI               só a descrição da categoria do cliente
--   FICA a externa MVC (PCMOVCOMPLE): MVC.vlfecp entra no CMV e no ST.
--   Que cada chave removida é única NÃO está provado aqui (CAT e SUBCAT são as mais suspeitas);
--   a prova é o rt17a, na tarefa 17. A comparação de linhas= entre 2c e 5 já denuncia uma
--   junção que multiplica linhas nestes dois cenários.

SET SERVEROUTPUT ON SIZE UNLIMITED
SET DEFINE OFF

-- ════════════════════════════════════════════════════════════════════════════
-- R01 - filial 7, 01/11 a 30/11/2026, por RCA
-- ════════════════════════════════════════════════════════════════════════════
DECLARE
  PROCEDURE medir(p_rotulo VARCHAR2, p_sql VARCHAR2) IS
    v_inicio  NUMBER;
    v_soma    NUMBER;
    v_linhas  NUMBER;
  BEGIN
    v_inicio := DBMS_UTILITY.GET_TIME;
    EXECUTE IMMEDIATE p_sql INTO v_soma, v_linhas;
    DBMS_OUTPUT.PUT_LINE(
      RPAD(p_rotulo, 40) ||
      LPAD(TO_CHAR((DBMS_UTILITY.GET_TIME - v_inicio) / 100, 'FM999990.00'), 10) || ' s' ||
      '   linhas=' || v_linhas ||
      '   soma=' || TO_CHAR(ROUND(v_soma, 2)));
  EXCEPTION
    WHEN OTHERS THEN
      DBMS_OUTPUT.PUT_LINE(RPAD(p_rotulo, 40) || ' ERRO: ' || SQLERRM);
  END;
BEGIN
  DBMS_OUTPUT.PUT_LINE('R01 - filial 7, 01/11 a 30/11/2026, por RCA  (' || TO_CHAR(SYSDATE, 'dd/mm/yyyy hh24:mi') || ')');

  -- ── 1  R01 devolucao ──────────────────────────────────────────────────
  medir('1  R01 devolucao', q'~
SELECT SUM(
       NVL(LENGTH("CODFILIAL"),0) + NVL(LENGTH("DATA"),0) + NVL(LENGTH("DIASEM"),0) + NVL(LENGTH("REF"),0) +
       NVL(LENGTH("ANO"),0) + NVL(LENGTH("NUMPED"),0) + NVL(LENGTH("NUMNOTA"),0) + NVL(LENGTH("NUMCAR"),0) +
       NVL(LENGTH("CODEMITENTE"),0) + NVL(LENGTH("EMITENTE"),0) + NVL(LENGTH("COD_COMPRADOR"),0) + NVL(LENGTH("COMPRADOR"),0) +
       NVL(LENGTH("CODFORNEC"),0) + NVL(LENGTH("FORNECEDOR"),0) + NVL(LENGTH("CODCLIPRINC"),0) + NVL(LENGTH("CLIENTEPRINC"),0) +
       NVL(LENGTH("CODCLI"),0) + NVL(LENGTH("CLIENTE"),0) + NVL(LENGTH("CGCENT"),0) + NVL(LENGTH("CODCATCLI"),0) +
       NVL(LENGTH("CATEGCLI"),0) + NVL(LENGTH("BAIRROENT"),0) + NVL(LENGTH("CODRAMO"),0) + NVL(LENGTH("RAMO"),0) +
       NVL(LENGTH("CODCIDADE"),0) + NVL(LENGTH("NOMECIDADE"),0) + NVL(LENGTH("CODPRACA"),0) + NVL(LENGTH("PRACA"),0) +
       NVL(LENGTH("CODMOTORISTA"),0) + NVL(LENGTH("MOTORISTA"),0) + NVL(LENGTH("NUMREGIAO"),0) + NVL(LENGTH("REGIAO"),0) +
       NVL(LENGTH("UF"),0) + NVL(LENGTH("CODROTA"),0) + NVL(LENGTH("ROTA"),0) + NVL(LENGTH("CODGA"),0) +
       NVL(LENGTH("GA"),0) + NVL(LENGTH("CODRCA"),0) + NVL(LENGTH("RCA"),0) + NVL(LENGTH("CPF"),0) +
       NVL(LENGTH("CODEPTO"),0) + NVL(LENGTH("DEPARTAMENTO"),0) + NVL(LENGTH("CODSEC"),0) + NVL(LENGTH("SECAO"),0) +
       NVL(LENGTH("CODCATEGORIA"),0) + NVL(LENGTH("CATEGORIA"),0) + NVL(LENGTH("CODSUBCATEGORIA"),0) + NVL(LENGTH("SUBCATEGORIA"),0) +
       NVL(LENGTH("CODPROD"),0) + NVL(LENGTH("PRODUTO"),0) + NVL(LENGTH("CLASSE"),0) + NVL(LENGTH("CODCOB"),0) +
       NVL(LENGTH("COBRANCA"),0) + NVL(LENGTH("CONDVENDA"),0) + NVL(LENGTH("CODPLPAG"),0) + NVL(LENGTH("PLANOPG"),0) +
       NVL(LENGTH("ORIGEMPED"),0) + NVL(NUMDIAS,0) + NVL(VLCUSTOFIN,0) + NVL(VLST,0) +
       NVL(VLST_DEV,0) + NVL(VLPIS,0) + NVL(VLPIS_DEV,0) + NVL(VLCOFINS,0) +
       NVL(VLCOFINS_DEV,0) + NVL(VLVENDA,0) + NVL(VLTABELA,0) + NVL(VLBONIFIC,0) +
       NVL(VLDEVOLUCAO,0) + NVL(VLCMVDEVOL,0) + NVL(VLCUSTOREP,0) + NVL(LENGTH("COD_FORN_PRINC"),0) +
       NVL(LENGTH("FORNEC_PRINC"),0) + NVL(LENGTH("CODDISTRIB"),0) + NVL(LENGTH("DESC_DISTRIB"),0) + NVL(LENGTH("CODGERENTE"),0) +
       NVL(LENGTH("NOMEGERENTE"),0) + NVL(LENGTH("CODMOTIVO"),0) + NVL(LENGTH("MOTIVO"),0) + NVL(LENGTH("CULPARCA"),0) +
       NVL(LENGTH("TIPOFJ"),0) + NVL(QDE,0) + NVL(QDECX,0) + NVL(QDE_DEV,0) +
       NVL(QDE_BNF,0) + NVL(QDE_EST,0) + NVL(PESOBRUTO,0) + NVL(QTUNIT,0) +
       NVL(QTUNITCX,0)
       ), COUNT(*)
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
                           AND NFE.CODFILIAL IN ('7')
                           AND NFE.TIPODESCARGA IN ('6','7') 
                           AND MV.DTCANCEL IS NULL AND (NVL(NFE.OBS,'X') <> 'NF CANCELADA') 
                         AND nvl(PED.CONDVENDA,1) IN ('1','3','5','6','8')
 AND NFE.DTENT >= To_Date('01/11/2026','dd/mm/yyyy')
 AND NFE.DTENT <= To_Date('30/11/2026','dd/mm/yyyy')
 AND MV.CODFISCAL IN (1202,1411,1949,2202,2411,2949)
  )
~');

  -- ── 2  R01 faturamento ────────────────────────────────────────────────
  medir('2  R01 faturamento', q'~
SELECT SUM(
       NVL(LENGTH("CODFILIAL"),0) + NVL(LENGTH("DATA"),0) + NVL(LENGTH("DIASEM"),0) + NVL(LENGTH("REF"),0) +
       NVL(LENGTH("ANO"),0) + NVL(LENGTH("NUMPED"),0) + NVL(LENGTH("NUMNOTA"),0) + NVL(LENGTH("NUMCAR"),0) +
       NVL(LENGTH("CODEMITENTE"),0) + NVL(LENGTH("EMITENTE"),0) + NVL(LENGTH("COD_COMPRADOR"),0) + NVL(LENGTH("COMPRADOR"),0) +
       NVL(LENGTH("CODFORNEC"),0) + NVL(LENGTH("FORNECEDOR"),0) + NVL(LENGTH("CODCLIPRINC"),0) + NVL(LENGTH("CLIENTEPRINC"),0) +
       NVL(LENGTH("CODCLI"),0) + NVL(LENGTH("CLIENTE"),0) + NVL(LENGTH("CGCENT"),0) + NVL(LENGTH("CODCATCLI"),0) +
       NVL(LENGTH("CATEGCLI"),0) + NVL(LENGTH("BAIRROENT"),0) + NVL(LENGTH("CODRAMO"),0) + NVL(LENGTH("RAMO"),0) +
       NVL(LENGTH("CODCIDADE"),0) + NVL(LENGTH("NOMECIDADE"),0) + NVL(LENGTH("CODPRACA"),0) + NVL(LENGTH("PRACA"),0) +
       NVL(LENGTH("CODMOTORISTA"),0) + NVL(LENGTH("MOTORISTA"),0) + NVL(LENGTH("NUMREGIAO"),0) + NVL(LENGTH("REGIAO"),0) +
       NVL(LENGTH("UF"),0) + NVL(LENGTH("CODROTA"),0) + NVL(LENGTH("ROTA"),0) + NVL(LENGTH("CODGA"),0) +
       NVL(LENGTH("GA"),0) + NVL(LENGTH("CODRCA"),0) + NVL(LENGTH("RCA"),0) + NVL(LENGTH("CPF"),0) +
       NVL(LENGTH("CODEPTO"),0) + NVL(LENGTH("DEPARTAMENTO"),0) + NVL(LENGTH("CODSEC"),0) + NVL(LENGTH("SECAO"),0) +
       NVL(LENGTH("CODCATEGORIA"),0) + NVL(LENGTH("CATEGORIA"),0) + NVL(LENGTH("CODSUBCATEGORIA"),0) + NVL(LENGTH("SUBCATEGORIA"),0) +
       NVL(LENGTH("CODPROD"),0) + NVL(LENGTH("PRODUTO"),0) + NVL(LENGTH("CLASSE"),0) + NVL(LENGTH("CODCOB"),0) +
       NVL(LENGTH("COBRANCA"),0) + NVL(LENGTH("CONDVENDA"),0) + NVL(LENGTH("CODPLPAG"),0) + NVL(LENGTH("PLANOPG"),0) +
       NVL(LENGTH("ORIGEMPED"),0) + NVL(NUMDIAS,0) + NVL(VLCUSTOFIN,0) + NVL(VLST,0) +
       NVL(VLST_DEV,0) + NVL(VLPIS,0) + NVL(VLPIS_DEV,0) + NVL(VLCOFINS,0) +
       NVL(VLCOFINS_DEV,0) + NVL(VLVENDA,0) + NVL(VLTABELA,0) + NVL(VLBONIFIC,0) +
       NVL(VLDEVOLUCAO,0) + NVL(VLCMVDEVOL,0) + NVL(VLCUSTOREP,0) + NVL(LENGTH("COD_FORN_PRINC"),0) +
       NVL(LENGTH("FORNEC_PRINC"),0) + NVL(LENGTH("CODDISTRIB"),0) + NVL(LENGTH("DESC_DISTRIB"),0) + NVL(LENGTH("CODGERENTE"),0) +
       NVL(LENGTH("NOMEGERENTE"),0) + NVL(LENGTH("CODMOTIVO"),0) + NVL(LENGTH("MOTIVO"),0) + NVL(LENGTH("CULPARCA"),0) +
       NVL(LENGTH("TIPOFJ"),0) + NVL(QDE,0) + NVL(QDECX,0) + NVL(QDE_DEV,0) +
       NVL(QDE_BNF,0) + NVL(QDE_EST,0) + NVL(PESOBRUTO,0) + NVL(QTUNIT,0) +
       NVL(QTUNITCX,0)
       ), COUNT(*)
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
~');

  -- ── 4  R01 %Desp ──────────────────────────────────────────────────────
  medir('4  R01 %Desp', q'~
SELECT SUM(Perc_Desp), COUNT(*)
  FROM (
SELECT decode(Sum(NVL(VLVENDA,0) - NVL(VLDEVOLUCAO,0)),0,0,  (sum(DESPESAS) / Sum(NVL(VLVENDA,0) - NVL(VLDEVOLUCAO,0))) * 100 ) as Perc_Desp 
  FROM ( 
  SELECT SUM( DECODE(PCNFSAID.CONDVENDA, 8, PCNFSAID.VLTOTAL, PCNFSAID.VLTOTGER) ) VLVENDA, 0 as VLDEVOLUCAO, 0 as DESPESAS 
   FROM PCNFSAID, PCCLIENT 
  WHERE PCNFSAID.CODCLI =  PCCLIENT.CODCLI 
    AND PCNFSAID.DTCANCEL IS NULL 
    And (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '7' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
    AND PCNFSAID.CONDVENDA IN (1,3,5,6,8) 
    AND PCNFSAID.DTSAIDA between To_Date('01/11/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
    AND PCNFSAID.CODFISCAL NOT IN (522,622,722,532,632,732) 
    AND PCNFSAID.CODFILIAL IN ('7') 
  UNION ALL 
      SELECT 0 as VLVENDA,  SUM(NVL(PCESTCOM.VLDEVOLUCAO,0)) VLDEVOLUCAO, 0 as DESPESAS 
       FROM PCNFENT,PCESTCOM, PCCLIENT 
      WHERE PCNFENT.NUMTRANSENT = PCESTCOM.NUMTRANSENT 
        AND PCNFENT.codfornec = PCCLient.codCli 
        AND (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '7' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
        AND PCNFENT.TIPODESCARGA IN ('6','7') 
        AND PCNFENT.CODFISCAL IN (131,132,231,232,199,299) 
        AND PCNFENT.CODFILIAL IN ('7') 
        AND PCNFENT.DTENT between To_Date('01/11/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
  UNION ALL 
      SELECT  0 as VLVENDA, 0 as VLDEVOLUCAO, SUM(VPAGO) as DESPESAS 
      FROM 
      ( 
      SELECT L.VPAGO 
        FROM  PCLANC L, PCCONTA C 
       WHERE  L.DTPAGTO between To_Date('01/11/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
         AND  L.CODCONTA = C.CODCONTA 
         AND  C.CODCONTA IN (select CODGRUCONTA from EPCPARDRE 
                   where ID < (select ID from EPCPARDRE where UPPER(Grupo) = 'TOTAL DAS DESPESAS') 
                     and CODGRUCONTA > 0) 
         AND  L.CODFILIAL in ('7') 
      ) 
)
  )
~');

  -- ── 2c R01 faturamento, so o consumido ────────────────────────────────
  medir('2c R01 faturamento, so o consumido', q'~
SELECT SUM(
       NVL(LENGTH("CODRCA"),0) + NVL(LENGTH("RCA"),0) + NVL(NUMDIAS,0) + NVL(VLCUSTOFIN,0) +
       NVL(VLST,0) + NVL(VLST_DEV,0) + NVL(VLPIS,0) + NVL(VLPIS_DEV,0) +
       NVL(VLCOFINS,0) + NVL(VLCOFINS_DEV,0) + NVL(VLVENDA,0) + NVL(VLTABELA,0) +
       NVL(VLBONIFIC,0) + NVL(VLDEVOLUCAO,0) + NVL(VLCMVDEVOL,0) + NVL(QDE,0) +
       NVL(QDECX,0) + NVL(QDE_DEV,0) + NVL(QDE_BNF,0) + NVL(QDE_EST,0) +
       NVL(PESOBRUTO,0) + NVL(QTUNIT,0) + NVL(QTUNITCX,0) + NVL(VLCUSTOREP,0)
       ), COUNT(*)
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
~');

  -- ── 5  R01 faturamento enxuto ─────────────────────────────────────────
  medir('5  R01 faturamento enxuto', q'~
SELECT SUM(
       NVL(LENGTH("CODRCA"),0) + NVL(LENGTH("RCA"),0) + NVL(NUMDIAS,0) + NVL(VLCUSTOFIN,0) +
       NVL(VLST,0) + NVL(VLST_DEV,0) + NVL(VLPIS,0) + NVL(VLPIS_DEV,0) +
       NVL(VLCOFINS,0) + NVL(VLCOFINS_DEV,0) + NVL(VLVENDA,0) + NVL(VLTABELA,0) +
       NVL(VLBONIFIC,0) + NVL(VLDEVOLUCAO,0) + NVL(VLCMVDEVOL,0) + NVL(QDE,0) +
       NVL(QDECX,0) + NVL(QDE_DEV,0) + NVL(QDE_BNF,0) + NVL(QDE_EST,0) +
       NVL(PESOBRUTO,0) + NVL(QTUNIT,0) + NVL(QTUNITCX,0) + NVL(VLCUSTOREP,0)
       ), COUNT(*)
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
~');

  -- ── 6  R01 faturamento PARALLEL(4) ────────────────────────────────────
  medir('6  R01 faturamento PARALLEL(4)', q'~
SELECT /*+ PARALLEL(4) */ SUM(
       NVL(LENGTH("CODFILIAL"),0) + NVL(LENGTH("DATA"),0) + NVL(LENGTH("DIASEM"),0) + NVL(LENGTH("REF"),0) +
       NVL(LENGTH("ANO"),0) + NVL(LENGTH("NUMPED"),0) + NVL(LENGTH("NUMNOTA"),0) + NVL(LENGTH("NUMCAR"),0) +
       NVL(LENGTH("CODEMITENTE"),0) + NVL(LENGTH("EMITENTE"),0) + NVL(LENGTH("COD_COMPRADOR"),0) + NVL(LENGTH("COMPRADOR"),0) +
       NVL(LENGTH("CODFORNEC"),0) + NVL(LENGTH("FORNECEDOR"),0) + NVL(LENGTH("CODCLIPRINC"),0) + NVL(LENGTH("CLIENTEPRINC"),0) +
       NVL(LENGTH("CODCLI"),0) + NVL(LENGTH("CLIENTE"),0) + NVL(LENGTH("CGCENT"),0) + NVL(LENGTH("CODCATCLI"),0) +
       NVL(LENGTH("CATEGCLI"),0) + NVL(LENGTH("BAIRROENT"),0) + NVL(LENGTH("CODRAMO"),0) + NVL(LENGTH("RAMO"),0) +
       NVL(LENGTH("CODCIDADE"),0) + NVL(LENGTH("NOMECIDADE"),0) + NVL(LENGTH("CODPRACA"),0) + NVL(LENGTH("PRACA"),0) +
       NVL(LENGTH("CODMOTORISTA"),0) + NVL(LENGTH("MOTORISTA"),0) + NVL(LENGTH("NUMREGIAO"),0) + NVL(LENGTH("REGIAO"),0) +
       NVL(LENGTH("UF"),0) + NVL(LENGTH("CODROTA"),0) + NVL(LENGTH("ROTA"),0) + NVL(LENGTH("CODGA"),0) +
       NVL(LENGTH("GA"),0) + NVL(LENGTH("CODRCA"),0) + NVL(LENGTH("RCA"),0) + NVL(LENGTH("CPF"),0) +
       NVL(LENGTH("CODEPTO"),0) + NVL(LENGTH("DEPARTAMENTO"),0) + NVL(LENGTH("CODSEC"),0) + NVL(LENGTH("SECAO"),0) +
       NVL(LENGTH("CODCATEGORIA"),0) + NVL(LENGTH("CATEGORIA"),0) + NVL(LENGTH("CODSUBCATEGORIA"),0) + NVL(LENGTH("SUBCATEGORIA"),0) +
       NVL(LENGTH("CODPROD"),0) + NVL(LENGTH("PRODUTO"),0) + NVL(LENGTH("CLASSE"),0) + NVL(LENGTH("CODCOB"),0) +
       NVL(LENGTH("COBRANCA"),0) + NVL(LENGTH("CONDVENDA"),0) + NVL(LENGTH("CODPLPAG"),0) + NVL(LENGTH("PLANOPG"),0) +
       NVL(LENGTH("ORIGEMPED"),0) + NVL(NUMDIAS,0) + NVL(VLCUSTOFIN,0) + NVL(VLST,0) +
       NVL(VLST_DEV,0) + NVL(VLPIS,0) + NVL(VLPIS_DEV,0) + NVL(VLCOFINS,0) +
       NVL(VLCOFINS_DEV,0) + NVL(VLVENDA,0) + NVL(VLTABELA,0) + NVL(VLBONIFIC,0) +
       NVL(VLDEVOLUCAO,0) + NVL(VLCMVDEVOL,0) + NVL(VLCUSTOREP,0) + NVL(LENGTH("COD_FORN_PRINC"),0) +
       NVL(LENGTH("FORNEC_PRINC"),0) + NVL(LENGTH("CODDISTRIB"),0) + NVL(LENGTH("DESC_DISTRIB"),0) + NVL(LENGTH("CODGERENTE"),0) +
       NVL(LENGTH("NOMEGERENTE"),0) + NVL(LENGTH("CODMOTIVO"),0) + NVL(LENGTH("MOTIVO"),0) + NVL(LENGTH("CULPARCA"),0) +
       NVL(LENGTH("TIPOFJ"),0) + NVL(QDE,0) + NVL(QDECX,0) + NVL(QDE_DEV,0) +
       NVL(QDE_BNF,0) + NVL(QDE_EST,0) + NVL(PESOBRUTO,0) + NVL(QTUNIT,0) +
       NVL(QTUNITCX,0)
       ), COUNT(*)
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
~');
END;
/

-- ════════════════════════════════════════════════════════════════════════════
-- R58 - 8 filiais, 01/09 a 30/11/2026, por Produto
-- ════════════════════════════════════════════════════════════════════════════
DECLARE
  PROCEDURE medir(p_rotulo VARCHAR2, p_sql VARCHAR2) IS
    v_inicio  NUMBER;
    v_soma    NUMBER;
    v_linhas  NUMBER;
  BEGIN
    v_inicio := DBMS_UTILITY.GET_TIME;
    EXECUTE IMMEDIATE p_sql INTO v_soma, v_linhas;
    DBMS_OUTPUT.PUT_LINE(
      RPAD(p_rotulo, 40) ||
      LPAD(TO_CHAR((DBMS_UTILITY.GET_TIME - v_inicio) / 100, 'FM999990.00'), 10) || ' s' ||
      '   linhas=' || v_linhas ||
      '   soma=' || TO_CHAR(ROUND(v_soma, 2)));
  EXCEPTION
    WHEN OTHERS THEN
      DBMS_OUTPUT.PUT_LINE(RPAD(p_rotulo, 40) || ' ERRO: ' || SQLERRM);
  END;
BEGIN
  DBMS_OUTPUT.PUT_LINE('R58 - 8 filiais, 01/09 a 30/11/2026, por Produto  (' || TO_CHAR(SYSDATE, 'dd/mm/yyyy hh24:mi') || ')');

  -- ── 1  R58 devolucao ──────────────────────────────────────────────────
  medir('1  R58 devolucao', q'~
SELECT SUM(
       NVL(LENGTH("CODFILIAL"),0) + NVL(LENGTH("DATA"),0) + NVL(LENGTH("DIASEM"),0) + NVL(LENGTH("REF"),0) +
       NVL(LENGTH("ANO"),0) + NVL(LENGTH("NUMPED"),0) + NVL(LENGTH("NUMNOTA"),0) + NVL(LENGTH("NUMCAR"),0) +
       NVL(LENGTH("CODEMITENTE"),0) + NVL(LENGTH("EMITENTE"),0) + NVL(LENGTH("COD_COMPRADOR"),0) + NVL(LENGTH("COMPRADOR"),0) +
       NVL(LENGTH("CODFORNEC"),0) + NVL(LENGTH("FORNECEDOR"),0) + NVL(LENGTH("CODCLIPRINC"),0) + NVL(LENGTH("CLIENTEPRINC"),0) +
       NVL(LENGTH("CODCLI"),0) + NVL(LENGTH("CLIENTE"),0) + NVL(LENGTH("CGCENT"),0) + NVL(LENGTH("CODCATCLI"),0) +
       NVL(LENGTH("CATEGCLI"),0) + NVL(LENGTH("BAIRROENT"),0) + NVL(LENGTH("CODRAMO"),0) + NVL(LENGTH("RAMO"),0) +
       NVL(LENGTH("CODCIDADE"),0) + NVL(LENGTH("NOMECIDADE"),0) + NVL(LENGTH("CODPRACA"),0) + NVL(LENGTH("PRACA"),0) +
       NVL(LENGTH("CODMOTORISTA"),0) + NVL(LENGTH("MOTORISTA"),0) + NVL(LENGTH("NUMREGIAO"),0) + NVL(LENGTH("REGIAO"),0) +
       NVL(LENGTH("UF"),0) + NVL(LENGTH("CODROTA"),0) + NVL(LENGTH("ROTA"),0) + NVL(LENGTH("CODGA"),0) +
       NVL(LENGTH("GA"),0) + NVL(LENGTH("CODRCA"),0) + NVL(LENGTH("RCA"),0) + NVL(LENGTH("CPF"),0) +
       NVL(LENGTH("CODEPTO"),0) + NVL(LENGTH("DEPARTAMENTO"),0) + NVL(LENGTH("CODSEC"),0) + NVL(LENGTH("SECAO"),0) +
       NVL(LENGTH("CODCATEGORIA"),0) + NVL(LENGTH("CATEGORIA"),0) + NVL(LENGTH("CODSUBCATEGORIA"),0) + NVL(LENGTH("SUBCATEGORIA"),0) +
       NVL(LENGTH("CODPROD"),0) + NVL(LENGTH("PRODUTO"),0) + NVL(LENGTH("CLASSE"),0) + NVL(LENGTH("CODCOB"),0) +
       NVL(LENGTH("COBRANCA"),0) + NVL(LENGTH("CONDVENDA"),0) + NVL(LENGTH("CODPLPAG"),0) + NVL(LENGTH("PLANOPG"),0) +
       NVL(LENGTH("ORIGEMPED"),0) + NVL(NUMDIAS,0) + NVL(VLCUSTOFIN,0) + NVL(VLST,0) +
       NVL(VLST_DEV,0) + NVL(VLPIS,0) + NVL(VLPIS_DEV,0) + NVL(VLCOFINS,0) +
       NVL(VLCOFINS_DEV,0) + NVL(VLVENDA,0) + NVL(VLTABELA,0) + NVL(VLBONIFIC,0) +
       NVL(VLDEVOLUCAO,0) + NVL(VLCMVDEVOL,0) + NVL(VLCUSTOREP,0) + NVL(LENGTH("COD_FORN_PRINC"),0) +
       NVL(LENGTH("FORNEC_PRINC"),0) + NVL(LENGTH("CODDISTRIB"),0) + NVL(LENGTH("DESC_DISTRIB"),0) + NVL(LENGTH("CODGERENTE"),0) +
       NVL(LENGTH("NOMEGERENTE"),0) + NVL(LENGTH("CODMOTIVO"),0) + NVL(LENGTH("MOTIVO"),0) + NVL(LENGTH("CULPARCA"),0) +
       NVL(LENGTH("TIPOFJ"),0) + NVL(QDE,0) + NVL(QDECX,0) + NVL(QDE_DEV,0) +
       NVL(QDE_BNF,0) + NVL(QDE_EST,0) + NVL(PESOBRUTO,0) + NVL(QTUNIT,0) +
       NVL(QTUNITCX,0)
       ), COUNT(*)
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
                           AND NFE.CODFILIAL IN ('7','12','24','25','27','34','35','28')
                           AND NFE.TIPODESCARGA IN ('6','7') 
                           AND MV.DTCANCEL IS NULL AND (NVL(NFE.OBS,'X') <> 'NF CANCELADA') 
                         AND nvl(PED.CONDVENDA,1) IN ('1','3','5','6','8')
 AND NFE.DTENT >= To_Date('01/09/2026','dd/mm/yyyy')
 AND NFE.DTENT <= To_Date('30/11/2026','dd/mm/yyyy')
 AND MV.CODFISCAL IN (1202,1411,1949,2202,2411,2949)
  )
~');

  -- ── 2  R58 faturamento ────────────────────────────────────────────────
  medir('2  R58 faturamento', q'~
SELECT SUM(
       NVL(LENGTH("CODFILIAL"),0) + NVL(LENGTH("DATA"),0) + NVL(LENGTH("DIASEM"),0) + NVL(LENGTH("REF"),0) +
       NVL(LENGTH("ANO"),0) + NVL(LENGTH("NUMPED"),0) + NVL(LENGTH("NUMNOTA"),0) + NVL(LENGTH("NUMCAR"),0) +
       NVL(LENGTH("CODEMITENTE"),0) + NVL(LENGTH("EMITENTE"),0) + NVL(LENGTH("COD_COMPRADOR"),0) + NVL(LENGTH("COMPRADOR"),0) +
       NVL(LENGTH("CODFORNEC"),0) + NVL(LENGTH("FORNECEDOR"),0) + NVL(LENGTH("CODCLIPRINC"),0) + NVL(LENGTH("CLIENTEPRINC"),0) +
       NVL(LENGTH("CODCLI"),0) + NVL(LENGTH("CLIENTE"),0) + NVL(LENGTH("CGCENT"),0) + NVL(LENGTH("CODCATCLI"),0) +
       NVL(LENGTH("CATEGCLI"),0) + NVL(LENGTH("BAIRROENT"),0) + NVL(LENGTH("CODRAMO"),0) + NVL(LENGTH("RAMO"),0) +
       NVL(LENGTH("CODCIDADE"),0) + NVL(LENGTH("NOMECIDADE"),0) + NVL(LENGTH("CODPRACA"),0) + NVL(LENGTH("PRACA"),0) +
       NVL(LENGTH("CODMOTORISTA"),0) + NVL(LENGTH("MOTORISTA"),0) + NVL(LENGTH("NUMREGIAO"),0) + NVL(LENGTH("REGIAO"),0) +
       NVL(LENGTH("UF"),0) + NVL(LENGTH("CODROTA"),0) + NVL(LENGTH("ROTA"),0) + NVL(LENGTH("CODGA"),0) +
       NVL(LENGTH("GA"),0) + NVL(LENGTH("CODRCA"),0) + NVL(LENGTH("RCA"),0) + NVL(LENGTH("CPF"),0) +
       NVL(LENGTH("CODEPTO"),0) + NVL(LENGTH("DEPARTAMENTO"),0) + NVL(LENGTH("CODSEC"),0) + NVL(LENGTH("SECAO"),0) +
       NVL(LENGTH("CODCATEGORIA"),0) + NVL(LENGTH("CATEGORIA"),0) + NVL(LENGTH("CODSUBCATEGORIA"),0) + NVL(LENGTH("SUBCATEGORIA"),0) +
       NVL(LENGTH("CODPROD"),0) + NVL(LENGTH("PRODUTO"),0) + NVL(LENGTH("CLASSE"),0) + NVL(LENGTH("CODCOB"),0) +
       NVL(LENGTH("COBRANCA"),0) + NVL(LENGTH("CONDVENDA"),0) + NVL(LENGTH("CODPLPAG"),0) + NVL(LENGTH("PLANOPG"),0) +
       NVL(LENGTH("ORIGEMPED"),0) + NVL(NUMDIAS,0) + NVL(VLCUSTOFIN,0) + NVL(VLST,0) +
       NVL(VLST_DEV,0) + NVL(VLPIS,0) + NVL(VLPIS_DEV,0) + NVL(VLCOFINS,0) +
       NVL(VLCOFINS_DEV,0) + NVL(VLVENDA,0) + NVL(VLTABELA,0) + NVL(VLBONIFIC,0) +
       NVL(VLDEVOLUCAO,0) + NVL(VLCMVDEVOL,0) + NVL(VLCUSTOREP,0) + NVL(LENGTH("COD_FORN_PRINC"),0) +
       NVL(LENGTH("FORNEC_PRINC"),0) + NVL(LENGTH("CODDISTRIB"),0) + NVL(LENGTH("DESC_DISTRIB"),0) + NVL(LENGTH("CODGERENTE"),0) +
       NVL(LENGTH("NOMEGERENTE"),0) + NVL(LENGTH("CODMOTIVO"),0) + NVL(LENGTH("MOTIVO"),0) + NVL(LENGTH("CULPARCA"),0) +
       NVL(LENGTH("TIPOFJ"),0) + NVL(QDE,0) + NVL(QDECX,0) + NVL(QDE_DEV,0) +
       NVL(QDE_BNF,0) + NVL(QDE_EST,0) + NVL(PESOBRUTO,0) + NVL(QTUNIT,0) +
       NVL(QTUNITCX,0)
       ), COUNT(*)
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
                         AND NFS.CODFILIAL     IN ('7','12','24','25','27','34','35','28')
                         And (( CLI.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil IN ('7','12','24','25','27','34','35','28') AND mostra_dre = 'N')) OR ( CLI.CodCliPrinc is null ) OR (NFS.CONDVENDA in (5,10)) )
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
                         AND NFS.DTSAIDA >= To_Date('01/09/2026','dd/mm/yyyy')
                         AND NFS.DTSAIDA <= To_Date('30/11/2026','dd/mm/yyyy')
  AND prod.CODSEC <> 1601
  )
~');

  -- ── 3  R58 estoque ────────────────────────────────────────────────────
  medir('3  R58 estoque', q'~
SELECT SUM(
       NVL(LENGTH("CODFILIAL"),0) + NVL(LENGTH("DATA"),0) + NVL(LENGTH("DIASEM"),0) + NVL(LENGTH("REF"),0) +
       NVL(LENGTH("ANO"),0) + NVL(LENGTH("NUMPED"),0) + NVL(LENGTH("NUMNOTA"),0) + NVL(LENGTH("NUMCAR"),0) +
       NVL(LENGTH("CODEMITENTE"),0) + NVL(LENGTH("EMITENTE"),0) + NVL(LENGTH("COD_COMPRADOR"),0) + NVL(LENGTH("COMPRADOR"),0) +
       NVL(LENGTH("CODFORNEC"),0) + NVL(LENGTH("FORNECEDOR"),0) + NVL(LENGTH("CODCLIPRINC"),0) + NVL(LENGTH("CLIENTEPRINC"),0) +
       NVL(LENGTH("CODCLI"),0) + NVL(LENGTH("CLIENTE"),0) + NVL(LENGTH("CGCENT"),0) + NVL(LENGTH("CODCATCLI"),0) +
       NVL(LENGTH("CATEGCLI"),0) + NVL(LENGTH("BAIRROENT"),0) + NVL(LENGTH("CODRAMO"),0) + NVL(LENGTH("RAMO"),0) +
       NVL(LENGTH("CODCIDADE"),0) + NVL(LENGTH("NOMECIDADE"),0) + NVL(LENGTH("CODPRACA"),0) + NVL(LENGTH("PRACA"),0) +
       NVL(LENGTH("CODMOTORISTA"),0) + NVL(LENGTH("MOTORISTA"),0) + NVL(LENGTH("NUMREGIAO"),0) + NVL(LENGTH("REGIAO"),0) +
       NVL(LENGTH("UF"),0) + NVL(LENGTH("CODROTA"),0) + NVL(LENGTH("ROTA"),0) + NVL(LENGTH("CODGA"),0) +
       NVL(LENGTH("GA"),0) + NVL(LENGTH("CODRCA"),0) + NVL(LENGTH("RCA"),0) + NVL(LENGTH("CPF"),0) +
       NVL(LENGTH("CODEPTO"),0) + NVL(LENGTH("DEPARTAMENTO"),0) + NVL(LENGTH("CODSEC"),0) + NVL(LENGTH("SECAO"),0) +
       NVL(LENGTH("CODCATEGORIA"),0) + NVL(LENGTH("CATEGORIA"),0) + NVL(LENGTH("CODSUBCATEGORIA"),0) + NVL(LENGTH("SUBCATEGORIA"),0) +
       NVL(LENGTH("CODPROD"),0) + NVL(LENGTH("PRODUTO"),0) + NVL(LENGTH("CLASSE"),0) + NVL(LENGTH("CODCOB"),0) +
       NVL(LENGTH("COBRANCA"),0) + NVL(LENGTH("CONDVENDA"),0) + NVL(LENGTH("CODPLPAG"),0) + NVL(LENGTH("PLANOPG"),0) +
       NVL(LENGTH("ORIGEMPED"),0) + NVL(NUMDIAS,0) + NVL(VLCUSTOFIN,0) + NVL(VLST,0) +
       NVL(VLST_DEV,0) + NVL(VLPIS,0) + NVL(VLPIS_DEV,0) + NVL(VLCOFINS,0) +
       NVL(VLCOFINS_DEV,0) + NVL(VLVENDA,0) + NVL(VLTABELA,0) + NVL(VLBONIFIC,0) +
       NVL(VLDEVOLUCAO,0) + NVL(VLCMVDEVOL,0) + NVL(VLCUSTOREP,0) + NVL(LENGTH("COD_FORN_PRINC"),0) +
       NVL(LENGTH("FORNEC_PRINC"),0) + NVL(LENGTH("CODDISTRIB"),0) + NVL(LENGTH("DESC_DISTRIB"),0) + NVL(LENGTH("CODGERENTE"),0) +
       NVL(LENGTH("NOMEGERENTE"),0) + NVL(LENGTH("CODMOTIVO"),0) + NVL(LENGTH("MOTIVO"),0) + NVL(LENGTH("CULPARCA"),0) +
       NVL(LENGTH("TIPOFJ"),0) + NVL(QDE,0) + NVL(QDECX,0) + NVL(QDE_DEV,0) +
       NVL(QDE_BNF,0) + NVL(QDE_EST,0) + NVL(PESOBRUTO,0) + NVL(QTUNIT,0) +
       NVL(QTUNITCX,0)
       ), COUNT(*)
  FROM (
select CODFILIAL, To_Date('30/11/2026','dd/mm/yyyy') as DATA, 
        DECODE(TO_CHAR (To_Date('30/11/2026','dd/mm/yyyy'), 'D'),1, 'Domingo',2, 'Segunda',3, 'Terça',4, 'Quarta',5, 'Quinta',6, 'Sexta',7, 'Sábado') as DIASEM, 
   Extract( MONTH FROM To_Date('30/11/2026','dd/mm/yyyy')) as REF, 
   Extract( YEAR FROM To_Date('30/11/2026','dd/mm/yyyy')) ano, 
        null as  NUMPED, null as  NUMNOTA, NULL as NUMCAR, null as  CODEMITENTE, null as EMITENTE, 
        COD_COMPRADOR,COMPRADOR,CODFORNEC,FORNECEDOR, null as CODCLIPRINC, null as CLIENTEPRINC, null as CODCLI, null as CLIENTE, null as CGCENT, 
        null as CODCATCLI, null as CATEGCLI, null as BAIRROENT, 
        null as CODRAMO, null as RAMO, null as CODCIDADE, null as NOMECIDADE, null as CODPRACA, null as PRACA, null as CODMOTORISTA, 
        null as MOTORISTA, null as  NUMREGIAO, null as REGIAO, null as UF, null as CODROTA, null as ROTA, null as CODGA, null as GA, 
        null as  CODRCA, null as RCA, null as CPF, CODEPTO,DEPARTAMENTO, CODSEC,SECAO,CODCATEGORIA,CATEGORIA,CODSUBCATEGORIA,SUBCATEGORIA,CODPROD,PRODUTO,CLASSE, 
        null as CODCOB,null as COBRANCA,null as CONDVENDA,null as CODPLPAG,null as PLANOPG,null as ORIGEMPED,null as NUMDIAS, 
        0 as VLCUSTOFIN,  0 as VLST, 0 as VLST_DEV, 0 as VLPIS, 0 AS VLPIS_dev, 0 as vlcofins, 0 AS vlcofins_dev,  
        0 as VLVENDA,0 as VLTABELA,0 as VLBONIFIC,0 as VLDEVOLUCAO,0 as VLCMVDEVOL, VLCUSTOREP, 
        COD_FORN_PRINC, FORNEC_PRINC, null as CODDISTRIB, null as DESC_DISTRIB, null as CODGERENTE, null as NOMEGERENTE, 
        null as CODMOTIVO,  null as MOTIVO,  null as CULPARCA, null as TIPOFJ, 
        0 AS QDE, 0 AS QDECX, 0 as QDE_DEV, 0 as QDE_BNF, QDE_EST, 0 as pesobruto, 0 as qtunit, 0 as qtunitcx 
        from  
 ( 
          SELECT est.codfilial, PROD.codprod, prod.codprodprinc, PROD.descricao produto, PROD.codfornec, forn.fornecedor, 
                 COMPR.matricula as COD_COMPRADOR, compr.nome comprador, DEP.codepto, 
                 DEP.descricao DEPARTAMENTO, SEC.codsec, SEC.descricao AS SECAO, CAT.codcategoria, CAT.categoria, SUBCAT.codsubcategoria, 
                 SUBCAT.subcategoria, 
                 DECODE(NVL(PROD.obs2,''),'FL','N','S') ativo, sysdate as DATA, 0 as dia, 0 as mes, 0 as bimestre, 0 as trimestre, 0 as semestre, 0 as ano,  prod.dtcadastro, 
                 nvl(PF.CLASSE,PROD.classe) AS CLASSE, PF.CHAVENATURAL as TRIBUTACAO, 
                 prod.revenda,  prod.pesobruto, 
                 NVL(est.qtestger, 0) qtestger,  NVL(est.custofin, 0) custorep, (NVL(est.qtestger, 0) * NVL(est.custofin, 0)) vlcustorep, 
                 FORNECPRINC.codfornec AS COD_FORN_PRINC, FORNECPRINC.fornecedor FORNEC_PRINC, EST.QTESTGER as QDE_EST 
            FROM pcprodut PROD, pcprodFilial PF, pcfornec forn, PCDEPTO DEP, PCSECAO SEC, 
                 PCCATEGORIA CAT, PCSUBCATEGORIA SUBCAT, PCEMPR COMPR, PCFORNEC FORNECPRINC, 
                 pchistest est 
           WHERE PROD.codprod         = est.codprod 
             AND PROD.codepto         = dep.codepto 
             AND nvl(PF.CODCOMPRADOR,FORN.codcomprador) = COMPR.matricula 
             AND EST.CODPROD          = PF.CODPROD 
             AND EST.CODFILIAL        = PF.CODFILIAL 
             AND FORN.codfornecprinc  = FORNECPRINC.codfornec  (+) 
             AND PROD.codsec          = SEC.codsec             (+) 
             AND PROD.codcategoria    = CAT.codcategoria       (+) 
             AND PROD.codsubcategoria = SUBCAT.codsubcategoria (+) 
             AND PROD.codcategoria    = SUBCAT.codcategoria    (+) 
             AND PROD.codfornec       = forn.codfornec         (+) 
             AND PROD.codfornec <> 3478 
  AND DEP.codepto <> 16 
             AND NVL(est.QTESTGER,0)  > 0 
             AND (NVL(est.qtestger, 0) * NVL(est.custofin, 0)) > 0
             AND est.codfilial IN ('7','12','24','25','27','34','35','28')
      AND EST.DATA = To_Date('30/11/2026','dd/mm/yyyy')
             AND dep.tipomerc NOT IN ('IM', 'CI') 
 )
  )
~');

  -- ── 4  R58 %Desp ──────────────────────────────────────────────────────
  medir('4  R58 %Desp', q'~
SELECT SUM(Perc_Desp), COUNT(*)
  FROM (
SELECT decode(Sum(NVL(VLVENDA,0) - NVL(VLDEVOLUCAO,0)),0,0,  (sum(DESPESAS) / Sum(NVL(VLVENDA,0) - NVL(VLDEVOLUCAO,0))) * 100 ) as Perc_Desp 
  FROM ( 
  SELECT SUM( DECODE(PCNFSAID.CONDVENDA, 8, PCNFSAID.VLTOTAL, PCNFSAID.VLTOTGER) ) VLVENDA, 0 as VLDEVOLUCAO, 0 as DESPESAS 
   FROM PCNFSAID, PCCLIENT 
  WHERE PCNFSAID.CODCLI =  PCCLIENT.CODCLI 
    AND PCNFSAID.DTCANCEL IS NULL 
    And (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '12' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
    AND PCNFSAID.CONDVENDA IN (1,3,5,6,8) 
    AND PCNFSAID.DTSAIDA between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
    AND PCNFSAID.CODFISCAL NOT IN (522,622,722,532,632,732) 
    AND PCNFSAID.CODFILIAL IN ('12') 
  UNION ALL 
      SELECT 0 as VLVENDA,  SUM(NVL(PCESTCOM.VLDEVOLUCAO,0)) VLDEVOLUCAO, 0 as DESPESAS 
       FROM PCNFENT,PCESTCOM, PCCLIENT 
      WHERE PCNFENT.NUMTRANSENT = PCESTCOM.NUMTRANSENT 
        AND PCNFENT.codfornec = PCCLient.codCli 
        AND (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '12' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
        AND PCNFENT.TIPODESCARGA IN ('6','7') 
        AND PCNFENT.CODFISCAL IN (131,132,231,232,199,299) 
        AND PCNFENT.CODFILIAL IN ('12') 
        AND PCNFENT.DTENT between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
  UNION ALL 
      SELECT  0 as VLVENDA, 0 as VLDEVOLUCAO, SUM(VPAGO) as DESPESAS 
      FROM 
      ( 
      SELECT L.VPAGO 
        FROM  PCLANC L, PCCONTA C 
       WHERE  L.DTPAGTO between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
         AND  L.CODCONTA = C.CODCONTA 
         AND  C.CODCONTA IN (select CODGRUCONTA from EPCPARDRE 
                   where ID < (select ID from EPCPARDRE where UPPER(Grupo) = 'TOTAL DAS DESPESAS') 
                     and CODGRUCONTA > 0) 
         AND  L.CODFILIAL in ('12') 
      ) 
   UNION ALL 
  SELECT SUM( DECODE(PCNFSAID.CONDVENDA, 8, PCNFSAID.VLTOTAL, PCNFSAID.VLTOTGER) ) VLVENDA, 0 as VLDEVOLUCAO, 0 as DESPESAS 
   FROM PCNFSAID, PCCLIENT 
  WHERE PCNFSAID.CODCLI =  PCCLIENT.CODCLI 
    AND PCNFSAID.DTCANCEL IS NULL 
    And (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '28' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
    AND PCNFSAID.CONDVENDA IN (1,3,5,6,8) 
    AND PCNFSAID.DTSAIDA between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
    AND PCNFSAID.CODFISCAL NOT IN (522,622,722,532,632,732) 
    AND PCNFSAID.CODFILIAL IN ('28') 
  UNION ALL 
      SELECT 0 as VLVENDA,  SUM(NVL(PCESTCOM.VLDEVOLUCAO,0)) VLDEVOLUCAO, 0 as DESPESAS 
       FROM PCNFENT,PCESTCOM, PCCLIENT 
      WHERE PCNFENT.NUMTRANSENT = PCESTCOM.NUMTRANSENT 
        AND PCNFENT.codfornec = PCCLient.codCli 
        AND (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '28' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
        AND PCNFENT.TIPODESCARGA IN ('6','7') 
        AND PCNFENT.CODFISCAL IN (131,132,231,232,199,299) 
        AND PCNFENT.CODFILIAL IN ('28') 
        AND PCNFENT.DTENT between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
  UNION ALL 
      SELECT  0 as VLVENDA, 0 as VLDEVOLUCAO, SUM(VPAGO) as DESPESAS 
      FROM 
      ( 
      SELECT L.VPAGO 
        FROM  PCLANC L, PCCONTA C 
       WHERE  L.DTPAGTO between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
         AND  L.CODCONTA = C.CODCONTA 
         AND  C.CODCONTA IN (select CODGRUCONTA from EPCPARDRE 
                   where ID < (select ID from EPCPARDRE where UPPER(Grupo) = 'TOTAL DAS DESPESAS') 
                     and CODGRUCONTA > 0) 
         AND  L.CODFILIAL in ('28') 
      ) 
   UNION ALL 
  SELECT SUM( DECODE(PCNFSAID.CONDVENDA, 8, PCNFSAID.VLTOTAL, PCNFSAID.VLTOTGER) ) VLVENDA, 0 as VLDEVOLUCAO, 0 as DESPESAS 
   FROM PCNFSAID, PCCLIENT 
  WHERE PCNFSAID.CODCLI =  PCCLIENT.CODCLI 
    AND PCNFSAID.DTCANCEL IS NULL 
    And (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '7' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
    AND PCNFSAID.CONDVENDA IN (1,3,5,6,8) 
    AND PCNFSAID.DTSAIDA between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
    AND PCNFSAID.CODFISCAL NOT IN (522,622,722,532,632,732) 
    AND PCNFSAID.CODFILIAL IN ('7') 
  UNION ALL 
      SELECT 0 as VLVENDA,  SUM(NVL(PCESTCOM.VLDEVOLUCAO,0)) VLDEVOLUCAO, 0 as DESPESAS 
       FROM PCNFENT,PCESTCOM, PCCLIENT 
      WHERE PCNFENT.NUMTRANSENT = PCESTCOM.NUMTRANSENT 
        AND PCNFENT.codfornec = PCCLient.codCli 
        AND (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '7' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
        AND PCNFENT.TIPODESCARGA IN ('6','7') 
        AND PCNFENT.CODFISCAL IN (131,132,231,232,199,299) 
        AND PCNFENT.CODFILIAL IN ('7') 
        AND PCNFENT.DTENT between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
  UNION ALL 
      SELECT  0 as VLVENDA, 0 as VLDEVOLUCAO, SUM(VPAGO) as DESPESAS 
      FROM 
      ( 
      SELECT L.VPAGO 
        FROM  PCLANC L, PCCONTA C 
       WHERE  L.DTPAGTO between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
         AND  L.CODCONTA = C.CODCONTA 
         AND  C.CODCONTA IN (select CODGRUCONTA from EPCPARDRE 
                   where ID < (select ID from EPCPARDRE where UPPER(Grupo) = 'TOTAL DAS DESPESAS') 
                     and CODGRUCONTA > 0) 
         AND  L.CODFILIAL in ('7') 
      ) 
   UNION ALL 
  SELECT SUM( DECODE(PCNFSAID.CONDVENDA, 8, PCNFSAID.VLTOTAL, PCNFSAID.VLTOTGER) ) VLVENDA, 0 as VLDEVOLUCAO, 0 as DESPESAS 
   FROM PCNFSAID, PCCLIENT 
  WHERE PCNFSAID.CODCLI =  PCCLIENT.CODCLI 
    AND PCNFSAID.DTCANCEL IS NULL 
    And (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '25' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
    AND PCNFSAID.CONDVENDA IN (1,3,5,6,8) 
    AND PCNFSAID.DTSAIDA between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
    AND PCNFSAID.CODFISCAL NOT IN (522,622,722,532,632,732) 
    AND PCNFSAID.CODFILIAL IN ('25') 
  UNION ALL 
      SELECT 0 as VLVENDA,  SUM(NVL(PCESTCOM.VLDEVOLUCAO,0)) VLDEVOLUCAO, 0 as DESPESAS 
       FROM PCNFENT,PCESTCOM, PCCLIENT 
      WHERE PCNFENT.NUMTRANSENT = PCESTCOM.NUMTRANSENT 
        AND PCNFENT.codfornec = PCCLient.codCli 
        AND (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '25' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
        AND PCNFENT.TIPODESCARGA IN ('6','7') 
        AND PCNFENT.CODFISCAL IN (131,132,231,232,199,299) 
        AND PCNFENT.CODFILIAL IN ('25') 
        AND PCNFENT.DTENT between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
  UNION ALL 
      SELECT  0 as VLVENDA, 0 as VLDEVOLUCAO, SUM(VPAGO) as DESPESAS 
      FROM 
      ( 
      SELECT L.VPAGO 
        FROM  PCLANC L, PCCONTA C 
       WHERE  L.DTPAGTO between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
         AND  L.CODCONTA = C.CODCONTA 
         AND  C.CODCONTA IN (select CODGRUCONTA from EPCPARDRE 
                   where ID < (select ID from EPCPARDRE where UPPER(Grupo) = 'TOTAL DAS DESPESAS') 
                     and CODGRUCONTA > 0) 
         AND  L.CODFILIAL in ('25') 
      ) 
   UNION ALL 
  SELECT SUM( DECODE(PCNFSAID.CONDVENDA, 8, PCNFSAID.VLTOTAL, PCNFSAID.VLTOTGER) ) VLVENDA, 0 as VLDEVOLUCAO, 0 as DESPESAS 
   FROM PCNFSAID, PCCLIENT 
  WHERE PCNFSAID.CODCLI =  PCCLIENT.CODCLI 
    AND PCNFSAID.DTCANCEL IS NULL 
    And (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '24' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
    AND PCNFSAID.CONDVENDA IN (1,3,5,6,8) 
    AND PCNFSAID.DTSAIDA between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
    AND PCNFSAID.CODFISCAL NOT IN (522,622,722,532,632,732) 
    AND PCNFSAID.CODFILIAL IN ('24') 
  UNION ALL 
      SELECT 0 as VLVENDA,  SUM(NVL(PCESTCOM.VLDEVOLUCAO,0)) VLDEVOLUCAO, 0 as DESPESAS 
       FROM PCNFENT,PCESTCOM, PCCLIENT 
      WHERE PCNFENT.NUMTRANSENT = PCESTCOM.NUMTRANSENT 
        AND PCNFENT.codfornec = PCCLient.codCli 
        AND (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '24' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
        AND PCNFENT.TIPODESCARGA IN ('6','7') 
        AND PCNFENT.CODFISCAL IN (131,132,231,232,199,299) 
        AND PCNFENT.CODFILIAL IN ('24') 
        AND PCNFENT.DTENT between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
  UNION ALL 
      SELECT  0 as VLVENDA, 0 as VLDEVOLUCAO, SUM(VPAGO) as DESPESAS 
      FROM 
      ( 
      SELECT L.VPAGO 
        FROM  PCLANC L, PCCONTA C 
       WHERE  L.DTPAGTO between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
         AND  L.CODCONTA = C.CODCONTA 
         AND  C.CODCONTA IN (select CODGRUCONTA from EPCPARDRE 
                   where ID < (select ID from EPCPARDRE where UPPER(Grupo) = 'TOTAL DAS DESPESAS') 
                     and CODGRUCONTA > 0) 
         AND  L.CODFILIAL in ('24') 
      ) 
   UNION ALL 
  SELECT SUM( DECODE(PCNFSAID.CONDVENDA, 8, PCNFSAID.VLTOTAL, PCNFSAID.VLTOTGER) ) VLVENDA, 0 as VLDEVOLUCAO, 0 as DESPESAS 
   FROM PCNFSAID, PCCLIENT 
  WHERE PCNFSAID.CODCLI =  PCCLIENT.CODCLI 
    AND PCNFSAID.DTCANCEL IS NULL 
    And (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '34' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
    AND PCNFSAID.CONDVENDA IN (1,3,5,6,8) 
    AND PCNFSAID.DTSAIDA between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
    AND PCNFSAID.CODFISCAL NOT IN (522,622,722,532,632,732) 
    AND PCNFSAID.CODFILIAL IN ('34') 
  UNION ALL 
      SELECT 0 as VLVENDA,  SUM(NVL(PCESTCOM.VLDEVOLUCAO,0)) VLDEVOLUCAO, 0 as DESPESAS 
       FROM PCNFENT,PCESTCOM, PCCLIENT 
      WHERE PCNFENT.NUMTRANSENT = PCESTCOM.NUMTRANSENT 
        AND PCNFENT.codfornec = PCCLient.codCli 
        AND (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '34' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
        AND PCNFENT.TIPODESCARGA IN ('6','7') 
        AND PCNFENT.CODFISCAL IN (131,132,231,232,199,299) 
        AND PCNFENT.CODFILIAL IN ('34') 
        AND PCNFENT.DTENT between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
  UNION ALL 
      SELECT  0 as VLVENDA, 0 as VLDEVOLUCAO, SUM(VPAGO) as DESPESAS 
      FROM 
      ( 
      SELECT L.VPAGO 
        FROM  PCLANC L, PCCONTA C 
       WHERE  L.DTPAGTO between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
         AND  L.CODCONTA = C.CODCONTA 
         AND  C.CODCONTA IN (select CODGRUCONTA from EPCPARDRE 
                   where ID < (select ID from EPCPARDRE where UPPER(Grupo) = 'TOTAL DAS DESPESAS') 
                     and CODGRUCONTA > 0) 
         AND  L.CODFILIAL in ('34') 
      ) 
   UNION ALL 
  SELECT SUM( DECODE(PCNFSAID.CONDVENDA, 8, PCNFSAID.VLTOTAL, PCNFSAID.VLTOTGER) ) VLVENDA, 0 as VLDEVOLUCAO, 0 as DESPESAS 
   FROM PCNFSAID, PCCLIENT 
  WHERE PCNFSAID.CODCLI =  PCCLIENT.CODCLI 
    AND PCNFSAID.DTCANCEL IS NULL 
    And (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '35' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
    AND PCNFSAID.CONDVENDA IN (1,3,5,6,8) 
    AND PCNFSAID.DTSAIDA between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
    AND PCNFSAID.CODFISCAL NOT IN (522,622,722,532,632,732) 
    AND PCNFSAID.CODFILIAL IN ('35') 
  UNION ALL 
      SELECT 0 as VLVENDA,  SUM(NVL(PCESTCOM.VLDEVOLUCAO,0)) VLDEVOLUCAO, 0 as DESPESAS 
       FROM PCNFENT,PCESTCOM, PCCLIENT 
      WHERE PCNFENT.NUMTRANSENT = PCESTCOM.NUMTRANSENT 
        AND PCNFENT.codfornec = PCCLient.codCli 
        AND (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '35' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
        AND PCNFENT.TIPODESCARGA IN ('6','7') 
        AND PCNFENT.CODFISCAL IN (131,132,231,232,199,299) 
        AND PCNFENT.CODFILIAL IN ('35') 
        AND PCNFENT.DTENT between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
  UNION ALL 
      SELECT  0 as VLVENDA, 0 as VLDEVOLUCAO, SUM(VPAGO) as DESPESAS 
      FROM 
      ( 
      SELECT L.VPAGO 
        FROM  PCLANC L, PCCONTA C 
       WHERE  L.DTPAGTO between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
         AND  L.CODCONTA = C.CODCONTA 
         AND  C.CODCONTA IN (select CODGRUCONTA from EPCPARDRE 
                   where ID < (select ID from EPCPARDRE where UPPER(Grupo) = 'TOTAL DAS DESPESAS') 
                     and CODGRUCONTA > 0) 
         AND  L.CODFILIAL in ('35') 
      ) 
   UNION ALL 
  SELECT SUM( DECODE(PCNFSAID.CONDVENDA, 8, PCNFSAID.VLTOTAL, PCNFSAID.VLTOTGER) ) VLVENDA, 0 as VLDEVOLUCAO, 0 as DESPESAS 
   FROM PCNFSAID, PCCLIENT 
  WHERE PCNFSAID.CODCLI =  PCCLIENT.CODCLI 
    AND PCNFSAID.DTCANCEL IS NULL 
    And (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '27' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
    AND PCNFSAID.CONDVENDA IN (1,3,5,6,8) 
    AND PCNFSAID.DTSAIDA between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
    AND PCNFSAID.CODFISCAL NOT IN (522,622,722,532,632,732) 
    AND PCNFSAID.CODFILIAL IN ('27') 
  UNION ALL 
      SELECT 0 as VLVENDA,  SUM(NVL(PCESTCOM.VLDEVOLUCAO,0)) VLDEVOLUCAO, 0 as DESPESAS 
       FROM PCNFENT,PCESTCOM, PCCLIENT 
      WHERE PCNFENT.NUMTRANSENT = PCESTCOM.NUMTRANSENT 
        AND PCNFENT.codfornec = PCCLient.codCli 
        AND (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '27' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
        AND PCNFENT.TIPODESCARGA IN ('6','7') 
        AND PCNFENT.CODFISCAL IN (131,132,231,232,199,299) 
        AND PCNFENT.CODFILIAL IN ('27') 
        AND PCNFENT.DTENT between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
  UNION ALL 
      SELECT  0 as VLVENDA, 0 as VLDEVOLUCAO, SUM(VPAGO) as DESPESAS 
      FROM 
      ( 
      SELECT L.VPAGO 
        FROM  PCLANC L, PCCONTA C 
       WHERE  L.DTPAGTO between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
         AND  L.CODCONTA = C.CODCONTA 
         AND  C.CODCONTA IN (select CODGRUCONTA from EPCPARDRE 
                   where ID < (select ID from EPCPARDRE where UPPER(Grupo) = 'TOTAL DAS DESPESAS') 
                     and CODGRUCONTA > 0) 
         AND  L.CODFILIAL in ('27') 
      ) 
)
  )
~');

  -- ── 2c R58 faturamento, so o consumido ────────────────────────────────
  medir('2c R58 faturamento, so o consumido', q'~
SELECT SUM(
       NVL(LENGTH("CODPROD"),0) + NVL(LENGTH("PRODUTO"),0) + NVL(NUMDIAS,0) + NVL(VLCUSTOFIN,0) +
       NVL(VLST,0) + NVL(VLST_DEV,0) + NVL(VLPIS,0) + NVL(VLPIS_DEV,0) +
       NVL(VLCOFINS,0) + NVL(VLCOFINS_DEV,0) + NVL(VLVENDA,0) + NVL(VLTABELA,0) +
       NVL(VLBONIFIC,0) + NVL(VLDEVOLUCAO,0) + NVL(VLCMVDEVOL,0) + NVL(QDE,0) +
       NVL(QDECX,0) + NVL(QDE_DEV,0) + NVL(QDE_BNF,0) + NVL(QDE_EST,0) +
       NVL(PESOBRUTO,0) + NVL(QTUNIT,0) + NVL(QTUNITCX,0) + NVL(VLCUSTOREP,0)
       ), COUNT(*)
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
                         AND NFS.CODFILIAL     IN ('7','12','24','25','27','34','35','28')
                         And (( CLI.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil IN ('7','12','24','25','27','34','35','28') AND mostra_dre = 'N')) OR ( CLI.CodCliPrinc is null ) OR (NFS.CONDVENDA in (5,10)) )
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
                         AND NFS.DTSAIDA >= To_Date('01/09/2026','dd/mm/yyyy')
                         AND NFS.DTSAIDA <= To_Date('30/11/2026','dd/mm/yyyy')
  AND prod.CODSEC <> 1601
  )
~');

  -- ── 5  R58 faturamento enxuto ─────────────────────────────────────────
  medir('5  R58 faturamento enxuto', q'~
SELECT SUM(
       NVL(LENGTH("CODPROD"),0) + NVL(LENGTH("PRODUTO"),0) + NVL(NUMDIAS,0) + NVL(VLCUSTOFIN,0) +
       NVL(VLST,0) + NVL(VLST_DEV,0) + NVL(VLPIS,0) + NVL(VLPIS_DEV,0) +
       NVL(VLCOFINS,0) + NVL(VLCOFINS_DEV,0) + NVL(VLVENDA,0) + NVL(VLTABELA,0) +
       NVL(VLBONIFIC,0) + NVL(VLDEVOLUCAO,0) + NVL(VLCMVDEVOL,0) + NVL(QDE,0) +
       NVL(QDECX,0) + NVL(QDE_DEV,0) + NVL(QDE_BNF,0) + NVL(QDE_EST,0) +
       NVL(PESOBRUTO,0) + NVL(QTUNIT,0) + NVL(QTUNITCX,0) + NVL(VLCUSTOREP,0)
       ), COUNT(*)
  FROM (
SELECT MV.codprod, PROD.descricao PRODUTO,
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
   AND NFS.CODFILIAL     IN ('7','12','24','25','27','34','35','28')
   And (( CLI.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil IN ('7','12','24','25','27','34','35','28') AND mostra_dre = 'N')) OR ( CLI.CodCliPrinc is null ) OR (NFS.CONDVENDA in (5,10)) )
   AND PROD.codepto      = DEP.codepto
   AND ( (NVL(NFS.VLTABELA,0) > 0) OR (NVL(NFS.VLTOTGER,0) > 0)  OR (NVL(NFS.VLTOTAL,0) > 0) OR (NVL(NFS.VLCUSTOFIN,0) > 0) )
   AND MV.DTCANCEL  IS NULL
   AND NFS.DTCANCEL IS NULL
   AND MV.CODFISCAL IN (5102,5502,5114,5115,5403,6403,5405,5117,5119,5910,5922,6108,6922,6102,6114,6115,6117,6119,6404,6910)
   AND NFS.CONDVENDA IN ('1','3','5','6','8')
   AND NFS.DTSAIDA >= To_Date('01/09/2026','dd/mm/yyyy')
   AND NFS.DTSAIDA <= To_Date('30/11/2026','dd/mm/yyyy')
   AND prod.CODSEC <> 1601
  )
~');

  -- ── 6  R58 faturamento PARALLEL(4) ────────────────────────────────────
  medir('6  R58 faturamento PARALLEL(4)', q'~
SELECT /*+ PARALLEL(4) */ SUM(
       NVL(LENGTH("CODFILIAL"),0) + NVL(LENGTH("DATA"),0) + NVL(LENGTH("DIASEM"),0) + NVL(LENGTH("REF"),0) +
       NVL(LENGTH("ANO"),0) + NVL(LENGTH("NUMPED"),0) + NVL(LENGTH("NUMNOTA"),0) + NVL(LENGTH("NUMCAR"),0) +
       NVL(LENGTH("CODEMITENTE"),0) + NVL(LENGTH("EMITENTE"),0) + NVL(LENGTH("COD_COMPRADOR"),0) + NVL(LENGTH("COMPRADOR"),0) +
       NVL(LENGTH("CODFORNEC"),0) + NVL(LENGTH("FORNECEDOR"),0) + NVL(LENGTH("CODCLIPRINC"),0) + NVL(LENGTH("CLIENTEPRINC"),0) +
       NVL(LENGTH("CODCLI"),0) + NVL(LENGTH("CLIENTE"),0) + NVL(LENGTH("CGCENT"),0) + NVL(LENGTH("CODCATCLI"),0) +
       NVL(LENGTH("CATEGCLI"),0) + NVL(LENGTH("BAIRROENT"),0) + NVL(LENGTH("CODRAMO"),0) + NVL(LENGTH("RAMO"),0) +
       NVL(LENGTH("CODCIDADE"),0) + NVL(LENGTH("NOMECIDADE"),0) + NVL(LENGTH("CODPRACA"),0) + NVL(LENGTH("PRACA"),0) +
       NVL(LENGTH("CODMOTORISTA"),0) + NVL(LENGTH("MOTORISTA"),0) + NVL(LENGTH("NUMREGIAO"),0) + NVL(LENGTH("REGIAO"),0) +
       NVL(LENGTH("UF"),0) + NVL(LENGTH("CODROTA"),0) + NVL(LENGTH("ROTA"),0) + NVL(LENGTH("CODGA"),0) +
       NVL(LENGTH("GA"),0) + NVL(LENGTH("CODRCA"),0) + NVL(LENGTH("RCA"),0) + NVL(LENGTH("CPF"),0) +
       NVL(LENGTH("CODEPTO"),0) + NVL(LENGTH("DEPARTAMENTO"),0) + NVL(LENGTH("CODSEC"),0) + NVL(LENGTH("SECAO"),0) +
       NVL(LENGTH("CODCATEGORIA"),0) + NVL(LENGTH("CATEGORIA"),0) + NVL(LENGTH("CODSUBCATEGORIA"),0) + NVL(LENGTH("SUBCATEGORIA"),0) +
       NVL(LENGTH("CODPROD"),0) + NVL(LENGTH("PRODUTO"),0) + NVL(LENGTH("CLASSE"),0) + NVL(LENGTH("CODCOB"),0) +
       NVL(LENGTH("COBRANCA"),0) + NVL(LENGTH("CONDVENDA"),0) + NVL(LENGTH("CODPLPAG"),0) + NVL(LENGTH("PLANOPG"),0) +
       NVL(LENGTH("ORIGEMPED"),0) + NVL(NUMDIAS,0) + NVL(VLCUSTOFIN,0) + NVL(VLST,0) +
       NVL(VLST_DEV,0) + NVL(VLPIS,0) + NVL(VLPIS_DEV,0) + NVL(VLCOFINS,0) +
       NVL(VLCOFINS_DEV,0) + NVL(VLVENDA,0) + NVL(VLTABELA,0) + NVL(VLBONIFIC,0) +
       NVL(VLDEVOLUCAO,0) + NVL(VLCMVDEVOL,0) + NVL(VLCUSTOREP,0) + NVL(LENGTH("COD_FORN_PRINC"),0) +
       NVL(LENGTH("FORNEC_PRINC"),0) + NVL(LENGTH("CODDISTRIB"),0) + NVL(LENGTH("DESC_DISTRIB"),0) + NVL(LENGTH("CODGERENTE"),0) +
       NVL(LENGTH("NOMEGERENTE"),0) + NVL(LENGTH("CODMOTIVO"),0) + NVL(LENGTH("MOTIVO"),0) + NVL(LENGTH("CULPARCA"),0) +
       NVL(LENGTH("TIPOFJ"),0) + NVL(QDE,0) + NVL(QDECX,0) + NVL(QDE_DEV,0) +
       NVL(QDE_BNF,0) + NVL(QDE_EST,0) + NVL(PESOBRUTO,0) + NVL(QTUNIT,0) +
       NVL(QTUNITCX,0)
       ), COUNT(*)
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
                         AND NFS.CODFILIAL     IN ('7','12','24','25','27','34','35','28')
                         And (( CLI.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil IN ('7','12','24','25','27','34','35','28') AND mostra_dre = 'N')) OR ( CLI.CodCliPrinc is null ) OR (NFS.CONDVENDA in (5,10)) )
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
                         AND NFS.DTSAIDA >= To_Date('01/09/2026','dd/mm/yyyy')
                         AND NFS.DTSAIDA <= To_Date('30/11/2026','dd/mm/yyyy')
  AND prod.CODSEC <> 1601
  )
~');
END;
/
