using System.Data;
using System.Data.Common;
using System.Globalization;
using Dapper;
using Epoca.Kpi.Api.Application.Features.Rentabilidade;
using Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence.Context;
using Epoca.Kpi.Api.Infrastructure.Persistence.Queries;
using Oracle.ManagedDataAccess.Client;

namespace Epoca.Kpi.Api.Infrastructure.Persistence.Repositories;

/// <inheritdoc cref="IRentabilidadeRepository"/>
public sealed class RentabilidadeRepository : IRentabilidadeRepository
{
    /// <summary>Consultas de cadastro (acessos, PCLIB, PCEMPR, Exclusivo, lupas): leves. Passar disso é problema de infraestrutura.</summary>
    private const int FolegoDoCadastro = 30;

    /// <summary>
    /// A apuração e o %Desp. É o teto da DRE (<c>DreGerencialRepository.FolegoDaApuracao</c>): quarenta minutos segurando uma
    /// conexão do pool não é demora, é trava. A consulta da Rentabilidade é uma só, e
    /// não há medição de quanto um ano leva — por isso o teto, e não uma conta por mês. Com <c>PercentualEmParalelo</c> ligado, o
    /// %Desp roda junto e a apuração ocupa duas conexões do pool.
    /// </summary>
    private const int FolegoDaApuracao = 2400;

    /// <summary>ORA-01013: a consulta foi interrompida, por um cancelamento ou pelo tempo limite.</summary>
    private const int CanceladoNoOracle = 1013;

    private readonly IOracleConnectionFactory _conexoes;
    private readonly int _limiteDeLinhas;

    public RentabilidadeRepository(IOracleConnectionFactory conexoes, OpcoesDaRentabilidade? opcoes = null)
    {
        _conexoes = conexoes;
        _limiteDeLinhas = (opcoes ?? new OpcoesDaRentabilidade()).LimiteDeLinhas;
    }

