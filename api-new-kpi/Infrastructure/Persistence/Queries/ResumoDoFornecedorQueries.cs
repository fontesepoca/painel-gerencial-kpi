namespace Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

/// <summary>
/// O resumo do fornecedor no Relatório Pré-Compra (spec 2026-12-18-simulador-resumo-do-fornecedor):
/// os três SQL que a 9815 roda ao imprimir (tracer de 17/12/2026, na pasta referencia) e um de giro,
/// para os meses de estoque em quantidade. Só leitura.
///
/// As contas da 9815 vão COMO ESTÃO, inclusive as que parecem defeito (DIVERGENCIAS nº 22): o %CKT do
/// mês atual com o DPK do mês anterior, e o faturamento COM CKT (as colunas <c>VLVENDMES*</c> da
/// tabela) nos meses de estoque, no agregado geral e no %CKT. O que muda: as divisões saem em
/// <c>ROUND(x, 4)</c> (um NUMBER sem limite estoura o decimal do .NET), as filiais vêm por
/// <c>INSTR</c> como texto (CODFILIAL é VARCHAR2(2), sp87) e o mês do Resumo Impostos é relativo à
/// data de hoje, não um número fixo.
///
/// ODP.NET liga por POSIÇÃO: a ordem dos binds de cada consulta está no comentário dela, e a sp88
/// confere contra os parametros.Add do repositório.
/// </summary>
public static class ResumoDoFornecedorQueries
{
    /// <summary>
    /// Resumo Faturamento e Resumo de Verbas / Estoque: uma linha por filial do data mart.
    /// Binds: <c>:fornecedorPrazo</c>, <c>:filiais</c> (",7,27,"), <c>:fornecedor</c>.
    /// </summary>
    public const string Faturamento = """
        SELECT DM.CODFILIAL AS CODFILIAL,
               FNC_PRAZO_PG_FORNEC(:fornecedorPrazo) AS PRAZO,
               -- ROUND em toda coluna lida do data mart: sem escala definida, estouraria o decimal do .NET.
               ROUND(NVL(DM.VL_RECEB_VENC, 0), 4) AS VLRECEBVENC,
               ROUND(NVL(DM.VL_RECEB_ABERTO, 0), 4) AS VLRECEBABERTO,
               ROUND(NVL(DM.VLCUSTOREP, 0), 4) AS VLCUSTOREP,
               ROUND(NVL(DM.VL_PR_VENDA, 0), 4) AS VLPRVENDA,
               -- Os meses de estoque em R$: o Meses_Est da 9815 (com CKT, as colunas da tabela).
               CASE WHEN (vlvendmes1+vlvendmes2+vlvendmes3) > 0
                    THEN ROUND(vl_Pr_Venda / ((vlvendmes1+vlvendmes2+vlvendmes3)/3), 4) ELSE 0 END AS MESESEST,
               CASE WHEN (SUM(vlvendmes1+vlvendmes2+vlvendmes3) OVER (PARTITION BY NULL)) > 0
                    THEN ROUND((SUM(vl_Pr_Venda) OVER (PARTITION BY NULL))
                               / ((SUM(vlvendmes1+vlvendmes2+vlvendmes3) OVER (PARTITION BY NULL))/3), 4)
                    ELSE 0 END AS MESESESTGER,
               -- O faturamento impresso (RL Fat) e o %LB: SEM CKT.
               ROUND(NVL(DM.VLVENDMES_SEM_CKT, 0), 4) AS VLVENDATUAL,
               ROUND(NVL(DM.VLVENDMES1_SEM_CKT, 0), 4) AS VLVENDANT1,
               ROUND(NVL(DM.VLVENDMES2_SEM_CKT, 0), 4) AS VLVENDANT2,
               ROUND(NVL(DM.VLVENDMES3_SEM_CKT, 0), 4) AS VLVENDANT3,
               ROUND(NVL(DM.CMV_ATUAL, 0), 4) AS CMVATUAL,
               ROUND(NVL(DM.CMV_ANT1, 0), 4) AS CMVANT1,
               ROUND(NVL(DM.CMV_ANT2, 0), 4) AS CMVANT2,
               ROUND(NVL(DM.CMV_ANT3, 0), 4) AS CMVANT3,
               ROUND(NVL(DM.PERCLB_ATUAL_SEM_CKT, 0), 4) AS PERCLBATUAL,
               ROUND(NVL(DM.PERCLB_ANT1_SEM_CKT, 0), 4) AS PERCLBANT1,
               ROUND(NVL(DM.PERCLB_ANT2_SEM_CKT, 0), 4) AS PERCLBANT2,
               ROUND(NVL(DM.PERCLB_ANT3_SEM_CKT, 0), 4) AS PERCLBANT3,
               CASE WHEN (SUM(VLVENDMES_SEM_CKT) OVER (PARTITION BY '')) > 0
                    THEN ROUND(((SUM(VLVENDMES_SEM_CKT) OVER (PARTITION BY '')) - (SUM(cmv_atual) OVER (PARTITION BY '')))
                               / (SUM(VLVENDMES_SEM_CKT) OVER (PARTITION BY '')) * 100, 4) ELSE 0 END AS PERCLBGERATUAL,
               CASE WHEN (SUM(VLVENDMES1_SEM_CKT) OVER (PARTITION BY '')) > 0
                    THEN ROUND(((SUM(VLVENDMES1_SEM_CKT) OVER (PARTITION BY '')) - (SUM(cmv_ant1) OVER (PARTITION BY '')))
                               / (SUM(VLVENDMES1_SEM_CKT) OVER (PARTITION BY '')) * 100, 4) ELSE 0 END AS PERCLBGERANT1,
               CASE WHEN (SUM(VLVENDMES2_SEM_CKT) OVER (PARTITION BY '')) > 0
                    THEN ROUND(((SUM(VLVENDMES2_SEM_CKT) OVER (PARTITION BY '')) - (SUM(cmv_ant2) OVER (PARTITION BY '')))
                               / (SUM(VLVENDMES2_SEM_CKT) OVER (PARTITION BY '')) * 100, 4) ELSE 0 END AS PERCLBGERANT2,
               CASE WHEN (SUM(VLVENDMES3_SEM_CKT) OVER (PARTITION BY '')) > 0
                    THEN ROUND(((SUM(VLVENDMES3_SEM_CKT) OVER (PARTITION BY '')) - (SUM(cmv_ant3) OVER (PARTITION BY '')))
                               / (SUM(VLVENDMES3_SEM_CKT) OVER (PARTITION BY '')) * 100, 4) ELSE 0 END AS PERCLBGERANT3,
               ROUND(NVL(DM.PESO_ATUAL, 0), 4) AS PESOATUAL,
               ROUND(NVL(DM.PESO_ANT1, 0), 4) AS PESOANT1,
               ROUND(NVL(DM.PESO_ANT2, 0), 4) AS PESOANT2,
               ROUND(NVL(DM.PESO_ANT3, 0), 4) AS PESOANT3,
               ROUND(NVL(DM.AGREGADO_ATUAL, 0), 4) AS AGREGADOATUAL,
               ROUND(NVL(DM.AGREGADO_ANT1, 0), 4) AS AGREGADOANT1,
               ROUND(NVL(DM.AGREGADO_ANT2, 0), 4) AS AGREGADOANT2,
               ROUND(NVL(DM.AGREGADO_ANT3, 0), 4) AS AGREGADOANT3,
               -- O agregado geral: com CKT (VLVENDMES, coluna da tabela) ÷ peso, como a 9815.
               CASE WHEN (SUM(VLVENDMES) OVER (PARTITION BY '')) > 0
                    THEN ROUND((SUM(VLVENDMES) OVER (PARTITION BY '')) / NULLIF(SUM(PESO_ATUAL) OVER (PARTITION BY ''), 0), 4)
                    ELSE 0 END AS AGREGADOGERATUAL,
               CASE WHEN (SUM(vlvendmes1) OVER (PARTITION BY '')) > 0
                    THEN ROUND((SUM(vlvendmes1) OVER (PARTITION BY '')) / NULLIF(SUM(peso_ant1) OVER (PARTITION BY ''), 0), 4)
                    ELSE 0 END AS AGREGADOGERANT1,
               CASE WHEN (SUM(vlvendmes2) OVER (PARTITION BY '')) > 0
                    THEN ROUND((SUM(vlvendmes2) OVER (PARTITION BY '')) / NULLIF(SUM(peso_ant2) OVER (PARTITION BY ''), 0), 4)
                    ELSE 0 END AS AGREGADOGERANT2,
               CASE WHEN (SUM(vlvendmes3) OVER (PARTITION BY '')) > 0
                    THEN ROUND((SUM(vlvendmes3) OVER (PARTITION BY '')) / NULLIF(SUM(peso_ant3) OVER (PARTITION BY ''), 0), 4)
                    ELSE 0 END AS AGREGADOGERANT3,
               -- O %CKT: o do mês atual usa o DPK do mês ANTERIOR, como a 9815 (DIVERGENCIAS nº 22).
               NVL(DECODE(vlvendmes, 0, 0, ROUND(((peso_atual*DPK_ANT1)/vlvendmes)*100, 4)), 0) AS PERCKTATUAL,
               NVL(DECODE(vlvendmes1, 0, 0, ROUND(((peso_ant1*DPK_ANT1)/vlvendmes1)*100, 4)), 0) AS PERCKTANT1,
               NVL(DECODE(vlvendmes2, 0, 0, ROUND(((peso_ant2*DPK_ANT2)/vlvendmes2)*100, 4)), 0) AS PERCKTANT2,
               NVL(DECODE(vlvendmes3, 0, 0, ROUND(((peso_ant3*DPK_ANT3)/vlvendmes3)*100, 4)), 0) AS PERCKTANT3
          FROM TAB_GER_DM_PRECOMPRA_FORNEC DM
         WHERE INSTR(:filiais, ',' || DM.CODFILIAL || ',') > 0
           AND DM.CODFORNEC = :fornecedor
         ORDER BY TO_NUMBER(DM.CODFILIAL)
        """;

