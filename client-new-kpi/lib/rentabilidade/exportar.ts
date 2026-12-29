import { baixar } from "@/lib/excel";
import { escreverPlanilha, type CelulaSimples, type EstiloSimples, type Folha } from "@/lib/planilha";
import { formatar, larguraEmCaracteres } from "@/lib/rentabilidade/formato";
import { resolverOrdem, type Ordem } from "@/lib/rentabilidade/ordenacao";
import {
  avisoDoExclusivo,
  avisoDosPedidosSemImposto,
  cadeiaDeAgrupamento,
  codigosDaTravaGrande,
  etiquetasDeFiltro,
  opcoesDiferentes,
  rotuloDoTipo,
  textoDoFiltro,
} from "@/lib/rentabilidade/painel";
import { pedidoPadrao } from "@/lib/rentabilidade/pedido";
import { dataBr, nomeCurtoDoPeriodo, periodo } from "@/lib/rentabilidade/resumo";
import { tabelaDaGrade, type ColunaDaTabela, type TabelaDaGrade } from "@/lib/rentabilidade/tabelaDaGrade";
import type {
  CelulaRentabilidade,
  ColunaRentabilidade,
  OpcoesRentabilidade,
  ResultadoRentabilidade,
} from "@/types/rentabilidade";

/**
 * A exportação `.xlsx` da Rentabilidade (ESPECIFICACAO §6.5): o que está NA TELA — o resultado
 * exibido, na ordem em que a grade está, com o Rank —, o rodapé na última linha e um cabeçalho
 * que descreve o pedido que produziu aquele resultado (o `filtroAplicado`, não o que a barra de
 * filtros tem agora). Quem grava é o `lib/planilha.ts`, aos poucos; o que passa do limite do Excel
 * continua em outras abas.
 *
 * Na comparação de períodos saem as métricas marcadas, cada uma com as três colunas da grade e **um
 * andar só de títulos** ("Receita Líq. nov/2026"): título mesclado atrapalha filtro e tabela dinâmica.
 */

/** O que a planilha precisa da tela, além do resultado. */
export interface ContextoDaExportacao {
  /** Os rótulos das dimensões, os filtros travados e o padrão das Opções (`/opcoes`). */
  opcoes: Pick<OpcoesRentabilidade, "dimensoes" | "filiais" | "acessos" | "padroes">;
  /** A ordem escolhida na grade, para o cabeçalho a dizer; `null` = a padrão (RL decrescente). */
  ordem: Ordem | null;
  /** As linhas em exibição, na ordem delas (`linhasEmExibicao`). */
  emExibicao: Uint32Array;
  /** As métricas marcadas na comparação de períodos; `null` = as do padrão. */
  metricas?: readonly string[] | null;
  /** As colunas que a pessoa desmarcou para esta planilha (as chaves de `colunasDaPlanilha`). */
  fora?: ReadonlySet<string>;
}

/** Quantas linhas o Excel aceita numa aba. */
const LINHAS_POR_ABA = 1_048_576;

/** Acima disto a planilha demora e o arquivo tem dezenas de MB: a tela avisa. */
const PLANILHA_GRANDE = 100_000;

/** O aviso ao lado do progresso; `null` quando a planilha não é grande. */
export function avisoDePlanilhaGrande(linhas: number): string | null {
  if (linhas <= PLANILHA_GRANDE) return null;
  return `São ${linhas.toLocaleString("pt-BR")} linhas: pode demorar, e o arquivo será grande.`;
}

const DOIS = (n: number) => String(n).padStart(2, "0");

/** O número do Excel com as casas da coluna e o negativo entre parênteses, como na grade. */
function formatoNumerico(casas: number): string {
  const base = casas > 0 ? `#,##0.${"0".repeat(casas)}` : "#,##0";
  return `${base};(${base})`;
}

/** A variação no Excel: uma casa e o sinal, como na tela; o valor vai inteiro. */
const FORMATO_DA_VARIACAO = "+#,##0.0;-#,##0.0;0.0";

/**
 * A célula de um valor da grade. Número vai cru, como número. Na coluna de agrupamento, o código
 * numérico sai sem separador de milhar, o decimal (%ICMS) no formato geral, e data e nome como o
 * texto que a grade mostra.
 */
function celula(valor: CelulaRentabilidade, coluna: ColunaRentabilidade): CelulaSimples {
  if (valor === null || valor === "") return { v: null };
  // A variação que não existe ("—" na tela) vai vazia: um traço viraria texto numa coluna de números.
  if (coluna.tipo === "variacao") return { v: Number(valor), z: FORMATO_DA_VARIACAO };
  if (coluna.tipo === "texto") {
    if (typeof valor === "number") return Number.isInteger(valor) ? { v: valor, z: "0" } : { v: valor };
    return { v: formatar(valor, coluna) };
  }
  const numero = Number(valor);
  return Number.isFinite(numero) ? { v: numero, z: formatoNumerico(coluna.casas) } : { v: String(valor) };
}

