namespace Epoca.Kpi.Api.Configurations;

/// <summary>
/// Onde fica a calculadora da Reforma Tributária da Receita, lida da seção
/// <c>CalculadoraRtc</c> do appsettings (fora de <c>Bases</c>: a calculadora é uma só para as
/// duas bases). Spec 2026-11-27-simulador-calculadora-rtc, seção 2.
/// </summary>
public sealed class CalculadoraRtcOptions
{
    public const string Secao = "CalculadoraRtc";

    /// <summary>A URL base da calculadora, sem a rota (ex.: <c>https://.../api</c>).</summary>
    public string UrlBase { get; set; } = "";

    /// <summary>Quanto esperar a calculadora antes de tratá-la como fora do ar.</summary>
    public int TimeoutSegundos { get; set; } = 10;
}
