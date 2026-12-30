#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// sp94 — a TRAVA DA MARGEM na gravação do pré-pedido, sem banco (22/12/2026).
// Spec docs/superpowers/specs/2026-12-22-simulador-trava-da-margem-design.md. Sem o item 17 da rotina
// 201, um item com margem menor que a da PCTABPR é recusado com 403 e nada é gravado.
//   A — a regra: abaixo, igual, acima, zero, negativa, sem linha na tabela, 6 casas.
//   B — com a permissão: passa, e nem lê a tabela.
//   C — item de antes da trava (sem margem).
//   D — a região: a do vínculo do comprador, ou outra ativa do cadastro dele.
//   E — a mensagem com muitos itens, e a ordem das conferências.
//
// Rode da RAIZ do repositório:
//   dotnet run docs/rotinas/simulador-preco/validacao/sp94_trava_da_margem_na_api.cs -p:BaseOutputPath="$TEMP/sp94/"

using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Features.SimuladorPreco;
using Epoca.Kpi.Api.Application.Features.SimuladorPreco.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;

var falhas = 0;
void Conferir(string afirmacao, bool condicao, string? detalhe = null)
{
    Console.WriteLine($"  {(condicao ? "ok   " : "FALHA")} {afirmacao}{(condicao || detalhe is null ? "" : $"   [{detalhe}]")}");
    if (!condicao) falhas++;
}

const int Fornecedor = 234;
static ItemDoPrePedidoDto Item(int produto, decimal? margem, int? regiao = 90, string filial = "7") =>
    new(produto, filial, 10, null, 0, new EsperadoDoItemDto(5, 5, 0, 0), margem, regiao);

async Task<(Result<RespostaDaGravacaoDto> R, PrePedidoFalso Repo)> Gravar(
    decimal? piso, bool pode, params ItemDoPrePedidoDto[] itens)
{
    var repo = new PrePedidoFalso { Piso = piso };
    var servico = new PrePedidoService(repo, new SimuladorFalso());
    var prazos = itens.Select(i => i.CodFilial).Distinct().Select(f => new PrazoDaFilialDto(f, 156)).ToList();
    // O termo de negociação é obrigatório desde 30/12/2026 (spec 2026-12-29); aqui, só o mínimo que bate com o item.
    var termos = itens.GroupBy(i => i.CodFilial).Select(g => new TermoDoPedidoDto(
        g.Key, new CenarioDoTermoDto("2026", "2026 Oficial RFB", false, null, null), null, null,
        g.Select(i => new ItemNegociadoDto { CodProd = i.CodProd, QtdComprada = i.Qtd, CustoCompra = 5, CustoSemSt = 5 }).ToList())).ToList();
    var r = await servico.GravarAsync(
        new GravarPrePedidoRequest(Fornecedor, prazos, null, itens, "Epoca", Termos: termos), 5476, "PEDRO VB", new HashSet<string> { "7", "27" }, pode);
    return (r, repo);
}

bool Gravou((Result<RespostaDaGravacaoDto> R, PrePedidoFalso Repo) x) =>
    x.R.Sucesso && x.R.Valor!.Tipo == "gravado" && x.Repo.Gravacoes == 1;
bool Barrou((Result<RespostaDaGravacaoDto> R, PrePedidoFalso Repo) x) =>
    x.R.Falha && x.R.TipoErro == ResultErrorType.Proibido && x.Repo.Gravacoes == 0;

Console.WriteLine("A — sem a permissão");
{
    var abaixo = await Gravar(17m, false, Item(66632, 10.5m));
    Conferir("10,5% com piso 17%: 403, nada gravado", Barrou(abaixo), abaixo.R.Erro);
    Conferir("a mensagem diz produto, filial, margem, piso e a permissão",
        abaixo.R.Erro is { } e && e.Contains("66632") && e.Contains("filial 7") && e.Contains("10,5%") && e.Contains("17%") && e.Contains("item 17 da rotina 201"),
        abaixo.R.Erro);
    Conferir("igual ao piso: grava", Gravou(await Gravar(17m, false, Item(66632, 17m))));
    Conferir("acima do piso: grava", Gravou(await Gravar(17m, false, Item(66632, 30m))));
    Conferir("piso zero, margem zero: grava (D2)", Gravou(await Gravar(0m, false, Item(66632, 0m))));
    Conferir("piso zero, margem negativa: 403 (D2)", Barrou(await Gravar(0m, false, Item(66632, -1m))));
    Conferir("produto sem linha na PCTABPR: o piso é zero", Gravou(await Gravar(null, false, Item(66632, 0m))) && Barrou(await Gravar(null, false, Item(66632, -0.5m))));
    Conferir("a tabela subiu depois (17 no carrinho, 18 hoje): 403", Barrou(await Gravar(18m, false, Item(66632, 17m))));
    Conferir("diferença depois da 6ª casa não conta (o navegador corta o número)", Gravou(await Gravar(17.12345678901234567m, false, Item(66632, 17.123456789012346m))));
    Conferir("diferença na 6ª casa conta", Barrou(await Gravar(17.123457m, false, Item(66632, 17.123456m))));
    Conferir("um item bom e um ruim: nada é gravado", Barrou(await Gravar(17m, false, Item(66632, 17m), Item(66633, 16m))));
}

