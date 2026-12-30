import { chaveDoTermo, type Carrinho, type ItemDoCarrinho } from "@/lib/carrinho";
import type {
  FiltrosDaLista, ItemDaLista, LinhaDaLista, PedidoDeGravacao, PlanoDePagamento, PrazoDaFilial, RespostaDaExportacao,
  RespostaDaGravacao, Sugestao,
} from "@/types/pre-pedido";
import type { TermoDoPedido } from "@/types/termo";

/**
 * O pré-pedido montado do carrinho (spec docs/superpowers/specs/2026-12-11-simulador-gravar-pre-pedido-design.md).
 * Funções puras: quem grava é a API, que refaz a conta e confere (D12). Teste: sp51.
 *
 * Um pré-pedido por FORNECEDOR, juntando as filiais e os termos dele (D1). Em SQL seria um
 * GROUP BY CODFORNEC sobre os itens do carrinho.
 */

export interface FornecedorDoCarrinho {
  codFornec: number;
  fornecedor: string;
  itens: ItemDoCarrinho[];
  /** Os prazos escritos nos termos do fornecedor, sem repetir e sem vazios (D5: aviso, não bloqueio). */
  prazos: string[];
  /** As filiais dos itens, em ordem numérica, cada uma com os prazos dos termos dela (prazo por filial, spec 2026-12-16). */
  filiais: { codFilial: string; prazos: string[] }[];
}

/** As filiais aparadas, sem repetir, em ordem numérica ("7" antes de "27"); as não numéricas no fim, em ordem de texto. */
export function filiaisEmOrdem(codigos: Iterable<string>): string[] {
  const unicas = [...new Set([...codigos].map((c) => c.trim()))];
  const numero = (c: string) => (/^\d+$/.test(c) ? Number(c) : Number.POSITIVE_INFINITY);
  return unicas.sort((a, b) => numero(a) - numero(b) || (a < b ? -1 : a > b ? 1 : 0));
}

/** Os fornecedores do carrinho, na ordem em que aparecem. O produto novo (sem fornecedor) fica de fora. */
export function fornecedoresDoCarrinho(c: Carrinho): FornecedorDoCarrinho[] {
  const porFornecedor = new Map<number, FornecedorDoCarrinho>();
  const porFilial = new Map<number, Map<string, string[]>>();
  for (const i of c.itens) {
    if (i.codFornec === null) continue;
    let f = porFornecedor.get(i.codFornec);
    let filiais = porFilial.get(i.codFornec);
    if (!f || !filiais) {
      f = { codFornec: i.codFornec, fornecedor: i.fornecedor, itens: [], prazos: [], filiais: [] };
      filiais = new Map();
      porFornecedor.set(i.codFornec, f);
      porFilial.set(i.codFornec, filiais);
    }
    f.itens.push(i);
    const codFilial = i.codFilial.trim();
    const daFilial = filiais.get(codFilial) ?? [];
    filiais.set(codFilial, daFilial);
    const prazo = c.condicoes[chaveDoTermo(i)]?.prazo.trim() ?? "";
    if (prazo !== "" && !f.prazos.includes(prazo)) f.prazos.push(prazo);
    if (prazo !== "" && !daFilial.includes(prazo)) daFilial.push(prazo);
  }
  for (const f of porFornecedor.values()) {
    const filiais = porFilial.get(f.codFornec) ?? new Map<string, string[]>();
    f.filiais = filiaisEmOrdem(filiais.keys()).map((codFilial) => ({ codFilial, prazos: filiais.get(codFilial) ?? [] }));
  }
  return [...porFornecedor.values()];
}

/**
 * O mesmo produto na mesma filial mais de uma vez (outra região, outro cenário): o pré-pedido aceita
 * uma linha por produto + filial, e a gravação bloqueia (D2). Cada grupo tem 2 itens ou mais.
 */
