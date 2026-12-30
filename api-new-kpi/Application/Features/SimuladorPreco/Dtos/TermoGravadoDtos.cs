namespace Epoca.Kpi.Api.Application.Features.SimuladorPreco.Dtos;

// O termo de negociação gravado com o pré-pedido (spec 2026-12-29-simulador-alterar-com-as-escolhas-e-termo-gravado).
// Entra pelo POST do pré-pedido, vai em JSON para a TAB_PRE_PEDIDO_TERMO e volta na alteração (inteiro) e na impressão
// (sem margem nem percentuais digitados, T12).

/// <summary>Um termo do pré-pedido, como a tela manda e como a alteração recebe de volta: um por filial, região e cenário.</summary>
public sealed record TermoDoPedidoDto(
    string? CodFilial,
    CenarioDoTermoDto? Cenario,
    RegiaoDoTermoDto? Regiao,
    CondicoesDoTermoDto? Condicoes,
    IReadOnlyList<ItemNegociadoDto>? Itens);

/// <summary>O cenário da Reforma do termo e com que números ele foi calculado.</summary>
/// <param name="Parametros">Os do cenário na hora em que o item entrou no carrinho. Nulo no 2026 (vêm da calculadora) e
/// no item de carrinho de antes desta função.</param>
/// <param name="CreditoSimples">O % de crédito do fornecedor do Simples.</param>
public sealed record CenarioDoTermoDto(
    string? Id, string? Rotulo, bool IcmsSobreCbs, ParametrosDoCenarioDto? Parametros, decimal? CreditoSimples);

public sealed record ParametrosDoCenarioDto(decimal Cbs, decimal IbsUf, decimal IbsMun, bool PisCofinsAtivo, decimal FatorIcmsSt);

public sealed record RegiaoDoTermoDto(int? Numero, string? Nome);

/// <summary>O que o comprador escreve em cada termo. Datas "AAAA-MM-DD", ou vazias.</summary>
public sealed record CondicoesDoTermoDto(
    string? Representante, string? Prazo, string? FreteEntrega, string? ValidadeInicio, string? ValidadeFim);

/// <summary>
/// Um item como o papel o mostra: os números congelados do carrinho. Valores em R$ por unidade, percentuais em %.
/// Os quatro últimos são nulos no item que entrou no carrinho antes de o termo decompor os impostos.
/// </summary>
public record ItemDoTermoDto
{
    public int CodProd { get; init; }
    public string? Descricao { get; init; }
    public bool RegimeSimples { get; init; }
    public decimal QtdComprada { get; init; }
    public decimal QtdBonificada { get; init; }
    public bool BonifGeraCredito { get; init; }

    /// <summary>O custo com ST.</summary>
    public decimal CustoCompra { get; init; }

    /// <summary>O NET: o custo sem ST.</summary>
    public decimal CustoSemSt { get; init; }

    public decimal VlStEntrada { get; init; }
    public decimal PercFreteFob { get; init; }
    public decimal VerbaPct { get; init; }

    /// <summary>Sell in em %, sempre sobre o NET (30/12/2026). Zero nos termos gravados antes.</summary>
    public decimal SellInPct { get; init; }

    /// <summary>Sell out em %, sempre sobre o NET. Zero nos termos gravados antes.</summary>
    public decimal SellOutPct { get; init; }

    /// <summary>"NET", "GROSS" ou nula.</summary>
    public string? BaseVerba { get; init; }

    public decimal VerbaFixa { get; init; }

    /// <summary>A verba que resultou, por unidade média (comprada + bonificada).</summary>
    public decimal VerbaUnit { get; init; }

    public string? Ncm { get; init; }
    public string? Cst { get; init; }
    public string? CClassTrib { get; init; }
    public string? SituacaoRfb { get; init; }
    public decimal PercIpi { get; init; }
    public decimal VlIpi { get; init; }
    public decimal PercIcmsEnt { get; init; }
    public decimal PercBaseRedEnt { get; init; }

    /// <summary>O ST de saída.</summary>
    public decimal VlSt { get; init; }

    public decimal PerPis { get; init; }
    public decimal PerCofins { get; init; }
    public decimal PercIva { get; init; }
    public decimal PercAliqInt { get; init; }
    public decimal PercAliqExt { get; init; }
    public decimal EfetivaCbs { get; init; }
    public decimal EfetivaIbsUf { get; init; }
    public decimal EfetivaIbsMun { get; init; }

    /// <summary>O custo líquido da Reforma, por unidade média.</summary>
    public decimal CustoNet { get; init; }

    public decimal CreditoUnit { get; init; }
    public decimal? IcmsUnit { get; init; }
    public decimal? PisUnit { get; init; }
    public decimal? CofinsUnit { get; init; }
    public decimal? BaseCreditoUnit { get; init; }
}

/// <summary>O item com o que a alteração precisa e o papel não mostra.</summary>
public sealed record ItemNegociadoDto : ItemDoTermoDto
{
    /// <summary>Nulas no item que entrou no carrinho antes desta função: não dá para saber o que foi digitado.</summary>
    public EscolhasDoItemDto? Escolhas { get; init; }

    /// <summary>Só quando o item foi calculado com parâmetros diferentes dos do termo.</summary>
    public ParametrosDoCenarioDto? Parametros { get; init; }

    public decimal? CreditoSimples { get; init; }
}

/// <summary>Só o que o comprador DIGITOU (T2): o que não está aqui veio do sistema, e é recalculado na alteração.</summary>
public sealed record EscolhasDoItemDto(bool NetDigitado, PercentuaisTrocadosDto? Percentuais, decimal? StSaida);

/// <summary>Os percentuais trocados no quadro do produto; nulo = vale o do cadastro.</summary>
public sealed record PercentuaisTrocadosDto
{
    public decimal? PercIpi { get; init; }
    public decimal? PercIcmsEnt { get; init; }
    public decimal? PercBaseRedEnt { get; init; }
    public decimal? PerPis { get; init; }
    public decimal? PerCofins { get; init; }
    public decimal? PercFreteFob { get; init; }
    public decimal? Margem { get; init; }
    public decimal? PercIcmsSaid { get; init; }
}

/// <summary>As partes como estavam no cadastro na hora de gravar (T8) e o nome de quem gravou. Nula = sem cadastro.</summary>
public sealed record PartesGravadasDto(ParteDto? Comprador, ParteDto? Fornecedor, string? Nome);

/// <summary>
/// Os termos de um pré-pedido para imprimir. Com <c>Motivo</c>, não há o que imprimir (sem registro, ou os itens
/// mudaram na 9815, T13), e a lista vem vazia.
/// </summary>
public sealed record TermosDoPrePedidoDto(
    long CodPrePedido, string Posicao, DateTime? DtLanc, string? Motivo, IReadOnlyList<TermoImpressoDto> Termos);

/// <summary>Um termo para o papel. O número (T7) é da tela: pré-pedido + filial.</summary>
public sealed record TermoImpressoDto(
    string CodFilial,
    CenarioImpressoDto Cenario,
    RegiaoDoTermoDto Regiao,
    CondicoesDoTermoDto Condicoes,
    PartesGravadasDto Partes,
    IReadOnlyList<ItemDoTermoDto> Itens);

public sealed record CenarioImpressoDto(string Id, string Rotulo, bool IcmsSobreCbs);
