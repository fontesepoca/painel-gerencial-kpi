using System.Data;
using Dapper;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence.Context;
using Epoca.Kpi.Api.Infrastructure.Persistence.Queries;
using Oracle.ManagedDataAccess.Client;

namespace Epoca.Kpi.Api.Infrastructure.Persistence.Repositories;

/// <summary>
/// O pré-pedido da pré-compra. Binds posicionais: a ordem do <c>DynamicParameters</c> é a dos
/// placeholders no SQL.
/// </summary>
public sealed class PrePedidoRepository : IPrePedidoRepository
{
    private const int TempoLimiteSegundos = 15;

    /// <summary>ORA-00001: chave primária duplicada — outra pessoa pegou o mesmo número.</summary>
    private const int ChaveDuplicada = 1;

    /// <summary>Quantas vezes numerar de novo depois de um ORA-00001 (spec 7.2).</summary>
    private const int MaxTentativas = 3;

    private readonly IOracleConnectionFactory _conexoes;
    private readonly ILogger<PrePedidoRepository> _logger;

    public PrePedidoRepository(IOracleConnectionFactory conexoes, ILogger<PrePedidoRepository> logger)
    {
        _conexoes = conexoes;
        _logger = logger;
    }

    public async Task<IReadOnlyList<PlanoDePagamento>> PlanosDePagamentoAsync(CancellationToken cancellationToken = default)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        var linhas = await conexao.QueryAsync<PlanoDePagamento>(new CommandDefinition(
            PrePedidoQueries.PlanosDePagamento,
            commandTimeout: TempoLimiteSegundos,
            cancellationToken: cancellationToken));

