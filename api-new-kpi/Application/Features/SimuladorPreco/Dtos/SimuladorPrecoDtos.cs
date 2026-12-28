using Epoca.Kpi.Api.Application.Common;
using Epoca.Kpi.Api.Application.Common.Bases;

namespace Epoca.Kpi.Api.Application.Features.SimuladorPreco.Dtos;

/// <summary>
/// O pedido de uma página. Os dois primeiros são os filtros do SQL (D5): as filiais (várias desde
/// 01/12/2026, spec 2026-12-01-simulador-varias-filiais; ao menos uma, no máximo 10) e os
/// fornecedores (obrigatórios desde 01/12/2026). <b>A região, por padrão, não vem daqui</b> desde 25/11/2026: ela sai do
/// vínculo do comprador na TAB_REG_PR_FILIAL, como na rotina em operação (spec
/// 2026-11-25-simulador-regiao-pelo-vinculo-do-comprador). Os outros são da paginação no
/// back-end (spec 2026-11-24): a página, a busca, as classes de venda e os códigos do "ver só os
/// simulados". O tamanho da página NÃO vem daqui: é fixo no servidor.
///
/// <para><b><see cref="NumRegiao"/> (30/11/2026)</b>: o comprador pode escolher outra região
/// ativa do cadastro dele (spec 2026-11-30-simulador-escolher-regiao). Nula = a do vínculo da
/// filial, como antes. O servidor confere sempre: a tela não é confiável. Só com UMA filial: com
/// várias, cada uma usa a região do seu vínculo, e a escolha é recusada.</para>
/// </summary>
public record SimuladorPrecoFiltroDto(
    IReadOnlyList<string> Filiais,
    IReadOnlyList<int>? Fornecedores,
    int Pagina = 1,
    string? Busca = null,
    IReadOnlyList<string>? Classes = null,
    IReadOnlyList<string>? Codigos = null,
    int? NumRegiao = null,
    // Fora de linha (02/12/2026): falso (padrão) = só os em linha; verdadeiro = todos.
    bool IncluirForaDeLinha = false,
    // A fonte do custo médio (18/12/2026): "WINTHOR" (PCEST.CUSTOFIN) ou "TRES_ENTRADAS" (PCMOV).
    // Nula = o padrão da base (Bases.<base>.Regras.CustoMedioPadrao), resolvido no controller.
    string? CustoMedio = null);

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
    decimal? PercIva,
    decimal? PercAliqInt,
    decimal? PercAliqExt,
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
    decimal? EstoqueDisponivel,
    // As vendas da filial: líquidas, do data mart da 9815 (17/12/2026; antes PCEST). Mês atual até
    // ontem e os três meses fechados. No JSON: "qtVendMes", "qtVendMes1", "qtVendMes2" e "qtVendMes3".
    decimal? QtVendMes,
    decimal? QtVendMes1,
    decimal? QtVendMes2,
    decimal? QtVendMes3,
    // Os dias úteis da filial no mês atual (PCDIASUTEIS; 17/12/2026), para o ritmo: os já passados
    // (até ontem) e os do mês inteiro. No JSON: "diasUteisPassados" e "diasUteisMes".
    int? DiasUteisPassados,
    int? DiasUteisMes,
    // Os dias úteis do giro diário (18/12/2026): do 1º dia de 3 meses atrás até hoje. No JSON: "diasUteisGiro".
    int? DiasUteisGiro,
    // Fora de linha (02/12/2026): "S"/"N" e o motivo ("CADASTRO", "FILIAL", "CADASTRO E FILIAL" ou
    // nulo). No JSON: "foraDeLinha" e "motivoForaDeLinha".
    string? ForaDeLinha,
    string? MotivoForaDeLinha,
    // O custo médio (18/12/2026): o CUSTOFIN do PCEST, a média das 3 últimas entradas (nula quando não
    // pedida ou sem entrada) e quantas entradas entraram nela. No JSON: "custoMedioWinthor",
    // "custoMedioTresEntradas" e "entradasCustoMedio".
    decimal? CustoMedioWinthor,
    decimal? CustoMedioTresEntradas,
    int EntradasCustoMedio,
    // Unidades por caixa do cadastro (PCPRODUT.QTUNITCX; 23/12/2026). Só exibida. No JSON: "qtUnitCx".
    decimal QtUnitCx,
    // O palete do cadastro da filial (PCPRODFILIAL; 28/12/2026): caixas por palete, caixas por camada e camadas.
    // Nulos sem cadastro. Só exibidos. No JSON: "qtTotPal", "lastroPal" e "alturaPal".
    decimal? QtTotPal,
    decimal? LastroPal,
    decimal? AlturaPal,
    // O preço revista (PCTABPR.PRECOREVISTA) e a oferta que vale hoje (PCPRECOPROM.PRECOFIXO), 23/12/2026.
    // Zero quando não há. Só exibidos. No JSON: "precoRevista" e "precoOferta".
    decimal PrecoRevista,
    decimal PrecoOferta,
    // A validade mais próxima do que há em estoque (VW_DTVALIDADE_HARPIA, 28/12/2026). Vem de uma consulta à
    // parte, só na grade: nula sem data na view, e sempre nula no Relatório Pré-Compra. No JSON: "proxVencimento".
    DateTime? ProxVencimento = null);

