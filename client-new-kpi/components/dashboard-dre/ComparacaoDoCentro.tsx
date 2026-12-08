"use client";

import { useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { useSessao } from "@/hooks/useSessao";
import { pedirDetalhe } from "@/hooks/useDreGerencial";
import { semBaixasEstornadas } from "@/lib/baixasEstornadas";
import { filtroDoDetalhe } from "@/lib/dashboardDre/filtroDoDetalhe";
import {
  compararCentro,
  type ItemComparado,
  type Situacao,
} from "@/lib/dashboardDre/compararCentro";
import { corDoSentido, sentido } from "@/lib/dashboardDre/sentido";
import { formatarMoeda } from "@/lib/dashboardDre/formatar";
import type { FiltrosDoDashboard } from "@/lib/dashboardDre/filtros";
import type { DetalheDisponivel } from "@/types/dre-gerencial";

/**
 * O que mudou dentro de um centro de custo entre o principal e a base (08/12/2026).
 *
 * Uma implementação para as duas telas que a mostram — o modal "O que mudou" dos Centros
 * (`ModalDoCentro`) e a tela própria do centro (`centros/[centro]`) —, para não divergirem na
 * primeira correção. Pede os lançamentos do centro nos DOIS períodos — o
 * mesmo detalhamento do duplo clique no DRE, trocando só as datas. Pede ao abrir, não antes:
 * são duas consultas por centro, e a tabela tem dezenas. Fica em cache: fechar e abrir de novo
 * não pede outra vez.
 *
 * A chave NÃO começa por "dashboard-dre": o botão Apurar mostra "Apurando" enquanto houver
 * consulta com esse prefixo, e abrir um centro não é apurar.
 */
const FRESCO_POR = 10 * 60 * 1000;

/** Despesa: aparecer ou subir é desfavorável; sair ou cair, favorável. */
const COR: Record<Situacao, string> = {
  nova: corDoSentido[sentido(1, false)],
  subiu: corDoSentido[sentido(1, false)],
  saiu: corDoSentido[sentido(-1, false)],
  caiu: corDoSentido[sentido(-1, false)],
  estavel: corDoSentido.neutro,
};

const ROTULO: Record<Situacao, string> = {
  nova: "Nova",
  saiu: "Saiu",
  subiu: "Subiu",
  caiu: "Caiu",
  estavel: "Sem mudança",
};

/** O resumo no plural, como se lê: "3 contas novas", "1 saiu". */
const RESUMO: Record<Situacao, (n: number) => string> = {
  nova: (n) => `${n} ${n === 1 ? "conta nova" : "contas novas"}`,
  saiu: (n) => `${n} ${n === 1 ? "saiu" : "saíram"}`,
  subiu: (n) => `${n} ${n === 1 ? "subiu" : "subiram"}`,
  caiu: (n) => `${n} ${n === 1 ? "caiu" : "caíram"}`,
  estavel: (n) => `${n} sem mudança`,
};

const SUBCENTROS_VISIVEIS = 12;

const ORDEM_DO_RESUMO: Situacao[] = [
  "nova",
  "saiu",
  "subiu",
  "caiu",
  "estavel",
];

export function ComparacaoDoCentro({
  filtros,
  chave,
  detalhe,
}: {
  filtros: FiltrosDoDashboard;
  chave: string;
  detalhe: DetalheDisponivel;
}) {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id;
  const [verEstaveis, setVerEstaveis] = useState(false);
  const [todosSubcentros, setTodosSubcentros] = useState(false);

  const [principal, base] = useQueries({
    queries: (["principal", "base"] as const).map((periodo) => ({
      queryKey: [
        "comparacao-do-centro",
        baseId ?? null,
        filtros,
        chave,
        periodo,
      ] as const,
      queryFn: () =>
        pedirDetalhe(
          {
            ...filtroDoDetalhe(filtros, periodo),
            tipo: "lancamentos" as const,
            bloco: detalhe.bloco ?? null,
            chave: detalhe.chave ?? null,
            sobra: detalhe.sobra ?? null,
          },
          baseId,
        ),
      enabled: baseId !== undefined,
      staleTime: FRESCO_POR,
    })),
  });

  // Sem useMemo: o React Compiler memoiza pelas dependências que ele mesmo infere.
  // Resposta sem lista é "nenhum lançamento", não "ainda carregando".
  const lancPrincipal = principal?.data
    ? (principal.data.lancamentos ?? [])
    : null;
  const lancBase = base?.data ? (base.data.lancamentos ?? []) : null;
  const comparacao =
    lancPrincipal && lancBase
      ? compararCentro(
          semBaixasEstornadas(lancPrincipal, filtros.ocultarBaixas).visiveis,
          semBaixasEstornadas(lancBase, filtros.ocultarBaixas).visiveis,
          // A tela é de GASTO: o vPago da despesa vem negativo, e aqui ele vira módulo.
          { comoGasto: true },
        )
      : null;

  const erro = principal?.error ?? base?.error ?? null;
  if (erro) {
    return (
      <p
        role="alert"
        className="text-[length:var(--fs-apoio)] text-[var(--negative)]"
      >
        Não foi possível carregar os lançamentos do centro: {erro.message}
      </p>
    );
  }

  if (!comparacao) {
    return (
      <div
        role="status"
        className="flex items-center gap-3 text-[length:var(--fs-apoio)] text-[var(--text-muted)]"
      >
        <span className="flex gap-1.5" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="pulsa size-1.5 rounded-full bg-[var(--primary)]"
              style={{ animationDelay: `${i * 0.16}s` }}
            />
          ))}
        </span>
        Buscando os lançamentos do principal e da base…
      </div>
    );
  }

  const { itens, subcentros, resumo } = comparacao;
  const mudaram = itens.filter((i) => i.situacao !== "estavel");
  const estaveis = itens.length - mudaram.length;
  const visiveis = verEstaveis ? itens : mudaram;
  const variosSubcentros = subcentros.length > 1;
  // Com dados reais um centro tem dezenas de subcentros (as placas da frota): a grade mostra
  // os que mudaram, os maiores primeiro, até SUBCENTROS_VISIVEIS.
  const subMudaram = subcentros.filter((s) => s.situacao !== "estavel");
  const subVisiveis = todosSubcentros
    ? subMudaram
    : subMudaram.slice(0, SUBCENTROS_VISIVEIS);
  const subEscondidos = subMudaram.length - subVisiveis.length;

  if (itens.length === 0) {
    return (
      <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
        Nenhum lançamento neste centro nos dois períodos.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* O balanço do centro: o mesmo número da linha da tabela de Centros, agora ao centavo —
          é com ele que se confere que nada da lista ficou de fora. */}
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-px overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--border)]">
        <Numero
          rotulo={`Principal · ${periodoCurto(filtros.inicio, filtros.fim)}`}
          valor={formatarMoeda(comparacao.totalAtual)}
        />
        <Numero
          rotulo={`Base · ${periodoCurto(filtros.baseInicio, filtros.baseFim)}`}
          valor={formatarMoeda(comparacao.totalBase)}
          apagado
        />
        <Numero
          rotulo="Diferença"
          valor={`${sinal(comparacao.totalAtual - comparacao.totalBase)}${formatarMoeda(comparacao.totalAtual - comparacao.totalBase)}${porcento(comparacao.totalAtual, comparacao.totalBase)}`}
          cor={
            corDoSentido[
              sentido(comparacao.totalAtual - comparacao.totalBase, false)
            ]
          }
        />
      </dl>

      {/* O resumo primeiro: quem abriu quer saber "o que mudou" antes de ler a lista. */}
      <div className="flex flex-wrap items-center gap-2">
        {ORDEM_DO_RESUMO.filter((s) => resumo[s] > 0).map((s) => (
          <span
            key={s}
            className="rounded-full border border-current/30 bg-current/5 px-2.5 py-0.5 text-[length:var(--fs-apoio)] font-medium"
            style={{ color: COR[s] }}
          >
            {RESUMO[s](resumo[s])}
          </span>
        ))}
        <span
          className="ml-auto text-[length:var(--fs-apoio)] text-[var(--text-muted)]"
          title="Uma conta renumerada que manteve o nome é tratada como a mesma conta."
        >
          Contas casadas pelo nome
        </span>
      </div>

      {variosSubcentros && subMudaram.length > 0 && (
        <div>
          <h3 className="mb-1.5 text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase">
            Subcentros que mudaram
            <span className="ml-2 tracking-normal normal-case">
              {subMudaram.length} de {subcentros.length}
            </span>
          </h3>
          <ul className="grid gap-1.5 [grid-template-columns:repeat(auto-fill,minmax(15rem,1fr))]">
            {subVisiveis.map((s) => (
              <li
                key={s.nome}
                className="flex items-baseline justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5"
              >
                <span className="flex min-w-0 items-baseline gap-2">
                  <Marca situacao={s.situacao} />
                  <span className="truncate" title={s.nome}>
                    {s.nome}
                  </span>
                </span>
                <span
                  className="tabular shrink-0 font-[family-name:var(--font-data)] text-[length:var(--fs-apoio)]"
                  style={{ color: COR[s.situacao] }}
                >
                  {sinal(s.delta)}
                  {formatarMoeda(s.delta)}
                </span>
              </li>
            ))}
          </ul>
          {(subEscondidos > 0 || todosSubcentros) && (
            <button
              type="button"
              onClick={() => setTodosSubcentros((v) => !v)}
              className="mt-1.5 rounded-[var(--radius-md)] px-2 py-1 text-[length:var(--fs-apoio)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
            >
              {todosSubcentros
                ? "Mostrar só os maiores"
                : `Mostrar mais ${subEscondidos} ${subEscondidos === 1 ? "subcentro" : "subcentros"}`}
            </button>
          )}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[length:var(--fs-apoio)]">
          <thead>
            <tr className="text-[length:var(--fs-rotulo)] text-[var(--text-muted)] uppercase">
              <th className="px-2 py-1.5 text-left">Situação</th>
              <th className="px-2 py-1.5 text-left">Conta</th>
              {variosSubcentros && (
                <th className="px-2 py-1.5 text-left">Subcentro</th>
              )}
              <th className="px-2 py-1.5 text-right">Principal</th>
              <th className="px-2 py-1.5 text-right">Base</th>
              <th className="px-2 py-1.5 text-right">Diferença</th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((i) => (
              <LinhaDaConta
                key={`${i.centro}|${i.conta}`}
                item={i}
                comSubcentro={variosSubcentros}
              />
            ))}
            {mudaram.length === 0 && !verEstaveis && (
              <tr>
                <td
                  colSpan={variosSubcentros ? 6 : 5}
                  className="px-2 py-3 text-center text-[var(--text-muted)]"
                >
                  Todas as contas têm o mesmo valor nos dois períodos.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {estaveis > 0 && (
        <button
          type="button"
          onClick={() => setVerEstaveis((v) => !v)}
          className="self-start rounded-[var(--radius-md)] px-2 py-1 text-[length:var(--fs-apoio)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
        >
          {verEstaveis
            ? "Esconder as contas sem mudança"
            : `Mostrar ${estaveis} ${estaveis === 1 ? "conta sem mudança" : "contas sem mudança"}`}
        </button>
      )}
    </div>
  );
}

function LinhaDaConta({
  item: i,
  comSubcentro,
}: {
  item: ItemComparado;
  comSubcentro: boolean;
}) {
  const renumerada = i.codigos.length > 1;
  // Muitas contas já trazem o código no nome ("Frete F28 [3000106]"): repetir é ruído.
  const codigos = renumerada
    ? i.codigos
    : i.codigos.filter((c) => !i.conta.includes(c));
  return (
    <tr className="border-t border-[var(--border)]">
      <td className="px-2 py-1">
        <span
          className="inline-flex items-center gap-1.5 whitespace-nowrap"
          style={{ color: COR[i.situacao] }}
        >
          <Marca situacao={i.situacao} />
          {ROTULO[i.situacao]}
        </span>
      </td>
      <td className="px-2 py-1">
        <span className="text-[var(--text-primary)]">{i.conta}</span>
        {codigos.length > 0 && (
          <span
            className="ml-2 font-[family-name:var(--font-data)] text-[var(--text-muted)]"
            title={
              renumerada
                ? "A conta tem códigos diferentes nos dois períodos — casada pelo nome."
                : undefined
            }
          >
            {codigos.join(" · ")}
            {renumerada && " (renumerada)"}
          </span>
        )}
      </td>
      {comSubcentro && (
        <td className="px-2 py-1 text-[var(--text-secondary)]">{i.centro}</td>
      )}
      <td className="tabular px-2 py-1 text-right font-[family-name:var(--font-data)]">
        {i.atual === 0 ? "—" : formatarMoeda(i.atual)}
      </td>
      <td className="tabular px-2 py-1 text-right font-[family-name:var(--font-data)] text-[var(--text-secondary)]">
        {i.base === 0 ? "—" : formatarMoeda(i.base)}
      </td>
      <td
        className="tabular px-2 py-1 text-right font-[family-name:var(--font-data)]"
        style={{ color: COR[i.situacao] }}
      >
        {i.delta === 0 ? "—" : `${sinal(i.delta)}${formatarMoeda(i.delta)}`}
      </td>
    </tr>
  );
}

/** A forma também diz a situação, não só a cor: + nova, − saiu, ▲ subiu, ▼ caiu, = sem mudança. */
function Marca({ situacao }: { situacao: Situacao }) {
  const simbolo = { nova: "+", saiu: "−", subiu: "▲", caiu: "▼", estavel: "=" }[
    situacao
  ];
  return (
    <span
      aria-hidden
      className="inline-block w-3 text-center font-[family-name:var(--font-data)] text-[0.7rem]"
      style={{ color: COR[situacao] }}
    >
      {simbolo}
    </span>
  );
}

const sinal = (v: number) => (v > 0 ? "+" : "");

/** " (−5,9%)" — vazio quando a base é zero: não há percentual de nada. */
function porcento(atual: number, base: number): string {
  if (base === 0) return "";
  const p = ((atual - base) / Math.abs(base)) * 100;
  return ` (${p > 0 ? "+" : ""}${p.toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%)`;
}

function Numero({
  rotulo,
  valor,
  cor,
  apagado,
}: {
  rotulo: string;
  valor: string;
  cor?: string;
  apagado?: boolean;
}) {
  return (
    <div className="bg-[var(--surface-1)] px-4 py-3">
      <dt className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.08em] text-[var(--text-muted)] uppercase">
        {rotulo}
      </dt>
      <dd
        className="tabular mt-1 font-[family-name:var(--font-data)] text-[length:var(--fs-base)] font-semibold"
        style={{
          color:
            cor ?? (apagado ? "var(--text-secondary)" : "var(--text-primary)"),
        }}
      >
        {valor}
      </dd>
    </div>
  );
}

/** "01/08–31/08/26": o suficiente para saber qual lado é qual. */
function periodoCurto(inicio: string, fim: string): string {
  const d = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
  return `${d(inicio)}–${d(fim)}/${fim.slice(2, 4)}`;
}
