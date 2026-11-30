namespace Epoca.Kpi.Api.Domain.Interfaces;

/// <summary>
/// A calculadora da Reforma Tributária da Receita (spec 2026-11-27-simulador-calculadora-rtc,
/// seção 2). Só a nossa API fala com ela (D4); o navegador nunca.
///
/// <para><b>Não lança por falha da calculadora.</b> Fora do ar, lenta ou recusando conexão:
/// devolve <see cref="RespostaDaCalculadora"/> com <c>Status</c> nulo. Quem decide o que isso
/// significa para o pedido é o <c>AliquotasRtcService</c>.</para>
/// </summary>
public interface ICalculadoraRtc
{
    /// <summary>
    /// <c>POST {UrlBase}/calculadora/observabilidade/regime-geral</c> (Teste 6), com o corpo
    /// pronto. O corpo carrega NCM, CST e classe: não vai para o log.
    /// </summary>
    Task<RespostaDaCalculadora> RegimeGeralAsync(string corpoJson, CancellationToken ct);
}

/// <summary>
/// O que voltou da calculadora, sem interpretação. <c>Status</c> nulo = sem resposta (fora do ar,
/// tempo esgotado).
/// </summary>
public record RespostaDaCalculadora(int? Status, string? Corpo);
