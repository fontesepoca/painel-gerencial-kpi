/**
 * O que mudou DENTRO de um centro de custo entre o período principal e a base (08/12/2026),
 * conferido no dd6.
 *
 * Os lançamentos dos dois períodos são agrupados por subcentro e conta e casados **pelo nome
 * normalizado** — sem acento, maiúsculo, espaços únicos. Decisão do Gabriel: uma conta
 * renumerada que manteve o nome é a mesma conta; os códigos dos dois lados ficam guardados
 * para quem quiser conferir.
 *
 * **Qualquer diferença** classifica (também decisão do Gabriel): um centavo a mais é "subiu".
 * Estável é só o idêntico. As somas são feitas em centavos inteiros — somar `number` com
 * vírgula acumula erro, e um erro de 1e-12 viraria um falso "subiu".
 */
export type Situacao = "nova" | "saiu" | "subiu" | "caiu" | "estavel";

/** O que a comparação usa de um lançamento do detalhe. */
export interface LancamentoComparavel {
  descCentroCusto?: string | null;
  conta?: string | null;
  codConta?: number | string | null;
  vPago?: number | null;
}

export interface ItemComparado {
  centro: string;
  conta: string;
  /** Os códigos de conta vistos nos dois lados (mais de um: renumerada). */
  codigos: string[];
  atual: number;
  base: number;
  delta: number;
  situacao: Situacao;
  lancamentosAtual: number;
  lancamentosBase: number;
}

export interface SubcentroComparado {
  nome: string;
  atual: number;
  base: number;
  delta: number;
  situacao: Situacao;
}

export interface ComparacaoDoCentro {
  itens: ItemComparado[];
  subcentros: SubcentroComparado[];
  resumo: Record<Situacao, number>;
  totalAtual: number;
  totalBase: number;
}

const SEM_CENTRO = "(sem centro de custo)";
const SEM_CONTA = "(sem conta)";

export function normalizarNome(s: string | null | undefined): string {
  return (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

const centavos = (v: number | null | undefined) => Math.round((v ?? 0) * 100);

/**
 * Presença é ter VALOR, não ter lançamento: lançamento e estorno que se anulam somam zero, e com
 * dados reais isso produzia dezenas de "saiu" com R$ 0,00 (08/12/2026).
 */
function situacaoDe(atual: number, base: number): Situacao {
  if (base === 0) return "nova";
  if (atual === 0) return "saiu";
  if (atual > base) return "subiu";
  if (atual < base) return "caiu";
  return "estavel";
}

interface Acumulado {
  centro: string;
  conta: string;
  codigos: Set<string>;
  atual: number;
  base: number;
  nAtual: number;
  nBase: number;
}

export function compararCentro(
  atual: readonly LancamentoComparavel[],
  base: readonly LancamentoComparavel[],
  /**
   * `comoGasto`: o `vPago` da despesa vem NEGATIVO (a DRE soma as despesas). Invertido, o valor
   * é o gasto em módulo — como a tabela de Centros mostra — e "subiu" quer dizer gastou mais;
   * um estorno (positivo) abate o gasto.
   */
  opcoes: { comoGasto?: boolean } = {},
): ComparacaoDoCentro {
  const grupos = new Map<string, Acumulado>();
  const sinal = opcoes.comoGasto ? -1 : 1;

  const somar = (l: LancamentoComparavel, lado: "atual" | "base") => {
    const centro = l.descCentroCusto?.trim() || SEM_CENTRO;
    const conta = l.conta?.trim() || SEM_CONTA;
    const chave = `${normalizarNome(centro)}\u0000${normalizarNome(conta)}`;
    let g = grupos.get(chave);
    if (!g) {
      // O nome exibido é o primeiro visto — do principal, quando existe lá.
      g = {
        centro,
        conta,
        codigos: new Set(),
        atual: 0,
        base: 0,
        nAtual: 0,
        nBase: 0,
      };
      grupos.set(chave, g);
    }
    if (
      l.codConta !== null &&
      l.codConta !== undefined &&
      `${l.codConta}` !== ""
    ) {
      g.codigos.add(`${l.codConta}`);
    }
    if (lado === "atual") {
      g.atual += sinal * centavos(l.vPago);
      g.nAtual++;
    } else {
      g.base += sinal * centavos(l.vPago);
      g.nBase++;
    }
  };
  atual.forEach((l) => somar(l, "atual"));
  base.forEach((l) => somar(l, "base"));

  const resumo: Record<Situacao, number> = {
    nova: 0,
    saiu: 0,
    subiu: 0,
    caiu: 0,
    estavel: 0,
  };
  const subs = new Map<string, { nome: string; atual: number; base: number }>();
  let totalAtual = 0;
  let totalBase = 0;

  // Zero nos dois lados (só lançamentos que se anulam) não é comparação: fica fora.
  const comValor = [...grupos.values()].filter(
    (g) => g.atual !== 0 || g.base !== 0,
  );

  const itens: ItemComparado[] = comValor.map((g) => {
    const situacao = situacaoDe(g.atual, g.base);
    resumo[situacao]++;
    totalAtual += g.atual;
    totalBase += g.base;

    const ks = normalizarNome(g.centro);
    const s = subs.get(ks) ?? { nome: g.centro, atual: 0, base: 0 };
    s.atual += g.atual;
    s.base += g.base;
    subs.set(ks, s);

    return {
      centro: g.centro,
      conta: g.conta,
      codigos: [...g.codigos].sort((a, b) =>
        a.localeCompare(b, "pt-BR", { numeric: true }),
      ),
      atual: g.atual / 100,
      base: g.base / 100,
      delta: (g.atual - g.base) / 100,
      situacao,
      lancamentosAtual: g.nAtual,
      lancamentosBase: g.nBase,
    };
  });

  // Maior diferença primeiro; o que não mudou vai para o fim.
  itens.sort((a, b) => {
    const ea = a.situacao === "estavel" ? 1 : 0;
    const eb = b.situacao === "estavel" ? 1 : 0;
    if (ea !== eb) return ea - eb;
    return (
      Math.abs(b.delta) - Math.abs(a.delta) ||
      a.conta.localeCompare(b.conta, "pt-BR")
    );
  });

  const subcentros: SubcentroComparado[] = [...subs.values()]
    .map((s) => ({
      nome: s.nome,
      atual: s.atual / 100,
      base: s.base / 100,
      delta: (s.atual - s.base) / 100,
      situacao: situacaoDe(s.atual, s.base),
    }))
    .sort(
      (a, b) =>
        Math.abs(b.delta) - Math.abs(a.delta) ||
        a.nome.localeCompare(b.nome, "pt-BR"),
    );

  return {
    itens,
    subcentros,
    resumo,
    totalAtual: totalAtual / 100,
    totalBase: totalBase / 100,
  };
}
