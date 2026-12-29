import { colunaDeNumeros, type ColunaGuardada, type Linhas } from "@/lib/rentabilidade/linhas";
import { ordenar, resolverOrdem, todasAsLinhas, vazio, type Ordem } from "@/lib/rentabilidade/ordenacao";
import { nomeCurtoDoPeriodo, periodo } from "@/lib/rentabilidade/resumo";
import type { CelulaRentabilidade, ColunaRentabilidade, ResultadoRentabilidade } from "@/types/rentabilidade";

/**
 * A tabela que a grade e o Excel desenham. Na apuração de um período ela é o próprio resultado; na
 * comparação (ESPECIFICACAO_COMPARATIVO §5.2 e §5.3), cada métrica marcada vira três colunas — o
 * período principal, o comparado e a variação —, lado a lado.
 *
 * **As colunas saem planas**, cada uma com a sua chave (`LB`, `LB|comparado`, `LB|variacao`): é o
 * que deixa a grade virtual, a ordenação, a largura das colunas e o Excel serem os mesmos dos dois
 * modos. Só o cabeçalho sabe dos grupos. As colunas são as do resultado, sem cópia, e a variação é
 * calculada quando alguém pede a célula. Puro, para o `rt26b` provar sem navegador.
 */

/** Na comparação, a `dica` são as datas completas do período. */
export interface ColunaDaTabela extends ColunaRentabilidade {
  /** O nome embaixo do grupo ("nov/2026", "Var. %"); o `rotulo` é o inteiro ("Lucro Bruto nov/2026"). */
  curto?: string;
  /** A primeira das três colunas do grupo: leva a divisória mais forte. */
  abreGrupo?: boolean;
}

/** Uma métrica no andar de cima do cabeçalho. */
export interface GrupoDaTabela {
  chave: string;
  rotulo: string;
  colunas: number;
  /** O `title`: a conta, numa coluna calculada. */
  dica?: string;
}

export interface TabelaDaGrade {
  /**
   * A apuração de onde ela saiu, por identidade: outra apuração volta a rolagem ao começo; outra coluna, não, nem o resto das linhas
   * chegando depois das primeiras.
   */
  origem: object;
  colunas: readonly ColunaDaTabela[];
  linhas: Linhas;
  /** A ordem das linhas antes de alguém ordenar; `null`: a da API. */
  base: Uint32Array | null;
  rodape: readonly CelulaRentabilidade[];
  /** As métricas do andar de cima; `null` na apuração de um período. */
  grupos: readonly GrupoDaTabela[] | null;
  /** O nome da coluna que dá a `base`; `null`: a ordem da API. */
  ordemInicial: string | null;
}

/** As métricas com que a comparação abre (decisão do Gabriel, 23/12/2026). */
export const METRICAS_INICIAIS: readonly string[] = [
  "RECEITA_BRUTA",
  "Perc_Desc",
  "Perc_Dev",
  "RECEITA_LIQUIDA",
  "LB",
  "PERC_LB",
];

const CHAVE_DA_RL = "RECEITA_LIQUIDA";

/** As métricas do resultado (tudo que não é agrupamento), na ordem da API. */
export function metricasDe(colunas: readonly ColunaRentabilidade[]): ColunaRentabilidade[] {
  return colunas.filter((c) => c.tipo !== "texto");
}

/** Uma coluna calculada da pessoa (`CALC_123`, de `colunasCalculadas`). */
const ehCalculada = (chave: string): boolean => chave.startsWith("CALC_");

/** O que se guarda de uma calculada desmarcada: ela nasce marcada, então a escolha tem de dizer que saiu. */
const desmarcada = (chave: string): string => `-${chave}`;

/**
 * As métricas que a grade mostra: as `marcadas` que existem neste resultado, na ordem da API.
 * `null`, ou nenhuma delas aqui (o acesso mudou, ou eram as do estoque num agrupamento sem
 * estoque), é o padrão; e, se nem o padrão existe, são todas.
 *
 * As colunas calculadas entram marcadas, mesmo a criada depois de a escolha ser guardada: só saem com a marca de desmarcada.
 */
export function metricasVisiveis(
  metricas: readonly ColunaRentabilidade[],
  marcadas: readonly string[] | null,
): string[] {
  const existentes = metricas.map((c) => c.chave);
  const calculadas = existentes.filter((c) => ehCalculada(c) && !marcadas?.includes(desmarcada(c)));
  for (const lista of [marcadas ?? [], METRICAS_INICIAIS]) {
    if (!existentes.some((chave) => lista.includes(chave))) continue;
    return existentes.filter((chave) => (ehCalculada(chave) ? calculadas.includes(chave) : lista.includes(chave)));
  }
  return existentes.filter((chave) => !ehCalculada(chave) || calculadas.includes(chave));
}

