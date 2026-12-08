"use client";

import { use } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useFiltrosDoDashboard } from "@/hooks/useFiltrosDoDashboard";
import { useCentros } from "@/hooks/useDashboardDre";
import { ComparacaoDoCentro } from "@/components/dashboard-dre/ComparacaoDoCentro";
import { chaveDoCaminho, lerFoco, paraFoco } from "@/lib/dashboardDre/foco";
import { paraBr } from "@/lib/periodos";

/**
 * A tela de um centro de custo (08/12/2026): o mesmo conteúdo do modal "O que mudou" dos Centros,
 * numa página com endereço próprio — para deixar aberta ao lado, mandar o link ou ler com a tela
 * toda.
 *
 * **O centro vem no path** (`/dashboard-dre/centros/<chave>`); os filtros e o `foco` vêm na query.
 * O foco traz o `detalhe` da linha (onde estão os lançamentos do centro), e com ele a tela pede
 * só os dois detalhamentos — segundos —, sem apurar o DRE. Por isso ela carrega ao abrir: quem
 * chega aqui pediu este centro, e o custo não é o de uma apuração.
 *
 * Sem foco na URL (link digitado, ou de outro centro), o detalhe sai da apuração dos Centros, se
 * já houver uma nesta aba. Sem nenhum dos dois, a tela diz como chegar.
 *
 * Mora dentro da moldura do dashboard: a barra de filtros vale aqui, e o Apurar mantém o foco na
 * URL (`manterFoco`), então trocar o período reapresenta o MESMO centro no período novo.
 */
export default function CentroDeCustoPage({
  params,
}: {
  params: Promise<{ centro: string }>;
}) {
  const { centro } = use(params);
  const chave = chaveDoCaminho(centro);

  const { filtros, pronto, query } = useFiltrosDoDashboard();
  const foco = lerFoco(useSearchParams().get("foco"));
  const doFoco = foco?.chave === chave ? foco : null;

  // Só serve de reserva: sem foco, procura o centro na apuração dos Centros desta aba.
  const { data: centros } = useCentros(filtros, pronto && doFoco === null);
  const daApuracao = centros?.centros.find((c) => c.chaveOrdem === chave);

  const descricao = doFoco?.descricao ?? daApuracao?.descricao ?? chave;
  const detalhe = doFoco?.detalhe ?? daApuracao?.detalhe ?? null;

  const semFoco = new URLSearchParams(query);
  semFoco.delete("foco");
  const voltar = `/dashboard-dre/centros?${semFoco.toString()}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Link
            href={voltar}
            className="mb-3 inline-flex max-w-full items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-4 py-2 text-[length:var(--fs-base)] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-[1.25em] shrink-0"
            >
              <path d="M19 12H5" />
              <path d="m12 19-7-7 7-7" />
            </svg>
            <span className="shrink-0">Voltar</span>
            <span className="truncate text-[var(--text-muted)]">
              para Centros de Custo
            </span>
          </Link>
          <p className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.1em] text-[var(--text-muted)] uppercase">
            O que mudou no centro de custo
          </p>
          <h1 className="text-[length:var(--fs-titulo)] font-semibold text-[var(--text-primary)]">
            {descricao}
          </h1>
          <p className="mt-1 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
            {paraBr(filtros.inicio)} a {paraBr(filtros.fim)} contra{" "}
            {paraBr(filtros.baseInicio)} a {paraBr(filtros.baseFim)}
          </p>
        </div>

        {detalhe && (
          <Link
            href={`/dashboard-dre/investigacao?${semFoco.toString()}&${paraFoco({ chave, descricao, detalhe })}`}
            className="rounded-[var(--radius-md)] border border-[var(--border-strong)] px-4 py-2 text-[length:var(--fs-base)] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"
          >
            Ver os lançamentos na Investigação
          </Link>
        )}
      </div>

      <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-5 shadow-[var(--shadow-card)]">
        {filtros.filiais.length === 0 ? (
          <p className="py-8 text-center text-[length:var(--fs-base)] text-[var(--text-secondary)]">
            Escolha ao menos uma filial na barra acima e clique em Apurar.
          </p>
        ) : detalhe ? (
          <ComparacaoDoCentro
            filtros={filtros}
            chave={chave}
            detalhe={detalhe}
          />
        ) : (
          <div className="py-8 text-center">
            <p className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">
              Este endereço não diz onde estão os lançamentos de “{chave}”.
            </p>
            <p className="mx-auto mt-2 max-w-xl text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
              Abra o centro pela tabela de Centros de Custo — o olho no fim da
              linha, depois “Abrir em nova aba” — ou clique em Apurar: com a
              apuração pronta, esta tela encontra o centro sozinha.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