    /// <summary>
    /// Resumo Estoque: filial × ICMS (ST ou D/C) × PIS/COFINS (D/C ou RETIDO). A região de cada filial
    /// vem dos pares da sessão (a 9815 faz a junção com TAB_REG_PR_FILIAL da matrícula logada: é a mesma
    /// coisa, já resolvida pela consulta da grade).
    /// Binds: <c>:pares</c> (",7:1,27:83,"), <c>:filiais</c>, <c>:fornecedor</c>.
    /// </summary>
    public const string Estoque = """
        SELECT TO_CHAR(EST.CODFILIAL) AS CODFILIAL,
               DECODE(TRIB.MENSAGEM, 'ISENTO', 'ST', DECODE(TRIB.SITTRIBUT, '60', 'ST', '10', 'ST', 'D/C')) AS ICMS,
               DECODE(TAB.CODTRIBPISCOFINS, 1, 'D/C', 'RETIDO') AS PISCOFINS,
               ROUND(SUM(NVL(EST.QTESTGER, 0) * NVL(EST.CUSTOREP, 0)), 2) AS VLCUSTOREP,
               ROUND(SUM(NVL(EST.QTESTGER, 0) * NVL(TAB.PVENDA1, 0)), 2) AS VLPRVENDA
          FROM PCEST EST, PCPRODUT PR, PCTABPR TAB, PCTRIBUT TRIB
         WHERE PR.CODPROD = EST.CODPROD
           AND PR.CODPROD = TAB.CODPROD
           AND TAB.CODST = TRIB.CODST
           AND INSTR(:pares, ',' || TO_CHAR(EST.CODFILIAL) || ':' || TO_CHAR(TAB.NUMREGIAO) || ',') > 0
           AND INSTR(:filiais, ',' || TO_CHAR(EST.CODFILIAL) || ',') > 0
           AND PR.CODFORNEC = :fornecedor
         GROUP BY EST.CODFILIAL,
                  DECODE(TRIB.MENSAGEM, 'ISENTO', 'ST', DECODE(TRIB.SITTRIBUT, '60', 'ST', '10', 'ST', 'D/C')),
                  DECODE(TAB.CODTRIBPISCOFINS, 1, 'D/C', 'RETIDO')
         ORDER BY TO_NUMBER(EST.CODFILIAL), 2, 3
        """;

