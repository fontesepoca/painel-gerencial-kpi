import { calcular, interpretar, textoDaConta, type Arvore, type CatalogoDaConta } from "@/lib/rentabilidade/conta";
import { colunaDeNumeros, type ColunaGuardada, type Linhas } from "@/lib/rentabilidade/linhas";
import type {
  CelulaRentabilidade,
  ColunaCalculada,
  ColunaRentabilidade,
  ColunasCalculadas,
  ItemDaConta,
  ResultadoRentabilidade,
} from "@/types/rentabilidade";

/**
 * As colunas calculadas da pessoa dentro do resultado (ESPECIFICACAO_COLUNAS_CALCULADAS §5 e §6). A API manda as contagens
 * (`CONT_CODCLI`); daqui sai o resultado que a grade, a ordenação, a comparação e o Excel mostram, com as colunas `CALC_<código>` no
 * fim. **A conta é feita sobre os números inteiros**, e refeita na hora quando uma coluna muda. Puro, para o `rt29`.
 */

const CONTAGEM = "CONT_";
const CALCULADA = "CALC_";

/** O nome que a 9815 dá a toda coluna nova, e que quase ninguém troca. */
const NOME_DA_9815 = "NOVOCAMPO";

/** Até onde vai o título de uma coluna que mostra a própria conta; inteira, ela está no `title`. */
const MAXIMO_DO_TITULO = 40;

export const chaveDaCalculada = (codigo: number): string => `${CALCULADA}${codigo}`;

const cortar = (texto: string, maximo: number): string =>
  texto.length <= maximo ? texto : `${texto.slice(0, maximo - 1).trimEnd()}…`;

/** A conta em texto, ou o texto original quando a web não a lê. */
export function contaPorExtenso(coluna: ColunaCalculada, catalogo: CatalogoDaConta): string {
  return coluna.itens === null ? (coluna.textoOriginal ?? "") : textoDaConta(coluna.itens, catalogo);
}

/** Alguém deu um nome à coluna: não é o "NOVOCAMPO" da 9815, nem está vazio. */
export function temNomeProprio(coluna: ColunaCalculada): boolean {
  const nome = coluna.nome.trim();
  return nome !== "" && nome.toUpperCase() !== NOME_DA_9815;
}

/** O nome na tela: o da tabela ou, sem um próprio, a conta. */
export function nomeDaColuna(coluna: ColunaCalculada, catalogo: CatalogoDaConta): string {
  return temNomeProprio(coluna) ? coluna.nome.trim() : cortar(contaPorExtenso(coluna, catalogo), MAXIMO_DO_TITULO);
}

const camposContados = (itens: readonly ItemDaConta[]): string[] => [
  ...new Set(itens.flatMap((i) => (i.tipo === "contagem" ? [i.valor] : []))),
];

/** O rótulo da primeira coluna da conta que o acesso da pessoa não mostra, ou `null`. */
export function colunaSemAcesso(
  itens: readonly ItemDaConta[] | null,
  catalogo: CatalogoDaConta,
  veCusto: boolean,
): string | null {
  if (veCusto || itens === null) return null;
  const usadas = new Set(itens.flatMap((i) => (i.tipo === "coluna" ? [i.valor] : [])));
  return catalogo.colunas.find((c) => c.precisaDeCusto && usadas.has(c.chave))?.rotulo ?? null;
}

/** Os campos que a apuração tem de contar: os das colunas ativas que a pessoa pode ver, cada um uma vez. */
export function contagensDoPedido(dados: ColunasCalculadas | undefined, veCusto: boolean): string[] {
  if (!dados) return [];
  const visiveis = dados.calculadas.filter((c) => c.ativa && c.itens && colunaSemAcesso(c.itens, dados, veCusto) === null);
  return [...new Set(visiveis.flatMap((c) => camposContados(c.itens!)))];
}

/** Em que coluna está o valor de cada parte de uma conta. */
type Posicoes = (item: ItemDaConta) => number;

const chaveDoItem = (item: ItemDaConta): string => (item.tipo === "contagem" ? CONTAGEM + item.valor : item.valor);

function comoNumero(v: CelulaRentabilidade | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const numero = Number(v);
  return Number.isFinite(numero) ? numero : null;
}

interface Pronta {
  coluna: ColunaRentabilidade;
  itens: readonly ItemDaConta[];
  arvore: Arvore;
  /** Usa contagem: não tem total, porque distintos não se somam. */
  semTotal: boolean;
}

const SEM_TOTAL =
  "Sem total: somar as contagens das linhas contaria duas vezes o que se repete entre elas (o cliente que compra de dois RCAs, por exemplo).";

