using Epoca.Kpi.Api.Application.Common;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre;

/// <summary>
/// Dashboard do DRE (07/12/2026). Não tem repositório: lê pelo <c>DreGerencialService</c>.
/// Descoberto por reflexão, como os outros módulos.
/// </summary>
public sealed class DashboardDreModule : IModuleInstaller
{
    public string Nome => "DashboardDre";

    public void Instalar(IServiceCollection services, IConfiguration configuration)
    {
        services.AddScoped<DashboardDreService>();
    }
}
