"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { Filial } from "@/types/dre-gerencial";

/*
 * Saiu de `components/dre-gerencial/FiltrosDre.tsx` em 01/12/2026 sem mudar uma linha do
 * comportamento: o simulador de preço passou a escolher várias filiais "no mesmo padrão do DRE"
 * (spec 2026-12-01-simulador-varias-filiais, F1). As duas telas usam este mesmo componente.
 */

/**
 * O campo dos filtros do DRE — a mesma string que `FiltrosDre` usa nos outros campos. A folga dos lados
 * é a `--campo-x`: 12px, ou o que a tela definir (o cartão do simulador usa 8px, 22/12/2026).
 */
export const CAMPO_DE_FILTRO =
  "h-[var(--altura-controle)] w-full min-w-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] " +
  "bg-[var(--surface-2)] px-[var(--campo-x,0.75rem)] text-[length:var(--fs-base)] text-[var(--text-primary)] " +
  "focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]";

/**
 * Quantas filiais cabem como NÚMERO no resumo antes de virar contador.
 *
 * <b>Três, medido em 02/10/2026.</b> O botão tem 128px e sobram 82 para o texto; `7, 12, 25`
 * pede 60 e cabe, e a quarta já encosta no limite.
 *
 * <b>O teto existe porque número truncado MENTE.</b> Com oito filiais o resumo pedia 169px
 * e saía `7, 27, 12, 22, 25, 34, 1…` — e aquele `1` final é o começo de `10` ou `13`.
 * Quem lê vê a filial 1, que não está no recorte. Texto cortado é informação incompleta e
 * se percebe; número cortado é informação ERRADA e não se percebe — por isso, passando do
 * teto, a contagem volta, e os códigos ficam no `title`, inteiros.
 */
const MAX_NUMEROS_NO_RESUMO = 3;

/**
 * Seta dos campos que abrem lista.
 *
 * Uma só, usada nos dois: no `<select>` de análise — que perde a seta do navegador via
 * `campo-lista` em `globals.css` — e no botão de filial. Cada navegador desenha a seta
 * nativa de um jeito, e o `▾` que o filial usava antes vinha da fonte de texto: os dois
 * campos faziam a mesma coisa e não pareciam a mesma família.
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
 * Multisseleção de filiais, em lista corrida. No Winthor essa escolha acontecia numa tela
 * separada, antes de abrir a rotina.
 *
 * <b>A lista já vem recortada pelo que a pessoa logada pode apurar</b> — o cruzamento com o
 * `PCLIB` acontece no `useFiliais`. Aqui não há filtro nenhum: o que chega é o que se mostra.
 *
 * <b>Sem agrupamento por empresa.</b> Os cabeçalhos `EPC`, `FUT` e companhia faziam sentido
 * quando a lista era o cadastro inteiro e passava de vinte linhas. Com o recorte do usuário
 * sobram poucas filiais, e cada título passou a ocupar mais altura que as opções que
 * separava — três deles encabeçavam uma filial só. Pedido pelo Gabriel em 16/09/2026 e
 * outra vez em 17/09, em duas frentes de trabalho que não se enxergavam.
 */
