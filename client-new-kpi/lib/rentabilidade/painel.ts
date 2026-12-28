import { impedimentoDaComparacao } from "@/lib/rentabilidade/pedidoComparado";
import type {
  AcessosDaTela,
  ApuracaoRentabilidade,
  DimensaoRentabilidade,
  ResultadoRentabilidade,
} from "@/types/rentabilidade";

/**
 * As regras do painel de filtros da Rentabilidade, como funções puras: a tela só as liga ao
 * React, e o `rt20` as prova sem navegador.
 */

/** Os tipos de análise da 9815 (opção 1), com o rótulo da tela. */
export const TIPOS_DE_ANALISE = [
  { valor: "faturamento", rotulo: "Faturamento" },
  { valor: "venda", rotulo: "Venda" },
  { valor: "so-devolucao", rotulo: "Só devolução" },
  { valor: "resultado", rotulo: "Resultado" },
] as const;

export function rotuloDoTipo(tipo: string): string {
  return TIPOS_DE_ANALISE.find((t) => t.valor === tipo)?.rotulo ?? tipo;
}

export type TituloDoGrupo = "Cliente" | "Produto" | "Geografia" | "Equipe" | "Documento" | "Fiscal";

export interface GrupoDeDimensoes {
  titulo: TituloDoGrupo;
  chaves: readonly string[];
}

/**
 * Os grupos do "Agrupar por" (ESPECIFICACAO §6.1). **O `/opcoes` não traz grupo** — o
 * `DimensaoDto` não tem esse campo —, então é o front que os mantém, aqui e só aqui, por chave
 * do catálogo (`CatalogoDeDimensoes.cs`). O `rt20` lê o catálogo da API e confere que toda chave
 * cai num grupo e que nenhuma sobra: uma dimensão nova lá quebra o teste até ganhar lugar aqui.
 *
 * A ordem DENTRO de cada grupo não é a desta lista: é a do catálogo (`posicao`), aplicada em
 * `agruparDimensoes`. As subopções ficam no grupo do pai.
 *
 * Onde cada uma ficou, e por quê, quando não é óbvio:
 * - **Comprador, fornecedores, classe** em Produto: são cadastro do produto (o comprador é o do
 *   fornecedor do produto).
 * - **Filial e segmento logístico** em Geografia: dizem de onde a mercadoria sai.
 * - **Emitente e motorista** em Equipe: são pessoas da operação, como RCA e gerentes.
 * - **Motivo** em Documento: é o motivo da devolução, gravado na nota.
 */
export const GRUPOS_DE_DIMENSOES = [
  { titulo: "Cliente", chaves: ["clienteprinc", "cliente", "cnpj", "categoriacliente", "ramo"] },
  {
    titulo: "Produto",
    chaves: ["comprador", "fornecprinc", "fornecedor", "departamento", "secao", "categoria", "subcategoria", "produto", "classe"],
  },
  { titulo: "Geografia", chaves: ["filial", "segmento", "uf", "praca", "regiao", "rota", "cidade", "bairro"] },
  { titulo: "Equipe", chaves: ["gg", "ga", "rca", "cpf", "emitente", "motorista"] },
  {
    titulo: "Documento",
    chaves: ["motivo", "data", "diasemana", "pedido", "nf", "cobranca", "origem", "plano", "tipovenda"],
  },
  { titulo: "Fiscal", chaves: ["cfop", "icms", "tributacao"] },
] as const satisfies readonly GrupoDeDimensoes[];

export interface GrupoNaTela {
  titulo: TituloDoGrupo | "Outras";
  dimensoes: DimensaoRentabilidade[];
}

/**
 * As dimensões do `/opcoes` nos grupos, cada grupo na ordem do catálogo. Uma dimensão que a API
 * mande e que nenhum grupo conheça vai para "Outras" — não some da tela.
 */
export function agruparDimensoes(dimensoes: readonly DimensaoRentabilidade[]): GrupoNaTela[] {
  const ordenadas = [...dimensoes].sort((a, b) => a.posicao - b.posicao);
  const conhecidas = new Set<string>(GRUPOS_DE_DIMENSOES.flatMap((g) => g.chaves));
  const grupos: GrupoNaTela[] = GRUPOS_DE_DIMENSOES.map((g) => ({
    titulo: g.titulo,
    dimensoes: ordenadas.filter((d) => (g.chaves as readonly string[]).includes(d.chave)),
  })).filter((g) => g.dimensoes.length > 0);
  const outras = ordenadas.filter((d) => !conhecidas.has(d.chave));
  if (outras.length > 0) grupos.push({ titulo: "Outras", dimensoes: outras });
  return grupos;
}

/**
 * Marca ou desmarca um agrupamento. **Subopção só entra com o pai marcado**, e desmarcar o pai
 * leva as subopções junto (na tela elas nem aparecem sem ele). Desmarcar o fornecedor principal
 * desliga o Exclusivo, que só vale com ele (a API recusa o contrário).
 */
