/**
 * As chaves que o NAVEGADOR usa para guardar algo por pessoa — cache e armazenamento local.
 *
 * <b>A base é parte da chave.</b> A matrícula 144 da Época e a 144 do Minas Rural são pessoas
 * diferentes, e as linhas do DRE de uma não são as da outra. Uma chave sem base é um dado de
 * uma empresa sendo aplicado à outra.
 *
 * Tudo o que depende da base mora aqui, e não espalhado pelos hooks: foi o `useOrdemSalva`
 * guardando por análise e por mais nada que mostrou o que acontece quando cada arquivo
 * decide sozinho o que entra na chave.
 */

/** A base cujas chaves ANTIGAS (de antes das bases) continuam valendo: era a única que existia. */
const BASE_DAS_CHAVES_ANTIGAS = "Epoca";

/** A ordem salva das linhas, por base e por análise. `v2` para nunca colidir com a `v1`. */
export const chaveDaOrdem = (baseId: string, analise: string) =>
  `epoca:dre:ordem:v2:${baseId}:${analise}`;

/**
 * As chaves de ANTES das bases (`v1`), que a pessoa pode ainda ter no navegador. Só a Época
 * as herda: ninguém perde a ordem que já tinha, e o Minas Rural nasce limpo.
 */
export const chavesAntigasDaOrdem = (baseId: string, analise: string): string[] =>
  baseId === BASE_DAS_CHAVES_ANTIGAS ? [`epoca:dre:ordem:v1:${analise}`] : [];

/**
 * O começo das chaves da simulação de preço que o "Salvar simulação" gravava até 17/12/2026
 * (`…:v1:<base>:<matrícula>`). Nada mais grava nelas: a tela só as apaga ao abrir
 * (`apagarSimulacoesAntigas`, spec 2026-12-17-simulador-sem-salvar-simulacao).
 */
export const PREFIXO_DA_SIMULACAO_ANTIGA = "epoca:simulador-preco:v1:";

/**
 * O carrinho da pré-compra (spec 2026-12-03-pre-compra-carrinho-e-termo), por base E por matrícula:
 * o de uma pessoa não aparece para outra no mesmo navegador. Provisório no navegador até ir ao banco.
 */
export const chaveDoCarrinho = (baseId: string, matricula: number) =>
  `epoca:simulador-preco:carrinho:v1:${baseId}:${matricula}`;

/** As filiais em cache. `null` antes de a sessão chegar: o hook fica desligado, não presume. */
export const chaveDeFiliais = (baseId: string | null, matricula: number | null) =>
  ["dre-gerencial", "filiais", baseId, matricula] as const;

/**
 * O cadastro de fornecedores em cache. <b>A busca por termo e a resolução por código usam a
 * MESMA chave</b> — é o que faz `29,253,` aproveitar o `29` que já apareceu na lista —, e por
 * isso as duas a pedem daqui.
 */
export const chaveDeFornecedores = (baseId: string | null, termo: string) =>
  ["dre-gerencial", "fornecedores", baseId, termo] as const;

/** As opções da Rentabilidade (acessos, filiais, catálogo). A matrícula entra: os acessos são dela. */
export const chaveDeOpcoesRentabilidade = (baseId: string | null, matricula: number | null) =>
  ["rentabilidade", "opcoes", baseId, matricula] as const;

/** A busca da lupa da Rentabilidade, por base, matrícula (os acessos 10, 21 e 22 restringem) e dimensão. */
export const chaveDeBuscaRentabilidade = (
  baseId: string | null,
  matricula: number | null,
  dimensao: string,
  termo: string,
) => ["rentabilidade", "busca", baseId, matricula, dimensao, termo] as const;