    public async Task<IReadOnlyList<AcessoRentabilidade>> ObterAcessosAsync(int matricula, CancellationToken cancellationToken)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
        var linhas = await conexao.QueryAsync<AcessoRentabilidade>(new CommandDefinition(
            RentabilidadeQueries.Acessos, new { matricula }, commandTimeout: FolegoDoCadastro, cancellationToken: cancellationToken));
        return linhas.ToList();
    }

    public async Task<IReadOnlyList<string>> ObterLiberadosAsync(int matricula, int codTabela, CancellationToken cancellationToken)
    {
        var sql = codTabela switch
        {
            RentabilidadeQueries.TabelaDeFornecedores => RentabilidadeQueries.FornecedoresLiberados,
            RentabilidadeQueries.TabelaDeSupervisores => RentabilidadeQueries.SupervisoresLiberados,
            _ => throw new ArgumentOutOfRangeException(nameof(codTabela), codTabela, "A Rentabilidade só lê o PCLIB 3 e o 7."),
        };
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
        var codigos = await conexao.QueryAsync<string?>(new CommandDefinition(
            sql, new { matricula }, commandTimeout: FolegoDoCadastro, cancellationToken: cancellationToken));
        // Nulo vira texto vazio de propósito: o AcessosDaRentabilidade recusa código vazio (o valor entra no SQL por texto),
        // e a recusa vira uma falha clara, em vez de um nulo seguir adiante.
        return codigos.Select(c => c ?? "").ToList();
    }

    public async Task<int?> ObterCodUsurAsync(int matricula, CancellationToken cancellationToken)
    {
        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
        return await conexao.QueryFirstOrDefaultAsync<int?>(new CommandDefinition(
            RentabilidadeQueries.CodUsur, new { matricula }, commandTimeout: FolegoDoCadastro, cancellationToken: cancellationToken));
    }

    public async Task<IReadOnlyList<string>> ObterFornecedoresExclusivosAsync(IReadOnlyList<string> filiais, CancellationToken cancellationToken)
    {
        if (filiais.Count == 0) return [];

        // Bind posicional, na ordem dos :filialN. Número, como a 9815 escreve (in (7)): filial que não é número é erro do
        // pedido, e o PedidoRentabilidade já a recusou antes de chegar aqui.
        var parametros = new DynamicParameters();
        for (var i = 0; i < filiais.Count; i++)
            parametros.Add($"filial{i}", decimal.Parse(filiais[i], NumberStyles.None, CultureInfo.InvariantCulture), DbType.Decimal);

        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
        var codigos = await conexao.QueryAsync<string?>(new CommandDefinition(
            RentabilidadeQueries.FornecedoresExclusivos(filiais.Count), parametros,
            commandTimeout: FolegoDoCadastro, cancellationToken: cancellationToken));
        // Nulo vira vazio, e o ComExclusivoResolvido o recusa (ver ObterLiberadosAsync).
        return codigos.Select(c => c ?? "").ToList();
    }

    public Task<decimal?> ObterPercentualDespesasAsync(string sql, CancellationToken cancellationToken) =>
        ComTempoLimiteAsync<decimal?>(async () =>
        {
            using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
            using var comando = CriarComandoDaApuracao(conexao, sql);
            using var cancelamento = cancellationToken.Register(comando.Cancel);
            using var leitor = await comando.ExecuteReaderAsync(cancellationToken);
            ArredondarNumeroLongo(leitor);
            // A 9815 (UBase.pas:15284-15297) usa a primeira linha; sem linha, "0" — que o serviço decide, pelo null.
            if (!await leitor.ReadAsync(cancellationToken) || await leitor.IsDBNullAsync(0, cancellationToken)) return null;
            // GetDecimal, como a apuração: o SQL do %Desp é uma divisão sem ROUND, e o NUMBER passa das 28 casas do decimal; com o
            // ArredondarNumeroLongo do leitor (ligado após o ExecuteReader; na conexão aberta o ODP.NET lança ORA-50090) o ODP.NET arredonda em vez de lançar.
            return leitor.GetDecimal(0);
        }, cancellationToken);

    public Task<IReadOnlyList<object?[]>> ApurarAsync(string sql, IReadOnlyList<Coluna> colunas, CancellationToken cancellationToken) =>
        ComTempoLimiteAsync(async () =>
        {
            using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
            // Sem bind (decisão 1 do plano): o SQL chega montado, com os valores já validados como literais.
            using var comando = CriarComandoDaApuracao(conexao, sql);
            using var cancelamento = cancellationToken.Register(comando.Cancel);
            using var leitor = await comando.ExecuteReaderAsync(cancellationToken);
            ArredondarNumeroLongo(leitor);
            return await LerLinhasAsync(leitor, colunas, cancellationToken, _limiteDeLinhas, comando.Cancel);
        }, cancellationToken);

    /// <summary>
    /// O <c>commandTimeout</c> do ODP.NET chega como <see cref="OperationCanceledException"/> ou como ORA-01013, o mesmo código de um
    /// cancelamento. Com o token NÃO cancelado ninguém pediu para parar: é tempo limite, e sai sempre como
    /// <see cref="OperationCanceledException"/>, que é o que o serviço trata. Com o token cancelado — pela pessoa, ou pela outra
    /// consulta, que falhou — o erro segue como veio.
    /// </summary>
    private static async Task<T> ComTempoLimiteAsync<T>(Func<Task<T>> consulta, CancellationToken cancellationToken)
    {
        try
        {
            return await consulta();
        }
        catch (OracleException e) when (e.Number == CanceladoNoOracle && !cancellationToken.IsCancellationRequested)
        {
            throw new OperationCanceledException("A consulta passou do tempo limite (ORA-01013).", e);
        }
    }

    /// <summary>
    /// Comando do próprio ODP.NET, e não o <c>ExecuteReaderAsync</c> do Dapper: o do Dapper devolve um <c>DbWrappedReader</c>, que
    /// esconde o <see cref="OracleDataReader"/> — e é nele que <c>SuppressGetDecimalInvalidCastException</c> se liga.
    /// </summary>
    private static DbCommand CriarComandoDaApuracao(IDbConnection conexao, string sql)
    {
        var comando = ((DbConnection)conexao).CreateCommand();
        comando.CommandText = sql;
        comando.CommandTimeout = FolegoDaApuracao;
        if (comando is OracleCommand oracle) oracle.BindByName = false;
        return comando;
    }

    public async Task<IReadOnlyList<ItemDeBusca>> BuscarAsync(
        string dimensao, string termo, AcessosDaRentabilidade acessos, CancellationToken cancellationToken)
    {
        if (RentabilidadeQueries.RestricaoDe(dimensao) is not { } restricao) return [];

        var valorDaRestricao = ValorDaRestricao(restricao, acessos);
        var sql = RentabilidadeQueries.Busca(dimensao, restrita: valorDaRestricao is not null)
            ?? throw new InvalidOperationException($"A lupa \"{dimensao}\" não tem consulta.");

        // Bind posicional: a ordem dos Add é a dos marcadores (:restricao, :termo1, :termo2, :termo3).
        var parametros = new DynamicParameters();
        if (valorDaRestricao is { } valor) parametros.Add("restricao", valor);
        parametros.Add("termo1", termo);
        parametros.Add("termo2", termo);
        parametros.Add("termo3", termo);

        using var conexao = await _conexoes.CriarConexaoAsync(cancellationToken);
        var linhas = await conexao.QueryAsync<LinhaDeBusca>(new CommandDefinition(
            sql, parametros, commandTimeout: FolegoDoCadastro, cancellationToken: cancellationToken));
        return linhas.Select(l => new ItemDeBusca(l.Codigo ?? "", l.Nome ?? "")).ToList();
    }

    /// <summary>
    /// O valor do <c>:restricao</c> da lupa; <c>null</c> = a sessão tem o acesso, e a lupa é a livre. Sem o acesso, a lupa só
    /// mostra o que o usuário pode filtrar: sem o 10, os fornecedores do PCLIB 3 (pela matrícula, na subconsulta); sem o 21, a
    /// própria matrícula como comprador; sem o 22, o próprio código de RCA (0 se não é RCA, e a lupa volta vazia).
    /// </summary>
    public static int? ValorDaRestricao(RestricaoDaBusca restricao, AcessosDaRentabilidade acessos) => restricao switch
    {
        RestricaoDaBusca.Fornecedores when !acessos.TodosFornecedores => acessos.Matricula,
        RestricaoDaBusca.Compradores when !acessos.TodosCompradores => acessos.Matricula,
        RestricaoDaBusca.Rcas when !acessos.TodosRcas => acessos.CodUsur,
        _ => null,
    };

    /// <summary>Uma linha da lupa como o Dapper a lê (classe com <c>init</c>, não record posicional).</summary>
    private sealed class LinhaDeBusca
    {
        public string? Codigo { get; init; }
        public string? Nome { get; init; }
    }

    /// <summary>
    /// Lê as linhas da apuração: uma célula por coluna de <paramref name="colunas"/>, achada pelo NOME — o Oracle devolve o alias
    /// em maiúsculas (<c>Perc_Desc</c> vem <c>PERC_DESC</c>), por isso sem diferenciar caixa. Coluna do SQL fora da lista não sai
    /// (é assim que o custo some sem o acesso 15: o SQL da 9815 ainda projeta o CMV). Coluna da lista fora do SQL é erro de
    /// montagem, e lança dizendo qual.
    ///
    /// <para>Número sai <see cref="decimal"/> (o NUMBER do Oracle, sem passar por <c>double</c>); data, texto ISO — sem a hora
    /// quando é meia-noite; nulo, <c>null</c>. Pública e estática para o teste ler um <c>DataTable</c> sem banco.</para>
    /// </summary>
    /// <param name="limite">quantas linhas cabem (<see cref="OpcoesDaRentabilidade.LimiteDeLinhas"/>); <c>0</c> = sem limite. Na primeira
    /// a mais, chama <paramref name="aoPassarDoLimite"/> — o cancelamento do comando — e lança <see cref="LimiteDeLinhasException"/>.</param>
    public static async Task<IReadOnlyList<object?[]>> LerLinhasAsync(
        DbDataReader leitor, IReadOnlyList<Coluna> colunas, CancellationToken cancellationToken, int limite = 0, Action? aoPassarDoLimite = null)
    {
        var porNome = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        for (var i = 0; i < leitor.FieldCount; i++) porNome.TryAdd(leitor.GetName(i), i);

        var indices = colunas.Select(c => porNome.TryGetValue(c.Chave, out var i)
                ? i
                : throw new InvalidOperationException($"A apuração não trouxe a coluna {c.Chave}."))
            .ToArray();

        var linhas = new List<object?[]>();
        while (await leitor.ReadAsync(cancellationToken))
        {
            if (limite > 0 && linhas.Count == limite)
            {
                aoPassarDoLimite?.Invoke();
                throw new LimiteDeLinhasException(limite);
            }
            var linha = new object?[indices.Length];
            for (var j = 0; j < indices.Length; j++) linha[j] = Valor(leitor, indices[j]);
            linhas.Add(linha);
        }
        return linhas;
    }

    private static object? Valor(DbDataReader leitor, int i)
    {
        if (leitor.IsDBNull(i)) return null;
        if (leitor.GetFieldType(i) == typeof(decimal)) return leitor.GetDecimal(i);
        return leitor.GetValue(i) switch
        {
            string texto => texto,
            DateTime data => data.TimeOfDay == TimeSpan.Zero
                ? data.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)
                : data.ToString("yyyy-MM-ddTHH:mm:ss", CultureInfo.InvariantCulture),
            decimal d => d,
            int or long or short or byte or double or float => Convert.ToDecimal(leitor.GetValue(i), CultureInfo.InvariantCulture),
            var outro => Convert.ToString(outro, CultureInfo.InvariantCulture),
        };
    }

    /// <summary>
    /// O NUMBER do Oracle guarda até 38 dígitos; o <see cref="decimal"/>, 28 ou 29. As colunas sem <c>ROUND</c> da 9815 — o preço
    /// médio é uma divisão — passam disso, e o ODP.NET lançaria <see cref="InvalidCastException"/> ao ler a linha. Com esta marca, ligada no
    /// leitor (na conexão aberta o ODP.NET lança ORA-50090), ele arredonda para o que cabe no <see cref="decimal"/>: a 28ª casa não aparece em tela nenhuma, e o Delphi lia o mesmo
    /// valor como <c>Double</c>, com 15 dígitos.
    ///
    /// <para>Lança se o leitor não é um <see cref="OracleDataReader"/> (por exemplo, o <c>DbWrappedReader</c> do Dapper): falhar em
    /// silêncio deixava o estouro voltar só em produção. Pública e estática para o teste provar o lançamento sem banco.</para>
    /// </summary>
    public static void ArredondarNumeroLongo(DbDataReader leitor)
    {
        if (leitor is not OracleDataReader oracle)
            throw new InvalidOperationException(
                $"A apuração precisa do leitor do ODP.NET para arredondar o NUMBER longo, e recebeu {leitor.GetType().Name}. " +
                "Não leia a apuração pelo ExecuteReaderAsync do Dapper: ele envolve o leitor.");
        oracle.SuppressGetDecimalInvalidCastException = true;
    }
}