/**
 * A escolha depois de marcar ou desmarcar uma métrica. O que estava marcado e não existe neste
 * resultado continua guardado: o estoque só sai em alguns agrupamentos, e mexer noutra coluna por
 * RCA não pode apagar a escolha feita por Produto.
 */
export function alternarMetrica(
  metricas: readonly ColunaRentabilidade[],
  marcadas: readonly string[] | null,
  chave: string,
  marcar: boolean,
): string[] {
  const existentes = metricas.map((c) => c.chave);
  const visiveis = metricasVisiveis(metricas, marcadas);
  const novas = existentes.filter((c) => (c === chave ? marcar : visiveis.includes(c)));
  // Ao menos uma fica: desmarcar a última não faz nada.
  if (novas.length === 0) return [...(marcadas ?? visiveis)];
  return [
    ...novas,
    ...existentes.filter((c) => ehCalculada(c) && !novas.includes(c)).map(desmarcada),
    ...(marcadas ?? []).filter((c) => !existentes.includes(c.replace(/^-/, ""))),
  ];
}

/**
 * A escolha sem nada sobre a calculada `chave`. O código de uma coluna excluída volta a ser usado (`max + 1`): sem isto, a próxima
 * a recebê-lo nasceria desmarcada.
 */
export function esquecerCalculada(marcadas: readonly string[] | null, chave: string): readonly string[] | null {
  if (!marcadas?.some((c) => c === chave || c === desmarcada(chave))) return marcadas;
  const resto = marcadas.filter((c) => c !== chave && c !== desmarcada(chave));
  return resto.length === 0 ? null : resto;
}

/** Quantas métricas estão diferentes do padrão, para o balão do botão Colunas. */
export function metricasForaDoPadrao(
  metricas: readonly ColunaRentabilidade[],
  marcadas: readonly string[] | null,
): number {
  const agora = metricasVisiveis(metricas, marcadas);
  const padrao = metricasVisiveis(metricas, null);
  return metricas.filter((c) => agora.includes(c.chave) !== padrao.includes(c.chave)).length;
}

/**
 * A variação do comparado para o principal — a única conta dela no sistema:
 *
 * - **percentual:** a diferença, em pontos percentuais;
 * - **valor, quantidade e dias:** `(principal − comparado) ÷ |comparado|`, em %. Pelo valor absoluto,
 *   o sinal diz se o número subiu: de −10 mil para +5 mil é +150%.
 *
 * `null` = não há variação (o comparado é zero): a tela mostra "—". `""` = não há número de um dos
 * lados (o rodapé que a 9815 deixa vazio): fica vazia.
 */
export function variacao(principal: CelulaRentabilidade, comparado: CelulaRentabilidade, tipo: string): number | null | "" {
  if (vazio(principal) || vazio(comparado)) return "";
  const p = Number(principal);
  const c = Number(comparado);
  if (!Number.isFinite(p) || !Number.isFinite(c)) return "";
  if (tipo === "percentual") return p - c;
  return c === 0 ? null : ((p - c) / Math.abs(c)) * 100;
}

/** A variação de dois períodos, calculada quando alguém pede a célula: guardada, seriam mais 8 bytes por linha e métrica. */
function colunaDaVariacao(principal: ColunaGuardada, comparado: ColunaGuardada, tipo: string, total: number): ColunaGuardada {
  const valor = (linha: number) => variacao(principal.valor(linha), comparado.valor(linha), tipo);
  const chaves = () => {
    const todas = new Float64Array(total);
    for (let l = 0; l < total; l++) {
      const v = valor(l);
      todas[l] = typeof v === "number" ? v : NaN;
    }
    return todas;
  };
  return { valor, chaves, amostra: () => colunaDeNumeros(chaves()).amostra() };
}

/**
 * O resultado como tabela. `marcadas` são as métricas escolhidas no botão Colunas (`null` = as do
 * padrão), e só valem na comparação.
 *
 * As linhas da comparação saem pela Receita Líq. do período principal, da maior para a menor: a API
 * manda primeiro as do principal e depois as que só existem no comparado, e uma receita negativa no
 * principal ficaria acima dos zeros delas.
 */
