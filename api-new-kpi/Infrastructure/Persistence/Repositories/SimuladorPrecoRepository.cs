using System.Data;
using System.Globalization;
using Dapper;
using Epoca.Kpi.Api.Application.Common.Bases;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence.Context;
using Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

namespace Epoca.Kpi.Api.Infrastructure.Persistence.Repositories;

/// <inheritdoc cref="ISimuladorPrecoRepository"/>
public sealed class SimuladorPrecoRepository : ISimuladorPrecoRepository
{
    /// <summary>
    /// Uma página levou ~3 s no Oracle, e uma busca 1,5 s (sp14, 24/11/2026, filial 7, região 90,
    /// todos os fornecedores). 60 s é folga larga sem deixar uma consulta presa por minutos.
    /// </summary>
    private const int TempoLimiteSegundos = 60;

    /// <summary>Quantas vezes <c>:PCOMPRA</c> aparece no SQL v2 (A1). Eram 8 na v1.</summary>
    private const int OcorrenciasDoPreco = 22;

    private readonly IOracleConnectionFactory _conexoes;
    private readonly IBaseAtual _baseAtual;

    public SimuladorPrecoRepository(IOracleConnectionFactory conexoes, IBaseAtual baseAtual)
    {
        _conexoes = conexoes;
        _baseAtual = baseAtual;
    }

    public async Task<IReadOnlyList<VinculoDeRegiao>> ObterVinculosDeRegiaoAsync(
        int matricula,
        CancellationToken cancellationToken = default)
    {
        var parametros = new DynamicParameters();
        parametros.Add("matricula", matricula);

        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        var linhas = await conexao.QueryAsync<VinculoDeRegiao>(
            new CommandDefinition(
                SimuladorPrecoQueries.VinculosDeRegiao,
                parametros,
                commandTimeout: TempoLimiteSegundos,
                cancellationToken: cancellationToken));

        return linhas.ToList();
    }

