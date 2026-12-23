namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// As linhas dos dois períodos do comparativo, uma ao lado da outra (ESPECIFICACAO_COMPARATIVO §4.3). A chave é o conjunto das colunas
/// de agrupamento — código e nome, como a consulta as devolveu, sem aparar espaços; nulo é igual a nulo. Quem só existe num período
/// tem zero em todas as métricas do outro, como na 9815 (R51).
/// </summary>
public static class JuncaoDosPeriodos
{
    /// <summary>As linhas do principal, com as que só o comparado tem no fim; e, na mesma ordem, as métricas do comparado.</summary>
    public sealed record Resultado(IReadOnlyList<object?[]> Principal, IReadOnlyList<object?[]> Comparado);

    /// <param name="colunas">as da consulta: as de agrupamento (<see cref="TipoDeColuna.Texto"/>) primeiro, depois as métricas.</param>
    /// <param name="limite">quantas linhas a junção pode ter (<see cref="OpcoesDaRentabilidade.LimiteDeLinhas"/>); <c>0</c> = sem limite.</param>
    /// <exception cref="LimiteDeLinhasException">a junção passou do limite.</exception>
    /// <exception cref="InvalidOperationException">a chave se repetiu dentro de um período. O <c>GROUP BY</c> garante que não acontece; se
    /// acontecer, juntar daria uma linha somada ou perdida em silêncio.</exception>
    public static Resultado Juntar(
        IReadOnlyList<Coluna> colunas, IReadOnlyList<object?[]> principal, IReadOnlyList<object?[]> comparado, int limite)
    {
        var chaves = colunas.TakeWhile(c => c.Tipo == TipoDeColuna.Texto).Count();
        var metricas = colunas.Count - chaves;
        var igualdade = new MesmaChave(chaves);

        var doComparado = new Dictionary<object?[], object?[]>(comparado.Count, igualdade);
        foreach (var linha in comparado)
            if (!doComparado.TryAdd(linha, linha)) throw Repetida("comparado", linha, chaves);

        List<object?[]> linhas = new(principal.Count), lado = new(principal.Count);
        var vistas = new HashSet<object?[]>(principal.Count, igualdade);
        foreach (var linha in principal)
        {
            if (!vistas.Add(linha)) throw Repetida("principal", linha, chaves);
            linhas.Add(linha);
            lado.Add(doComparado.TryGetValue(linha, out var par) ? par[chaves..] : Zeros(metricas));
        }
        foreach (var linha in comparado)
        {
            if (vistas.Contains(linha)) continue;
            linhas.Add([.. linha[..chaves], .. Zeros(metricas)]);
            lado.Add(linha[chaves..]);
        }

        if (limite > 0 && linhas.Count > limite) throw new LimiteDeLinhasException(limite);
        return new Resultado(linhas, lado);
    }

    private static object?[] Zeros(int quantos)
    {
        var zeros = new object?[quantos];
        Array.Fill(zeros, 0m);
        return zeros;
    }

    private static InvalidOperationException Repetida(string periodo, object?[] linha, int chaves) =>
        new($"A chave ({string.Join(" | ", linha.Take(chaves).Select(v => v ?? "null"))}) se repete no período {periodo}: a junção perderia uma linha.");

    /// <summary>Compara só as colunas de agrupamento da linha.</summary>
    private sealed class MesmaChave(int chaves) : IEqualityComparer<object?[]>
    {
        public bool Equals(object?[]? a, object?[]? b)
        {
            if (a is null || b is null) return ReferenceEquals(a, b);
            for (var i = 0; i < chaves; i++)
                if (!object.Equals(a[i], b[i])) return false;
            return true;
        }

        public int GetHashCode(object?[] linha)
        {
            var hash = new HashCode();
            for (var i = 0; i < chaves; i++) hash.Add(linha[i]);
            return hash.ToHashCode();
        }
    }
}
