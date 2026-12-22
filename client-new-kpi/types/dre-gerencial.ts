/** Espelha os DTOs de `api-new-kpi/Application/Features/DreGerencial/Dtos/`. */

export interface Filial {
  codFilial: string;
  label: string;
  empresa: string;
  empresaCodigo: string;
  unidade: string;
  uf: string;
  ordem: number | null;
}

export type Regime = "competencia" | "caixa";

export type Analise =
  | "grupo-contas"
  | "conta-gerencial"
  | "ccusto-principal"
  | "centro-custo";

/**
 * Como as colunas são formadas. Espelha `RecorteDre` na API.
 *
 * - `meses` — uma coluna por mês do intervalo. É o padrão e o comportamento de sempre.
 * - `anos` — uma coluna por ano inteiro, de 01/01 a 31/12.
 * - `comparar-anos` — **dois intervalos livres**, cada um aberto em colunas mensais.
 */
export type ModoPeriodo = "meses" | "anos" | "comparar-anos";

/**
 * Um fornecedor na busca do filtro.
 *
 * `codFornecPrinc` existe para a tela AVISAR, não para filtrar: quem escolhe a Gillette
 * merece saber que há outros dois cadastros da mesma empresa e que este DRE não os inclui.
 * O filtro continua sendo por CÓDIGO, e um cadastro não puxa o outro — ver
 * `docs/rotinas/9815-dre-gerencial/FILTRO_FORNECEDOR.md`.
 */
export interface Fornecedor {
  codFornec: number;
  fornecedor: string;
  cgc: string | null;
  codFornecPrinc: number | null;
}

export interface FiltroApuracao {
  filiais: string[];
  /**
   * ISO yyyy-MM-dd. Continua sendo enviado nos modos de ano: em `comparar-anos` é o
   * **molde** do recorte, e é dele que sai o dia e o mês repetidos em cada ano.
   */
  dataInicio: string;
  dataFim: string;
  regime: Regime;
  analise: Analise;
  modo: ModoPeriodo;
  /**
   * Os anos das colunas no modo `anos`. Ignorado nos outros — e guardado mesmo assim, para
   * quem alterna entre os modos não perder a escolha no caminho.
   */
  anos: number[];
  /**
   * O SEGUNDO intervalo do comparativo, em ISO. Livre em relação ao primeiro: não precisa
   * ter o mesmo tamanho nem os mesmos meses.
   */
  /**
   * Os fornecedores escolhidos — os OBJETOS, não só os códigos.
   *
   * <b>A tela precisa do nome</b> para mostrar o que está selecionado sem ter de consultar a
   * API de novo a cada render, e para escrever no cabeçalho de quem é o DRE. O que vai para o
   * servidor é só `codFornec`.
   *
   * Vazio é o DRE inteiro, que é o comportamento de sempre.
   */
  fornecedores: Fornecedor[];
  comparacaoInicio?: string;
  comparacaoFim?: string;
}

/**
 * Uma coluna da tabela.
 *
 * `mesAno` guarda o nome de quando coluna era sempre um mês. Hoje é a **chave** da
 * coluna: `09/2026` no modo mensal, `2026` por ano, `2026:01-03` no comparativo.
 *
 * `dataInicio` e `dataFim` são o recorte que o duplo clique usa, e **vêm do servidor**:
 * só ele sabe o recorte de uma coluna que não é um mês. O front chegou a calcular isso
 * sozinho, com `recorteDoMes`, e essa conta só funciona enquanto coluna for sinônimo
 * de mês.
 */
export interface PeriodoDre {
  mesAno: string;
  rotulo: string;
  dataInicio: string;
  dataFim: string;
  /**
   * O grupo de colunas a que esta pertence — `0` e `1` no comparativo, sempre `0` nos
   * outros modos. Separa os dois lados na tela e é o que faz o `%AH` parar na virada de
   * intervalo, em vez de comparar Jan/26 com Mar/25.
   */
  bloco: number;
  /**
   * A coluna tem algum título EM ABERTO (competência). É o que decide se ela ganha as
   * colunas Provisionado e Total — mês todo pago fica como sempre foi.
   */
  temProvisionado?: boolean;
  /**
   * A coluna tem algum confirmado NÃO pago (`TIPOLANC = 'C'`, competência). Com o checkbox
   * "Confirmados" ligado, ela ganha a coluna Vl. Confirmado (24/11/2026).
   */
  temConfirmado?: boolean;
}

