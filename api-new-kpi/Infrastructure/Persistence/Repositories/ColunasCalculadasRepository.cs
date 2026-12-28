using System.Data;
using Dapper;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence.Context;
using Epoca.Kpi.Api.Infrastructure.Persistence.Queries;
using Oracle.ManagedDataAccess.Client;

namespace Epoca.Kpi.Api.Infrastructure.Persistence.Repositories;

/// <inheritdoc cref="IColunasCalculadasRepository"/>
public sealed class ColunasCalculadasRepository : IColunasCalculadasRepository
{
    private const int TempoLimiteSegundos = 10;

    /// <summary>ORA-00001: chave primária duplicada.</summary>
    private const int ChaveDuplicada = 1;

    private readonly IOracleConnectionFactory _conexoes;

    public ColunasCalculadasRepository(IOracleConnectionFactory conexoes) => _conexoes = conexoes;

    public async Task<IReadOnlyList<FormulaGravada>> ListarAsync(int matricula, CancellationToken cancellationToken)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
        var linhas = await conexao.QueryAsync<FormulaGravada>(new CommandDefinition(
            ColunasCalculadasQueries.Listar, new { matricula }, commandTimeout: TempoLimiteSegundos, cancellationToken: cancellationToken));
        return linhas.ToList();
    }

    public async Task<int> ProximoCodigoAsync(CancellationToken cancellationToken)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
        return await conexao.ExecuteScalarAsync<int>(new CommandDefinition(
            ColunasCalculadasQueries.ProximoCodigo, commandTimeout: TempoLimiteSegundos, cancellationToken: cancellationToken));
    }

    public async Task<bool> InserirAsync(int matricula, FormulaGravada formula, CancellationToken cancellationToken)
    {
        // A ORDEM É A DO SQL.
        var parametros = new DynamicParameters();
        parametros.Add("codigo", formula.CodFormula);
        parametros.Add("matricula", matricula);
        parametros.Add("rotina", formula.CodRotina);
        parametros.Add("formula", formula.Formula, DbType.String);
        parametros.Add("nome", formula.NomeCampo, DbType.String);
        parametros.Add("ativo", formula.Ativo, DbType.String);
        try
        {
            return await ExecutarAsync(ColunasCalculadasQueries.Inserir, parametros, cancellationToken) > 0;
        }
        catch (OracleException erro) when (erro.Number == ChaveDuplicada)
        {
            return false;
        }
    }

    public async Task<bool> AlterarAsync(int matricula, int codigo, MudancaDaFormula mudanca, CancellationToken cancellationToken)
    {
        // A ORDEM É A DO SQL.
        var parametros = new DynamicParameters();
        parametros.Add("nome", mudanca.NomeCampo, DbType.String);
        parametros.Add("formula", mudanca.Formula, DbType.String);
        parametros.Add("rotina", mudanca.CodRotina, DbType.Int32);
        parametros.Add("ativo", mudanca.Ativo, DbType.String);
        parametros.Add("codigo", codigo);
        parametros.Add("matricula", matricula);
        return await ExecutarAsync(ColunasCalculadasQueries.Alterar, parametros, cancellationToken) > 0;
    }

    public async Task<bool> ExcluirAsync(int matricula, int codigo, CancellationToken cancellationToken)
    {
        var parametros = new DynamicParameters();
        parametros.Add("codigo", codigo);
        parametros.Add("matricula", matricula);
        return await ExecutarAsync(ColunasCalculadasQueries.Excluir, parametros, cancellationToken) > 0;
    }

    /// <summary>Sem transação, o ODP.NET confirma o comando sozinho (autocommit).</summary>
    private async Task<int> ExecutarAsync(string sql, DynamicParameters parametros, CancellationToken cancellationToken)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
        return await conexao.ExecuteAsync(new CommandDefinition(
            sql, parametros, commandTimeout: TempoLimiteSegundos, cancellationToken: cancellationToken));
    }
}
