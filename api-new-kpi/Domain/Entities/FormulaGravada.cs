namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>
/// Uma linha da <c>TAB_GER_FORMULA</c>, a tabela da 9815 onde moram as colunas calculadas de cada usuário. Os textos vêm como
/// estão: quem os interpreta é o <c>ContaDaColuna</c>.
/// </summary>
public sealed record FormulaGravada
{
    /// <summary>O <c>CODROTINA</c> das fórmulas que a 9815 lê.</summary>
    public const int RotinaDa9815 = 9815;

    /// <summary>
    /// O <c>CODROTINA</c> das que só a web entende (contagem dentro de uma conta). Negativo: nunca será o de uma rotina, e a 9815, que
    /// filtra <c>codrotina = 9815</c>, não as enxerga.
    /// </summary>
    public const int RotinaSoDaWeb = -9815;

    public int CodFormula { get; init; }
    public int CodRotina { get; init; }
    public string? Formula { get; init; }
    public string? NomeCampo { get; init; }

    /// <summary><c>S</c> = ativa; qualquer outra coisa, inclusive nulo, é desativada, como na 9815.</summary>
    public string? Ativo { get; init; }
}

/// <summary>O que muda numa fórmula; <c>null</c> deixa a coluna da tabela como está.</summary>
public sealed record MudancaDaFormula(string? NomeCampo, string? Formula, int? CodRotina, string? Ativo);
