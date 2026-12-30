/**
 * Espelha os DTOs de `api-new-kpi/Application/Features/SimuladorPreco/Dtos/`, em camelCase —
 * o ASP.NET serializa `PercIpi` como `percIpi`. Só o conteúdo de `dados`: o `apiClient` já
 * desembrulha o envelope.
 *
 * Os números vêm `number | null`: o `decimal?` do C# chega nulo quando o SQL devolve nulo
 * (preço futuro com índice zero, CBS sem tributação).
 */

/**
 * A fonte do custo médio da grade (18/12/2026): o CUSTOFIN do Winthor (PCEST, o da 9815) ou a média
 * das 3 últimas entradas de compra (PCMOV). Ver lib/custoMedio.ts.
 */
export type FonteDoCustoMedio = "WINTHOR" | "TRES_ENTRADAS";

export interface FiltroSimulador {
  /**
   * Por padrão a região NÃO vai no pedido (25/11/2026): a API a tira do vínculo do comprador na
   * TAB_REG_PR_FILIAL (spec 2026-11-25-simulador-regiao-pelo-vinculo-do-comprador), e a
   * devolve em `ConsultaSimulador.regioes`.
   *
   * VÁRIAS filiais desde 01/12/2026 (spec 2026-12-01-simulador-varias-filiais): ordenadas pelo
   * número, ao menos uma, no máximo 10. Cada uma usa a região do seu vínculo.
   */
  filiais: string[];
  /**
   * Os códigos de fornecedor, ORDENADOS (234,500 e 500,234 são a mesma consulta). Ao menos um (obrigatório desde 01/12/2026).
   * Vários desde 24/11/2026 (spec 2026-11-24-simulador-varios-fornecedores).
   */
  fornecedores: number[];
  /**
   * Outra região ativa do cadastro do comprador (30/11/2026, spec 2026-11-30-simulador-escolher-
   * regiao). Nula ou ausente = a do vínculo da filial. A API confere sempre. Só com UMA filial.
   */
  numRegiao?: number | null;
  /** A fonte do custo médio (18/12/2026). Nula ou ausente = o padrão da base (appsettings). */
  custoMedio?: FonteDoCustoMedio | null;
}

export interface ProdutoSimulado {
  /** A filial da linha (SQL v2). */
  codFilial: string | null;
  codProd: number;
  descricao: string;
  /** `PCPRODUT.CLASSEVENDA` (SQL v2). */
  classeVenda: string | null;
  ncm: string | null;
  codigoTributacao: string | null;
  descricaoTributacao: string | null;
  tipoImposto: string | null;

  // Entrada
  vlUltPCompra: number | null;
  percIpi: number | null;
  vlIpi: number | null;
  percSt: number | null;
  vlSt: number | null;
  /** IVA e alíquotas do ST da última entrada (PCEST da filial), para o ST de entrada. */
  percIva: number | null;
  percAliqInt: number | null;
  percAliqExt: number | null;
  percIcmsEnt: number | null;
  percBaseRedEnt: number | null;
  percIcmCusto: number | null;
  vlIcmsEnt: number | null;
  perPisEnt: number | null;
  vlPisEnt: number | null;
  perCofinsEnt: number | null;
  vlCofinsEnt: number | null;
  percFreteFobEnt: number | null;
  vlFreteFobEnt: number | null;

  // Custo e CBS
  custoAntesCbs: number | null;
  percCbs: number | null;
  baseCbs: number | null;
  vlCbs: number | null;
  custoCalc: number | null;

