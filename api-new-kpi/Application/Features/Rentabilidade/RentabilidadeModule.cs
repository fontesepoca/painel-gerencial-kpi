using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence.Repositories;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// Módulo da Rentabilidade (rotina 9815, sub-aba 2.3). Descoberto por reflexão no boot.
/// </summary>
public sealed class RentabilidadeModule : IModuleInstaller
{
    public string Nome => "Rentabilidade";

    public void Instalar(IServiceCollection services, IConfiguration configuration)
    {
        // O relógio do "hoje" de Brasília (pcest ou pchistest) e do aguarde. TryAdd: se outro módulo já o registrou, é o mesmo.
        services.TryAddSingleton(TimeProvider.System);

        // Lida uma vez no boot, como a seção Oracle: mudar exige reiniciar.
        var opcoes = configuration.GetSection(OpcoesDaRentabilidade.Secao).Get<OpcoesDaRentabilidade>() ?? new OpcoesDaRentabilidade();
        opcoes.Validar();
        services.AddSingleton(opcoes);

        services.AddScoped<IRentabilidadeRepository, RentabilidadeRepository>();
        services.AddScoped<RentabilidadeService>();
        services.AddScoped<IColunasCalculadasRepository, ColunasCalculadasRepository>();
        services.AddScoped<ColunasCalculadasService>();
    }
}
