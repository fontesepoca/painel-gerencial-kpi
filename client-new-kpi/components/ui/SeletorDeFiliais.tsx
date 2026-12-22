"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { resumoDasFiliais, tituloDasFiliais, type FilialDoSeletor } from "@/lib/seletorDeFiliais";

/**
 * O campo do seletor, como era na DRE. Constante própria do componente: as duas telas o usam com
 * a mesma cara, e a DRE não pode mudar de aparência por causa da Rentabilidade.
 */
const CAMPO =
  "h-[var(--altura-controle)] w-full min-w-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] " +
  "bg-[var(--surface-2)] px-3 text-[length:var(--fs-base)] text-[var(--text-primary)] " +
  "focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]";

/**
 * Seta dos campos que abrem lista.
 *
 * Cada navegador desenha a seta nativa do `<select>` de um jeito, e o `▾` que o campo de filial
 * usava antes vinha da fonte de texto: dois campos que fazem a mesma coisa não pareciam a mesma
 * família. Por isso uma seta só, desenhada, que os `<select>` ao lado repetem.
 */
export function Seta({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 12 12"
      className={cn(
        "size-3 shrink-0 text-[var(--text-muted)] transition-transform duration-[var(--dur-fast)] motion-reduce:transition-none",
        className,
      )}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2.5 4.5 6 8l3.5-3.5" />
    </svg>
  );
}

/**
 * Multisseleção de filiais, num botão que abre a lista — com "Todas" e "Nenhuma" dentro. Nasceu
 * na DRE (no Winthor essa escolha acontecia numa tela separada, antes de abrir a rotina) e é o
 * mesmo na Rentabilidade, a pedido do Gabriel em 22/12/2026: "um select semelhante ao DRE".
 *
 * <b>A lista já vem recortada pelo que a pessoa logada pode apurar</b> — o cruzamento com o
 * `PCLIB` acontece antes (no `useFiliais` da DRE, no `/opcoes` da Rentabilidade). Aqui não há
 * filtro nenhum: o que chega é o que se mostra.
 *
 * <b>Sem agrupamento por empresa.</b> Os cabeçalhos `EPC`, `FUT` e companhia faziam sentido
 * quando a lista era o cadastro inteiro e passava de vinte linhas. Com o recorte do usuário
 * sobram poucas filiais, e cada título passou a ocupar mais altura que as opções que
 * separava — três deles encabeçavam uma filial só. Pedido pelo Gabriel em 16/09/2026 e
 * outra vez em 17/09, em duas frentes de trabalho que não se enxergavam.
 *
 * O texto do botão e o `title` são `resumoDasFiliais` e `tituloDasFiliais` (`lib/seletorDeFiliais`),
 * onde estão as razões de mostrar números e na ordem do cadastro.
 *
 * `Esc` fecha e devolve o foco ao botão: a lista desmonta, e o foco que estivesse numa caixa dela
 * cairia no `<body>`.
 */
export function SeletorDeFiliais({
  filiais,
  carregando,
  selecionadas,
  onMudar,
}: {
  filiais: readonly FilialDoSeletor[];
  carregando: boolean;
  selecionadas: string[];
  onMudar: (codigos: string[]) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setAberto(false);
      botao.current?.focus();
    };
    document.addEventListener("mousedown", fechar);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fechar);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  const alternar = (codigo: string) =>
    onMudar(selecionadas.includes(codigo) ? selecionadas.filter((c) => c !== codigo) : [...selecionadas, codigo]);

  return (
    <div ref={caixa} className="relative">
      <button
        ref={botao}
        type="button"
        onClick={() => setAberto((a) => !a)}
        disabled={carregando}
        aria-expanded={aberto}
        title={tituloDasFiliais(filiais, selecionadas)}
        className={cn(CAMPO, "flex items-center justify-between text-left")}
      >
        <span className={cn("truncate", selecionadas.length === 0 && "text-[var(--text-muted)]")}>
          {resumoDasFiliais(filiais, selecionadas, carregando)}
        </span>
        {/* A mesma seta do `<select>` de análise. Aqui ela gira, porque este campo abre e fecha
            e a nativa não tem esse estado para comunicar. */}
        <Seta className={cn("ml-2", aberto && "rotate-180")} />
      </button>

      {aberto && (
        <div className="absolute top-full left-0 z-20 mt-1 max-h-80 w-[min(22rem,90vw)] overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-2 shadow-[var(--shadow-float)]">
          <div className="mb-2 flex gap-2 border-b border-[var(--border)] pb-2">
            <AcaoRapida onClick={() => onMudar(filiais.map((f) => f.codFilial))}>Todas</AcaoRapida>
            <AcaoRapida onClick={() => onMudar([])}>Nenhuma</AcaoRapida>
          </div>

          {filiais.map((f) => (
            <label
              key={f.codFilial}
              title={f.detalhe}
              className="flex cursor-pointer items-center gap-3 rounded-[var(--radius-sm)] px-2 py-[var(--celula-y)] text-[length:var(--fs-base)] hover:bg-[var(--surface-3)]"
            >
              <input
                type="checkbox"
                checked={selecionadas.includes(f.codFilial)}
                onChange={() => alternar(f.codFilial)}
                className="size-4 accent-[var(--primary)]"
              />
              <span className="flex-1 truncate">{f.label}</span>
              <span className="tabular text-[length:var(--fs-apoio)] text-[var(--text-muted)]">{f.codFilial}</span>
            </label>
          ))}

          {/* Lista vazia com a sessão carregada significa PCLIB sem filial liberada. A tela
              precisa dizer isso, senão o campo parece quebrado. */}
          {!carregando && filiais.length === 0 && (
            <p className="px-2 py-3 text-[length:var(--fs-apoio)] leading-relaxed text-[var(--text-muted)]">
              Nenhuma filial liberada para o seu usuário no Winthor.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function AcaoRapida({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-[var(--radius-sm)] px-2 py-1.5 text-[length:var(--fs-apoio)] text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]"
    >
      {children}
    </button>
  );
}