export function marcarDimensao(
  pedido: ApuracaoRentabilidade,
  dimensoes: readonly DimensaoRentabilidade[],
  chave: string,
  marcado: boolean,
): ApuracaoRentabilidade {
  if (marcado) {
    if (pedido.agrupamentos.includes(chave)) return pedido;
    const pai = dimensoes.find((d) => d.chave === chave)?.pai ?? null;
    if (pai !== null && !pedido.agrupamentos.includes(pai)) return pedido;
    return { ...pedido, agrupamentos: [...pedido.agrupamentos, chave] };
  }
  const filhas = new Set(dimensoes.filter((d) => d.pai === chave).map((d) => d.chave));
  return {
    ...pedido,
    agrupamentos: pedido.agrupamentos.filter((c) => c !== chave && !filhas.has(c)),
    fornecedorExclusivo: chave === "fornecprinc" ? false : pedido.fornecedorExclusivo,
  };
}

/** Troca o tipo de análise. A situação da venda só existe em VENDA; fora dela volta a TODOS. */
export function mudarTipoAnalise(pedido: ApuracaoRentabilidade, tipo: string): ApuracaoRentabilidade {
  return { ...pedido, tipoAnalise: tipo, situacaoVenda: tipo === "venda" ? pedido.situacaoVenda : [] };
}

/**
 * Por que o filtro está travado, em texto para a tela (ESPECIFICACAO §3.4). Valor vazio no
 * fornecedor é o caso sem o acesso 10 e com o PCLIB 3 vazio: a API recusa a apuração.
 */
export function motivoDaTrava(chave: string, valor: string): string {
  switch (chave) {
    case "rca":
      return "Sem o acesso 22 da 9815, a apuração fica restrita ao seu RCA.";
    case "comprador":
      return "Sem o acesso 21 da 9815, a apuração fica restrita a você como comprador.";
    case "fornecedor":
      return valor.trim() === ""
        ? "Sem o acesso 10 da 9815, a apuração fica restrita aos fornecedores liberados para você no Winthor (PCLIB 3), e nenhum fornecedor está liberado. Peça a liberação para poder apurar."
        : "Sem o acesso 10 da 9815, a apuração fica restrita aos fornecedores liberados para você no Winthor (PCLIB 3).";
    case "ga":
      return "Sem a liberação de todos os supervisores (PCLIB 7), a apuração fica restrita aos seus gerentes de área enquanto o filtro de RCA estiver vazio.";
    default:
      return "Filtro imposto pelos seus acessos na 9815.";
  }
}

/**
 * O que impede apurar, em texto; `null` se nada impede. Só o que a tela sabe sozinha — o resto
 * (combinações que a 9815 não apura) a API recusa com a razão, e a tela a mostra. As `dimensoes` são
 * para dizer pelo nome a que não agrupa na comparação de períodos.
 */
export function impedimento(
  pedido: ApuracaoRentabilidade,
  acessos: AcessosDaTela,
  dimensoes: readonly DimensaoRentabilidade[] = [],
): string | null {
  if (acessos.filtrosTravados.fornecedor?.trim() === "") {
    return "Nenhum fornecedor está liberado para você no Winthor (PCLIB 3), e sem o acesso 10 a apuração precisa dessa lista. Peça a liberação.";
  }
  if (pedido.filiais.length === 0) return "Escolha ao menos uma filial.";
  if (!pedido.inicio || !pedido.fim) return "Informe o período.";
  if (pedido.fim < pedido.inicio) return "O fim do período não pode ser anterior ao início.";
  if (pedido.agrupamentos.length === 0) return "Marque ao menos um agrupamento.";
  return impedimentoDaComparacao(pedido, dimensoes);
}

/** Quantos códigos a API aceita num filtro (`PedidoRentabilidade.MaximoDeCodigos`). */
const MAXIMO_DE_CODIGOS = 1000;

/**
 * Quantos códigos tem a trava que é grande demais para ir no pedido; `null` se ela cabe. Só a lista
 * de fornecedores do PCLIB 3 chega a isso.
 */
export function codigosDaTravaGrande(valor: string): number | null {
  const quantos = valor.split(",").filter((c) => c.trim() !== "").length;
  return quantos > MAXIMO_DE_CODIGOS ? quantos : null;
}

/**
 * O pedido como vai para a API:
 * - **com o Exclusivo, o fornecedor principal digitado não vai**: o filtro é a lista de exclusivos,
 *   que a API lê (na 9815, ela substitui o texto do campo);
 * - **filtro travado sempre com o valor da API** (ela o reimpõe de qualquer jeito; aqui é para o
 *   `filtroAplicado` e a tela contarem a mesma história). Só não vai a lista com mais códigos do
 *   que um filtro aceita: a API recusaria o pedido, e a trava vale sem ele;
 * - **o GA travado só vai com o RCA vazio** — é quando a 9815 o impõe (§10 nº 16). Mandá-lo com
 *   RCA preenchido acrescentaria uma restrição que a 9815 não faz;
 * - filtro vazio não vai; o texto vai aparado;
 * - situação da venda só em VENDA; FCont só com o acesso 15; CKT só com o 48;
 * - do período de comparação vão só as datas (a `regra` é da tela).
 */
