using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade;

/// <summary>
/// A apuração de um período, lida conforme o banco a entrega (ESPECIFICACAO_MUITAS_LINHAS §4.1): os passos 6 a 9 do
/// <see cref="RentabilidadeService"/>. O <see cref="AbrirAsync"/> vai até a primeira linha, quando já se sabe tudo o que o cabeçalho leva; o
/// <see cref="LinhasAsync"/> entrega todas e soma o total. As linhas não ficam guardadas aqui.
/// </summary>
/// <param name="cancellationToken">vale para a leitura inteira.</param>
public sealed class LeituraDoPeriodo(
    IRentabilidadeRepository repositorio, RegrasDaBase regras, OpcoesDaRentabilidade opcoes, OpcoesDeParalelismo? paralelismo,
    PedidoRentabilidade pedido, AcessosDaRentabilidade acessos, DateOnly hoje, CancellationToken cancellationToken) : IAsyncDisposable
{
    private readonly CancellationTokenSource _parada = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
    private IAsyncEnumerator<object?[]>? _linhas;
    private bool _temLinha;
    private Func<object?[], object?[]> _comoNaGrade = lida => lida;
    private RodapeDaRentabilidade _rodape = new([]);

    /// <summary>As de agrupamento e as métricas que a sessão vê; como o %Desp e a data do estoque, só depois do <see cref="AbrirAsync"/>.</summary>
    public IReadOnlyList<Coluna> Colunas { get; private set; } = [];

    /// <summary><c>null</c> sem o acesso 17.</summary>
    public decimal? PercentualDespesas { get; private set; }

    /// <summary><c>null</c> quando o estoque não entra.</summary>
    public DateOnly? EstoqueApuradoEm { get; private set; }

    /// <summary>Roda as consultas até a primeira linha chegar. Devolve se há alguma.</summary>
    /// <param name="enquantoAbre">vale só até a primeira linha: é o de quem roda outra consulta junto, para uma que falhe parar a outra.</param>
    public async Task<bool> AbrirAsync(CancellationToken enquantoAbre)
    {
        // 6. O %Desp, só com o acesso 17, antes da apuração (como na 9815). NULL segue null até o montador, que escreve
        //    "PERC_LB - 0" (sPercDesp := '0', UBase.pas:15284-15297); na tela, o percentual é 0. Em paralelo, ele não
        //    entra no SQL: fica para o passo 9, e o LB_DE é calculado aqui.
        var sqlDoPercentual = acessos.VeDespesas ? regras.Aplicar(PercentualDeDespesas.Montar(pedido)) : null;
        var emParalelo = sqlDoPercentual is not null && opcoes.PercentualEmParalelo;
        decimal? percentual = null;
        if (sqlDoPercentual is not null && !emParalelo)
            percentual = await repositorio.ObterPercentualDespesasAsync(sqlDoPercentual, enquantoAbre);

        // 7 e 8. O SQL, com o "hoje" (decide entre pcest e pchistest) e as regras da base da sessão.
        var consulta = MontadorRentabilidade.Montar(pedido, acessos, hoje, new OpcoesDaMontagem(percentual, emParalelo, Hint(), regras.DescontaCbsIbs));
        var sql = regras.Aplicar(consulta.Sql);

        // 9. A apuração: as colunas de agrupamento (texto) e as métricas que a sessão vê, lidas por nome.
        Colunas =
        [
            .. pedido.Agrupamentos.SelectMany(d => d.Colunas.Select((nome, i) =>
                new Coluna(nome, CatalogoDeDimensoes.TituloDaColuna(d, i), TipoDeColuna.Texto, 0, null))),
            .. consulta.Colunas,
        ];
        EstoqueApuradoEm = consulta.EstoqueApuradoEm;
        _rodape = new RodapeDaRentabilidade(Colunas);
        if (emParalelo)
            percentual = await AbrirComOPercentualAsync(sqlDoPercentual!, sql, enquantoAbre);
        else
            await AbrirLinhasAsync(sql, Colunas, enquantoAbre);

        // Com as 3 casas que o SQL recebeu ("0.000"): a tela mostra o número que entrou no %LB−%DE, não a divisão inteira.
        PercentualDespesas = acessos.VeDespesas ? LbMenosDespesas.Arredondar(percentual ?? 0m) : null;
        return _temLinha;
    }

    /// <summary>As linhas, com uma célula por coluna, na ordem do banco. Cada uma entra no total ao passar.</summary>
    public async IAsyncEnumerable<object?[]> LinhasAsync()
    {
        for (; _temLinha; _temLinha = await _linhas!.MoveNextAsync())
        {
            var linha = _comoNaGrade(_linhas!.Current);
            _rodape.Somar(linha);
            yield return linha;
        }
    }

    /// <summary>O total das linhas que já passaram.</summary>
    public object?[] Total() => _rodape.Fechar();

    /// <summary>Fecha a consulta, onde ela estiver.</summary>
    public async ValueTask DisposeAsync()
    {
        if (_linhas is not null) await _linhas.DisposeAsync();
        _parada.Dispose();
    }

    private async Task<bool> AbrirLinhasAsync(string sql, IReadOnlyList<Coluna> lidas, CancellationToken enquantoAbre)
    {
        using var ligacao = enquantoAbre.Register(_parada.Cancel);
        _linhas = repositorio.ApurarAsync(sql, lidas, _parada.Token).GetAsyncEnumerator(_parada.Token);
        return _temLinha = await _linhas.MoveNextAsync();
    }

    /// <summary>
    /// O %Desp e a apuração ao mesmo tempo (<see cref="AoMesmoTempo"/>), cada um na própria conexão, e o LB_DE calculado aqui.
    /// </summary>
    private async Task<decimal?> AbrirComOPercentualAsync(string sqlDoPercentual, string sql, CancellationToken enquantoAbre)
    {
        // A conta precisa da RECEITA_LIQUIDA e do PERC_LB, que a sessão pode não ver (acesso 15): o que faltar é lido no fim
        // da linha e não vai ao resultado.
        List<Coluna> lidas = [.. Colunas.Where(c => c.Chave != "LB_DE")];
        lidas.AddRange(CatalogoDeColunas.Metricas.Where(m => m.Chave is "RECEITA_LIQUIDA" or "PERC_LB" && !lidas.Any(c => c.Chave == m.Chave)));

        var (desp, _) = await AoMesmoTempo.ExecutarAsync(
            ct => repositorio.ObterPercentualDespesasAsync(sqlDoPercentual, ct),
            ct => AbrirLinhasAsync(sql, lidas, ct),
            enquantoAbre);

        int receita = lidas.FindIndex(c => c.Chave == "RECEITA_LIQUIDA"), lb = lidas.FindIndex(c => c.Chave == "PERC_LB");
        var origem = Colunas.Select(c => lidas.FindIndex(l => l.Chave == c.Chave)).ToArray(); // -1 = o LB_DE
        _comoNaGrade = lida =>
        {
            object? lbDe = lida[receita] is decimal rl && lida[lb] is decimal percLb ? LbMenosDespesas.Calcular(rl, percLb, desp ?? 0m) : null;
            return Array.ConvertAll(origem, i => i < 0 ? lbDe : lida[i]);
        };
        return desp;
    }

    /// <summary>
    /// O hint do faturamento: sai quando o período toca <see cref="OpcoesDaRentabilidade.MesesParaParalelizar"/> meses-calendário
    /// ou mais; vai preso às tabelas do faturamento, com o grau e o liga/desliga do <see cref="OpcoesDeParalelismo"/>.
    /// </summary>
    private string Hint()
    {
        var meses = (pedido.Fim.Year - pedido.Inicio.Year) * 12 + pedido.Fim.Month - pedido.Inicio.Month + 1;
        return paralelismo is not null && opcoes.MesesParaParalelizar > 0 && meses >= opcoes.MesesParaParalelizar
            ? paralelismo.HintPara(meses, BlocosDaRentabilidade.ApelidosDoFaturamento)
            : "";
    }
}
