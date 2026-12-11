using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Configurations;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence.Repositories;
using Epoca.Kpi.Api.Infrastructure.Services;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;

namespace Epoca.Kpi.Api.Application.Features.SimuladorPreco;

/// <summary>
/// Módulo do simulador de preço — tela nova, sem rotina correspondente no Winthor. A permissão
/// é a do DRE (9815, decisão D4). Descoberto por reflexão; o <c>Program.cs</c> não é tocado.
/// Spec: <c>docs/superpowers/specs/2026-11-18-simulador-de-preco-design.md</c>.
/// </summary>
public sealed class SimuladorPrecoModule : IModuleInstaller
{
    public string Nome => "SimuladorPreco";

    public void Instalar(IServiceCollection services, IConfiguration configuration)
    {
        services.AddScoped<ISimuladorPrecoRepository, SimuladorPrecoRepository>();
        services.AddScoped<SimuladorPrecoService>();

        // O pré-pedido da pré-compra (spec 2026-12-11-simulador-gravar-pre-pedido).
        services.AddScoped<IPrePedidoRepository, PrePedidoRepository>();
        services.AddScoped<PrePedidoService>();

        // Alíquotas da Reforma Tributária (spec 2026-11-27-simulador-calculadora-rtc). O cache
        // não tem limite de tamanho: o serviço grava sem Size, com prazo de 6 horas.
        services.AddMemoryCache();
        services.TryAddSingleton(TimeProvider.System);

        services.Configure<CalculadoraRtcOptions>(configuration.GetSection(CalculadoraRtcOptions.Secao));
        services.AddHttpClient<ICalculadoraRtc, CalculadoraRtcHttp>((sp, http) =>
        {
            var opcoes = sp.GetRequiredService<IOptions<CalculadoraRtcOptions>>().Value;
            // Malformada vira nula (nunca exceção): "sem resposta", e um aviso no log.
            http.BaseAddress = CalculadoraRtcHttp.Normalizar(opcoes.UrlBase);
            if (http.BaseAddress is null && !string.IsNullOrWhiteSpace(opcoes.UrlBase))
            {
                CalculadoraRtcHttp.AvisarUrlBaseInvalida(
                    sp.GetRequiredService<ILoggerFactory>().CreateLogger<CalculadoraRtcHttp>());
            }
            http.Timeout = TimeSpan.FromSeconds(opcoes.TimeoutSegundos > 0 ? opcoes.TimeoutSegundos : 10);
        });
        services.AddScoped<AliquotasRtcService>();
    }
}