export function SeletorFiliais({
  filiais,
  carregando,
  selecionadas,
  onMudar,
}: {
  filiais: Filial[];
  carregando: boolean;
  selecionadas: string[];
  onMudar: (codigos: string[]) => void;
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

  const alternar = (codigo: string) =>
    onMudar(
      selecionadas.includes(codigo)
        ? selecionadas.filter((c) => c !== codigo)
        : [...selecionadas, codigo],
    );

  /**
   * O resumo encurtou em 02/10/2026, quando o Fornecedor entrou na grade.
   *
   * <b>A palavra "filial" saiu daqui porque o rótulo do campo já a diz.</b> "Nenhuma filial"
   * pedia 119px e a coluna passou a dar 82 — o campo mostrava "Nenhum…", que é pior do que
   * dizer menos. Com a coluna no osso, o espaço foi todo para as datas do Período, que
   * cortavam o ano.
   *
   * <b>E passou a mostrar os NÚMEROS, não os nomes</b>, a pedido do Gabriel no mesmo dia —
   * como o campo de Fornecedor ao lado. O número é o que identifica a filial para quem
   * trabalha com elas, cabe inteiro onde o nome truncava, e duas filiais passam a caber
   * onde antes só se dizia "2 filiais": `7, 12` informa o recorte, `2 filiais` não.
   *
   * Os nomes continuam na lista aberta e no `title` do botão, que leva a frase inteira.
   */
  const resumo = carregando
    ? "Carregando…"
    : selecionadas.length === 0
      ? "Nenhuma"
      : selecionadas.length === filiais.length
        ? `Todas (${filiais.length})`
        : selecionadas.length <= MAX_NUMEROS_NO_RESUMO
          ? // A ORDEM É A DO CADASTRO, não a dos cliques. `selecionadas` acumula na ordem em
            // que a pessoa marcou, e o mesmo par de filiais apareceria como `12, 7` ou
            // `7, 12` conforme o caminho — duas telas iguais com resumos diferentes.
            filiais
              .filter((f) => selecionadas.includes(f.codFilial))
              .map((f) => f.codFilial)
              .join(", ")
          : `${selecionadas.length} filiais`;

  return (
    <div ref={caixa} className="relative">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        disabled={carregando}
        aria-expanded={aberto}
        // O BOTÃO MOSTRA NÚMEROS; O TITLE DIZ DE QUEM SÃO. Sem isto o resumo vira um
        // código sem tradução para quem não decorou o cadastro — e decorar cadastro não
        // pode ser requisito para ler o próprio filtro.
        title={
          selecionadas.length === 0
            ? "Nenhuma filial selecionada"
            : filiais
                .filter((f) => selecionadas.includes(f.codFilial))
                .map((f) => `${f.codFilial} — ${f.label}`)
                .join("\n")
        }
        className={cn(CAMPO_DE_FILTRO, "flex items-center justify-between text-left")}
      >
        <span
          className={cn(
            "truncate",
            selecionadas.length === 0 && "text-[var(--text-muted)]",
          )}
        >
          {resumo}
        </span>
        {/* A mesma seta do `<select>` de análise. Antes era o caractere `▾`, que o
            navegador desenha com a fonte de texto e sai com peso, tamanho e alinhamento
            diferentes da seta nativa ao lado — dois campos que fazem a mesma coisa
            pareciam de famílias diferentes. Aqui ela gira, porque este campo abre e fecha
            e a nativa não tem esse estado para comunicar. */}
        <Seta className={cn("ml-2", aberto && "rotate-180")} />
      </button>

      {aberto && (
        <div className="absolute top-full left-0 z-20 mt-1 max-h-80 w-[min(22rem,90vw)] overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-2 shadow-[var(--shadow-float)]">
          <div className="mb-2 flex gap-2 border-b border-[var(--border)] pb-2">
            <AcaoRapida
              onClick={() => onMudar(filiais.map((f) => f.codFilial))}
            >
              Todas
            </AcaoRapida>
            <AcaoRapida onClick={() => onMudar([])}>Nenhuma</AcaoRapida>
          </div>

          {filiais.map((f) => (
            <label
              key={f.codFilial}
              className="flex cursor-pointer items-center gap-3 rounded-[var(--radius-sm)] px-2 py-[var(--celula-y)] text-[length:var(--fs-base)] hover:bg-[var(--surface-3)]"
            >
              <input
                type="checkbox"
                checked={selecionadas.includes(f.codFilial)}
                onChange={() => alternar(f.codFilial)}
                className="size-4 accent-[var(--primary)]"
              />
              <span className="flex-1 truncate">{f.label}</span>
              <span className="tabular text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                {f.codFilial}
              </span>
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

function AcaoRapida({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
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