    /// <summary>
    /// Resumo Impostos: filial × tipo de operação × PIS/COFINS, nos 3 meses (o atual e os 2 anteriores),
    /// venda menos devolução. O mês sai de <c>ADD_MONTHS(SYSDATE, -n)</c>: o tracer tinha 12/11/10 fixos.
    /// A coluna PIS/COF (e o %P/C) é só o PIS: o SQL da 9815 soma os dois, mas o papel dela imprime o
    /// campo do PIS (PDF do 234, F7 outubro: 789 = 0,38%). Copiado de propósito (DIVERGENCIAS nº 22).
    /// Binds: <c>:filiaisFat</c>, <c>:fornecedorFat</c>, <c>:filiaisDev</c>, <c>:fornecedorDev</c>.
    /// </summary>
    public const string Impostos = """
        SELECT CODFILIAL AS CODFILIAL, TIPO_OP AS TIPOOP, CST_PISCOF AS CSTPISCOF, MAX(LBIdeal) AS LBIDEAL,
               SUM(NVL(VLVENDA_ATUAL,0)) AS VLFATATUAL,
               SUM(NVL(VLCUSTOFIN_ATUAL,0)) AS VLCUSTOFINATUAL,
               ROUND(SUM(NVL(VLVENDA_ATUAL,0)-NVL(VLCUSTOFIN_ATUAL,0)) / NULLIF(SUM(VLVENDA_ATUAL),0) * 100, 2) AS PLBATUAL,
               ROUND(SUM(NVL(VLVENDA_ATUAL,0)*(Aliq_ST/100)), 2) AS STATUAL,
               ROUND(SUM(NVL(VLVENDA_ATUAL,0)*(Aliq_ST/100)) / NULLIF(SUM(NVL(VLVENDA_ATUAL,0)),0) * 100, 2) AS PSTATUAL,
               SUM(NVL(VLPIS_ATUAL,0)) AS VLPISCOFATUAL,
               ROUND(SUM(NVL(VLPIS_ATUAL,0)) / NULLIF(SUM(NVL(VLVENDA_ATUAL,0)),0) * 100, 2) AS PPISCOFATUAL,
               SUM(NVL(VLVENDA_ANT1,0)) AS VLFATANT1,
               SUM(NVL(VLCUSTOFIN_ANT1,0)) AS VLCUSTOFINANT1,
               ROUND(SUM(NVL(VLVENDA_ANT1,0)-NVL(VLCUSTOFIN_ANT1,0)) / NULLIF(SUM(VLVENDA_ANT1),0) * 100, 2) AS PLBANT1,
               ROUND(SUM(NVL(VLVENDA_ANT1,0)*(Aliq_ST/100)), 2) AS STANT1,
               ROUND(SUM(NVL(VLVENDA_ANT1,0)*(Aliq_ST/100)) / NULLIF(SUM(NVL(VLVENDA_ANT1,0)),0) * 100, 2) AS PSTANT1,
               SUM(NVL(VLPIS_ANT1,0)) AS VLPISCOFANT1,
               ROUND(SUM(NVL(VLPIS_ANT1,0)) / NULLIF(SUM(NVL(VLVENDA_ANT1,0)),0) * 100, 2) AS PPISCOFANT1,
               SUM(NVL(VLVENDA_ANT2,0)) AS VLFATANT2,
               SUM(NVL(VLCUSTOFIN_ANT2,0)) AS VLCUSTOFINANT2,
               ROUND(SUM(NVL(VLVENDA_ANT2,0)-NVL(VLCUSTOFIN_ANT2,0)) / NULLIF(SUM(VLVENDA_ANT2),0) * 100, 2) AS PLBANT2,
               ROUND(SUM(NVL(VLVENDA_ANT2,0)*(Aliq_ST/100)), 2) AS STANT2,
               ROUND(SUM(NVL(VLVENDA_ANT2,0)*(Aliq_ST/100)) / NULLIF(SUM(NVL(VLVENDA_ANT2,0)),0) * 100, 2) AS PSTANT2,
               SUM(NVL(VLPIS_ANT2,0)) AS VLPISCOFANT2,
               ROUND(SUM(NVL(VLPIS_ANT2,0)) / NULLIF(SUM(NVL(VLVENDA_ANT2,0)),0) * 100, 2) AS PPISCOFANT2
          FROM (
                SELECT nfs.CODFILIAL, nvl(tp.margem,12) AS LBIdeal,
                       PF.CHAVENATURAL AS TIPO_OP,
                       DECODE(nfs.CODFISCAL, 5910, 'D/C', 6910, 'D/C', DECODE(nfs.CODSITTRIBPISCOFINS, 1, 'D/C', 'RETIDO')) AS CST_PISCOF,
                       DECODE(TO_CHAR(nfs.data,'MM'), TO_CHAR(SYSDATE,'MM'), nfs.vlvenda, 0) AS VLVENDA_ATUAL,
                       DECODE(TO_CHAR(nfs.data,'MM'), TO_CHAR(ADD_MONTHS(SYSDATE,-1),'MM'), nfs.vlvenda, 0) AS VLVENDA_ANT1,
                       DECODE(TO_CHAR(nfs.data,'MM'), TO_CHAR(ADD_MONTHS(SYSDATE,-2),'MM'), nfs.vlvenda, 0) AS VLVENDA_ANT2,
                       DECODE(TO_CHAR(nfs.data,'MM'), TO_CHAR(SYSDATE,'MM'), nfs.vlcustofin, 0) AS VLCUSTOFIN_ATUAL,
                       DECODE(TO_CHAR(nfs.data,'MM'), TO_CHAR(ADD_MONTHS(SYSDATE,-1),'MM'), nfs.vlcustofin, 0) AS VLCUSTOFIN_ANT1,
                       DECODE(TO_CHAR(nfs.data,'MM'), TO_CHAR(ADD_MONTHS(SYSDATE,-2),'MM'), nfs.vlcustofin, 0) AS VLCUSTOFIN_ANT2,
                       DECODE(TO_CHAR(nfs.data,'MM'), TO_CHAR(SYSDATE,'MM'), nfs.vlpis, 0) AS VLPIS_ATUAL,
                       DECODE(TO_CHAR(nfs.data,'MM'), TO_CHAR(ADD_MONTHS(SYSDATE,-1),'MM'), nfs.vlpis, 0) AS VLPIS_ANT1,
                       DECODE(TO_CHAR(nfs.data,'MM'), TO_CHAR(ADD_MONTHS(SYSDATE,-2),'MM'), nfs.vlpis, 0) AS VLPIS_ANT2,
                       DECODE(TO_CHAR(nfs.data,'MM'), TO_CHAR(SYSDATE,'MM'), nfs.vlcofins, 0) AS VLCOFINS_ATUAL,
                       DECODE(TO_CHAR(nfs.data,'MM'), TO_CHAR(ADD_MONTHS(SYSDATE,-1),'MM'), nfs.vlcofins, 0) AS VLCOFINS_ANT1,
                       DECODE(TO_CHAR(nfs.data,'MM'), TO_CHAR(ADD_MONTHS(SYSDATE,-2),'MM'), nfs.vlcofins, 0) AS VLCOFINS_ANT2,
                       DECODE(nfs.sittribut, 60, nfs.aliq_st, DECODE(nfs.CODFISCAL, 5403, nfs.aliq_st, 5405, nfs.aliq_st, 0)) AS Aliq_ST
                  FROM tab_ger_fato_fat nfs, pctabpr tp, pcprodfilial pf, pcusuari rca
                 WHERE nfs.numregiao = tp.numregiao
                   AND nfs.codprod = tp.codprod
                   AND nfs.codfilial = pf.codfilial
                   AND nfs.codprod = pf.codprod
                   AND nfs.codrca = rca.codusur
                   AND INSTR(:filiaisFat, ',' || nfs.CODFILIAL || ',') > 0
                   AND nfs.codfornec = :fornecedorFat
                   AND nfs.data BETWEEN TRUNC(ADD_MONTHS(SYSDATE,-2),'MM') AND SYSDATE
                   AND nfs.CONDVENDA IN (1,3,5,6,8)
                UNION ALL
                SELECT dev.codfilial, NULL AS LBIdeal,
                       PF.CHAVENATURAL AS TIPO_OP,
                       DECODE(dev.CODSITTRIBPISCOFINS, 50, 'D/C', DECODE(dev.CONDVENDA, 5, 'D/C', 'RETIDO')) AS CST_PISCOF,
                       DECODE(TO_CHAR(dev.data,'MM'), TO_CHAR(SYSDATE,'MM'), dev.VLDEVOLUCAO * -1, 0),
                       DECODE(TO_CHAR(dev.data,'MM'), TO_CHAR(ADD_MONTHS(SYSDATE,-1),'MM'), dev.VLDEVOLUCAO * -1, 0),
                       DECODE(TO_CHAR(dev.data,'MM'), TO_CHAR(ADD_MONTHS(SYSDATE,-2),'MM'), dev.VLDEVOLUCAO * -1, 0),
                       DECODE(TO_CHAR(dev.data,'MM'), TO_CHAR(SYSDATE,'MM'), dev.VLCMVDEVOL * -1, 0),
                       DECODE(TO_CHAR(dev.data,'MM'), TO_CHAR(ADD_MONTHS(SYSDATE,-1),'MM'), dev.VLCMVDEVOL * -1, 0),
                       DECODE(TO_CHAR(dev.data,'MM'), TO_CHAR(ADD_MONTHS(SYSDATE,-2),'MM'), dev.VLCMVDEVOL * -1, 0),
                       DECODE(TO_CHAR(dev.data,'MM'), TO_CHAR(SYSDATE,'MM'), dev.vlpis, 0) * -1,
                       DECODE(TO_CHAR(dev.data,'MM'), TO_CHAR(ADD_MONTHS(SYSDATE,-1),'MM'), dev.vlpis, 0) * -1,
                       DECODE(TO_CHAR(dev.data,'MM'), TO_CHAR(ADD_MONTHS(SYSDATE,-2),'MM'), dev.vlpis, 0) * -1,
                       DECODE(TO_CHAR(dev.data,'MM'), TO_CHAR(SYSDATE,'MM'), dev.vlcofins, 0) * -1,
                       DECODE(TO_CHAR(dev.data,'MM'), TO_CHAR(ADD_MONTHS(SYSDATE,-1),'MM'), dev.vlcofins, 0) * -1,
                       DECODE(TO_CHAR(dev.data,'MM'), TO_CHAR(ADD_MONTHS(SYSDATE,-2),'MM'), dev.vlcofins, 0) * -1,
                       DECODE(dev.sittribut, 60, dev.aliq_st, DECODE(dev.CODFISCAL, 1411, dev.aliq_st, 0))
                  FROM tab_ger_fato_dev dev, pcprodfilial pf
                 WHERE INSTR(:filiaisDev, ',' || dev.CODFILIAL || ',') > 0
                   AND dev.codfornec = :fornecedorDev
                   AND dev.codfilial = pf.codfilial
                   AND dev.codprod = pf.codprod
                   AND dev.data BETWEEN TRUNC(ADD_MONTHS(SYSDATE,-2),'MM') AND SYSDATE
               )
         GROUP BY CODFILIAL, TIPO_OP, CST_PISCOF
         ORDER BY TO_NUMBER(CODFILIAL), TIPO_OP, CST_PISCOF
        """;

