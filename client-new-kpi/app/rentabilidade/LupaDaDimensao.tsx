"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useBuscaRentabilidade } from "@/hooks/useRentabilidade";
import { cn } from "@/lib/cn";

/**
 * A lupa de uma dimensão: procura por código ou por pedaço do nome e acrescenta o código
 * escolhido ao filtro. Só é oferecida às dimensões com `temLupa` no catálogo — as outras dão 404
 * na API. A busca já vem restrita pelos acessos 10, 21 e 22.
 *
 * Popover, não `<dialog>`: é um auxílio do campo, e o filtro ao lado continua visível. `Esc` e
 * clique fora fecham.
 */
export function LupaDaDimensao({
  chave,
  rotulo,
  onEscolher,
}: {
  chave: string;
  rotulo: string;
  onEscolher: (codigo: string) => void;
}) {
  const [aberta, setAberta] = useState(false);
  const [texto, setTexto] = useState("");
  const [termo, setTermo] = useState("");
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const idLista = useId();

  // Debounce: a consulta sai 300 ms depois da última tecla.
  useEffect(() => {
    const t = setTimeout(() => setTermo(texto), 300);
    return () => clearTimeout(t);
  }, [texto]);

  // Clique fora fecha. (O foco que sai por Tab é o `onBlur` da caixa, abaixo.)
  useEffect(() => {
    if (!aberta) return;
    const aoClicar = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberta(false);
    };
    document.addEventListener("mousedown", aoClicar);
    return () => document.removeEventListener("mousedown", aoClicar);
  }, [aberta]);

  const busca = useBuscaRentabilidade(aberta ? chave : null, termo);
  const q = termo.trim();
  const curto = !(q.length >= 2 || /^\d+$/.test(q));

  return (
    <div
      ref={caixa}
      className="relative shrink-0"
      // `Esc` fecha e DEVOLVE o foco ao botão da lupa: o campo de busca desmonta, e sem isso o
      // foco cairia no <body> e quem navega pelo teclado recomeçaria do topo da página.
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !aberta) return;
        e.stopPropagation();
        setAberta(false);
        botao.current?.focus();
      }}
      // O foco saiu da lupa por Tab (focusout): fecha. `relatedTarget` é quem recebe o foco; dentro
      // da caixa (o botão, um item da lista) não fecha.
      onBlur={(e) => {
        if (aberta && !e.currentTarget.contains(e.relatedTarget as Node | null)) setAberta(false);
      }}
    >
      <button
        ref={botao}
        type="button"
        // No Safari um clique não dá foco ao botão, e o `onBlur` acima veria `relatedTarget` nulo
        // e fecharia antes do clique; sem o foco sair do campo, o clique só alterna.
        onMouseDown={(e) => aberta && e.preventDefault()}
        onClick={() => setAberta((a) => !a)}
        aria-expanded={aberta}
        aria-label={`Procurar ${rotulo}`}
        title={`Procurar ${rotulo}`}
        className={cn(
          "grid size-8 place-items-center rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
          aberta && "border-[var(--primary)] text-[var(--text-primary)]",
        )}
      >
        <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
          <circle cx="7" cy="7" r="4.5" />
          <path d="m10.5 10.5 3.5 3.5" />
        </svg>
      </button>

      {aberta && (
        // `tabIndex={-1}`: clicar no que não é campo nem item (o rodapé, "Nada encontrado",
        // "Procurando…") dá o foco à própria lista, e não ao <body>. Sem isso o `onBlur` acima
        // via `relatedTarget` nulo e fechava a lista no meio do uso. Fora da ordem do Tab, então
        // sair por Tab continua fechando.
        <div
          tabIndex={-1}
          className="absolute top-full right-0 z-30 mt-1 w-[min(24rem,90vw)] rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-2 shadow-[var(--shadow-float)] focus:outline-none"
        >
          <input
            autoFocus
            type="search"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Código ou parte do nome"
            aria-label={`Procurar ${rotulo} por código ou nome`}
            aria-controls={idLista}
            className="h-[var(--altura-controle)] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-1)] px-3 text-[length:var(--fs-base)] text-[var(--text-primary)] focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary-ring)] focus:outline-none"
          />
          <ul id={idLista} className="mt-2 max-h-72 overflow-y-auto" aria-live="polite">
            {curto ? (
              <li className="px-2 py-2 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                Digite o código ou ao menos duas letras do nome.
              </li>
            ) : busca.isPending ? (
              <li className="px-2 py-2 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">Procurando…</li>
            ) : busca.isError ? (
              <li className="px-2 py-2 text-[length:var(--fs-apoio)] text-[var(--negative)]">
                {busca.error instanceof Error ? busca.error.message : "Não foi possível procurar."}
              </li>
            ) : (busca.data ?? []).length === 0 ? (
              <li className="px-2 py-2 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">Nada encontrado.</li>
            ) : (
              (busca.data ?? []).map((item) => (
                <li key={item.codigo}>
                  <button
                    type="button"
                    // O foco fica no campo de busca: dá para escolher vários e seguir digitando, e
                    // o `onBlur` da caixa não fecha a lista no meio do clique (Safari).
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onEscolher(item.codigo)}
                    className="flex w-full items-baseline gap-3 rounded-[var(--radius-sm)] px-2 py-[var(--celula-y)] text-left hover:bg-[var(--surface-3)] focus-visible:bg-[var(--surface-3)] focus-visible:outline-none"
                  >
                    <span className="tabular w-16 shrink-0 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                      {item.codigo}
                    </span>
                    <span className="truncate text-[length:var(--fs-base)] text-[var(--text-primary)]">{item.nome}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
          <p className="mt-1 border-t border-[var(--border)] px-2 pt-2 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
            Clicar acrescenta o código ao filtro; a lista continua aberta para escolher mais.
          </p>
        </div>
      )}
    </div>
  );
}
