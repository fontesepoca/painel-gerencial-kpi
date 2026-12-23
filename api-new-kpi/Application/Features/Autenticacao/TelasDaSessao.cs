using Epoca.Kpi.Api.Domain.Entities;

namespace Epoca.Kpi.Api.Application.Features.Autenticacao;

/// <summary>
/// As telas que a pessoa abre. Todas exigem a 9815 no PCCONTRO e ao menos uma filial no PCLIB.
/// DRE: guia 4-DRE (controle 3). Rentabilidade: aba 2-Vendas (controle 2) E sub-aba
/// 2.3-Rentabilidade (controle 19) — UBase.pas:26391-26394.
/// </summary>
public static class TelasDaSessao
{
    public static IReadOnlyList<string> De(CredenciaisWinthor credenciais, IReadOnlyList<string> filiais)
    {
        if (!credenciais.PodeAbrirRotina || filiais.Count == 0) return [];
        var telas = new List<string>();
        if (credenciais.PodeVerDre) telas.Add(RotinasDoWinthor.DreGerencial);
        if (credenciais.PodeVerRentabilidade) telas.Add(RotinasDoWinthor.Rentabilidade);
        return telas;
    }
}