Console.WriteLine("B — com a permissão");
{
    var com = await Gravar(17m, true, Item(66632, 1m));
    Conferir("margem 1% com piso 17%: grava", Gravou(com), com.R.Erro);
    Conferir("nem lê a tabela", com.Repo.LeiturasDaMargem.Count == 0);
    Conferir("item sem margem (carrinho antigo): grava", Gravou(await Gravar(17m, true, Item(66632, null, null))));
}

Console.WriteLine("C — item de antes da trava");
{
    var antigo = await Gravar(17m, false, Item(66632, null));
    Conferir("sem margem e sem permissão: 403, pede para adicionar de novo",
        Barrou(antigo) && antigo.R.Erro!.Contains("66632") && antigo.R.Erro.Contains("dicione"), antigo.R.Erro);
}

Console.WriteLine("D — a região do piso");
{
    var vinculo = await Gravar(17m, false, Item(66632, 17m, null));
    Conferir("sem região: usa a do vínculo da filial (90)", vinculo.Repo.LeiturasDaMargem.SequenceEqual([(66632, 90)]));
    var outra = await Gravar(17m, false, Item(66632, 17m, 12));
    Conferir("outra região ativa do cadastro dele (12): vale, e o piso é o dela", Gravou(outra) && outra.Repo.LeiturasDaMargem.SequenceEqual([(66632, 12)]));
    var alheia = await Gravar(0m, false, Item(66632, 17m, 55));
    Conferir("região que não é do comprador: recusa sem gravar", alheia.R.Falha && alheia.Repo.Gravacoes == 0 && alheia.R.Erro!.Contains("55"), alheia.R.Erro);
    var inativa = await Gravar(0m, false, Item(66632, 17m, 1));
    Conferir("região inativa: recusa sem gravar", inativa.R.Falha && inativa.Repo.Gravacoes == 0);
    var duas = await Gravar(17m, false, Item(66632, 17m, 90), Item(66632, 17m, 12, "27"));
    Conferir("duas filiais: cada item com a região dele", Gravou(duas) && duas.Repo.LeiturasDaMargem.SequenceEqual([(66632, 90), (66632, 12)]));
}

Console.WriteLine("E — mensagem e ordem");
{
    var muitos = await Gravar(17m, false, Enumerable.Range(1, 8).Select(n => Item(70000 + n, 5m)).ToArray());
    Conferir("8 itens abaixo: mostra 5 e diz \"mais 3\"",
        Barrou(muitos) && muitos.R.Erro!.Contains("70005") && !muitos.R.Erro.Contains("70006") && muitos.R.Erro.Contains("mais 3"), muitos.R.Erro);
    var alheio = await Gravar(17m, false, Item(66632, 5m, 90, "99"));
    Conferir("filial fora do token vem antes: nem lê a margem", alheio.R.TipoErro == ResultErrorType.Proibido && alheio.R.Erro!.Contains("99") && alheio.Repo.LeiturasDaMargem.Count == 0);
}

Console.WriteLine(falhas == 0 ? "\n✓ sp94 (API) passou" : $"\n✗ sp94 (API): {falhas} falha(s)");
return falhas == 0 ? 0 : 1;

/// <summary>A conta de cada item bate sempre; o piso é um só. Conta as leituras e as gravações.</summary>
sealed class PrePedidoFalso : IPrePedidoRepository
{
    public decimal? Piso { get; init; }
    public int Gravacoes { get; private set; }
    public List<(int CodProd, int NumRegiao)> LeiturasDaMargem { get; } = [];

    public Task<IReadOnlyList<decimal?>> MargensDaTabelaAsync(
        IReadOnlyList<(int CodProd, int NumRegiao)> itens, CancellationToken cancellationToken = default)
    {
        LeiturasDaMargem.AddRange(itens);
        return Task.FromResult<IReadOnlyList<decimal?>>(itens.Select(_ => Piso).ToList());
    }

    public Task<bool> PlanoExisteAsync(int codPlPag, CancellationToken cancellationToken = default) => Task.FromResult(true);

    public Task<IReadOnlyList<ContaDoItemPrePedido?>> ContasAsync(
        IReadOnlyList<(int CodProd, string CodFilial, decimal? NetDigitado, decimal PercIpi)> itens, CancellationToken cancellationToken = default) =>
        Task.FromResult<IReadOnlyList<ContaDoItemPrePedido?>>(itens
            .Select(i => (ContaDoItemPrePedido?)new ContaDoItemPrePedido { CodProd = i.CodProd, CodFornecProduto = 234, Custo = 5, Net = 5 })
            .ToList());

