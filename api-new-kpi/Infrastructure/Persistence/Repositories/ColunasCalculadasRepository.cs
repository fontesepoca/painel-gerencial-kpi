using Dapper;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence.Context;
using Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

namespace Epoca.Kpi.Api.Infrastructure.Persistence.Repositories;

/// <inheritdoc cref="IColunasCalculadasRepository"/>
public sealed class ColunasCalculadasRepository : IColunasCalculadasRepository
{
    private const int TempoLimiteSegundos = 10;

    private readonly IOracleConnectionFactory _conexoes;

    public ColunasCalculadasRepository(IOracleConnectionFactory conexoes) => _conexoes = conexoes;

    public async Task<IReadOnlyList<FormulaGravada>> ListarAsync(int matricula, CancellationToken cancellationToken)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
        var linhas = await conexao.QueryAsync<FormulaGravada>(new CommandDefinition(
            ColunasCalculadasQueries.Listar, new { matricula }, commandTimeout: TempoLimiteSegundos, cancellationToken: cancellationToken));
        return linhas.ToList();
    }
}
