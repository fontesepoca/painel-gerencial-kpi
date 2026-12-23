"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { itensDoMenuDePeriodo, type ModoDoMenu } from "@/lib/menuDePeriodo";
import { paraBr, type AtalhoPeriodo } from "@/lib/periodos";

/**
 * Os dois botões de ícone do campo Período, nascidos na DRE e compartilhados com a
 * Rentabilidade (22/12/2026): o **modo**, à esquerda das datas, e os **atalhos**, à direita.
 * Cada tela diz quais modos e quais atalhos oferece; a aparência e o comportamento são os
 * mesmos.
 */

/**
 * Como as colunas são formadas, atrás de um botão de ícone à esquerda das datas.
 *
 * **Vizinho do relógio dos atalhos, não fundido com ele.** Os dois chegaram a virar um menu
 * só, por eu supor que não havia espaço para ambos — a medição que sustentava isso era do
 * campo *Tipo de Análise*, e não deste. O campo Período tem 27rem de mínimo e precisa de uns
 * 400px para dois botões de 40px, duas datas e a seta: os dois cabem, e são coisas
 * diferentes. Modo é estrutura da tabela; atalho é um intervalo pronto.
 *
 * Um modo que a tela ainda não tem (`pronto: false`) aparece desabilitado, com "— em breve"
 * (`itensDoMenuDePeriodo`).
 */
export function MenuDePeriodo<T extends string>({
  modos,
  modo,
  padrao,
  rotulo,
  onModo,
}: {
  modos: readonly ModoDoMenu<T>[];
  modo: T;
  /**
   * O modo atual é o padrão da tela? Fora dele o botão fica aceso. É o que impede a tabela de
   * mudar de significado sem nada visível dizendo por quê — e cabe sem crescer, porque é só
   * cor.
   */
  padrao: boolean;
  /** Como o botão se anuncia (e o `title`): o campo e o modo em que ele está. */
  rotulo: string;
  onModo: (modo: T) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node))
        setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fechar);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fechar);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  return (
    <div ref={caixa} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        aria-haspopup="menu"
        aria-label={rotulo}
        title={rotulo}
        className={cn(
          "grid aspect-square h-[var(--altura-controle)] place-items-center rounded-[var(--radius-md)] border",
          "transition-colors duration-[var(--dur-fast)]",
          padrao
            ? "border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            : "border-[var(--primary)] bg-[var(--primary-ring)] text-[var(--text-primary)]",
          aberto && "border-[var(--primary)]",
        )}
      >
        <IconeColunas />
      </button>

      {aberto && (
        <div
          role="menu"
          className="absolute top-full left-0 z-20 mt-1 w-[min(22rem,90vw)] rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-2 shadow-[var(--shadow-float)]"
        >
          {itensDoMenuDePeriodo(modos, modo).map((m) => (
            <button
              key={m.valor}
              type="button"
              role="menuitemradio"
              aria-checked={m.marcado}
              disabled={m.desabilitado}
              onClick={() => {
                onModo(m.valor);
                setAberto(false);
              }}
              className={cn(
                "flex w-full flex-col gap-0.5 rounded-[var(--radius-sm)] px-3 py-[var(--celula-y)] text-left",
                // O desabilitado fica à vista, apagado como os itens desabilitados do menu
                // Exportar: esconder o modo faria a pessoa procurar onde ele foi.
                m.marcado
                  ? "bg-[var(--surface-3)]"
                  : m.desabilitado
                    ? "cursor-not-allowed opacity-50"
                    : "hover:bg-[var(--surface-3)]",
              )}
            >
              <span className="text-[length:var(--fs-base)] text-[var(--text-primary)]">
                {m.rotulo}
              </span>
              <span className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                {m.explicacao}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Três colunas de alturas diferentes — o que este botão decide é como elas se formam. */
function IconeColunas() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      className="size-[1.25em] shrink-0"
    >
      <path d="M5 20V10" />
      <path d="M12 20V4" />
      <path d="M19 20v-7" />
    </svg>
  );
}

/**
 * Atalhos de período, atrás de um relógio ao lado das datas.
 *
 * Cada opção **mostra o intervalo que vai aplicar**. "Últimos 3 meses" pode significar
 * três meses completos ou os noventa dias anteriores, e nenhuma das duas leituras é
 * óbvia — exibir `01/05/2026 a 31/07/2026` encerra a dúvida sem precisar de legenda.
 *
 * A lista é calculada a cada abertura, não uma vez na montagem: uma tela deixada
 * aberta durante a virada da meia-noite ofereceria o "ontem" de ontem.
 */
export function AtalhosDePeriodo({
  atalhos,
  onEscolher,
  rotulo = "Atalhos de período",
}: {
  /** Os atalhos da tela, calculados a cada abertura (cada tela tem a sua regra de datas). */
  atalhos: () => AtalhoPeriodo[];
  /** O `id` diz qual atalho foi escolhido: a comparação da Rentabilidade trata os relativos como regra. */
  onEscolher: (dataInicio: string, dataFim: string, id: string) => void;
  /**
   * Como o botão se anuncia. No comparativo existem DOIS, um por intervalo, e o mesmo
   * rótulo nos dois deixaria quem navega por leitor de tela sem saber qual é qual —
   * "Atalhos de período, botão" duas vezes seguidas não distingue nada.
   */
  rotulo?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node))
        setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fechar);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fechar);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  return (
    <div ref={caixa} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        aria-haspopup="menu"
        aria-label={rotulo}
        title={rotulo}
        className={cn(
          "grid aspect-square h-[var(--altura-controle)] place-items-center rounded-[var(--radius-md)]",
          "border border-[var(--border-strong)] bg-[var(--surface-2)]",
          "transition-colors duration-[var(--dur-fast)]",
          aberto
            ? "border-[var(--primary)] text-[var(--text-primary)]"
            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
        )}
      >
        <Relogio />
      </button>

      {aberto && (
        <div
          role="menu"
          className="absolute top-full right-0 z-20 mt-1 w-[min(20rem,90vw)] rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-2 shadow-[var(--shadow-float)]"
        >
          {atalhos().map((a) => (
            <button
              key={a.id}
              type="button"
              role="menuitem"
              onClick={() => {
                onEscolher(a.dataInicio, a.dataFim, a.id);
                setAberto(false);
              }}
              className="flex w-full flex-col gap-0.5 rounded-[var(--radius-sm)] px-3 py-[var(--celula-y)] text-left hover:bg-[var(--surface-3)]"
            >
              <span className="text-[length:var(--fs-base)] text-[var(--text-primary)]">
                {a.rotulo}
              </span>
              <span className="tabular text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                {paraBr(a.dataInicio)}
                {a.dataInicio !== a.dataFim && ` a ${paraBr(a.dataFim)}`}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Relógio em traço, herdando a cor e a espessura do botão. */
function Relogio() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-[1.25em]"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}
