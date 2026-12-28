import { interpretar, textoDoItem, type Arvore, type CatalogoDaConta } from "@/lib/rentabilidade/conta";
import { semAcento, type MudancaDaColuna } from "@/lib/rentabilidade/editorDaConta";
import type { ColunaCalculada, ItemDaConta } from "@/types/rentabilidade";

/**
 * A conta armada da janela (ESPECIFICACAO_COLUNAS_CALCULADAS §7): um valor, uma operação, outro valor, uma linha embaixo da outra. **Cada
 * operação vale sobre o resultado até ali**, como numa calculadora de mesa; os parênteses que isso pede são postos aqui. Quem monta por
 * cliques não consegue deixar dois valores sem operação. Puro, para o `rt29`; o desenho está em `app/rentabilidade/ContaArmada.tsx`.
 */

export type Operador = "+" | "-" | "*" | "/";

/** Uma linha da conta. A primeira não tem operador. */
export interface Passo {
  operador: Operador | null;
  valor: ItemDaConta;
}

export interface Fita {
  passos: readonly Passo[];
  /** A operação escolhida, à espera do valor. */
  operador: Operador | null;
}

export const FITA_VAZIA: Fita = { passos: [], operador: null };

/** O valor clicado. Sem operação à espera, ele troca o último. */
export function escolherValor({ passos, operador }: Fita, valor: ItemDaConta): Fita {
  if (operador !== null) return { passos: [...passos, { operador, valor }], operador: null };
  return { passos: [...passos.slice(0, -1), { operador: passos.at(-1)?.operador ?? null, valor }], operador: null };
}

export const escolherOperador = (fita: Fita, operador: Operador): Fita => (fita.passos.length === 0 ? fita : { ...fita, operador });

/** Desfaz o último clique: a operação à espera, ou o valor, e aí a operação dele volta a esperar. */
export function voltarUmPasso({ passos, operador }: Fita): Fita {
  if (operador !== null) return { passos, operador: null };
  const ultimo = passos.at(-1);
  return passos.length <= 1 || !ultimo ? FITA_VAZIA : { passos: passos.slice(0, -1), operador: ultimo.operador };
}

/** Já dá para gravar: uma contagem ou uma conta de duas partes. Numa coluna que existe, um valor só também: pode mudar só o nome. */
export const contaFecha = ({ passos, operador }: Fita, existente: boolean): boolean =>
  operador === null && (passos.length > 1 || (passos.length === 1 && (existente || passos[0]!.valor.tipo === "contagem")));

const ehSoma = (operador: Operador | null): boolean => operador === "+" || operador === "-";

const parte = (valor: string): ItemDaConta => ({ tipo: "operador", valor });

/**
 * `×` e `÷` depois de uma soma ou de uma subtração: a ordem faz diferença. A conta gravada leva o parêntese, e a da tela mostra o
 * resultado até ali antes de seguir.
 */
export const pedeSubtotal = (antes: readonly Passo[], operador: Operador | null): boolean =>
  operador !== null && !ehSoma(operador) && ehSoma(antes.at(-1)?.operador ?? null);

/** As partes que se gravam: "(Receita − Devolução) ÷ Clientes". */
export function itensDosPassos(passos: readonly Passo[]): ItemDaConta[] {
  return passos.reduce<ItemDaConta[]>((itens, { operador, valor }, i) => {
    if (operador === null) return [valor];
    const antes = pedeSubtotal(passos.slice(0, i), operador) ? [parte("("), ...itens, parte(")")] : itens;
    return [...antes, parte(operador), valor];
  }, []);
}

