namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// O texto do SQL da apuração, COPIADO do que a 9815 mandou ao Oracle no cenário-base
/// (<c>referencia-oficial/R01/consulta.sql</c>, linhas 554–767 do <c>R01_monitor.txt</c>) e
/// cortado onde o SQL varia. Nada aqui foi reformatado: o golden test
/// (<c>validacao/rt05_golden_base.cs</c>) compara o SQL montado com o do monitor.
///
/// <para><b>Constantes</b> são os trechos fixos, na ordem em que aparecem; <b>métodos</b> são as
/// linhas que levam um valor (filiais, tipos de venda, datas, %Desp, colunas de agrupamento). Os
/// métodos recebem o valor JÁ formatado — quem formata, com <c>CultureInfo.InvariantCulture</c>,
/// é o <see cref="MontadorRentabilidade"/>. A ordem e o que entra ficam todos lá.</para>
///
/// <para><b>A seção sem custo</b> é regra de base: entra como <c>@@SECAO_SEM_CUSTO@@</c> (três
/// lugares) e o <c>RegrasDaBase.Aplicar</c> a expande. O literal da Época não pode aparecer aqui.</para>
///
/// <para>Os espaços no fim das linhas são os do monitor. O editor pode apagá-los ao salvar, e
/// não faz mal: a quebra de linha continua separando os termos, e o golden ignora espaço.</para>
/// </summary>
public static class BlocosDaRentabilidade
{
    // ── SELECT externo ─────────────────────────────────────────────────────────────────────

    /// <summary>Abre o SELECT externo. <c>R01/consulta.sql</c> 1–2 (monitor 554–555).</summary>
    public const string SelectExterno = """
        select 
                '' as Rank, 
        """;

    /// <summary>As colunas de agrupamento no SELECT externo (linha 3): <c>CODRCA, RCA,</c>.</summary>
    public static string AgrupamentoDoSelectExterno(string colunas) => $"{colunas},";

    /// <summary>As métricas do SELECT externo até o QDE_BNF; o estoque entra depois delas (UBase.pas:15869-15870). <c>R01/consulta.sql</c> 4 (monitor 557).</summary>
    public const string MetricasDoSelectExterno = """
        RECEITA_BRUTA,ABAT_DESC,Perc_Desc,DEVOLUCAO,Perc_Dev,RECEITA_LIQUIDA,Perc_Part,  VLST_LIQ, CMV, CMV_DEV, CMV_LIQ,LB, PERC_LB,MKP,PzMedio, QDE,QDE_DEV,QDE_BNF 
        """;

    /// <summary>O resto das métricas do SELECT externo, até o QDECX; o LB_DE vem em seguida. <c>R01/consulta.sql</c> 5–6 (monitor 558–559).</summary>
    public const string MetricasFinaisDoSelectExterno = """
           ,liv_deb, Decode(qtunit,0,0, DECODE( (QDE-QDE_DEV),0,0, ( (RECEITA_LIQUIDA / (QDE-QDE_DEV)) / qtunit ) ) ) AS PUNIT_MED, 
           pesobruto, DECODE((QDE-QDE_DEV),0,0, (RECEITA_LIQUIDA / (QDE-QDE_DEV) ) )  AS PUNIT_MED_CX, QDECX, 
        """;

    /// <summary>O %LB−%DE com o %Desp como literal (linha 7; UBase.pas:15874-15875).</summary>
    public static string LbMenosDespesas(string percentual) =>
        $"   Case when RECEITA_LIQUIDA <= 0 then 0 else (PERC_LB - {percentual}) end as LB_DE ";

    /// <summary>O %LB−%DE sem o acesso 17, que não tem %Desp (UBase.pas:15876-15877).</summary>
    public const string LbMenosDespesasSemPercentual = "   0 as LB_DE ";

    // ── SELECT médio ───────────────────────────────────────────────────────────────────────

    /// <summary>Fecha o SELECT externo e abre o médio, que calcula as colunas. <c>R01/consulta.sql</c> 8–9 (monitor 561–562).</summary>
    public const string SelectMedio = """
         FROM ( 
         select 
        """;

    /// <summary>As colunas de agrupamento no SELECT médio (linha 10): <c>A.CODRCA, A.RCA,</c>.</summary>
    public static string AgrupamentoDoSelectMedio(string colunas) => $"{colunas},";

    /// <summary>As fórmulas do SELECT médio até o QDE_BNF; o estoque entra depois delas (UBase.pas:16036-16037). <c>R01/consulta.sql</c> 11–32 (monitor 564–585).</summary>
    public const string MetricasDoSelectMedio = """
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
        """;

