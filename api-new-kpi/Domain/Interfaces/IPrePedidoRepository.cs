using Epoca.Kpi.Api.Domain.Entities;

namespace Epoca.Kpi.Api.Domain.Interfaces;

/// <summary>
/// O pré-pedido da pré-compra (spec docs/superpowers/specs/2026-12-11-simulador-gravar-pre-pedido-design.md).
/// Lê <c>PC*</c> e escreve só nas <c>TAB_PRE_PEDIDO_*</c>.
/// </summary>
public interface IPrePedidoRepository
{
    /// <summary>Os planos de pagamento, pelo código.</summary>
    Task<IReadOnlyList<PlanoDePagamento>> PlanosDePagamentoAsync(CancellationToken cancellationToken = default);

    /// <summary>
    /// O <c>PCFORNEC.CODPARCELA</c> do fornecedor. <c>existe</c> falso = o fornecedor não está no
    /// cadastro; <c>codParcela</c> nulo = ele não tem plano.
    /// </summary>
    Task<(bool Existe, int? CodParcela)> PlanoDoFornecedorAsync(int codFornec, CancellationToken cancellationToken = default);

    /// <summary>Se o plano existe e não foi excluído.</summary>
    Task<bool> PlanoExisteAsync(int codPlPag, CancellationToken cancellationToken = default);

    /// <summary>
    /// A margem de cada produto na <c>PCTABPR</c> da região, na ordem recebida (trava da margem, spec
    /// 2026-12-22). Nulo = o produto não tem linha na região. Só leitura.
    /// </summary>
    Task<IReadOnlyList<decimal?>> MargensDaTabelaAsync(
        IReadOnlyList<(int CodProd, int NumRegiao)> itens,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// A conta de cada item com o <c>PCEST</c> de hoje, na ordem recebida. Nulo = o produto não tem
    /// cadastro ou <c>PCEST</c> na filial.
    /// </summary>
    Task<IReadOnlyList<ContaDoItemPrePedido?>> ContasAsync(
        IReadOnlyList<(int CodProd, string CodFilial, decimal? NetDigitado, decimal PercIpi)> itens,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Grava cabeçalho, itens, prazos e termos numa transação só, chama a STP e devolve o número e a posição. Com
    /// <c>Substitui</c> (etapa 4): trava o antigo antes, e o antigo vira 'D' depois da STP, na mesma transação.
    /// Escreve só nas <c>TAB_PRE_PEDIDO_*</c>. Devolve <c>null</c> quando o banco está ocupado
    /// (a 3ª <c>ORA-00001</c> seguida ou o tempo limite do comando): nada foi gravado e dá para
    /// tentar de novo.
    /// </summary>
    Task<ResultadoDaGravacao?> GravarAsync(
        CabecalhoPrePedidoNovo cabecalho,
        IReadOnlyList<ItemPrePedidoNovo> itens,
        IReadOnlyList<PrazoPrePedidoNovo> prazos,
        IReadOnlyList<TermoPrePedidoNovo> termos,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Uma página da lista da 9815 (etapa 3, spec 7.1): pré-pedidos com item numa das filiais, lançados
    /// entre as datas, e com o número, se informado (D18). Devolve as linhas e o total de linhas.
    /// </summary>
    Task<(IReadOnlyList<LinhaDaListaPrePedido> Linhas, int Total)> ListaAsync(
        DateOnly de,
        DateOnly ate,
        long? numero,
        IReadOnlyList<string> filiais,
        int pagina,
        int tamanho,
        CancellationToken cancellationToken = default);

    /// <summary>Os itens de todas as filiais, por filial e item (spec 7.2).</summary>
    Task<IReadOnlyList<ItemDaListaPrePedido>> ItensAsync(long numero, CancellationToken cancellationToken = default);

    /// <summary>Se o pré-pedido tem item numa das filiais (D4).</summary>
    Task<bool> VisivelAsync(long numero, IReadOnlyList<string> filiais, CancellationToken cancellationToken = default);

    /// <summary>
    /// Exporta o pré-pedido para a <c>PCSUGESTAOCOMPRAC/I</c> numa transação (etapa 3, spec 7.3) e o marca
    /// <c>'E'</c>. Devolve <c>null</c> quando o banco está ocupado (a 3ª <c>ORA-00001</c> seguida ou o tempo
    /// limite): nada foi exportado e dá para tentar de novo.
    /// </summary>
    Task<ResultadoDaExportacao?> ExportarAsync(long numero, int matricula, CancellationToken cancellationToken = default);

    // ── Etapa 4: alterar e cancelar ──

    /// <summary>O cabeçalho do pré-pedido, sem filtro de período; nulo se não existe. Só leitura.</summary>
    Task<CabecalhoDoPrePedido?> CabecalhoAsync(long numero, CancellationToken cancellationToken = default);

    /// <summary>Os impedimentos de alterar que estão nos itens (D18). Só leitura.</summary>
    Task<ImpedimentosDoPrePedido> ImpedimentosAsync(long numero, CancellationToken cancellationToken = default);

    /// <summary>
    /// Cancela o pré-pedido numa transação: trava o cabeçalho, confere Liberado ou Exportado e grava
    /// quem, quando, 'C' e o motivo. Devolve <c>null</c> quando o banco está ocupado (tempo limite,
    /// ORA-01013, ORA-00060): nada foi gravado e dá para tentar de novo.
    /// </summary>
    Task<ResultadoDoCancelamento?> CancelarAsync(long numero, int matricula, string motivo, CancellationToken cancellationToken = default);

    /// <summary>As filiais dos itens do pré-pedido, aparadas (D17). Só leitura.</summary>
    Task<IReadOnlyList<string>> FiliaisDosItensAsync(long numero, CancellationToken cancellationToken = default);

    /// <summary>
    /// Os planos por filial dos pré-pedidos (prazo por filial, spec 2026-12-16), na ordem de número e de
    /// filial. Lista vazia devolve vazio sem ir ao banco. Só leitura.
    /// </summary>
    Task<IReadOnlyList<PrazoDoPrePedido>> PrazosAsync(IReadOnlyList<long> numeros, CancellationToken cancellationToken = default);

    /// <summary>
    /// Os termos de negociação gravados com o pré-pedido (spec 2026-12-29), na ordem do <c>NROTERMO</c>. Vazio no
    /// pré-pedido da 9815 e no da web de antes desta função. Só leitura.
    /// </summary>
    Task<IReadOnlyList<TermoDoPrePedido>> TermosAsync(long numero, CancellationToken cancellationToken = default);

    /// <summary>
    /// O que a folha do pré-pedido precisa (spec 2026-12-17-simulador-imprimir-pre-pedido): cabeçalho,
    /// itens e contatos das filiais, numa conexão só. Nulo sem cabeçalho. Só leitura; quem chama confere
    /// a visibilidade antes.
    /// </summary>
    Task<DadosDaImpressao?> ImpressaoAsync(long numero, CancellationToken cancellationToken = default);
}
