using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Application.Features.DashboardDre.Dtos;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre;

/// <summary>
/// Monta as respostas das três telas a partir de uma apuração lida. Funções puras: nada aqui toca
/// banco, e tudo é conferido pelo dc115 e pelo dc116.
/// </summary>
public static class MontadorDoDashboard
{
    /// <summary>Quantas fatias a composição mostra antes de agrupar o resto em "Outras".</summary>
    private const int FatiasVisiveis = 8;

    // As cinco deduções têm %AV sobre a Receita Bruta; o resto, sobre a Líquida (mesma regra do DRE).
    private static readonly HashSet<string> PapeisSobreReceitaBruta =
        ["abat-desc", "devolucao", "st", "pis", "cofins"];

    public static ExecutivaDto Executiva(
        LeituraDaApuracao l, string comparacao, BaseDto? baseAtual, PontoDeEquilibrioDto? pe = null)
    {
        var (bi, bf) = Intervalo(l, 1);
        var (ai, af) = Intervalo(l, 0);
        var rb = l.Valor("receita-bruta", 0);
        var rl = l.Valor("receitas-liquidas", 0);

        return new ExecutivaDto(
            comparacao, ai, af,
            l.TemBase ? bi : null, l.TemBase ? bf : null,
            CalculadorDeKpis.Calcular(l, pe),
            Serie(l),
            Matriz(l, rb, rl),
            Composicao(l),
            l.Apuracao.Avisos, l.Apuracao.ApuradoEm, l.Apuracao.DuracaoMs, baseAtual,
            pe);
    }

    /// <summary>As três telas de uma só leitura — cada parte idêntica à montagem isolada (dc115).</summary>
    public static PainelDto Painel(
        LeituraDaApuracao l, string comparacao, string analise,
        DateOnly inicioPedido, DateOnly fimPedido,
        decimal pisoAbsoluto, decimal pisoPercentual, BaseDto? baseAtual,
        PontoDeEquilibrioDto? pe = null) =>
        new(
            Executiva(l, comparacao, baseAtual, pe),
            Centros(l, comparacao, baseAtual),
            Investigacao(l, comparacao, analise, inicioPedido, fimPedido, pisoAbsoluto, pisoPercentual, baseAtual));

    /// <summary>
    /// A Investigação: as duas pontes e as oscilações. Sem períodos no bloco 0 (apuração vazia),
    /// o período é o pedido.
    /// </summary>
    public static InvestigacaoDto Investigacao(
        LeituraDaApuracao l, string comparacao, string analise,
        DateOnly inicioPedido, DateOnly fimPedido,
        decimal pisoAbsoluto, decimal pisoPercentual, BaseDto? baseAtual)
    {
        var atual = l.Periodos(0);
        var basep = l.Periodos(1);

        return new InvestigacaoDto(
            comparacao, analise,
            atual.Count == 0 ? inicioPedido : atual.Min(p => p.DataInicio),
            atual.Count == 0 ? fimPedido : atual.Max(p => p.DataFim),
            basep.Count == 0 ? null : basep.Min(p => p.DataInicio),
            basep.Count == 0 ? null : basep.Max(p => p.DataFim),
            PonteDeVariacao.Ambas(l),
            DiagnosticoDeOscilacoes.Calcular(l, pisoAbsoluto, pisoPercentual, DiagnosticoDeOscilacoes.LimitePadrao),
            pisoAbsoluto, pisoPercentual,
            l.Apuracao.Avisos, l.Apuracao.ApuradoEm, l.Apuracao.DuracaoMs, baseAtual);
    }

