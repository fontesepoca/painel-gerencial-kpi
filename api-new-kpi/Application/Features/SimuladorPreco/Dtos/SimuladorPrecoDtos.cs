using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Common.Bases;

namespace Epoca.Kpi.Api.Application.Features.SimuladorPreco.Dtos;

/// <summary>
/// O pedido de uma página. Os dois primeiros são os filtros do SQL (D5): uma filial e
/// fornecedores opcionais. <b>A região, por padrão, não vem daqui</b> desde 25/11/2026: ela sai do
/// vínculo do comprador na TAB_REG_PR_FILIAL, como na rotina em operação (spec
/// 2026-11-25-simulador-regiao-pelo-vinculo-do-comprador). Os outros são da paginação no
/// back-end (spec 2026-11-24): a página, a busca, as classes de venda e os códigos do "ver só os
/// simulados". O tamanho da página NÃO vem daqui: é fixo no servidor.
///
/// <para><b><see cref="NumRegiao"/> (30/11/2026)</b>: o comprador pode escolher outra região
/// ativa do cadastro dele (spec 2026-11-30-simulador-escolher-regiao). Nula = a do vínculo da
/// filial, como antes. O servidor confere sempre: a tela não é confiável.</para>
/// </summary>
public record SimuladorPrecoFiltroDto(
    string CodFilial,
    IReadOnlyList<int>? Fornecedores,
    int Pagina = 1,
    string? Busca = null,
    IReadOnlyList<string>? Classes = null,
    IReadOnlyList<string>? Codigos = null,
    int? NumRegiao = null);

/// <summary>
/// Uma linha do simulador. <b>É o contrato da tela, não o SQL</b>: quando a v2 do SQL trocar
/// colunas, muda este record e o mapeamento no serviço, e a tela continua lendo os mesmos nomes
/// onde nada mudou.
/// </summary>
public record ProdutoSimuladoDto(
    string? CodFilial,
    decimal CodProd,
    string Descricao,
    string? ClasseVenda,
    string? Ncm,
    string? CodigoTributacao,
    string? DescricaoTributacao,
    string? TipoImposto,
    // Entrada
    decimal? VlUltPCompra,
    decimal? PercIpi,
    decimal? VlIpi,
    decimal? PercSt,
    decimal? VlSt,
    decimal? PercIcmsEnt,
    decimal? PercBaseRedEnt,
    decimal? PercIcmCusto,
    decimal? VlIcmsEnt,
    decimal? PerPisEnt,
    decimal? VlPisEnt,
    decimal? PerCofinsEnt,
    decimal? VlCofinsEnt,
    decimal? PercFreteFobEnt,
    decimal? VlFreteFobEnt,
    // Custo e CBS
    decimal? CustoAntesCbs,
    decimal? PercCbs,
    decimal? BaseCbs,
    decimal? VlCbs,
    decimal? CustoCalc,
    // Saída
    decimal? Margem,
    decimal? PercIcmsSaid,
    decimal? PerPisSaid,
    decimal? PerCofinsSaid,
    decimal? Indice,
    decimal? PrFuturo,
    decimal? PrFinal,
    // A n-ésima repetição desta chave (produto + tributação), numerada pelo Oracle: vira o #n
    // da chave da linha na tela (spec 2026-11-24-simulador-paginacao-no-backend).
    int Ocorrencia,
    // O fornecedor do produto, embaixo do código na tela (spec 2026-11-24-simulador-coluna-
    // codigo-e-fornecedor). Nulos quando o produto não tem fornecedor no cadastro.
    decimal? CodFornec,
    string? Fornecedor,
    // Da PCTRIBUTACAO, depois da Classe na tela (spec 2026-11-25-simulador-classe-de-tributacao-
    // e-cst). Nulos quando o NCM não tem tributação. No JSON: "cClassTrib" e "cst".
    string? CClassTrib,
    string? Cst,
    // A classe de comissão (PCPRODUT.CLASSE), do SQL v3 (26/11/2026). Só exibida. A de giro de
    // estoque (CLASSE_GIRO_EST no v3) continua em ClasseVenda, lá em cima.
    string? ClasseComissao,
    // O regime do fornecedor (PCFORNEC.SIMPLESNACIONAL): "S", "N" ou nulo sem cadastro.
    string? SimplesNacional,
    // O fornecedor principal (PCFORNEC.CODFORNECPRINC), nulo quando o fornecedor não tem um. A
    // família dos totais da negociação é CodFornecPrinc ?? CodFornec (Gabriel, 01/12/2026). No
    // JSON: "codFornecPrinc".
    decimal? CodFornecPrinc,
    // O estoque da filial (PCEST; Gabriel, 01/12/2026): gerencial, reservado, bloqueado e o
    // disponível (ger. - reserv. - bloq.). Os quatro nulos sem linha na PCEST. No JSON:
    // "qtEstGer", "qtReserv", "qtBloqueada" e "estoqueDisponivel".
    decimal? QtEstGer,
    decimal? QtReserv,
    decimal? QtBloqueada,
    decimal? EstoqueDisponivel);

/// <summary>
/// A resposta: UMA PÁGINA (spec 2026-11-24-simulador-paginacao-no-backend). A
/// <see cref="Base"/> volta junto pelo mesmo motivo do DRE: a tela recusa exibir números de uma
/// base diferente da da sessão (BIFURCACAO_DE_BASES §6). <see cref="NumRegiao"/> é a região que
/// a consulta usou — a do vínculo do comprador ou a escolhida (30/11/2026): a tela a mostra e a
/// usa na chave da simulação guardada (<c>filial|região</c>).
/// </summary>
public record ConsultaSimuladorDto(
    PagedResult<ProdutoSimuladoDto> Pagina,
    int NumRegiao,
    BaseDto? Base = null);

/// <summary>
/// Uma filial em que o comprador tem região vinculada, e qual (spec
/// 2026-11-25-simulador-regiao-pelo-vinculo-do-comprador). A tela cruza com a lista de filiais
/// do DRE: oferece só estas.
///
/// <para>Desde 30/11/2026 leva também o nome e a situação da região (spec
/// 2026-11-30-simulador-escolher-regiao): a tela tira daqui as regiões que o comprador pode
/// escolher — as distintas e ativas, mais a do vínculo da filial. <see cref="Ativa"/> é
/// <c>PCREGIAO.STATUS = 'A'</c>; sem linha na <c>PCREGIAO</c>, falso e nome nulo.</para>
/// </summary>
public record VinculoDeRegiaoDto(string CodFilial, int NumRegiao, string? NomeRegiao, bool Ativa);
