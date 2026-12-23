namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// Seção <c>Rentabilidade</c> do appsettings: os ganhos de tempo que não mudam número, que nos padrões ficam desligados, e o limite
/// de linhas, que nos padrões vale. As medições estão em <c>docs/rotinas/9815-rentabilidade/TEMPO_DE_RESPOSTA.md</c>, "Onde vai o
/// tempo"; como ligar e reverter os ganhos, em <c>docs/plataforma/PARALELISMO.md</c>.
/// </summary>
public sealed class OpcoesDaRentabilidade
{
    public const string Secao = "Rentabilidade";

    /// <summary>O %Desp roda ao mesmo tempo que a consulta principal, e o %LB−%DE é calculado na API.</summary>
    public bool PercentualEmParalelo { get; set; } = false;

    /// <summary>
    /// No comparativo, as consultas dos dois períodos rodam juntas; desligado, primeiro a do principal e depois a do comparado. Com o
    /// <see cref="PercentualEmParalelo"/> são até quatro conexões por apuração. Só se liga depois de medido (<c>rt24</c>).
    /// </summary>
    public bool PeriodosEmParalelo { get; set; } = false;

    /// <summary>
    /// A partir de quantos meses-calendário o faturamento leva o hint <c>PARALLEL</c>, preso às tabelas dele; <c>0</c> desliga. O
    /// grau é o da seção <c>Oracle</c> (<see cref="Infrastructure.Persistence.OpcoesDeParalelismo"/>). O limiar é próprio porque
    /// num mês o hint não compensa.
    /// </summary>
    public int MesesParaParalelizar { get; set; } = 0;

    /// <summary>
    /// Quantas linhas uma apuração pode ter; <c>0</c> desliga. O resultado inteiro fica na memória da API, que é a mesma da DRE, e
    /// agrupar por NF ou pedido em período longo dá centenas de milhares de linhas. Passou do limite, a leitura para e a tela diz o que
    /// fazer: nunca sai resultado cortado.
    /// </summary>
    public int LimiteDeLinhas { get; set; } = 100_000;

    /// <summary>Falha no boot se a configuração não presta, como a do token (<see cref="Autenticacao.OpcoesDeToken.Validar"/>).</summary>
    public void Validar()
    {
        if (LimiteDeLinhas < 0)
            throw new InvalidOperationException(
                $"Rentabilidade:LimiteDeLinhas está {LimiteDeLinhas}. Use 0 para desligar o limite, ou um número positivo de linhas " +
                "(no appsettings ou na variável de ambiente Rentabilidade__LimiteDeLinhas).");
    }
}