export interface ValorMes {
  mesAno: string;
  valor: number;
  /** Base: RECEITA BRUTA nas cinco deduções, RECEITAS LIQUIDAS no resto. */
  percentualAv: number | null;
  /** Variação sobre o mês anterior. Nulo no primeiro mês e quando o anterior é zero. */
  percentualAh: number | null;
  /**
   * O que está EM ABERTO nesta linha e coluna (competência), rateado como o Valor. Nulo em
   * caixa, em linha calculada e em coluna sem nenhum aberto. Opcional: uma API anterior a
   * 14/10/2026 não manda.
   */
  provisionado?: number | null;
  /**
   * %AV e %AH sobre R + P (Valor + Provisionado). A tela os usa no lugar dos de sempre só
   * com o Provisionado ligado — ver `lib/percentuaisComProvisionado.ts`.
   */
  percentualAvComProvisionado?: number | null;
  percentualAhComProvisionado?: number | null;
  /**
   * Quanto do `valor` é confirmado NÃO pago (`TIPOLANC = 'C'`) — uma PARTE do valor, não um
   * valor a mais (24/11/2026). Com o checkbox "Confirmados", a tela mostra Vl. Realizado =
   * valor − confirmado e o Vl. Confirmado ao lado. Nulo em caixa, em receita, CMV e LUCRO
   * BRUTO, e em coluna sem nenhum. Ver `lib/confirmados.ts`.
   */
  confirmado?: number | null;
}

export interface TotalLinha {
  valor: number;
  media: number;
  percentualAv: number | null;
  /** A soma dos provisionados das colunas. Nulo quando nenhuma tem. */
  provisionado?: number | null;
  /** %AV do período sobre o Total (R + P). */
  percentualAvComProvisionado?: number | null;
  /** A soma dos confirmados das colunas. Nulo quando nenhuma tem. */
  confirmado?: number | null;
}

/**
 * As linhas que o DRE calcula, em código. Conta do cadastro não tem papel — é ele que
 * distingue "âncora com fórmula" de "linha de valor".
 *
 * A ordem aqui é a do DRE, de cima para baixo, e `recalculoDoDre.ts` depende dela para
 * montar a cascata.
 */
export type PapelDaLinha =
  | "receita-bruta"
  | "abat-desc"
  | "devolucao"
  | "st"
  | "pis"
  | "cofins"
  | "receitas-liquidas"
  | "cmv"
  | "lucro-bruto"
  | "subtotal-positivo"
  | "sub-total"
  | "resultado-operacional"
  | "total-despesas"
  | "lucro-liquido";

export interface LinhaDre {
  id: number | null;
  /**
   * Identidade estável, para guardar a ordem escolhida pelo usuário. Nem `id` (ordem de
   * exibição, e anulável) nem `chave` (repete entre linhas com flags diferentes) servem.
   * Ver `LinhaDreDto.ChaveOrdem` na API.
   */
  chaveOrdem: string;
  /**
   * Que linha do DRE esta é, em código estável, ou `null` quando é uma conta do cadastro.
   *
   * **Vem da API de propósito.** Reconhecer `LUCRO BRUTO` pelo rótulo aqui repetiria o
   * defeito do espaço não separável do `VERBAS MARGEM` — uma string que parece certa em
   * todo log e não casa. Ver `LinhaDreDto.Papel`.
   */
  papel: PapelDaLinha | null;
  chave: string;
  descricao: string;
  valores: ValorMes[];
  total: TotalLinha;
  totalizadora: boolean;
  calculada: boolean;
  /**
   * Não entra em totalizador: as 3 informativas e o bloco pós-LUCRO LIQUIDO.
   * Na tela o selo diz **INFORMATIVO**; o nome do campo continua o da regra.
   */
  naoSoma: boolean;
  /**
   * Nenhum lançamento no período — é isto que a 9815 esconde, e **não** valor zero.
   * `DESCONTO FUNCIONÁRIOS` sai com 0,00 e 16 lançamentos, e ela mostra.
   */
  semMovimento: boolean;
  /**
   * Tem título EM ABERTO no período (competência). Não muda `semMovimento`, que é do pago:
   * a linha só com aberto aparece apenas com o Provisionado ligado.
   */
  comAberto?: boolean;
  /** Zero em todos os meses. Não decide visibilidade. */
  zerada: boolean;
  /** `#RRGGBB` vindo do `TColor` do Delphi, já convertido. */
  cor: string | null;
  /**
   * Destino do duplo clique, ou `null` se a linha não abre detalhamento.
   * Quem decide é o servidor — o front devolve o que recebeu.
   */
  detalhe: DetalheDisponivel | null;
  /**
   * De que outras linhas este total é feito. Vazio quando a linha não é totalizadora.
   *
   * As parcelas vêm por **referência** (`chaveOrdem`), não com valor: a tela lê o valor na
   * própria linha citada, e por isso a composição não tem como discordar do que a tabela
   * mostra. Espelha `LinhaDreDto.Composicao`.
   */
  composicao: Parcela[];
  /**
   * A `chaveOrdem` da linha logo acima, quando a base prende uma à outra; `null` nas demais.
   * A linha presa não se arrasta. Espelha `LinhaDreDto.LogoAbaixoDe`; opcional porque uma API
   * mais velha que este front não a manda.
   */
  logoAbaixoDe?: string | null;
}

