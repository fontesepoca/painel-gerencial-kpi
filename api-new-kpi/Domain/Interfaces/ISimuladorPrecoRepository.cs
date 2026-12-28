using Epoca.Kpi.Api.Domain.Entities;

namespace Epoca.Kpi.Api.Domain.Interfaces;

/// <summary>Leitura do simulador de preço. Nenhuma escrita: a simulação vive na tela.</summary>
public interface ISimuladorPrecoRepository
{
    /// <summary>
    /// As regiões do comprador na <c>TAB_REG_PR_FILIAL</c>, uma linha por filial, sem as de
    /// região nula (spec 2026-11-25-simulador-regiao-pelo-vinculo-do-comprador).
    /// </summary>
    /// <param name="matricula">De quem está logado, vinda do token.</param>
    Task<IReadOnlyList<VinculoDeRegiao>> ObterVinculosDeRegiaoAsync(
        int matricula,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// UMA PÁGINA dos produtos das filiais, cada uma com a sua região (várias filiais, 01/12/2026), com o preço de compra que o próprio SQL
    /// escolhe (<c>:PCOMPRA</c> nulo — spec A3), já filtrada e ordenada pelo Oracle (spec
    /// 2026-11-24-simulador-paginacao-no-backend).
    /// </summary>
    /// <param name="pares">Cada filial com a região que vale para ela: a do vínculo do comprador (<see cref="ObterVinculosDeRegiaoAsync"/>) ou, com uma filial só, outra ativa do cadastro dele — já conferidas pelo serviço. Ao menos uma.</param>
    /// <param name="incluirForaDeLinha">Falso = só os em linha (filial e cadastro); verdadeiro = todos (02/12/2026).</param>
    /// <param name="fornecedores">Códigos de fornecedor. Nulo traz todos (spec 2026-11-24-simulador-varios-fornecedores).</param>
    /// <param name="matricula">De quem está logado: decide a liberação na <c>PCLIB</c> (D3).</param>
    /// <param name="pagina">De 1 em diante.</param>
    /// <param name="produtosPorPagina">Quantos PRODUTOS por página, com todas as filiais de cada um.</param>
    /// <param name="busca">Código exato ou trecho da descrição. Nulo ou vazio = sem busca.</param>
    /// <param name="classes">Classes de venda. Nulo = sem filtro de classe.</param>
    /// <param name="codigos">Códigos de produto ("só simulados"). Nulo = sem esse filtro.</param>
    /// <param name="tresEntradas">Verdadeiro = lê no PCMOV a média das 3 últimas entradas de compra (18/12/2026).</param>
    /// <returns>As linhas da página e os totais de produtos e de linhas que passaram nos filtros.</returns>
    Task<(IReadOnlyList<ProdutoSimulado> Itens, int TotalProdutos, int TotalLinhas)> ConsultarPaginaAsync(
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
        CancellationToken cancellationToken = default);

    /// <summary>
    /// A validade mais próxima do que há em estoque (28/12/2026), dos <paramref name="produtos"/> nas
    /// <paramref name="filiais"/>. Só leitura, e só vem linha de quem tem data. <b>Pode falhar sem que o resto do
    /// banco falhe</b>: a view lê outro banco. Quem chama decide o que fazer sem ela.
    /// </summary>
    Task<IReadOnlyList<VencimentoDoProduto>> ObterProximosVencimentosAsync(
        IReadOnlyList<string> filiais,
        IReadOnlyList<decimal> produtos,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Os campos do Relatório Pré-Compra que a grade não tem, dos <paramref name="produtos"/> da
    /// grade nas filiais dos pares (plano 2026-12-15). Só leitura. Os lotes que cabem num bind são
    /// assunto do repositório.
    /// </summary>
    Task<IReadOnlyList<ExtraDoRelatorio>> ObterExtrasDoRelatorioAsync(
        IReadOnlyList<FilialRegiao> pares,
        IReadOnlyList<int> fornecedores,
        IReadOnlyList<decimal> produtos,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// O resumo de UM fornecedor no Relatório Pré-Compra (spec 2026-12-18): faturamento e verbas do data
    /// mart, estoque por tributação, impostos dos 3 meses e o giro para os meses de estoque em
    /// quantidade. Fornecedor inteiro nas filiais dos pares (R1). Só leitura.
    /// </summary>
    Task<ResumoLido> ObterResumoDoFornecedorAsync(
        int codFornec,
        IReadOnlyList<FilialRegiao> pares,
        CancellationToken cancellationToken = default);

    /// <summary>O cabeçalho de cada fornecedor no Relatório Pré-Compra. Só leitura.</summary>
    Task<IReadOnlyList<FornecedorDoRelatorio>> ObterFornecedoresDoRelatorioAsync(
        IReadOnlyList<int> fornecedores,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// O município (código IBGE e UF) da filial, pela ligação nome + UF da <c>PCFILIAL</c> com a
    /// <c>PCCIDADE</c> (D11, sp20). Devolve todas as linhas que casarem: nenhuma ou mais de uma é
    /// o serviço que recusa, com a mensagem da spec.
    /// </summary>
    Task<IReadOnlyList<MunicipioDaFilial>> ObterMunicipioDaFilialAsync(
        string codFilial,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// As partes do Termo de Negociação: as filiais (<c>PCFILIAL</c>) e os fornecedores
    /// (<c>PCFORNEC</c>) pedidos. Código sem cadastro simplesmente não vem; lista vazia não vai ao banco.
    /// </summary>
    Task<(IReadOnlyList<ParteDoTermo> Filiais, IReadOnlyList<ParteDoTermo> Fornecedores)> ObterPartesDoTermoAsync(
        IReadOnlyList<string> filiais,
        IReadOnlyList<int> fornecedores,
        CancellationToken cancellationToken = default);
}