  // Saída
  margem: number | null;
  percIcmsSaid: number | null;
  perPisSaid: number | null;
  perCofinsSaid: number | null;
  indice: number | null;
  prFuturo: number | null;
  /** `PRECOFINAL` do SQL v2: o preço futuro mais o `VLST` da tabela de preço. */
  prFinal: number | null;
  /**
   * A n-ésima repetição desta chave (produto + tributação), de 1 em diante, numerada pelo
   * Oracle. Vira o `#n` da chave da linha (`chaveDaLinha`).
   */
  ocorrencia: number;
  /**
   * O fornecedor do produto (`PCPRODUT.CODFORNEC` / `PCFORNEC.FORNECEDOR`), ligado por fora do
   * SQL v2 (spec 2026-11-24-simulador-coluna-codigo-e-fornecedor). Nulos sem cadastro.
   */
  codFornec: number | null;
  fornecedor: string | null;
  /**
   * Da `PCTRIBUTACAO` (`CCLASSTRIB` e `CST`), ligados por fora do SQL v2 pelo código de
   * tributação (spec 2026-11-25-simulador-classe-de-tributacao-e-cst). Nulos quando o NCM não tem
   * tributação, e no produto novo. Só exibidos: nenhuma conta usa.
   */
  cClassTrib: string | null;
  cst: string | null;
  /**
   * A classe de comissão (`PCPRODUT.CLASSE`, SQL v3 de 26/11/2026). Só exibida. A classe de GIRO
   * de estoque é a `classeVenda` (no v3, `CLASSE_GIRO_EST`), que ordena e filtra.
   */
  classeComissao: string | null;
  /**
   * O regime do fornecedor (`PCFORNEC.SIMPLESNACIONAL`): "S", "N" ou nulo sem cadastro (e no
   * produto novo).
   */
  simplesNacional: string | null;
  /**
   * O fornecedor principal (`PCFORNEC.CODFORNECPRINC`), nulo quando o fornecedor não tem um (e no
   * produto novo). A família dos totais da negociação é `codFornecPrinc ?? codFornec` (spec
   * 2026-12-01-simulador-totais-da-negociacao; Gabriel, 01/12/2026).
   */
  codFornecPrinc: number | null;
  /**
   * O estoque da filial, da `PCEST` (Gabriel, 01/12/2026): gerencial (`QTESTGER`), reservado
   * (`QTRESERV`), bloqueado (`QTBLOQUEADA`) e o disponível (ger. − reserv. − bloq.; pode ser
   * negativo). Os quatro nulos quando o produto não tem linha na `PCEST` (e no produto novo).
   */
  qtEstGer: number | null;
  qtReserv: number | null;
  qtBloqueada: number | null;
  estoqueDisponivel: number | null;
  /**
   * As vendas da filial (02/12/2026), LÍQUIDAS e do data mart da 9815 desde 17/12/2026 (antes o
   * `PCEST`, que errava o mês): `qtVendMes` = mês atual ATÉ ONTEM; `qtVendMes1` a `3` = os três
   * meses fechados, pelo calendário. 0 sem venda; nulas só no produto novo.
   */
  qtVendMes: number | null;
  qtVendMes1: number | null;
  qtVendMes2: number | null;
  qtVendMes3: number | null;
  /**
   * Os dias úteis da filial no mês atual (`PCDIASUTEIS`, 17/12/2026), para o ritmo do mês: os já
   * passados (até ontem) e os do mês inteiro. 0 sem calendário; nulos só no produto novo.
   */
  diasUteisPassados: number | null;
  diasUteisMes: number | null;
  /** Dias úteis da filial do 1º dia de 3 meses atrás até hoje (18/12/2026): o denominador do GDia. */
  diasUteisGiro: number | null;
  /**
   * Fora de linha (02/12/2026): "S" no cadastro (OBS2 = FL) ou na filial (PCPRODFILIAL), senão
   * "N". Nulo no produto novo.
   */
  foraDeLinha: string | null;
  /** "CADASTRO", "FILIAL" ou "CADASTRO E FILIAL"; nulo em linha. */
  motivoForaDeLinha: string | null;
  /** O CUSTOFIN do PCEST da filial — o custo médio da 9815 (18/12/2026). Nulo sem PCEST e no produto novo. */
  custoMedioWinthor: number | null;
  /** A média das 3 últimas entradas de compra (PCMOV). Nula sem entrada ou quando não pedida. */
  custoMedioTresEntradas: number | null;
  /** Quantas entradas entraram na média (0 a 3). */
  entradasCustoMedio: number;
  /** Unidades por caixa do cadastro (PCPRODUT.QTUNITCX; 23/12/2026), o "Cx" do papel. Nula no produto novo. */
  qtUnitCx: number | null;
  /**
   * O palete do cadastro do produto NA FILIAL (PCPRODFILIAL; 28/12/2026), os "Palet", "Las" e "Alt" do papel: caixas
   * por palete (lastro × altura), caixas por camada e camadas. Nulos sem cadastro e no produto novo.
   */
  qtTotPal: number | null;
  lastroPal: number | null;
  alturaPal: number | null;
  /** O preço revista da tabela de preço (PCTABPR.PRECOREVISTA; 23/12/2026). Zero: não há. Nulo no produto novo. */
  precoRevista: number | null;
  /** A oferta que vale hoje (PCPRECOPROM.PRECOFIXO; 23/12/2026), a de maior preço. Zero: não há. Nulo no produto novo. */
  precoOferta: number | null;
  /**
   * A validade mais próxima do que há em estoque na filial (VW_DTVALIDADE_HARPIA; 28/12/2026), como texto ISO.
   * Nula sem data na view e no produto novo.
   */
  proxVencimento: string | null;
}

