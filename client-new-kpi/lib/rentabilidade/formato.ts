import { formatarDuracao } from "@/lib/formato";
import { dataBr } from "@/lib/rentabilidade/resumo";
import type { CelulaRentabilidade, ColunaRentabilidade, ComparacaoDoResultado } from "@/types/rentabilidade";

/**
 * O texto de cada célula da grade da Rentabilidade (ESPECIFICACAO §6.3) e o que dele se deriva:
 * a largura de cada coluna e o complemento da legenda. Puro, para o `rt21` provar sem navegador.
 *
 * O valor chega com a precisão do Oracle (§4.2); **o arredondamento é só de exibição**, com as
 * `casas` da grade Delphi que a API manda em cada coluna.
 */

/** Um `Intl.NumberFormat` por número de casas: criar um por célula pesa numa grade de 7 mil linhas. */
const formatos = new Map<number, Intl.NumberFormat>();

function formatoDe(casas: number): Intl.NumberFormat {
  let f = formatos.get(casas);
  if (!f) {
    f = new Intl.NumberFormat("pt-BR", {
      minimumFractionDigits: casas,
      maximumFractionDigits: casas,
      // Sem sinal no zero negativo: -0,001 com duas casas é "0,00", e não "(0,00)".
      signDisplay: "negative",
    });
    formatos.set(casas, f);
  }
  return f;
}

/** A variação: uma casa, com o sinal dos dois lados; o que arredonda a zero, sem sinal. */
const VARIACAO = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

/** O lugar do número que não existe: a variação contra zero e a conta que dividiu por zero. */
export const SEM_VARIACAO = "—";

/** `2026-11-30` ou `2026-11-30T14:05:09` — as datas que a API manda nas colunas de agrupamento. */
const DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}:\d{2}))?$/;

/**
 * O texto da célula:
 *
 * - **coluna numérica** (valor, percentual, quantidade, dias): `pt-BR`, as `casas` da coluna,
 *   **negativo entre parênteses** — `-1234.5` com 2 casas é `"(1.234,50)"`, como na 9815 e na DRE
 *   (`formatarValor`). O que arredonda a zero sai sem parênteses;
 * - **coluna de agrupamento** (`texto`): o valor como veio. Código numérico **sem separador de
 *   milhar** (o RCA 6890 não é "6.890"), decimal com vírgula (%ICMS 4,5) e data ISO em
 *   `dd/mm/aaaa`;
 * - `null` é `""` — no rodapé, as colunas que a 9815 deixa em branco (§3.5);
 * - **variação** (só na comparação de períodos): com sinal, e não entre parênteses — "+14,1" e
 *   "-14,0" dizem subiu e desceu. Nela `null` é "—" (ver `variacao`, em `tabelaDaGrade`);
 * - **calculada:** como um valor, e `null` também é "—": a conta dividiu por zero.
 */
export function formatar(valor: CelulaRentabilidade, coluna: ColunaRentabilidade): string {
  if (coluna.tipo === "variacao") {
    if (valor === null) return SEM_VARIACAO;
    return valor === "" ? "" : VARIACAO.format(Number(valor));
  }
  if (coluna.tipo === "calculada" && valor === null) return SEM_VARIACAO;
  // `""` é o total que não existe (o de uma contagem): `Number("")` seria um zero.
  if (valor === null || valor === "") return "";

  if (coluna.tipo === "texto") {
    if (typeof valor === "number") return String(valor).replace(".", ",");
    const data = DATA_ISO.exec(valor);
    if (data) return `${data[3]}/${data[2]}/${data[1]}${data[4] ? ` ${data[4]}` : ""}`;
    return valor;
  }

  const numero = typeof valor === "number" ? valor : Number(valor);
  if (!Number.isFinite(numero)) return String(valor);
  const texto = formatoDe(coluna.casas).format(numero);
  return texto.startsWith("-") ? `(${texto.slice(1)})` : texto;
}

/**
 * O teto de uma coluna de texto, em caracteres. Um nome maior que isto é cortado com reticências
 * na tela, inteiro no `title`: sem o teto, um produto de 60 letras empurraria todos os números
 * para fora da vista. 40 cabe os nomes do R58 inteiros ("CD COLGATE TRIPLA ACAO 15X180GR L15P12").
 */
export const MAXIMO_DO_TEXTO = 40;

/**
 * Quantos caracteres a coluna precisa: o texto mais comprido entre as linhas e o rodapé.
 *
 * É a medida que impede a grade virtual de "pular" — ela desenha só as linhas visíveis, e sem uma
 * largura tirada de TODAS as linhas a coluna mudaria de largura a cada rolagem. É também a que faz
 * o rodapé caber: a 9815 corta o 15.113.796,59 do R58 em "5.113.796,59".
 *
 * Nas colunas numéricas não formata as 7 mil linhas: o texto mais comprido é o do maior valor
 * absoluto (mais dígitos, mais caracteres), e o dos negativos ganha os parênteses — então bastam
 * o maior positivo e o maior negativo. O `rt21` confere contra o texto de todas as linhas do R58.
 * Nas de texto, o comprimento de cada uma, até `MAXIMO_DO_TEXTO`.
 */