/** A conta que já existe, em passos. `null` quando ela não cabe: um parêntese à direita, um sinal ou uma função. */
export function passosDosItens(itens: readonly ItemDaConta[], catalogo: CatalogoDaConta): Passo[] | null {
  const lida = interpretar(itens, catalogo);
  if ("erro" in lida) return null;
  const passos: Passo[] = [];
  let a: Arvore = lida.arvore;
  while (a.tipo === "operacao") {
    if (a.direita.tipo !== "valor") return null;
    passos.unshift({ operador: a.operador as Operador, valor: a.direita.item });
    a = a.esquerda;
  }
  return a.tipo === "valor" ? [{ operador: null, valor: a.item }, ...passos] : null;
}

/** A mesma conta, sem ligar para o parêntese que não muda nada. */
export function mesmaConta(a: readonly ItemDaConta[], b: readonly ItemDaConta[], catalogo: CatalogoDaConta): boolean {
  const chave = (itens: readonly ItemDaConta[]) => {
    const passos = passosDosItens(itens, catalogo);
    return JSON.stringify((passos ? itensDosPassos(passos) : itens).map((i) => [i.tipo, i.valor]));
  };
  return chave(a) === chave(b);
}

/** O que gravar de uma coluna que já existe: só o que mudou. `null`: nada. */
export function mudancaDaColuna(coluna: ColunaCalculada, itens: readonly ItemDaConta[], nome: string, catalogo: CatalogoDaConta): MudancaDaColuna | null {
  const mudouConta = coluna.itens === null || !mesmaConta(coluna.itens, itens, catalogo);
  const mudouNome = nome !== coluna.nome;
  if (!mudouConta && !mudouNome) return null;
  return { ...(mudouConta && { itens: [...itens] }), ...(mudouNome && { nome }) };
}

/** As colunas da grade que a 9815 não tem (DIVERGENCIAS nº 10). */
const SO_DA_WEB: readonly string[] = ["VLCBS_LIQ", "VLIBS_LIQ"];

/** Por que a 9815 não mostra uma coluna com esta conta, ou `null` se ela mostra. É a regra do `ContaDaColuna.SoNaWeb` da API. */
export function motivoDeSoNaWeb(itens: readonly ItemDaConta[]): string | null {
  if (itens.some((i) => i.tipo === "coluna" && SO_DA_WEB.includes(i.valor))) return "a 9815 não tem a CBS nem o IBS";
  return itens.length > 1 && itens.some((i) => i.tipo === "contagem") ? "a 9815 não faz conta com contagem" : null;
}

// ── Os valores, com o nome por extenso ───────────────────────────────────────

/** O que os nomes curtos da grade querem dizer. Uma coluna que falte aqui aparece com o nome da grade. */
const NOMES: Record<ItemDaConta["tipo"], Record<string, string>> = {
  coluna: {
    RECEITA_BRUTA: "Receita bruta",
    ABAT_DESC: "Abatimento e desconto",
    Perc_Desc: "Percentual de desconto",
    DEVOLUCAO: "Devolução",
    Perc_Dev: "Percentual de devolução",
    RECEITA_LIQUIDA: "Receita líquida",
    VLST_LIQ: "ST (substituição tributária)",
    VLCBS_LIQ: "CBS (contribuição sobre bens e serviços)",
    VLIBS_LIQ: "IBS (imposto sobre bens e serviços)",
    CMV: "Custo da mercadoria (CMV)",
    CMV_DEV: "Custo da mercadoria devolvida",
    CMV_LIQ: "Custo da mercadoria, menos a devolvida",
    LB: "Lucro bruto",
    PERC_LB: "Percentual de lucro bruto",
    MKP: "Percentual de markup",
    PzMedio: "Prazo médio, em dias",
    QDE: "Quantidade faturada",
    QDECX: "Caixas faturadas",
    QDE_DEV: "Quantidade devolvida",
    QDE_BNF: "Quantidade bonificada",
    pesobruto: "Peso bruto",
    liv_deb: "Valor das bonificações",
  },
  contagem: {
    CODCLI: "Quantos clientes",
    CODCLIPRINC: "Quantos clientes principais",
    CODRAMO: "Quantos ramos de atividade",
    CODGERENTE: "Quantos gerentes gerais",
    CODGA: "Quantos gerentes de área",
    CODRCA: "Quantos RCAs",
    CODCIDADE: "Quantas cidades",
    CODPRACA: "Quantas praças",
    CODROTA: "Quantas rotas",
    NUMREGIAO: "Quantas regiões",
    UF: "Quantos estados",
    CODMOTORISTA: "Quantos motoristas",
    CODPROD: "Quantos produtos diferentes (mix)",
    CODEPTO: "Quantos departamentos",
    CODSEC: "Quantas seções",
    CODCATEGORIA: "Quantas categorias",
    CODSUBCATEGORIA: "Quantas subcategorias",
    COD_COMPRADOR: "Quantos compradores",
    CODFORNEC: "Quantos fornecedores",
    COD_FORN_PRINC: "Quantos fornecedores principais",
    CODCOB: "Quantas formas de cobrança",
    CODPLPAG: "Quantos planos de pagamento",
    NUMPED: "Quantos pedidos",
    NUMNOTA: "Quantas notas fiscais",
    CODEMITENTE: "Quantos emitentes",
  },
  numero: {},
  operador: {},
  funcao: {},
};

