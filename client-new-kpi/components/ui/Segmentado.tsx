import { cn } from "@/lib/cn";

/**
 * O campo de poucas opções, todas à vista: o Regime do DRE (de onde ele saiu, em 22/12/2026) e o Modo
 * do simulador. Para duas ou três opções curtas; mais que isso é lista suspensa.
 */
export function Segmentado({
  rotulo,
  opcoes,
  valor,
  destaque = false,
  onMudar,
}: {
  /** O nome do grupo, para o leitor de tela: o mesmo do rótulo do campo. */
  rotulo: string;
  opcoes: readonly { valor: string; rotulo: string; dica?: string }[];
  valor: string;
  /** A opção escolhida em azul, e não em cinza: para a que muda a tela inteira (o Modo do simulador). */
  destaque?: boolean;
  onMudar: (valor: string) => void;
}) {
  return (
    <div
      role="group"
      aria-label={rotulo}
      className="flex h-[var(--altura-controle)] rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-1"
    >
      {opcoes.map((o) => (
        <button
          key={o.valor}
          type="button"
          aria-pressed={o.valor === valor}
          title={o.dica}
          onClick={() => onMudar(o.valor)}
          className={cn(
            "flex-1 rounded-[var(--radius-sm)] px-2 text-[length:var(--fs-base)] whitespace-nowrap transition-colors duration-[var(--dur-fast)]",
            "focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)] focus-visible:outline-none",
            o.valor === valor
              ? destaque
                ? "bg-[var(--primary-ring)] text-[var(--text-primary)] shadow-[inset_0_0_0_1px_var(--primary)]"
                : "bg-[var(--surface-hover)] text-[var(--text-primary)]"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
          )}
        >
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}
