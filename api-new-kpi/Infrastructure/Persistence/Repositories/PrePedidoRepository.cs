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

    /// <summary>ORA-01013: o ODP.NET avisa o <c>commandTimeout</c> também assim (FalhaTransitoria.cs).</summary>
    private const int TempoEsgotado = 1013;

    /// <summary>ORA-00060: deadlock — a 9815 exportando o mesmo pré-pedido ao mesmo tempo (revisão final, 11/12/2026).</summary>
    private const int Deadlock = 60;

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

    public async Task<IReadOnlyList<decimal?>> MargensDaTabelaAsync(
        IReadOnlyList<(int CodProd, int NumRegiao)> itens,
        CancellationToken cancellationToken = default)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
        var margens = new List<decimal?>(itens.Count);

        // Um SELECT por item, na mesma conexão, como em ContasAsync.
        foreach (var item in itens)
        {
            // A ordem é a dos placeholders: :pProd, :pRegiao.
            var parametros = new DynamicParameters();
            parametros.Add("pProd", item.CodProd);
            parametros.Add("pRegiao", item.NumRegiao);

            margens.Add(await conexao.QueryFirstOrDefaultAsync<decimal?>(new CommandDefinition(
                PrePedidoQueries.MargemDaTabela,
                parametros,
                commandTimeout: TempoLimiteSegundos,
                cancellationToken: cancellationToken)));
        }

        return margens;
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

    public async Task<ResultadoDaGravacao?> GravarAsync(
        CabecalhoPrePedidoNovo cabecalho,
        IReadOnlyList<ItemPrePedidoNovo> itens,
        IReadOnlyList<PrazoPrePedidoNovo> prazos,
        IReadOnlyList<TermoPrePedidoNovo> termos,
        CancellationToken cancellationToken = default)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        for (var tentativa = 1; ; tentativa++)
        {
            long numero = 0;
            using var transacao = conexao.BeginTransaction();
            try
            {
                // Etapa 4: o pré-pedido que esta gravação substitui é travado ANTES de numerar o novo;
                // um cancelamento ou uma exportação dele ao mesmo tempo espera, e quem chega depois lê a posição nova.
                if (cabecalho.Substitui is long travar)
                {
                    var antigo = new DynamicParameters();
                    antigo.Add("pNum", travar);
                    var posicaoAntiga = (await conexao.ExecuteScalarAsync<string>(
                        Comando(PrePedidoQueries.TravarCabecalho, antigo, transacao, cancellationToken)))?.Trim() ?? string.Empty;
                    if (posicaoAntiga != "L")
                    {
                        Desfazer(transacao);
                        return new ResultadoDaGravacao(ResultadoDaGravacao.SubstituidoMudou, 0, string.Empty, posicaoAntiga);
                    }
                }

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

                // Prazo por filial (spec 2026-12-16): um plano por filial, depois dos itens e antes da STP.
                foreach (var prazo in prazos)
                {
                    var p = new DynamicParameters();
                    p.Add("pNum", numero);
                    p.Add("pFilial", prazo.CodFilial);
                    p.Add("pPlPag", prazo.CodPlPag);
                    if (await conexao.ExecuteAsync(Comando(PrePedidoQueries.InserirPrazo, p, transacao, cancellationToken)) != 1)
                    {
                        throw new InvalidOperationException($"O prazo da filial {prazo.CodFilial} do pré-pedido não foi gravado.");
                    }
                }

                // O termo de negociação (spec 2026-12-29): se um falhar, o pré-pedido inteiro não fica.
                foreach (var termo in termos)
                {
                    var p = new DynamicParameters();
                    p.Add("pNum", numero);
                    p.Add("pNroTermo", termo.NroTermo);
                    p.Add("pFilial", termo.CodFilial);
                    p.Add("pDados", new ParametroClob(termo.Dados));
                    if (await conexao.ExecuteAsync(Comando(PrePedidoQueries.InserirTermo, p, transacao, cancellationToken)) != 1)
                    {
                        throw new InvalidOperationException($"O termo {termo.NroTermo} do pré-pedido não foi gravado.");
                    }
                }

                var num = new DynamicParameters();
                num.Add("pNum", numero);
                await conexao.ExecuteAsync(Comando(PrePedidoQueries.ChamarStp, num, transacao, cancellationToken));
                var posicao = await conexao.ExecuteScalarAsync<string>(Comando(PrePedidoQueries.PosicaoDoCabecalho, num, transacao, cancellationToken));

                // Etapa 4 (D9): o antigo só vira 'D' com o novo gravado, depois da STP, antes do único Commit.
                if (cabecalho.Substitui is long substituido)
                {
                    var antigo = new DynamicParameters();
                    antigo.Add("pNum", substituido);
                    if (await conexao.ExecuteAsync(Comando(PrePedidoQueries.SubstituirPrePedido, antigo, transacao, cancellationToken)) != 1)
                    {
                        throw new InvalidOperationException($"O pré-pedido {substituido} não virou 'D'.");
                    }
                }

                transacao.Commit();
                return new ResultadoDaGravacao(ResultadoDaGravacao.Gravado, numero, posicao ?? string.Empty);
            }
            catch (OracleException erro) when (erro.Number == ChaveDuplicada)
            {
                Desfazer(transacao);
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
            catch (OracleException erro) when ((erro.Number == TempoEsgotado || erro.Number == Deadlock) && !cancellationToken.IsCancellationRequested)
            {
                // Etapa 4: a gravação com `substitui` espera a trava do antigo (uma exportação ou um
                // cancelamento dele). O ODP.NET avisa o tempo limite como ORA-01013: "ocupado", nada gravado.
                Desfazer(transacao);
                _logger.LogWarning(
                    "Pré-pedido do fornecedor {Fornecedor} (matrícula {Matricula}) não gravado: ORA-{Codigo:D5}, banco ocupado.",
                    cabecalho.CodFornec, cabecalho.CodFuncLanc, erro.Number);
                return null;
            }
            catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
            {
                // O tempo limite do comando, e não o cliente desistindo: em geral, a espera por outra
                // gravação que segura o mesmo número. O aviso genérico de tempo ("reduza o período")
                // não serve nesta tela; o serviço diz que nada foi gravado.
                Desfazer(transacao);
                _logger.LogWarning(
                    "Pré-pedido {Numero} do fornecedor {Fornecedor} (matrícula {Matricula}) não gravado: tempo limite de {Segundos} s.",
                    numero, cabecalho.CodFornec, cabecalho.CodFuncLanc, TempoLimiteSegundos);
                return null;
            }
            catch (Exception erro)
            {
                Desfazer(transacao);
                // Número, fornecedor, matrícula e o erro do Oracle; nunca a string de conexão.
                _logger.LogError(
                    erro,
                    "Falha ao gravar o pré-pedido {Numero} (fornecedor {Fornecedor}, matrícula {Matricula}). Nada foi gravado.",
                    numero, cabecalho.CodFornec, cabecalho.CodFuncLanc);
                throw;
            }
        }
    }

    public async Task<(IReadOnlyList<LinhaDaListaPrePedido> Linhas, int Total)> ListaAsync(
        DateOnly de,
        DateOnly ate,
        long? numero,
        IReadOnlyList<string> filiais,
        int pagina,
        int tamanho,
        CancellationToken cancellationToken = default)
    {
        if (filiais.Count == 0)
        {
            return ([], 0);
        }

        var lista = string.Format(PrePedidoQueries.Lista, PlaceholdersDeFiliais(filiais));
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        var total = await conexao.ExecuteScalarAsync<int>(new CommandDefinition(
            string.Format(PrePedidoQueries.ContarLista, lista),
            ParametrosDaLista(de, ate, numero, filiais),
            commandTimeout: TempoLimiteSegundos,
            cancellationToken: cancellationToken));

        // A ORDEM DOS Add É A DOS BINDS: os da lista, depois os dois limites da página.
        var parametros = ParametrosDaLista(de, ate, numero, filiais);
        parametros.Add("pLimiteSuperior", pagina * tamanho);
        parametros.Add("pLimiteInferior", (pagina - 1) * tamanho);

        var linhas = await conexao.QueryAsync<LinhaDaListaPrePedido>(new CommandDefinition(
            string.Format(PrePedidoQueries.PaginaDaLista, lista),
            parametros,
            commandTimeout: TempoLimiteSegundos,
            cancellationToken: cancellationToken));

        return (linhas.ToList(), total);
    }

    public async Task<IReadOnlyList<ItemDaListaPrePedido>> ItensAsync(long numero, CancellationToken cancellationToken = default)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        var parametros = new DynamicParameters();
        parametros.Add("pNum", numero);

        var itens = await conexao.QueryAsync<ItemDaListaPrePedido>(new CommandDefinition(
            PrePedidoQueries.Itens,
            parametros,
            commandTimeout: TempoLimiteSegundos,
            cancellationToken: cancellationToken));

        return itens.ToList();
    }

    public async Task<bool> VisivelAsync(long numero, IReadOnlyList<string> filiais, CancellationToken cancellationToken = default)
    {
        if (filiais.Count == 0)
        {
            return false;
        }

        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        // :pNum vem antes das filiais no SQL.
        var parametros = new DynamicParameters();
        parametros.Add("pNum", numero);
        for (var i = 0; i < filiais.Count; i++)
        {
            parametros.Add($"filial{i}", filiais[i]);
        }

        return await conexao.ExecuteScalarAsync<int>(new CommandDefinition(
            string.Format(PrePedidoQueries.VisivelNasFiliais, PlaceholdersDeFiliais(filiais)),
            parametros,
            commandTimeout: TempoLimiteSegundos,
            cancellationToken: cancellationToken)) > 0;
    }

    public async Task<ResultadoDaExportacao?> ExportarAsync(long numero, int matricula, CancellationToken cancellationToken = default)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
        var num = new DynamicParameters();
        num.Add("pNum", numero);

        for (var tentativa = 1; ; tentativa++)
        {
            // Onde estava quando veio o ORA-00001: só o das sugestões (número pego por outro) é "tente de
            // novo"; o dos itens é o mesmo produto, preço e filial duas vezes, e repetir não muda nada.
            var inserindoItens = false;
            using var transacao = conexao.BeginTransaction();
            try
            {
                // 1. Trava o cabeçalho (D12).
                var posicao = (await conexao.QueryAsync<string>(Comando(PrePedidoQueries.TravarCabecalho, num, transacao, cancellationToken)))
                    .Select(p => p.Trim())
                    .ToList();
                if (posicao.Count == 0)
                {
                    Desfazer(transacao);
                    return new ResultadoDaExportacao(ResultadoDaExportacao.NaoEncontrado);
                }

                // 2. Só o Liberado exporta (D7).
                if (posicao[0] != "L")
                {
                    Desfazer(transacao);
                    return new ResultadoDaExportacao(ResultadoDaExportacao.NaoLiberado, Posicao: posicao[0]);
                }

                // 2b. Já existe sugestão (D17): uma exportação da 9815 que parou no meio ou correu junto.
                var existentes = (await conexao.QueryAsync<SugestaoDeCompra>(Comando(PrePedidoQueries.SugestoesDoPrePedido, num, transacao, cancellationToken))).ToList();
                if (existentes.Count > 0)
                {
                    Desfazer(transacao);
                    _logger.LogWarning(
                        "Pré-pedido {Numero} não exportado (matrícula {Matricula}): já tem as sugestões {Sugestoes}.",
                        numero, matricula, string.Join(", ", existentes.Select(s => s.NumSugestao)));
                    return new ResultadoDaExportacao(ResultadoDaExportacao.JaTemSugestao, Sugestoes: existentes);
                }

                var filiais = await conexao.ExecuteScalarAsync<int>(Comando(PrePedidoQueries.FiliaisDoPrePedido, num, transacao, cancellationToken));
                var itens = await conexao.ExecuteScalarAsync<int>(Comando(PrePedidoQueries.ItensDoPrePedido, num, transacao, cancellationToken));

                // 3. Uma sugestão por filial.
                if (await conexao.ExecuteAsync(Comando(PrePedidoQueries.InserirSugestoes, num, transacao, cancellationToken)) != filiais)
                {
                    throw new InvalidOperationException($"As sugestões do pré-pedido {numero} não saíram uma por filial ({filiais}).");
                }

                // 4. Os itens das sugestões; menos linhas = a junção com a PCPRODUT tirou algum produto.
                inserindoItens = true;
                if (await conexao.ExecuteAsync(Comando(PrePedidoQueries.InserirItensDasSugestoes, num, transacao, cancellationToken)) != itens)
                {
                    var semCadastro = (await conexao.QueryAsync<int>(Comando(PrePedidoQueries.ProdutosSemCadastro, num, transacao, cancellationToken))).ToList();
                    Desfazer(transacao);
                    if (semCadastro.Count == 0)
                    {
                        throw new InvalidOperationException($"Os itens das sugestões do pré-pedido {numero} não saíram um por item ({itens}).");
                    }

                    return new ResultadoDaExportacao(ResultadoDaExportacao.SemCadastro, ProdutosSemCadastro: semCadastro);
                }

                inserindoItens = false;

                // 5. Exportado, por quem e quando.
                var marcar = new DynamicParameters();
                marcar.Add("pFunc", matricula);
                marcar.Add("pNum", numero);
                if (await conexao.ExecuteAsync(Comando(PrePedidoQueries.MarcarExportado, marcar, transacao, cancellationToken)) != 1)
                {
                    throw new InvalidOperationException($"O cabeçalho do pré-pedido {numero} não foi marcado como exportado.");
                }

                // 6. As sugestões criadas, e o COMMIT.
                var criadas = (await conexao.QueryAsync<SugestaoDeCompra>(Comando(PrePedidoQueries.SugestoesDoPrePedido, num, transacao, cancellationToken))).ToList();
                transacao.Commit();

                _logger.LogInformation(
                    "Pré-pedido {Numero} exportado (matrícula {Matricula}): sugestões {Sugestoes}.",
                    numero, matricula, string.Join(", ", criadas.Select(s => s.NumSugestao)));
                return new ResultadoDaExportacao(ResultadoDaExportacao.Exportado, Sugestoes: criadas);
            }
            catch (OracleException erro) when (erro.Number == ChaveDuplicada && inserindoItens)
            {
                Desfazer(transacao);
                _logger.LogWarning("Pré-pedido {Numero} não exportado (matrícula {Matricula}): item repetido na mesma filial e preço.", numero, matricula);
                return new ResultadoDaExportacao(ResultadoDaExportacao.ItemRepetido);
            }
            catch (OracleException erro) when (erro.Number == ChaveDuplicada)
            {
                Desfazer(transacao);
                if (tentativa < MaxTentativas)
                {
                    _logger.LogWarning(
                        "Número de sugestão já usado ao exportar o pré-pedido {Numero} (matrícula {Matricula}); tentativa {Tentativa}, de novo.",
                        numero, matricula, tentativa);
                    continue;
                }

                _logger.LogWarning(
                    "Pré-pedido {Numero} não exportado (matrícula {Matricula}): número de sugestão em uso nas {Tentativas} tentativas.",
                    numero, matricula, MaxTentativas);
                return null;
            }
            catch (OracleException erro) when ((erro.Number == TempoEsgotado || erro.Number == Deadlock) && !cancellationToken.IsCancellationRequested)
            {
                // O tempo limite na forma ORA-01013, ou o deadlock com a 9815 (ela insere a sugestão e
                // espera o nosso FOR UPDATE; nós esperamos a PK dela). Nada ficou exportado: é "ocupado".
                Desfazer(transacao);
                _logger.LogWarning(
                    "Pré-pedido {Numero} não exportado (matrícula {Matricula}): ORA-{Codigo:D5}, banco ocupado.",
                    numero, matricula, erro.Number);
                return null;
            }
            catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
            {
                // O tempo limite do comando — em geral, a espera pelo FOR UPDATE de outra exportação.
                Desfazer(transacao);
                _logger.LogWarning(
                    "Pré-pedido {Numero} não exportado (matrícula {Matricula}): tempo limite de {Segundos} s.",
                    numero, matricula, TempoLimiteSegundos);
                return null;
            }
            catch (Exception erro)
            {
                Desfazer(transacao);
                // Número, matrícula e o erro do Oracle; nunca a string de conexão.
                _logger.LogError(erro, "Falha ao exportar o pré-pedido {Numero} (matrícula {Matricula}). Nada foi exportado.", numero, matricula);
                throw;
            }
        }
    }

    /// <summary><c>:filial0, :filial1…</c> — um bind por filial; nunca o valor no texto do SQL.</summary>
    private static string PlaceholdersDeFiliais(IReadOnlyList<string> filiais) =>
        string.Join(", ", filiais.Select((_, i) => $":filial{i}"));

    /// <summary>
    /// Os binds da <see cref="PrePedidoQueries.Lista"/>, NA ORDEM do SQL: as filiais (no IN), as duas
    /// datas e o número duas vezes.
    /// </summary>
    private static DynamicParameters ParametrosDaLista(DateOnly de, DateOnly ate, long? numero, IReadOnlyList<string> filiais)
    {
        var parametros = new DynamicParameters();
        for (var i = 0; i < filiais.Count; i++)
        {
            parametros.Add($"filial{i}", filiais[i]);
        }

        parametros.Add("pDe", de.ToDateTime(TimeOnly.MinValue), DbType.Date);
        parametros.Add("pAte", ate.ToDateTime(TimeOnly.MinValue), DbType.Date);
        parametros.Add("pNumero1", numero, DbType.Int64);
        parametros.Add("pNumero2", numero, DbType.Int64);
        return parametros;
    }

    // ── Etapa 4: alterar e cancelar (spec 2026-12-14-simulador-alterar-cancelar-pre-pedido-design.md) ──

    public async Task<CabecalhoDoPrePedido?> CabecalhoAsync(long numero, CancellationToken cancellationToken = default)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        var parametros = new DynamicParameters();
        parametros.Add("pNum", numero);

        return await conexao.QuerySingleOrDefaultAsync<CabecalhoDoPrePedido>(new CommandDefinition(
            PrePedidoQueries.Cabecalho,
            parametros,
            commandTimeout: TempoLimiteSegundos,
            cancellationToken: cancellationToken));
    }

    public async Task<ImpedimentosDoPrePedido> ImpedimentosAsync(long numero, CancellationToken cancellationToken = default)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        // O número aparece duas vezes no SQL: dois binds, na ordem (posicionais).
        var parametros = new DynamicParameters();
        parametros.Add("pNum1", numero);
        parametros.Add("pNum2", numero);

        return await conexao.QuerySingleAsync<ImpedimentosDoPrePedido>(new CommandDefinition(
            PrePedidoQueries.ImpedimentosDosItens,
            parametros,
            commandTimeout: TempoLimiteSegundos,
            cancellationToken: cancellationToken));
    }

    public async Task<ResultadoDoCancelamento?> CancelarAsync(long numero, int matricula, string motivo, CancellationToken cancellationToken = default)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
        using var transacao = conexao.BeginTransaction();
        try
        {
            var num = new DynamicParameters();
            num.Add("pNum", numero);

            // FOR UPDATE: uma exportação, um cancelamento ou uma alteração do mesmo pré-pedido esperam aqui.
            var posicao = (await conexao.ExecuteScalarAsync<string>(Comando(PrePedidoQueries.TravarCabecalho, num, transacao, cancellationToken)))?.Trim() ?? string.Empty;
            if (posicao != "L" && posicao != "E")
            {
                Desfazer(transacao);
                return new ResultadoDoCancelamento(ResultadoDoCancelamento.MudouDePosicao, posicao);
            }

            var p = new DynamicParameters();
            p.Add("pFunc", matricula);
            p.Add("pMotivo", motivo, DbType.String);
            p.Add("pNum", numero);
            if (await conexao.ExecuteAsync(Comando(PrePedidoQueries.CancelarPrePedido, p, transacao, cancellationToken)) != 1)
            {
                throw new InvalidOperationException($"O cancelamento do pré-pedido {numero} não mudou uma linha.");
            }

            transacao.Commit();
            return new ResultadoDoCancelamento(ResultadoDoCancelamento.Cancelado, "C");
        }
        catch (OracleException erro) when ((erro.Number == TempoEsgotado || erro.Number == Deadlock) && !cancellationToken.IsCancellationRequested)
        {
            Desfazer(transacao);
            _logger.LogWarning(
                "Pré-pedido {Numero} não cancelado (matrícula {Matricula}): ORA-{Codigo:D5}, banco ocupado.",
                numero, matricula, erro.Number);
            return null;
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            Desfazer(transacao);
            _logger.LogWarning(
                "Pré-pedido {Numero} não cancelado (matrícula {Matricula}): tempo limite de {Segundos} s.",
                numero, matricula, TempoLimiteSegundos);
            return null;
        }
        catch (Exception erro)
        {
            Desfazer(transacao);
            // Número, matrícula e o erro do Oracle; nunca a string de conexão nem o motivo digitado.
            _logger.LogError(erro, "Falha ao cancelar o pré-pedido {Numero} (matrícula {Matricula}). Nada foi gravado.", numero, matricula);
            throw;
        }
    }

    public async Task<IReadOnlyList<string>> FiliaisDosItensAsync(long numero, CancellationToken cancellationToken = default)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        var parametros = new DynamicParameters();
        parametros.Add("pNum", numero);

        var filiais = await conexao.QueryAsync<string>(new CommandDefinition(
            PrePedidoQueries.FiliaisDosItens,
            parametros,
            commandTimeout: TempoLimiteSegundos,
            cancellationToken: cancellationToken));

        return filiais.ToList();
    }

    public async Task<IReadOnlyList<PrazoDoPrePedido>> PrazosAsync(IReadOnlyList<long> numeros, CancellationToken cancellationToken = default)
    {
        if (numeros.Count == 0)
        {
            return [];
        }

        // :num0, :num1… — um bind por número; nunca o valor no texto do SQL.
        var sql = string.Format(PrePedidoQueries.PrazosDosPrePedidos, string.Join(", ", numeros.Select((_, i) => $":num{i}")));
        var parametros = new DynamicParameters();
        for (var i = 0; i < numeros.Count; i++)
        {
            parametros.Add($"num{i}", numeros[i]);
        }

        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
        var prazos = await conexao.QueryAsync<PrazoDoPrePedido>(new CommandDefinition(
            sql,
            parametros,
            commandTimeout: TempoLimiteSegundos,
            cancellationToken: cancellationToken));

        return prazos.ToList();
    }

    public async Task<IReadOnlyList<TermoDoPrePedido>> TermosAsync(long numero, CancellationToken cancellationToken = default)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        var parametros = new DynamicParameters();
        parametros.Add("pNum", numero);

        var termos = await conexao.QueryAsync<TermoDoPrePedido>(new CommandDefinition(
            PrePedidoQueries.TermosDoPrePedido,
            parametros,
            commandTimeout: TempoLimiteSegundos,
            cancellationToken: cancellationToken));

        return termos.ToList();
    }

    public async Task<DadosDaImpressao?> ImpressaoAsync(long numero, CancellationToken cancellationToken = default)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        var parametros = new DynamicParameters();
        parametros.Add("pNum", numero);

        CommandDefinition Comando(string sql) =>
            new(sql, parametros, commandTimeout: TempoLimiteSegundos, cancellationToken: cancellationToken);

        var cabecalho = await conexao.QuerySingleOrDefaultAsync<CabecalhoDaImpressao>(Comando(PrePedidoQueries.ImpressaoCabecalho));
        if (cabecalho is null)
        {
            return null;
        }

        var itens = await conexao.QueryAsync<ItemDaImpressao>(Comando(PrePedidoQueries.ImpressaoItens));
        var contatos = await conexao.QueryAsync<ContatoDaFilial>(Comando(PrePedidoQueries.ImpressaoContatos));

        return new DadosDaImpressao(cabecalho, itens.ToList(), contatos.ToList());
    }

    /// <summary>
    /// Desfaz a transação sem deixar a falha do próprio Rollback (conexão caída, Commit que falhou)
    /// esconder o erro original nem pular o log de quem chamou. Numa sessão morta o Oracle desfaz
    /// sozinho: nada fica gravado de qualquer jeito.
    /// </summary>
    private void Desfazer(IDbTransaction transacao)
    {
        try
        {
            transacao.Rollback();
        }
        catch (Exception erro)
        {
            _logger.LogWarning(erro, "O Rollback do pré-pedido falhou; o Oracle desfaz a sessão sozinho.");
        }
    }

    private static CommandDefinition Comando(
        string sql,
        DynamicParameters? parametros,
        IDbTransaction transacao,
        CancellationToken cancellationToken) =>
        new(sql, parametros, transacao, commandTimeout: TempoLimiteSegundos, cancellationToken: cancellationToken);
}
