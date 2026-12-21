select 
        '' as Rank, 
CFOP,
RECEITA_BRUTA,ABAT_DESC,Perc_Desc,DEVOLUCAO,Perc_Dev,RECEITA_LIQUIDA,Perc_Part,  VLST_LIQ, CMV, CMV_DEV, CMV_LIQ,LB, PERC_LB,MKP,PzMedio, QDE,QDE_DEV,QDE_BNF 
   ,liv_deb, Decode(qtunit,0,0, DECODE( (QDE-QDE_DEV),0,0, ( (RECEITA_LIQUIDA / (QDE-QDE_DEV)) / qtunit ) ) ) AS PUNIT_MED, 
   pesobruto, DECODE((QDE-QDE_DEV),0,0, (RECEITA_LIQUIDA / (QDE-QDE_DEV) ) )  AS PUNIT_MED_CX, QDECX, 
   Case when RECEITA_LIQUIDA <= 0 then 0 else (PERC_LB - 33.516) end as LB_DE 
 FROM ( 
 select 
A.CFOP,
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
CFOP, 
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
                               , MV.CODFISCAL as CFOP  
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
                           ( 
                                	 SELECT PED.CodFilial, ped.data, DECODE(TO_CHAR (PED.DATA, 'D'),1, 'Domingo',2, 'Segunda',3, 'Terça',4, 'Quarta',5, 'Quinta',6, 'Sexta',7, 'Sábado') as DIASEM,  
                                          Extract( MONTH FROM To_Date(PED.data)) as REF, 
                                          Extract( YEAR FROM To_Date(PED.data)) ano, 
                                          ped.numped, ped.numnota, PED.NUMCAR, PED.codemitente, EMIT.nome EMITENTE, 
                                          COMPR.matricula COD_COMPRADOR, COMPR.nome COMPRADOR, FORN.codfornec, FORN.fornecedor, 
                                          CLIPRINC.codcli CODCLIPRINC, CLIPRINC.cliente CLIENTEPRINC, CLI.codcli, CLI.cliente, Cli.CGCENT, CLI.LISTAPLPAG as CODCATCLI, CATCLI.Descricao as CategCli, Cli.BAIRROENT,  
                                          RAMO.codativ CODRAMO, RAMO.ramo,  CID.codcidade, CID.nomecidade, 
                                          PCA.codpraca, PCA.praca, CAR.codmotorista, MOT.nome AS MOTORISTA, 
                                          REG.numregiao, REG.regiao, CID.uf, ROTA.codrota, ROTA.descricao ROTA,  
                                          GA.codsupervisor AS CODGA, GA.nome GA, RCA.codusur AS CODRCA, RCA.nome RCA, RCA.CPF, 
                                          DEP.codepto, DEP.descricao DEPARTAMENTO, SEC.codsec, SEC.descricao AS SECAO, CAT.codcategoria, CAT.categoria, SUBCAT.codsubcategoria, SUBCAT.subcategoria, 
                                          IPED.codprod, PROD.descricao PRODUTO, nvl(PF.CLASSE,PROD.classe) AS CLASSE, COB.CODCOB, COB.COBRANCA, PED.condvenda, 
                                          PL.CODPLPAG, PL.descricao PLANOPG, 
                                          DECODE(NVL(PED.ORIGEMPED,''),'R','BALCAO RESERVA','T','TELEMARKETING','F','FORCA DE VENDAS','B','BALCAO','W','WEB','NAO IDENTIFICADO') AS ORIGEMPED, 
                                          (NVL(PL.NUMDIAS,0)*  (NVL(IPED.pvenda,0) * NVL(IPED.qt,0))) NUMDIAS, 
                                         case when PROD.CODSEC = 1601 then 0 else  ROUND( ((IPED.vlcustofin-nvl(IPED.st,0)-nvl(IPED.vlfecp,0)) * IPED.qt) ,2) end as VLCUSTOFIN, 
                                          ( (nvl(IPED.st,0) + nvl(IPED.vlfecp,0) ) * IPED.qt) VLST, 0 as VLST_DEV, 
                                          /*(  ( mv.VLPIS - (mv.custocont * mv.PERPIS/100) ) * IPED.qt  )*/ 0 as VLPIS, 0 AS VLPIS_dev, 
                                          /*(  ( mv.vlcofins - (mv.custocont * mv.PERCOFINS/100) ) * IPED.qt )*/ 0 as vlcofins, 0 AS vlcofins_dev, 
                                          ( ROUND( DECODE(PED.CONDVENDA,5, 0, IPED.pvenda * IPED.qt)  ,2) ) VLVENDA , 
                                          ( IPED.ptabela * IPED.qt ) VLTABELA, 
                                          (DECODE(PED.CONDVENDA,5,(NVL(IPED.QT,0)*NVL(IPED.PVENDA,0)), 
                                                                      6,(NVL(IPED.QT,0)*NVL(IPED.PVENDA,0)), 
                                                                     11,(NVL(IPED.QT,0)*NVL(IPED.PVENDA,0)), 
                                                                     12,(NVL(IPED.QT,0)*NVL(IPED.PVENDA,0)), 0))VLBONIFIC, 
                                          0 AS VLDEVOLUCAO, 0 AS VLCMVDEVOL, 0 as VLCUSTOREP, 
                                          FORNECPRINC.codfornec AS COD_FORN_PRINC, FORNECPRINC.fornecedor FORNEC_PRINC, 
                                          DIST.coddistrib, DIST.descricao as DESC_DISTRIB, ger.codgerente, ger.nomegerente, 
                                          null as CODMOTIVO, null as MOTIVO, null as CULPARCA, CLI.TIPOFJ,  
                                          ( IPED.qt ) AS QDE, (IPED.qt/PROD.qtunitcx) as QDECX, 0 as QDE_DEV, 
                                          (DECODE(PED.CONDVENDA,5,(NVL(IPED.QT,0)),  6,(NVL(IPED.QT,0)), 11,(NVL(IPED.QT,0)), 12,(NVL(IPED.QT,0)), 0)) QDE_BNF,  0 as QDE_EST, 
                                          (( IPED.qt ) * PROD.pesobruto) as pesobruto , PROD.qtunit, PROD.qtunitcx 
                                    FROM  PCSUPERV  GA, PCUSUARI   RCA, PCPedC PED, PCPEDI  IPED, PCPLPAG   PL, PCPRODUT  PROD, PCPRODFILIAL  PF, PCFORNEC  FORN, PCEMPR  COMPR, 
                                          PCCLIENT  CLI, PCCLIENT  CLIPRINC, PCEMPR  EMIT, PCATIVI  RAMO, PCCIDADE  cid, PCPRACA  PCA, PCREGIAO  REG,  PCROTAEXP  ROTA, 
                                          PCDEPTO   DEP, PCSECAO   SEC, PCCATEGORIA  CAT, PCSUBCATEGORIA  SUBCAT, PCCOB  COB, 
                                          PCCARREG  CAR, PCEMPR    MOT, 
                                          PCFORNEC  FORNECPRINC, PCDISTRIB  dist, PCGERENTE  GER, TAB_CATEGORIA_CLI CATCLI 
                                    WHERE RCA.CodSupervisor  = GA.CodSupervisor 
                                      AND PED.CodUsur        = RCA.CodUsur 
                                      AND PED.CodPlPag       = PL.CodPlPag 
                                      AND FORN.codfornecprinc = FORNECPRINC.codfornec (+) 
                                      AND PROD.coddistrib    = DIST.coddistrib (+) 
                                      AND GA.codgerente      = GER.codgerente (+) 
                                      AND IPED.numped        = PED.numped 
                                      AND IPED.codprod       = PROD.codprod 
                                      AND PROD.codfornec     = FORN.codfornec 
                                      AND nvl(PF.CODCOMPRADOR,FORN.codcomprador) = COMPR.matricula 
                                      AND IPED.CODPROD       = PF.CODPROD 
                                      AND PED.CODFILIAL      = PF.CODFILIAL 
                                      AND PED.codcli         = CLI.codcli 
                                      AND CLI.codcliprinc    = CLIPRINC.codcli 
                                      AND CLI.codatv1        = RAMO.codativ 
                                      AND CLI.codcidade      = CID.codcidade 
                                      AND CLI.codpraca       = PCA.codpraca 
                                      AND PED.numregiao      = REG.numregiao 
                                      AND PCA.rota           = ROTA.codrota 
                                      AND PED.codemitente    = EMIT.matricula (+) 
                                      AND PED.NUMCAR         = CAR.numcar (+) 
                                      AND CAR.codmotorista   = MOT.matricula (+) 
                                      AND PROD.codepto       = DEP.codepto 
                                      AND PROD.codsec        = SEC.codsec (+) 
                                      AND PROD.codcategoria  = CAT.codcategoria (+) 
                                      AND PROD.codsubcategoria = SUBCAT.codsubcategoria (+) 
                                      AND PROD.codcategoria  = SUBCAT.codcategoria (+) 
                                      AND PED.codcob         = COB.codcob 
                                      AND CLI.LISTAPLPAG     = CATCLI.SIGLA (+) 
                                      AND PED.CODFILIAL     IN ('7')
                                    	 AND PED.DTCANCEL IS NULL  AND PED.POSICAO <> 'C' 
                         And (( CLI.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil IN ('7') )) OR ( CLI.CodCliPrinc is null ) OR (PED.CONDVENDA in (5,10)) )
 AND PED.CONDVENDA IN ('1','3','5','6','8')
 AND PED.DATA >= To_Date('01/11/2026','dd/mm/yyyy')
 AND PED.DATA  <= To_Date('30/11/2026','dd/mm/yyyy')
                          ) 
              ) 
         group by CFOP
      ) A 
 )  
 ORDER BY RECEITA_LIQUIDA desc

Error occurred: [1789] (ORA-01789: query block has incorrect number of result columns
)
