import { temNomeProprio } from "@/lib/rentabilidade/colunasCalculadas";
import { calcular, interpretar, textoDaConta, type CatalogoDaConta } from "@/lib/rentabilidade/conta";
import { formatar } from "@/lib/rentabilidade/formato";
import type { ColunaCalculada, ColunasCalculadas, ItemDaConta, ResultadoRentabilidade } from "@/types/rentabilidade";

/**
 * Montar a conta na janela (ESPECIFICACAO_COLUNAS_CALCULADAS §7): o que cada tecla e cada clique fazem com o rascunho, a busca, o nome
 * sugerido e os números de exemplo. Puro, para o `rt29`; o desenho está em `app/rentabilidade/JanelaDeColunasCalculadas.tsx`.
 */

export interface Rascunho {
  itens: readonly ItemDaConta[];
  /** Onde entra a próxima parte: antes deste índice. Tirar uma parte o leva para o lugar dela, e a nova entra ali. */
  posicao: number;
  /** O que está escrito no campo e ainda não virou parte: um número pela metade, ou uma busca. */
  campo: string;
}

export const RASCUNHO_VAZIO: Rascunho = { itens: [], posicao: 0, campo: "" };

export const rascunhoDe = (itens: readonly ItemDaConta[]): Rascunho => ({ itens, posicao: itens.length, campo: "" });

/** O que se digita e o operador que vai à conta. */
const OPERADORES: Record<string, string> = { "+": "+", "-": "-", "−": "-", "*": "*", "×": "*", "/": "/", "÷": "/", "(": "(", ")": ")" };

/** O começo do campo que ainda pode ser um número: "1.234,5", "12,", ",5". */
const NUMERO = /^(?:\d[\d.]*,?\d*|,\d*)/;

/**
 * O número digitado, com ponto, ou `null`. Vírgula é o decimal; ponto seguido de três algarismos é o milhar ("1.500" é mil e
 * quinhentos), e qualquer outro ponto é o decimal ("1.2" e "0.975", como se escrevia na 9815). Até 15 algarismos, o que a conta guarda exato.
 */
export function numeroDigitado(texto: string): string | null {
  const limpo = texto.trim();
  let numero: string;
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d*)?$/.test(limpo)) numero = limpo.replaceAll(".", "").replace(",", ".");
  else if (/^(\d+([.,]\d*)?|[.,]\d+)$/.test(limpo)) numero = limpo.replace(",", ".");
  else return null;
  if (numero.replace(".", "").length > 15) return null;
  const [inteiro = "", decimal = ""] = numero.split(".");
  return `${inteiro.replace(/^0+(?=\d)/, "") || "0"}${decimal ? `.${decimal}` : ""}`;
}

function comItem(r: Rascunho, item: ItemDaConta): Rascunho {
  return { itens: r.itens.toSpliced(r.posicao, 0, item), posicao: r.posicao + 1, campo: "" };
}

/** O número que está no campo vira parte; uma busca só sai do campo. */
function semCampo(r: Rascunho): Rascunho {
  const numero = numeroDigitado(r.campo);
  return numero === null ? { ...r, campo: "" } : comItem(r, { tipo: "numero", valor: numero });
}

/** O clique numa coluna, numa contagem ou num operador. O número que estava no campo entra antes. */
export const inserir = (r: Rascunho, item: ItemDaConta): Rascunho => comItem(semCampo(r), item);

/**
 * O campo mudou. Número fica no campo até aparecer outra coisa; operador entra na conta na hora, com o número que vinha antes. Depois da
 * primeira letra tudo é busca, porque há nomes com sinal ("Abat./Desc.").
 */
