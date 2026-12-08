using Epoca.Kpi.Api.Application.Features.DashboardDre.Dtos;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre;

/// <summary>
/// Os cartões da Visão Executiva — só o que o DRE já calcula (spec de 07/12/2026). O EBITDA vai
/// como cartão pendente: depende de o negócio dizer quais contas são depreciação, amortização e
/// financeiras, e inventar a lista aqui produziria um número que a 9815 não tem.
/// </summary>
public static class CalculadorDeKpis
{
    public static IReadOnlyList<KpiDto> Calcular(LeituraDaApuracao l)
    {
        var rl = l.Valor("receitas-liquidas", 0);

        KpiDto Cartao(string codigo, string rotulo, string papel, bool comMargem, bool maiorEMelhor = true, bool emModulo = false)
        {
            var atual = l.Valor(papel, 0);
            var basev = l.Valor(papel, 1);
            if (emModulo)
            {
                atual = Math.Abs(atual);
                basev = Math.Abs(basev);
            }

            return new KpiDto(
                codigo, rotulo, maiorEMelhor, Pendente: false, atual,
                comMargem ? Margem(atual, rl) : null,
                l.TemBase ? Variacao(atual, basev) : null);
        }

        return
        [
            Cartao("receita-bruta", "Receita Bruta", "receita-bruta", comMargem: false),
            Cartao("receita-liquida", "Receita Líquida", "receitas-liquidas", comMargem: false),
            Cartao("lucro-bruto", "Lucro Bruto", "lucro-bruto", comMargem: true),
            Cartao("resultado-operacional", "Resultado Operacional", "resultado-operacional", comMargem: true),
            Cartao("lucro-liquido", "Lucro Líquido", "lucro-liquido", comMargem: true),
            Cartao("despesas-operacionais", "Despesas Operacionais", "sub-total", comMargem: true,
                maiorEMelhor: false, emModulo: true),
            new KpiDto("ebitda", "EBITDA", MaiorEMelhor: true, Pendente: true, null, null, null),
        ];
    }

    /// <summary>Valor ÷ Receita Líquida, em pontos. Nulo com receita zero: não existe margem sobre zero.</summary>
    public static decimal? Margem(decimal valor, decimal receitaLiquida) =>
        receitaLiquida == 0m ? null : Math.Round(valor / receitaLiquida * 100m, 2);

    public static VariacaoDto Variacao(decimal atual, decimal basev) =>
        new(basev, atual - basev,
            basev == 0m ? null : Math.Round((atual - basev) / Math.Abs(basev) * 100m, 2));
}