    /// <summary>A última linha de colunas do SELECT médio. <c>R01/consulta.sql</c> 33 (monitor 586).</summary>
    public const string MetricasFinaisDoSelectMedio = """
              ,vlbonific as liv_deb, pesobruto, qtunit, qtunitcx 
        """;

    // ── Agregador ──────────────────────────────────────────────────────────────────────────

    /// <summary>Fecha o SELECT médio e abre o agregador, que soma os ramos. <c>R01/consulta.sql</c> 34–35 (monitor 587–588).</summary>
    public const string Agregador = """
         FROM ( 
                 select 
        """;

    /// <summary>As colunas de agrupamento no agregador (linha 36): <c>CODRCA, RCA, </c>.</summary>
    public static string AgrupamentoDoAgregador(string colunas) => $"{colunas}, ";

    /// <summary>As somas do agregador; o estoque entra depois delas (UBase.pas:16188-16189). <c>R01/consulta.sql</c> 37–46 (monitor 590–599).</summary>
    public const string SomasDoAgregador = """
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
        """;

    /// <summary>Abre o FROM do agregador, onde entram os ramos unidos por UNION ALL. <c>R01/consulta.sql</c> 47 (monitor 600).</summary>
    public const string AberturaDosRamos = """
                 FROM (   
        """;

    // ── Ramo de devolução ──────────────────────────────────────────────────────────────────

    /// <summary>Ramo de devolução (PCNFENT): a projeção. O Tempo Real acrescenta colunas depois dela (UBase.pas:14816-14821). <c>R01/consulta.sql</c> 48–74 (monitor 601–627).</summary>
    public const string ProjecaoDevolucao = """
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
                                       case when PROD.CODSEC = @@SECAO_SEM_CUSTO@@ then 0 else ( (decode(MV.custofin,0,MV.custofinest, MV.custofin)-nvl(MV.st,0)) * MV.qt) end VLCMVDEVOL, 0 as VLCUSTOREP, 
                                       FORNECPRINC.codfornec AS COD_FORN_PRINC, FORNECPRINC.fornecedor FORNEC_PRINC, 
                                       DIST.coddistrib, DIST.descricao as DESC_DISTRIB, 
                                       ger.codgerente, ger.nomegerente, MOTIVO.CODDEVOL as CODMOTIVO, MOTIVO.MOTIVO, MOTIVO.ESTORNACOMISSAO as CULPARCA,  CLI.TIPOFJ, 
                                       0 AS QDE, 0 as QDECX, nvl((NVL(MV.QT,mv.qtcont)),0) as QDE_DEV, 0 as QDE_BNF, 0 as QDE_EST, ((NVL(MV.QT,0))*PROD.pesobruto*-1) as pesobruto , PROD.qtunit, PROD.qtunitcx 
        """;

    /// <summary>Ramo de devolução: o FROM e o WHERE até antes da filial. A última linha (<c>mostra_dre</c>) sai com o FCont (UBase.pas:14865-14866). <c>R01/consulta.sql</c> 75–118 (monitor 628–671).</summary>
    public const string FromWhereDevolucao = """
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
        """;

    /// <summary>Linha 119. O RESULTADO troca por <c>RCA.CODFILIAL</c> (UBase.pas:14876-14882; DIVERGENCIAS nº 3).</summary>
    public static string FiliaisNaDevolucao(string filiais) =>
        $"                           AND NFE.CODFILIAL IN ({filiais})";

    /// <summary>Ramo de devolução: tipo de descarga e notas canceladas. <c>R01/consulta.sql</c> 120–121 (monitor 673–674).</summary>
    public const string DescargaDaDevolucao = """
                                   AND NFE.TIPODESCARGA IN ('6','7') 
                                   AND MV.DTCANCEL IS NULL AND (NVL(NFE.OBS,'X') <> 'NF CANCELADA') 
        """;

    /// <summary>Linha 122.</summary>
    public static string TiposDeVendaNaDevolucao(string tipos) =>
        $"                         AND nvl(PED.CONDVENDA,1) IN ({tipos})";

    /// <summary>Linhas 123–124.</summary>
    public static string PeriodoNaDevolucao(string inicio, string fim) =>
        $" AND NFE.DTENT >= To_Date('{inicio}','dd/mm/yyyy')\n" +
        $" AND NFE.DTENT <= To_Date('{fim}','dd/mm/yyyy')";

