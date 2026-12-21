select 
        '' as Rank, 
CODEPTO, DEPARTAMENTO, CODSEC, SECAO, CODPROD, PRODUTO,
RECEITA_BRUTA,ABAT_DESC,Perc_Desc,DEVOLUCAO,Perc_Dev,RECEITA_LIQUIDA,Perc_Part,  VLST_LIQ, CMV, CMV_DEV, CMV_LIQ,LB, PERC_LB,MKP,PzMedio, QDE,QDE_DEV,QDE_BNF 
  ,vlestoque, QDE_EST, Perc_Part_est 
   ,liv_deb, Decode(qtunit,0,0, DECODE( (QDE-QDE_DEV),0,0, ( (RECEITA_LIQUIDA / (QDE-QDE_DEV)) / qtunit ) ) ) AS PUNIT_MED, 
   pesobruto, DECODE((QDE-QDE_DEV),0,0, (RECEITA_LIQUIDA / (QDE-QDE_DEV) ) )  AS PUNIT_MED_CX, QDECX, 
   Case when RECEITA_LIQUIDA <= 0 then 0 else (PERC_LB - 33.516) end as LB_DE 
 FROM ( 
 select 
A.CODEPTO, A.DEPARTAMENTO, A.CODSEC, A.SECAO, A.CODPROD, A.PRODUTO,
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
  ,vlestoque, QDE_EST, ROUND((CASE WHEN sum(vlestoque) over (partition by '') > 0 THEN ( vlestoque / sum(vlestoque) over (partition by '') ) * 100 ELSE 0 END  ),5) as Perc_Part_est 
      ,vlbonific as liv_deb, pesobruto, qtunit, qtunitcx 
 FROM ( 
         select 
CODEPTO, DEPARTAMENTO, CODSEC, SECAO, CODPROD, PRODUTO, 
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
           , sum(nvl(VLCUSTOREP,0)) as vlestoque, sum(nvl(QDE_EST,0)) as QDE_EST 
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
                   (  SELECT NFS.CODFILIAL,   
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
 union all  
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
             AND est.codfilial IN ('7')
      AND EST.DATA = To_Date('30/11/2026','dd/mm/yyyy')
             AND dep.tipomerc NOT IN ('IM', 'CI') 
 ) 
              ) 
         group by CODEPTO, DEPARTAMENTO, CODSEC, SECAO, CODPROD, PRODUTO
      ) A 
 )  
 ORDER BY RECEITA_LIQUIDA desc
