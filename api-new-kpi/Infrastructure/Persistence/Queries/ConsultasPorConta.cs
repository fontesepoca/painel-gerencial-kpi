namespace Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

/// <summary>
/// <see cref="DreGerencialQueries.DespesasCCustoPrincipal"/> aberta por CONTA, com a marcação
/// <c>PCCONTA.FIXAVARIAVEL</c> — para o Ponto de Equilíbrio do dashboard (08/12/2026).
///
/// <para><b>Derivada, e não uma cópia</b>, pelo mesmo motivo de <see cref="ConsultasEmAberto"/>:
/// uma cópia divergiria da apuração na primeira correção feita só numa. A derivação só
/// ACRESCENTA a conta, o nome e a marcação aos três níveis da consulta (e ao ramo da venda de
/// ativo, que o <c>UNION ALL</c> obriga) — filtros, rateio, marcadores da base e binds continuam
/// os mesmos. A dc117 confere que a ordem dos binds não muda.</para>
///
/// <para>Aplicar DEPOIS da versão do regime (<c>ConsultasEmAberto.RealizadoEmCompetencia</c>): as
/// duas trocam trechos diferentes, e a ordem entre elas não importa — mas a do regime tem de vir
/// primeiro para o número ser o mesmo do Sub-Total.</para>
///
/// <para>Mora num arquivo próprio: o dc86 compara os arquivos de consultas inteiros com o SQL
/// aprovado da Época.</para>
/// </summary>
public static class ConsultasPorConta
{
    private const string Colunas = "CODCONTA, CONTA, FIXAVARIAVEL";

    public static string Despesas(string sqlDespesas)
    {
        var sql = sqlDespesas;

        // 1. O nível do lançamento passa a ler a marcação do cadastro.
        sql = TrocarUmaVez(sql,
            "GR.codgrupo, GR.GRUPO, FIN.CODCONTA, CT.CONTA,",
            "GR.codgrupo, GR.GRUPO, FIN.CODCONTA, CT.CONTA, CT.FIXAVARIAVEL,");

        // 2. O nível do meio agrupa também pela conta.
        sql = TrocarUmaVez(sql,
            "NVL(codccprinc,'99')) as GRUPOCONTA, CONTASUBIDA,",
            $"NVL(codccprinc,'99')) as GRUPOCONTA, {Colunas}, CONTASUBIDA,");
        sql = TrocarUmaVez(sql,
            "GROUP BY  decode(AntesLF,'N',to_char(CODCONTA),  NVL(codccprinc,'99')), CONTASUBIDA,",
            $"GROUP BY  decode(AntesLF,'N',to_char(CODCONTA),  NVL(codccprinc,'99')), {Colunas}, CONTASUBIDA,");

        // 3. O ramo da venda de ativo (fora do bloco operacional) precisa das mesmas colunas.
        sql = TrocarUmaVez(sql,
            "select '85' as GRUPOCONTA, cast(null as varchar2(20)) as CONTASUBIDA,",
            "select '85' as GRUPOCONTA, 4000004 as CODCONTA, cast('RECEITA VENDA ATIVO' as varchar2(100)) as CONTA, " +
            "cast(null as varchar2(1)) as FIXAVARIAVEL, cast(null as varchar2(20)) as CONTASUBIDA,");

        // 4. O nível de fora.
        sql = TrocarUmaVez(sql,
            "SELECT  GRUPOCONTA AS GRUPOCONTA, CONTASUBIDA AS CONTASUBIDA,",
            "SELECT  GRUPOCONTA AS GRUPOCONTA, CODCONTA AS CODCONTA, CONTA AS CONTA, FIXAVARIAVEL AS FIXAVARIAVEL, CONTASUBIDA AS CONTASUBIDA,");
        sql = TrocarUmaVez(sql,
            ") GROUP BY GRUPOCONTA, CONTASUBIDA,",
            $") GROUP BY GRUPOCONTA, {Colunas}, CONTASUBIDA,");

        return sql;
    }

    /// <summary>
    /// Troca um trecho que tem de aparecer <b>exatamente uma vez</b> — zero ou duas vezes quer
    /// dizer que a consulta de despesas mudou de forma, e a derivação pela metade daria contas
    /// trocadas sem erro nenhum.
    /// </summary>
    private static string TrocarUmaVez(string sql, string de, string para)
    {
        var primeira = sql.IndexOf(de, StringComparison.Ordinal);
        if (primeira < 0 || sql.IndexOf(de, primeira + de.Length, StringComparison.Ordinal) >= 0)
        {
            throw new InvalidOperationException(
                $"A consulta por conta espera '{de}' exatamente uma vez na consulta de despesas.");
        }

        return string.Concat(sql.AsSpan(0, primeira), para, sql.AsSpan(primeira + de.Length));
    }
}