/** Os percentuais que o quadro do produto deixa editar (D21). */
export type CampoPercentual =
  | "percIpi"
  | "percIcmsEnt"
  | "percBaseRedEnt"
  | "perPis"
  | "perCofins"
  | "percFreteFob"
  | "percCbs"
  | "margem"
  | "percIcmsSaid";

/** Os que o termo gravado guarda quando o comprador os troca: o CBS % não entra mais na conta (quem manda é a Reforma). */
export type PercentualTrocavel = Exclude<CampoPercentual, "percCbs">;

/**
 * O que a pessoa alterou numa linha da tabela — e SÓ o que alterou (spec §3.6). O resto da
 * linha segue o banco: se o cadastro mudar, a linha mostra o novo, com a alteração por cima.
 */
export interface AjusteDaLinha {
  /** O preço como foi digitado (texto: é o que volta ao campo). Ausente = preço do SQL. */
  preco?: string;
  /**
   * true = o `preco` é NET sem ST (spec 2026-12-10); ausente = custo com ST, como nas simulações
   * salvas antes de 10/12/2026.
   */
  precoNet?: boolean;
  /** Os percentuais trocados no quadro. Ausente ou vazio = os do SQL. */
  percentuais?: Partial<Record<CampoPercentual, number>>;
  /**
   * O ST em R$ trocado no quadro (SQL v2, decisão V2). Ausente = o `VLST` do SQL — inclusive nas
   * simulações salvas antes da v2, que não têm o campo.
   */
  st?: number;
  /** Os campos da Reforma digitados no quadro (calculadora RTC). Ausente = os padrões. */
  reforma?: CamposDaReforma;
}

/**
 * Os campos da Reforma de uma linha (spec 2026-11-27-simulador-calculadora-rtc, seção 3). Todos
 * opcionais; ausente = padrão: quantidades 0 (sem rateio), bonificação NÃO gera crédito, verba 0,
 * base da verba NET.
 */
export interface CamposDaReforma {
  qtdComprada?: number;
  qtdBonificada?: number;
  /** D16: a bonificação gera crédito? Padrão NÃO. */
  bonifGeraCredito?: boolean;
  /** Verba em % (5 = 5%), sobre a `baseVerba`. */
  verbaPct?: number;
  /** Sell in em %, SEMPRE sobre o NET (spec 2026-12-30-simulador-sell-in-e-sell-out). A soma das partes: `lib/verbaTotal.ts`. */
  sellInPct?: number;
  /** Sell out em %, SEMPRE sobre o NET, como o sell in. */
  sellOutPct?: number;
  /** Verba fixa, em R$ por unidade. */
  verbaFixa?: number;
  /**
   * D13: sobre o que a verba % incide. SEM padrão (Gabriel, 01/12/2026): obrigatória quando há verba %, e
   * sem ela não há preço novo. Com verba % 0 não importa (o sell in e o sell out são sempre no NET).
   */
  baseVerba?: "NET" | "GROSS";
  /**
   * A família de fornecedor do produto (`codFornecPrinc ?? codFornec`), guardada junto com a
   * edição no quadro (Gabriel, 01/12/2026): a divisão dos totais da negociação soma as negociadas
   * da família inteira, inclusive de produtos fora da página aberta. NÃO é simulação: sozinha não
   * tira a reforma do padrão (`reformaPadrao` não a olha).
   */
  familia?: number;
}

/**
 * Os totais da negociação de UMA família de fornecedor, numa filial e região (spec
 * 2026-12-01-simulador-totais-da-negociacao). Ausente = vazio: cada produto como foi digitado, e
 * o total mostrado é a soma. Zero é um total informado.
 */
export interface TotaisDaFamilia {
  /** Bonificação total, em unidades (pode ser fracionada). */
  bonificacao?: number;
  /** Verba total, em R$. */
  verba?: number;
}

/** Os totais por família de fornecedor (a chave é a família em texto: `"815"`). */
export type TotaisPorFamilia = Record<string, TotaisDaFamilia>;

/**
 * Os parâmetros de um cenário da Reforma (D10). Alíquotas NOMINAIS em % (11,2 = 11,2%), como a
 * calculadora; a redução de cada combinação vem da calculadora e é aplicada por cima.
 */
export interface ParametrosDoCenario {
  cbs: number;
  ibsUf: number;
  ibsMun: number;
  pisCofinsAtivo: boolean;
  /** Fator sobre o ICMS e o ST (1 = cheio, 0 = extinto). */
  fatorIcmsSt: number;
}

