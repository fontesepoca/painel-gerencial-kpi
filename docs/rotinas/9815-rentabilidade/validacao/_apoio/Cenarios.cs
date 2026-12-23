using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;

namespace ApoioDaValidacao;

/// <summary>
/// Os cenários do roteiro (<c>validacao/cenarios.json</c>) e o SQL que a 9815 gerou para cada
/// um (<c>referencia-oficial/&lt;R&gt;/consulta*.sql</c>). Os caminhos são relativos à RAIZ do
/// repositório, de onde os testes rodam.
/// </summary>
public static class Cenarios
{
    public const string Pasta = "docs/rotinas/9815-rentabilidade";

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private static readonly Lazy<IReadOnlyList<string>> Chaves = new(() => [.. Carregar().Keys]);

    /// <summary>Chave do cenário (<c>R01</c>, <c>R36a</c>…) → o pedido como a tela o mandaria.</summary>
    public static Dictionary<string, ApuracaoRentabilidadeDto> Carregar() =>
        JsonSerializer.Deserialize<Dictionary<string, ApuracaoRentabilidadeDto>>(
            File.ReadAllText($"{Pasta}/validacao/cenarios.json"), Json)
        ?? throw new InvalidDataException("cenarios.json vazio.");

    /// <summary>
    /// O arquivo do SQL de um cenário. Segue a regra do <c>rt00</c> para as apurações em série:
    /// na pasta do cenário (<c>R36</c> para <c>R36a</c> e <c>R36b</c>), a ÚLTIMA apuração fica em
    /// <c>consulta.sql</c> e as anteriores em <c>consulta_a.sql</c>, <c>consulta_b.sql</c>…
    /// </summary>
    public static string ArquivoDaConsulta(string chave)
    {
        var pasta = PastaDe(chave);
        var irmas = Chaves.Value.Where(c => PastaDe(c) == pasta).Order(StringComparer.Ordinal).ToList();
        var i = irmas.IndexOf(chave);
        if (i < 0) throw new ArgumentException($"Cenário \"{chave}\" não está no cenarios.json.", nameof(chave));
        var sufixo = i == irmas.Count - 1 ? "" : $"_{"abcdefgh"[i]}";
        return $"{Pasta}/referencia-oficial/{pasta}/consulta{sufixo}.sql";
    }

    /// <summary>O SQL que a 9815 mandou ao Oracle para o cenário.</summary>
    public static string ConsultaEsperada(string chave) => File.ReadAllText(ArquivoDaConsulta(chave));

    /// <summary>
    /// O %Desp que a 9815 escreveu no <c>LB_DE</c> da consulta (<c>PERC_LB - 33.516</c>). Cada
    /// cenário tem o seu: o percentual depende das filiais e do período.
    /// </summary>
    public static decimal PercentualDeDespesas(string consulta)
    {
        var m = Regex.Match(consulta, @"PERC_LB - ([\d.]+)");
        if (!m.Success) throw new InvalidDataException("A consulta não tem o \"PERC_LB - <%Desp>\" do LB_DE.");
        return decimal.Parse(m.Groups[1].Value, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture);
    }

    private static string PastaDe(string chave) => chave.TrimEnd('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h');
}
