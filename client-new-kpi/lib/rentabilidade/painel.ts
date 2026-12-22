import type {
  AcessosDaTela,
  ApuracaoRentabilidade,
  DimensaoRentabilidade,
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
 * (combinações que a 9815 não apura) a API recusa com a razão, e a tela a mostra.
 */
export function impedimento(pedido: ApuracaoRentabilidade, acessos: AcessosDaTela): string | null {
  if (acessos.filtrosTravados.fornecedor?.trim() === "") {
    return "Nenhum fornecedor está liberado para você no Winthor (PCLIB 3), e sem o acesso 10 a apuração precisa dessa lista. Peça a liberação.";
  }
  if (pedido.filiais.length === 0) return "Escolha ao menos uma filial.";
  if (!pedido.inicio || !pedido.fim) return "Informe o período.";
  if (pedido.fim < pedido.inicio) return "O fim do período não pode ser anterior ao início.";
  if (pedido.agrupamentos.length === 0) return "Marque ao menos um agrupamento.";
  return null;
}

/**
 * O pedido como vai para a API:
 * - **filtro travado sempre com o valor da API** (ela o reimpõe de qualquer jeito; aqui é para o
 *   `filtroAplicado` e a tela contarem a mesma história);
 * - **o GA travado só vai com o RCA vazio** — é quando a 9815 o impõe (§10 nº 16). Mandá-lo com
 *   RCA preenchido acrescentaria uma restrição que a 9815 não faz;
 * - filtro vazio não vai; o texto vai aparado;
 * - situação da venda só em VENDA; FCont só com o acesso 15; CKT só com o 48.
 */
export function pedidoParaEnvio(pedido: ApuracaoRentabilidade, acessos: AcessosDaTela): ApuracaoRentabilidade {
  const filtros: Record<string, string> = {};
  for (const [chave, texto] of Object.entries(pedido.filtros)) {
    const limpo = texto.trim();
    if (limpo !== "") filtros[chave] = limpo;
  }
  for (const [chave, valor] of Object.entries(acessos.filtrosTravados)) {
    if (chave === "ga") continue;
    filtros[chave] = valor;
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
  };
}

/**
 * O pedido editado quando os travados mudam depois da edição. O `/opcoes` revalida a cada minuto
 * (os acessos valem sem novo login, ESPECIFICACAO §3.4), então a pessoa pode ganhar ou perder um
 * acesso com o painel já mexido:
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
 * - Só age na saída de `"apurando"`, e **só se o foco se perdeu**: quem reabriu o painel e está
 *   editando um filtro durante a apuração não tem o foco roubado.
 * - Com o resumo na tela (o botão que alterna o painel), vai para ele: é a primeira coisa a ler
 *   depois de apurar. Sem ele (nenhuma grade, painel aberto), vai para o Apurar.
 */
export function destinoDoFoco(
  antes: string,
  depois: string,
  focoPerdido: boolean,
  temResumo: boolean,
): "resumo" | "apurar" | null {
  if (antes !== "apurando" || depois === "apurando" || !focoPerdido) return null;
  return temResumo ? "resumo" : "apurar";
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
