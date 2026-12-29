using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// O período comparado, à espera das linhas do principal (ESPECIFICACAO_MUITAS_LINHAS §4.3). Ele é lido inteiro antes, e guardado já no
/// texto que vai para a tela, um terço da memória das células soltas; o principal passa em blocos, e cada linha dele leva as métricas do
/// seu par.
///
/// <para>A chave é o conjunto das colunas de agrupamento — código e nome, como a consulta os devolveu, sem aparar espaços; nulo é igual a
/// nulo. Quem só existe num período tem zero em todas as métricas do outro, como na 9815 (R51).</para>
/// </summary>
public sealed class PeriodoComparado
{
    /// <summary>Dividir por ele tira os zeros do fim: 1 e 1,00 são a mesma chave, e têm de dar o mesmo texto.</summary>
    private const decimal Um = 1.0000000000000000000000000000m;

    /// <summary>A chave não sai da API: um acento ocupa dois bytes, e não os seis do <c>\u00C9</c>.</summary>
    private static readonly JsonSerializerOptions TextoCurto = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    private readonly int _chaves;
    private readonly object?[] _zeros;
    private readonly LinhaPronta _zerosProntos;

    /// <summary>
    /// As métricas de cada linha do comparado, pela chave e na ordem em que chegaram; <c>null</c> = já foram para a tela. As chaves do
    /// principal que não têm par também entram, com <c>null</c>: é assim que uma repetida aparece.
    /// </summary>
    private readonly OrderedDictionary<byte[], byte[]?> _linhas = new(new MesmosBytes());

    /// <param name="colunas">as da consulta: as de agrupamento (<see cref="TipoDeColuna.Texto"/>) primeiro, depois as métricas.</param>
    public PeriodoComparado(IReadOnlyList<Coluna> colunas)
    {
        _chaves = colunas.TakeWhile(c => c.Tipo == TipoDeColuna.Texto).Count();
        _zeros = [.. Enumerable.Repeat((object?)0m, colunas.Count - _chaves)];
        _zerosProntos = LinhaPronta.De(_zeros);
    }

    /// <summary>Guarda uma linha do período comparado.</summary>
    /// <exception cref="InvalidOperationException">a chave se repetiu. O <c>GROUP BY</c> garante que não acontece; se acontecer, juntar daria
    /// uma linha somada ou perdida em silêncio.</exception>
    public void Guardar(object?[] linha)
    {
        if (!_linhas.TryAdd(Chave(linha), LinhaPronta.De(linha[_chaves..]).Json)) throw Repetida("comparado", linha);
    }

    /// <summary>As métricas do comparado para uma linha do principal, ou zeros, se ele não a tem.</summary>
    /// <exception cref="InvalidOperationException">a chave se repetiu no principal.</exception>
    public LinhaPronta ParDe(object?[] linha)
    {
        if (_linhas.TryAdd(Chave(linha), null, out var i)) return _zerosProntos;
        if (_linhas.GetAt(i).Value is not { } metricas) throw Repetida("principal", linha);
        _linhas.SetAt(i, null);
        return new LinhaPronta(metricas);
    }

    /// <summary>Depois do principal inteiro: as linhas que só o comparado tem, na ordem dele, com zero nas métricas do principal.</summary>
    public IEnumerable<(object?[] Linha, LinhaPronta Metricas)> SoDoComparado()
    {
        foreach (var (chave, metricas) in _linhas)
            if (metricas is not null) yield return ([.. Valores(chave), .. _zeros], new LinhaPronta(metricas));
    }

    private byte[] Chave(object?[] linha) =>
        JsonSerializer.SerializeToUtf8Bytes(linha.Take(_chaves).Select(v => v is decimal d ? d / Um : v), TextoCurto);

    private static IEnumerable<object?> Valores(byte[] chave) =>
        JsonSerializer.Deserialize<JsonElement[]>(chave)!.Select(v => v.ValueKind switch
        {
            JsonValueKind.Null => (object?)null,
            JsonValueKind.Number => v.GetDecimal(),
            _ => v.GetString(),
        });

    private InvalidOperationException Repetida(string periodo, object?[] linha) =>
        new($"A chave ({string.Join(" | ", linha.Take(_chaves).Select(v => v ?? "null"))}) se repete no período {periodo}: a junção perderia uma linha.");

    private sealed class MesmosBytes : IEqualityComparer<byte[]>
    {
        public bool Equals(byte[]? a, byte[]? b) => a.AsSpan().SequenceEqual(b);

        public int GetHashCode(byte[] bytes)
        {
            var hash = new HashCode();
            hash.AddBytes(bytes);
            return hash.ToHashCode();
        }
    }
}

/// <summary>Uma linha já no texto do JSON: vai para a tela como está.</summary>
[JsonConverter(typeof(Conversor))]
public readonly record struct LinhaPronta(byte[] Json)
{
    public static LinhaPronta De(object?[] celulas) => new(JsonSerializer.SerializeToUtf8Bytes(celulas));

    public sealed class Conversor : JsonConverter<LinhaPronta>
    {
        public override void Write(Utf8JsonWriter escritor, LinhaPronta linha, JsonSerializerOptions opcoes) =>
            escritor.WriteRawValue(linha.Json, skipInputValidation: true);

        public override LinhaPronta Read(ref Utf8JsonReader leitor, Type tipo, JsonSerializerOptions opcoes) => throw new NotSupportedException();
    }
}