    public async Task<(IReadOnlyList<ProdutoSimulado> Itens, int TotalProdutos, int TotalLinhas)> ConsultarPaginaAsync(
        IReadOnlyList<FilialRegiao> pares,
        bool incluirForaDeLinha,
        IReadOnlyList<int>? fornecedores,
        int matricula,
        int pagina,
        int produtosPorPagina,
        string? busca,
        IReadOnlyList<string>? classes,
        IReadOnlyList<string>? codigos,
        bool tresEntradas,
        CancellationToken cancellationToken = default)
    {
        // A ORDEM DOS Add É A ORDEM DOS :placeholders NO TEXTO — o ODP.NET liga por posição.
        // Acrescentar ou mover uma ocorrência no SQL sem mexer aqui não dá erro de compilação:
        // dá ORA-01008 ou, pior, um valor no lugar do outro.
        //
        // A ORDEM DA v2 (a sp5 imprime a mesma lista a partir da referência): os 22 :pCompra vêm
        // PRIMEIRO, porque estão no SELECT interno; depois :pares, :fornecedoresNulo/:fornecedores (A8),
        // :matricula1/2 (as duas PCLIB) e :filiais, no WHERE. Na v1 a ordem era outra. :pares e
        // :filiais substituem :numRegiao e :codFilial desde 01/12/2026 (várias filiais, A11).
        var parametros = new DynamicParameters();

        // NULO em todas: o SQL usa o próprio padrão, NVL(VLULTPCOMPRA, 0), e a primeira tela é a
        // resposta dele, sem conta nossa (A3). O tipo vai explícito porque um nulo sem tipo
        // dentro de NVL com número é conversão implícita deixada ao acaso.
        for (var i = 1; i <= OcorrenciasDoPreco; i++)
        {
            parametros.Add($"pCompra{i}", null, DbType.Decimal);
        }

        // Cada filial com a região do SEU vínculo (A11): ",7:90,27:12,". Texto tipado.
        parametros.Add("pares", ParesFilialRegiao.Pares(pares), DbType.String);

        // Fora de linha (A12, 02/12/2026): 'S' traz também os fora de linha (filial e OBS2 = 'FL').
        parametros.Add("incluirForaDeLinha", incluirForaDeLinha ? "S" : "N", DbType.String);

        // A LISTA de fornecedores (A8, 24/11/2026): texto "234,500" para o INSTR; nulo = todos.
        // Como texto tipado, igual às classes: um nulo sem tipo fica ao acaso do Oracle.
        var listaDeFornecedores = fornecedores is { Count: > 0 } ? string.Join(",", fornecedores) : null;
        parametros.Add("fornecedoresNulo", listaDeFornecedores, DbType.String);
        parametros.Add("fornecedores", listaDeFornecedores, DbType.String);

        parametros.Add("matricula1", matricula);
        parametros.Add("matricula2", matricula);

        // As filiais da consulta (A11): ",7,27,". CODFILIAL é texto no Winthor; o SQL compara texto.
        parametros.Add("filiais", ParesFilialRegiao.Filiais(pares), DbType.String);

        // ── A paginação (ConsultaPaginada), DEPOIS dos 28 da Consulta — a sp15 confere. ──
        // Cada filtro tem um bind "nulo" na frente: nulo = sem esse filtro.
        var termo = string.IsNullOrWhiteSpace(busca) ? null : busca.Trim();
        parametros.Add("buscaNula", termo, DbType.String);
        parametros.Add("buscaCodigo", termo, DbType.String);
        parametros.Add(
            "buscaLike",
            termo is null ? null : $"%{EscaparLike(termo.ToUpperInvariant())}%",
            DbType.String);

        var listaDeClasses = classes is null ? null : string.Join(",", classes);
        parametros.Add("classesNula", listaDeClasses, DbType.String);
        parametros.Add("classes", listaDeClasses, DbType.String);

        var listaDeCodigos = codigos is null ? null : string.Join(",", codigos);
        parametros.Add("codigosNulo", listaDeCodigos, DbType.String);
        parametros.Add("codigos", listaDeCodigos, DbType.String);

        // O custo médio das 3 últimas entradas (18/12/2026): 'S' lê o PCMOV; 'N' (o padrão Winthor) nem
        // toca a tabela. Texto tipado, como os outros.
        parametros.Add("tresEntradas", tresEntradas ? "S" : "N", DbType.String);

        // Os preços revista e oferta (23/12/2026): os mesmos pares filial:região da Consulta. O ODP.NET liga por
        // posição, então a segunda ocorrência é outro bind.
        parametros.Add("paresPreco", ParesFilialRegiao.Pares(pares), DbType.String);

        // A página é uma faixa de PRODUTOS (DENSE_RANK), não de linhas (várias filiais, 01/12/2026):
        // as filiais de um produto vêm sempre juntas.
        parametros.Add("primeiro", (pagina - 1) * produtosPorPagina + 1);
        parametros.Add("ultimo", pagina * produtosPorPagina);

        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        var linhas = await conexao.QueryAsync<ProdutoSimulado>(
            new CommandDefinition(
                // A mesma porta do DRE: aplica as regras da base da sessão. O simulador não usa
                // marcador nenhum hoje, e Aplicar devolve o texto igual — mas é por aqui que
                // uma regra por base entraria, sem ninguém lembrar de ligá-la.
                _baseAtual.Base.Regras.Aplicar(SimuladorPrecoQueries.ConsultaPaginada),
                parametros,
                commandTimeout: TempoLimiteSegundos,
                cancellationToken: cancellationToken));

        var itens = linhas.ToList();

        // Os totais vêm em toda linha (COUNT … OVER ()). Sem linha nenhuma, ou a página está além
        // do fim ou nada passou nos filtros: os totais saem 0 nos dois casos, e a tela trata o
        // primeiro voltando à última página.
        return itens.Count == 0
            ? (itens, 0, 0)
            : (itens, (int)itens[0].TotalProdutos, (int)itens[0].TotalLinhas);
    }

    /// <summary>
    /// Curto de propósito: a data é um complemento, e a grade espera por ela. Na produção a view respondeu em
    /// 0,4 s (sp101); se o outro banco travar, a grade abre sem a data depois disto.
    /// </summary>
    private const int TempoLimiteDoVencimento = 5;

    public async Task<IReadOnlyList<VencimentoDoProduto>> ObterProximosVencimentosAsync(
        IReadOnlyList<string> filiais,
        IReadOnlyList<decimal> produtos,
        CancellationToken cancellationToken = default)
    {
        if (filiais.Count == 0 || produtos.Count == 0)
        {
            return [];
        }

        // A ORDEM DOS Add É A ORDEM DOS :placeholders NO TEXTO (a sp102 confere). Uma página tem até 100
        // produtos: a lista cabe com folga num bind de texto.
        var parametros = new DynamicParameters();
        parametros.Add("filiais", $",{string.Join(",", filiais)},", DbType.String);
        parametros.Add(
            "produtos",
            $",{string.Join(",", produtos.Select(p => p.ToString("0", CultureInfo.InvariantCulture)))},",
            DbType.String);

        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        var linhas = await conexao.QueryAsync<VencimentoDoProduto>(
            new CommandDefinition(
                SimuladorPrecoQueries.ProximosVencimentos,
                parametros,
                commandTimeout: TempoLimiteDoVencimento,
                cancellationToken: cancellationToken));

        return linhas.ToList();
    }