    public Task<ResultadoDaGravacao?> GravarAsync(
        CabecalhoPrePedidoNovo cabecalho, IReadOnlyList<ItemPrePedidoNovo> itens, IReadOnlyList<PrazoPrePedidoNovo> prazos,
        IReadOnlyList<TermoPrePedidoNovo> termos, CancellationToken cancellationToken = default)
    {
        Gravacoes++;
        return Task.FromResult<ResultadoDaGravacao?>(new ResultadoDaGravacao(ResultadoDaGravacao.Gravado, 1, "L"));
    }

    private static NotSupportedException NaoUsa() => new("A sp94 não usa.");
    public Task<IReadOnlyList<PlanoDePagamento>> PlanosDePagamentoAsync(CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<(bool Existe, int? CodParcela)> PlanoDoFornecedorAsync(int codFornec, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<(IReadOnlyList<LinhaDaListaPrePedido> Linhas, int Total)> ListaAsync(
        DateOnly de, DateOnly ate, long? numero, IReadOnlyList<string> filiais, int pagina, int tamanho, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<IReadOnlyList<ItemDaListaPrePedido>> ItensAsync(long numero, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<bool> VisivelAsync(long numero, IReadOnlyList<string> filiais, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<ResultadoDaExportacao?> ExportarAsync(long numero, int matricula, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<CabecalhoDoPrePedido?> CabecalhoAsync(long numero, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<ImpedimentosDoPrePedido> ImpedimentosAsync(long numero, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<ResultadoDoCancelamento?> CancelarAsync(long numero, int matricula, string motivo, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<IReadOnlyList<string>> FiliaisDosItensAsync(long numero, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<IReadOnlyList<PrazoDoPrePedido>> PrazosAsync(IReadOnlyList<long> numeros, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<IReadOnlyList<TermoDoPrePedido>> TermosAsync(long numero, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<DadosDaImpressao?> ImpressaoAsync(long numero, CancellationToken cancellationToken = default) => throw NaoUsa();
}

/// <summary>O cadastro do comprador: filial 7 na região 90, filial 27 na 12, e a 1 inativa.</summary>
sealed class SimuladorFalso : ISimuladorPrecoRepository
{
    public Task<IReadOnlyList<VinculoDeRegiao>> ObterVinculosDeRegiaoAsync(int matricula, CancellationToken cancellationToken = default) =>
        Task.FromResult<IReadOnlyList<VinculoDeRegiao>>(
        [
            new() { CodFilial = "7", NumRegiao = 90, StatusRegiao = "A" },
            new() { CodFilial = "27", NumRegiao = 12, StatusRegiao = "A" },
            new() { CodFilial = "12", NumRegiao = 1, StatusRegiao = "I" },
        ]);

    private static NotSupportedException NaoUsa() => new("A sp94 não usa.");
    public Task<(IReadOnlyList<ProdutoSimulado> Itens, int TotalProdutos, int TotalLinhas)> ConsultarPaginaAsync(
        IReadOnlyList<FilialRegiao> pares, bool incluirForaDeLinha, IReadOnlyList<int>? fornecedores, int matricula, int pagina, int produtosPorPagina,
        string? busca, IReadOnlyList<string>? classes, IReadOnlyList<string>? codigos, bool tresEntradas = false, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<IReadOnlyList<ExtraDoRelatorio>> ObterExtrasDoRelatorioAsync(
        IReadOnlyList<FilialRegiao> pares, IReadOnlyList<int> fornecedores, IReadOnlyList<decimal> produtos, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<ResumoLido> ObterResumoDoFornecedorAsync(int codFornec, IReadOnlyList<FilialRegiao> pares, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<IReadOnlyList<FornecedorDoRelatorio>> ObterFornecedoresDoRelatorioAsync(IReadOnlyList<int> fornecedores, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<(IReadOnlyList<ParteDoTermo> Filiais, IReadOnlyList<ParteDoTermo> Fornecedores)> ObterPartesDoTermoAsync(
        IReadOnlyList<string> filiais, IReadOnlyList<int> fornecedores, CancellationToken cancellationToken = default) =>
        Task.FromResult<(IReadOnlyList<ParteDoTermo>, IReadOnlyList<ParteDoTermo>)>(([], []));
    public Task<IReadOnlyList<VencimentoDoProduto>> ObterProximosVencimentosAsync(
        IReadOnlyList<string> filiais, IReadOnlyList<decimal> produtos, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<IReadOnlyList<MunicipioDaFilial>> ObterMunicipioDaFilialAsync(string codFilial, CancellationToken cancellationToken = default) => throw NaoUsa();
}