export function pedidoParaEnvio(pedido: ApuracaoRentabilidade, acessos: AcessosDaTela): ApuracaoRentabilidade {
  const filtros: Record<string, string> = {};
  for (const [chave, texto] of Object.entries(pedido.filtros)) {
    const limpo = texto.trim();
    if (limpo !== "") filtros[chave] = limpo;
  }
  if (pedido.fornecedorExclusivo) delete filtros.fornecprinc;
  for (const [chave, valor] of Object.entries(acessos.filtrosTravados)) {
    if (chave === "ga") continue;
    if (codigosDaTravaGrande(valor) === null) filtros[chave] = valor;
    else delete filtros[chave];
  }
  const ga = acessos.filtrosTravados.ga;
  if (ga !== undefined) {
    if (filtros.rca === undefined) filtros.ga = ga;
    else delete filtros.ga;
  }
  // Vazio não vai, nem o travado: o fornecedor vazio já impede a apuração antes daqui.
  for (const chave of Object.keys(filtros)) if (filtros[chave] === "") delete filtros[chave];

  return {
    ...pedido,
    filtros,
    situacaoVenda: pedido.tipoAnalise === "venda" ? pedido.situacaoVenda : [],
    fCont: acessos.veCusto && pedido.fCont,
    ckt: acessos.veCkt && pedido.ckt,
    comparacao: pedido.comparacao ? { inicio: pedido.comparacao.inicio, fim: pedido.comparacao.fim } : null,
  };
}

/**
 * O pedido editado quando os travados mudam depois da edição. O `/opcoes` vence em um minuto e
 * recarrega quando a rede volta (os acessos valem sem novo login, ESPECIFICACAO §3.4), então a pessoa
 * pode ganhar ou perder um acesso com o painel já mexido:
 * - **trava que sumiu sai dos filtros.** O campo travado não é editável, então o valor que está lá
 *   é o da trava antiga, não algo que a pessoa digitou — e mandado à API viraria um filtro que
 *   ninguém escolheu;
 * - **trava nova ou com outro valor entra com o valor novo.**
 *
 * Sem mudança, devolve o MESMO objeto (a página deriva o pedido a cada render).
 */
export function reconciliarTravas(
  pedido: ApuracaoRentabilidade,
  antes: Readonly<Record<string, string>>,
  agora: Readonly<Record<string, string>>,
): ApuracaoRentabilidade {
  const chaves = new Set([...Object.keys(antes), ...Object.keys(agora)]);
  if ([...chaves].every((c) => antes[c] === agora[c])) return pedido;

  const filtros = { ...pedido.filtros };
  for (const c of Object.keys(antes)) if (!(c in agora)) delete filtros[c];
  for (const [c, valor] of Object.entries(agora)) filtros[c] = valor;
  return { ...pedido, filtros };
}

/**
 * O valor de "Colunas no gráfico" quando a pessoa sai do campo. Vazio ou texto volta ao padrão do
 * `/opcoes` — não a zero, que seria um gráfico sem colunas que ninguém pediu. Decimal fica com a
 * parte inteira; negativo vira zero (a API recusa negativo).
 */
export function limiteDoCampo(texto: string, padrao: number): number {
  const n = Number(texto.trim().replace(",", "."));
  if (texto.trim() === "" || !Number.isFinite(n)) return padrao;
  return Math.max(0, Math.trunc(n));
}

/**
 * Para onde o foco vai quando a apuração termina (concluída, cancelada ou com falha). O aviso com
 * o Cancelar desmonta nesse momento, e o foco que estava nele cairia no `<body>`.
 *
 * - Só age na saída de `"apurando"`, e **só se o foco se perdeu**: quem está editando um filtro
 *   durante a apuração não tem o foco roubado.
 * - O destino é o Apurar. Na tarefa 20 era o botão do resumo do painel recolhido; desde a 20b
 *   nada recolhe (hoje o cabeçalho é o cartão da DRE, com os filtros em modais), e o resumo é a
 *   legenda, em texto, da barra do resultado.
 */
export function destinoDoFoco(antes: string, depois: string, focoPerdido: boolean): "apurar" | null {
  if (antes !== "apurando" || depois === "apurando" || !focoPerdido) return null;
  return "apurar";
}

// ── O campo "Agrupar e filtrar" (tarefas 20b e 20c) ──────────────────────────────────────

/** Um elo da cadeia "Agrupar por": a chave e o rótulo que o campo mostra. */
export interface EloDaCadeia {
  chave: string;
  rotulo: string;
}

/**
 * As dimensões marcadas, **na ordem em que a grade terá as colunas** — `posicao` do catálogo, a
 * ordem fixa da 9815 —, nunca na ordem do clique. Subopções entram na posição delas (logo depois
 * do pai). Com o Exclusivo ligado, o fornecedor principal sai como "Fornec. princ. (exclusivo)":
 * o modo muda o que o filtro dele significa, e o campo "Agrupar e filtrar" é o único lugar à vista
 * que o diz.
 *
 * Chave que o catálogo não conhece vai no fim, com a própria chave de rótulo — como no `resumo`:
 * ela vai à API, então não pode sumir da tela.
 */
