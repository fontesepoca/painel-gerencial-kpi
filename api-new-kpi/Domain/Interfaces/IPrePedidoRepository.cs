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
    /// A conta de cada item com o <c>PCEST</c> de hoje, na ordem recebida. Nulo = o produto não tem
    /// cadastro ou <c>PCEST</c> na filial.
    /// </summary>
    Task<IReadOnlyList<ContaDoItemPrePedido?>> ContasAsync(
        IReadOnlyList<(int CodProd, string CodFilial, decimal? NetDigitado, decimal PercIpi)> itens,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Grava cabeçalho e itens numa transação só, chama a STP e devolve o número e a posição.
    /// Escreve só nas <c>TAB_PRE_PEDIDO_*</c>. Devolve <c>null</c> quando o banco está ocupado
    /// (a 3ª <c>ORA-00001</c> seguida ou o tempo limite do comando): nada foi gravado e dá para
    /// tentar de novo.
    /// </summary>
    Task<(long CodPrePedido, string Posicao)?> GravarAsync(
        CabecalhoPrePedidoNovo cabecalho,
        IReadOnlyList<ItemPrePedidoNovo> itens,
        CancellationToken cancellationToken = default);
}
