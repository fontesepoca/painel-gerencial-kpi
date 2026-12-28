#:project ../../../../api-new-kpi/api-new-kpi.csproj
#:property PublishAot=false

// sp27 — VÁRIAS FILIAIS na API, sem banco (01/12/2026).
// Spec docs/superpowers/specs/2026-12-01-simulador-varias-filiais-design.md; plano, Tarefas 2 e 3.
// Cada filial usa a região do SEU vínculo; o SQL recebe os pares num bind de texto.
//   B — o serviço: região de cada filial, recusas (vazia, não numérica, 11, sem vínculo, duas
//       regiões, escolhida com várias), deduplicação e a resposta com os pares e os totais.
//   A — o texto dos pares (',7:90,27:12,') e das filiais (',7,27,').
//
// Rode da RAIZ do repositório:
//   dotnet run docs/rotinas/simulador-preco/validacao/sp27_varias_filiais_na_api.cs -p:BaseOutputPath="$TEMP/sp27/"

using Epoca.Kpi.Api.Application.Features.SimuladorPreco;
using Epoca.Kpi.Api.Application.Features.SimuladorPreco.Dtos;
using Epoca.Kpi.Api.Domain.Entities;
using Epoca.Kpi.Api.Domain.Interfaces;
using Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

var falhas = 0;
void Conferir(string afirmacao, bool condicao)
{
    Console.WriteLine($"  {(condicao ? "ok   " : "FALHA")} {afirmacao}");
    if (!condicao) falhas++;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("A — os pares filial:região e a lista de filiais");
{
    FilialRegiao[] duas = [new("7", 90), new("27", 12)];
    Conferir("pares de duas filiais", ParesFilialRegiao.Pares(duas) == ",7:90,27:12,");
    Conferir("filiais de duas filiais", ParesFilialRegiao.Filiais(duas) == ",7,27,");
    Conferir("uma filial só", ParesFilialRegiao.Pares([new("7", 90)]) == ",7:90," && ParesFilialRegiao.Filiais([new("7", 90)]) == ",7,");
    Conferir("filial com espaços sai sem eles", ParesFilialRegiao.Pares([new(" 7 ", 90)]) == ",7:90,");
    Conferir("ordem pela filial como NÚMERO (27 depois de 7)",
        ParesFilialRegiao.Pares([new("27", 12), new("7", 90)]) == ",7:90,27:12,");
    var vazia = false;
    try { ParesFilialRegiao.Pares([]); } catch (ArgumentException) { vazia = true; }
    Conferir("lista vazia é erro de programação (o serviço recusa antes)", vazia);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// B — o serviço: cada filial com a região do SEU vínculo; recusas; resposta com os pares.
const int Matricula = 5476;
static VinculoDeRegiao V(string filial, decimal regiao, string status = "A") =>
    new() { CodFilial = filial, NumRegiao = regiao, NomeRegiao = $"R{regiao}", StatusRegiao = status };
VinculoDeRegiao[] Cadastro() => [V("7", 90), V("27", 12), V("24", 3), V("12", 1, "I")];
(SimuladorPrecoService, RepositorioFalso) Montar(params VinculoDeRegiao[] v)
{
    var repo = new RepositorioFalso(v.Length == 0 ? Cadastro() : v);
    return (new SimuladorPrecoService(repo), repo);
}
int[] Fornecedor = [815];
SimuladorPrecoFiltroDto F(string[] filiais, int? regiao = null) => new(filiais, Fornecedor, NumRegiao: regiao);

Console.WriteLine("B — o serviço com várias filiais");
{
    var (s, repo) = Montar();
    var r = await s.ConsultarAsync(F(["27", "7"]), Matricula);
    Conferir("Ok com duas filiais", r.Sucesso);
    Conferir("o repositório recebeu F7→90 e F27→12, em ordem de filial",
        repo.Pedidos.Count == 1 && repo.Pedidos[0].SequenceEqual([new FilialRegiao("7", 90), new FilialRegiao("27", 12)]));
    Conferir("a resposta traz as regiões das duas filiais, na ordem",
        r.Valor!.Regioes.Select(x => $"{x.CodFilial}:{x.NumRegiao}").SequenceEqual(["7:90", "27:12"]));
    Conferir("TotalItens = produtos e TotalLinhas = linhas (do repositório)",
        r.Valor.Pagina.TotalItens == RepositorioFalso.Produtos && r.Valor.TotalLinhas == RepositorioFalso.Linhas);

    var (s2, repo2) = Montar();
    var rep = await s2.ConsultarAsync(F(["7", "07", " 7 "]), Matricula);
    Conferir("\"7\", \"07\" e \" 7 \" são a mesma filial: um par só, com o código do vínculo",
        rep.Sucesso && repo2.Pedidos[0].SequenceEqual([new FilialRegiao("7", 90)]));

    var (s3, repo3) = Montar();
    var vazia = await s3.ConsultarAsync(F([]), Matricula);
    var nula = await s3.ConsultarAsync(new SimuladorPrecoFiltroDto(null!, Fornecedor), Matricula);
    Conferir("lista vazia: \"Escolha ao menos uma filial.\"", vazia.Erro == "Escolha ao menos uma filial.");
    Conferir("lista nula: a mesma mensagem", nula.Erro == "Escolha ao menos uma filial.");
    var enorme = await s3.ConsultarAsync(F(["99999999999"]), Matricula);
    Conferir("filial com número enorme: \"Escolha uma filial.\" (e não erro 500)", enorme.Erro == "Escolha uma filial.");
    var letra = await s3.ConsultarAsync(F(["7", "X"]), Matricula);
    Conferir("filial que não é número: \"Escolha uma filial.\"", letra.Erro == "Escolha uma filial.");
    var onze = await s3.ConsultarAsync(F(Enumerable.Range(1, 11).Select(i => i.ToString()).ToArray()), Matricula);
    Conferir("11 filiais: \"Mais de 10 filiais: divida a consulta.\"", onze.Erro == "Mais de 10 filiais: divida a consulta.");
    Conferir("nenhuma dessas recusas leu o banco", repo3.LeiturasDeVinculos == 0 && repo3.Pedidos.Count == 0);

    var (s4, repo4) = Montar();
    var semVinculo = await s4.ConsultarAsync(F(["7", "99"]), Matricula);
    Conferir("uma filial sem vínculo recusa a consulta inteira, nomeando a filial",
        semVinculo.Erro == "Você não tem região vinculada na filial 99. O vínculo é feito na TAB_REG_PR_FILIAL.");
    var escolhida = await s4.ConsultarAsync(F(["7", "27"], 3), Matricula);
    Conferir("região escolhida com várias filiais: recusa",
        escolhida.Erro == "Com várias filiais, cada uma usa a região do seu vínculo.");
    Conferir("nenhuma foi à consulta pesada", repo4.Pedidos.Count == 0);

    var (s5, repo5) = Montar();
    var umaEscolhida = await s5.ConsultarAsync(F(["7"], 3), Matricula);
    Conferir("uma filial com região escolhida (ativa): o par usa a escolhida",
        umaEscolhida.Sucesso && repo5.Pedidos[0].SequenceEqual([new FilialRegiao("7", 3)])
        && umaEscolhida.Valor!.Regioes.Single().NumRegiao == 3);

    var (s6, _) = Montar(V("7", 90), V("7", 91), V("27", 12));
    var duasRegioes = await s6.ConsultarAsync(F(["27", "7"]), Matricula);
    Conferir("filial com duas regiões: a recusa de hoje, nomeando a filial",
        duasRegioes.Erro!.StartsWith("Mais de uma região vinculada na filial 7 (90, 91)."));
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("C — fora de linha (02/12/2026): o pedido sem o campo é \"Não\"");
{
    var (s, repo) = Montar();
    await s.ConsultarAsync(F(["7"]), Matricula);
    await s.ConsultarAsync(new SimuladorPrecoFiltroDto(["7"], Fornecedor, IncluirForaDeLinha: true), Matricula);
    Conferir("sem o campo: não inclui; com true: inclui", repo.Inclusoes.SequenceEqual([false, true]));
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
Console.WriteLine("D — o Relatório Pré-Compra (15/12/2026): todos os produtos, o teto e os lotes de produtos");
{
    var (s, repo) = Montar();
    repo.ProdutosDoRelatorio = 250;
    var r = await s.GerarRelatorioAsync(F(["7"]), Matricula);
    Conferir("250 produtos: Ok, com as 250 linhas", r.Sucesso && r.Valor!.Linhas.Count == 250);
    // A LEITURA ÚNICA (23/12/2026, spec relatorio-mais-rapido): antes, uma consulta a cada 100 produtos.
    Conferir("a impressão lê os produtos numa consulta só, do tamanho do teto (1000)",
        repo.Paginas.SequenceEqual([(1, 1000)]));
    Conferir("os produtos saem na ordem da consulta, sem repetir",
        r.Valor!.Linhas.Select(l => l.CodProd).SequenceEqual(Enumerable.Range(100001, 250).Select(i => (decimal)i)));
    await s.ConsultarAsync(new SimuladorPrecoFiltroDto(["7"], Fornecedor, Pagina: 2), Matricula);
    Conferir("a GRADE continua de 100 em 100, uma consulta por página", repo.Paginas[^1] == (2, 100));

    var (sTeto, repoTeto) = Montar();
    repoTeto.ProdutosDoRelatorio = 1000;
    var noTeto = await sTeto.GerarRelatorioAsync(F(["7"]), Matricula);
    Conferir("1000 produtos, exatamente o teto: Ok, os 1000, numa consulta só",
        noTeto.Sucesso && noTeto.Valor!.Linhas.Count == 1000 && repoTeto.Paginas.Count == 1);
    Conferir("o SQL da 9815 recebe só os produtos da grade (e não o fornecedor inteiro), uma vez",
        repo.PedidosDeExtras.Count == 1
        && repo.PedidosDeExtras[0].Order().SequenceEqual(Enumerable.Range(100001, 250).Select(i => (decimal)i)));
    Conferir("os extras voltam ligados às linhas (o que a grade não trouxe sai)", r.Valor!.Extras.Count == 250);

    var (s2, _) = Montar();
    var mil = await s2.GerarRelatorioAsync(F(["7"]), Matricula);
    Conferir("sem produtos na grade: nem vai ao SQL da 9815", mil.Sucesso && mil.Valor!.Extras.Count == 0);

    // Os lotes do bind de texto (o repositório usa esta função).
    var milCodigos = Enumerable.Range(0, 1000).Select(i => 9_000_000m + i).ToList();
    var lotes = RelatorioPreCompraQueries.LotesDeProdutos([.. milCodigos, .. milCodigos.Take(5)]);
    Conferir("1000 códigos de 7 dígitos: mais de um lote, cada um até 4000 e entre vírgulas",
        lotes.Count > 1 && lotes.All(l => l.Length <= RelatorioPreCompraQueries.TamanhoDoLoteDeProdutos && l.StartsWith(',') && l.EndsWith(',')));
    Conferir("nenhum código partido nem repetido entre os lotes",
        lotes.SelectMany(l => l.Split(',', StringSplitOptions.RemoveEmptyEntries)).Select(decimal.Parse).SequenceEqual(milCodigos));
    Conferir("lista vazia: nenhum lote", RelatorioPreCompraQueries.LotesDeProdutos([]).Count == 0);

    var (s3, repo3) = Montar();
    repo3.ProdutosDoRelatorio = 1001;
    var demais = await s3.GerarRelatorioAsync(F(["7"]), Matricula);
    Conferir("1001 produtos: \"Mais de 1000 produtos: filtre a consulta para imprimir.\"",
        demais.Erro == "Mais de 1000 produtos: filtre a consulta para imprimir.");
    Conferir("a recusa vem na leitura dos produtos, sem o SQL da 9815 nem o dos fornecedores",
        repo3.Pedidos.Count == 1 && repo3.PedidosDeExtras.Count == 0 && repo3.LeiturasDeFornecedores == 0);
}

Console.WriteLine();
Console.WriteLine(falhas == 0 ? "sp27 (API): todas as conferências passaram." : $"sp27 (API): {falhas} FALHA(S).");
return falhas == 0 ? 0 : 1;

/// <summary>Guarda os pares de cada consulta pesada; devolve uma página vazia com totais fixos.</summary>
sealed class RepositorioFalso(IReadOnlyList<VinculoDeRegiao> vinculos) : ISimuladorPrecoRepository
{
    public const int Produtos = 7;
    public const int Linhas = 13;
    public int LeiturasDeVinculos { get; private set; }
    public List<IReadOnlyList<FilialRegiao>> Pedidos { get; } = [];
    public List<bool> Inclusoes { get; } = [];
    /// <summary>A página e o tamanho de cada consulta de produtos.</summary>
    public List<(int Pagina, int Tamanho)> Paginas { get; } = [];

    public Task<IReadOnlyList<VinculoDeRegiao>> ObterVinculosDeRegiaoAsync(int matricula, CancellationToken cancellationToken = default)
    {
        LeiturasDeVinculos++;
        return Task.FromResult(vinculos);
    }

    /// <summary>Com valor, a consulta pagina de verdade: N produtos (códigos 100001…) na filial 7.</summary>
    public int ProdutosDoRelatorio { get; set; }
    public List<IReadOnlyList<decimal>> PedidosDeExtras { get; } = [];
    public int LeiturasDeFornecedores { get; private set; }

    public Task<(IReadOnlyList<ProdutoSimulado> Itens, int TotalProdutos, int TotalLinhas)> ConsultarPaginaAsync(
        IReadOnlyList<FilialRegiao> pares, bool incluirForaDeLinha, IReadOnlyList<int>? fornecedores, int matricula, int pagina, int produtosPorPagina,
        string? busca, IReadOnlyList<string>? classes, IReadOnlyList<string>? codigos, bool tresEntradas = false, CancellationToken cancellationToken = default)
    {
        Pedidos.Add(pares);
        Inclusoes.Add(incluirForaDeLinha);
        Paginas.Add((pagina, produtosPorPagina));
        if (ProdutosDoRelatorio > 0)
        {
            var de = (pagina - 1) * produtosPorPagina;
            var itens = Enumerable.Range(de + 1, Math.Max(0, Math.Min(produtosPorPagina, ProdutosDoRelatorio - de)))
                .Select(i => new ProdutoSimulado { CodFilial = "7", CodProd = 100000 + i, CodFornec = 815 })
                .ToList();
            return Task.FromResult<(IReadOnlyList<ProdutoSimulado>, int, int)>((itens, ProdutosDoRelatorio, ProdutosDoRelatorio));
        }
        return Task.FromResult<(IReadOnlyList<ProdutoSimulado>, int, int)>(([], Produtos, Linhas));
    }

    public Task<IReadOnlyList<ExtraDoRelatorio>> ObterExtrasDoRelatorioAsync(
        IReadOnlyList<FilialRegiao> pares, IReadOnlyList<int> fornecedores, IReadOnlyList<decimal> produtos, CancellationToken cancellationToken = default)
    {
        PedidosDeExtras.Add(produtos);
        // Mais um produto que a grade não trouxe: o serviço tem de descartá-lo.
        IReadOnlyList<ExtraDoRelatorio> extras = produtos.Append(999999m)
            .Select(c => new ExtraDoRelatorio { CodFilial = "7", CodProd = c })
            .ToList();
        return Task.FromResult(extras);
    }

    public Task<ResumoLido> ObterResumoDoFornecedorAsync(
        int codFornec, IReadOnlyList<FilialRegiao> pares, CancellationToken cancellationToken = default) =>
        Task.FromResult(new ResumoLido([], [], [], []));

    public Task<IReadOnlyList<FornecedorDoRelatorio>> ObterFornecedoresDoRelatorioAsync(
        IReadOnlyList<int> fornecedores, CancellationToken cancellationToken = default)
    {
        LeiturasDeFornecedores++;
        return Task.FromResult<IReadOnlyList<FornecedorDoRelatorio>>([]);
    }

    public Task<(IReadOnlyList<ParteDoTermo> Filiais, IReadOnlyList<ParteDoTermo> Fornecedores)> ObterPartesDoTermoAsync(
        IReadOnlyList<string> filiais, IReadOnlyList<int> fornecedores, CancellationToken cancellationToken = default) =>
        throw new NotSupportedException("A sp27 não usa.");

    public Task<IReadOnlyList<MunicipioDaFilial>> ObterMunicipioDaFilialAsync(string codFilial, CancellationToken cancellationToken = default) =>
        throw new NotSupportedException("A sp27 não usa.");
}