export type TipoDetalhe =
  | "receita-por-cliente"
  | "devolucao-por-motivo"
  | "notas-por-motivo"
  | "imposto-por-produto"
  | "lancamentos";

/**
 * Uma parcela de um totalizador, apontando para outra linha da apuração. Espelha
 * `ParcelaDto`.
 *
 * **Por referência, nunca com o valor copiado.** A tela lê o valor na própria linha citada,
 * e é isso que impede a composição de mostrar um total que discorda das linhas que ela
 * lista: os dois lados leem o mesmo número.
 *
 * Vale só para os cinco totalizadores, cujo valor é aritmética sobre linhas que já estão
 * na resposta. Quem tem origem no banco — inclusive ST, PIS e COFINS — abre detalhamento
 * de verdade, com consulta própria, e não passa por aqui.
 */
export interface Parcela {
  chaveOrdem: string;
  rotulo: string;
  sinal: number;
}

/** Espelha `DetalheDisponivelDto`. */
export interface DetalheDisponivel {
  tipo: TipoDetalhe;
  /** Só em `lancamentos`. */
  bloco: string | null;
  /** Só em `lancamentos`: o `GRUPOCONTA` da linha. */
  chave: string | null;
  /**
   * Só na linha de uma conta subida para as operacionais (Manutencao De Veiculos, PNEUS E
   * CAMARAS), fora da Conta Gerencial: os centros ou grupos cujos lançamentos ficaram nela
   * por não terem linha própria. O front devolve como recebeu — ver `DetalheDisponivelDto`.
   */
  sobra?: string[] | null;
}

/**
 * Filtro do detalhamento. As datas são as da **coluna clicada**, não as da apuração
 * inteira: cada `PeriodoDre` traz o próprio recorte, calculado pelo servidor.
 */
export interface FiltroDetalhe extends FiltroApuracao {
  tipo: TipoDetalhe;
  bloco: string | null;
  chave: string | null;
  sobra?: string[] | null;
  /** Os títulos EM ABERTO da célula de Provisionado, em vez dos pagos. */
  provisionado?: boolean;
  /** A célula de Total (R + P): os pagos E os em aberto numa lista só (16/10/2026). */
  realizadoEProvisionado?: boolean;
  /**
   * Com o checkbox "Confirmados" (24/11/2026): só os PAGOS (célula Vl. Realizado) ou só os
   * confirmados não pagos (célula Vl. Confirmado). Ausente é o realizado inteiro.
   */
  parte?: "pagos" | "confirmados";
}

export interface DetalheCliente {
  codCli: number;
  cliente: string;
  cidade: string;
  qdeNf: number;
  receitaBruta: number;
  desconto: number;
  devolucao: number;
  receitaLiquida: number;
  custoLiq: number;
}

export interface DetalheMotivo {
  /** Nulo em devolução sem motivo cadastrado — a junção é externa de propósito. */
  codMotivo: number | null;
  motivo: string | null;
  culpaRca: string | null;
  qdeNf: number;
  vlDevolucao: number;
  pPart: number;
}

