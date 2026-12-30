#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// sp113 (API) — o TERMO GRAVADO com o pré-pedido, sem banco (30/12/2026).
// Spec docs/superpowers/specs/2026-12-29-simulador-alterar-com-as-escolhas-e-termo-gravado-design.md, seções 6 a 9.
//   A — grava: uma linha por termo, na ordem das filiais, com as partes lidas do cadastro pela API.
//   B — recusas: cada uma sem gravar nada (seção 7).
//   C — ida e volta: o que entrou no JSON volta igual na alteração, campo a campo.
//   D — impressão: sem margem, sem percentuais e sem parâmetros (T12); os motivos de não imprimir (T13).
//
// Rode da RAIZ do repositório:
//   dotnet run docs/rotinas/simulador-preco/validacao/sp113_termo_gravado_na_api.cs -p:BaseOutputPath="$TEMP/sp113/"

using System.Text.Json;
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
var filiais = new HashSet<string> { "7", "27" };

// O item do pré-pedido e o do termo com os mesmos números: a conta do banco falso é custo 5, NET 4, ST 1, IPI 0,25.
static ItemDoPrePedidoDto Item(int produto, string filial = "7", decimal? net = null) =>
    new(produto, filial, 10, net, 5, new EsperadoDoItemDto(5, 4, 1, 0.25m), 17, 90);
static ItemNegociadoDto Negociado(int produto, bool netDigitado = false) => new()
{
    CodProd = produto, Descricao = "CREME DENTAL ÇÃO 90G", QtdComprada = 10, QtdBonificada = 2.5m, BonifGeraCredito = true,
    CustoCompra = 5, CustoSemSt = 4, VlStEntrada = 1, PercIpi = 5, VlIpi = 0.25m, PercFreteFob = 1.5m,
    VerbaPct = 3, SellInPct = 2, SellOutPct = 1.5m, BaseVerba = "NET", VerbaFixa = 0.1234567891m, VerbaUnit = 0.2434m, RegimeSimples = false,
    Ncm = "33061000", Cst = "000", CClassTrib = "000001", SituacaoRfb = "Tributação integral",
    PercIcmsEnt = 12, PercBaseRedEnt = 0, VlSt = 0.9876m, PerPis = -1.65m, PerCofins = 7.6m,
    PercIva = 45.5m, PercAliqInt = 18, PercAliqExt = 12, EfetivaCbs = 11.2m, EfetivaIbsUf = 0.05m, EfetivaIbsMun = 0.05m,
    CustoNet = 3.141593m, CreditoUnit = 0.9m, IcmsUnit = 0.6m, PisUnit = 0.07m, CofinsUnit = 0.33m, BaseCreditoUnit = 3,
    Escolhas = new EscolhasDoItemDto(
        netDigitado,
        new PercentuaisTrocadosDto { PercIcmsEnt = 12, Margem = 13.5m },
        0.9876m),
};
static TermoDoPedidoDto Termo(string filial, params ItemNegociadoDto[] itens) => new(
    filial,
    new CenarioDoTermoDto("2027", "2027 Ref. TCU", true, new ParametrosDoCenarioDto(11.2m, 0.05m, 0.05m, false, 1), 20),
    new RegiaoDoTermoDto(90, "MG INTERIOR"),
    new CondicoesDoTermoDto("MARIA", "28/35/42 dias", "CIF", "2026-12-30", "2026-12-31"),
    itens);

async Task<(Result<RespostaDaGravacaoDto> R, PrePedidoFalso Repo, SimuladorFalso Sim)> Gravar(
    ItemDoPrePedidoDto[] itens, TermoDoPedidoDto?[]? termos, long? substitui = null)
{
    var repo = new PrePedidoFalso();
    var sim = new SimuladorFalso();
    var servico = new PrePedidoService(repo, sim);
    var prazos = itens.Select(i => i.CodFilial).Distinct().Select(f => new PrazoDaFilialDto(f, 156)).ToList();
    var r = await servico.GravarAsync(
        new GravarPrePedidoRequest(Fornecedor, prazos, null, itens, "Epoca", substitui, termos!), 5476, "PEDRO VB", filiais, true);
    return (r, repo, sim);
}

