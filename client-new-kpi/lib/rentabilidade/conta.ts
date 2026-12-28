import type { ColunasCalculadas, ItemDaConta } from "@/types/rentabilidade";

/**
 * A conta de uma coluna calculada, na tela (ESPECIFICACAO_COLUNAS_CALCULADAS §4.3, §5.3 e §7): das partes que a API manda à
 * árvore que se calcula, ou ao que falta para ela fechar. A gramática é a do `ContaDaColuna` da API. Puro, para o `rt29`.
 */

/** Os rótulos das colunas e das contagens (`GET /api/rentabilidade/colunas-calculadas`). */
export type CatalogoDaConta = Pick<ColunasCalculadas, "colunas" | "contagens">;

export type Arvore =
  | { tipo: "valor"; item: ItemDaConta }
  | { tipo: "sinal"; negativo: boolean; valor: Arvore }
  | { tipo: "operacao"; operador: string; esquerda: Arvore; direita: Arvore }
  | { tipo: "funcao"; nome: string; argumentos: Arvore[] };

/** Os operadores como se leem; no nome gravado vai o hífen comum, que o banco tem (`WE8MSWIN1252` não tem o `−`). */
const SINAIS: Record<string, string> = { "*": "×", "/": "÷", "-": "−", ",": ";" };

/** O texto de uma parte: o rótulo da coluna ou da contagem, o número com vírgula, o operador como se lê. */
export function textoDoItem(item: ItemDaConta, catalogo: CatalogoDaConta): string {
  switch (item.tipo) {
    case "coluna":
      return catalogo.colunas.find((c) => c.chave === item.valor)?.rotulo ?? item.valor;
    case "contagem":
      return catalogo.contagens.find((c) => c.campo === item.valor)?.rotulo ?? item.valor;
    case "numero":
      return item.valor.replace(".", ",");
    case "operador":
      return SINAIS[item.valor] ?? item.valor;
    default:
      return item.valor;
  }
}

const ehOperador = (item: ItemDaConta | undefined, ...valores: string[]): boolean =>
  item?.tipo === "operador" && valores.includes(item.valor);

/** A conta inteira em texto: "(Receita Líq. − Lucro Bruto) ÷ QDE Fat.". */
export function textoDaConta(itens: readonly ItemDaConta[], catalogo: CatalogoDaConta): string {
  let texto = "";
  itens.forEach((item, i) => {
    const antes = itens[i - 1];
    // Colado: depois de abrir, antes de fechar e de `;`, no abre de uma função e depois de um sinal ("−Lucro").
    const sinalAntes = ehOperador(antes, "-", "+") && !fechaValor(itens[i - 2]);
    const colado =
      i === 0 || ehOperador(antes, "(") || ehOperador(item, ")", ",") || (antes?.tipo === "funcao" && ehOperador(item, "(")) || sinalAntes;
    texto += (colado ? "" : " ") + textoDoItem(item, catalogo);
  });
  return texto;
}

/** Depois desta parte cabe um operador: ela termina um valor. */
function fechaValor(item: ItemDaConta | undefined): boolean {
  return item !== undefined && (item.tipo === "coluna" || item.tipo === "contagem" || item.tipo === "numero" || ehOperador(item, ")"));
}

/** A conta não fecha; a mensagem diz o que falta. */
class ContaIncompleta extends Error {}

/**
 * As partes em árvore, com a precedência de sempre (`×` e `÷` antes de `+` e `−`, da esquerda para a direita), ou o que falta. A
 * conta vazia não tem mensagem: ainda não há o que corrigir.
 */
