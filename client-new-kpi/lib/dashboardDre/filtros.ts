import type { Comparacao } from "@/types/dashboard-dre";

export type Regime = "competencia" | "caixa";

/**
 * O que a URL guarda — e portanto o que a troca de tela preserva.
 *
 * **A base é livre do período principal** (08/12/2026). `comparacao` diz de onde ela veio:
 * `anterior` e `ano-anterior` são regras, e a base ACOMPANHA o principal (recalculada a cada
 * mudança dele); `personalizado` são datas que a pessoa escolheu, e ficam onde ela pôs.
 * `baseInicio`/`baseFim` estão sempre preenchidos — é o que a barra mostra e o que a API apura.
 */
export interface FiltrosDoDashboard {
  filiais: string[];
  inicio: string; // yyyy-MM-dd
  fim: string;
  regime: Regime;
  comparacao: Comparacao;
  baseInicio: string;
  baseFim: string;
  ocultarBaixas: boolean;
}

export type Atalho = "mes" | "trimestre" | "ytd" | "12m" | "ano-passado";

const dois = (n: number) => String(n).padStart(2, "0");
const iso = (a: number, m: number, d: number) => `${a}-${dois(m)}-${dois(d)}`;
const ultimoDia = (a: number, m: number) => new Date(a, m, 0).getDate();

/** O último mês FECHADO: o mês corrente ainda não terminou, e o DRE dele seria parcial. */
function ultimoMesFechado(hoje: Date): { a: number; m: number } {
  const m = hoje.getMonth(); // 0–11: o mês anterior, em 1–12, é o próprio `m`; janeiro vira dezembro
  return m === 0 ? { a: hoje.getFullYear() - 1, m: 12 } : { a: hoje.getFullYear(), m };
}

function recuar(a: number, m: number, meses: number): { a: number; m: number } {
  const total = a * 12 + (m - 1) - meses;
  return { a: Math.floor(total / 12), m: (total % 12) + 1 };
}

export function periodoPadrao(hoje: Date) {
  return atalho("mes", hoje);
}

export function atalho(tipo: Atalho, hoje: Date): { inicio: string; fim: string } {
  const fim = ultimoMesFechado(hoje);
  const fimIso = iso(fim.a, fim.m, ultimoDia(fim.a, fim.m));

  switch (tipo) {
    case "mes":
      return { inicio: iso(fim.a, fim.m, 1), fim: fimIso };
    case "trimestre": {
      const i = recuar(fim.a, fim.m, 2);
      return { inicio: iso(i.a, i.m, 1), fim: fimIso };
    }
    case "ytd":
      return { inicio: iso(fim.a, 1, 1), fim: fimIso };
    case "12m": {
      const i = recuar(fim.a, fim.m, 11);
      return { inicio: iso(i.a, i.m, 1), fim: fimIso };
    }
    case "ano-passado": {
      const a = hoje.getFullYear() - 1;
      return { inicio: iso(a, 1, 1), fim: iso(a, 12, 31) };
    }
  }
}

const ROTULOS_DOS_ATALHOS: Record<Atalho, string> = {
  mes: "Último mês fechado",
  trimestre: "Últimos 3 meses",
  ytd: "No ano",
  "12m": "Últimos 12 meses",
  "ano-passado": "Ano passado",
};

/**
 * Os atalhos no formato do menu de relógio do DRE Gerencial (`AtalhosDePeriodo`). Os móveis
 * terminam no último mês FECHADO: comparar um mês pela metade com um mês inteiro daria uma
 * queda que não existe. "Ano passado" é o ano civil inteiro.
 */
export function atalhosDoDashboard(hoje: Date = new Date()) {
  return (Object.keys(ROTULOS_DOS_ATALHOS) as Atalho[]).map((id) => {
    const p = atalho(id, hoje);
    return { id: id as string, rotulo: ROTULOS_DOS_ATALHOS[id], dataInicio: p.inicio, dataFim: p.fim };
  });
}

/**
 * Os atalhos da linha da BASE: as duas comparações prontas, calculadas sobre o período
 * principal, e depois os mesmos períodos fixos do principal. O `id` das duas primeiras é a
 * própria comparação — quem escolhe uma delas volta a ter a base acompanhando o principal.
 */
export function atalhosDaBase(principal: { inicio: string; fim: string }, hoje: Date = new Date()) {
  const anterior = baseDe(principal.inicio, principal.fim, "anterior");
  const anoAnterior = baseDe(principal.inicio, principal.fim, "ano-anterior");
  return [
    { id: "anterior", rotulo: "Período anterior", dataInicio: anterior.inicio, dataFim: anterior.fim },
    {
      id: "ano-anterior",
      rotulo: "Mesmo período do ano anterior",
      dataInicio: anoAnterior.inicio,
      dataFim: anoAnterior.fim,
    },
    ...atalhosDoDashboard(hoje),
  ];
}

// ── A regra da base: espelho de `PeriodosDoDashboard.Base` (API). Os casos do dc114 estão no dd1. ──