/** As linhas do cabeçalho: uma frase por linha, na coluna A (o texto passa por cima das vazias). */
function cabecalho(
  resultado: ResultadoRentabilidade,
  tabela: TabelaDaGrade,
  { opcoes, ordem }: ContextoDaExportacao,
  emitidoEm: Date,
): string[] {
  const filtro = resultado.filtroAplicado;
  const comparado = filtro.comparacao?.inicio && filtro.comparacao.fim ? (filtro.comparacao as { inicio: string; fim: string }) : null;
  /** "33,516" num período só; "33,516 em nov/2026 e 31,200 em out/2026" na comparação. */
  const dosDois = <T,>(principal: T | null, outro: T | null | undefined, texto: (v: T) => string): string | null => {
    const lados = [
      { valor: principal, nome: nomeCurtoDoPeriodo(filtro.inicio ?? "", filtro.fim ?? "") },
      ...(comparado ? [{ valor: outro ?? null, nome: nomeCurtoDoPeriodo(comparado.inicio, comparado.fim) }] : []),
    ].flatMap(({ valor, nome }) => (valor === null ? [] : [comparado ? `${texto(valor)} em ${nome}` : texto(valor)]));
    return lados.length === 0 ? null : lados.join(" e ");
  };
  const despesas = dosDois(resultado.percentualDespesas, resultado.comparacao?.percentualDespesas, (v) =>
    formatar(v, { chave: "", rotulo: "", tipo: "percentual", casas: 3 }),
  );
  const estoque = dosDois(resultado.estoqueApuradoEm, resultado.comparacao?.estoqueApuradoEm, dataBr);

  // Os valores são os do pedido aplicado. Dos acessos vem só a marca "travado", e só para o
  // filtro que de fato foi (o GA travado não vai quando há RCA). A lista de fornecedores grande demais
  // para o pedido não foi, mas a API a impõe: sai a quantidade.
  const travados = Object.fromEntries(
    Object.entries(opcoes.acessos.filtrosTravados).flatMap(([chave, trava]) => {
      const aplicado = filtro.filtros[chave];
      if (aplicado !== undefined) return [[chave, aplicado]];
      const quantos = chave === "ga" ? null : codigosDaTravaGrande(trava);
      return quantos === null ? [] : [[chave, `${quantos.toLocaleString("pt-BR")} liberados`]];
    }),
  );
  // Sem a marca do Exclusivo: aqui o `fornecprinc` não é o digitado, são os códigos que a lista trouxe.
  const filtros = etiquetasDeFiltro(
    opcoes.dimensoes,
    { ...filtro, fornecedorExclusivo: false },
    { ...opcoes.acessos, filtrosTravados: travados },
  );
  const avisoExclusivo = avisoDoExclusivo(filtro);
  const semImposto = avisoDosPedidosSemImposto(resultado);
  // A mesma regra do balão do campo Opções, sobre o pedido aplicado.
  const alteradas = opcoesDiferentes(filtro, pedidoPadrao(opcoes));
  const agrupamentos = cadeiaDeAgrupamento(opcoes.dimensoes, filtro.agrupamentos, filtro.fornecedorExclusivo);

  const efetiva = resolverOrdem(ordem, tabela.colunas);
  // Sem a Receita Líq. entre as marcadas, a ordem ainda é a dela, que não está na planilha.
  const coluna = efetiva
    ? tabela.colunas[efetiva.indice]
    : tabela.ordemInicial === null ? undefined : { rotulo: tabela.ordemInicial, tipo: "valor" };
  const sentido =
    coluna?.tipo === "texto"
      ? efetiva!.direcao === "asc" ? "crescente" : "decrescente"
      : efetiva?.direcao === "asc" ? "do menor para o maior" : "do maior para o menor";

  return [
    "Rentabilidade (rotina 9815)",
    `Base: ${resultado.base.rotulo}`,
    `Filiais: ${filtro.filiais.join(", ")}`,
    ...(filtro.inicio && filtro.fim ? [`Período: ${periodo(filtro.inicio, filtro.fim)}`] : []),
    ...(comparado ? [`Comparado com: ${periodo(comparado.inicio, comparado.fim)}`] : []),
    `Tipo de análise: ${rotuloDoTipo(filtro.tipoAnalise)}`,
    ...(semImposto ? [semImposto] : []),
    `Agrupado por: ${agrupamentos.map((a) => a.rotulo).join(" › ")}`,
    `Filtros: ${filtros.length === 0 ? "nenhum" : filtros.map(textoDoFiltro).join(" · ")}`,
    ...(avisoExclusivo ? [avisoExclusivo] : []),
    `Opções: ${alteradas.length === 0 ? "no padrão" : alteradas.join(" · ")}`,
    ...(despesas ? [`%Despesas: ${despesas}`] : []),
    ...(estoque ? [`Estoque de: ${estoque}`] : []),
    ...(coluna ? [`Ordem: ${coluna.rotulo}, ${sentido}`] : []),
    `Emitido em ${DOIS(emitidoEm.getDate())}/${DOIS(emitidoEm.getMonth() + 1)}/${emitidoEm.getFullYear()} às ${DOIS(emitidoEm.getHours())}:${DOIS(emitidoEm.getMinutes())}`,
  ];
}