export function repetidos(itens: ItemDoCarrinho[]): ItemDoCarrinho[][] {
  const grupos = new Map<string, ItemDoCarrinho[]>();
  for (const i of itens) {
    const chave = `${i.codProd}|${i.codFilial}`;
    grupos.set(chave, [...(grupos.get(chave) ?? []), i]);
  }
  return [...grupos.values()].filter((g) => g.length > 1);
}

/** Por que estes itens não podem ser gravados, ou nulo. */
export function motivoDeBloqueio(itens: ItemDoCarrinho[]): string | null {
  if (itens.some((i) => i.codFornec === null)) {
    return "Há produto novo, sem cadastro: ele não vai ao pré-pedido. Remova-o do carrinho antes de gravar.";
  }
  const grupos = repetidos(itens);
  if (grupos.length > 0) {
    const lista = grupos.map((g) => `${g[0]?.codProd} na filial ${g[0]?.codFilial}`).join(", ");
    return `Produto repetido na mesma filial (${lista}): o pré-pedido aceita um por filial. Remova o que não quer.`;
  }
  return null;
}

/** O corpo do POST /api/simulador-preco/pre-pedidos (spec 7.2). `termos`: `termosDoPedido` dos mesmos itens. */
export function pedidoDeGravacao(
  base: string,
  itens: ItemDoCarrinho[],
  codFornec: number,
  prazos: PrazoDaFilial[],
  obs: string[],
  termos: TermoDoPedido[],
): PedidoDeGravacao {
  return {
    base,
    codFornec,
    prazos: prazos.map((p) => ({ codFilial: p.codFilial.trim(), codPlPag: p.codPlPag })),
    obs,
    itens: itens.map((i) => ({
      codProd: i.codProd,
      codFilial: i.codFilial,
      qtd: i.qtdComprada,
      netDigitado: i.netDigitado ? (i.custoSemSt ?? null) : null,
      percIpi: i.percIpi,
      esperado: { custo: i.custoCompra, net: i.custoSemSt ?? 0, stEntrada: i.vlStEntrada ?? 0, vlIpi: i.vlIpi },
      margem: i.margem ?? null,
      numRegiao: i.numRegiao,
    })),
    termos,
  };
}

/** O carrinho sem o fornecedor gravado: os itens e as condições dos termos dele (D14). */
export function semOFornecedor(c: Carrinho, codFornec: number): Carrinho {
  const condicoes = { ...c.condicoes };
  for (const i of c.itens) if (i.codFornec === codFornec) delete condicoes[chaveDoTermo(i)];
  return { ...c, itens: c.itens.filter((i) => i.codFornec !== codFornec), condicoes };
}

/**
 * Os dias de um prazo, sem repetir e em ordem: "28/35/42 dias" → 28,35,42; "005" → 5; "À vista" e
 * "0-A VISTA" → 0. Compara pelos dias, porque a descrição do plano na PCPARCELASC é curta ("005") e o
 * prazo do termo vem escrito ("30/60/90 dias", "À vista e 14 dias").
 */
function diasDoPrazo(texto: string): string {
  const dias = new Set((texto.match(/\d+/g) ?? []).map(Number));
  if (/vista/i.test(texto)) dias.add(0);
  return [...dias].sort((a, b) => a - b).join("/");
}

/**
 * O aviso do quadro quando o prazo escrito no termo não bate com o plano escolhido (D5: avisa, não
 * bloqueia). Nulo sem prazo no termo, sem plano escolhido ou quando todos batem.
 */
export function avisoDePrazo(prazos: string[], plano: PlanoDePagamento | undefined): string | null {
  if (!plano || prazoBate(prazos, plano)) return null;
  return `O prazo do termo (${prazos.join("; ")}) é diferente do plano escolhido (${plano.codigo} - ${plano.descricao}).`;
}

