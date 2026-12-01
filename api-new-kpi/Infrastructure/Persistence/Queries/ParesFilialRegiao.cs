using Epoca.Kpi.Api.Domain.Entities;

namespace Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

/// <summary>
/// O texto dos binds de VÁRIAS FILIAIS do simulador (spec 2026-12-01-simulador-varias-filiais, F4):
/// <c>:pares</c> = <c>",7:90,27:12,"</c> (filial:região) e <c>:filiais</c> = <c>",7,27,"</c>. O SQL
/// testa com <c>INSTR</c>, por isso a vírgula no começo e no fim: <c>",7:"</c> não casa com
/// <c>",17:"</c>. Medido na sp26 (Gabriel, 01/12/2026). Teste: sp27, seção A.
/// </summary>
public static class ParesFilialRegiao
{
    /// <summary><c>",7:90,27:12,"</c>, na ordem da filial como número.</summary>
    public static string Pares(IReadOnlyList<FilialRegiao> pares) =>
        Montar(pares, p => $"{p.CodFilial.Trim()}:{p.NumRegiao}");

    /// <summary><c>",7,27,"</c>, na mesma ordem.</summary>
    public static string Filiais(IReadOnlyList<FilialRegiao> pares) =>
        Montar(pares, p => p.CodFilial.Trim());

    private static string Montar(IReadOnlyList<FilialRegiao> pares, Func<FilialRegiao, string> item)
    {
        // O serviço recusa a lista vazia antes ("Escolha ao menos uma filial."); aqui ela é bug.
        if (pares.Count == 0)
        {
            throw new ArgumentException("Ao menos uma filial.", nameof(pares));
        }

        var ordenados = pares
            .OrderBy(p => int.TryParse(p.CodFilial.Trim(), out var n) ? n : int.MaxValue)
            .ThenBy(p => p.CodFilial.Trim(), StringComparer.Ordinal)
            .Select(item);
        return "," + string.Join(",", ordenados) + ",";
    }
}