export function digitar(r: Rascunho, campo: string): Rascunho {
  let atual: Rascunho = { ...r, campo: "" };
  let resto = campo.trimStart();
  while (resto !== "") {
    const escrito = NUMERO.exec(resto)?.[0] ?? "";
    const depois = resto.slice(escrito.length).trimStart();
    const operador = OPERADORES[depois[0] ?? ""];
    if (operador === undefined || (escrito !== "" && numeroDigitado(escrito) === null)) return { ...atual, campo: resto };
    if (escrito !== "") atual = semCampo({ ...atual, campo: escrito });
    atual = comItem(atual, { tipo: "operador", valor: operador });
    resto = depois.slice(1).trimStart();
  }
  return atual;
}

/** `Enter`: o número do campo entra; numa busca, a primeira achada. Sem o que fazer, nada muda. */
export function confirmar(r: Rascunho, achados: readonly ItemDaConta[]): Rascunho {
  if (numeroDigitado(r.campo) !== null) return semCampo(r);
  const primeiro = achados[0];
  return r.campo.trim() !== "" && primeiro ? comItem(r, primeiro) : r;
}

/** `Backspace` com o campo vazio: a parte antes do cursor sai. */
export const apagar = (r: Rascunho): Rascunho => (r.posicao === 0 ? r : remover(r, r.posicao - 1));

/** O clique numa parte: ela sai, e o cursor fica no lugar dela. */
export const remover = (r: Rascunho, indice: number): Rascunho => ({ ...r, itens: r.itens.toSpliced(indice, 1), posicao: indice });

export const mover = (r: Rascunho, posicao: number): Rascunho => ({
  ...r,
  posicao: Math.max(0, Math.min(r.itens.length, posicao)),
});

/** A conta como ficará: com o número que ainda está no campo. */
export const itensDoRascunho = (r: Rascunho): readonly ItemDaConta[] => (numeroDigitado(r.campo) === null ? r.itens : semCampo(r).itens);

/** O que está no campo e a conta não leva: salvar assim o perderia sem avisar. `null` quando não sobra nada. */
export function sobraDoCampo(r: Rascunho): string | null {
  const texto = r.campo.trim();
  if (texto === "" || numeroDigitado(texto) !== null) return null;
  return /^[\d.,]+$/.test(texto) ? `O número "${texto}" está malfeito.` : `Escolha "${texto}" na lista ou apague o que está no campo.`;
}

export const semAcento = (texto: string): string =>
  texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export interface Opcao {
  item: ItemDaConta;
  rotulo: string;
}

/**
 * As colunas e as contagens que se oferecem, pelo nome, com ou sem acento; quem começa pelo que foi digitado vem antes. A coluna que o
 * acesso da pessoa não mostra não aparece. Com um número no campo, a lista fica inteira.
 */
export function buscar(campo: string, dados: CatalogoDaConta, veCusto: boolean): { colunas: Opcao[]; contagens: Opcao[] } {
  const termo = numeroDigitado(campo) === null ? semAcento(campo) : "";
  const filtrar = (opcoes: Opcao[]): Opcao[] => {
    const achadas = opcoes.filter((o) => semAcento(o.rotulo).includes(termo));
    return [
      ...achadas.filter((o) => semAcento(o.rotulo).startsWith(termo)),
      ...achadas.filter((o) => !semAcento(o.rotulo).startsWith(termo)),
    ];
  };
  return {
    colunas: filtrar(
      dados.colunas
        .filter((c) => veCusto || !c.precisaDeCusto)
        .map((c) => ({ item: { tipo: "coluna", valor: c.chave }, rotulo: c.rotulo })),
    ),
    contagens: filtrar(dados.contagens.map((c) => ({ item: { tipo: "contagem", valor: c.campo }, rotulo: c.rotulo }))),
  };
}

/** O tamanho do `NOME_CAMPO` no banco. */
export const MAXIMO_DO_NOME = 30;

/** O nome que a própria conta sugere, no tamanho e com as letras que o banco guarda (o `−` não existe nele). */
export function nomeSugerido(itens: readonly ItemDaConta[], catalogo: CatalogoDaConta): string {
  const texto = textoDaConta(itens, catalogo).replaceAll("−", "-");
  return texto.length <= MAXIMO_DO_NOME ? texto : `${texto.slice(0, MAXIMO_DO_NOME - 1).trimEnd()}…`;
}

