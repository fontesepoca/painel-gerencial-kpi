namespace Epoca.Kpi.Api.Domain.Entities;

/// <summary>
/// Uma linha do simulador de preço, como o SQL a devolve (<c>SimuladorPrecoQueries.Consulta</c>).
///
/// <para><b>Os nomes espelham os aliases do SELECT de fora, sem sublinhado</b>, para o Dapper
/// casar. Numérico anulável em tudo que pode vir de LEFT JOIN ou de divisão: <c>PRFUTURO</c>
/// é nulo quando o índice é zero (<c>NULLIF</c>), e a CBS vem de LEFT JOIN.</para>
/// </summary>
public class ProdutoSimulado
{
    /// <summary>A filial da linha (SQL v2). A consulta já é de uma filial só.</summary>
    public string? CodFilial { get; init; }
    public decimal CodProd { get; init; }
    public string Descricao { get; init; } = string.Empty;
    /// <summary><c>PCPRODUT.CLASSEVENDA</c> (SQL v2).</summary>
    public string? ClasseVenda { get; init; }
    public string? Ncm { get; init; }
    public string? CodigoTributacao { get; init; }
    public string? DescricaoTributacao { get; init; }
    public string? TipoImposto { get; init; }

    // ── Entrada ──
    public decimal? VlUltPCompra { get; init; }
    public decimal? PercIpi { get; init; }
    public decimal? VlIpi { get; init; }
    public decimal? PercSt { get; init; }
    public decimal? VlSt { get; init; }
    /// <summary>IVA e alíquotas interna/externa do ST da última entrada (PCEST da filial; gestor,
    /// 10/12/2026). O front calcula com eles o ST de entrada (spec 2026-12-10).</summary>
    public decimal? PercIva { get; init; }
    public decimal? PercAliqInt { get; init; }
    public decimal? PercAliqExt { get; init; }
    public decimal? PercIcmsEnt { get; init; }
    public decimal? PercBaseRedEnt { get; init; }
    public decimal? PercIcmCusto { get; init; }
    public decimal? VlIcmsEnt { get; init; }
    public decimal? PerPisEnt { get; init; }
    public decimal? VlPisEnt { get; init; }
    public decimal? PerCofinsEnt { get; init; }
    public decimal? VlCofinsEnt { get; init; }
    public decimal? PercFreteFobEnt { get; init; }
    public decimal? VlFreteFobEnt { get; init; }

    // ── Custo e CBS ──
    public decimal? CustoAntesCbs { get; init; }
    public decimal? PercCbs { get; init; }
    public decimal? BaseCbs { get; init; }
    public decimal? VlCbs { get; init; }
    public decimal? CustoCalc { get; init; }

    // ── Saída ──
    public decimal? Margem { get; init; }
    public decimal? PercIcmsSaid { get; init; }
    public decimal? PerPisSaid { get; init; }
    public decimal? PerCofinsSaid { get; init; }
    public decimal? Indice { get; init; }
    public decimal? PrFuturo { get; init; }
    /// <summary><c>PRECOFINAL</c> do SQL v2: o preço futuro mais o <c>VLST</c> da tabela de preço.</summary>
    public decimal? PrFinal { get; init; }

    /// <summary>
    /// A n-ésima vez que esta chave (produto + tributação) aparece, de 1 em diante, numerada pelo
    /// Oracle antes dos filtros (<c>ConsultaPaginada</c>). Vira o <c>#n</c> da chave da linha.
    /// <c>decimal</c> porque o Oracle devolve NUMBER; o serviço converte.
    /// </summary>
    public decimal Ocorrencia { get; init; }

    /// <summary>Quantos PRODUTOS passaram nos filtros, em todas as páginas (igual em toda linha).
    /// A página é contada em produtos desde 01/12/2026 (várias filiais).</summary>
    public decimal TotalProdutos { get; init; }

    /// <summary>Quantas LINHAS (produto × filial) passaram nos filtros (igual em toda linha).</summary>
    public decimal TotalLinhas { get; init; }

