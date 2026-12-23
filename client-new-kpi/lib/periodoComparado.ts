import type { AtalhoPeriodo } from "@/lib/periodos";

/**
 * O segundo período de uma comparação, tirado do primeiro: as três regras relativas e o aviso de
 * durações diferentes. Sem React e sem rede, para o `rt26` provar no Node.
 *
 * "Período anterior" e "Mesmo período do ano anterior" são as regras do Dashboard DRE (`baseDe`, na
 * `test/testes-ian`), com os mesmos casos de teste. A função mora em `lib/`, e não na pasta da
 * Rentabilidade, para o Dashboard poder importá-la quando as branches se encontrarem.
 */

export interface Intervalo {
  inicio: string;
  fim: string;
}

export type RegraRelativa = "mes-anterior" | "anterior" | "ano-anterior";

interface Dia {
  a: number;
  m: number;
  d: number;
}

const UM_DIA = 86_400_000;

/** O campo de data manda cada tecla do ano: 0002, 0020 e 0202 antes de 2026. */
const PRIMEIRO_ANO = 1900;

/** O dia, ou `null` se a data falta ou o ano ainda está pela metade: ela não chegou. */
function lerDia(iso: string | null | undefined): Dia | null {
  const p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  const a = Number(p?.[1]);
  return p && a >= PRIMEIRO_ANO ? { a, m: Number(p[2]), d: Number(p[3]) } : null;
}

/** Em UTC de ponta a ponta: aqui só há dias de calendário, e o fuso não pode mover nenhum. */
const instante = ({ a, m, d }: Dia): number => Date.UTC(a, m - 1, d);

function doInstante(ms: number): Dia {
  const t = new Date(ms);
  return { a: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

const iso = ({ a, m, d }: Dia): string =>
  `${String(a).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

const ultimoDiaDoMes = (a: number, m: number): number => doInstante(instante({ a, m: m + 1, d: 0 })).d;

const fimDoMes = ({ a, m }: Dia): Dia => ({ a, m, d: ultimoDiaDoMes(a, m) });

/** O mesmo dia `n` meses depois (negativo, antes), ou o último dia do mês se ele não existir lá. */
function somarMeses({ a, m, d }: Dia, n: number): Dia {
  const total = a * 12 + (m - 1) + n;
  const ano = Math.floor(total / 12);
  const mes = total - ano * 12 + 1;
  return { a: ano, m: mes, d: Math.min(d, ultimoDiaDoMes(ano, mes)) };
}

const somarDias = (x: Dia, n: number): Dia => doInstante(instante(x) + n * UM_DIA);

const dias = (i: Dia, f: Dia): number => Math.round((instante(f) - instante(i)) / UM_DIA) + 1;

/** Quantos meses inteiros o intervalo tem, ou `null` se ele quebra um mês. */
function mesesInteiros(i: Dia, f: Dia): number | null {
  if (i.d !== 1 || f.d !== ultimoDiaDoMes(f.a, f.m)) return null;
  return (f.a - i.a) * 12 + (f.m - i.m) + 1;
}

/**
 * O segundo período, pela regra. `null` quando ela não se aplica: falta uma data (ou o ano dela está
 * pela metade), o fim vem antes do início, ou é o "Mês anterior" de um período que passa de um mês.
 *
 * - **Mês anterior:** mês inteiro → o anterior inteiro; mês incompleto → os mesmos dias do mês
 *   anterior, até o último dia que existir (15–31/03 → 15–28/02).
 * - **Período anterior:** meses inteiros → o mesmo número de meses antes; intervalo quebrado → a
 *   mesma duração, imediatamente antes.
 * - **Mesmo período do ano anterior:** as mesmas datas um ano antes; mês inteiro continua inteiro
 *   (fevereiro bissexto).
 */
export function periodoRelativo(
  inicio: string | null,
  fim: string | null,
  regra: RegraRelativa,
): Intervalo | null {
  const i = lerDia(inicio);
  const f = lerDia(fim);
  if (!i || !f || instante(f) < instante(i)) return null;
  const inteiros = mesesInteiros(i, f);

  if (regra === "ano-anterior") {
    const fimAntes = somarMeses(f, -12);
    return { inicio: iso(somarMeses(i, -12)), fim: iso(inteiros === null ? fimAntes : fimDoMes(fimAntes)) };
  }

  if (regra === "mes-anterior") {
    if (i.a !== f.a || i.m !== f.m) return null;
    const fimAntes = somarMeses(f, -1);
    return { inicio: iso(somarMeses(i, -1)), fim: iso(inteiros === null ? fimAntes : fimDoMes(fimAntes)) };
  }

  if (inteiros !== null) {
    return { inicio: iso(somarMeses(i, -inteiros)), fim: iso(fimDoMes(somarMeses(f, -inteiros))) };
  }
  const fimAntes = somarDias(i, -1);
  return { inicio: iso(somarDias(fimAntes, 1 - dias(i, f))), fim: iso(fimAntes) };
}

/** O que a tela sugere ao ligar a comparação: o mês anterior; passando de um mês, o período anterior. */
export function periodoSugerido(inicio: string | null, fim: string | null): Intervalo | null {
  return periodoRelativo(inicio, fim, "mes-anterior") ?? periodoRelativo(inicio, fim, "anterior");
}

const ROTULOS: readonly { id: RegraRelativa; rotulo: string }[] = [
  { id: "mes-anterior", rotulo: "Mês anterior" },
  { id: "anterior", rotulo: "Período anterior" },
  { id: "ano-anterior", rotulo: "Mesmo período do ano anterior" },
];

/**
 * Os atalhos do segundo período: os relativos que se aplicam ao primeiro e, depois, os `fixos` da
 * tela. O que daria as mesmas datas de outro acima não aparece (o período anterior de um mês
 * inteiro É o mês anterior).
 */
export function atalhosDoComparado(
  inicio: string | null,
  fim: string | null,
  fixos: readonly AtalhoPeriodo[],
): AtalhoPeriodo[] {
  const relativos = ROTULOS.flatMap(({ id, rotulo }) => {
    const p = periodoRelativo(inicio, fim, id);
    return p ? [{ id, rotulo, dataInicio: p.inicio, dataFim: p.fim }] : [];
  });
  const vistos = new Set<string>();
  return [...relativos, ...fixos].filter((a) => {
    const datas = `${a.dataInicio}|${a.dataFim}`;
    if (vistos.has(datas)) return false;
    vistos.add(datas);
    return true;
  });
}

const INTEIRO = new Intl.NumberFormat("pt-BR");

/**
 * "Os períodos têm durações diferentes: 22 dias contra 30.", ou `null`. Não avisa quando os dois
 * são meses inteiros em igual número: novembro contra outubro é a comparação de sempre, mesmo com
 * um dia de diferença. Nem enquanto falta uma data.
 */
export function avisoDeDuracoes(
  principal: { inicio: string | null; fim: string | null },
  comparado: { inicio: string | null; fim: string | null },
): string | null {
  const [pi, pf, ci, cf] = [principal.inicio, principal.fim, comparado.inicio, comparado.fim].map(lerDia);
  if (!pi || !pf || !ci || !cf) return null;
  const [a, b] = [dias(pi, pf), dias(ci, cf)];
  if (a < 1 || b < 1 || a === b) return null;
  const meses = mesesInteiros(pi, pf);
  if (meses !== null && meses === mesesInteiros(ci, cf)) return null;
  return `Os períodos têm durações diferentes: ${INTEIRO.format(a)} ${a === 1 ? "dia" : "dias"} contra ${INTEIRO.format(b)}.`;
}
