namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>
/// O município de uma filial, para a calculadora da Receita (D11): <c>PCFILIAL</c> ligada à
/// <c>PCCIDADE</c> por nome da cidade + UF, porque a <c>PCFILIAL</c> não tem código de cidade
/// (sp20, 26/11/2026). Uma filial pode não achar a sua cidade (a 99 não tem cidade nem UF), ou,
/// em tese, achar duas: o serviço só aceita exatamente uma linha.
/// </summary>
public class MunicipioDaFilial
{
    /// <summary>O código IBGE de 7 dígitos, como texto (<c>TO_CHAR</c> no SQL).</summary>
    public string? CodIbge { get; init; }

    public string? Uf { get; init; }
}