export function tabelaDaGrade(resultado: ResultadoRentabilidade, marcadas: readonly string[] | null): TabelaDaGrade {
  const { colunas, linhas, rodape, filtroAplicado } = resultado;
  const comparacao = resultado.comparacao ?? null;
  const pedida = filtroAplicado.comparacao ?? null;
  if (comparacao === null || pedida === null) {
    return { origem: resultado.filtroAplicado, colunas, linhas, base: null, rodape, grupos: null, ordemInicial: null };
  }

  const principal = { inicio: filtroAplicado.inicio ?? "", fim: filtroAplicado.fim ?? "" };
  const comparado = { inicio: pedida.inicio ?? "", fim: pedida.fim ?? "" };
  const nome = {
    principal: nomeCurtoDoPeriodo(principal.inicio, principal.fim),
    comparado: nomeCurtoDoPeriodo(comparado.inicio, comparado.fim),
  };
  const datas = {
    principal: periodo(principal.inicio, principal.fim),
    comparado: periodo(comparado.inicio, comparado.fim),
  };

  const textos = colunas.flatMap((coluna, indice) => (coluna.tipo === "texto" ? [{ coluna, indice }] : []));
  // `lado`: a posição da métrica nas linhas do comparado, que só têm métricas.
  const metricas = colunas
    .flatMap((coluna, indice) => (coluna.tipo === "texto" ? [] : [{ coluna, indice }]))
    .map((m, lado) => ({ ...m, lado }));
  const visiveis = new Set(metricasVisiveis(metricasDe(colunas), marcadas));
  const mostradas = metricas.filter((m) => visiveis.has(m.coluna.chave));

  const planas = mostradas.flatMap(({ coluna }): ColunaDaTabela[] => {
    const unidade = coluna.tipo === "percentual" ? "p.p." : "%";
    return [
      { ...coluna, rotulo: `${coluna.rotulo} ${nome.principal}`, curto: nome.principal, dica: datas.principal, abreGrupo: true },
      {
        ...coluna,
        chave: `${coluna.chave}|comparado`,
        rotulo: `${coluna.rotulo} ${nome.comparado}`,
        curto: nome.comparado,
        dica: datas.comparado,
      },
      {
        chave: `${coluna.chave}|variacao`,
        rotulo: `${coluna.rotulo} var. ${unidade}`,
        curto: `Var. ${unidade}`,
        dica: `${datas.principal} contra ${datas.comparado}`,
        tipo: "variacao",
        casas: 1,
      },
    ];
  });

  const doisPeriodos = mostradas.flatMap(({ coluna, indice, lado }): ColunaGuardada[] => {
    const p = linhas.colunas[indice]!;
    const c = comparacao.linhas.colunas[lado]!;
    return [p, c, colunaDaVariacao(p, c, coluna.tipo, linhas.total)];
  });
  const totais = mostradas.flatMap(({ coluna, indice, lado }): CelulaRentabilidade[] => {
    const p = rodape[indice] ?? null;
    const c = comparacao.rodape[lado] ?? null;
    return [p, c, variacao(p, c, coluna.tipo)];
  });

  const rl = colunas.findIndex((c) => c.chave === CHAVE_DA_RL);
  return {
    origem: resultado.filtroAplicado,
    colunas: [...textos.map((t) => t.coluna), ...planas],
    linhas: { total: linhas.total, colunas: [...textos.map((t) => linhas.colunas[t.indice]!), ...doisPeriodos] },
    base: rl < 0 ? null : ordenar(linhas, rl, "desc"),
    rodape: [...textos.map((t) => rodape[t.indice] ?? null), ...totais],
    grupos: mostradas.map(({ coluna }) => ({
      chave: coluna.chave,
      rotulo: coluna.rotulo,
      colunas: 3,
      ...(coluna.dica ? { dica: coluna.dica } : {}),
    })),
    ordemInicial: rl < 0 ? null : `${colunas[rl]!.rotulo} ${nome.principal}`,
  };
}

/**
 * As linhas em exibição: as posições delas, na ordem escolhida ou, sem escolha, na que a grade abre. **A grade, o gráfico e a planilha
 * usam sempre esta lista**, e nunca "todas as linhas": é nela que o filtro pelo título da coluna vai entrar.
 */
export function linhasEmExibicao(tabela: TabelaDaGrade, ordem: Ordem | null): Uint32Array {
  const efetiva = resolverOrdem(ordem, tabela.colunas);
  if (efetiva) return ordenar(tabela.linhas, efetiva.indice, efetiva.direcao, tabela.base);
  return tabela.base ?? todasAsLinhas(tabela.linhas.total);
}
