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
}
