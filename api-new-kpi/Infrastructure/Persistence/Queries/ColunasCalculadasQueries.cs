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

    /// <summary>Sem bind. O código é único na tabela inteira, e não por pessoa.</summary>
    public const string ProximoCodigo = "SELECT NVL(MAX(CODFORMULA), 0) + 1 FROM TAB_GER_FORMULA";

    /// <summary>Binds, nesta ordem: <c>:codigo</c>, <c>:matricula</c>, <c>:rotina</c>, <c>:formula</c>, <c>:nome</c>, <c>:ativo</c>.</summary>
    public const string Inserir = """
        INSERT INTO TAB_GER_FORMULA (CODFORMULA, MATRICULA, CODROTINA, FORMULA, NOME_CAMPO, ATIVO)
        VALUES (:codigo, :matricula, :rotina, :formula, :nome, :ativo)
        """;

    /// <summary>
    /// Binds, nesta ordem: <c>:nome</c>, <c>:formula</c>, <c>:rotina</c>, <c>:ativo</c>, <c>:codigo</c>, <c>:matricula</c>. O que vier
    /// nulo fica como está. A matrícula no <c>WHERE</c> é o que impede mudar a fórmula de outra pessoa.
    /// </summary>
    public static readonly string Alterar = $"""
        UPDATE TAB_GER_FORMULA
           SET NOME_CAMPO = NVL(:nome, NOME_CAMPO),
               FORMULA    = NVL(:formula, FORMULA),
               CODROTINA  = NVL(:rotina, CODROTINA),
               ATIVO      = NVL(:ativo, ATIVO)
         WHERE CODFORMULA = :codigo
           AND MATRICULA  = :matricula
           AND CODROTINA IN {Rotinas}
        """;

    /// <summary>Binds, nesta ordem: <c>:codigo</c>, <c>:matricula</c>.</summary>
    public static readonly string Excluir = $"""
        DELETE FROM TAB_GER_FORMULA
         WHERE CODFORMULA = :codigo
           AND MATRICULA  = :matricula
           AND CODROTINA IN {Rotinas}
        """;
}