/** Sem prazo no termo, ou todos com os mesmos dias do plano. */
function prazoBate(prazos: string[], plano: PlanoDePagamento): boolean {
  const doPlano = diasDoPrazo(plano.descricao);
  return prazos.every((p) => diasDoPrazo(p) === doPlano);
}

/**
 * Os avisos de prazo do quadro (prazo por filial, P8). Com uma filial, o aviso de hoje, com o mesmo
 * texto (P6). Com duas ou mais, um por filial cujo termo não bate com o plano escolhido para ela.
 */
export function avisosDePrazo(
  filiais: { codFilial: string; prazos: string[] }[],
  planoDaFilial: (codFilial: string) => PlanoDePagamento | undefined,
): string[] {
  if (filiais.length === 1) {
    const [f] = filiais;
    const aviso = f ? avisoDePrazo(f.prazos, planoDaFilial(f.codFilial)) : null;
    return aviso ? [aviso] : [];
  }
  return filiais.flatMap((f) => {
    const plano = planoDaFilial(f.codFilial);
    if (!plano || prazoBate(f.prazos, plano)) return [];
    return [`Filial ${f.codFilial}: o prazo do termo (${f.prazos.join("; ")}) é diferente do plano escolhido (${plano.codigo} - ${plano.descricao}).`];
  });
}

/**
 * O plano com que o seletor de uma filial começa (P7): o gravado dela na alteração; na alteração sem
 * nenhuma linha de prazo (pré-pedido da 9815 ou de antes desta etapa), o do cabeçalho (P5); depois, o
 * do fornecedor; senão nenhum. Só vale um plano que está na lista: o que saiu da PCPARCELASC é pulado.
 */
export function planoInicialDaFilial(
  codFilial: string,
  alteracao: { codPlPag: number; prazos: PrazoDaFilial[] } | undefined,
  codParcelaDoFornecedor: number | null,
  planos: PlanoDePagamento[],
): number | null {
  const filial = codFilial.trim();
  const candidatos = [
    alteracao?.prazos.find((p) => p.codFilial.trim() === filial)?.codPlPag,
    alteracao && alteracao.prazos.length === 0 ? alteracao.codPlPag : undefined,
    codParcelaDoFornecedor ?? undefined,
  ];
  return candidatos.find((c) => c !== undefined && planos.some((p) => p.codigo === c)) ?? null;
}

/**
 * O plano e o prazo de uma linha da lista. Até uma filial com plano, como hoje (o do cabeçalho). Com
 * duas ou mais, "7: 156 · 27: 91", "por filial" e o detalhe de cada filial no título (hover).
 */
export function prazosDaLinha(l: Pick<LinhaDaLista, "codPlPag" | "prazo" | "prazos">): {
  plano: string;
  prazo: string;
  titulo: string | null;
} {
  if (l.prazos.length < 2) return { plano: String(l.codPlPag), prazo: l.prazo, titulo: null };
  return {
    plano: l.prazos.map((p) => `${p.codFilial}: ${p.codPlPag}`).join(" · "),
    prazo: "por filial",
    titulo: l.prazos.map((p) => `Filial ${p.codFilial}: ${p.codPlPag}${p.descricao ? ` - ${p.descricao}` : ""}`).join("\n"),
  };
}

/** O botão diz em que base grava: "Gravar pré-pedido · Época Distribuição" (spec 6). */
export function rotuloDoBotao(base: { rotulo: string }): string {
  return `Gravar pré-pedido · ${base.rotulo}`;
}

/**
 * O texto da falha no quadro. Status 0 é a API sem resposta: a gravação pode ter terminado e só a
 * resposta se perdido, e por isso não se afirma "não gravou" — tentar de novo sem conferir faria
 * dois pré-pedidos (revisão final, 11/12/2026).
 */
