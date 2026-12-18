import type { AjusteDaLinha, Classe, FiltroSimulador, ProdutoSimulado, VinculoDeRegiao } from "@/types/simulador-preco";

/**
 * A chave da linha e os filtros da paginação no back-end (spec
 * docs/superpowers/specs/2026-11-24-simulador-paginacao-no-backend-design.md). Lógica pura,
 * conferida pela sp17.
 */

/** Linhas por página — fixo no servidor; aqui só para a tela saber o que esperar. */
export const TAMANHO_DA_PAGINA = 100;

/** Quantos códigos o "ver só os simulados" pode mandar (o servidor recusa acima disso). */
export const LIMITE_DE_CODIGOS = 500;

/**
 * O tamanho máximo do campo de busca. Uma palavra cabe em 60 (o limite do servidor para busca
 * por texto); a LISTA de códigos (25/11/2026) pode ir até 4000, também conferido pelo servidor.
 */
export const TAMANHO_MAXIMO_DA_BUSCA = 4000;

/**
 * A busca é uma LISTA de códigos (Gabriel, 25/11/2026)? Tem vírgula e só dígitos, vírgulas e
 * espaços: `49555,49556,66635`, `49555, 49556`, `49555,`. Devolve os códigos sem repetição, na
 * ordem digitada, escritos como número (`049555` vira `49555`), ou `null` quando não é lista.
 * Vírgula sobrando é ignorada.
 *
 * <b>A mesma regra do servidor</b> (`SimuladorPrecoService.LerListaDeCodigos`): quem decide o
 * filtro é ele; aqui ela só serve para a tela saber quais códigos não vieram.
 */
export function lerListaDeCodigos(busca: string): string[] | null {
  if (!busca.includes(",")) return null;
  const pedacos = busca.split(",").map((p) => p.trim()).filter((p) => p !== "");
  if (pedacos.some((p) => !/^\d+$/.test(p))) return null;
  return [...new Set(pedacos.map((p) => String(Number(p))))];
}

/**
 * Os códigos da lista que NÃO vieram na consulta, para a tela avisar. Só dá para saber com
 * TODAS as linhas na mão: na página 1 e com o total cabendo nela. Fora disso, `null` (a tela não
 * avisa, em vez de acusar um código que só está noutra página).
 */
export function codigosNaoEncontrados(
  lista: readonly string[],
  codigosDaPagina: readonly number[],
  pagina: number,
  totalItens: number,
): string[] | null {
  if (pagina !== 1 || totalItens > codigosDaPagina.length) return null;
  const vieram = new Set(codigosDaPagina.map(String));
  return lista.filter((c) => !vieram.has(c));
}

/** Quanto a busca espera depois da última tecla antes de ir ao Oracle. */
export const ATRASO_DA_BUSCA_MS = 500;

/** As classes de venda que existem (medidas na sp14, 24/11/2026). */
export const CLASSES: readonly Classe[] = ["A", "B", "C"];

/**
 * A chave de uma linha: código + tributação e, na repetição, `#n`. É ela que a simulação
 * guardada usa para achar a linha.
 *
 * <b>Não mudou com a paginação no back-end</b>: a 1ª ocorrência fica sem sufixo e a 2ª é `#1`,
 * exatamente como a tela numerava antes. A diferença é quem numera: o Oracle (`ocorrencia`),
 * porque uma repetição pode estar noutra página.
 */
export function chaveDaLinha(p: Pick<ProdutoSimulado, "codProd" | "codigoTributacao" | "ocorrencia">): string {
  const base = `${p.codProd}|${p.codigoTributacao ?? "-"}`;
  return p.ocorrencia > 1 ? `${base}#${p.ocorrencia - 1}` : base;
}

/**
 * Os códigos dos produtos com ajuste — o trecho da chave antes do `|` —, únicos e em ordem.
 * Aceita a chave na tela (`7|90@49555|10`, várias filiais desde 01/12/2026): o código é o da
 * parte depois do `@`.
 */
export function codigosSimulados(ajustes: Record<string, AjusteDaLinha>): string[] {
  const codigos = new Set(
    Object.keys(ajustes).map((chave) => chave.slice(chave.indexOf("@") + 1).split("|")[0] ?? ""),
  );
  codigos.delete("");
  return [...codigos].sort((a, b) => Number(a) - Number(b));
}