async Task Recusa(string descricao, string trecho, ItemDoPrePedidoDto[] itens, params TermoDoPedidoDto?[]? termos)
{
    var x = await Gravar(itens, termos);
    Conferir($"recusa: {descricao}",
        x.R.Falha && x.R.TipoErro == ResultErrorType.Validacao && x.Repo.Termos is null && x.R.Erro!.Contains(trecho),
        x.R.Falha ? x.R.Erro : "gravou");
}

Console.WriteLine("A — grava");
{
    var x = await Gravar([Item(65118, "27"), Item(65118), Item(65119)],
        [Termo("27", Negociado(65118)), Termo("7", Negociado(65118), Negociado(65119))]);
    Conferir("gravou", x.R.Sucesso && x.R.Valor!.Tipo == "gravado", x.R.Erro);
    var t = x.Repo.Termos ?? [];
    Conferir("uma linha por termo, NROTERMO 1 e 2 na ordem das filiais (7 antes de 27)",
        t.Select(y => (y.NroTermo, y.CodFilial)).SequenceEqual([(1, "7"), (2, "27")]));
    using var j = JsonDocument.Parse(t[0].Dados);
    var raiz = j.RootElement;
    Conferir("versao 1", raiz.GetProperty("versao").GetInt32() == 1);
    Conferir("$.itens[*].codProd, qtdBonificada e verbaUnit, como a consulta da spec lê",
        raiz.GetProperty("itens").EnumerateArray().Select(i => i.GetProperty("codProd").GetInt32()).SequenceEqual([65118, 65119])
        && raiz.GetProperty("itens")[0].GetProperty("qtdBonificada").GetDecimal() == 2.5m
        && raiz.GetProperty("itens")[0].GetProperty("verbaUnit").GetDecimal() == 0.2434m);
    Conferir("o sell in e o sell out vão no JSON, cada um no seu campo",
        raiz.GetProperty("itens")[0].GetProperty("sellInPct").GetDecimal() == 2 && raiz.GetProperty("itens")[0].GetProperty("sellOutPct").GetDecimal() == 1.5m);
    var partes = raiz.GetProperty("partes");
    Conferir("as partes vêm do cadastro: a filial do termo, o fornecedor do pré-pedido e quem gravou",
        partes.GetProperty("comprador").GetProperty("razaoSocial").GetString() == "EPOCA 7"
        && partes.GetProperty("fornecedor").GetProperty("cnpj").GetString() == "111"
        && partes.GetProperty("nome").GetString() == "PEDRO VB");
    Conferir("lê as partes uma vez, só das filiais e do fornecedor do pré-pedido",
        x.Sim.LeiturasDePartes.Count == 1 && x.Sim.LeiturasDePartes[0] == "7,27|234", string.Join(" e ", x.Sim.LeiturasDePartes));
    Conferir("o texto vai em ASCII (o CLOB é na codificação do banco)", t[0].Dados.All(c => c < 128));

    using var j27 = JsonDocument.Parse(t[1].Dados);
    Conferir("filial sem cadastro (a 27): grava, e a parte dela fica de fora do JSON",
        !j27.RootElement.GetProperty("partes").TryGetProperty("comprador", out _) && j27.RootElement.GetProperty("partes").TryGetProperty("fornecedor", out _));

    var dois = await Gravar([Item(1), Item(2)], [Termo("7", Negociado(2)), Termo("7", Negociado(1))]);
    Conferir("dois termos na mesma filial: na ordem em que a tela mandou",
        dois.Repo.Termos is { Count: 2 } d && d[0].Dados.Contains("\"codProd\":2") && d[1].Dados.Contains("\"codProd\":1"));

    var antigo = Negociado(1) with { Escolhas = null, IcmsUnit = null, BaseCreditoUnit = null };
    var termoAntigo = Termo("7", antigo) with { Cenario = new CenarioDoTermoDto("2026", "2026 Oficial RFB", false, null, null) };
    var velho = await Gravar([Item(1)], [termoAntigo]);
    Conferir("item de carrinho antigo, sem escolhas nem parâmetros: grava sem eles",
        velho.R.Sucesso && !velho.Repo.Termos![0].Dados.Contains("escolhas") && !velho.Repo.Termos[0].Dados.Contains("parametros"), velho.R.Erro);
}