/**
 * Uma nota da tela "Notas do Motivo" — o segundo nível de `(-) DEVOLUCAO`, que responde
 * QUAIS notas compõem a coluna NOTAS de um motivo.
 *
 * A soma de `vlDevolucao` fecha com o valor do motivo, e a quantidade de linhas com o
 * `qdeNf` dele. Espelha `DetalheNotaDto`.
 */
export interface DetalheNota {
  numNota: number;
  /** Texto porque o Winthor usa `1`, `U`, `C1`. */
  serie: string | null;
  /** ISO. É a data que filtra o período da tela. */
  dtEnt: string | null;
  /** A chave real da nota: o número sozinho se repete entre séries e filiais. */
  numTransEnt: number;
  codParceiro: number | null;
  /** Quem devolveu. */
  parceiro: string | null;
  /** Quantos itens da nota entraram no valor — não é a quantidade devolvida. */
  itens: number;
  vlDevolucao: number;
  pPart: number;
}

/**
 * Uma linha da tela de ST, PIS e COFINS: o imposto de um produto no período.
 *
 * Mesmo formato da devolução por motivo — eixo, contagem de notas, valor e participação.
 * `liquido` é `vendas − devolucoes`, e é a soma dele que fecha com a linha do DRE.
 *
 * `vendas` e `devolucoes` somam **imposto + FECP** no mesmo número, como a apuração faz.
 */
export interface DetalheImposto {
  codProd: number;
  produto: string | null;
  qdeNf: number;
  vendas: number;
  devolucoes: number;
  liquido: number;
  pPart: number;
}

export interface DetalheLancamento {
  /**
   * O lançamento é do fornecedor filtrado e **entra inteiro no DRE**, sem rateio: verba do
   * centro 90 com o código dele, ou despesa de um centro dedicado a ele. Sempre `false` sem
   * filtro — e aí nada é rateado, então a distinção não existe.
   */
  exclusivo: boolean;
  recNum: number;
  codFilial: string | null;
  codCcPrinc: string | null;
  descCcPrinc: string | null;
  codCentroCusto: string | null;
  descCentroCusto: string | null;
  codGrupo: number | null;
  grupo: string | null;
  codConta: number | null;
  conta: string | null;
  /** Já vem negativo nas despesas, como na apuração. */
  vPago: number;
  historico: string | null;
  dtLanc: string | null;
  dtCompetencia: string | null;
  dtCompensacao: string | null;
  dtPagto: string | null;
  numTrans: number | null;
  numNota: number | null;
  duplic: string | null;
  indice: string | null;
  codProjeto: number | null;
  codFornec: number | null;
  fornecedor: string | null;
  numBanco: number | null;
  numCheque: string | null;
  numBordero: number | null;
  numSeqBordero: number | null;
  numCheque2: string | null;
  numCar: number | null;
  localizacao: string | null;
  nomeFunc: string | null;
  nomeFuncBaixa: string | null;
  dtReclassific: string | null;
  codFuncReclassific: number | null;
  /**
   * Os dois campos do checkbox "Ocultar baixas estornadas e da rotina 737" — ver
   * `lib/baixasEstornadas.ts`. Opcionais porque uma API anterior a 08/10/2026 não os manda,
   * e aí nada é ocultado.
   */
  dtEstornoBaixa?: string | null;
  codRotinaBaixa?: string | null;
  /** Vencimento — a tela dos títulos em aberto calcula daqui os dias de atraso. */
  dtVenc?: string | null;
  /** Título EM ABERTO (veio da consulta do Provisionado). Separa as partes do Total (R + P). */
  emAberto?: boolean;
}

/**
 * Resposta do detalhamento. **Uma coleção preenchida por vez**, conforme `tipo` — as três
 * telas têm formatos de linha diferentes e não há como unificá-las sem perder coluna.
 */
