using Epoca.Kpi.Api.Application.Features.DashboardDre.Dtos;
using Epoca.Kpi.Api.Application.Features.DreGerencial.Dtos;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre;

/// <summary>
/// A cascata do valor da base ao valor atual de um totalizador (spec de 07/12/2026).
///
/// <para><b>Lucro Líquido:</b> o Lucro Bruto mais a soma das contas que somam
/// (<c>!Calculada &amp;&amp; !NaoSoma</c>) — a identidade do <c>MontadorDre</c>
/// (<c>LL = LUCRO BRUTO + Total das Despesas</c>). <b>Resultado Operacional:</b> a linha que abre o
/// resultado (o <c>SUBTOTAL POSITIVO</c> em C. Custo Principal, o Lucro Bruto nas demais) mais as
/// parcelas do <c>Sub-Total</c>. Em qualquer caso, <b>a soma das barras fecha com a variação</b> —
/// o que o dc116 confere.</para>
/// </summary>
public static class PonteDeVariacao
{
    public const int MaximoDeBarras = 12;
    public const string RotuloDoResto = "Demais contas";

    /// <summary>
    /// As duas pontes de uma vez — o que a Investigação devolve. Trocar o totalizador na tela não
    /// pode refazer a apuração (dezenas de segundos), e as duas saem da mesma leitura.
    /// </summary>
    public static IReadOnlyList<PonteDto> Ambas(LeituraDaApuracao l) =>
        new[] { "lucro-liquido", "resultado-operacional" }
            .Select(t => Calcular(l, t))
            .OfType<PonteDto>()
            .ToList();

    public static PonteDto? Calcular(LeituraDaApuracao l, string totalizador, int maximoDeBarras = MaximoDeBarras)
    {
        if (!l.TemBase) return null;

        List<BarraDePonteDto> barras;
        switch (totalizador)
        {
            case "lucro-liquido":
                barras = BarrasDoLucroLiquido(l);
                break;
            case "resultado-operacional":
                barras = BarrasDoResultadoOperacional(l);
                break;
            default:
                return null;
        }

        // O Lucro Bruto (ou o que abre o resultado) fica sempre à frente; o resto, da maior
        // variação para a menor, e o que passar do limite vira "Demais contas".
        var abertura = barras.Take(1).ToList();
        var contas = barras.Skip(1)
            .Where(b => b.Delta != 0m)
            .OrderByDescending(b => Math.Abs(b.Delta))
            .ToList();

        var espaco = Math.Max(0, maximoDeBarras - abertura.Count);
        if (contas.Count > espaco && espaco > 0)
        {
            var visiveis = contas.Take(espaco - 1).ToList();
            var resto = contas.Skip(espaco - 1).Sum(b => b.Delta);
            visiveis.Add(new BarraDePonteDto(RotuloDoResto, null, resto, null));
            contas = visiveis;
        }

        return new PonteDto(
            totalizador, l.Valor(totalizador, 1), l.Valor(totalizador, 0), [.. abertura, .. contas]);
    }

    private static List<BarraDePonteDto> BarrasDoLucroLiquido(LeituraDaApuracao l)
    {
        var barras = new List<BarraDePonteDto> { Barra(l, l.PorPapel("lucro-bruto")) };
        barras.AddRange(l.Linhas
            .Where(x => !x.Calculada && !x.NaoSoma)
            .Select(x => Barra(l, x)));
        return barras;
    }

    private static List<BarraDePonteDto> BarrasDoResultadoOperacional(LeituraDaApuracao l)
    {
        var abertura = l.PorPapel("subtotal-positivo") ?? l.PorPapel("lucro-bruto");
        var barras = new List<BarraDePonteDto> { Barra(l, abertura) };

        var subTotal = l.PorPapel("sub-total");
        if (subTotal is not null)
        {
            var chaves = subTotal.Composicao
                .Where(p => p.ChaveOrdem is not null)
                .Select(p => p.ChaveOrdem!)
                .ToHashSet(StringComparer.Ordinal);
            barras.AddRange(l.Linhas.Where(x => chaves.Contains(x.ChaveOrdem)).Select(x => Barra(l, x)));
        }

        return barras;
    }

    private static BarraDePonteDto Barra(LeituraDaApuracao l, LinhaDreDto? linha) =>
        linha is null
            ? new BarraDePonteDto("—", null, 0m, null)
            : new BarraDePonteDto(linha.Descricao, linha.ChaveOrdem, l.Soma(linha, 0) - l.Soma(linha, 1), linha.Detalhe);
}