Console.WriteLine("B — recusa sem gravar");
{
    ItemDoPrePedidoDto[] um = [Item(1)];
    await Recusa("sem termos", "Recarregue a tela", um, null);
    await Recusa("lista de termos vazia", "Recarregue a tela", um, []);
    await Recusa("termo nulo", "termo", um, [null]);
    await Recusa("item do pré-pedido sem termo", "Produto 2, filial 7", [Item(1), Item(2)], Termo("7", Negociado(1)));
    await Recusa("item em dois termos", "dois termos", um, Termo("7", Negociado(1)), Termo("7", Negociado(1)));
    await Recusa("item de termo fora do pré-pedido", "Produto 9, filial 7", um, Termo("7", Negociado(1), Negociado(9)));
    await Recusa("o mesmo produto, em termo de outra filial", "filial 27", um, Termo("27", Negociado(1)));
    await Recusa("termo sem itens", "sem itens", um, Termo("7", Negociado(1)), Termo("7"));

    await Recusa("quantidade diferente da do item", "quantidade", um, Termo("7", Negociado(1) with { QtdComprada = 11 }));
    await Recusa("custo diferente", "custo", um, Termo("7", Negociado(1) with { CustoCompra = 5.000001m }));
    await Recusa("NET diferente", "NET", um, Termo("7", Negociado(1) with { CustoSemSt = 3.9m }));
    await Recusa("ST de entrada diferente", "ST de entrada", um, Termo("7", Negociado(1) with { VlStEntrada = 0 }));
    await Recusa("IPI em R$ diferente", "IPI", um, Termo("7", Negociado(1) with { VlIpi = 0 }));
    await Recusa("IPI % diferente", "IPI", um, Termo("7", Negociado(1) with { PercIpi = 6 }));
    await Recusa("NET digitado no termo e não no item", "NET digitado", um, Termo("7", Negociado(1, netDigitado: true)));

    var t = Termo("7", Negociado(1));
    var c = t.Condicoes!;
    await Recusa("representante com 101", "representante", um, t with { Condicoes = c with { Representante = new string('a', 101) } });
    await Recusa("frete com 101", "frete", um, t with { Condicoes = c with { FreteEntrega = new string('a', 101) } });
    await Recusa("prazo com 61", "prazo", um, t with { Condicoes = c with { Prazo = new string('a', 61) } });
    await Recusa("validade que não é data", "validade", um, t with { Condicoes = c with { ValidadeFim = "31/12/2026" } });
    await Recusa("cenário desconhecido", "cenário", um, t with { Cenario = t.Cenario! with { Id = "2050" } });
    await Recusa("sem cenário", "cenário", um, t with { Cenario = null });
    await Recusa("parâmetro fora da faixa", "parâmetros", um, t with { Cenario = t.Cenario! with { Parametros = t.Cenario.Parametros! with { FatorIcmsSt = 1.1m } } });
    await Recusa("crédito do Simples fora da faixa", "Simples", um, t with { Cenario = t.Cenario! with { CreditoSimples = 101 } });
    await Recusa("base da verba desconhecida", "base da verba", um, Termo("7", Negociado(1) with { BaseVerba = "OUTRA" }));
    await Recusa("bonificada negativa", "Produto 1, filial 7", um, Termo("7", Negociado(1) with { QtdBonificada = -1 }));
    await Recusa("sell in negativo", "Produto 1, filial 7", um, Termo("7", Negociado(1) with { SellInPct = -1 }));
    await Recusa("sell out negativo", "Produto 1, filial 7", um, Termo("7", Negociado(1) with { SellOutPct = -1 }));
    await Recusa("sell in absurdo", "Produto 1, filial 7", um, Termo("7", Negociado(1) with { SellInPct = 1001 }));
    await Recusa("sell out absurdo", "Produto 1, filial 7", um, Termo("7", Negociado(1) with { SellOutPct = 1001 }));
    await Recusa("percentual absurdo", "Produto 1, filial 7", um, Termo("7", Negociado(1) with { PercIcmsEnt = 1001 }));
    await Recusa("percentual trocado absurdo", "Produto 1, filial 7", um,
        Termo("7", Negociado(1) with { Escolhas = new EscolhasDoItemDto(false, new PercentuaisTrocadosDto { Margem = 5000 }, null) }));
    await Recusa("valor em R$ absurdo", "Produto 1, filial 7", um, Termo("7", Negociado(1) with { VerbaUnit = 99_999_999_999m }));
    await Recusa("texto comprido no item", "Produto 1, filial 7", um, Termo("7", Negociado(1) with { Descricao = new string('a', 201) }));

    var limite = await Gravar(um, [t with { Condicoes = new CondicoesDoTermoDto(new string('a', 100), new string('b', 60), new string('c', 100), "", null) }]);
    Conferir("no limite, e validade em branco: grava", limite.R.Sucesso, limite.R.Erro);
}

