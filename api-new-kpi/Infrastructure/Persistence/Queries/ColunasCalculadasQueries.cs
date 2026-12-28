using Epoca.Kpi.Api.Domain.Entities;

namespace Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

/// <summary>
/// A <c>TAB_GER_FORMULA</c> (do <c>EPCTI</c>, não é tabela do Winthor), com bind posicional: a ordem dos <c>Add</c> no repositório é a
/// dos marcadores. A rotina entra como literal porque é constante do código.
/// </summary>
public static class ColunasCalculadasQueries
{
    private static readonly string Rotinas = $"({FormulaGravada.RotinaDa9815}, {FormulaGravada.RotinaSoDaWeb})";

    /// <summary>Bind: <c>:matricula</c>.</summary>
    public static readonly string Listar = $"""
        SELECT CODFORMULA AS CodFormula, CODROTINA AS CodRotina, FORMULA AS Formula, NOME_CAMPO AS NomeCampo, ATIVO AS Ativo
          FROM TAB_GER_FORMULA
         WHERE MATRICULA = :matricula
           AND CODROTINA IN {Rotinas}
         ORDER BY CODFORMULA
        """;
}
