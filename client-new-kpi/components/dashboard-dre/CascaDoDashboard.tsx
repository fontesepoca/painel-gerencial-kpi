"use client";

import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { BarraDeFiltros } from "./BarraDeFiltros";
import { cn } from "@/lib/cn";
import { useFiltrosDoDashboard } from "@/hooks/useFiltrosDoDashboard";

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
  const { query } = useFiltrosDoDashboard();
  const atual = TELAS.find((t) => pathname.startsWith(t.href));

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
          className="nao-imprime flex flex-wrap gap-1 border-b border-[var(--border)]"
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
        </nav>

        {children}
      </div>
    </AppShell>
  );
}