export function cadeiaDeAgrupamento(
  dimensoes: readonly DimensaoRentabilidade[],
  agrupamentos: readonly string[],
  fornecedorExclusivo = false,
): EloDaCadeia[] {
  const porChave = new Map(dimensoes.map((d) => [d.chave, d]));
  return [...new Set(agrupamentos)]
    .map((chave) => ({ chave, d: porChave.get(chave) }))
    .sort((a, b) => (a.d?.posicao ?? Infinity) - (b.d?.posicao ?? Infinity))
    .map(({ chave, d }) => ({
      chave,
      rotulo: d === undefined ? chave : chave === "fornecprinc" && fornecedorExclusivo ? `${d.rotulo} (exclusivo)` : d.rotulo,
    }));
}

/**
 * O rótulo curto de um filtro: a sigla do parêntese final, quando há ("Gerente de área (GA)"
 * → "GA"); senão o rótulo inteiro. É como a equipe chama o filtro, e o `title` do campo
 * "Agrupar e filtrar" lista os filtros numa linha só.
 */
export function rotuloCurto(rotulo: string): string {
  const sigla = /\(([^()]+)\)\s*$/.exec(rotulo)?.[1]?.trim();
  return sigla ? sigla : rotulo;
}

/**
 * Um filtro ativo:
 * - **digitado** — o filtro que a pessoa escreveu;
 * - **travado** — imposto pelos acessos, com a razão;
 * - **sem-fornecedor** — o fornecedor travado e vazio, que impede apurar.
 */
export type EtiquetaDeFiltro =
  | { tipo: "digitado"; chave: string; rotulo: string; valor: string }
  | { tipo: "travado"; chave: string; rotulo: string; valor: string; motivo: string }
  | { tipo: "sem-fornecedor"; chave: string; rotulo: string; valor: string; motivo: string };

/**
 * Os filtros ativos, na ordem do catálogo. **Hoje alimenta só o resumo do campo "Agrupar e
 * filtrar"** (`resumoDoAgrupamento`): a lista do `title`, o balão (os digitados) e o cadeado (os
 * travados). O nome vem da tarefa 20b, quando cada filtro era uma etiqueta à vista na barra. O travado vale o valor da API (é o que o campo mostra e o que
 * `pedidoParaEnvio` manda), não o que estiver no pedido; o digitado vazio ou só com espaço não
 * conta (também não vai à API), nem o do fornecedor principal com o Exclusivo ligado.
 */
export function etiquetasDeFiltro(
  dimensoes: readonly DimensaoRentabilidade[],
  pedido: ApuracaoRentabilidade,
  acessos: AcessosDaTela,
): EtiquetaDeFiltro[] {
  const porChave = new Map(dimensoes.map((d) => [d.chave, d]));
  const chaves = new Set([...Object.keys(acessos.filtrosTravados), ...Object.keys(pedido.filtros)]);
  const etiquetas: { posicao: number; etiqueta: EtiquetaDeFiltro }[] = [];

  for (const chave of chaves) {
    const d = porChave.get(chave);
    const rotulo = d ? rotuloCurto(d.rotulo) : chave;
    const posicao = d?.posicao ?? Infinity;
    const travado = acessos.filtrosTravados[chave];
    if (travado !== undefined) {
      const motivo = motivoDaTrava(chave, travado);
      const valor = travado.trim();
      etiquetas.push({
        posicao,
        etiqueta: valor === "" ? { tipo: "sem-fornecedor", chave, rotulo, valor, motivo } : { tipo: "travado", chave, rotulo, valor, motivo },
      });
      continue;
    }
    if (chave === "fornecprinc" && pedido.fornecedorExclusivo) continue;
    const valor = (pedido.filtros[chave] ?? "").trim();
    if (valor !== "") etiquetas.push({ posicao, etiqueta: { tipo: "digitado", chave, rotulo, valor } });
  }

  return etiquetas.sort((a, b) => a.posicao - b.posicao).map((e) => e.etiqueta);
}

/** O filtro em texto, como no `title` do "Agrupar e filtrar" e no cabeçalho da planilha. */
export function textoDoFiltro(e: EtiquetaDeFiltro): string {
  if (e.tipo === "sem-fornecedor") return `${e.rotulo}: nenhum liberado (travado)`;
  return `${e.rotulo} ${e.valor}${e.tipo === "travado" ? " (travado)" : ""}`;
}

/** Duas listas com os mesmos itens, em qualquer ordem e sem contar repetição. */
function mesmoConjunto<T>(a: readonly T[], b: readonly T[]): boolean {
  const sa = new Set(a);
  const sb = new Set(b);
  return sa.size === sb.size && [...sa].every((x) => sb.has(x));
}