    /// <summary>
    /// O SQL dos campos da 9815 roda por todos os produtos dos fornecedores nas filiais, sem
    /// paginação: mais folga que a página da grade.
    /// </summary>
    private const int TempoLimiteDoRelatorio = 120;

    public async Task<IReadOnlyList<ExtraDoRelatorio>> ObterExtrasDoRelatorioAsync(
        IReadOnlyList<FilialRegiao> pares,
        IReadOnlyList<int> fornecedores,
        IReadOnlyList<decimal> produtos,
        CancellationToken cancellationToken = default)
    {
        if (pares.Count == 0 || fornecedores.Count == 0 || produtos.Count == 0)
        {
            return [];
        }

        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        // Um SELECT por lote de produtos (",123,456,", até 4000 caracteres: o limite do bind de
        // texto). Até 1000 produtos dão poucos lotes, na mesma conexão.
        var lidos = new List<ExtraDoRelatorio>();
        foreach (var lote in RelatorioPreCompraQueries.LotesDeProdutos(produtos))
        {
            // A ORDEM DOS Add É A ORDEM DOS :placeholders NO TEXTO (a sp66 confere): os dois :pares
            // do SELECT interno, depois :filiais, :fornecedores e :produtos do WHERE. Texto tipado.
            var parametros = new DynamicParameters();
            parametros.Add("pares1", ParesFilialRegiao.Pares(pares), DbType.String);
            parametros.Add("pares2", ParesFilialRegiao.Pares(pares), DbType.String);
            parametros.Add("filiais", ParesFilialRegiao.Filiais(pares), DbType.String);
            parametros.Add("fornecedores", string.Join(",", fornecedores), DbType.String);
            parametros.Add("produtos", lote, DbType.String);

            lidos.AddRange(await conexao.QueryAsync<ExtraDoRelatorio>(
                new CommandDefinition(
                    RelatorioPreCompraQueries.Extras,
                    parametros,
                    commandTimeout: TempoLimiteDoRelatorio,
                    cancellationToken: cancellationToken)));
        }

        return lidos;
    }

    public async Task<ResumoLido> ObterResumoDoFornecedorAsync(
        int codFornec,
        IReadOnlyList<FilialRegiao> pares,
        CancellationToken cancellationToken = default)
    {
        if (pares.Count == 0)
        {
            return new ResumoLido([], [], [], []);
        }

        var filiais = ParesFilialRegiao.Filiais(pares);
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        // As quatro consultas na mesma conexão, em sequência. A ORDEM DOS Add É A ORDEM DOS :binds de
        // cada uma (a sp88 confere). Filiais como texto: CODFILIAL é VARCHAR2(2) (sp87).
        var pFaturamento = new DynamicParameters();
        pFaturamento.Add("fornecedorPrazo", codFornec, DbType.Int32);
        pFaturamento.Add("filiais", filiais, DbType.String);
        pFaturamento.Add("fornecedor", codFornec, DbType.Int32);
        var faturamento = await conexao.QueryAsync<FaturamentoDoResumo>(new CommandDefinition(
            ResumoDoFornecedorQueries.Faturamento, pFaturamento,
            commandTimeout: TempoLimiteDoRelatorio, cancellationToken: cancellationToken));

        var pEstoque = new DynamicParameters();
        pEstoque.Add("pares", ParesFilialRegiao.Pares(pares), DbType.String);
        pEstoque.Add("filiais", filiais, DbType.String);
        pEstoque.Add("fornecedor", codFornec, DbType.Int32);
        var estoque = await conexao.QueryAsync<EstoqueDoResumo>(new CommandDefinition(
            ResumoDoFornecedorQueries.Estoque, pEstoque,
            commandTimeout: TempoLimiteDoRelatorio, cancellationToken: cancellationToken));

        var pImpostos = new DynamicParameters();
        pImpostos.Add("filiaisFat", filiais, DbType.String);
        pImpostos.Add("fornecedorFat", codFornec, DbType.Int32);
        pImpostos.Add("filiaisDev", filiais, DbType.String);
        pImpostos.Add("fornecedorDev", codFornec, DbType.Int32);
        var impostos = await conexao.QueryAsync<ImpostoDoResumo>(new CommandDefinition(
            ResumoDoFornecedorQueries.Impostos, pImpostos,
            commandTimeout: TempoLimiteDoRelatorio, cancellationToken: cancellationToken));

        var pGiro = new DynamicParameters();
        pGiro.Add("filiaisEst", filiais, DbType.String);
        pGiro.Add("fornecedorEst", codFornec, DbType.Int32);
        pGiro.Add("filiaisVenda", filiais, DbType.String);
        pGiro.Add("fornecedorVenda", codFornec, DbType.Int32);
        var giro = await conexao.QueryAsync<GiroDoResumo>(new CommandDefinition(
            ResumoDoFornecedorQueries.Giro, pGiro,
            commandTimeout: TempoLimiteDoRelatorio, cancellationToken: cancellationToken));

        return new ResumoLido(faturamento.ToList(), estoque.ToList(), impostos.ToList(), giro.ToList());
    }