export function mensagemDeFalha(
  status: number,
  mensagem: string,
  acao: "gravacao" | "exportacao" | "cancelamento" = "gravacao",
): string {
  if (acao === "cancelamento") {
    // O cancelamento (etapa 4, spec 6.1): como a exportação, a lista mostra a posição real.
    return status === 0
      ? "A API não respondeu, e não dá para saber se cancelou. Consulte a lista de novo antes de tentar: ela mostra a posição real."
      : `Não cancelou: ${mensagem}`;
  }
  if (acao === "exportacao") {
    // A exportação (etapa 3, spec 6): a lista mostra a posição real, recarregada do banco.
    return status === 0
      ? "A API não respondeu, e não dá para saber se exportou. Consulte a lista de novo antes de tentar: ela mostra a posição real."
      : `Não exportou: ${mensagem}`;
  }
  if (status === 0) {
    return "A API não respondeu, e não dá para saber se gravou. Confira os pré-pedidos do fornecedor na 9815 antes de tentar de novo.";
  }
  return `Não gravou: ${mensagem} O carrinho continua como estava.`;
}

// ── Etapa 3: a lista de pré-pedidos e a exportação ──

const POSICOES: Record<string, string> = {
  L: "Liberado",
  E: "Exportado",
  C: "Cancelado",
  D: "Em digitação",
  A: "Em análise",
};

/** O nome da posição como a 9815 mostra (D9). Letra desconhecida volta ela mesma. */
export function nomeDaPosicao(posicao: string): string {
  return POSICOES[posicao] ?? posicao;
}

/** Por que o botão Exportar está desligado; nulo quando pode exportar (D7). Sem chave por base desde 14/12/2026. */
export function motivoSemExportar(linha: { posicao: string }): string | null {
  if (linha.posicao !== "L") {
    return `Só pré-pedido liberado é exportado; este está ${nomeDaPosicao(linha.posicao).toLowerCase()}.`;
  }
  return null;
}

// ── Etapa 4: alterar e cancelar (spec docs/superpowers/specs/2026-12-14-simulador-alterar-cancelar-pre-pedido-design.md) ──

/**
 * Por que o botão Alterar está desligado; nulo quando pode alterar. Só o Liberado (D6); exportado é
 * editado na 220. `impedimentos` vêm da API (D17, D18): basta o primeiro.
 */
export function motivoSemAlterar(linha: { posicao: string }, impedimentos: string[]): string | null {
  if (linha.posicao === "E") return "Exportado: edite na 220";
  if (linha.posicao !== "L") {
    return `Só pré-pedido liberado é alterado; este está ${nomeDaPosicao(linha.posicao).toLowerCase()}.`;
  }
  return impedimentos[0] ?? null;
}

/** Por que o botão Cancelar está desligado; nulo quando pode cancelar: Liberado ou Exportado (D3). */
export function motivoSemCancelar(linha: { posicao: string }): string | null {
  if (linha.posicao !== "L" && linha.posicao !== "E") {
    return `Só pré-pedido liberado ou exportado é cancelado; este está ${nomeDaPosicao(linha.posicao).toLowerCase()}.`;
  }
  return null;
}

/** O tamanho do `MOTIVOPOS` (sp60: VARCHAR2(200)). */
export const TAMANHO_DO_MOTIVO = 200;

/** O motivo do cancelamento (D5): texto livre, aparado, obrigatório, até 200 caracteres. */
export function motivoDoCancelamento(texto: string): { valor: string; erro: string | null } {
  const valor = texto.trim();
  if (valor === "") return { valor, erro: "Escreva o motivo do cancelamento." };
  if (valor.length > TAMANHO_DO_MOTIVO) return { valor, erro: `O motivo tem até ${TAMANHO_DO_MOTIVO} caracteres.` };
  return { valor, erro: null };
}

/** O aviso da 9815 depois de cancelar (D4), exportado ou não. */
export function avisoDeCancelado(numero: number): string {
  return `Pré pedido ${numero} cancelado com sucesso. LEMBRE-SE DE CANCELAR NO WINTHOR`;
}