/** Os tipos de cliente da tela (CPF e CNPJ) e as situações da venda: marcar todos = não filtrar. */
const TIPOS_DE_CLIENTE = ["F", "J"] as const;
const SITUACOES_DA_VENDA = ["faturado", "nao-faturado"] as const;

/**
 * Dois conjuntos em que **vazio quer dizer todos** filtram igual? Vazio e completo são o mesmo
 * filtro (a API não filtra em nenhum dos dois, e a tela diz "(todos)" nos dois); fora disso, a
 * comparação é de conjunto.
 */
function mesmoFiltroDeTodos(a: readonly string[], b: readonly string[], todos: readonly string[]): boolean {
  const ehTodos = (x: readonly string[]) => x.length === 0 || mesmoConjunto(x, todos);
  return ehTodos(a) && ehTodos(b) ? true : mesmoConjunto(a, b);
}

const CLIENTE_ESPECIAL: Readonly<Record<string, string>> = { nao: "Não", sim: "Sim", apenas: "Apenas" };
const SITUACAO: Readonly<Record<string, string>> = { faturado: "Faturado", "nao-faturado": "Não faturado" };
const TIPO_DE_CLIENTE: Readonly<Record<string, string>> = { F: "CPF", J: "CNPJ" };

/**
 * As opções do modal "Opções" que diferem do padrão do `/opcoes`, cada uma como
 * "rótulo do modal: valor escolhido". É a regra única do balão azul do campo Opções
 * (`opcoesAlteradas`) e da linha "Opções:" da planilha, para as duas nunca discordarem: sem elas,
 * uma opção mexida mudaria os números sem nada dizendo por quê. Listas são comparadas como
 * conjuntos (a ordem do clique não é mudança). O tipo de análise não entra (o campo o mostra, e a
 * planilha tem a linha dele), nem o que está nos outros campos do cabeçalho (filial, período,
 * agrupamentos e filtros).
 *
 * **Compara o significado, não a lista** (decisão do controlador, 22/12/2026): nos tipos de
 * cliente e na situação da venda, desmarcar tudo é o mesmo que marcar tudo, e não conta.
 * Nos tipos de venda não: `[]` são os 15, e o padrão da 9815 é 1, 3, 5, 6, 8.
 *
 * **Com o FCont ligado, cliente especial e tipos de venda não entram**: a consulta da 9815 deixa os
 * dois de fora (`MontadorRentabilidade.cs`), e listá-los diria que valeram.
 */
export function opcoesDiferentes(pedido: ApuracaoRentabilidade, padrao: ApuracaoRentabilidade): string[] {
  const simNao = (v: boolean) => (v ? "Sim" : "Não");
  const marcados = (lista: readonly string[], rotulos: Readonly<Record<string, string>>) =>
    lista.length === 0 ? "todos" : Object.keys(rotulos).filter((c) => lista.includes(c)).map((c) => rotulos[c]).join(", ");

  const opcoes: [difere: boolean, rotulo: string, valor: () => string][] = [
    [
      !mesmoFiltroDeTodos(pedido.situacaoVenda, padrao.situacaoVenda, SITUACOES_DA_VENDA),
      "Situação da venda",
      () => marcados(pedido.situacaoVenda, SITUACAO),
    ],
    [
      !pedido.fCont && pedido.clienteEspecial !== padrao.clienteEspecial,
      "Cliente especial",
      () => CLIENTE_ESPECIAL[pedido.clienteEspecial] ?? pedido.clienteEspecial,
    ],
    [pedido.fCont !== padrao.fCont, "FCont", () => simNao(pedido.fCont)],
    [pedido.deduzirDevolucao !== padrao.deduzirDevolucao, "Deduzir devolução", () => simNao(pedido.deduzirDevolucao)],
    [pedido.ckt !== padrao.ckt, "CKT", () => simNao(pedido.ckt)],
    [
      !mesmoFiltroDeTodos(pedido.tiposCliente, padrao.tiposCliente, TIPOS_DE_CLIENTE),
      "Tipo cliente",
      () => marcados(pedido.tiposCliente, TIPO_DE_CLIENTE),
    ],
    [
      !pedido.fCont && !mesmoConjunto(pedido.tiposVenda, padrao.tiposVenda),
      "Tipos de venda",
      () => (pedido.tiposVenda.length === 0 ? "todos" : [...pedido.tiposVenda].sort((a, b) => a - b).join(", ")),
    ],
    [pedido.limiteGrafico !== padrao.limiteGrafico, "Colunas no gráfico", () => String(pedido.limiteGrafico)],
  ];
  return opcoes.filter(([difere]) => difere).map(([, rotulo, valor]) => `${rotulo}: ${valor()}`);
}

/**
 * O aviso de que o Exclusivo não filtrou nada, na barra do resultado e na planilha; `null` se não é o
 * caso. Sem fornecedor exclusivo cadastrado nas filiais, a 9815 (e a API) deixa o filtro vazio e apura
 * todos. `filtro` é o `filtroAplicado`: nele a API devolve os códigos que a lista trouxe.
 */
