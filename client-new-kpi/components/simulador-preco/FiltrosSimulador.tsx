"use client";

import { useId } from "react";
import { cn } from "@/lib/cn";
import { SelecaoDeFornecedores } from "@/components/dre-gerencial/SelecaoDeFornecedores";
import { regiaoNasOpcoes, regiaoParaPedido, rotuloDaRegiao, type RegiaoDoComprador } from "@/lib/filtroSimulador";
import type { FilialDoSimulador } from "@/hooks/useSimuladorPreco";
import type { Fornecedor } from "@/types/dre-gerencial";

/**
 * Os filtros do simulador: uma filial e fornecedores opcionais. O desenho é o dos filtros do
 * DRE (`FiltrosDre.tsx`): mesmo rótulo, mesmo campo, mesmo botão de executar.
 *
 * <b>A região, por padrão, é a do vínculo</b> (spec 2026-11-25-simulador-regiao-pelo-vinculo-
 * do-comprador): como na rotina em operação, ela sai do vínculo do comprador com a filial na
 * TAB_REG_PR_FILIAL. A lista só tem as filiais com vínculo, e cada uma mostra a sua região.
 *
 * <b>O seletor "Região" (30/11/2026, spec 2026-11-30-simulador-escolher-regiao)</b>: o comprador
 * pode trocar para outra região ativa do cadastro dele. Vem na do vínculo, volta a ela quando a
 * filial muda, e a escolha não é lembrada. Vale no próximo Consultar, como a filial.
 */

const ROTULO =
  "text-[length:var(--fs-rotulo)] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]";

const CAMPO =
  "h-[var(--altura-controle)] w-full min-w-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] " +
  "bg-[var(--surface-2)] px-3 text-[length:var(--fs-base)] text-[var(--text-primary)] " +
  "focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]";

export interface EstadoDosFiltros {
  codFilial: string;
  /** Vários desde 24/11/2026; vazio = todos. */
  fornecedores: Fornecedor[];
  /** A região escolhida (30/11/2026). Nula = a do vínculo da filial. */
  numRegiao: number | null;
}

/** Por que o Consultar está desligado — ou `null` se pode consultar. */
export function motivoParaNaoConsultar(f: EstadoDosFiltros): string | null {
  if (f.codFilial === "") return "Escolha uma filial.";
  return null;
}

export function FiltrosSimulador({
  filtros,
  onMudar,
  filiais,
  regioes,
  carregandoFiliais,
  consultando,
  onConsultar,
}: {
  filtros: EstadoDosFiltros;
  onMudar: (f: EstadoDosFiltros) => void;
  filiais: FilialDoSimulador[];
  /** As regiões que o comprador pode escolher na filial (`regioesDoComprador`): a do vínculo primeiro. */
  regioes: RegiaoDoComprador[];
  carregandoFiliais: boolean;
  consultando: boolean;
  onConsultar: () => void;
}) {
  const motivo = motivoParaNaoConsultar(filtros);
  const pode = motivo === null && !consultando;
  const vinculo = regioes.find((r) => r.vinculo)?.numRegiao ?? null;

  return (
    <form
      className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(11rem,1fr)_minmax(11rem,1fr)_minmax(14rem,1.4fr)_auto]"
      onSubmit={(e) => {
        // Enter num campo consulta, como o botão — sem recarregar a página.
        e.preventDefault();
        if (pode) onConsultar();
      }}
    >
      <Campo rotulo="Filial">
        {(id) => (
          <select
            id={id}
            value={filtros.codFilial}
            // Trocar de filial volta à região do vínculo dela: a escolha não é lembrada.
            onChange={(e) => onMudar({ ...filtros, codFilial: e.target.value, numRegiao: null })}
            disabled={carregandoFiliais}
            className={CAMPO}
          >
            <option value="">
              {carregandoFiliais
                ? "Carregando…"
                : filiais.length === 0
                  ? "Nenhuma filial com região vinculada"
                  : "Escolha a filial"}
            </option>
            {filiais.map((f) => (
              <option key={f.codFilial} value={f.codFilial}>
                {f.codFilial} — {f.label} · região {f.numRegiao}
              </option>
            ))}
          </select>
        )}
      </Campo>

      {/* A região (30/11/2026): as ativas do cadastro do comprador, com a do vínculo primeiro.
          Uma opção só (ou nenhuma filial): desabilitado. */}
      <Campo rotulo="Região">
        {(id) => (
          <select
            id={id}
            // Uma escolhida que saiu das opções (ficou inativa) aparece como a do vínculo — e é
            // ela que o Consultar envia (a página aplica o mesmo regiaoNasOpcoes).
            value={regiaoNasOpcoes(filtros.numRegiao, regioes) ?? vinculo ?? ""}
            onChange={(e) => onMudar({ ...filtros, numRegiao: regiaoParaPedido(Number(e.target.value), vinculo) })}
            disabled={regioes.length <= 1}
            title={regioes.length === 0 ? "Escolha a filial" : undefined}
            className={cn(CAMPO, "disabled:cursor-not-allowed disabled:opacity-70")}
          >
            {regioes.length === 0 && <option value="">Escolha a filial</option>}
            {regioes.map((r) => (
              <option key={r.numRegiao} value={r.numRegiao}>
                {rotuloDaRegiao(r)}
              </option>
            ))}
          </select>
        )}
      </Campo>

      {/* A busca do DRE, com VÁRIOS fornecedores (24/11/2026): código + Enter vira ficha, e o
          próximo código entra junto. Vazio é "todos". */}
      <Campo rotulo="Fornecedor" className="sm:col-span-2 lg:col-span-1">
        {() => (
          <SelecaoDeFornecedores
            tela="simulador"
            selecionados={filtros.fornecedores}
            onMudar={(lista) => onMudar({ ...filtros, fornecedores: lista })}
          />
        )}
      </Campo>

      <button
        type="submit"
        disabled={!pode}
        title={motivo ?? undefined}
        className={cn(
          "flex h-[var(--altura-controle)] items-center justify-center gap-1.5 rounded-[var(--radius-md)] px-6 text-[length:var(--fs-base)] font-medium whitespace-nowrap",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]",
          "transition-colors duration-[var(--dur-fast)] sm:col-span-2 lg:col-span-1",
          pode
            ? "bg-[var(--primary)] text-white hover:brightness-110"
            : "cursor-not-allowed bg-[var(--surface-3)] text-[var(--text-muted)]",
        )}
      >
        {!consultando && (
          <svg aria-hidden viewBox="0 0 12 12" className="size-3.5 shrink-0" fill="currentColor">
            <path d="M3 1.8v8.4a.6.6 0 0 0 .9.5l6.8-4.2a.6.6 0 0 0 0-1L3.9 1.3a.6.6 0 0 0-.9.5Z" />
          </svg>
        )}
        {consultando ? "Consultando" : "Consultar"}
      </button>
    </form>
  );
}

/** Rótulo + controle. O `id` liga o `<label>` ao campo, para o leitor de tela e o clique. */
function Campo({
  rotulo,
  className,
  children,
}: {
  rotulo: string;
  className?: string;
  children: (id: string) => React.ReactNode;
}) {
  const id = useId();
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <label htmlFor={id} className={ROTULO}>
        {rotulo}
      </label>
      {children(id)}
    </div>
  );
}