export interface Detalhamento {
  /**
   * A base de onde a API tirou estes números. <b>Opcional no tipo</b> porque uma API anterior
   * à bifurcação não a manda — mas `exigirMesmaBase` recusa a resposta que não a traz.
   */
  base?: { id: string; rotulo: string } | null;
  /** Eco do pedido: a lista é dos títulos EM ABERTO (célula de Provisionado). */
  provisionado?: boolean;
  /** Eco do pedido: a lista é a do Total (R + P), pagos e em aberto juntos. */
  realizadoEProvisionado?: boolean;
  tipo: TipoDetalhe;
  dataInicio: string;
  dataFim: string;
  clientes: DetalheCliente[] | null;
  motivos: DetalheMotivo[] | null;
  lancamentos: DetalheLancamento[] | null;
  impostos: DetalheImposto[] | null;
  duracaoMs: number;
  notas: DetalheNota[] | null;
  /**
   * Quando a API apurou — a hora do servidor, com fuso. Sai no cabeçalho da impressão.
   *
   * **Opcional embora a API sempre mande.** Este objeto também é lido de volta do
   * `localStorage` pela página de tela cheia (`lib/detalheAberto.ts`), e um detalhamento
   * guardado antes de 01/10/2026 não tem o campo. Declarar obrigatório faria o tipo mentir
   * justamente no caso em que ele falta.
   */
  apuradoEm?: string;
  /** Os códigos filtrados, ecoados pela API. Vazio quando é o DRE inteiro. */
  fornecedores: number[];
  /**
   * A fatia do fornecedor na receita líquida da filial, de 0 a 1 — o mesmo número que o DRE
   * mostra como `P.8,221%`.
   *
   * É o fator que a tela de lançamentos aplica sobre o que não é exclusivo, e é o que faz a
   * soma fechar com a célula clicada. `1` sem filtro. Ver `lib/rateioDoDetalhe.ts`.
   */
  participacao: number;
}

export interface Apuracao {
  /**
   * A base de onde a API tirou estes números. <b>Opcional no tipo</b> porque uma API anterior
   * à bifurcação não a manda — mas `exigirMesmaBase` recusa a resposta que não a traz.
   */
  base?: { id: string; rotulo: string } | null;
  regime: Regime;
  analise: Analise;
  /** O modo que a API de fato usou, que nem sempre é o pedido. Ver `RecorteDre.ModoEfetivo`. */
  modo: ModoPeriodo;
  dataInicio: string;
  dataFim: string;
  filiais: string[];
  periodos: PeriodoDre[];
  /** O DRE de sempre — o número da 9815. */
  linhas: LinhaDre[];
  /**
   * O MESMO DRE sem as baixas estornadas e as da rotina 737 (30/10/2026), que a tela mostra
   * com o checkbox marcado — o padrão. Montado pela API; ausente numa API anterior. Ver
   * `linhasDaApuracao` e a divergência 21.
   */
  linhasSemEstornos?: LinhaDre[] | null;
  avisos: string[];
  apuradoEm: string;
  duracaoMs: number;
  /**
   * Os CÓDIGOS dos fornecedores que esta apuração usou — vazio quando é o DRE inteiro.
   *
   * Vêm da apuração, e não do formulário, pela mesma razão das filiais: mexer no filtro
   * depois de apurar não pode reescrever o cabeçalho do que já está na tela.
   */
  fornecedores: number[];
}

export const REGIMES: ReadonlyArray<{ valor: Regime; rotulo: string }> = [
  { valor: "competencia", rotulo: "Competência" },
  { valor: "caixa", rotulo: "Caixa" },
];

/**
 * Espelha `AnaliseDre` da API. `pronta` reflete `Implementada` lá — se divergir, o filtro
 * oferece uma dimensão que a API recusa.
 *
 * **Sem textos de aviso.** C. Custo Principal e Centro de Custo carregavam uma nota sob o
 * campo, dizendo que divergem da 9815 com mais de uma filial e que Centro de Custo nunca
 * funcionou lá. As duas saíram por decisão do Gabriel em 02/09/2026: isso é assunto de
 * `docs/rotinas/9815-dre-gerencial/DIVERGENCIAS.md`, não de quem está escolhendo uma dimensão para apurar.
 */
export const ANALISES: ReadonlyArray<{
  valor: Analise;
  rotulo: string;
  pronta: boolean;
}> = [
  { valor: "grupo-contas", rotulo: "Grupo de Contas", pronta: true },
  { valor: "conta-gerencial", rotulo: "Conta Gerencial", pronta: true },
  { valor: "ccusto-principal", rotulo: "C. Custo Principal", pronta: true },
  { valor: "centro-custo", rotulo: "Centro de Custo", pronta: true },
];