    /// <summary>O fornecedor do produto (<c>PCPRODUT.CODFORNEC</c>), por fora do SQL v2. Nulo sem cadastro.</summary>
    public decimal? CodFornec { get; init; }

    /// <summary>O nome do fornecedor (<c>PCFORNEC.FORNECEDOR</c>). Nulo sem cadastro.</summary>
    public string? Fornecedor { get; init; }

    /// <summary>
    /// A classe de tributação (<c>PCTRIBUTACAO.CCLASSTRIB</c>), por fora do SQL v2 (spec
    /// 2026-11-25-simulador-classe-de-tributacao-e-cst). Nula sem tributação para o NCM.
    /// </summary>
    public string? CClassTrib { get; init; }

    /// <summary>O CST da tributação (<c>PCTRIBUTACAO.CST</c>). Nulo sem tributação para o NCM.</summary>
    public string? Cst { get; init; }

    /// <summary>
    /// A classe de comissão (<c>PCPRODUT.CLASSE</c>, <c>CLASSE_COMISSAO</c> no SQL v3, 26/11/2026).
    /// Só exibida. A classe de giro de estoque continua em <see cref="ClasseVenda"/>.
    /// </summary>
    public string? ClasseComissao { get; init; }

    /// <summary>
    /// O regime do fornecedor (<c>PCFORNEC.SIMPLESNACIONAL</c>): "S" optante pelo Simples, "N"
    /// não optante. Nulo sem cadastro de fornecedor. Entra no crédito de CBS/IBS da calculadora.
    /// </summary>
    public string? SimplesNacional { get; init; }

    /// <summary>
    /// O fornecedor principal do fornecedor do produto (<c>PCFORNEC.CODFORNECPRINC</c>, o mesmo
    /// que o DRE lê). Nulo = o fornecedor é a sua própria família. A tela usa
    /// <c>CODFORNECPRINC ?? CODFORNEC</c> como a família dos totais da negociação (Gabriel,
    /// 01/12/2026).
    /// </summary>
    public decimal? CodFornecPrinc { get; init; }

    // ── Estoque (Gabriel, 01/12/2026) ──
    // Da PCEST da filial da linha, por LEFT JOIN fora do SQL v3 (ConsultaPaginada). Os quatro
    // vêm nulos quando o produto não tem linha na PCEST.

    /// <summary>O estoque gerencial (<c>PCEST.QTESTGER</c>).</summary>
    public decimal? QtEstGer { get; init; }

    /// <summary>A quantidade reservada (<c>PCEST.QTRESERV</c>).</summary>
    public decimal? QtReserv { get; init; }

    /// <summary>A quantidade bloqueada (<c>PCEST.QTBLOQUEADA</c>).</summary>
    public decimal? QtBloqueada { get; init; }

    /// <summary>
    /// O estoque disponível: <c>NVL(QTESTGER,0) - NVL(QTRESERV,0) - NVL(QTBLOQUEADA,0)</c>. Pode
    /// ser negativo. Nulo só quando não há linha na <c>PCEST</c>.
    /// </summary>
    public decimal? EstoqueDisponivel { get; init; }

    // ── Vendas (Gabriel, 02/12/2026; fonte trocada em 17/12/2026) ──
    // Do data mart da 9815 (TAB_GER_DM_FAT_PROD), na filial da linha: venda LÍQUIDA (venda −
    // devolução), pela data da nota. Nunca nulas: sem venda, 0. Spec 2026-12-17-simulador-giro-e-
    // cobertura. Até 17/12/2026 vinham do PCEST.QTVENDMESn, que errava o mês (sp74).

    /// <summary>Venda líquida no mês atual, até ONTEM (o data mart é carregado de noite).</summary>
    public decimal? QtVendMes { get; init; }

    /// <summary>Venda líquida no mês passado (o último mês fechado).</summary>
    public decimal? QtVendMes1 { get; init; }

