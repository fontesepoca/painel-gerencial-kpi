"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { COLUNAS_DA_GRADE, GRUPOS_DA_GRADE, alternarColunas, escondidasPelaPessoa } from "@/lib/colunasDaGrade";

/** A largura do painel: 90rem, ou a da tela. */
const LARGURA = "min(90rem, 100vw - 1rem)";

/**
 * O botão do canto da grade que escolhe as colunas à vista (spec 2026-12-03-simulador-escolher-
 * colunas; Gabriel, 03/12/2026: o botão antes da planilha da 9815). Abre um painel com TODAS as
 * colunas, por grupo, cada uma com caixa de marcar; "Todas" no alto; o título do grupo marca ou
 * desmarca o grupo inteiro.
 *
 * O painel vai num PORTAL, em posição fixa sob o botão: dentro da `.tabela-rolagem` ele seria
 * cortado pela área que rola. Largo e em colunas, sem barra de rolagem (regra dos quadros). Fecha
 * com clique fora ou Esc. Do Produto, o Código não sai (identifica a linha); Nome e Filial são
 * partes da célula fixa — o Nome é o mesmo do "▾ Produto".
 */
export function SeletorDeColunas({
  ocultas,
  onOcultas,
  nomeOculto,
  onNomeOculto,
  filialOculta,
  onFilialOculta,
  meses,
}: {
  ocultas: ReadonlySet<string>;
  onOcultas: (novas: ReadonlySet<string>) => void;
  nomeOculto: boolean;
  onNomeOculto: (oculto: boolean) => void;
  filialOculta: boolean;
  onFilialOculta: (oculta: boolean) => void;
  /** Os títulos das vendas pelo calendário (Dez/26, Nov/26…). */
  meses: readonly string[];
}) {
  const [posicao, setPosicao] = useState<{ top: number; left: number } | null>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const aberto = posicao !== null;
  const doProduto = (nomeOculto ? 1 : 0) + (filialOculta ? 1 : 0);
  const escondidas = ocultas.size + doProduto;
  // O aviso azul do botão: só o que a pessoa escondeu. A Situação RFB já vem desmarcada (29/12/2026) e não acende.
  const avisos = escondidasPelaPessoa(ocultas) + doProduto;

  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: MouseEvent) => {
      const alvo = e.target as Node;
      if (!botao.current?.contains(alvo) && !painel.current?.contains(alvo)) setPosicao(null);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setPosicao(null);
    const sair = () => setPosicao(null);
    document.addEventListener("mousedown", fechar);
    document.addEventListener("keydown", esc);
    window.addEventListener("resize", sair);
    return () => {
      document.removeEventListener("mousedown", fechar);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("resize", sair);
    };
  }, [aberto]);

  const abrir = () => {
    if (aberto) return setPosicao(null);
    const r = botao.current?.getBoundingClientRect();
    if (r) setPosicao({ top: r.bottom + 4, left: Math.max(8, r.left) });
  };

  const mostrarTodas = () => {
    onOcultas(new Set());
    onNomeOculto(false);
    onFilialOculta(false);
  };
  const rotulo = (id: string, padrao: string) => {
    const mes = /^vendasMes(\d)$/.exec(id);
    return mes ? (meses[Number(mes[1])] ?? padrao) : padrao;
  };

  return (
    <>
      <button
        ref={botao}
        type="button"
        tabIndex={-1}
        onClick={abrir}
        aria-expanded={aberto}
        aria-haspopup="dialog"
        title={escondidas > 0 ? `Escolher as colunas (${escondidas} escondida${escondidas === 1 ? "" : "s"})` : "Escolher as colunas da grade"}
        className={cn(
          "relative grid size-6 shrink-0 place-items-center rounded-[var(--radius-sm)] border",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]",
          avisos > 0 || aberto
            ? "border-[var(--primary)] bg-[var(--primary-dim)] text-[var(--primary)]"
            : "border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]",
        )}
      >
        <IconeColunas className="size-4" />
        {avisos > 0 && (
          <span className="tabular absolute -top-1.5 -right-1.5 min-w-4 rounded-full bg-[var(--primary)] px-1 text-[10px] leading-4 font-semibold tracking-normal text-white">
            {avisos}
          </span>
        )}
      </button>
      {aberto &&
        createPortal(
          // Sob o botão, mas inteiro na tela (28/12/2026): o espaço de cima encolhe se o painel não couber embaixo dele.
          <div className="pointer-events-none fixed inset-y-2 z-50 flex flex-col" style={{ left: `min(${posicao.left}px, calc(100vw - ${LARGURA} - 0.5rem))` }}>
            <div className="min-h-0 shrink" style={{ height: posicao.top - 8 }} />
            <div
              ref={painel}
              role="dialog"
              aria-label="Colunas da grade"
              style={{ width: LARGURA }}
              className="pointer-events-auto max-h-full shrink-0 overflow-auto rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-3 text-[length:var(--fs-base)] normal-case tracking-normal shadow-[var(--shadow-float)]"
            >
              {/* "Todas" na MESMA linha vertical das caixas dos grupos (px-1.5 em tudo). */}
              <div className="flex items-center justify-between gap-3 px-1.5 pb-2">
                <label className="flex cursor-pointer items-center gap-2 font-semibold text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={escondidas === 0}
                    onChange={mostrarTodas}
                    disabled={escondidas === 0}
                    className="size-4 shrink-0 accent-[var(--primary)]"
                  />
                  Todas
                </label>
                <span className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                  {escondidas === 0 ? "Todas as colunas à vista" : `${escondidas} escondida${escondidas === 1 ? "" : "s"}`}
                </span>
              </div>
              {/* Os grupos na ordem da grade, em fileiras: os títulos de uma fileira ficam lado a lado,
                  na mesma altura (03/12/2026: "organizar por títulos"). Na tela larga, a Compra ocupa duas colunas: com
                  17 itens numa só (28/12/2026), o painel pedia rolagem. */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-4 border-t border-[var(--border)] pt-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
                {/* O Produto: partes da célula fixa. O Código não sai; o título marca Nome e Filial. */}
                <Grupo
                  titulo="Produto"
                  cor={COR_NEUTRA}
                  marcado={!nomeOculto && !filialOculta ? true : nomeOculto && filialOculta ? false : "misto"}
                  onMudar={(v) => {
                    onNomeOculto(!v);
                    onFilialOculta(!v);
                  }}
                >
                  <Caixa rotulo="Código" marcada desabilitada dica="Identifica a linha: não sai da grade" onMudar={() => {}} />
                  <Caixa rotulo="Nome" marcada={!nomeOculto} onMudar={(v) => onNomeOculto(!v)} />
                  <Caixa rotulo="Filial" marcada={!filialOculta} onMudar={(v) => onFilialOculta(!v)} />
                </Grupo>
                {GRUPOS_DA_GRADE.map((g) => {
                  const colunas = COLUNAS_DA_GRADE.filter((c) => c.grupo === g.id);
                  const ids = colunas.map((c) => c.id);
                  const marcadas = ids.filter((id) => !ocultas.has(id)).length;
                  return (
                    <Grupo
                      key={g.id}
                      titulo={g.titulo}
                      cor={COR_DO_GRUPO[g.id]}
                      emDuas={g.id === "compra"}
                      marcado={marcadas === ids.length ? true : marcadas === 0 ? false : "misto"}
                      onMudar={(v) => onOcultas(alternarColunas(ocultas, ids, v))}
                    >
                      {colunas.map((c) => (
                        <Caixa
                          key={c.id}
                          rotulo={rotulo(c.id, c.rotulo)}
                          marcada={!ocultas.has(c.id)}
                          onMudar={(v) => onOcultas(alternarColunas(ocultas, [c.id], v))}
                        />
                      ))}
                    </Grupo>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/**
 * A cor da faixa de título de cada grupo: a MESMA do título do grupo na grade (Entrada verde, Custo
 * vermelho, Saída azul, Compra azul claro, Preço verde claro; os neutros em cinza). Tokens do
 * globals.css, com um valor por tema. Assim o painel se lê como o cabeçalho da grade.
 */
const COR_DO_GRUPO: Record<(typeof GRUPOS_DA_GRADE)[number]["id"], { fundo: string; barra: string }> = {
  identificacao: { fundo: "var(--surface-3)", barra: "var(--text-muted)" },
  estoque: { fundo: "var(--surface-3)", barra: "var(--text-muted)" },
  vendas: { fundo: "var(--surface-3)", barra: "var(--text-muted)" },
  compra: { fundo: "var(--primary-dim)", barra: "var(--primary)" },
  entrada: { fundo: "var(--faixa-verde)", barra: "var(--faixa-verde-cheia)" },
  custo: { fundo: "var(--faixa-vermelha)", barra: "var(--faixa-vermelha-cheia)" },
  saida: { fundo: "var(--faixa-azul)", barra: "var(--faixa-azul-cheia)" },
  reforma: { fundo: "var(--surface-3)", barra: "var(--text-muted)" },
  preco: { fundo: "var(--positive-glow)", barra: "var(--positive)" },
};
const COR_NEUTRA = { fundo: "var(--surface-3)", barra: "var(--text-muted)" };

/**
 * Um grupo do painel: a faixa de título (na cor do grupo; a caixa dela marca ou desmarca o grupo
 * inteiro) e as colunas embaixo. Título e itens com o MESMO recuo (px-1.5): as caixas ficam numa
 * linha vertical só.
 */
function Grupo({
  titulo,
  cor,
  marcado,
  emDuas = false,
  onMudar,
  children,
}: {
  titulo: string;
  /** O fundo claro da faixa e a barra de cor cheia à esquerda (03/12/2026). */
  cor: { fundo: string; barra: string };
  marcado: boolean | "misto";
  /** Os itens em duas colunas na tela larga, lidos de cima para baixo. */
  emDuas?: boolean;
  onMudar: (marcar: boolean) => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const id = useId();
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = marcado === "misto";
  }, [marcado]);
  return (
    <div role="group" aria-labelledby={id} className={cn("min-w-0", emDuas && "xl:col-span-2")}>
      <label
        // O título MAIOR que os itens (Gabriel, 03/12/2026: "diferenciar ainda mais o título"): a
        // fonte da tabela em negrito, sem maiúsculas — antes era a de rótulo (11px), menor que os
        // itens (14px). A barra de cor cheia à esquerda amarra o painel ao cabeçalho da grade; é
        // sombra por dentro, e não borda, para as caixas continuarem na mesma linha vertical.
        className="flex cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] px-1.5 py-1 text-[length:var(--fs-base)] font-semibold whitespace-nowrap text-[var(--text-primary)]"
        style={{ backgroundColor: cor.fundo, boxShadow: `inset 3px 0 0 ${cor.barra}` }}
      >
        <input
          ref={ref}
          type="checkbox"
          checked={marcado === true}
          onChange={() => onMudar(marcado !== true)}
          className="size-4 shrink-0 accent-[var(--primary)]"
        />
        <span id={id} className="truncate">
          {titulo}
        </span>
      </label>
      <div className={cn("mt-1 flex flex-col", emDuas && "xl:block xl:columns-2 xl:gap-x-4")}>{children}</div>
    </div>
  );
}

function Caixa({
  rotulo,
  marcada,
  desabilitada = false,
  dica,
  onMudar,
}: {
  rotulo: string;
  marcada: boolean;
  desabilitada?: boolean;
  dica?: string;
  onMudar: (marcada: boolean) => void;
}) {
  return (
    <label
      title={dica}
      className={cn(
        "flex break-inside-avoid items-center gap-2 rounded-[var(--radius-sm)] px-1.5 py-0.5 text-[var(--text-secondary)]",
        desabilitada ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]",
      )}
    >
      <input
        type="checkbox"
        checked={marcada}
        disabled={desabilitada}
        onChange={(e) => onMudar(e.target.checked)}
        className="size-4 shrink-0 accent-[var(--primary)]"
      />
      {/* O nome comprido quebra em duas linhas: cortado, não se sabia qual coluna era (29/12/2026). */}
      <span className="min-w-0 break-words">{rotulo}</span>
    </label>
  );
}

/** Colunas: três barras verticais num quadro (traço de 1,6 na grade de 20, como os ícones da barra). */
const IconeColunas = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
    <rect x="3" y="4" width="14" height="12" rx="1.5" />
    <path d="M7.7 4v12M12.3 4v12" />
  </svg>
);