/**
 * Espelha `AliquotasRtcDtos.cs` (`POST /api/simulador-preco/aliquotas-rtc`), em camelCase. O
 * `estadoItem` da calculadora, ou o nosso `INCONSISTENCIA_ENTRADA` para combinação fora do formato.
 */
export type EstadoRtc = "CALCULADO" | "CALCULO_SIMULADO" | "INCONSISTENCIA_ENTRADA";

/** Um tributo em %: a alíquota CHEIA e a redução de 0 a 100 (0,90 = 0,9%). */
export interface TributoRtc {
  aliquota: number;
  reducao: number;
}

/** Uma combinação respondida. Com erro, os tributos vêm nulos. */
export interface AliquotaRtc {
  ncm: string;
  cst: string;
  cClassTrib: string;
  estado: EstadoRtc;
  cbs: TributoRtc | null;
  ibsUf: TributoRtc | null;
  ibsMun: TributoRtc | null;
  /** A `memoriaCalculo` do item; nula quando não vem. */
  fundamento: string | null;
  /** O `code` da calculadora (ex.: `REG-011`) ou o nosso (`FORMATO_INVALIDO`). */
  erro: { codigo: string; mensagem: string } | null;
}

/**
 * A resposta inteira. `disponivel` falso = a calculadora não respondeu ou recusou o pedido:
 * `mensagem` diz qual, e `itens` vem vazio.
 */
export interface RespostaAliquotasRtc {
  disponivel: boolean;
  mensagem: string | null;
  itens: AliquotaRtc[];
}

/** Um produto que não existe no cadastro, digitado inteiro no quadro (D23). */
export interface ProdutoNovo {
  id: string;
  descricao: string;
  preco: number;
  percentuais: Record<CampoPercentual, number>;
  /** O ST em R$ (SQL v2). Opcional: produto novo salvo antes da v2 não tem, e conta como zero. */
  st?: number;
  /**
   * A filial do produto novo (várias filiais, 01/12/2026), escolhida no quadro entre as da
   * consulta. Só identifica a linha: o produto novo fica fora da Reforma, e a conta não depende
   * dela. Opcional: o salvo antes não tem.
   */
  codFilial?: string;
}

/** As classes de venda (sp14, 24/11/2026: só A, B e C). */
export type Classe = "A" | "B" | "C";

/** O pedido de UMA página (spec 2026-11-24-simulador-paginacao-no-backend). */
export interface PedidoDePagina extends FiltroSimulador {
  pagina: number;
  /** Já com o debounce. Nulo = sem busca. */
  busca: string | null;
  /** Nulo = sem filtro de classe (as três marcadas). */
  classes: Classe[] | null;
  /** "Ver só os simulados". Nulo = desligado. */
  codigos: string[] | null;
  /** Fora de linha (02/12/2026): falso (padrão) = só os em linha; verdadeiro = todos. */
  incluirForaDeLinha: boolean;
}

/** O `PagedResult` da API. */
export interface PaginaSimulador {
  itens: ProdutoSimulado[];
  pagina: number;
  tamanhoPagina: number;
  totalItens: number;
  totalPaginas: number;
}

export interface ConsultaSimulador {
  /** `totalItens` conta PRODUTOS desde 01/12/2026: a página é de 100 produtos com todas as filiais. */
  pagina: PaginaSimulador;
  /**
   * A região que a consulta usou em CADA filial (várias filiais, 01/12/2026): a do vínculo do
   * comprador ou, com uma filial só, a escolhida. Na ordem das filiais.
   */
  regioes: RegiaoDaFilial[];
  /** As linhas (produto × filial) que passaram nos filtros, em todas as páginas. */
  totalLinhas: number;
  base: { id: string; rotulo: string } | null;
  /** A fonte do custo médio que a consulta usou (18/12/2026): o título da coluna sai dela. */
  custoMedio?: FonteDoCustoMedio | null;
  /** A busca do próximo vencimento falhou (28/12/2026): a grade veio sem as datas, e a coluna diz por quê. */
  vencimentoIndisponivel?: boolean;
}

/**
 * Os campos do "9815 - Relatório Pré-Compra" que a grade não tem, de UMA linha (produto × filial).
 * Espelho do `ExtraDaLinhaDto` (plano 2026-12-15). `pendente` = "P:", `transito` = "Tr:",
 * `repos` = TEMREPOS, `icms` = CHAVENATURAL, `prVenda`/`margem` = PV/MC da 9815 (sp65).
 */
