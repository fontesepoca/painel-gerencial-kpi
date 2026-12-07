namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>
/// Uma parte do Termo de Negociação (spec 2026-12-03-pre-compra-carrinho-e-termo, 6.4): a filial
/// compradora (<c>PCFILIAL</c>) ou o fornecedor (<c>PCFORNEC</c>). Colunas conferidas pelo Gabriel
/// na sp36 (03/12/2026). Tudo texto e tudo pode vir nulo: um cadastro incompleto não impede o termo.
/// </summary>
public class ParteDoTermo
{
    public string? Codigo { get; init; }
    public string? RazaoSocial { get; init; }
    public string? Cnpj { get; init; }
    public string? Ie { get; init; }
    public string? Endereco { get; init; }
    public string? Numero { get; init; }
    public string? Bairro { get; init; }
    public string? Cep { get; init; }
    public string? Cidade { get; init; }
    public string? Uf { get; init; }

    /// <summary>Só do fornecedor: os dias de PRAZO1..PRAZO6, "30/60/90". A filial deixa nulo.</summary>
    public string? PrazoPagamento { get; init; }
}
