import { formatar } from "@/lib/rentabilidade/formato";
import { ordenar } from "@/lib/rentabilidade/ordenacao";
import type { CelulaRentabilidade, ColunaRentabilidade, ResultadoRentabilidade } from "@/types/rentabilidade";

/**
 * O gráfico de colunas da receita líquida (ESPECIFICACAO §6.4): quais barras saem, a escala do
 * eixo e os valores abreviados. Puro, para o `rt22` provar sem navegador; o desenho é do
 * `GraficoDeColunas`.
 */

export interface Barra {
  rotulo: string;
  valor: number;
  /** A receita líquida do mesmo item no período comparado; só na comparação de períodos. */
  comparado?: number;
}

const CHAVE_DA_RL = "RECEITA_LIQUIDA";

/**
 * As barras do gráfico: as `limite` linhas de **maior receita líquida**, em ordem decrescente —
 * seja qual for a ordem que a pessoa escolheu na grade.
 *
 * - `null` = **não há gráfico**: com dois ou mais agrupamentos a 9815 não o desenha
 *   (`:16521-16529`). Contam os agrupamentos do pedido, e não as colunas de texto: uma dimensão
 *   só tem até três (Motivo: código, motivo, culpa).
 * - **RL negativa** entra na mesma ordem (o `ORDER BY` da 9815): numa análise "só devolução" a
 *   primeira barra é a da menor devolução. Linha sem RL não vira barra.
 * - **Na comparação de períodos** as barras são as mesmas, escolhidas pelo período principal, e cada
 *   uma leva a RL do comparado.
 */
export function barras(resultado: ResultadoRentabilidade, limite: number): Barra[] | null {
  const { colunas, linhas, filtroAplicado } = resultado;
  if (filtroAplicado.agrupamentos.length >= 2) return null;

  const rl = colunas.findIndex((c) => c.chave === CHAVE_DA_RL);
  if (rl < 0 || limite <= 0) return [];

  const comValor = linhas.flatMap((l, i): CelulaRentabilidade[][] => {
    const v = l[rl];
    return v !== null && v !== undefined && Number.isFinite(Number(v)) ? [[Number(v), i]] : [];
  });
  // As linhas do comparado só têm métricas: a RL está na posição dela entre elas.
  const comparadas = resultado.comparacao?.linhas;
  const lado = colunas.slice(0, rl).filter((c) => c.tipo !== "texto").length;
  return ordenar(comValor, 0, "desc")
    .slice(0, limite)
    .map(([valor, i]) => ({
      rotulo: rotuloDa(linhas[i as number] ?? [], colunas),
      valor: valor as number,
      ...(comparadas ? { comparado: Number(comparadas[i as number]?.[lado] ?? 0) } : {}),
    }));
}

/**
 * A descrição da dimensão: numa dimensão com código e descrição (RCA = CODRCA + RCA), a segunda
 * coluna de texto; numa de uma coluna só (UF, Data, %ICMS), ela mesma. Sem descrição, o código.
 */
function rotuloDa(linha: readonly CelulaRentabilidade[], colunas: readonly ColunaRentabilidade[]): string {
  // As colunas de agrupamento são as de texto, e a API as manda primeiro, código antes do nome.
  const [codigo, descricao] = colunas.flatMap((coluna, i) => (coluna.tipo === "texto" ? [{ coluna, i }] : []));
  for (const c of [descricao, codigo]) {
    if (!c) continue;
    const texto = formatar(linha[c.i] ?? null, c.coluna).trim();
    if (texto !== "") return texto;
  }
  // Sem coluna de agrupamento há uma linha só, a do total.
  return codigo ? "(sem descrição)" : "Total";
}

export interface Escala {
  min: number;
  max: number;
  /** De `min` a `max`, igualmente espaçadas e redondas; o zero é sempre uma delas. */
  marcas: number[];
}

/** Quantos intervalos o eixo procura ter: poucas linhas de grade, que a vista não precisa mais. */
const INTERVALOS = 4;

/**
 * A escala do eixo: sempre com o zero (a coluna parte dele), passo de 1, 2, 2,5 ou 5 vezes uma
 * potência de dez, e as pontas arredondadas para fora. Sem valor algum (ou só zeros), 0 a 1.
 */
export function escalaDoEixo(valores: readonly number[]): Escala {
  let menor = 0;
  let maior = 0;
  for (const v of valores) {
    menor = Math.min(menor, v);
    maior = Math.max(maior, v);
  }
  if (menor === 0 && maior === 0) return { min: 0, max: 1, marcas: [0, 1] };

  const bruto = (maior - menor) / INTERVALOS;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const passo = ([1, 2, 2.5, 5, 10].find((m) => m * potencia >= bruto) ?? 10) * potencia;

  const primeira = Math.floor(menor / passo);
  const ultima = Math.ceil(maior / passo);
  // Cada marca a partir do seu índice, e com 12 algarismos: somar o passo acumularia o resto do
  // ponto flutuante (0,30000000000000004).
  const marcas = Array.from({ length: ultima - primeira + 1 }, (_, i) => Number(((primeira + i) * passo).toPrecision(12)));
  return { min: marcas[0]!, max: marcas[marcas.length - 1]!, marcas };
}

const CURTO = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const UNIDADES = [
  { de: 1e9, sufixo: " bi" },
  { de: 1e6, sufixo: " mi" },
  { de: 1e3, sufixo: " mil" },
];

/** O valor curto do eixo: "500 mil", "1,5 mi"; negativo entre parênteses, como na grade. */
export function abreviar(valor: number): string {
  const absoluto = Math.abs(valor);
  const unidade = UNIDADES.find((u) => absoluto >= u.de);
  const texto = CURTO.format(absoluto / (unidade?.de ?? 1)) + (unidade?.sufixo ?? "");
  return valor < 0 ? `(${texto})` : texto;
}
