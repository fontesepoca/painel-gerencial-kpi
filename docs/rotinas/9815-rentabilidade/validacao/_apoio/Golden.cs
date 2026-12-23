using System.Text.RegularExpressions;

namespace ApoioDaValidacao;

/// <summary>
/// O comparador dos golden tests: o SQL que a web monta contra o que a 9815 mandou ao Oracle
/// (o <c>consulta.sql</c> extraído do monitor).
///
/// <para>Normaliza os dois lados — espaço em branco colapsado e comparação sem diferença de
/// caixa — porque o Delphi indenta e capitaliza sem critério (<c>Tributacao</c> e
/// <c>TRIBUTACAO</c> no mesmo SQL), e nenhuma das duas coisas muda o que o Oracle executa.
/// Qualquer outra diferença, até uma vírgula, reprova.</para>
/// </summary>
public static class Golden
{
    private static string Normalizar(string s) => Regex.Replace(s, @"\s+", " ").Trim();

    /// <summary>Na primeira diferença, o relato mostra ±80 caracteres de cada lado.</summary>
    public static (bool Igual, string Relato) Comparar(string esperado, string obtido)
    {
        var a = Normalizar(esperado);
        var b = Normalizar(obtido);
        if (string.Equals(a, b, StringComparison.OrdinalIgnoreCase)) return (true, "");

        var i = 0;
        while (i < a.Length && i < b.Length && char.ToLowerInvariant(a[i]) == char.ToLowerInvariant(b[i])) i++;
        string Janela(string s) => s.Substring(Math.Max(0, i - 80), Math.Min(160, s.Length - Math.Max(0, i - 80)));
        return (false, $"difere na posição {i}\n    monitor: …{Janela(a)}…\n    web:     …{Janela(b)}…");
    }
}
