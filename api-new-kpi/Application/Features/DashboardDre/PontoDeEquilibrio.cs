using Epoca.Kpi.Api.Application.Features.DashboardDre.Dtos;
using Epoca.Kpi.Api.Domain.Entities;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre;

/// <summary>
/// O Ponto de Equilíbrio da Visão Executiva (08/12/2026, no lugar do EBITDA). Cálculo NOVO — a
/// 9815 não tem — e registrado no <c>DIVERGENCIAS.md</c> (§27).
///
/// <list type="bullet">
///   <item><b>Margem de contribuição</b> = Lucro Bruto − despesas variáveis. O CMV é o custo
///   variável que o Lucro Bruto já tirou.</item>
///   <item><b>Variáveis</b>: as contas do bloco operacional (antes do RESULTADO OPERACIONAL)
///   marcadas <c>V</c> no <c>PCCONTA.FIXAVARIAVEL</c>.</item>
///   <item><b>Fixas</b> = Despesas Operacionais (o Sub-Total do DRE) − variáveis. Branco conta
///   como fixa, como no <c>nvl(fixavariavel,'F')</c> da própria 9815, e a tela marca.</item>
///   <item><b>Ponto de equilíbrio</b> = fixas ÷ (margem de contribuição ÷ receita líquida);
///   <b>margem de segurança</b> = (receita líquida − ponto de equilíbrio) ÷ receita líquida.</item>
/// </list>
///
/// <para><b>As fixas saem do Sub-Total, e não da soma da lista</b>: assim o cartão fecha com o DRE
/// que está na mesma tela. O que o Sub-Total tem e a lista de fixas não explica (uma conta subida
/// que não achou linha, um arredondamento) aparece como <c>Conciliacao</c> no modal, em vez de
/// sumir.</para>
///
/// <para><b>Decisão do Gabriel (08/12/2026)</b>: usar a marcação do cadastro como está, sabendo
/// que ela é contraditória, e mostrar no modal o que foi considerado fixo e variável.</para>
/// </summary>
public static class PontoDeEquilibrio
{
    public const string Fixa = "fixa";
    public const string Variavel = "variavel";

    public static PontoDeEquilibrioDto Indisponivel(string motivo) =>
        new(false, motivo, null, null, null, []);

    public static PontoDeEquilibrioDto Calcular(
        LeituraDaApuracao l,
        IReadOnlyList<DespesaPorConta> contasAtual,
        IReadOnlyList<DespesaPorConta>? contasBase,
        IReadOnlyCollection<string> centrosDepoisDoOperacional,
        bool ocultarBaixas,
        IReadOnlyCollection<string>? centrosSubidosDoPosOperacional = null)
    {
        var descidas = centrosDepoisDoOperacional.ToHashSet(StringComparer.Ordinal);
        var subidas = (centrosSubidosDoPosOperacional ?? []).ToHashSet(StringComparer.Ordinal);
        var atual = Operacionais(contasAtual, descidas, subidas, ocultarBaixas);
        var basev = contasBase is null || !l.TemBase ? null : Operacionais(contasBase, descidas, subidas, ocultarBaixas);

        var ladoAtual = Lado(l, 0, atual);
        var ladoBase = basev is null ? null : Lado(l, 1, basev);

        var variacao = ladoAtual.PontoDeEquilibrio is { } pa && ladoBase?.PontoDeEquilibrio is { } pb
            ? CalculadorDeKpis.Variacao(pa, pb)
            : null;

        var contas = atual.Keys.Union(basev?.Keys ?? Enumerable.Empty<long>())
            .Select(cod =>
            {
                var x = atual.GetValueOrDefault(cod) ?? basev![cod];
                return new ContaDoEquilibrioDto(
                    cod, x.Conta, x.Variavel ? Variavel : Fixa, x.SemMarcacao,
                    atual.GetValueOrDefault(cod)?.Gasto ?? 0m,
                    basev is null ? null : basev.GetValueOrDefault(cod)?.Gasto ?? 0m);
            })
            .OrderByDescending(c => c.Atual)
            .ThenByDescending(c => c.Base ?? 0m)
            .ThenBy(c => c.CodConta)
            .ToList();

        return new PontoDeEquilibrioDto(true, null, ladoAtual, ladoBase, variacao, contas);
    }

    /// <summary>
    /// Se o lançamento caiu nas despesas operacionais: flag <c>AntesRo</c> (que a consulta já
    /// liga para as contas subidas) e o centro principal fora dos descidos para depois do RO
    /// (§24, a 8101), ou o centro que sobe do bloco pós-operacional para antes do Sub-Total
    /// (§25, a indenização da 9701) — as mesmas três regras que o <c>MontadorDre</c> aplica.
    /// </summary>
    private static bool EhOperacional(
        DespesaPorConta d, IReadOnlySet<string> descidas, IReadOnlySet<string> subidas) =>
        (d.AntesRo == "S" && !descidas.Contains(d.GrupoConta))
        || (d is { AntesRo: "N", AntesLl: "S", AntesLf: "S" } && subidas.Contains(d.GrupoConta));

    private static Dictionary<long, ContaSomada> Operacionais(
        IReadOnlyList<DespesaPorConta> linhas, IReadOnlySet<string> descidas,
        IReadOnlySet<string> subidas, bool ocultarBaixas) =>
        linhas
            .Where(d => EhOperacional(d, descidas, subidas))
            .GroupBy(d => (long)d.CodConta)
            .ToDictionary(
                g => g.Key,
                g =>
                {
                    var primeira = g.First();
                    var marcacao = primeira.FixaVariavel?.Trim();
                    // Gasto em módulo: despesa vem negativa; estorno ou crédito abatem.
                    var gasto = -g.Sum(d => ocultarBaixas ? d.VlRealizado - d.VpagoOcultavel : d.VlRealizado);
                    return new ContaSomada(
                        primeira.Conta.Trim(),
                        string.Equals(marcacao, "V", StringComparison.OrdinalIgnoreCase),
                        string.IsNullOrEmpty(marcacao),
                        gasto);
                });

    private static LadoDoEquilibrioDto Lado(LeituraDaApuracao l, int bloco, Dictionary<long, ContaSomada> contas)
    {
        var rl = l.Valor("receitas-liquidas", bloco);
        var lb = l.Valor("lucro-bruto", bloco);
        var despesas = -l.Valor("sub-total", bloco);

        var variaveis = contas.Values.Where(c => c.Variavel).Sum(c => c.Gasto);
        var fixasListadas = contas.Values.Where(c => !c.Variavel).Sum(c => c.Gasto);
        var fixas = despesas - variaveis;
        var mc = lb - variaveis;

        // Sem receita não há índice; com margem de contribuição zero ou negativa, nenhuma venda
        // cobre as fixas — o equilíbrio não existe, e o cartão diz isso em vez de um número.
        decimal? indice = rl == 0m ? null : mc / rl;
        decimal? pe = indice is > 0m ? Math.Max(0m, fixas / indice.Value) : null;

        return new LadoDoEquilibrioDto(
            rl, lb, rl - lb, despesas, variaveis, fixas, fixas - fixasListadas, mc,
            indice is { } i ? Math.Round(i * 100m, 2) : null,
            pe is { } p ? Math.Round(p, 2) : null,
            pe is { } p2 && rl != 0m ? Math.Round((rl - p2) / rl * 100m, 2) : null);
    }

    private sealed record ContaSomada(string Conta, bool Variavel, bool SemMarcacao, decimal Gasto);
}