export function avisoDoExclusivo(filtro: ApuracaoRentabilidade): string | null {
  if (!filtro.fornecedorExclusivo || (filtro.filtros.fornecprinc ?? "").trim() !== "") return null;
  return "Nenhum fornecedor exclusivo está cadastrado nestas filiais: o Exclusivo não filtrou nada, e saíram todos os fornecedores principais.";
}

/**
 * O aviso da análise por Venda, na barra do resultado e na planilha: os pedidos do Winthor não trazem a CBS nem o IBS, e a Receita
 * Líquida sai sem o desconto deles (DIVERGENCIAS nº 10). `null` se não é o caso, e some sozinho quando os pedidos passarem a tê-los.
 * Na comparação, basta um dos períodos estar sem.
 */
export function avisoDosPedidosSemImposto({ colunas, linhas, rodape, filtroAplicado, comparacao }: ResultadoRentabilidade): string | null {
  const impostos = ["VLCBS_LIQ", "VLIBS_LIQ"].map((chave) => colunas.findIndex((c) => c.chave === chave));
  if (filtroAplicado.tipoAnalise !== "venda" || linhas.length === 0 || impostos.includes(-1)) return null;
  // O total do outro período não tem as colunas de texto.
  const textos = colunas.filter((c) => c.tipo === "texto").length;
  const semImposto =
    impostos.every((i) => Number(rodape[i] ?? 0) === 0) ||
    (comparacao !== null && impostos.every((i) => Number(comparacao.rodape[i - textos] ?? 0) === 0));
  return semImposto ? "Os pedidos ainda não têm CBS nem IBS: só as notas os descontam." : null;
}

/**
 * O que a tela mostra conforme o `/opcoes`. **Com dado, é sempre a tela pronta**: uma recarga que falha
 * deixa a consulta com erro E com o dado de antes, e trocar a tela pelo erro levaria junto o resultado,
 * o Exportar e o Cancelar.
 */
export function faseDasOpcoes(opcoes: { data: unknown; isPending: boolean }): "pronta" | "carregando" | "erro" {
  if (opcoes.data) return "pronta";
  return opcoes.isPending ? "carregando" : "erro";
}

/** Quantas opções diferem do padrão — o balão azul do campo Opções (`ContagemDeAlteracoes`). */
export function opcoesAlteradas(pedido: ApuracaoRentabilidade, padrao: ApuracaoRentabilidade): number {
  return opcoesDiferentes(pedido, padrao).length;
}

/** Sem maiúsculas e sem acento: "Praça" → "praca". */
function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/**
 * A busca do modal "Agrupar e filtrar": o termo acha a dimensão por pedaço do rótulo (sem
 * diferenciar maiúsculas nem acentos) ou pelo código exato da 9815 ("17" é o RCA — por pedaço,
 * "1" acharia metade da lista). Termo vazio devolve tudo, na ordem recebida.
 *
 * **Subopção nunca aparece sem o pai**: achada a subopção, o pai vem junto (é sob ele que ela
 * mora, e na tela ela só aparece com ele marcado); achado o pai, as subopções vêm com ele. O
 * código das subopções (71, 72, 171) não é procurado: a tela não o mostra.
 */
export function filtrarDimensoes(
  dimensoes: readonly DimensaoRentabilidade[],
  termo: string,
): DimensaoRentabilidade[] {
  const t = semAcento(termo.trim());
  if (t === "") return [...dimensoes];

  const acha = (d: DimensaoRentabilidade) =>
    semAcento(d.rotulo).includes(t) || (d.pai === null && String(d.codigo) === t);
  const achadas = new Set(dimensoes.filter(acha).map((d) => d.chave));
  const pais = new Set(dimensoes.filter((d) => d.pai !== null && achadas.has(d.chave)).map((d) => d.pai));

  return dimensoes.filter((d) =>
    d.pai === null
      ? achadas.has(d.chave) || pais.has(d.chave)
      : achadas.has(d.pai) || (achadas.has(d.chave) && dimensoes.some((p) => p.chave === d.pai)),
  );
}

/** Os filtros como a API os recebe: aparados, e vazio é o mesmo que ausente. */
function filtrosEfetivos(filtros: Readonly<Record<string, string>>): Map<string, string> {
  const m = new Map<string, string>();
  for (const [chave, texto] of Object.entries(filtros)) {
    const limpo = texto.trim();
    if (limpo !== "") m.set(chave, limpo);
  }
  return m;
}

/**
 * Os dois pedidos apuram a mesma coisa? É o que decide o aviso "Os filtros mudaram desde esta
 * apuração". A comparação é contra o ENVIO que produziu o resultado (guardado pela página), não
 * contra o `filtroAplicado` da API, que pode vir normalizado.
 *
 * Listas que são conjuntos (filiais, agrupamentos — a ordem das colunas é a do catálogo, não a do
 * clique —, tipos de venda, tipos de cliente e situação) ignoram a ordem; filtro vazio é ausente.
 * **Compara o significado**, como o balão das opções (correção da 20c): nos tipos de cliente e na
 * situação da venda, nenhum marcado e todos marcados são o mesmo filtro — desmarcar CPF e CNPJ
 * depois de apurar com os dois não acende o aviso. Nos tipos de venda não: `[]` são os 15.
 *
 * "Colunas no gráfico" fica de fora: o gráfico é desenhado na tela, com o limite de agora.
 */