    /// <summary>Ramo de devolução: o CFOP de devolução (some com o FCont, UBase.pas:14956-14957) e o fechamento do ramo. Os filtros da tela entram ANTES dele (UBase.pas:14910-14954), menos os de CFOP e %ICMS, que vêm DEPOIS do CFOP de devolução, com o tipo de cliente e a situação, antes do fechamento (UBase.pas:14959-14982). <c>R01/consulta.sql</c> 125–126 (monitor 678–679).</summary>
    public const string FimDoWhereDevolucao = """
         AND MV.CODFISCAL IN (1202,1411,1949,2202,2411,2949)
                            ) 
        """;

    /// <summary>O UNION ALL entre a devolução e o faturamento (UBase.pas:13468). <c>R01/consulta.sql</c> 127 (monitor 680).</summary>
    public const string UniaoDosRamos = """
                     union all 
        """;

    // ── Ramo de faturamento ────────────────────────────────────────────────────────────────

    /// <summary>Ramo de faturamento (PCNFSAID): a projeção. O FCont troca o VLCUSTOFIN e o CKT, o VLVENDA e o VLTABELA (R08, R09). <c>R01/consulta.sql</c> 128–159 (monitor 681–712).</summary>
    public const string ProjecaoFaturamento = """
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
                                    case when PROD.CODSEC = @@SECAO_SEM_CUSTO@@ then 0 else  ( (decode(MV.custofin,0,MV.custofinest, MV.custofin)-nvl(MV.st,0)-nvl(MVC.vlfecp,0)) * MV.qt) end VLCUSTOFIN, 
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
        """;

    /// <summary>Ramo de faturamento: o FROM e o WHERE até antes da filial. <c>R01/consulta.sql</c> 160–191 (monitor 713–744).</summary>
    public const string FromWhereFaturamento = """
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
        """;

    /// <summary>Linha 192.</summary>
    public static string FiliaisNoFaturamento(string filiais) =>
        $"                         AND NFS.CODFILIAL     IN ({filiais})";

    /// <summary>
    /// Linha 193: cliente especial = NÃO, que tira os clientes com <c>mostra_dre = 'N'</c> nas
    /// filiais do pedido. O SIM não escreve a linha e o APENAS a inverte (R10, R11).
    /// </summary>
    public static string SemClientesEspeciaisNoFaturamento(string filiais) =>
        $"                         And (( CLI.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil IN ({filiais}) AND mostra_dre = 'N')) OR ( CLI.CodCliPrinc is null ) OR (NFS.CONDVENDA in (5,10)) )";

    /// <summary>Ramo de faturamento: do departamento ao CFOP de venda (o CFOP sai com o FCont, R08). <c>R01/consulta.sql</c> 194–204 (monitor 747–757).</summary>
    public const string MeioDoWhereFaturamento = """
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
        """;

    /// <summary>Linha 205.</summary>
    public static string TiposDeVendaNoFaturamento(string tipos) =>
        $"                         AND NFS.CONDVENDA IN ({tipos})";

    /// <summary>Linhas 206–207.</summary>
    public static string PeriodoNoFaturamento(string inicio, string fim) =>
        $"                         AND NFS.DTSAIDA >= To_Date('{inicio}','dd/mm/yyyy')\n" +
        $"                         AND NFS.DTSAIDA <= To_Date('{fim}','dd/mm/yyyy')";

    /// <summary>Ramo de faturamento: a seção sem custo (sai com o FCont, R08) e o fechamento do ramo. Os filtros da tela e o tipo de cliente entram ANTES dela (UBase.pas:14128-14182; R44–R46, R12); a situação, entre ela e o fechamento (UBase.pas:14192-14199). <c>R01/consulta.sql</c> 208–209 (monitor 761–762).</summary>
    public const string FimDoWhereFaturamento = """
          AND prod.CODSEC <> @@SECAO_SEM_CUSTO@@ 
          )  
        """;

    // ── Estoque (R22) ────────────────────────────────

    /// <summary>As colunas do estoque no SELECT externo, depois do QDE_BNF e antes do resto das métricas (UBase.pas:15869-15870). <c>R22/consulta.sql</c> 5.</summary>
    public const string EstoqueDoSelectExterno = """
          ,vlestoque, QDE_EST, Perc_Part_est 
        """;

    /// <summary>As colunas do estoque no SELECT médio, com o % de participação (<c>R22/consulta.sql</c> 34).</summary>
    public const string EstoqueDoSelectMedio = """
          ,vlestoque, QDE_EST, ROUND((CASE WHEN sum(vlestoque) over (partition by '') > 0 THEN ( vlestoque / sum(vlestoque) over (partition by '') ) * 100 ELSE 0 END  ),5) as Perc_Part_est 
        """;

    /// <summary>As somas do estoque no agregador (UBase.pas:16188-16189). <c>R22/consulta.sql</c> 49.</summary>
    public const string EstoqueDoAgregador = """
                   , sum(nvl(VLCUSTOREP,0)) as vlestoque, sum(nvl(QDE_EST,0)) as QDE_EST 
        """;

