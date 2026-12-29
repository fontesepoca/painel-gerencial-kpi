import { comparar, vazio } from "@/lib/rentabilidade/ordenacao";
import type { CelulaRentabilidade, ColunaRentabilidade } from "@/types/rentabilidade";

/**
 * As linhas do resultado guardadas por coluna (ESPECIFICACAO_MUITAS_LINHAS §4.5): o número ocupa 8 bytes, e o texto é uma referência a
 * uma lista sem repetição. Quem quer uma célula a pede pela linha e pela coluna; quem quer outra ordem usa uma lista de posições, sem
 * copiar linha nenhuma. Puro, para o `rt38` provar sem navegador.
 */

export interface ColunaGuardada {
  /** A célula, como a API a mandou. */
  valor(linha: number): CelulaRentabilidade;
  /** Um número por linha, na ordem em que a coluna se ordena; `NaN` é o vazio. */
  chaves(): Float64Array;
  /** As células que bastam para medir a coluna, sem as vazias: cada texto diferente, ou o maior e o menor número. */
  amostra(): readonly CelulaRentabilidade[];
}

export interface Linhas {
  readonly total: number;
  readonly colunas: readonly ColunaGuardada[];
}

class Numeros implements ColunaGuardada {
  private readonly valores: Float64Array;
  private readonly maior: number;
  private readonly menor: number;

  constructor(valores: Float64Array, maior: number, menor: number) {
    this.valores = valores;
    this.maior = maior;
    this.menor = menor;
  }

  valor(linha: number): number | null {
    const v = this.valores[linha];
    return v === undefined || Number.isNaN(v) ? null : v;
  }

  chaves(): Float64Array {
    return this.valores;
  }

  amostra(): number[] {
    return this.maior === -Infinity ? [] : [this.maior, this.menor];
  }
}

class Textos implements ColunaGuardada {
  private readonly indices: Uint32Array;
  private readonly lista: readonly CelulaRentabilidade[];

  constructor(indices: Uint32Array, lista: readonly CelulaRentabilidade[]) {
    this.indices = indices;
    this.lista = lista;
  }

  valor(linha: number): CelulaRentabilidade {
    return this.lista[this.indices[linha]!] ?? null;
  }

  /** Só a lista sem repetição é comparada como texto, que é o que custa caro; as linhas levam o lugar dela. */
  chaves(): Float64Array {
    const texto = (i: number) => this.lista[i] as string | number;
    const emOrdem = this.lista.flatMap((v, i) => (vazio(v) ? [] : [i])).sort((a, b) => comparar(texto(a), texto(b)));
    const lugares = new Float64Array(this.lista.length).fill(NaN);
    let lugar = 0;
    emOrdem.forEach((i, k) => {
      if (k > 0 && comparar(texto(emOrdem[k - 1]!), texto(i)) !== 0) lugar++;
      lugares[i] = lugar;
    });
    const chaves = new Float64Array(this.indices.length);
    for (let l = 0; l < chaves.length; l++) chaves[l] = lugares[this.indices[l]!]!;
    return chaves;
  }

  amostra(): readonly CelulaRentabilidade[] {
    return this.lista.filter((v) => !vazio(v));
  }
}

/** Uma coluna já calculada, com `NaN` onde não há resultado. */
export function colunaDeNumeros(valores: Float64Array): ColunaGuardada {
  let maior = -Infinity;
  let menor = Infinity;
  for (const v of valores) {
    if (v > maior) maior = v;
    if (v < menor) menor = v;
  }
  return new Numeros(valores, maior, menor);
}

/** O espaço com que uma coluna começa: o primeiro bloco da API. */
const PRIMEIRO_BLOCO = 2_000;

/**
 * Uma coluna enquanto as linhas chegam. Toda coluna começa como número e vira texto no primeiro que aparecer: o código que só tem
 * algarismos continua ocupando 8 bytes. Um decimal numa coluna de agrupamento (%ICMS) também a vira: ali a largura depende de cada
 * valor (4,25 é mais comprido que 12).
 */
