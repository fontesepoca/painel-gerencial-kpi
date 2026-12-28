import { baixar, gerarPlanilha as escreverXlsx, type Celula, type Estilo, type Planilha } from "@/lib/excel";
import { formatar, larguraEmCaracteres } from "@/lib/rentabilidade/formato";
import { ordenar, resolverOrdem, type Ordem } from "@/lib/rentabilidade/ordenacao";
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
import { tabelaDaGrade, type TabelaDaGrade } from "@/lib/rentabilidade/tabelaDaGrade";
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
 * filtros tem agora). O mecanismo (ExcelJS, largura, congelamento, download) é o `lib/excel.ts`
 * da DRE.
 *
 * Na comparação de períodos saem as métricas marcadas, cada uma com as três colunas da grade e **um
 * andar só de títulos** ("Receita Líq. nov/2026"): título mesclado atrapalha filtro e tabela dinâmica.
 */

/** O que a planilha precisa da tela, além do resultado. */
export interface ContextoDaExportacao {
  /** Os rótulos das dimensões, os filtros travados e o padrão das Opções (`/opcoes`). */
  opcoes: Pick<OpcoesRentabilidade, "dimensoes" | "filiais" | "acessos" | "padroes">;
  /** A ordem escolhida na grade; `null` = a padrão (RL decrescente). */
  ordem: Ordem | null;
  /** As métricas marcadas na comparação de períodos; `null` = as do padrão. */
  metricas?: readonly string[] | null;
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
function celula(valor: CelulaRentabilidade, coluna: ColunaRentabilidade): Celula {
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
const TITULO: Estilo = { negrito: true, tamanho: 11, alinhar: "centro", borda: { baixo: DIVISORIA } };
const RODAPE: Estilo = { negrito: true, tamanho: 11, borda: { cima: DIVISORIA } };

/** Até quantos caracteres de largura as colunas congeladas podem somar, para sobrar tela. */
const LARGURA_CONGELADA = 90;

/**
 * A planilha do resultado, em memória. `colunasVisiveis` são as chaves das colunas à vista: num
 * período só, todas (a tela não esconde nenhuma); na comparação, as métricas marcadas, com os
 * agrupamentos sempre. A ordem delas é a do resultado, como na grade.
 */
export async function gerarPlanilha(
  resultado: ResultadoRentabilidade,
  colunasVisiveis: readonly string[] | null,
  emitidoEm: Date,
  contexto: ContextoDaExportacao,
): Promise<ArrayBuffer> {
  const tabela = tabelaDaGrade(resultado, colunasVisiveis);
  // Na comparação a tabela já saiu só com as marcadas.
  const visiveis = tabela.grupos === null && colunasVisiveis ? new Set(colunasVisiveis) : null;
  const colunas = tabela.colunas.flatMap((coluna, indice) =>
    visiveis === null || visiveis.has(coluna.chave) ? [{ coluna, indice }] : [],
  );

  // A mesma ordenação da grade, sobre as linhas inteiras (a coluna da ordem pode estar escondida).
  const ordem = resolverOrdem(contexto.ordem, tabela.colunas);
  const linhas = ordem ? ordenar(tabela.linhas, ordem.indice, ordem.direcao) : tabela.linhas;

  const titulos: Celula[] = [{ v: "Rank", s: TITULO }, ...colunas.map(({ coluna }) => ({ v: coluna.rotulo, s: TITULO }))];
  const corpo = linhas.map((linha, posicao): Celula[] => [
    { v: posicao + 1, z: "0" },
    ...colunas.map(({ coluna, indice }) => celula(linha[indice] ?? null, coluna)),
  ]);
  const rodape: Celula[] = [
    { v: "Total", s: RODAPE },
    ...colunas.map(({ coluna, indice }) => ({ ...celula(tabela.rodape[indice] ?? null, coluna), s: RODAPE })),
  ];
  const topo: Celula[][] = [
    ...cabecalho(resultado, tabela, contexto, emitidoEm).map((v, i): Celula[] => [
      { v, ...(i === 0 ? { s: { negrito: true, tamanho: 14 } } : {}) },
    ]),
    [],
  ];

  // Larguras pelo texto mais comprido (o mesmo cálculo da grade) ou pelo título; a folga é do
  // Excel, que mede em dígitos da fonte padrão e corta o negrito do rodapé sem ela.
  const larguras = [
    Math.max("Total".length, String(linhas.length).length) + 2,
    // Piso de 10: o ExcelJS toma a largura 9 por "padrão" e não a grava.
    ...colunas.map(({ coluna, indice }) => {
      const texto = larguraEmCaracteres(tabela.linhas, indice, coluna, tabela.rodape[indice] ?? null);
      return Math.max(10, coluna.rotulo.length + 3, texto + 3);
    }),
  ];

  // Congela até os títulos e, à esquerda, o Rank e os agrupamentos (nomes e códigos) que couberem.
  let presas = 1;
  let soma = larguras[0]!;
  for (const { coluna } of colunas) {
    soma += larguras[presas]!;
    if (coluna.tipo !== "texto" || soma > LARGURA_CONGELADA) break;
    presas++;
  }

  const planilha: Planilha = {
    aba: "Rentabilidade",
    matriz: [...topo, titulos, ...corpo, rodape],
    larguras,
    congelar: { colunas: presas, linhas: topo.length + 1 },
  };
  return (await escreverXlsx([planilha])).arrayBuffer();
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

/** Gera o arquivo do que está na tela e o baixa. */
export async function exportarRentabilidade(
  resultado: ResultadoRentabilidade,
  contexto: ContextoDaExportacao,
  emitidoEm: Date = new Date(),
): Promise<void> {
  const visiveis = resultado.comparacao ? (contexto.metricas ?? null) : null;
  const bytes = await gerarPlanilha(resultado, visiveis, emitidoEm, contexto);
  baixar(
    new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    nomeDoArquivo(resultado),
  );
}
