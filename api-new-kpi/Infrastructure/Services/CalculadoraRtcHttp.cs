using System.Text;
using Epoca.Kpi.Api.Domain.Interfaces;

namespace Epoca.Kpi.Api.Infrastructure.Services;

/// <summary>
/// O <see cref="ICalculadoraRtc"/> de verdade: um <c>POST</c> à calculadora da Receita. Spec
/// 2026-11-27-simulador-calculadora-rtc, seção 2.
///
/// <para><b>Qualquer resposta HTTP vira <see cref="RespostaDaCalculadora"/></b> — 2xx, 4xx ou
/// 5xx —; quem decide o que o status significa é o serviço. Só a falta de resposta (rede fora,
/// recusa de conexão, tempo esgotado) vira <c>Status</c> nulo. O cancelamento do pedido de
/// quem chamou NÃO é falha da calculadora e segue como exceção.</para>
///
/// <para><b>O corpo não vai para o log</b>: carrega NCM, CST e classe.</para>
/// </summary>
public sealed class CalculadoraRtcHttp : ICalculadoraRtc
{
    private const string Rota = "calculadora/observabilidade/regime-geral";

    private readonly HttpClient _http;

    public CalculadoraRtcHttp(HttpClient http)
    {
        _http = http;
    }

    public async Task<RespostaDaCalculadora> RegimeGeralAsync(string corpoJson, CancellationToken ct)
    {
        // Sem UrlBase configurada não há para onde ir: é "sem resposta", não um erro 500.
        if (_http.BaseAddress is null) return new RespostaDaCalculadora(null, null);

        try
        {
            // Rota relativa à UrlBase, que pode ou não terminar em "/": o BaseAddress é
            // normalizado no registro (ver CalculadoraRtcHttp.Normalizar), e aqui não há "/" à frente.
            using var conteudo = new StringContent(corpoJson, Encoding.UTF8, "application/json");
            using var resposta = await _http.PostAsync(Rota, conteudo, ct);
            var corpo = await resposta.Content.ReadAsStringAsync(ct);
            return new RespostaDaCalculadora((int)resposta.StatusCode, corpo);
        }
        catch (HttpRequestException)
        {
            return new RespostaDaCalculadora(null, null);
        }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        {
            // Tempo esgotado do HttpClient: o pedido de quem chamou continua vivo.
            return new RespostaDaCalculadora(null, null);
        }
    }

    /// <summary>
    /// A UrlBase com uma barra no fim, para o <see cref="Uri"/> relativo somar a rota em vez de
    /// trocar o último trecho do caminho (<c>.../api</c> + <c>x</c> daria <c>.../x</c>).
    ///
    /// <para><b>Nunca lança.</b> Vazia ou malformada (<c>errada</c>, <c>10.122.65.45:8080/api</c>
    /// sem o <c>http://</c>, outro esquema que não http/https) volta nula, e o
    /// <see cref="RegimeGeralAsync"/> responde "sem resposta". Um erro de digitação no appsettings
    /// não pode derrubar a injeção de dependência do <c>SimuladorPrecoController</c> inteiro.</para>
    /// </summary>
    public static Uri? Normalizar(string? urlBase)
    {
        if (string.IsNullOrWhiteSpace(urlBase)) return null;
        if (!Uri.TryCreate(urlBase.Trim().TrimEnd('/') + "/", UriKind.Absolute, out var uri)) return null;
        return uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps ? uri : null;
    }

    private static int _urlBaseInvalidaAvisada;

    /// <summary>
    /// Avisa no log, UMA vez por processo, que a UrlBase está malformada (o configure do
    /// <c>HttpClient</c> roda a cada cliente criado). Sem o valor: só a seção a corrigir.
    /// </summary>
    public static void AvisarUrlBaseInvalida(ILogger logger)
    {
        if (Interlocked.Exchange(ref _urlBaseInvalidaAvisada, 1) == 1) return;
        logger.LogWarning(
            "CalculadoraRtc:UrlBase malformada (precisa ser uma URL absoluta http/https); a calculadora fica sem resposta até corrigir.");
    }
}
