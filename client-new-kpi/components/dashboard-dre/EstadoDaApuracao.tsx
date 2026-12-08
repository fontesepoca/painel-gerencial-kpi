"use client";

import type { ReactNode } from "react";
import { useFiltrosDoDashboard } from "@/hooks/useFiltrosDoDashboard";
import { useCronometro } from "@/hooks/useDashboardDre";
import { Apurando } from "@/components/ui/EstadosDaApuracao";
import { ComoApurar } from "./ComoApurar";

/**
 * Os quatro estados de toda tela do dashboard: sem filtro, apurando, com erro e pronta. Um só
 * lugar, para as três telas dizerem a mesma coisa do mesmo jeito — e com as MESMAS peças do DRE
 * Gerencial (08/12/2026): o quadro tracejado centralizado antes da apuração, e os pontos, o
 * cronômetro e o cometa enquanto ela roda.
 */
export function EstadoDaApuracao({
  pronto,
  carregando,
  erro,
  children,
}: {
  pronto: boolean;
  carregando: boolean;
  erro: Error | null;
  children: ReactNode;
}) {
  if (!pronto) return <ComoApurar />;
  if (erro) {
    return (
      <div
        role="alert"
        className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] px-6 py-10 text-center"
      >
        <p className="text-[length:var(--fs-base)] font-medium text-[var(--negative)]">
          Não foi possível apurar
        </p>
        <p className="mt-1 text-[length:var(--fs-base)] text-[var(--text-secondary)]">{erro.message}</p>
        <p className="mt-2 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
          Confira os filtros e clique em Apurar de novo.
        </p>
      </div>
    );
  }
  if (carregando) return <ApurandoDoPainel />;
  return <>{children}</>;
}

/** O "Apurando" com o relógio do pedido — trocar de aba e voltar não o zera. */
function ApurandoDoPainel() {
  const { filtros } = useFiltrosDoDashboard();
  const cronometro = useCronometro(filtros);
  return <Apurando desde={cronometro?.inicio} />;
}