    public static CentrosDto Centros(LeituraDaApuracao l, string comparacao, BaseDto? baseAtual)
    {
        var (bi, bf) = Intervalo(l, 1);
        var (ai, af) = Intervalo(l, 0);

        // Só linhas de despesa: conta que soma (não calculada, não informativa) e com valor
        // negativo no período. Receita financeira e créditos ficam de fora do ranking de gasto.
        var gastos = l.Linhas
            .Where(x => !x.Calculada && !x.NaoSoma)
            .Select(x => (Linha: x, Atual: Math.Max(0m, -l.Soma(x, 0)),
                Base: l.TemBase ? Math.Max(0m, -l.Soma(x, 1)) : (decimal?)null))
            .Where(x => x.Atual > 0m || x.Base is > 0m)
            .ToList();

        var totalAtual = gastos.Sum(x => x.Atual);
        var totalBase = l.TemBase ? gastos.Sum(x => x.Base ?? 0m) : (decimal?)null;

        var centros = gastos
            .OrderByDescending(x => x.Atual)
            .Select(x => new CentroDto(
                x.Linha.ChaveOrdem, x.Linha.Descricao,
                x.Atual, x.Base,
                x.Base is { } b ? x.Atual - b : null,
                x.Base is { } b2 && b2 != 0m ? Math.Round((x.Atual - b2) / b2 * 100m, 2) : null,
                totalAtual == 0m ? 0m : Math.Round(x.Atual / totalAtual * 100m, 2),
                x.Linha.Detalhe))
            .ToList();

        return new CentrosDto(
            comparacao, ai, af, l.TemBase ? bi : null, l.TemBase ? bf : null, totalAtual, totalBase, centros,
            l.Apuracao.Avisos, l.Apuracao.ApuradoEm, l.Apuracao.DuracaoMs, baseAtual);
    }

    private static (DateOnly Inicio, DateOnly Fim) Intervalo(LeituraDaApuracao l, int bloco)
    {
        var ps = l.Periodos(bloco);
        return ps.Count == 0
            ? (default, default)
            : (ps.Min(p => p.DataInicio), ps.Max(p => p.DataFim));
    }

    private static IReadOnlyList<PontoDeSerieDto> Serie(LeituraDaApuracao l)
    {
        decimal Valor(string papel, string mesAno) =>
            l.PorPapel(papel)?.Valores.FirstOrDefault(v => v.MesAno == mesAno)?.Valor ?? 0m;

        return l.Periodos(0)
            .OrderBy(p => p.DataInicio)
            .Select(p =>
            {
                var rl = Valor("receitas-liquidas", p.MesAno);
                var lb = Valor("lucro-bruto", p.MesAno);
                var ro = Valor("resultado-operacional", p.MesAno);
                var ll = Valor("lucro-liquido", p.MesAno);
                return new PontoDeSerieDto(
                    p.Rotulo, p.DataInicio, rl, ro, ll,
                    CalculadorDeKpis.Margem(lb, rl),
                    CalculadorDeKpis.Margem(ro, rl),
                    CalculadorDeKpis.Margem(ll, rl));
            })
            .ToList();
    }

    private static IReadOnlyList<LinhaDaMatrizDto> Matriz(LeituraDaApuracao l, decimal rb, decimal rl)
    {
        var linhas = new List<LinhaDaMatrizDto>();

        foreach (var x in l.Linhas)
        {
            var atual = l.Soma(x, 0);
            decimal? basev = l.TemBase ? l.Soma(x, 1) : null;

            // Conta sem nenhum movimento nos dois períodos é ruído; totalizador aparece sempre.
            if (!x.Calculada && atual == 0m && (basev ?? 0m) == 0m) continue;

            var divisor = x.Papel is { } p && PapeisSobreReceitaBruta.Contains(p) ? rb : rl;

            linhas.Add(new LinhaDaMatrizDto(
                x.ChaveOrdem, x.Descricao, x.Papel, x.Calculada, x.NaoSoma,
                atual, basev,
                basev is { } b ? atual - b : null,
                basev is { } b2 && b2 != 0m ? Math.Round((atual - b2) / Math.Abs(b2) * 100m, 2) : null,
                // A Receita Bruta não tem %AV no DRE (a célula fica em branco).
                x.Papel == "receita-bruta" || divisor == 0m ? null : Math.Round(atual / divisor * 100m, 2),
                x.Detalhe));
        }

        return linhas;
    }

    private static IReadOnlyList<FatiaDeCustoDto> Composicao(LeituraDaApuracao l)
    {
        var despesas = l.Linhas
            .Where(x => !x.Calculada && !x.NaoSoma)
            .Select(x => (x.Descricao, Valor: -l.Soma(x, 0)))
            .Where(x => x.Valor > 0m)
            .OrderByDescending(x => x.Valor)
            .ToList();

        var total = despesas.Sum(x => x.Valor);
        if (total == 0m) return [];

        var visiveis = despesas.Take(FatiasVisiveis).ToList();
        var resto = despesas.Skip(FatiasVisiveis).Sum(x => x.Valor);
        if (resto > 0m) visiveis.Add(("Outras", resto));

        return visiveis
            .Select(x => new FatiaDeCustoDto(x.Descricao, x.Valor, Math.Round(x.Valor / total * 100m, 2)))
            .ToList();
    }
}
