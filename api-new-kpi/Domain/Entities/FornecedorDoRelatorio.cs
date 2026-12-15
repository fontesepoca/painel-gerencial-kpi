namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>
/// O cabeçalho de um fornecedor no Relatório Pré-Compra: contato, telefones e o prazo de
/// pagamento (o "Pz Pgto" da 9815 = descrição do plano de pagamento do cadastro).
/// </summary>
public class FornecedorDoRelatorio
{
    public decimal CodFornec { get; init; }
    public string Fornecedor { get; init; } = string.Empty;
    public string? Contato { get; init; }
    public string? TelRep { get; init; }
    public string? TelFab { get; init; }
    public string? PrazoPagamento { get; init; }
}