class ColunaChegando {
  private readonly deAgrupamento: boolean;
  private numeros = new Float64Array(PRIMEIRO_BLOCO);
  private maior = -Infinity;
  private menor = Infinity;
  private indices: Uint32Array | null = null;
  private readonly lista: CelulaRentabilidade[] = [];
  /** O `Map` já separa o número 7 do texto "7". */
  private readonly lugarDe = new Map<CelulaRentabilidade, number>();

  constructor(deAgrupamento: boolean) {
    this.deAgrupamento = deAgrupamento;
  }

  juntar(bloco: readonly (readonly CelulaRentabilidade[])[], coluna: number, inicio: number) {
    this.crescer(inicio + bloco.length);
    bloco.forEach((linha, i) => {
      const v = linha[coluna] ?? null;
      if (this.indices === null && typeof v !== "string" && !(this.deAgrupamento && v !== null && !Number.isInteger(v))) {
        this.numeros[inicio + i] = v ?? NaN;
        if (v !== null && v > this.maior) this.maior = v;
        if (v !== null && v < this.menor) this.menor = v;
        return;
      }
      this.indices ??= this.virarTexto(inicio + i);
      this.indices[inicio + i] = this.lugar(v);
    });
  }

  /** O vetor sem sobra passa a ser também o daqui: não há duas cópias, e o próximo bloco já escreve em outro, maior. */
  fechar(total: number): ColunaGuardada {
    if (this.indices === null) {
      this.numeros = this.numeros.slice(0, total);
      return new Numeros(this.numeros, this.maior, this.menor);
    }
    this.indices = this.indices.slice(0, total);
    return new Textos(this.indices, this.lista.slice());
  }

  private crescer(linhas: number) {
    const atual = this.indices ?? this.numeros;
    if (linhas <= atual.length) return;
    const espaco = Math.max(linhas, Math.ceil(atual.length * 1.5));
    if (this.indices === null) {
      const maior = new Float64Array(espaco);
      maior.set(this.numeros);
      this.numeros = maior;
    } else {
      const maior = new Uint32Array(espaco);
      maior.set(this.indices);
      this.indices = maior;
    }
  }

  private virarTexto(linhas: number): Uint32Array {
    const indices = new Uint32Array(this.numeros.length);
    for (let l = 0; l < linhas; l++) {
      const v = this.numeros[l]!;
      indices[l] = this.lugar(Number.isNaN(v) ? null : v);
    }
    this.numeros = new Float64Array(0);
    return indices;
  }

  private lugar(v: CelulaRentabilidade): number {
    let i = this.lugarDe.get(v);
    if (i === undefined) {
      i = this.lista.push(v) - 1;
      this.lugarDe.set(v, i);
    }
    return i;
  }
}

/** As linhas de uma apuração enquanto os blocos chegam. */
export class LinhasChegando {
  total = 0;
  private readonly colunas: ColunaChegando[];

  constructor(colunas: readonly Pick<ColunaRentabilidade, "tipo">[]) {
    this.colunas = colunas.map((c) => new ColunaChegando(c.tipo === "texto"));
  }

  juntar(bloco: readonly (readonly CelulaRentabilidade[])[]) {
    this.colunas.forEach((coluna, i) => coluna.juntar(bloco, i, this.total));
    this.total += bloco.length;
  }

  /** O que chegou até aqui. O que chegar depois não o altera: é assim que a prévia sai no meio da carga. */
  fechar(): Linhas {
    return { total: this.total, colunas: this.colunas.map((c) => c.fechar(this.total)) };
  }
}

/** Uma lista de linhas pronta, de uma vez. */
export function deListas(
  colunas: readonly Pick<ColunaRentabilidade, "tipo">[],
  linhas: readonly (readonly CelulaRentabilidade[])[],
): Linhas {
  const chegando = new LinhasChegando(colunas);
  chegando.juntar(linhas);
  return chegando.fechar();
}