/// <summary>
/// A resposta: UMA PÁGINA (spec 2026-11-24-simulador-paginacao-no-backend). A
/// <see cref="Base"/> volta junto pelo mesmo motivo do DRE: a tela recusa exibir números de uma
/// base diferente da da sessão (BIFURCACAO_DE_BASES §6). <see cref="Regioes"/> é a região que a
/// consulta usou em CADA filial — a do vínculo do comprador ou, com uma filial só, a escolhida:
/// a tela as mostra e as usa na chave da simulação guardada (<c>filial|região</c>) de cada linha.
/// <c>Pagina.TotalItens</c> conta PRODUTOS (a página é de 100 produtos, com todas as filiais de
/// cada um); <see cref="TotalLinhas"/> conta as linhas (produto × filial).
/// </summary>
public record ConsultaSimuladorDto(
    PagedResult<ProdutoSimuladoDto> Pagina,
    IReadOnlyList<RegiaoDaFilialDto> Regioes,
    int TotalLinhas,
    BaseDto? Base = null,
    // A fonte do custo médio que a consulta usou ("WINTHOR" ou "TRES_ENTRADAS"), para o título da coluna.
    string? CustoMedio = null,
    // A busca do próximo vencimento falhou (28/12/2026): a grade abre sem as datas, e a tela diz que é por isso,
    // e não por faltar data.
    bool VencimentoIndisponivel = false);

/// <summary>
/// O Relatório Pré-Compra (plano 2026-12-15): TODAS as linhas da consulta (todas as páginas, com
/// os mesmos filtros), as regiões, os campos da 9815 que a grade não tem (por produto e filial)
/// e o cabeçalho de cada fornecedor. O front calcula o digitado e a Reforma como na grade.
/// </summary>
public record RelatorioPreCompraDto(
    IReadOnlyList<ProdutoSimuladoDto> Linhas,
    IReadOnlyList<RegiaoDaFilialDto> Regioes,
    IReadOnlyList<ExtraDaLinhaDto> Extras,
    IReadOnlyList<FornecedorDoRelatorioDto> Fornecedores,
    IReadOnlyList<ResumoDoFornecedorDto> Resumos,
    BaseDto? Base = null);

/// <summary>
/// O resumo de UM fornecedor no papel (spec 2026-12-18-simulador-resumo-do-fornecedor): os números já
/// vêm calculados pelo Oracle, como na 9815; o papel só soma os subtotais e divide o Meses Qtd.
/// Os meses vão do atual para trás: Faturamento [atual, ant1, ant2, ant3], Impostos [atual, ant1, ant2].
/// </summary>
public record ResumoDoFornecedorDto(
    int CodFornec,
    string? PrazoEstoqueMaximo,
    IReadOnlyList<FaturamentoDoResumoDto> Faturamento,
    IReadOnlyList<EstoqueDoResumoDto> Estoque,
    IReadOnlyList<ImpostoDoResumoDto> Impostos,
    IReadOnlyList<GiroDoResumoDto> Giro);

