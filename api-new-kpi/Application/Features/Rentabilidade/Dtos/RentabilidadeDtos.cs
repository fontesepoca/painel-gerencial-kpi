using Epoca.Kpi.Api.Application.Features.Autenticacao;

namespace Epoca.Kpi.Api.Application.Features.Rentabilidade.Dtos;

/// <summary>
/// O pedido de apuração como chega da tela. Texto cru: quem o valida e normaliza é
/// <see cref="PedidoRentabilidade.De"/>.
/// </summary>
/// <param name="Filtros">chave da dimensão → texto digitado. Códigos separados por vírgula
/// ("197, 198"); no %ICMS, itens separados por <c>;</c> e decimal com vírgula ou ponto ("12,5; 7").</param>
/// <param name="FornecedorExclusivo">subopção do fornecedor principal; só vale com <c>fornecprinc</c> agrupado.</param>
public sealed record ApuracaoRentabilidadeDto(
    IReadOnlyList<string> Filiais, DateOnly? Inicio, DateOnly? Fim,
    string TipoAnalise,                    // faturamento | venda | so-devolucao | resultado
    IReadOnlyList<string> SituacaoVenda,   // [] | ["faturado"] | ["nao-faturado"] | os dois
    string ClienteEspecial,                // sim | nao | apenas
    bool FCont, bool DeduzirDevolucao, bool Ckt,
    IReadOnlyList<string> TiposCliente,    // [] | ["F"] | ["J"] | ["F","J"]
    IReadOnlyList<int> TiposVenda,         // 1..15; [] = todos
    IReadOnlyList<string> Agrupamentos,    // chaves do catálogo, em qualquer ordem
    IReadOnlyDictionary<string, string> Filtros,
    int LimiteGrafico,
    bool FornecedorExclusivo = false) : IPedidoComFiliais;