    /// <summary>
    /// O ramo de estoque (PCHISTEST), com o <c>union all</c> que o liga ao anterior. <c>R22/consulta.sql</c>
    /// 213–262 (UBase.pas:16296-16430). Varia: a data (a final do pedido), as filiais e as regras de base —
    /// o departamento e o fornecedor fora do estoque entram como marcador, e a seção sem custo
    /// não aparece neste ramo. A projeção não depende do agrupamento: o R01, o R19 e o R22 diferem só
    /// pelas quatro inserções do estoque.
    /// </summary>
    public static string RamoDeEstoque(string data, string filiais) => $$"""
         union all  
         select CODFILIAL, To_Date('{{data}}','dd/mm/yyyy') as DATA, 
                DECODE(TO_CHAR (To_Date('{{data}}','dd/mm/yyyy'), 'D'),1, 'Domingo',2, 'Segunda',3, 'Terça',4, 'Quarta',5, 'Quinta',6, 'Sexta',7, 'Sábado') as DIASEM, 
           Extract( MONTH FROM To_Date('{{data}}','dd/mm/yyyy')) as REF, 
           Extract( YEAR FROM To_Date('{{data}}','dd/mm/yyyy')) ano, 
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
                     @@FORNECEDORES_FORA_DO_ESTOQUE@@PROD.codfornec@@ 
          AND DEP.codepto <> @@DEPTO_FORA_DO_ESTOQUE@@ 
                     AND NVL(est.QTESTGER,0)  > 0 
                     AND (NVL(est.qtestger, 0) * NVL(est.custofin, 0)) > 0
                     AND est.codfilial IN ({{filiais}})
              AND EST.DATA = To_Date('{{data}}','dd/mm/yyyy')
                     AND dep.tipomerc NOT IN ('IM', 'CI') 
         ) 
        """;

    // ── Tempo Real: CFOP, %ICMS e Tributação (R40) ────────────────────────────────

    /// <summary>
    /// A coluna que o Tempo Real acrescenta no fim da projeção do ramo de devolução, por dimensão
    /// (<c>R40/consulta*.sql</c> linha 75; UBase.pas:14816-14821). <c>null</c> = a dimensão não acrescenta nada.
    /// </summary>
    public static string? ColunaDoTempoRealNaDevolucao(string chave) => chave switch
    {
        CatalogoDeDimensoes.ChaveCfop => "                               , MV.CODFISCAL as CFOP  ",
        CatalogoDeDimensoes.ChaveIcms => "                               , MV.percicm ",
        CatalogoDeDimensoes.ChaveTributacao => "                             , PF.CHAVENATURAL as TRIBUTACAO ",
        _ => null,
    };

    /// <summary>
    /// O mesmo no ramo de faturamento (<c>R40/consulta*.sql</c> linha 161). A 9815 escreve a Tributação
    /// aqui com a caixa <c>Tributacao</c>; o Oracle a lê como <c>TRIBUTACAO</c>.
    /// </summary>
    public static string? ColunaDoTempoRealNoFaturamento(string chave) => chave switch
    {
        CatalogoDeDimensoes.ChaveCfop => "                             , MV.CODFISCAL as CFOP  ",
        CatalogoDeDimensoes.ChaveIcms => "                             , MV.percicm ",
        CatalogoDeDimensoes.ChaveTributacao => "                             , PF.CHAVENATURAL as Tributacao ",
        _ => null,
    };

    // ── Fechamento ─────────────────────────────────────────────────────────────────────────

    /// <summary>Fecha o FROM do agregador; o estoque, quando entra, vem antes (R19). <c>R01/consulta.sql</c> 210 (monitor 763).</summary>
    public const string FechamentoDosRamos = """
                      ) 
        """;

    /// <summary>Linha 211: <c>group by CODRCA, RCA</c>.</summary>
    public static string GroupBy(string colunas) => $"         group by {colunas}";

    /// <summary>Fecha o agregador e o SELECT médio. <c>R01/consulta.sql</c> 212–213 (monitor 765–766).</summary>
    public const string FechamentoDoSelectMedio = """
              ) A 
         )  
        """;

    /// <summary>Linha 214: a ordem da grade (UBase.pas:16500).</summary>
    public const string OrdemPorReceitaLiquida = " ORDER BY RECEITA_LIQUIDA desc";

    /// <summary>Com o agrupamento por Data (a "Evolução"), a ordem é a data (R36a; UBase.pas:16497-16498).</summary>
    public const string OrdemPorData = " ORDER BY DATA ";
}