Console.WriteLine("C — ida e volta na alteração");
{
    var enviado = Termo("7", Negociado(1, netDigitado: true), Negociado(2) with
    {
        Escolhas = new EscolhasDoItemDto(false, null, null),
        Parametros = new ParametrosDoCenarioDto(9, 1, 0.5m, true, 0.9m),
        CreditoSimples = 15,
    });
    var x = await Gravar([Item(1, net: 4), Item(2)], [enviado]);
    Conferir("gravou", x.R.Sucesso, x.R.Erro);
    var r = await new PrePedidoService(x.Repo, new SimuladorFalso()).ObterAsync(44272, 5476, ["7", "27"]);
    var termos = r.Valor?.Termos ?? [];
    Conferir("volta um termo, com a filial", termos.Count == 1 && termos[0].CodFilial == "7");
    var opcoes = new JsonSerializerOptions(JsonSerializerDefaults.Web);
    string Texto(object? o) => JsonSerializer.Serialize(o, opcoes);
    Conferir("cenário, região e condições iguais aos enviados",
        Texto(termos[0].Cenario) == Texto(enviado.Cenario) && Texto(termos[0].Regiao) == Texto(enviado.Regiao)
        && Texto(termos[0].Condicoes) == Texto(enviado.Condicoes));
    Conferir("os itens iguais aos enviados, campo a campo, com as escolhas",
        Texto(termos[0].Itens) == Texto(enviado.Itens), Texto(termos[0].Itens));
    Conferir("a alteração não recebe CNPJ nem endereço: ela não usa", !Texto(r.Valor).Contains("cnpj", StringComparison.OrdinalIgnoreCase));

    var sem = await new PrePedidoService(new PrePedidoFalso(), new SimuladorFalso()).ObterAsync(44272, 5476, ["7", "27"]);
    Conferir("pré-pedido sem termo gravado: lista vazia", sem.Sucesso && sem.Valor!.Termos.Count == 0);
}