export interface ExtraDaLinha {
  codFilial: string;
  codProd: number;
  pesoBruto: number;
  qtUnitCx: number;
  qtTotPal: number | null;
  alturaPal: number | null;
  lastroPal: number | null;
  capacidadePicking: number;
  repos: number | null;
  pisCofins: string;
  icms: string | null;
  percCkt: number | null;
  /** O "Cla" da 9815: `NVL(PF.CLASSE, P.CLASSE)` — não é a curva ABC (`classeVenda`) da grade. */
  classe: string | null;
  valorUltEnt: number;
  qtUltEnt: number | null;
  /** ISO, como o .NET serializa `DateTime`. */
  dtUltEnt: string | null;
  custoFin: number;
  pendente: number;
  transito: number;
  qtAvaria: number;
  qtFuro: number;
  qtVencido: number;
  prVenda: number | null;
  margem: number | null;
  precoSugFornec: number | null;
  prConcorrente: number | null;
}

/** O cabeçalho de um fornecedor no relatório (espelho do `FornecedorDoRelatorioDto`). */
export interface FornecedorDoRelatorio {
  codFornec: number;
  fornecedor: string;
  contato: string | null;
  telRep: string | null;
  telFab: string | null;
  prazoPagamento: string | null;
}

/** A resposta de `POST /api/simulador-preco/relatorio` (espelho do `RelatorioPreCompraDto`). */
export interface RelatorioPreCompra {
  /** TODAS as linhas da consulta, de todas as páginas, com os filtros da tela. */
  linhas: ProdutoSimulado[];
  regioes: RegiaoDaFilial[];
  extras: ExtraDaLinha[];
  fornecedores: FornecedorDoRelatorio[];
  /** O resumo de cada fornecedor impresso (spec 2026-12-18): o fornecedor inteiro nas filiais da consulta. */
  resumos: ResumoDoFornecedor[];
  base: { id: string; rotulo: string } | null;
}

// ── O resumo do fornecedor (espelho dos DTOs ResumoDoFornecedorDto e cia.) ──

/** Um mês do Resumo Faturamento. vlVend e percLb SEM CKT; os "Ger" são do fornecedor inteiro. */
export interface MesDoFaturamento {
  vlVend: number;
  cmv: number;
  percLb: number;
  percLbGer: number;
  peso: number;
  agregado: number;
  agregadoGer: number;
  percCkt: number;
}

export interface FaturamentoDoResumo {
  codFilial: string;
  vlRecebVenc: number;
  vlRecebAberto: number;
  vlCustoRep: number;
  vlPrVenda: number;
  /** Os meses de estoque em R$ da 9815 (com CKT); o "Ger" é o do total. */
  mesesEst: number;
  mesesEstGer: number;
  /** [atual, ant1, ant2, ant3] */
  meses: MesDoFaturamento[];
}

export interface EstoqueDoResumo {
  codFilial: string;
  icms: string;
  pisCofins: string;
  vlCustoRep: number;
  vlPrVenda: number;
}

/** Um mês do Resumo Impostos; os % nulos quando o faturado do mês é 0. */
export interface MesDoImposto {
  vlFat: number;
  vlCustoFin: number;
  pLb: number | null;
  st: number;
  pSt: number | null;
  vlPisCof: number;
  pPisCof: number | null;
}

export interface ImpostoDoResumo {
  codFilial: string;
  tipoOp: string | null;
  cstPisCof: string | null;
  lbIdeal: number | null;
  /** [atual, ant1, ant2] */
  meses: MesDoImposto[];
}

export interface GiroDoResumo {
  codFilial: string;
  disp: number;
  venda3m: number;
}

export interface ResumoDoFornecedor {
  codFornec: number;
  prazoEstoqueMaximo: string | null;
  faturamento: FaturamentoDoResumo[];
  estoque: EstoqueDoResumo[];
  impostos: ImpostoDoResumo[];
  giro: GiroDoResumo[];
}

/** Uma filial em que o comprador tem região vinculada (`GET /api/simulador-preco/vinculos`). */
export interface VinculoDeRegiao {
  codFilial: string;
  numRegiao: number;
  /** `PCREGIAO.REGIAO` (30/11/2026). Nulo quando a região não tem linha na PCREGIAO. */
  nomeRegiao: string | null;
  /** `PCREGIAO.STATUS = 'A'`. Só as ativas (e a do vínculo da filial) podem ser escolhidas. */
  ativa: boolean;
}

/** Uma filial da consulta e a região que valeu para ela (`ConsultaSimulador.regioes`). */
export interface RegiaoDaFilial {
  codFilial: string;
  numRegiao: number;
}