/** As colunas ativas que este resultado consegue mostrar, e as que esperam uma contagem que ele não tem. */
function separar(resultado: ResultadoRentabilidade, dados: ColunasCalculadas): { prontas: Pronta[]; esperando: ColunaCalculada[] } {
  const presentes = new Set(resultado.colunas.map((c) => c.chave));
  const prontas: Pronta[] = [];
  const esperando: ColunaCalculada[] = [];
  for (const c of dados.calculadas) {
    if (!c.ativa || c.itens === null) continue;
    // Uma coluna que não veio é a que o acesso de quem apurou não mostra: a conta com ela não aparece.
    if (c.itens.some((i) => i.tipo === "coluna" && !presentes.has(i.valor))) continue;
    const lida = interpretar(c.itens, dados);
    if ("erro" in lida) continue;
    const contados = camposContados(c.itens);
    if (contados.some((campo) => !presentes.has(CONTAGEM + campo))) {
      esperando.push(c);
      continue;
    }
    const contagemSozinha = lida.arvore.tipo === "valor" && lida.arvore.item.tipo === "contagem";
    const rotulo = nomeDaColuna(c, dados);
    const conta = contaPorExtenso(c, dados);
    prontas.push({
      coluna: {
        chave: chaveDaCalculada(c.codigo),
        rotulo,
        tipo: contagemSozinha ? "quantidade" : "calculada",
        casas: contagemSozinha ? 0 : 2,
        dica: contagemSozinha ? `Contagem sem repetir: ${conta}` : `${rotulo} = ${conta}`,
        ...(contados.length > 0 ? { dicaDoTotal: SEM_TOTAL } : {}),
      },
      itens: c.itens,
      arvore: lida.arvore,
      semTotal: contados.length > 0,
    });
  }
  return { prontas, esperando };
}

/** A conta feita em cada linha. A coluna de cada parte é achada uma vez só, e não a cada linha. */
function colunaDaConta({ itens, arvore }: Pronta, linhas: Linhas, posicao: Posicoes): ColunaGuardada {
  const colunaDe = new Map(itens.map((item) => [item, linhas.colunas[posicao(item)]]));
  const resultados = new Float64Array(linhas.total);
  for (let l = 0; l < linhas.total; l++) {
    resultados[l] = calcular(arvore, (item) => comoNumero(colunaDe.get(item)?.valor(l))) ?? NaN;
  }
  return colunaDeNumeros(resultados);
}

/**
 * O resultado com as colunas calculadas no fim, na ordem do código, e sem as contagens que a API mandou só para elas. Sem nenhuma das
 * duas, **devolve o mesmo objeto**: quem não tem coluna calculada continua com a grade de antes.
 *
 * O total é a conta refeita com os totais das colunas; com contagem, fica vazio.
 */
export function comColunasCalculadas(
  resultado: ResultadoRentabilidade,
  dados: ColunasCalculadas | undefined,
): ResultadoRentabilidade {
  const prontas = dados ? separar(resultado, dados).prontas : [];
  const ficam = resultado.colunas.flatMap((c, i) => (c.chave.startsWith(CONTAGEM) ? [] : [i]));
  if (prontas.length === 0 && ficam.length === resultado.colunas.length) return resultado;

  const todas = resultado.colunas.map((c) => c.chave);
  /** As linhas do período comparado só têm as métricas: a posição delas é outra. */
  const metricas = resultado.colunas.filter((c) => c.tipo !== "texto").map((c) => c.chave);

  const posicoesEm = (chaves: readonly string[]): Posicoes => {
    const mapa = new Map(chaves.map((chave, i) => [chave, i]));
    return (item) => mapa.get(chaveDoItem(item)) ?? -1;
  };
  /** As colunas e o total de um período, sem as contagens e com as calculadas no fim. */
  const comAsContas = ({ linhas, rodape }: { linhas: Linhas; rodape: readonly CelulaRentabilidade[] }, chaves: readonly string[]) => {
    const posicao = posicoesEm(chaves);
    const semContagens = chaves.flatMap((chave, i) => (chave.startsWith(CONTAGEM) ? [] : [i]));
    return {
      linhas: {
        total: linhas.total,
        colunas: [...semContagens.map((i) => linhas.colunas[i]!), ...prontas.map((p) => colunaDaConta(p, linhas, posicao))],
      },
      rodape: [
        ...semContagens.map((i) => rodape[i] ?? null),
        // No rodapé, `""` é "não há total"; `null`, a divisão por zero.
        ...prontas.map((p) => (p.semTotal ? "" : calcular(p.arvore, (item) => comoNumero(rodape[posicao(item)])))),
      ],
    };
  };

  return {
    ...resultado,
    ...comAsContas(resultado, todas),
    colunas: [...ficam.map((i) => resultado.colunas[i]!), ...prontas.map((p) => p.coluna)],
    comparacao: resultado.comparacao ? { ...resultado.comparacao, ...comAsContas(resultado.comparacao, metricas) } : resultado.comparacao,
  };
}

const LISTA = new Intl.ListFormat("pt-BR", { type: "conjunction" });

/**
 * O aviso da barra quando uma coluna ativa precisa de uma contagem que esta apuração não fez (a pessoa a ligou depois de apurar, ou a
 * lista chegou depois), ou `null`. É o único caso em que a coluna calculada pede nova apuração.
 */
export function avisoDeContagem(resultado: ResultadoRentabilidade, dados: ColunasCalculadas | undefined): string | null {
  if (!dados) return null;
  const { esperando } = separar(resultado, dados);
  if (esperando.length === 0) return null;
  const presentes = new Set(resultado.colunas.map((c) => c.chave));
  const faltam = [...new Set(esperando.flatMap((c) => camposContados(c.itens!)))].filter((campo) => !presentes.has(CONTAGEM + campo));
  const rotulos = faltam.map((campo) => dados.contagens.find((c) => c.campo === campo)?.rotulo ?? campo);
  const nomes = esperando.map((c) => `"${nomeDaColuna(c, dados)}"`);
  return `Apure de novo para ver ${LISTA.format(nomes)}: esta apuração não contou ${LISTA.format(rotulos)}.`;
}