Console.WriteLine("D — impressão");
{
    async Task<(Result<TermosDoPrePedidoDto> R, string Texto)> Imprimir(PrePedidoFalso repo, string[]? token = null)
    {
        var r = await new PrePedidoService(repo, new SimuladorFalso()).TermosAsync(44272, token ?? ["7"]);
        return (r, r.Valor is null ? "" : JsonSerializer.Serialize(r.Valor, new JsonSerializerOptions(JsonSerializerDefaults.Web)));
    }

    var x = await Gravar([Item(1), Item(2, "27")], [Termo("7", Negociado(1)), Termo("27", Negociado(2))]);
    var (ok, texto) = await Imprimir(x.Repo);
    Conferir("todos os termos, sem motivo", ok.Sucesso && ok.Valor!.Motivo is null && ok.Valor.Termos.Count == 2, ok.Erro ?? ok.Valor?.Motivo);
    Conferir("número, posição e data de lançamento do pré-pedido",
        ok.Valor is { CodPrePedido: 44272, Posicao: "L" } v && v.DtLanc == new DateTime(2026, 12, 30, 10, 32, 0));
    Conferir("com as partes e o nome de quem gravou",
        ok.Valor!.Termos[0].Partes is { Nome: "PEDRO VB", Comprador.RazaoSocial: "EPOCA 7", Fornecedor.Cnpj: "111" });
    foreach (var proibido in new[] { "margem", "escolhas", "percIcmsSaid", "parametros", "creditoSimples", "netDigitado" })
    {
        Conferir($"não traz \"{proibido}\" (T12)", !texto.Contains(proibido, StringComparison.OrdinalIgnoreCase));
    }

    var (alheio, _) = await Imprimir(x.Repo, ["99"]);
    Conferir("pré-pedido sem item nas filiais do JWT: 404", alheio.Falha && alheio.TipoErro == ResultErrorType.NaoEncontrado);

    var (sem, _) = await Imprimir(new PrePedidoFalso());
    Conferir("sem registro: o motivo da spec",
        sem.Valor is { Motivo: "Sem termo gravado: pré-pedido da 9815 ou de antes desta função.", Termos.Count: 0 }, sem.Valor?.Motivo);

    const string Mudou = "Os itens mudaram na 9815 depois que o termo foi gravado.";
    async Task Muda(string descricao, Func<List<ItemDaListaPrePedido>, List<ItemDaListaPrePedido>> mudar)
    {
        var g = await Gravar([Item(1), Item(2, "27")], [Termo("7", Negociado(1)), Termo("27", Negociado(2))]);
        g.Repo.Gravados = mudar(g.Repo.Gravados);
        var (r, _) = await Imprimir(g.Repo);
        Conferir($"T13: {descricao}", r.Valor?.Motivo == Mudou && r.Valor.Termos.Count == 0, r.Valor?.Motivo);
    }
    static ItemDaListaPrePedido Copia(ItemDaListaPrePedido i, decimal? qtd = null, decimal? net = null, decimal? compra = null, int? prod = null) => new()
    {
        CodFilial = i.CodFilial, CodProd = prod ?? i.CodProd, QtPedida = qtd ?? i.QtPedida, PrNet = net ?? i.PrNet, PrCompra = compra ?? i.PrCompra,
    };
    await Muda("quantidade mudada", l => [Copia(l[0], qtd: 12), l[1]]);
    await Muda("preço mudado", l => [Copia(l[0], net: 4.5m), l[1]]);
    await Muda("preço final mudado (o IPI, por exemplo)", l => [Copia(l[0], compra: 6), l[1]]);
    await Muda("item apagado", l => [l[0]]);
    await Muda("item incluído", l => [.. l, Copia(l[0], prod: 3)]);
    await Muda("produto trocado", l => [Copia(l[0], prod: 3), l[1]]);

    var perto = await Gravar([Item(1)], [Termo("7", Negociado(1))]);
    perto.Repo.Gravados = [Copia(perto.Repo.Gravados[0], net: 4.0001m)];
    Conferir("o arredondamento da coluna (0,0001) não conta como mudança", (await Imprimir(perto.Repo)).R.Valor?.Motivo is null);
}

Console.WriteLine(falhas == 0 ? "\n✓ sp113 (API) passou" : $"\n✗ sp113 (API): {falhas} falha(s)");
return falhas == 0 ? 0 : 1;