/**
 * A página para onde ir quando a resposta veio VAZIA numa página > 1 — ou `null`, para ficar.
 *
 * Acontece quando um "Consultar" com o mesmo filtro passa a trazer menos linhas e a página atual ficou
 * além do fim (revisão final, 24/11/2026). Um OFFSET além do fim não devolve linha nenhuma, e
 * com ela some o `COUNT(*) OVER ()`: a API responde total 0, e a tela não sabe quantas páginas
 * há. Volta à 1, que existe se houver qualquer linha; na página 1 vazia, "nenhum produto" é
 * verdade, e a tela fica.
 */
export function paginaAoEsvaziar(pagina: number, linhasNaPagina: number): number | null {
  return linhasNaPagina === 0 && pagina > 1 ? 1 : null;
}

/**
 * O que vai à API. As três marcadas = `null`, sem filtro de classe: assim uma linha sem classe
 * (ou de outra letra, numa base ainda não medida) não some do total.
 */
export function classesParaApi(marcadas: readonly Classe[]): Classe[] | null {
  const ordenadas = CLASSES.filter((c) => marcadas.includes(c));
  return ordenadas.length === CLASSES.length ? null : ordenadas;
}

/**
 * Duas consultas são a MESMA (e a página anterior pode ficar na tela enquanto a próxima carrega)
 * só com as mesmas filiais (várias desde 01/12/2026, ordenadas), os mesmos fornecedores e a mesma região escolhida (30/11/2026). Sem a
 * região, trocar de região mostraria a tabela da região antiga como se fosse a nova.
 * Região ausente é o mesmo que nula: a do vínculo.
 */
export function mesmaConsulta(a: FiltroSimulador, b: FiltroSimulador): boolean {
  return (
    a.filiais.join(",") === b.filiais.join(",") &&
    a.fornecedores.join(",") === b.fornecedores.join(",") &&
    (a.numRegiao ?? null) === (b.numRegiao ?? null) &&
    // A fonte do custo médio (18/12/2026): trocar pede de novo, senão a coluna mostraria a fonte antiga.
    (a.custoMedio ?? null) === (b.custoMedio ?? null)
  );
}

/** Uma opção do seletor de região. `vinculo` = a do vínculo do comprador com a filial. */
export interface RegiaoDoComprador {
  numRegiao: number;
  nome: string | null;
  vinculo: boolean;
}

/** `"07"` e `"7"` são a mesma filial — o mesmo cuidado do `normalizarCodigo` e do `MesmaFilial` da API. */
function mesmaFilial(a: string, b: string): boolean {
  const normalizar = (c: string) => {
    const texto = c.trim();
    const numero = Number(texto);
    return texto === "" || Number.isNaN(numero) ? texto.toUpperCase() : String(numero);
  };
  return normalizar(a) === normalizar(b);
}

/**
 * As regiões que o comprador pode escolher na filial (spec 2026-11-30-simulador-escolher-regiao):
 * as `numRegiao` DISTINTAS do cadastro dele, em qualquer filial, que estejam ATIVAS, mais a do
 * vínculo da filial mesmo inativa — para a tela nunca abrir numa região fora da lista. A do
 * vínculo vem primeiro; as outras, pelo número. Sem filial, ou filial sem vínculo: nenhuma.
 *
 * <b>Filtro de tela.</b> A API confere a região escolhida de novo a cada consulta.
 */
export function regioesDoComprador(vinculos: readonly VinculoDeRegiao[], codFilial: string): RegiaoDoComprador[] {
  if (codFilial.trim() === "") return [];
  const daFilial = vinculos.filter((v) => mesmaFilial(v.codFilial, codFilial)).map((v) => v.numRegiao);
  if (daFilial.length === 0) return [];
  // Mais de uma região na filial a API recusa; aqui vale a de menor número, só para a tela abrir.
  const vinculo = Math.min(...daFilial);

  const nomes = new Map<number, string | null>();
  const ativas = new Set<number>();
  for (const v of vinculos) {
    if (!nomes.get(v.numRegiao)) nomes.set(v.numRegiao, v.nomeRegiao);
    if (v.ativa) ativas.add(v.numRegiao);
  }

  const outras = [...ativas].filter((n) => n !== vinculo).sort((a, b) => a - b);
  return [vinculo, ...outras].map((numRegiao) => ({
    numRegiao,
    nome: nomes.get(numRegiao) ?? null,
    vinculo: numRegiao === vinculo,
  }));
}