export function mesmoPedido(a: ApuracaoRentabilidade, b: ApuracaoRentabilidade): boolean {
  if (
    (a.inicio ?? "") !== (b.inicio ?? "") ||
    (a.fim ?? "") !== (b.fim ?? "") ||
    !mesmaComparacao(a, b) ||
    a.tipoAnalise !== b.tipoAnalise ||
    a.clienteEspecial !== b.clienteEspecial ||
    a.fCont !== b.fCont ||
    a.deduzirDevolucao !== b.deduzirDevolucao ||
    a.ckt !== b.ckt ||
    a.fornecedorExclusivo !== b.fornecedorExclusivo
  ) {
    return false;
  }
  if (
    !mesmoConjunto(a.filiais, b.filiais) ||
    !mesmoConjunto(a.agrupamentos, b.agrupamentos) ||
    !mesmoConjunto(a.tiposVenda, b.tiposVenda) ||
    !mesmoFiltroDeTodos(a.tiposCliente, b.tiposCliente, TIPOS_DE_CLIENTE) ||
    !mesmoFiltroDeTodos(a.situacaoVenda, b.situacaoVenda, SITUACOES_DA_VENDA)
  ) {
    return false;
  }
  return mesmosFiltros(a.filtros, b.filtros);
}

/** O mesmo período de comparação, ou nenhum nos dois. De onde ele veio (`regra`) não muda o resultado. */
function mesmaComparacao(a: ApuracaoRentabilidade, b: ApuracaoRentabilidade): boolean {
  const [ca, cb] = [a.comparacao ?? null, b.comparacao ?? null];
  if (ca === null || cb === null) return ca === cb;
  return (ca.inicio ?? "") === (cb.inicio ?? "") && (ca.fim ?? "") === (cb.fim ?? "");
}

/** Os mesmos filtros efetivos (aparados; vazio é ausente), em qualquer ordem. */
function mesmosFiltros(a: Readonly<Record<string, string>>, b: Readonly<Record<string, string>>): boolean {
  const fa = filtrosEfetivos(a);
  const fb = filtrosEfetivos(b);
  return fa.size === fb.size && [...fa].every(([chave, valor]) => fb.get(chave) === valor);
}

/**
 * Há algo fora do padrão do `/opcoes`? É o que habilita o limpar ("Limpar filtros"): pedido do
 * Gabriel em 22/12/2026 — "habilite somente quando tiver algum filtro fora do default, se a
 * pessoa não tiver marcado nada deixe desabilitado".
 *
 * Compara o significado, como o balão das opções (`opcoesAlteradas`, que entra aqui inteiro):
 * conjuntos em qualquer ordem, filtro só com espaço é ausente, data apagada é sem data. Os filtros
 * travados estão no padrão (o `pedidoPadrao` já os traz), e por isso não habilitam.
 */
export function foraDoPadrao(pedido: ApuracaoRentabilidade, padrao: ApuracaoRentabilidade): boolean {
  return (
    opcoesAlteradas(pedido, padrao) > 0 ||
    pedido.tipoAnalise !== padrao.tipoAnalise ||
    (pedido.inicio || null) !== (padrao.inicio || null) ||
    (pedido.fim || null) !== (padrao.fim || null) ||
    !mesmaComparacao(pedido, padrao) ||
    !mesmoConjunto(pedido.filiais, padrao.filiais) ||
    !mesmoConjunto(pedido.agrupamentos, padrao.agrupamentos) ||
    pedido.fornecedorExclusivo !== padrao.fornecedorExclusivo ||
    !mesmosFiltros(pedido.filtros, padrao.filtros)
  );
}

/** O que o campo "Agrupar e filtrar" do cabeçalho mostra. */
export interface ResumoDoAgrupamento {
  /** A cadeia (`Filial › RCA › Produto`), ou "Escolha as dimensões" sem nenhuma marcada. */
  texto: string;
  /** Nenhuma dimensão marcada: o texto sai esmaecido. */
  vazio: boolean;
  /**
   * Quantos filtros a pessoa digitou — o balão azul do campo, como o do menu Exibição da DRE
   * (pedido do Gabriel em 22/12/2026). Os travados não contam: estão no padrão, e o cadeado os
   * mostra. Nem as dimensões marcadas: a cadeia já as mostra; o balão conta o que só se vê
   * abrindo o modal.
   */
  filtrosAlterados: number;
  /** As razões dos filtros fixados pelos acessos, na ordem do catálogo. Vazio: sem cadeado. */
  travas: string[];
  /** O fornecedor travado e vazio, que impede apurar: o cadeado vai na cor negativa. */
  semFornecedor: boolean;
  /** O `title` do campo: a cadeia inteira (o campo a trunca) e, se houver, os filtros. */
  titulo: string;
}

