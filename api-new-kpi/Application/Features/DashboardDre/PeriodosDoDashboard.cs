using Epoca.Kpi.Api.Application.Common;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre;

/// <summary>
/// O período base de uma comparação do dashboard (07/12/2026).
///
/// <para><b>Meses inteiros andam em meses</b>: julho compara com junho, o trimestre com o
/// trimestre anterior — e não com "30 dias antes", que cairia no meio de um mês. <b>Intervalo
/// quebrado anda em dias</b>: a mesma duração, imediatamente antes. O ano anterior repete o
/// intervalo um ano antes; quando o fim é fim de mês, continua sendo fim de mês (fev/2025 compara
/// com fev/2024 inteiro, 29 dias).</para>
/// </summary>
public static class PeriodosDoDashboard
{
    public const string Anterior = "anterior";
    public const string AnoAnterior = "ano-anterior";
    public const string Personalizado = "personalizado";

    /// <summary>
    /// O período base de um pedido (08/12/2026). <b>As datas explícitas vencem</b>: a pessoa
    /// escolhe a base na tela, livre do período principal, e o front manda as datas que MOSTROU
    /// — recalcular aqui poderia apurar outra base que não a da tela. Sem datas, vale a regra de
    /// <see cref="Base"/> pela comparação, que é o contrato de antes.
    /// </summary>
    public static Result<(DateOnly Inicio, DateOnly Fim)> Resolver(
        DateOnly inicio, DateOnly fim, string comparacao, DateOnly? baseInicio, DateOnly? baseFim)
    {
        if (baseInicio is { } bi && baseFim is { } bf)
        {
            return bi > bf
                ? Result<(DateOnly, DateOnly)>.Invalido("O início do período base é depois do fim.")
                : Result<(DateOnly, DateOnly)>.Ok((bi, bf));
        }

        if (baseInicio is not null || baseFim is not null)
            return Result<(DateOnly, DateOnly)>.Invalido("Informe o início e o fim do período base.");

        if (string.Equals(comparacao, Personalizado, StringComparison.OrdinalIgnoreCase))
            return Result<(DateOnly, DateOnly)>.Invalido("Escolha as datas do período base.");

        return Base(inicio, fim, comparacao) is { } regra
            ? Result<(DateOnly, DateOnly)>.Ok(regra)
            : Result<(DateOnly, DateOnly)>.Invalido(
                $"Comparação '{comparacao}' não existe. Valores aceitos: {Anterior}, {AnoAnterior}, {Personalizado}.");
    }

    public static (DateOnly Inicio, DateOnly Fim)? Base(DateOnly inicio, DateOnly fim, string comparacao)
    {
        var inteiros = MesesInteiros(inicio, fim);

        if (string.Equals(comparacao, Anterior, StringComparison.OrdinalIgnoreCase))
        {
            if (inteiros)
            {
                var n = (fim.Year - inicio.Year) * 12 + fim.Month - inicio.Month + 1;
                return (inicio.AddMonths(-n), UltimoDia(fim.AddMonths(-n)));
            }

            var dias = fim.DayNumber - inicio.DayNumber + 1;
            var fimBase = inicio.AddDays(-1);
            return (fimBase.AddDays(-(dias - 1)), fimBase);
        }

        if (string.Equals(comparacao, AnoAnterior, StringComparison.OrdinalIgnoreCase))
        {
            var fimAno = fim.AddYears(-1);
            return (inicio.AddYears(-1), inteiros ? UltimoDia(fimAno) : fimAno);
        }

        return null;
    }

    private static bool MesesInteiros(DateOnly inicio, DateOnly fim) =>
        inicio.Day == 1 && fim == UltimoDia(fim);

    private static DateOnly UltimoDia(DateOnly d) =>
        new(d.Year, d.Month, DateTime.DaysInMonth(d.Year, d.Month));
}