    /// <summary>Venda líquida dois meses atrás.</summary>
    public decimal? QtVendMes2 { get; init; }

    /// <summary>Venda líquida três meses atrás.</summary>
    public decimal? QtVendMes3 { get; init; }

    /// <summary>Dias úteis da filial no mês atual já passados, até ontem (<c>PCDIASUTEIS</c>). 0 sem calendário.</summary>
    public int DiasUteisPassados { get; init; }

    /// <summary>Dias úteis da filial no mês atual inteiro (<c>PCDIASUTEIS</c>). 0 sem calendário.</summary>
    public int DiasUteisMes { get; init; }

    /// <summary>
    /// Dias úteis da filial do 1º dia de 3 meses atrás até HOJE, inclusive (<c>PCDIASUTEIS</c>): o
    /// denominador do giro diário, como o <c>GiroDia</c> da 9815 (18/12/2026). 0 sem calendário.
    /// </summary>
    public int DiasUteisGiro { get; init; }

    // O custo médio (spec 2026-12-18-simulador-custo-medio; Gabriel, 18/12/2026): as duas fontes da flag.

    /// <summary>O <c>PCEST.CUSTOFIN</c> da filial — o custo médio da 9815. Nulo sem linha na <c>PCEST</c>.</summary>
    public decimal? CustoMedioWinthor { get; init; }

    /// <summary>
    /// A média ponderada pela quantidade do <c>PCMOV.CUSTOULTENTFIN</c> das 3 últimas entradas de compra
    /// da filial. Nula sem entrada, ou quando a consulta não pediu as 3 entradas.
    /// </summary>
    public decimal? CustoMedioTresEntradas { get; init; }

    /// <summary>Quantas entradas entraram na média (0 a 3). 0 quando a consulta não pediu as 3 entradas.</summary>
    public int EntradasCustoMedio { get; init; }

    /// <summary>
    /// Unidades por caixa do cadastro (<c>PCPRODUT.QTUNITCX</c>; 23/12/2026). Vazio no cadastro conta 1, como
    /// a 9815. Só exibida: nenhuma conta usa.
    /// </summary>
    public decimal QtUnitCx { get; init; }

    /// <summary>
    /// Caixas por palete, do cadastro do produto NA FILIAL (<c>PCPRODFILIAL.QTTOTPAL</c>; 28/12/2026): lastro ×
    /// altura. Nulas as três quando o cadastro está vazio. Só exibidas: nenhuma conta usa.
    /// </summary>
    public decimal? QtTotPal { get; init; }

    /// <summary>Caixas em cada camada do palete (<c>PCPRODFILIAL.LASTROPAL</c>).</summary>
    public decimal? LastroPal { get; init; }

    /// <summary>Camadas do palete (<c>PCPRODFILIAL.ALTURAPAL</c>).</summary>
    public decimal? AlturaPal { get; init; }

    /// <summary>
    /// O preço revista da tabela de preço (<c>PCTABPR.PRECOREVISTA</c>; 23/12/2026), na região escolhida para a
    /// filial. Zero quando não há. Só exibido: nenhuma conta usa.
    /// </summary>
    public decimal PrecoRevista { get; init; }

    /// <summary>
    /// O preço da oferta que vale hoje (<c>PCPRECOPROM.PRECOFIXO</c>; 23/12/2026) na região e na filial. Com mais
    /// de uma, o maior. Zero quando não há. Só exibido: nenhuma conta usa.
    /// </summary>
    public decimal PrecoOferta { get; init; }

    /// <summary>'S' se está fora de linha no cadastro (OBS2 = 'FL') ou na filial (PCPRODFILIAL); senão 'N' (02/12/2026).</summary>
    public string? ForaLinha { get; init; }

    /// <summary>Por quê: 'CADASTRO', 'FILIAL' ou 'CADASTRO E FILIAL'. Nulo em linha.</summary>
    public string? MotivoForaLinha { get; init; }
}