/**
 * O texto do campo "Agrupar e filtrar" (ESPECIFICACAO §6.1; tarefa 20c): a cadeia na ordem das
 * colunas da grade (`cadeiaDeAgrupamento`), quantos filtros a pessoa digitou (os travados não
 * contam) e, se algum é fixado pelos acessos, as razões para o cadeado.
 */
export function resumoDoAgrupamento(
  dimensoes: readonly DimensaoRentabilidade[],
  pedido: ApuracaoRentabilidade,
  acessos: AcessosDaTela,
): ResumoDoAgrupamento {
  const cadeia = cadeiaDeAgrupamento(dimensoes, pedido.agrupamentos, pedido.fornecedorExclusivo)
    .map((e) => e.rotulo)
    .join(" › ");
  const filtros = etiquetasDeFiltro(dimensoes, pedido, acessos);
  const travados = filtros.filter((e) => e.tipo !== "digitado");

  const linhas = [cadeia === "" ? "Nenhuma dimensão marcada" : cadeia];
  if (filtros.length > 0) {
    linhas.push(`Filtros: ${filtros.map(textoDoFiltro).join(" · ")}`);
  }

  return {
    texto: cadeia === "" ? "Escolha as dimensões" : cadeia,
    vazio: cadeia === "",
    filtrosAlterados: filtros.length - travados.length,
    travas: travados.map((e) => e.motivo),
    semFornecedor: travados.some((e) => e.tipo === "sem-fornecedor"),
    titulo: linhas.join("\n"),
  };
}

/** Onde a lista da lupa abre, em coordenadas da janela (`position: fixed`). */
export interface PosicaoDaLupa {
  /** Distância do topo da janela (abre para baixo), ou `null`. */
  top: number | null;
  /** Distância da base da janela (abre para cima), ou `null`. */
  bottom: number | null;
  right: number;
  /** A altura máxima quando não cabe inteira em nenhum lado; `null` quando cabe. */
  alturaMaxima: number | null;
}

/** Espaço entre o botão e a lista, e a margem que a lista guarda das bordas da janela. */
const FOLGA_DA_LUPA = 4;
const MARGEM_DA_LUPA = 8;

/**
 * A posição da lista da lupa (tarefa 20c). Dentro do modal "Agrupar e filtrar" o corpo rola, e
 * uma lista `absolute` seria cortada por ele justamente nas últimas linhas visíveis. Por isso ela
 * vai `fixed`, medida na janela:
 * - **abaixo do botão** quando cabe;
 * - **acima** quando não cabe abaixo e cabe acima (a última linha visível do modal);
 * - senão, **do lado com mais espaço**, com a altura presa a ele (janela baixa, celular);
 * - **alinhada pela direita do botão**, como antes; se assim passasse da borda esquerda, encosta
 *   na margem.
 */
export function posicaoDaLupa(
  botao: { top: number; bottom: number; right: number },
  lista: { largura: number; altura: number },
  janela: { largura: number; altura: number },
): PosicaoDaLupa {
  const abaixo = janela.altura - botao.bottom - FOLGA_DA_LUPA - MARGEM_DA_LUPA;
  const acima = botao.top - FOLGA_DA_LUPA - MARGEM_DA_LUPA;
  const right =
    botao.right - lista.largura < MARGEM_DA_LUPA
      ? Math.max(0, janela.largura - MARGEM_DA_LUPA - lista.largura)
      : janela.largura - botao.right;

  const paraBaixo = { top: botao.bottom + FOLGA_DA_LUPA, bottom: null, right };
  const paraCima = { top: null, bottom: janela.altura - botao.top + FOLGA_DA_LUPA, right };
  if (lista.altura <= abaixo) return { ...paraBaixo, alturaMaxima: null };
  if (lista.altura <= acima) return { ...paraCima, alturaMaxima: null };
  return abaixo >= acima ? { ...paraBaixo, alturaMaxima: abaixo } : { ...paraCima, alturaMaxima: acima };
}

/**
 * O botão da lupa está inteiro na área visível do que rola (o corpo do modal)? Quando deixa de
 * estar, a lista FECHA (correção da 20c): `fixed`, ela seguiria o botão por cima do cabeçalho,
 * do rodapé ou do fundo do modal. Meio pixel de tolerância, para as frações da rolagem.
 */
export function botaoAVista(
  botao: { top: number; bottom: number },
  area: { top: number; bottom: number },
): boolean {
  return botao.top >= area.top - 0.5 && botao.bottom <= area.bottom + 0.5;
}

/** Acrescenta o código escolhido na lupa ao texto do filtro, sem repetir e sem item vazio. */
export function acrescentarCodigo(texto: string, codigo: string): string {
  const itens = texto
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "");
  if (!itens.includes(codigo)) itens.push(codigo);
  return itens.join(", ");
}