public record FaturamentoDoResumoDto(
    string CodFilial,
    decimal VlRecebVenc,
    decimal VlRecebAberto,
    decimal VlCustoRep,
    decimal VlPrVenda,
    decimal MesesEst,
    decimal MesesEstGer,
    IReadOnlyList<MesDoFaturamentoDto> Meses);

/// <summary>Um mês do Resumo Faturamento: VlVend e PercLb sem CKT; os "Ger" são o total do fornecedor.</summary>
public record MesDoFaturamentoDto(
    decimal VlVend, decimal Cmv, decimal PercLb, decimal PercLbGer,
    decimal Peso, decimal Agregado, decimal AgregadoGer, decimal PercCkt);

public record EstoqueDoResumoDto(string CodFilial, string Icms, string PisCofins, decimal VlCustoRep, decimal VlPrVenda);

public record ImpostoDoResumoDto(
    string CodFilial,
    string? TipoOp,
    string? CstPisCof,
    decimal? LbIdeal,
    IReadOnlyList<MesDoImpostoDto> Meses);

/// <summary>Um mês do Resumo Impostos; os % vêm nulos quando o faturamento do mês é 0 (o nullif da 9815).</summary>
public record MesDoImpostoDto(
    decimal VlFat, decimal VlCustoFin, decimal? PLb, decimal St, decimal? PSt, decimal VlPisCof, decimal? PPisCof);

public record GiroDoResumoDto(string CodFilial, decimal Disp, decimal Venda3m);

/// <summary>
/// Os campos da 9815 de UMA linha (produto × filial). Pendente = "P:", Transito = "Tr:",
/// Repos = TEMREPOS, Icms = CHAVENATURAL, PrVenda/Margem = PVENDA1 do vínculo e a "Margem de
/// Custo" (sp65, 15/12/2026).
/// </summary>
public record ExtraDaLinhaDto(
    string CodFilial,
    decimal CodProd,
    decimal PesoBruto,
    decimal QtUnitCx,
    decimal? QtTotPal,
    decimal? AlturaPal,
    decimal? LastroPal,
    decimal CapacidadePicking,
    decimal? Repos,
    string PisCofins,
    string? Icms,
    decimal? PercCkt,
    string? Classe,
    decimal ValorUltEnt,
    decimal? QtUltEnt,
    DateTime? DtUltEnt,
    decimal CustoFin,
    decimal Pendente,
    decimal Transito,
    decimal QtAvaria,
    decimal QtFuro,
    decimal QtVencido,
    decimal? PrVenda,
    decimal? Margem,
    decimal? PrecoSugFornec,
    decimal? PrConcorrente);

/// <summary>O cabeçalho de um fornecedor no relatório.</summary>
public record FornecedorDoRelatorioDto(
    int CodFornec,
    string Fornecedor,
    string? Contato,
    string? TelRep,
    string? TelFab,
    string? PrazoPagamento);

/// <summary>Uma filial da consulta e a região que valeu para ela.</summary>
public record RegiaoDaFilialDto(string CodFilial, int NumRegiao);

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

/// <summary>
/// Uma parte do Termo de Negociação (spec 2026-12-03-pre-compra-carrinho-e-termo, 6.4). Campos
/// nulos = sem cadastro: o termo imprime o espaço em branco para preencher à mão.
/// <c>PrazoPagamento</c> só no fornecedor ("30/60/90", dias do cadastro; 04/12/2026).
/// </summary>
public record ParteDto(
    string Codigo,
    string? RazaoSocial,
    string? Cnpj,
    string? Ie,
    string? Endereco,
    string? Numero,
    string? Bairro,
    string? Cep,
    string? Cidade,
    string? Uf,
    string? PrazoPagamento);

/// <summary>As filiais compradoras e os fornecedores pedidos; código sem cadastro não vem.</summary>
public record PartesDoTermoDto(IReadOnlyList<ParteDto> Filiais, IReadOnlyList<ParteDto> Fornecedores);
