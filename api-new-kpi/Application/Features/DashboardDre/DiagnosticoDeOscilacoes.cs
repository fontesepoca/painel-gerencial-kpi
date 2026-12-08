using Epoca.Kpi.Api.Application.Features.DashboardDre.Dtos;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre;

/// <summary>
/// As maiores oscilações entre o período atual e a base (spec de 07/12/2026).
///
/// <para><b>Entra quem passa nos dois pisos</b> — variação em R$ e em %. Conta com base zero é
/// <c>Nova</c> e passa só pelo piso em R$: não existe percentual sobre zero. <b>Recorrente</b> é
/// a conta com valor em pelo menos metade dos meses do período base; sem meses na base, pontual.
/// Nada é excluído de soma nenhuma: é só o destaque que o analista investiga.</para>
/// </summary>
public static class DiagnosticoDeOscilacoes
{
    public const decimal PisoAbsolutoPadrao = 10000m;
    public const decimal PisoPercentualPadrao = 10m;
    public const int LimitePadrao = 50;

    public static IReadOnlyList<OscilacaoDto> Calcular(
        LeituraDaApuracao l, decimal pisoAbsoluto, decimal pisoPercentual, int limite)
    {
        if (!l.TemBase) return [];

        var mesesDaBase = l.Periodos(1).Select(p => p.MesAno).ToList();
        var minimoParaSerRecorrente = (int)Math.Ceiling(mesesDaBase.Count / 2.0);

        var resultado = new List<OscilacaoDto>();

        foreach (var x in l.Linhas.Where(x => !x.Calculada))
        {
            var atual = l.Soma(x, 0);
            var basev = l.Soma(x, 1);
            var delta = atual - basev;

            if (Math.Abs(delta) < pisoAbsoluto) continue;

            var nova = basev == 0m;
            decimal? percentual = nova ? null : Math.Round(delta / Math.Abs(basev) * 100m, 2);

            if (!nova && Math.Abs(percentual!.Value) < pisoPercentual) continue;

            var mesesComValor = x.Valores.Count(v => mesesDaBase.Contains(v.MesAno) && v.Valor != 0m);
            var recorrente = mesesDaBase.Count > 0 && mesesComValor >= minimoParaSerRecorrente;

            resultado.Add(new OscilacaoDto(
                x.ChaveOrdem, x.Descricao, atual, basev, delta, percentual, nova, recorrente, x.Detalhe));
        }

        return resultado
            .OrderByDescending(o => Math.Abs(o.Delta))
            .Take(limite)
            .ToList();
    }
}
