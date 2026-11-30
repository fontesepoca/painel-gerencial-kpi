namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>
/// Uma linha da <c>TAB_REG_PR_FILIAL</c> (schema EPCTI): a região que o comprador usa numa
/// filial. É o vínculo da rotina em operação, que o simulador passou a seguir em 25/11/2026
/// (spec 2026-11-25-simulador-regiao-pelo-vinculo-do-comprador).
/// </summary>
public class VinculoDeRegiao
{
    /// <summary>Texto, como em todo o Winthor (ver <see cref="Filial"/>).</summary>
    public string CodFilial { get; init; } = string.Empty;

    /// <summary>A região. A consulta já descarta as linhas com região nula.</summary>
    public decimal NumRegiao { get; init; }

    /// <summary><c>PCREGIAO.REGIAO</c>. Nulo quando a região não tem linha na <c>PCREGIAO</c>.</summary>
    public string? NomeRegiao { get; init; }

    /// <summary><c>PCREGIAO.STATUS</c>: <c>A</c> ativa, <c>I</c> inativa. Nulo sem linha na <c>PCREGIAO</c>.</summary>
    public string? StatusRegiao { get; init; }
}
