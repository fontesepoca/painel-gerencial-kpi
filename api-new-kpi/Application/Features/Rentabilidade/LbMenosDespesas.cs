namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// O %LB−%DE calculado na API, para quando o %Desp roda ao mesmo tempo que a consulta principal e não pode entrar no SQL como
/// literal (<see cref="BlocosDaRentabilidade.LbMenosDespesas"/>).
/// </summary>
public static class LbMenosDespesas
{
    /// <summary>A conta da 9815 (UBase.pas:15874-15877) fora do SQL: RL ≤ 0 → 0; senão PERC_LB − %Desp,
    /// com o %Desp arredondado como a 9815 o escreve no literal.</summary>
    public static decimal Calcular(decimal receitaLiquida, decimal percLb, decimal percentualDespesas) =>
        receitaLiquida <= 0 ? 0m : percLb - Arredondar(percentualDespesas);

    /// <summary>O %Desp com as três casas do literal (<c>"0.000"</c>, meio para cima): é também o que a tela mostra.</summary>
    public static decimal Arredondar(decimal percentualDespesas) => Math.Round(percentualDespesas, 3, MidpointRounding.AwayFromZero);
}