export const nomePorExtenso = (item: ItemDaConta, catalogo: CatalogoDaConta): string =>
  NOMES[item.tipo][item.valor] ?? textoDoItem(item, catalogo);

/** Um valor que se pode escolher. */
export interface Valor {
  item: ItemDaConta;
  nome: string;
  /** Como ele se chama na grade, quando isso não se deduz do nome. */
  naGrade: string | null;
}

const palavras = (texto: string): string[] => semAcento(texto.replace("%", "percentual")).match(/[a-z0-9]+/g) ?? [];

/** "Receita Líq." é só "Receita líquida" encurtado; "QDE Fat." não se lê em "Quantidade faturada". */
const abrevia = (rotulo: string, nome: string): boolean => {
  const doNome = palavras(nome);
  return palavras(rotulo).every((p) => doNome.some((n) => n.startsWith(p)));
};

/** Os que mais se usam, na ordem em que aparecem; os oito primeiros que a pessoa pode ver. */
const MAIS_USADOS = ["RECEITA_LIQUIDA", "RECEITA_BRUTA", "LB", "VLST_LIQ", "DEVOLUCAO", "pesobruto", "CODCLI", "CODPROD", "QDE", "ABAT_DESC"];
const QUANTOS_DE_INICIO = 8;

/**
 * Os valores que se oferecem: os mais usados, e a lista inteira em dois grupos. O `termo` filtra a lista pelo nome por extenso ou pelo da
 * grade, com ou sem acento. A coluna que o acesso da pessoa não mostra não aparece.
 */
export function valoresParaEscolher(
  dados: CatalogoDaConta,
  veCusto: boolean,
  termo: string,
): { principais: Valor[]; colunas: Valor[]; contagens: Valor[] } {
  const valor = (item: ItemDaConta, rotulo: string): Valor & { rotulo: string } => {
    const nome = nomePorExtenso(item, dados);
    return { item, nome, naGrade: abrevia(rotulo, nome) ? null : rotulo, rotulo };
  };
  const colunas = dados.colunas.filter((c) => veCusto || !c.precisaDeCusto).map((c) => valor({ tipo: "coluna", valor: c.chave }, c.rotulo));
  const contagens = dados.contagens.map((c) => valor({ tipo: "contagem", valor: c.campo }, c.rotulo));
  const todos = [...colunas, ...contagens];
  const procurado = semAcento(termo);
  const filtrar = (lista: typeof todos) => lista.filter((v) => semAcento(`${v.nome} ${v.rotulo}`).includes(procurado));
  return {
    principais: MAIS_USADOS.flatMap((chave) => todos.filter((v) => v.item.valor === chave)).slice(0, QUANTOS_DE_INICIO),
    colunas: filtrar(colunas),
    contagens: filtrar(contagens),
  };
}
