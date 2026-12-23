using System.Globalization;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// A consulta do %Despesas que a 9815 roda antes da apuração (UBase.pas:15244-15297); o valor entra no
/// LB_DE como <c>PERC_LB - &lt;pct&gt;</c>. É <b>uma consulta só, com um bloco por filial</b> ligado por
/// <c>UNION ALL</c>, e devolve <b>um</b> percentual para todas as filiais (§10 nº 27): Σdespesas ÷ Σ(venda − devolução).
///
/// <para>Só dependem do pedido as <b>filiais</b> e o <b>período</b> (§10 nº 18 e nº 25): tipo de análise,
/// deduzir devolução, filtros e agrupamento não entram, e a consulta sempre usa o período linear e deduz a devolução.
/// Nada aqui é regra de base: CFOPs, tipos de venda e contas do <c>EPCPARDRE</c> são os mesmos nas duas bases,
/// então o texto não leva marcadores e o <c>RegrasDaBase.Aplicar</c> o deixa como está.</para>
///
/// <para><b>Ordem dos blocos.</b> A 9815 os escreve na ordem da consulta <c>FILIAIS … ORDER BY f.ordem_processa</c>
/// (UBase.pas:7391-7411), coluna do banco que o código não conhece; as referências a mostram instável entre rodadas
/// (R06: 7, 12; R19: 12, 27, 7; R58: 12, 28, 7, 25, 24, 34, 35, 27). A soma não depende da ordem, então
/// <paramref name="ordemDeProcessamento"/> a recebe de quem leu o banco; filial que não esteja nela vai ao fim, na ordem do pedido.
/// Sem ela, vale a ordem do pedido.</para>
///
/// <para>Filial de outra base (dblink) não existe na web, então não há sufixo <c>@dblink</c> (DIVERGENCIAS/§10 nº 2 e nº 30).</para>
/// </summary>
public static class PercentualDeDespesas
{
    public static string Montar(PedidoRentabilidade pedido, IReadOnlyList<string>? ordemDeProcessamento = null)
    {
        var filiais = Ordenar(pedido.Filiais, ordemDeProcessamento);
        if (filiais.Count == 0) throw new ArgumentException("O pedido não tem filiais.", nameof(pedido));
        var inicio = Data(pedido.Inicio);
        var fim = Data(pedido.Fim);

        var sql = new System.Text.StringBuilder();
        sql.Append(" SELECT decode(Sum(NVL(VLVENDA,0) - NVL(VLDEVOLUCAO,0)),0,0,  (sum(DESPESAS) / Sum(NVL(VLVENDA,0) - NVL(VLDEVOLUCAO,0))) * 100 ) as Perc_Desp \n");
        sql.Append("  FROM ( \n");
        for (var i = 0; i < filiais.Count; i++)
        {
            if (i > 0) sql.Append("   UNION ALL \n");
            sql.Append(Bloco(Literal(filiais[i]), inicio, fim));
        }
        sql.Append(") ");
        return sql.ToString();
    }

    private static string Bloco(string filial, string inicio, string fim) => $"""
          SELECT SUM( DECODE(PCNFSAID.CONDVENDA, 8, PCNFSAID.VLTOTAL, PCNFSAID.VLTOTGER) ) VLVENDA, 0 as VLDEVOLUCAO, 0 as DESPESAS 
           FROM PCNFSAID, PCCLIENT 
          WHERE PCNFSAID.CODCLI =  PCCLIENT.CODCLI 
            AND PCNFSAID.DTCANCEL IS NULL 
            And (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = {filial} AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
            AND PCNFSAID.CONDVENDA IN (1,3,5,6,8) 
            AND PCNFSAID.DTSAIDA between To_Date({inicio},'dd/mm/yyyy') AND To_Date({fim},'dd/mm/yyyy') 
            AND PCNFSAID.CODFISCAL NOT IN (522,622,722,532,632,732) 
            AND PCNFSAID.CODFILIAL IN ({filial}) 
          UNION ALL 
              SELECT 0 as VLVENDA,  SUM(NVL(PCESTCOM.VLDEVOLUCAO,0)) VLDEVOLUCAO, 0 as DESPESAS 
               FROM PCNFENT,PCESTCOM, PCCLIENT 
              WHERE PCNFENT.NUMTRANSENT = PCESTCOM.NUMTRANSENT 
                AND PCNFENT.codfornec = PCCLient.codCli 
                AND (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = {filial} AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
                AND PCNFENT.TIPODESCARGA IN ('6','7') 
                AND PCNFENT.CODFISCAL IN (131,132,231,232,199,299) 
                AND PCNFENT.CODFILIAL IN ({filial}) 
                AND PCNFENT.DTENT between To_Date({inicio},'dd/mm/yyyy') AND To_Date({fim},'dd/mm/yyyy') 
          UNION ALL 
              SELECT  0 as VLVENDA, 0 as VLDEVOLUCAO, SUM(VPAGO) as DESPESAS 
              FROM 
              ( 
              SELECT L.VPAGO 
                FROM  PCLANC L, PCCONTA C 
               WHERE  L.DTPAGTO between To_Date({inicio},'dd/mm/yyyy') AND To_Date({fim},'dd/mm/yyyy') 
                 AND  L.CODCONTA = C.CODCONTA 
                 AND  C.CODCONTA IN (select CODGRUCONTA from EPCPARDRE 
                           where ID < (select ID from EPCPARDRE where UPPER(Grupo) = 'TOTAL DAS DESPESAS') 
                             and CODGRUCONTA > 0) 
                 AND  L.CODFILIAL in ({filial}) 
              ) 

        """;

    private static List<string> Ordenar(IReadOnlyList<string> filiais, IReadOnlyList<string>? ordem)
    {
        if (ordem is null || ordem.Count == 0) return [.. filiais];
        var noPedido = filiais.ToHashSet();
        var primeiras = ordem.Where(noPedido.Contains).Distinct();
        return [.. primeiras, .. filiais.Where(f => !ordem.Contains(f))];
    }

    // O pedido é um record público e pode vir sem passar pelo De(): filial entra por texto, então só dígitos.
    private static string Literal(string f) =>
        f.Length > 0 && f.All(char.IsAsciiDigit)
            ? $"'{f}'"
            : throw new ArgumentException($"Código de filial inválido: \"{f}\". Filial é só dígito: o valor entra no SQL por texto.", "filiais");

    private static string Data(DateOnly d) => $"'{d.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture)}'";
}