        return linhas.ToList();
    }

    public async Task<(bool Existe, int? CodParcela)> PlanoDoFornecedorAsync(
        int codFornec,
        CancellationToken cancellationToken = default)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        var parametros = new DynamicParameters();
        parametros.Add("pFornec", codFornec);

        // Uma lista, e não QueryFirstOrDefault<int?>: "sem linha" (o fornecedor não existe) e
        // "linha com nulo" (sem plano) são casos diferentes.
        var linhas = (await conexao.QueryAsync<int?>(new CommandDefinition(
            PrePedidoQueries.PlanoDoFornecedor,
            parametros,
            commandTimeout: TempoLimiteSegundos,
            cancellationToken: cancellationToken))).ToList();

        return linhas.Count == 0 ? (false, null) : (true, linhas[0]);
    }

    public async Task<bool> PlanoExisteAsync(int codPlPag, CancellationToken cancellationToken = default)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        var parametros = new DynamicParameters();
        parametros.Add("pPlPag", codPlPag);

        return await conexao.ExecuteScalarAsync<int>(new CommandDefinition(
            PrePedidoQueries.PlanoExiste,
            parametros,
            commandTimeout: TempoLimiteSegundos,
            cancellationToken: cancellationToken)) > 0;
    }

    public async Task<IReadOnlyList<ContaDoItemPrePedido?>> ContasAsync(
        IReadOnlyList<(int CodProd, string CodFilial, decimal? NetDigitado, decimal PercIpi)> itens,
        CancellationToken cancellationToken = default)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
        var contas = new List<ContaDoItemPrePedido?>(itens.Count);

        // Um SELECT por item, na mesma conexão: o maior pré-pedido da 9815 tem 556 itens (sp44).
        foreach (var item in itens)
        {
            // A ordem é a dos placeholders: :pNet, :pIpi, :pProd, :pFilial.
            var parametros = new DynamicParameters();
            parametros.Add("pNet", item.NetDigitado, DbType.Decimal);
            parametros.Add("pIpi", item.PercIpi, DbType.Decimal);
            parametros.Add("pProd", item.CodProd);
            parametros.Add("pFilial", item.CodFilial);

            contas.Add(await conexao.QueryFirstOrDefaultAsync<ContaDoItemPrePedido>(new CommandDefinition(
                PrePedidoQueries.ContaDoItem,
                parametros,
                commandTimeout: TempoLimiteSegundos,
                cancellationToken: cancellationToken)));
        }

        return contas;
    }

    public async Task<(long CodPrePedido, string Posicao)?> GravarAsync(
        CabecalhoPrePedidoNovo cabecalho,
        IReadOnlyList<ItemPrePedidoNovo> itens,
        CancellationToken cancellationToken = default)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        for (var tentativa = 1; ; tentativa++)
        {
            long numero = 0;
            using var transacao = conexao.BeginTransaction();
            try
            {
                numero = await conexao.ExecuteScalarAsync<long>(Comando(PrePedidoQueries.ProximoNumero, null, transacao, cancellationToken));

                var cab = new DynamicParameters();
                cab.Add("pNum", numero);
                cab.Add("pFornec", cabecalho.CodFornec);
                cab.Add("pPlPag", cabecalho.CodPlPag);
                cab.Add("pFunc", cabecalho.CodFuncLanc);
                cab.Add("pObs1", cabecalho.Obs1, DbType.String);
                cab.Add("pObs2", cabecalho.Obs2, DbType.String);
                cab.Add("pObs3", cabecalho.Obs3, DbType.String);
                cab.Add("pObs4", $"Simulador web :: Pré-Pedido Nro. {numero}");
                if (await conexao.ExecuteAsync(Comando(PrePedidoQueries.InserirCabecalho, cab, transacao, cancellationToken)) != 1)
                {
                    throw new InvalidOperationException("O cabeçalho do pré-pedido não foi gravado.");
                }

                foreach (var item in itens)
                {
                    var p = new DynamicParameters();
                    p.Add("pNum", numero);
                    p.Add("pNroItem", item.NroItem);
                    p.Add("pProd", item.CodProd);
                    p.Add("pFilial", item.CodFilial);
                    p.Add("pQt", item.QtPedida);
                    p.Add("pPrCompra", item.PrCompra);
                    p.Add("pPrNet", item.PrNet);
                    p.Add("pPrFinal", item.PrFinal);
                    p.Add("pVlSt", item.VlSt);
                    p.Add("pVlIpi", item.VlIpi);
                    p.Add("pIva", item.PercIva);
                    p.Add("pAliqInt", item.PercAliqInt);
                    p.Add("pAliqExt", item.PercAliqExt);
                    if (await conexao.ExecuteAsync(Comando(PrePedidoQueries.InserirItem, p, transacao, cancellationToken)) != 1)
                    {
                        throw new InvalidOperationException($"O item {item.NroItem} do pré-pedido não foi gravado.");
                    }
                }

                var num = new DynamicParameters();
                num.Add("pNum", numero);
                await conexao.ExecuteAsync(Comando(PrePedidoQueries.ChamarStp, num, transacao, cancellationToken));
                var posicao = await conexao.ExecuteScalarAsync<string>(Comando(PrePedidoQueries.PosicaoDoCabecalho, num, transacao, cancellationToken));

                transacao.Commit();
                return (numero, posicao ?? string.Empty);
            }
            catch (OracleException erro) when (erro.Number == ChaveDuplicada)
            {
                transacao.Rollback();
                if (tentativa < MaxTentativas)
                {
                    _logger.LogWarning(
                        "Pré-pedido {Numero} já usado (fornecedor {Fornecedor}, matrícula {Matricula}); tentativa {Tentativa}, numerando de novo.",
                        numero, cabecalho.CodFornec, cabecalho.CodFuncLanc, tentativa);
                    continue;
                }

                // Três gravações ao mesmo tempo pegaram o mesmo número três vezes: é "ocupado", não
                // defeito. Nada ficou gravado, e o serviço diz que dá para tentar de novo.
                _logger.LogWarning(
                    "Pré-pedido do fornecedor {Fornecedor} (matrícula {Matricula}) não gravado: número em uso nas {Tentativas} tentativas.",
                    cabecalho.CodFornec, cabecalho.CodFuncLanc, MaxTentativas);
                return null;
            }
            catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
            {
                // O tempo limite do comando, e não o cliente desistindo: em geral, a espera por outra
                // gravação que segura o mesmo número. O aviso genérico de tempo ("reduza o período")
                // não serve nesta tela; o serviço diz que nada foi gravado.
                transacao.Rollback();
                _logger.LogWarning(
                    "Pré-pedido {Numero} do fornecedor {Fornecedor} (matrícula {Matricula}) não gravado: tempo limite de {Segundos} s.",
                    numero, cabecalho.CodFornec, cabecalho.CodFuncLanc, TempoLimiteSegundos);
                return null;
            }
            catch (Exception erro)
            {
                transacao.Rollback();
                // Número, fornecedor, matrícula e o erro do Oracle; nunca a string de conexão.
                _logger.LogError(
                    erro,
                    "Falha ao gravar o pré-pedido {Numero} (fornecedor {Fornecedor}, matrícula {Matricula}). Nada foi gravado.",
                    numero, cabecalho.CodFornec, cabecalho.CodFuncLanc);
                throw;
            }
        }
    }

    private static CommandDefinition Comando(
        string sql,
        DynamicParameters? parametros,
        IDbTransaction transacao,
        CancellationToken cancellationToken) =>
        new(sql, parametros, transacao, commandTimeout: TempoLimiteSegundos, cancellationToken: cancellationToken);
}