    /// <summary>
    /// Os meses de estoque em quantidade (R2, novidade nossa): por filial, o disponível de todos os
    /// produtos do fornecedor (a mesma regra da grade: estoque − reservado − bloqueado) e a venda líquida
    /// dos 3 meses fechados no data mart (a mesma do G. Mês). A divisão é no papel.
    /// Binds: <c>:filiaisEst</c>, <c>:fornecedorEst</c>, <c>:filiaisVenda</c>, <c>:fornecedorVenda</c>.
    /// </summary>
    public const string Giro = """
        SELECT NVL(E.CODFILIAL, V.CODFILIAL) AS CODFILIAL,
               NVL(E.DISP, 0) AS DISP,
               NVL(V.VENDA3M, 0) AS VENDA3M
          FROM (SELECT TO_CHAR(ES.CODFILIAL) AS CODFILIAL,
                       SUM(NVL(ES.QTESTGER,0) - NVL(ES.QTRESERV,0) - NVL(ES.QTBLOQUEADA,0)) AS DISP
                  FROM PCEST ES, PCPRODUT P
                 WHERE P.CODPROD = ES.CODPROD
                   AND INSTR(:filiaisEst, ',' || TO_CHAR(ES.CODFILIAL) || ',') > 0
                   AND P.CODFORNEC = :fornecedorEst
                 GROUP BY ES.CODFILIAL) E
          FULL OUTER JOIN
               (SELECT DM.CODFILIAL AS CODFILIAL,
                       SUM(DM.QDE - NVL(DM.QDE_DEV,0)) AS VENDA3M
                  FROM TAB_GER_DM_FAT_PROD DM
                 WHERE INSTR(:filiaisVenda, ',' || DM.CODFILIAL || ',') > 0
                   AND DM.CODFORNEC = :fornecedorVenda
                   AND DM.CONDVENDA IN (1,3,5,6,8)
                   AND DM.DATA >= ADD_MONTHS(TRUNC(SYSDATE,'MM'), -3)
                   AND DM.DATA < TRUNC(SYSDATE,'MM')
                 GROUP BY DM.CODFILIAL) V
            ON V.CODFILIAL = E.CODFILIAL
         ORDER BY TO_NUMBER(NVL(E.CODFILIAL, V.CODFILIAL))
        """;
}