/// <summary>Guarda o que o serviço mandou gravar e devolve na leitura, como o banco faria.</summary>
sealed class PrePedidoFalso : IPrePedidoRepository
{
    public IReadOnlyList<TermoPrePedidoNovo>? Termos { get; private set; }
    public List<ItemDaListaPrePedido> Gravados { get; set; } = [];

    public Task<ResultadoDaGravacao?> GravarAsync(
        CabecalhoPrePedidoNovo cabecalho, IReadOnlyList<ItemPrePedidoNovo> itens, IReadOnlyList<PrazoPrePedidoNovo> prazos,
        IReadOnlyList<TermoPrePedidoNovo> termos, CancellationToken cancellationToken = default)
    {
        Termos = termos;
        Gravados = itens.Select(i => new ItemDaListaPrePedido
        {
            CodFilial = i.CodFilial, CodProd = i.CodProd, QtPedida = i.QtPedida, PrNet = i.PrNet, PrCompra = i.PrCompra,
        }).ToList();
        return Task.FromResult<ResultadoDaGravacao?>(new ResultadoDaGravacao(ResultadoDaGravacao.Gravado, 44272, "L"));
    }

    public Task<IReadOnlyList<TermoDoPrePedido>> TermosAsync(long numero, CancellationToken cancellationToken = default) =>
        Task.FromResult<IReadOnlyList<TermoDoPrePedido>>((Termos ?? [])
            .Select(t => new TermoDoPrePedido { NroTermo = t.NroTermo, CodFilial = t.CodFilial, Dados = t.Dados }).ToList());

    public Task<bool> PlanoExisteAsync(int codPlPag, CancellationToken cancellationToken = default) => Task.FromResult(true);

    public Task<IReadOnlyList<ContaDoItemPrePedido?>> ContasAsync(
        IReadOnlyList<(int CodProd, string CodFilial, decimal? NetDigitado, decimal PercIpi)> itens, CancellationToken cancellationToken = default) =>
        Task.FromResult<IReadOnlyList<ContaDoItemPrePedido?>>(itens
            .Select(i => (ContaDoItemPrePedido?)new ContaDoItemPrePedido
            {
                CodProd = i.CodProd, CodFornecProduto = 234, Custo = 5, Net = 4, StEntrada = 1, Vlst4 = 1, VlIpi = 0.25m,
            })
            .ToList());

    public Task<bool> VisivelAsync(long numero, IReadOnlyList<string> filiais, CancellationToken cancellationToken = default) =>
        Task.FromResult(filiais.Contains("7"));
    public Task<CabecalhoDoPrePedido?> CabecalhoAsync(long numero, CancellationToken cancellationToken = default) =>
        Task.FromResult<CabecalhoDoPrePedido?>(new CabecalhoDoPrePedido
        {
            CodPrePedido = 44272, Posicao = "L", CodFornec = 234, CodPlPag = 156, DtLanc = new DateTime(2026, 12, 30, 10, 32, 0),
        });
    public Task<IReadOnlyList<ItemDaListaPrePedido>> ItensAsync(long numero, CancellationToken cancellationToken = default) =>
        Task.FromResult<IReadOnlyList<ItemDaListaPrePedido>>(Gravados);
    public Task<ImpedimentosDoPrePedido> ImpedimentosAsync(long numero, CancellationToken cancellationToken = default) =>
        Task.FromResult(new ImpedimentosDoPrePedido());
    public Task<IReadOnlyList<string>> FiliaisDosItensAsync(long numero, CancellationToken cancellationToken = default) =>
        Task.FromResult<IReadOnlyList<string>>(["7"]);
    public Task<IReadOnlyList<PrazoDoPrePedido>> PrazosAsync(IReadOnlyList<long> numeros, CancellationToken cancellationToken = default) =>
        Task.FromResult<IReadOnlyList<PrazoDoPrePedido>>([]);

