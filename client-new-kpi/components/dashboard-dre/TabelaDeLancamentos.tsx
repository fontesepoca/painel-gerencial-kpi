"use client";

import { useMemo, useState } from "react";
import { desvioDoLancamento, mediaDaConta } from "@/lib/dashboardDre/desvios";
import { formatarMoeda } from "@/lib/dashboardDre/formatar";
import type { DetalheLancamento } from "@/types/dre-gerencial";

const dataBr = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—");

/**
 * Auditoria: os lançamentos da linha escolhida, com o desvio contra a média da conta no recorte,
 * busca por texto e o filtro "só desvios". Nada sai de soma nenhuma — só se destaca.
 */
export function TabelaDeLancamentos({ lancamentos }: { lancamentos: DetalheLancamento[] }) {
  const [busca, setBusca] = useState("");
  const [soDesvios, setSoDesvios] = useState(false);

  const linhas = useMemo(() => {
    const media = mediaDaConta(lancamentos.map((l) => l.vPago));
    const termo = busca.trim().toLowerCase();

    return lancamentos
      .map((l) => ({ l, desvio: desvioDoLancamento(l.vPago, media) }))
      .filter(
        ({ l, desvio }) =>
          (!soDesvios || desvio.relevante) &&
          (termo === "" ||
            [l.historico, l.fornecedor, l.numNota?.toString(), l.conta].some((t) =>
              t?.toLowerCase().includes(termo),
            )),
      )
      .sort((a, b) => Math.abs(b.l.vPago) - Math.abs(a.l.vPago))
      .slice(0, 500);
  }, [lancamentos, busca, soDesvios]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar em histórico, fornecedor, nota ou conta"
          className="h-[var(--altura-controle)] min-w-72 flex-1 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-1)] px-3 text-[length:var(--fs-base)]"
        />
        <label className="flex items-center gap-2 text-[length:var(--fs-base)] text-[var(--text-secondary)]">
          <input type="checkbox" checked={soDesvios} onChange={(e) => setSoDesvios(e.target.checked)} />
          Só desvios
        </label>
        <span className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
          {linhas.length} de {lancamentos.length} lançamentos (500 maiores)
        </span>
      </div>

      <div className="max-h-[32rem] overflow-auto rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)]">
        <table className="w-full border-collapse text-[length:var(--fs-base)]">
          <thead className="sticky top-0 bg-[var(--surface-1)] text-[length:var(--fs-rotulo)] text-[var(--text-muted)] uppercase">
            <tr>
              <th className="px-3 py-2 text-left">Data</th>
              <th className="px-3 py-2 text-left">Conta</th>
              <th className="px-3 py-2 text-left">Histórico</th>
              <th className="px-3 py-2 text-left">Fornecedor</th>
              <th className="px-3 py-2 text-left">Centro</th>
              <th className="px-3 py-2 text-right">Valor</th>
              <th className="px-3 py-2 text-right">× média</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map(({ l, desvio }) => (
              <tr key={l.recNum} className={desvio.relevante ? "bg-[var(--warning-glow)]" : undefined}>
                <td className="px-3 py-1 whitespace-nowrap">{dataBr(l.dtCompetencia ?? l.dtLanc)}</td>
                <td className="px-3 py-1">{l.conta ?? "—"}</td>
                <td className="max-w-80 truncate px-3 py-1" title={l.historico ?? undefined}>
                  {l.historico ?? "—"}
                </td>
                <td className="px-3 py-1">{l.fornecedor ?? "—"}</td>
                <td className="px-3 py-1">{l.descCcPrinc ?? "—"}</td>
                <td className="px-3 py-1 text-right font-[family-name:var(--font-data)]">
                  {formatarMoeda(l.vPago)}
                </td>
                <td
                  className="px-3 py-1 text-right font-[family-name:var(--font-data)]"
                  style={{ color: desvio.relevante ? "var(--warning)" : "var(--text-muted)" }}
                >
                  {desvio.vezes === null ? "—" : `${desvio.vezes.toLocaleString("pt-BR")}×`}
                  {desvio.relevante && <span className="sr-only"> (desvio relevante)</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
