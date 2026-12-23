import { baixar, gerarPlanilha as escreverXlsx, type Celula, type Estilo, type Planilha } from "@/lib/excel";
import { formatar, larguraEmCaracteres } from "@/lib/rentabilidade/formato";
import { ordenar, resolverOrdem, type Ordem } from "@/lib/rentabilidade/ordenacao";
import {
  avisoDoExclusivo,
  cadeiaDeAgrupamento,
  codigosDaTravaGrande,
  etiquetasDeFiltro,
  opcoesDiferentes,
  rotuloDoTipo,
  textoDoFiltro,
} from "@/lib/rentabilidade/painel";
import { pedidoPadrao } from "@/lib/rentabilidade/pedido";
import { dataBr, periodo } from "@/lib/rentabilidade/resumo";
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
 */

/** O que a planilha precisa da tela, além do resultado. */
export interface ContextoDaExportacao {
  /** Os rótulos das dimensões, os filtros travados e o padrão das Opções (`/opcoes`). */
  opcoes: Pick<OpcoesRentabilidade, "dimensoes" | "filiais" | "acessos" | "padroes">;
  /** A ordem escolhida na grade; `null` = a padrão (RL decrescente). */
  ordem: Ordem | null;
}

const DOIS = (n: number) => String(n).padStart(2, "0");

/** O número do Excel com as casas da coluna e o negativo entre parênteses, como na grade. */
function formatoNumerico(casas: number): string {
  const base = casas > 0 ? `#,##0.${"0".repeat(casas)}` : "#,##0";
  return `${base};(${base})`;
}

/**
 * A célula de um valor da grade. Número vai cru, como número. Na coluna de agrupamento, o código
 * numérico sai sem separador de milhar, o decimal (%ICMS) no formato geral, e data e nome como o
 * texto que a grade mostra.
 */
function celula(valor: CelulaRentabilidade, coluna: ColunaRentabilidade): Celula {
  if (valor === null) return { v: null };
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
  { opcoes, ordem }: ContextoDaExportacao,
  emitidoEm: Date,
): string[] {
  const filtro = resultado.filtroAplicado;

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
  // A mesma regra do balão do campo Opções, sobre o pedido aplicado.
  const alteradas = opcoesDiferentes(filtro, pedidoPadrao(opcoes));
  const agrupamentos = cadeiaDeAgrupamento(opcoes.dimensoes, filtro.agrupamentos, filtro.fornecedorExclusivo);

  const efetiva = resolverOrdem(ordem, resultado.colunas);
  const coluna = efetiva ? resultado.colunas[efetiva.indice] : undefined;
  const sentido =
    coluna?.tipo === "texto"
      ? efetiva!.direcao === "asc" ? "crescente" : "decrescente"
      : efetiva?.direcao === "asc" ? "do menor para o maior" : "do maior para o menor";

  return [
    "Rentabilidade (rotina 9815)",
    `Base: ${resultado.base.rotulo}`,
    `Filiais: ${filtro.filiais.join(", ")}`,
    ...(filtro.inicio && filtro.fim ? [`Período: ${periodo(filtro.inicio, filtro.fim)}`] : []),
    `Tipo de análise: ${rotuloDoTipo(filtro.tipoAnalise)}`,
    `Agrupado por: ${agrupamentos.map((a) => a.rotulo).join(" › ")}`,
    `Filtros: ${filtros.length === 0 ? "nenhum" : filtros.map(textoDoFiltro).join(" · ")}`,
    ...(avisoExclusivo ? [avisoExclusivo] : []),
    `Opções: ${alteradas.length === 0 ? "no padrão" : alteradas.join(" · ")}`,
    ...(resultado.percentualDespesas === null
      ? []
      : [`%Despesas: ${formatar(resultado.percentualDespesas, { chave: "", rotulo: "", tipo: "percentual", casas: 3 })}`]),
    ...(resultado.estoqueApuradoEm ? [`Estoque de: ${dataBr(resultado.estoqueApuradoEm)}`] : []),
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
 * A planilha do resultado, em memória. `colunasVisiveis` são as chaves das colunas à vista (hoje
 * a tela não esconde nenhuma: são todas); a ordem delas é a do resultado, como na grade.
 */
export async function gerarPlanilha(
  resultado: ResultadoRentabilidade,
  colunasVisiveis: readonly string[],
  emitidoEm: Date,
  contexto: ContextoDaExportacao,
): Promise<ArrayBuffer> {
  const visiveis = new Set(colunasVisiveis);
  const colunas = resultado.colunas.flatMap((coluna, indice) => (visiveis.has(coluna.chave) ? [{ coluna, indice }] : []));

  // A mesma ordenação da grade, sobre as linhas inteiras (a coluna da ordem pode estar escondida).
  const ordem = resolverOrdem(contexto.ordem, resultado.colunas);
  const linhas = ordem ? ordenar(resultado.linhas, ordem.indice, ordem.direcao) : resultado.linhas;

  const titulos: Celula[] = [{ v: "Rank", s: TITULO }, ...colunas.map(({ coluna }) => ({ v: coluna.rotulo, s: TITULO }))];
  const corpo = linhas.map((linha, posicao): Celula[] => [
    { v: posicao + 1, z: "0" },
    ...colunas.map(({ coluna, indice }) => celula(linha[indice] ?? null, coluna)),
  ]);
  const rodape: Celula[] = [
    { v: "Total", s: RODAPE },
    ...colunas.map(({ coluna, indice }) => ({ ...celula(resultado.rodape[indice] ?? null, coluna), s: RODAPE })),
  ];
  const topo: Celula[][] = [
    ...cabecalho(resultado, contexto, emitidoEm).map((v, i): Celula[] => [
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
      const texto = larguraEmCaracteres(resultado.linhas, indice, coluna, resultado.rodape[indice] ?? null);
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

/** `rentabilidade_<agrupamento>_<aaaammdd>-<aaaammdd>.xlsx` (os agrupamentos, na ordem das colunas). */
export function nomeDoArquivo(resultado: ResultadoRentabilidade): string {
  const { agrupamentos, inicio, fim } = resultado.filtroAplicado;
  const dia = (iso: string | null) => (iso ?? "").slice(0, 10).replaceAll("-", "");
  return `rentabilidade_${agrupamentos.join("-")}_${dia(inicio)}-${dia(fim)}.xlsx`;
}

/** Gera o arquivo do que está na tela e o baixa. */
export async function exportarRentabilidade(
  resultado: ResultadoRentabilidade,
  contexto: ContextoDaExportacao,
  emitidoEm: Date = new Date(),
): Promise<void> {
  const bytes = await gerarPlanilha(resultado, resultado.colunas.map((c) => c.chave), emitidoEm, contexto);
  baixar(
    new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    nomeDoArquivo(resultado),
  );
}
