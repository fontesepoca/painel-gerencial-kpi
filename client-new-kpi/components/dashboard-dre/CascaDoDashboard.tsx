"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { BarraDeFiltros } from "./BarraDeFiltros";
import { cn } from "@/lib/cn";
import { useFiltrosDoDashboard } from "@/hooks/useFiltrosDoDashboard";
import { useCronometro, usePainel } from "@/hooks/useDashboardDre";
import { decorrido, formatarDuracaoCurta } from "@/lib/dashboardDre/cronometro";

const TELAS = [
  { href: "/dashboard-dre/executiva", nome: "Visão Executiva" },
  { href: "/dashboard-dre/centros", nome: "Centros de Custo" },
  { href: "/dashboard-dre/investigacao", nome: "Investigação" },
] as const;

export function CascaDoDashboard({ children }: { children: ReactNode }) {
  // `useSearchParams` exige Suspense no App Router.
  return (
    <Suspense fallback={null}>
      <Interna>{children}</Interna>
    </Suspense>
  );
}

function Interna({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { filtros, pronto, query } = useFiltrosDoDashboard();
  const atual = TELAS.find((t) => pathname.startsWith(t.href));
  // A apuração mora AQUI, na moldura, e não em cada tela: a moldura não desmonta ao trocar de
  // aba, então a requisição em andamento continua a mesma (08/12/2026 — antes, cada aba pedia a
  // sua, e trocar de aba no meio da apuração começava outra do zero).
  const painel = usePainel(filtros, pronto);

  return (
    <AppShell trilha={["Época Analytics", "Dashboard DRE", atual?.nome ?? "Visão Executiva"]}>
      {/* A mesma moldura do DRE Gerencial: largura máxima, cartão dos filtros com sombra. */}
      <div className="mx-auto flex w-full max-w-[110rem] flex-col gap-3">
        <div className="nao-imprime rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] p-4 shadow-[var(--shadow-card)]">
          <BarraDeFiltros />
        </div>

        {/* As três telas são irmãs: a troca leva a URL inteira, e com ela os filtros. */}
        <nav
          aria-label="Telas do dashboard"
          // Sem `overflow`: a aba ativa desce 1px (`-mb-px`) para cobrir a linha de baixo, e
          // qualquer overflow transforma esse pixel numa barra de rolagem vertical.
          className="nao-imprime flex flex-wrap items-center gap-1 border-b border-[var(--border)]"
        >
          {TELAS.map((t) => (
            <Link
              key={t.href}
              href={query ? `${t.href}?${query}` : t.href}
              aria-current={pathname.startsWith(t.href) ? "page" : undefined}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-[length:var(--fs-base)] whitespace-nowrap transition-colors duration-[var(--dur-fast)]",
                pathname.startsWith(t.href)
                  ? "border-[var(--primary)] font-medium text-[var(--text-primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]",
              )}
            >
              {t.nome}
            </Link>
          ))}
          {pronto && <SituacaoDaApuracao apurando={painel.isFetching} ok={painel.isSuccess} />}
        </nav>

        {children}
      </div>
    </AppShell>
  );
}

/**
 * À direita das abas, o estado da apuração que serve às TRÊS telas: correndo (com o relógio, que
 * continua contando em qualquer aba) ou pronta (com quanto levou e a que horas terminou). O tempo
 * fica guardado: é a mesma apuração para as três, então é o mesmo tempo nas três.
 */
function SituacaoDaApuracao({ apurando, ok }: { apurando: boolean; ok: boolean }) {
  const { filtros } = useFiltrosDoDashboard();
  const cronometro = useCronometro(filtros);
  const [agora, setAgora] = useState(() => Date.now());

  useEffect(() => {
    if (!apurando) return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [apurando]);

  if (cronometro === null) return null;

  if (apurando) {
    return (
      <span
        role="status"
        className="ml-auto flex items-center gap-2 px-3 py-2 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]"
      >
        <span aria-hidden className="pulsa size-2 rounded-full bg-[var(--primary)]" />
        Apurando as três telas ·{" "}
        <span className="tabular text-[var(--text-primary)]">
          {formatarDuracaoCurta(decorrido(cronometro, Math.max(agora, cronometro.inicio)))}
        </span>
      </span>
    );
  }

  if (!ok || cronometro.fim === null) return null;

  const hora = new Date(cronometro.fim).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return (
    <span
      className="ml-auto px-3 py-2 text-[length:var(--fs-apoio)] text-[var(--text-muted)]"
      title="A mesma apuração alimenta a Visão Executiva, os Centros de Custo e a Investigação."
    >
      Apurado em <span className="tabular text-[var(--text-secondary)]">{formatarDuracaoCurta(decorrido(cronometro))}</span>{" "}
      · às {hora}
    </span>
  );
}