type Dia = { a: number; m: number; d: number };
const ler = (s: string): Dia => {
  const [a, m, d] = s.split("-").map(Number) as [number, number, number];
  return { a, m, d };
};
const escrever = (x: Dia) => iso(x.a, x.m, x.d);
const fimDoMes = (x: Dia): Dia => ({ ...x, d: ultimoDia(x.a, x.m) });
/** Como o `AddMonths` do .NET: o dia é limitado ao último dia do mês de chegada. */
const somarMeses = (x: Dia, n: number): Dia => {
  const r = recuar(x.a, x.m, -n);
  return { a: r.a, m: r.m, d: Math.min(x.d, ultimoDia(r.a, r.m)) };
};
const somarDias = (x: Dia, n: number): Dia => {
  const t = new Date(Date.UTC(x.a, x.m - 1, x.d + n));
  return { a: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
};
const diaDoCalendario = (x: Dia) => Date.UTC(x.a, x.m - 1, x.d) / 86_400_000;

/**
 * A base de uma comparação pronta. **Meses inteiros andam em meses** (julho → junho; o
 * trimestre → o trimestre anterior); **intervalo quebrado anda em dias** (a mesma duração,
 * imediatamente antes). O ano anterior repete o intervalo um ano antes, e fim de mês continua
 * fim de mês (fev/2025 → fev/2024 inteiro).
 */
export function baseDe(
  inicio: string,
  fim: string,
  comparacao: Exclude<Comparacao, "personalizado">,
): { inicio: string; fim: string } {
  const i = ler(inicio);
  const f = ler(fim);
  const inteiros = i.d === 1 && f.d === ultimoDia(f.a, f.m);

  if (comparacao === "ano-anterior") {
    const fimAno = somarMeses(f, -12);
    return { inicio: escrever(somarMeses(i, -12)), fim: escrever(inteiros ? fimDoMes(fimAno) : fimAno) };
  }

  if (inteiros) {
    const n = (f.a - i.a) * 12 + f.m - i.m + 1;
    return { inicio: escrever(somarMeses(i, -n)), fim: escrever(fimDoMes(somarMeses(f, -n))) };
  }

  const dias = diaDoCalendario(f) - diaDoCalendario(i) + 1;
  const fimBase = somarDias(i, -1);
  return { inicio: escrever(somarDias(fimBase, -(dias - 1))), fim: escrever(fimBase) };
}

/**
 * Uma mudança no rascunho da barra. Enquanto a comparação é uma regra, a base acompanha o
 * principal; **mexer numa data da base a torna personalizada**, e daí ela não muda mais sozinha.
 * Escolher uma regra de volta recalcula a base a partir do principal.
 */
export function ajustar(f: FiltrosDoDashboard, parte: Partial<FiltrosDoDashboard>): FiltrosDoDashboard {
  const mexeuNaBase = parte.baseInicio !== undefined || parte.baseFim !== undefined;
  const novo: FiltrosDoDashboard = {
    ...f,
    ...parte,
    ...(mexeuNaBase && parte.comparacao === undefined ? { comparacao: "personalizado" as const } : {}),
  };
  // Principal incompleto (uma data apagada no meio da digitação): a base espera o principal.
  if (novo.comparacao === "personalizado" || !intervaloValido(novo.inicio, novo.fim)) return novo;
  const b = baseDe(novo.inicio, novo.fim, novo.comparacao);
  return { ...novo, baseInicio: b.inicio, baseFim: b.fim };
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const intervaloValido = (i: string | null, f: string | null): i is string =>
  i !== null && f !== null && ISO.test(i) && ISO.test(f) && i <= f;

/** Lê a URL. **Valor inválido cai no padrão**: um link velho ou editado à mão não derruba a tela. */
export function lerFiltros(params: URLSearchParams, hoje: Date): FiltrosDoDashboard {
  const padrao = periodoPadrao(hoje);
  const inicio = params.get("inicio");
  const fim = params.get("fim");
  const datasValidas = intervaloValido(inicio, fim);
  const principal = datasValidas ? { inicio, fim: fim! } : padrao;

  const pedida = params.get("comparacao");
  const baseInicio = params.get("baseInicio");
  const baseFim = params.get("baseFim");
  // Base personalizada sem datas válidas não tem o que apurar: volta para o período anterior.
  const comparacao: Comparacao =
    pedida === "personalizado" && intervaloValido(baseInicio, baseFim)
      ? "personalizado"
      : pedida === "ano-anterior"
        ? "ano-anterior"
        : "anterior";

  const base =
    comparacao === "personalizado"
      ? { inicio: baseInicio!, fim: baseFim! }
      : baseDe(principal.inicio, principal.fim, comparacao);

  return {
    filiais: (params.get("filiais") ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    inicio: principal.inicio,
    fim: principal.fim,
    regime: params.get("regime") === "caixa" ? "caixa" : "competencia",
    comparacao,
    baseInicio: base.inicio,
    baseFim: base.fim,
    ocultarBaixas: params.get("baixas") !== "0",
  };
}

export function paraQuery(f: FiltrosDoDashboard): string {
  const p = new URLSearchParams();
  if (f.filiais.length > 0) p.set("filiais", f.filiais.join(","));
  p.set("inicio", f.inicio);
  p.set("fim", f.fim);
  p.set("regime", f.regime);
  p.set("comparacao", f.comparacao);
  // Só a base personalizada vai para a URL: a de uma regra se recalcula do principal.
  if (f.comparacao === "personalizado") {
    p.set("baseInicio", f.baseInicio);
    p.set("baseFim", f.baseFim);
  }
  if (!f.ocultarBaixas) p.set("baixas", "0");
  return p.toString();
}

/**
 * O corpo que a API espera. A base vai SEMPRE explícita: a API apura exatamente o intervalo
 * que a barra mostra, e não um recálculo dela.
 */
export function paraApi(f: FiltrosDoDashboard) {
  return {
    filiais: f.filiais,
    dataInicio: f.inicio,
    dataFim: f.fim,
    regime: f.regime,
    comparacao: f.comparacao,
    baseInicio: f.baseInicio,
    baseFim: f.baseFim,
    ocultarBaixas: f.ocultarBaixas,
  };
}