    private static NotSupportedException NaoUsa() => new("A sp113 não usa.");
    public Task<IReadOnlyList<decimal?>> MargensDaTabelaAsync(IReadOnlyList<(int CodProd, int NumRegiao)> itens, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<IReadOnlyList<PlanoDePagamento>> PlanosDePagamentoAsync(CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<(bool Existe, int? CodParcela)> PlanoDoFornecedorAsync(int codFornec, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<(IReadOnlyList<LinhaDaListaPrePedido> Linhas, int Total)> ListaAsync(
        DateOnly de, DateOnly ate, long? numero, IReadOnlyList<string> filiais, int pagina, int tamanho, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<ResultadoDaExportacao?> ExportarAsync(long numero, int matricula, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<ResultadoDoCancelamento?> CancelarAsync(long numero, int matricula, string motivo, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<DadosDaImpressao?> ImpressaoAsync(long numero, CancellationToken cancellationToken = default) => throw NaoUsa();
}

/// <summary>O cadastro das partes: a filial 7 e o fornecedor 234. A filial 27 não tem cadastro.</summary>
sealed class SimuladorFalso : ISimuladorPrecoRepository
{
    public List<string> LeiturasDePartes { get; } = [];

    public Task<(IReadOnlyList<ParteDoTermo> Filiais, IReadOnlyList<ParteDoTermo> Fornecedores)> ObterPartesDoTermoAsync(
        IReadOnlyList<string> filiais, IReadOnlyList<int> fornecedores, CancellationToken cancellationToken = default)
    {
        LeiturasDePartes.Add($"{string.Join(",", filiais)}|{string.Join(",", fornecedores)}");
        return Task.FromResult<(IReadOnlyList<ParteDoTermo>, IReadOnlyList<ParteDoTermo>)>((
            [new ParteDoTermo { Codigo = "7 ", RazaoSocial = " EPOCA 7 ", Cnpj = "222", Cidade = "CONTAGEM", Uf = "MG" }],
            [new ParteDoTermo { Codigo = "234", RazaoSocial = "COLGATE", Cnpj = "111", PrazoPagamento = "28/35/42" }]));
    }

    public Task<IReadOnlyList<VinculoDeRegiao>> ObterVinculosDeRegiaoAsync(int matricula, CancellationToken cancellationToken = default) =>
        Task.FromResult<IReadOnlyList<VinculoDeRegiao>>([new() { CodFilial = "7", NumRegiao = 90, StatusRegiao = "A" }]);

    private static NotSupportedException NaoUsa() => new("A sp113 não usa.");
    public Task<(IReadOnlyList<ProdutoSimulado> Itens, int TotalProdutos, int TotalLinhas)> ConsultarPaginaAsync(
        IReadOnlyList<FilialRegiao> pares, bool incluirForaDeLinha, IReadOnlyList<int>? fornecedores, int matricula, int pagina, int produtosPorPagina,
        string? busca, IReadOnlyList<string>? classes, IReadOnlyList<string>? codigos, bool tresEntradas = false, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<IReadOnlyList<ExtraDoRelatorio>> ObterExtrasDoRelatorioAsync(
        IReadOnlyList<FilialRegiao> pares, IReadOnlyList<int> fornecedores, IReadOnlyList<decimal> produtos, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<ResumoLido> ObterResumoDoFornecedorAsync(int codFornec, IReadOnlyList<FilialRegiao> pares, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<IReadOnlyList<FornecedorDoRelatorio>> ObterFornecedoresDoRelatorioAsync(IReadOnlyList<int> fornecedores, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<IReadOnlyList<VencimentoDoProduto>> ObterProximosVencimentosAsync(
        IReadOnlyList<string> filiais, IReadOnlyList<decimal> produtos, CancellationToken cancellationToken = default) => throw NaoUsa();
    public Task<IReadOnlyList<MunicipioDaFilial>> ObterMunicipioDaFilialAsync(string codFilial, CancellationToken cancellationToken = default) => throw NaoUsa();
}