    public async Task<IReadOnlyList<FornecedorDoRelatorio>> ObterFornecedoresDoRelatorioAsync(
        IReadOnlyList<int> fornecedores,
        CancellationToken cancellationToken = default)
    {
        if (fornecedores.Count == 0)
        {
            return [];
        }

        var parametros = new DynamicParameters();
        parametros.Add("fornecedores", string.Join(",", fornecedores), DbType.String);

        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        var linhas = await conexao.QueryAsync<FornecedorDoRelatorio>(
            new CommandDefinition(
                RelatorioPreCompraQueries.Fornecedores,
                parametros,
                commandTimeout: TempoLimiteSegundos,
                cancellationToken: cancellationToken));

        return linhas.ToList();
    }

    public async Task<IReadOnlyList<MunicipioDaFilial>> ObterMunicipioDaFilialAsync(
        string codFilial,
        CancellationToken cancellationToken = default)
    {
        // Um bind só, :codFilial, como texto: CODIGO é VARCHAR2 na PCFILIAL.
        var parametros = new DynamicParameters();
        parametros.Add("codFilial", codFilial);

        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        var linhas = await conexao.QueryAsync<MunicipioDaFilial>(
            new CommandDefinition(
                SimuladorPrecoQueries.MunicipioDaFilial,
                parametros,
                commandTimeout: TempoLimiteSegundos,
                cancellationToken: cancellationToken));

        return linhas.ToList();
    }

    public async Task<(IReadOnlyList<ParteDoTermo> Filiais, IReadOnlyList<ParteDoTermo> Fornecedores)> ObterPartesDoTermoAsync(
        IReadOnlyList<string> filiais,
        IReadOnlyList<int> fornecedores,
        CancellationToken cancellationToken = default)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);

        // Um bind por consulta, texto tipado "7,12" para o INSTR (o idioma do :fornecedores).
        async Task<IReadOnlyList<ParteDoTermo>> Ler(string sql, string bind, string lista)
        {
            var parametros = new DynamicParameters();
            parametros.Add(bind, lista, DbType.String);
            var linhas = await conexao.QueryAsync<ParteDoTermo>(
                new CommandDefinition(sql, parametros, commandTimeout: TempoLimiteSegundos, cancellationToken: cancellationToken));
            return linhas.ToList();
        }

        IReadOnlyList<ParteDoTermo> deFiliais = filiais.Count == 0
            ? []
            : await Ler(SimuladorPrecoQueries.PartesFiliais, "filiais", string.Join(",", filiais));
        IReadOnlyList<ParteDoTermo> deFornecedores = fornecedores.Count == 0
            ? []
            : await Ler(SimuladorPrecoQueries.PartesFornecedores, "fornecedores", string.Join(",", fornecedores));

        return (deFiliais, deFornecedores);
    }

    /// <summary>
    /// <c>%</c> e <c>_</c> digitados na busca são TEXTO, não curinga (spec, casos de borda): o
    /// SQL usa <c>LIKE … ESCAPE '\'</c>, e por isso a própria barra também é escapada.
    /// </summary>
    internal static string EscaparLike(string texto) =>
        texto.Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_");
}
