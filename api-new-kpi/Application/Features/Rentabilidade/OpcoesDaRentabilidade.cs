namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// Seção <c>Rentabilidade</c> do appsettings: os ganhos de tempo que não mudam número. Os padrões não ligam nada. As medições
/// estão em <c>docs/rotinas/9815-rentabilidade/TEMPO_DE_RESPOSTA.md</c>, "Onde vai o tempo"; como ligar e reverter, em
/// <c>docs/plataforma/PARALELISMO.md</c>.
/// </summary>
public sealed class OpcoesDaRentabilidade
{
    public const string Secao = "Rentabilidade";

    /// <summary>O %Desp roda ao mesmo tempo que a consulta principal, e o %LB−%DE é calculado na API.</summary>
    public bool PercentualEmParalelo { get; set; } = false;

    /// <summary>
    /// A partir de quantos meses-calendário o faturamento leva o hint <c>PARALLEL</c>; <c>0</c> desliga. O grau é o da seção
    /// <c>Oracle</c> (<see cref="Infrastructure.Persistence.OpcoesDeParalelismo.HintPara"/>). O limiar é próprio porque num mês,
    /// com o banco quente, o hint atrasa a consulta.
    /// </summary>
    public int MesesParaParalelizar { get; set; } = 0;
}
