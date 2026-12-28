using Epoca.Kpi.Api.Domain.Entities;

namespace Epoca.Kpi.Api.Domain.Interfaces;

/// <summary>
/// As colunas calculadas na <c>TAB_GER_FORMULA</c>, na base da sessão. A tabela é da 9815, que continua lendo e gravando nela; todo
/// método recebe a matrícula, e nenhum toca em fórmula de outra pessoa nem de outra rotina.
/// </summary>
public interface IColunasCalculadasRepository
{
    /// <summary>As fórmulas da pessoa, ativas ou não, na ordem do código.</summary>
    Task<IReadOnlyList<FormulaGravada>> ListarAsync(int matricula, CancellationToken cancellationToken);

    /// <summary>O próximo código livre da tabela inteira: <c>max + 1</c>, como a 9815.</summary>
    Task<int> ProximoCodigoAsync(CancellationToken cancellationToken);

    /// <summary>Grava a linha. <c>false</c>: outra pessoa gravou este código antes (<c>PK_TAB_GER_FORMULA</c>), e é preciso outro.</summary>
    Task<bool> InserirAsync(int matricula, FormulaGravada formula, CancellationToken cancellationToken);

    /// <summary>Muda só o que vier preenchido. <c>false</c>: a pessoa não tem essa fórmula (mais).</summary>
    Task<bool> AlterarAsync(int matricula, int codigo, MudancaDaFormula mudanca, CancellationToken cancellationToken);

    /// <summary><c>false</c>: a pessoa não tem essa fórmula (mais).</summary>
    Task<bool> ExcluirAsync(int matricula, int codigo, CancellationToken cancellationToken);
}