/**
 * O nome com que a conta montada será gravada. Numa coluna que já existe, o nome que alguém deu fica; o que era a própria conta (ou o
 * "NOVOCAMPO" da 9815) acompanha a conta nova.
 */
export function nomeAoSalvar(emEdicao: ColunaCalculada | null, itens: readonly ItemDaConta[], catalogo: CatalogoDaConta): string {
  const dado = emEdicao !== null && temNomeProprio(emEdicao) && emEdicao.nome !== nomeSugerido(emEdicao.itens ?? [], catalogo);
  return dado ? emEdicao.nome : nomeSugerido(itens, catalogo);
}

export interface Exemplo {
  /** O nome da linha, como na grade: "6890 · ANA SOUZA". */
  linha: string;
  /** O valor de cada parte; `""` nos operadores e nos números, `null` na contagem que esta apuração não fez. */
  partes: (string | null)[];
  /** O resultado da conta; `null` enquanto ela não fecha ou falta uma contagem. */
  total: string | null;
}

/**
 * A conta com os números de uma linha da apuração, ou `null` sem linhas. Na comparação de períodos, os do período principal.
 * `resultado` é o da API, que tem as contagens.
 */
export function exemplo(
  resultado: ResultadoRentabilidade,
  indice: number,
  itens: readonly ItemDaConta[],
  catalogo: CatalogoDaConta,
): Exemplo | null {
  if (indice >= resultado.linhas.total) return null;
  const celula = (coluna: number) => resultado.linhas.colunas[coluna]?.valor(indice) ?? null;
  const posicaoDe = (item: ItemDaConta) =>
    resultado.colunas.findIndex((c) => c.chave === (item.tipo === "contagem" ? `CONT_${item.valor}` : item.valor));
  const naConta = (item: ItemDaConta) => item.tipo === "coluna" || item.tipo === "contagem";

  const partes = itens.map((item) => {
    if (!naConta(item)) return "";
    const i = posicaoDe(item);
    return i < 0 ? null : formatar(celula(i), resultado.colunas[i]!);
  });
  const lida = interpretar(itens, catalogo);
  const falta = itens.some((item) => naConta(item) && posicaoDe(item) < 0);
  const soContagem = itens.length === 1 && itens[0]!.tipo === "contagem";
  const total =
    "erro" in lida || falta
      ? null
      : formatar(
          calcular(lida.arvore, (item) => {
            const v = celula(posicaoDe(item));
            return v === null ? null : Number(v);
          }),
          { chave: "", rotulo: "", tipo: "calculada", casas: soContagem ? 0 : 2 },
        );
  const nome = resultado.colunas.flatMap((c, i) => (c.tipo === "texto" && celula(i) !== null ? [formatar(celula(i), c)] : []));
  return { linha: nome.join(" · "), partes, total };
}

// ── A lista em cache ─────────────────────────────────────────────────────────

export type MudancaDaColuna = Partial<Pick<ColunaCalculada, "nome" | "itens" | "ativa">>;

/** A lista com a coluna mudada, antes ou depois de o banco responder. */
export const comMudanca = (dados: ColunasCalculadas, codigo: number, mudanca: Partial<ColunaCalculada>): ColunasCalculadas => ({
  ...dados,
  calculadas: dados.calculadas.map((c) => (c.codigo === codigo ? { ...c, ...mudanca } : c)),
});

/** A lista com a coluna criada, na ordem do código. */
export const comColuna = (dados: ColunasCalculadas, coluna: ColunaCalculada): ColunasCalculadas => ({
  ...dados,
  calculadas: [...dados.calculadas.filter((c) => c.codigo !== coluna.codigo), coluna].sort((a, b) => a.codigo - b.codigo),
});

export const semColuna = (dados: ColunasCalculadas, codigo: number): ColunasCalculadas => ({
  ...dados,
  calculadas: dados.calculadas.filter((c) => c.codigo !== codigo),
});