export function interpretar(
  itens: readonly ItemDaConta[],
  catalogo: CatalogoDaConta,
): { arvore: Arvore } | { erro: string } {
  if (itens.length === 0) return { erro: "" };
  const nome = (item: ItemDaConta) =>
    item.tipo === "operador" ? textoDoItem(item, catalogo) : `"${textoDoItem(item, catalogo)}"`;
  let i = 0;

  const se = (...valores: string[]): string | null => {
    const item = itens[i];
    if (!ehOperador(item, ...valores)) return null;
    i++;
    return item!.valor;
  };

  const sequencia = (parte: () => Arvore, ...operadores: string[]): Arvore => {
    let esquerda = parte();
    for (let operador = se(...operadores); operador !== null; operador = se(...operadores)) {
      esquerda = { tipo: "operacao", operador, esquerda, direita: parte() };
    }
    return esquerda;
  };
  const expressao = (): Arvore => sequencia(termo, "+", "-");
  const termo = (): Arvore => sequencia(fator, "*", "/");

  const fator = (): Arvore => {
    const sinal = se("-", "+");
    if (sinal !== null) return { tipo: "sinal", negativo: sinal === "-", valor: fator() };
    if (se("(") !== null) return fechar(expressao());

    const item = itens[i];
    const antes = itens[i - 1];
    if (item === undefined || item.tipo === "operador") {
      if (ehOperador(antes, "(") && ehOperador(item, ")")) throw new ContaIncompleta("Falta um valor dentro do parêntese.");
      if (antes === undefined) {
        throw new ContaIncompleta(ehOperador(item, ")") ? "Há um parêntese fechado a mais." : `Falta um valor antes de ${nome(item!)}.`);
      }
      if (item === undefined || ehOperador(item, ")", ",")) throw new ContaIncompleta(`Falta um valor depois de ${nome(antes)}.`);
      throw new ContaIncompleta(`Falta um valor entre ${nome(antes)} e ${nome(item)}.`);
    }
    i++;
    return item.tipo === "funcao" ? funcao(item.valor) : { tipo: "valor", item };
  };

  const fechar = <T,>(dentro: T): T => {
    if (se(")") !== null) return dentro;
    sobrou();
    throw new ContaIncompleta("Falta fechar o parêntese.");
  };

  const funcao = (nomeDela: string): Arvore => {
    const incompleta = new ContaIncompleta(`A função ${nomeDela} está incompleta.`);
    if (se("(") === null) throw incompleta;
    const argumentos = [expressao()];
    while (se(",") !== null) argumentos.push(expressao());
    const n = argumentos.length;
    if (nomeDela === "TRUNC" ? n !== 1 : nomeDela === "NULLIF" ? n !== 2 : n < 3) throw incompleta;
    return fechar({ tipo: "funcao", nome: nomeDela, argumentos });
  };

  /** Parou no meio: dois valores seguidos, ou algo que não cabe ali. */
  const sobrou = () => {
    const item = itens[i];
    if (item === undefined) return;
    if (ehOperador(item, ")")) throw new ContaIncompleta("Há um parêntese fechado a mais.");
    if (ehOperador(item, ",")) throw new ContaIncompleta(`Há um ${nome(item)} fora de uma função.`);
    throw new ContaIncompleta(`Falta um operador entre ${nome(itens[i - 1]!)} e ${nome(item)}.`);
  };

  try {
    const arvore = expressao();
    sobrou();
    return { arvore };
  } catch (e) {
    if (e instanceof ContaIncompleta) return { erro: e.message };
    throw e;
  }
}

/** Quantos algarismos de um número do navegador são de confiança. */
const ALGARISMOS = 15;

/**
 * Tira a sobra do ponto flutuante: 100,10 − 33,40 − 66,70 dá 0,00000000000001 aqui e zero no Oracle, que calcula em decimal. Vale até o
 * último algarismo confiável da maior parcela (`escala`).
 */
function semSobra(v: number, escala: number): number {
  if (v === 0 || !Number.isFinite(v)) return v + 0;
  const casas = ALGARISMOS - 1 - Math.floor(Math.log10(escala));
  return casas < 0 ? v : Number(v.toFixed(Math.min(casas, 100))) + 0;
}

const soma = (a: number, b: number): number => semSobra(a + b, Math.max(Math.abs(a), Math.abs(b)));

const iguais = (a: number | null, b: number | null): boolean => a === b || (a !== null && b !== null && soma(a, -b) === 0);

/**
 * O resultado da conta, com as regras do Oracle: um valor vazio esvazia a conta, e só o `DECODE` compara vazio com vazio. **Divisão
 * por zero dá vazio** (`null`), e não erro.
 */
export function calcular(arvore: Arvore, valorDe: (item: ItemDaConta) => number | null): number | null {
  const conta = (a: Arvore): number | null => {
    switch (a.tipo) {
      case "valor":
        return a.item.tipo === "numero" ? Number(a.item.valor) : valorDe(a.item);
      case "sinal": {
        const v = conta(a.valor);
        return v === null || !a.negativo ? v : -v;
      }
      case "operacao": {
        const e = conta(a.esquerda);
        const d = conta(a.direita);
        if (e === null || d === null) return null;
        if (a.operador === "+") return soma(e, d);
        if (a.operador === "-") return soma(e, -d);
        if (a.operador === "*") return e * d;
        return d === 0 ? null : e / d;
      }
      case "funcao": {
        const args = a.argumentos;
        if (a.nome === "TRUNC") {
          const v = conta(args[0]!);
          return v === null ? null : Math.trunc(semSobra(v, Math.abs(v)));
        }
        const primeiro = conta(args[0]!);
        if (a.nome === "NULLIF") return iguais(primeiro, conta(args[1]!)) ? null : primeiro;
        // DECODE(x, caso1, valor1, caso2, valor2, …, senão): só calcula o caso que vale.
        for (let k = 1; k + 1 < args.length; k += 2) if (iguais(conta(args[k]!), primeiro)) return conta(args[k + 1]!);
        return args.length % 2 === 0 ? conta(args[args.length - 1]!) : null;
      }
    }
  };
  const resultado = conta(arvore);
  return resultado !== null && Number.isFinite(resultado) ? resultado : null;
}
