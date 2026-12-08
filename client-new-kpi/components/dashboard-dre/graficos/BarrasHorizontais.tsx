import { formatarCompacto, formatarPercentual } from "@/lib/dashboardDre/formatar";

export interface ItemDeBarra {
  rotulo: string;
  valor: number;
  /** Fração 0–100 do total, escrita ao lado. */
  percentual?: number | null;
  chave?: string | null;
}

/**
 * Barras horizontais com o rótulo à esquerda — o formato que lê bem nomes longos de conta e
 * de centro. A maior barra ocupa a largura toda; as outras, a proporção dela.
 */
export function BarrasHorizontais({
  itens,
  cor = "var(--primary)",
  aoClicar,
}: {
  itens: ItemDeBarra[];
  cor?: string;
  aoClicar?: (chave: string) => void;
}) {
  const maior = Math.max(...itens.map((i) => Math.abs(i.valor)), 1);

  return (
    <ul className="flex flex-col gap-1.5">
      {itens.map((i, indice) => {
        const conteudo = (
          <>
            <span
              className="w-44 shrink-0 truncate text-left text-[length:var(--fs-apoio)] text-[var(--text-secondary)]"
              title={i.rotulo}
            >
              {i.rotulo}
            </span>
            <span className="relative h-4 flex-1 rounded-[var(--radius-sm)] bg-[var(--surface-2)]">
              <span
                className="absolute inset-y-0 left-0 rounded-[var(--radius-sm)]"
                style={{ width: `${(Math.abs(i.valor) / maior) * 100}%`, background: cor }}
              />
            </span>
            <span className="w-24 shrink-0 text-right font-[family-name:var(--font-data)] text-[length:var(--fs-apoio)] text-[var(--text-primary)]">
              {formatarCompacto(i.valor)}
            </span>
            {i.percentual !== undefined && (
              <span className="w-12 shrink-0 text-right text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                {formatarPercentual(i.percentual)}
              </span>
            )}
          </>
        );

        const chave = i.chave;
        return (
          // Índice na chave: dois fornecedores (ou centros) com o mesmo nome são itens distintos.
          <li key={`${indice}-${i.rotulo}`}>
            {aoClicar && chave ? (
              <button
                type="button"
                onClick={() => aoClicar(chave)}
                className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] hover:bg-[var(--surface-hover)]"
              >
                {conteudo}
              </button>
            ) : (
              <div className="flex w-full items-center gap-2">{conteudo}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