const DIVISORIA = { peso: "fina", cor: "#808080" } as const;
const TITULO: EstiloSimples = { negrito: true, tamanho: 11, alinhar: "centro", borda: { baixo: DIVISORIA } };
const RODAPE: EstiloSimples = { negrito: true, tamanho: 11, borda: { cima: DIVISORIA } };

/** O Rank, que a planilha tem e o resultado não. */
const RANK: ColunaDaTabela = { chave: "#rank", rotulo: "Rank", tipo: "texto", casas: 0 };

/** O título que a API dá à coluna do código, seguida sempre da do nome. */
const CODIGO = "Cód.";

export interface ColunaDaPlanilha {
  coluna: ColunaDaTabela;
  /** Onde ela está em `tabela.colunas`; `null`: é o Rank. */
  indice: number | null;
  /** O nome na lista de escolha. O código diz de quem é ("Cód. Cliente"): pode haver mais de um. */
  nome: string;
  /** O título na planilha: o da grade. Só o código que perdeu a coluna do nome diz de quem é. */
  titulo: string;
  marcada: boolean;
}

/** As colunas da grade como vão para a planilha, com o Rank na frente. As de `fora` continuam na lista, desmarcadas. */
export function colunasDaPlanilha(colunas: readonly ColunaDaTabela[], fora: ReadonlySet<string> = new Set()): ColunaDaPlanilha[] {
  return [RANK, ...colunas].map((coluna, i, todas) => {
    const doNome = coluna.rotulo === CODIGO ? todas[i + 1] : undefined;
    const nome = doNome ? `${CODIGO} ${doNome.rotulo}` : coluna.rotulo;
    return {
      coluna,
      indice: i === 0 ? null : i - 1,
      nome,
      titulo: doNome && fora.has(doNome.chave) ? nome : coluna.rotulo,
      marcada: !fora.has(coluna.chave),
    };
  });
}

/** Até quantos caracteres de largura as colunas congeladas podem somar, para sobrar tela. */
const LARGURA_CONGELADA = 90;

/**
 * A planilha do resultado, aba por aba, com as linhas montadas só quando o gravador as pede. As colunas são as da grade, na ordem dela, menos
 * as que a pessoa desmarcou (`contexto.fora`). `metricas` são as marcadas na comparação; num período só não contam.
 *
 * Passando de `linhasPorAba`, o resto continua em outras, com os títulos repetidos e o Rank em sequência; o total fica no fim da
 * última.
 */