/** O texto da opção: "1 — MINAS GERAIS (seu vínculo)", "33 — BAHIA", "50 (seu vínculo)" sem nome. */
export function rotuloDaRegiao(r: RegiaoDoComprador): string {
  const texto = r.nome ? `${r.numRegiao} — ${r.nome}` : String(r.numRegiao);
  return r.vinculo ? `${texto} (seu vínculo)` : texto;
}

/**
 * A região que vai no pedido: a do vínculo vira `null` ("a do vínculo"), para que escolhê-la de
 * novo não mude a chave do React Query nem a do filtro aplicado.
 */
export function regiaoParaPedido(escolhida: number | null, vinculoDaFilial: number | null): number | null {
  return escolhida === null || escolhida === vinculoDaFilial ? null : escolhida;
}

/**
 * A região escolhida só vale se ainda estiver entre as opções do seletor (revisão, 30/11/2026):
 * se os vínculos vieram de novo e ela ficou inativa — ou se as opções ainda não chegaram —, volta
 * a `null`, a do vínculo. A do vínculo também é `null`. Vale para o que o seletor MOSTRA e para
 * o que o Consultar ENVIA, para os dois nunca divergirem.
 */
export function regiaoNasOpcoes(escolhida: number | null, regioes: readonly RegiaoDoComprador[]): number | null {
  if (escolhida === null) return null;
  const opcao = regioes.find((r) => r.numRegiao === escolhida);
  return opcao && !opcao.vinculo ? escolhida : null;
}

/**
 * As linhas agrupadas por filial, na ordem em que as filiais aparecem (várias filiais, 01/12/2026):
 * as alíquotas da Receita dependem do município da filial, então cada filial pede as suas.
 * Linha sem filial fica fora.
 */
export function linhasPorFilial<T extends { codFilial: string | null }>(linhas: readonly T[]): Record<string, T[]> {
  const grupos: Record<string, T[]> = {};
  for (const linha of linhas) {
    if (linha.codFilial === null) continue;
    (grupos[linha.codFilial.trim()] ??= []).push(linha);
  }
  return grupos;
}

/** Filiais por consulta — o mesmo teto da API (`SimuladorPrecoService.LimiteDeFiliais`). */
export const LIMITE_DE_FILIAIS = 10;

/**
 * Por que o Consultar está desligado — ou `null` se pode consultar. Saiu do `FiltrosSimulador`
 * em 01/12/2026 para ser testável (sp28); a revisão final pediu o teto de filiais também na tela,
 * para o "Todas" do seletor não ligar um Consultar que a API recusa.
 */
export function motivoParaNaoConsultar(f: { filiais: readonly string[]; fornecedores: readonly unknown[] }): string | null {
  if (f.filiais.length === 0) return "Escolha ao menos uma filial.";
  if (f.filiais.length > LIMITE_DE_FILIAIS) return `Mais de ${LIMITE_DE_FILIAIS} filiais: divida a consulta.`;
  // Fornecedor obrigatório (Gabriel, 01/12/2026): a API recusa a lista vazia também.
  if (f.fornecedores.length === 0) return "Escolha ao menos um fornecedor.";
  return null;
}

/**
 * A filial com que o quadro do produto novo abre: a dele, se está entre as da consulta; senão a 1ª
 * da consulta (revisão de 01/12/2026: reaberto numa consulta sem a filial dele, o select mostrava
 * uma e o Confirmar gravava outra). Sem consulta, mantém a que tinha.
 */
export function filialInicialDoNovo(dele: string | undefined, filiais: readonly string[]): string {
  if (filiais.length === 0) return dele ?? "";
  return dele !== undefined && filiais.includes(dele) ? dele : filiais[0]!;
}