export function larguraEmCaracteres(
  linhas: readonly (readonly CelulaRentabilidade[])[],
  indice: number,
  coluna: ColunaRentabilidade,
  rodape: CelulaRentabilidade,
): number {
  let maior = formatar(rodape, coluna).length;

  if (coluna.tipo === "texto") {
    for (const linha of linhas) {
      const v = linha[indice] ?? null;
      if (v !== null) maior = Math.max(maior, formatar(v, coluna).length);
      if (maior >= MAXIMO_DO_TEXTO) return MAXIMO_DO_TEXTO;
    }
    return Math.min(maior, MAXIMO_DO_TEXTO);
  }

  let positivo: number | null = null;
  let negativo: number | null = null;
  for (const linha of linhas) {
    const v = linha[indice] ?? null;
    if (v === null) continue;
    const numero = typeof v === "number" ? v : Number(v);
    if (!Number.isFinite(numero)) {
      maior = Math.max(maior, String(v).length);
    } else if (numero < 0) {
      if (negativo === null || numero < negativo) negativo = numero;
    } else if (positivo === null || numero > positivo) {
      positivo = numero;
    }
  }
  if (positivo !== null) maior = Math.max(maior, formatar(positivo, coluna).length);
  if (negativo !== null) maior = Math.max(maior, formatar(negativo, coluna).length);
  return maior;
}

/**
 * A coluna de agrupamento é de códigos (só números ou dígitos): sai na fonte dos números,
 * alinhada à direita como na grade Delphi. Com um nome que seja, é coluna de nomes.
 */
export function colunaDeCodigos(linhas: readonly (readonly CelulaRentabilidade[])[], indice: number): boolean {
  let algum = false;
  for (const linha of linhas) {
    const v = linha[indice] ?? null;
    if (v === null) continue;
    if (typeof v === "string" && !/^\d+$/.test(v)) return false;
    algum = true;
  }
  return algum;
}

const INTEIRO = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

/**
 * O fim da legenda da barra do resultado: quantas linhas e quanto a apuração levou, do clique ao
 * resultado — `"7.289 linhas · apurado em 1 min 39 s"`. A duração no formato da DRE
 * (`formatarDuracao`, a mesma frase "apurado em"); desconhecida, só as linhas.
 */
export function complementoDaLegenda(linhas: number, duracaoMs: number | null): string {
  const quantas = linhas === 0 ? "nenhuma linha" : `${INTEIRO.format(linhas)} ${linhas === 1 ? "linha" : "linhas"}`;
  return duracaoMs === null ? quantas : `${quantas} · apurado em ${formatarDuracao(duracaoMs)}`;
}

const TRES_CASAS = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

/**
 * O que a apuração devolveu, em rótulo e valor, para a barra do resultado: o %Despesas e a data
 * do estoque (quando vêm), quantas linhas e quanto levou. O que foi PEDIDO (filiais, período,
 * tipo, agrupamentos) não vai à barra — pedido do Gabriel em 22/12/2026: está à vista no
 * cabeçalho de filtros, e a grade abaixo já diz como foi agrupada.
 *
 * Na comparação, o %Despesas e o estoque saem dos dois períodos, na ordem da grade: "33,516 vs 31,200".
 */
export function fatosDoResultado(
  linhas: number,
  duracaoMs: number | null,
  percentualDespesas: number | null = null,
  estoqueApuradoEm: string | null = null,
  comparacao: Pick<ComparacaoDoResultado, "percentualDespesas" | "estoqueApuradoEm"> | null = null,
): { rotulo: string; valor: string }[] {
  const fatos: { rotulo: string; valor: string }[] = [];
  const dosDois = <T,>(rotulo: string, principal: T | null, comparado: T | null, texto: (v: T) => string) => {
    if (principal === null && comparado === null) return;
    const lados = comparacao === null ? [principal] : [principal, comparado];
    fatos.push({ rotulo, valor: lados.map((v) => (v === null ? "—" : texto(v))).join(" vs ") });
  };
  dosDois("%Despesas", percentualDespesas, comparacao?.percentualDespesas ?? null, (v) => TRES_CASAS.format(v));
  dosDois("Estoque de", estoqueApuradoEm, comparacao?.estoqueApuradoEm ?? null, dataBr);
  fatos.push({ rotulo: "Linhas", valor: linhas === 0 ? "nenhuma" : INTEIRO.format(linhas) });
  if (duracaoMs !== null) fatos.push({ rotulo: "Apurado em", valor: formatarDuracao(duracaoMs) });
  return fatos;
}
