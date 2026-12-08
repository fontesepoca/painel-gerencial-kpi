using Epoca.Kpi.Api.Application.Common;

namespace Epoca.Kpi.Api.Application.Features.DashboardDre;

/// <summary>
/// Dashboard do DRE (07/12/2026). Lê pelo <c>DreGerencialService</c>; o repositório do DRE só
/// entra para as contas do Ponto de Equilíbrio (08/12/2026). Descoberto por reflexão.
/// </summary>
public sealed class DashboardDreModule : IModuleInstaller
{
    public string Nome => "DashboardDre";

    public void Instalar(IServiceCollection services, IConfiguration configuration)
    {
        services.AddScoped<DashboardDreService>();
    }
}