export function folhasDaRentabilidade(
  resultado: ResultadoRentabilidade,
  metricas: readonly string[] | null,
  emitidoEm: Date,
  contexto: ContextoDaExportacao,
  linhasPorAba = LINHAS_POR_ABA,
): Folha[] {
  const tabela = tabelaDaGrade(resultado, metricas);
  const colunas = colunasDaPlanilha(tabela.colunas, contexto.fora).filter((c) => c.marcada);

  const { emExibicao } = contexto;
  const titulos = colunas.map(({ titulo }): CelulaSimples => ({ v: titulo, s: TITULO }));
  const linhaDaGrade = (posicao: number): CelulaSimples[] =>
    colunas.map(({ coluna, indice }) =>
      indice === null
        ? { v: posicao + 1, z: "0" }
        : celula(tabela.linhas.colunas[indice]!.valor(emExibicao[posicao]!), coluna),
    );
  // A palavra vai na primeira coluna de texto: o Rank ou, sem ele, um agrupamento. Só com números, a linha vai sem ela.
  const doTotal = colunas.findIndex(({ coluna }) => coluna.tipo === "texto");
  const rodape = colunas.map(({ coluna, indice }, i): CelulaSimples => ({
    ...(i === doTotal || indice === null ? { v: "Total" } : celula(tabela.rodape[indice] ?? null, coluna)),
    s: RODAPE,
  }));
  const topo: CelulaSimples[][] = [
    ...cabecalho(resultado, tabela, contexto, emitidoEm).map((v, i): CelulaSimples[] => [
      { v, ...(i === 0 ? { s: { negrito: true, tamanho: 14 } } : {}) },
    ]),
    [],
  ];

  // Larguras pelo texto mais comprido (o mesmo cálculo da grade) ou pelo título; a folga é do
  // Excel, que mede em dígitos da fonte padrão e corta o negrito do rodapé sem ela.
  const larguras = colunas.map(({ coluna, indice, titulo }) => {
    if (indice === null) return Math.max("Total".length, String(emExibicao.length).length) + 2;
    const texto = larguraEmCaracteres(tabela.linhas, indice, coluna, tabela.rodape[indice] ?? null);
    // Piso de 10: abaixo disso a seta do filtro do Excel cobre o título.
    return Math.max(10, titulo.length + 3, texto + 3);
  });

  // Congela até os títulos e, à esquerda, o Rank e os agrupamentos (nomes e códigos) que couberem.
  let presas = 0;
  let soma = 0;
  for (const { coluna } of colunas) {
    soma += larguras[presas]!;
    if (coluna.tipo !== "texto" || soma > LARGURA_CONGELADA) break;
    presas++;
  }

  // O total é a última linha da fila, depois das em exibição.
  const quantas = emExibicao.length + 1;
  function* linhasDaAba(acima: CelulaSimples[][], inicio: number, fim: number) {
    yield* acima;
    for (let i = inicio; i < fim; i++) yield i < emExibicao.length ? linhaDaGrade(i) : rodape;
  }

  const folhas: Folha[] = [];
  for (let inicio = 0; inicio < quantas; ) {
    const acima = folhas.length === 0 ? [...topo, titulos] : [titulos];
    const fim = Math.min(quantas, inicio + linhasPorAba - acima.length);
    folhas.push({
      aba: folhas.length === 0 ? "Rentabilidade" : `Rentabilidade ${folhas.length + 1}`,
      larguras,
      congelar: { colunas: presas, linhas: acima.length },
      linhas: linhasDaAba(acima, inicio, fim),
    });
    inicio = fim;
  }
  return folhas;
}

/** Como a tela acompanha e interrompe a geração. */
export interface AndamentoDaPlanilha {
  signal?: AbortSignal;
  /** Quanto da planilha já foi escrito, de 0 a 1. */
  aoAvancar?: (parte: number) => void;
}

/** A planilha do resultado, em memória. Os quatro primeiros são os de `folhasDaRentabilidade`. */
export function gerarPlanilha(
  resultado: ResultadoRentabilidade,
  metricas: readonly string[] | null,
  emitidoEm: Date,
  contexto: ContextoDaExportacao,
  { signal, aoAvancar }: AndamentoDaPlanilha = {},
): Promise<Blob> {
  const quantas = contexto.emExibicao.length + 1;
  return escreverPlanilha(folhasDaRentabilidade(resultado, metricas, emitidoEm, contexto), {
    signal,
    // As linhas de cima (o cabeçalho e os títulos) também contam: no fim passariam de 1.
    aoEscrever: (linhas) => aoAvancar?.(Math.min(1, linhas / quantas)),
  });
}

/**
 * `rentabilidade_<agrupamento>_<aaaammdd>-<aaaammdd>.xlsx` (os agrupamentos, na ordem das colunas); na
 * comparação, com `_vs_` e o outro período antes do `.xlsx`.
 */
export function nomeDoArquivo(resultado: ResultadoRentabilidade): string {
  const { agrupamentos, inicio, fim, comparacao } = resultado.filtroAplicado;
  const dia = (iso: string | null) => (iso ?? "").slice(0, 10).replaceAll("-", "");
  const outro = comparacao ? `_vs_${dia(comparacao.inicio)}-${dia(comparacao.fim)}` : "";
  return `rentabilidade_${agrupamentos.join("-")}_${dia(inicio)}-${dia(fim)}${outro}.xlsx`;
}

/** Gera o arquivo do que está na tela e o baixa. Cancelado pelo `signal`, rejeita sem baixar nada. */
export async function exportarRentabilidade(
  resultado: ResultadoRentabilidade,
  contexto: ContextoDaExportacao,
  andamento: AndamentoDaPlanilha,
): Promise<void> {
  baixar(await gerarPlanilha(resultado, contexto.metricas ?? null, new Date(), contexto, andamento), nomeDoArquivo(resultado));
}