/** A mensagem depois de gravar a alteração (spec 6.2). */
export function mensagemDaAlteracao(r: Extract<RespostaDaGravacao, { tipo: "gravado" }>, antigo: number): string {
  const como = r.posicao === "A" ? " em análise (liberar exige o controle 30)" : "";
  return `Pré-pedido ${r.codPrePedido} gravado${como}; o ${antigo} foi substituído.`;
}

function dataIso(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function dataValida(texto: string | null): string | null {
  if (!texto || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return null;
  const [a, m, d] = texto.split("-").map(Number) as [number, number, number];
  const data = new Date(a, m - 1, d);
  return data.getFullYear() === a && data.getMonth() === m - 1 && data.getDate() === d ? texto : null;
}

function inteiroPositivo(texto: string | null): number | null {
  if (!texto || !/^\d+$/.test(texto)) return null;
  const n = Number(texto);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/** Lê os filtros da URL (D14). Sem data: do dia 1 do mês até hoje. Valor inválido cai no padrão. */
export function filtrosDaUrl(params: URLSearchParams, hoje: Date): FiltrosDaLista {
  return {
    de: dataValida(params.get("de")) ?? dataIso(new Date(hoje.getFullYear(), hoje.getMonth(), 1)),
    ate: dataValida(params.get("ate")) ?? dataIso(hoje),
    numero: inteiroPositivo(params.get("numero")),
    pagina: inteiroPositivo(params.get("pagina")) ?? 1,
  };
}

/** A query string dos filtros; número nulo e página 1 ficam de fora. */
export function urlDosFiltros(f: FiltrosDaLista): string {
  const p = new URLSearchParams({ de: f.de, ate: f.ate });
  if (f.numero !== null) p.set("numero", String(f.numero));
  if (f.pagina > 1) p.set("pagina", String(f.pagina));
  return p.toString();
}

/** O % do ST de entrada pelos percentuais gravados no item: (1 + IVA) × interna − externa, 6 casas. */
export function percentualDoSt(iva: number, int: number, ext: number): number {
  return Math.round(((1 + iva / 100) * int - ext) * 1e6) / 1e6;
}

/** O total de cada filial (Σ qtd × preço final, 2 casas), em ordem numérica de filial (D19). */
export function totaisPorFilial(itens: ItemDaLista[]): { codFilial: string; total: number }[] {
  const somas = new Map<string, number>();
  for (const i of itens) somas.set(i.codFilial, (somas.get(i.codFilial) ?? 0) + i.qtPedida * i.prFinal);
  return [...somas]
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([codFilial, total]) => ({ codFilial, total: Math.round(total * 100) / 100 }));
}

/** O link "Ver na lista de pré-pedidos" do carrinho: o número e o período do dia da gravação (D18). */
export function linkDaLista(numero: number, hoje: Date): string {
  const dia = dataIso(hoje);
  return `/simulador-preco/pre-pedidos?${urlDosFiltros({ de: dia, ate: dia, numero, pagina: 1 })}`;
}

function listaDeSugestoes(s: Sugestao[]): string {
  return s.map((x) => `${x.numSugestao} (filial ${x.codFilial})`).join(", ");
}

/** O texto da faixa depois de exportar (spec 6 e D17). */
export function mensagemDaExportacao(r: RespostaDaExportacao, numero: number): string {
  switch (r.tipo) {
    case "exportado":
      return `Pré-pedido ${numero} exportado: sugestões ${listaDeSugestoes(r.sugestoes)}.`;
    case "jaTemSugestao":
      return `Já existe sugestão no WinThor para o pré-pedido ${numero} (${listaDeSugestoes(r.sugestoes)}), e ele continua liberado. Nada foi exportado. Confira na 220 antes de exportar de novo.`;
    case "naoLiberado":
      return `O pré-pedido ${numero} não está mais liberado (está ${nomeDaPosicao(r.posicao)}). Nada foi exportado.`;
  }
}
