"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { TAMANHO_MAXIMO_DA_BUSCA } from "@/lib/filtroSimulador";
import { FiltroDeClasses } from "@/components/simulador-preco/FiltroDeClasses";
import type { Classe } from "@/types/simulador-preco";

/**
 * A barra de ações do simulador (Gabriel, 30/11/2026: "não está tão visual"). Antes era uma linha
 * só, com as informações da consulta misturadas a seis botões de texto, todos do mesmo cinza, que
 * apareciam e sumiam conforme o estado. Agora são três grupos fixos:
 *
 * - <b>Encontrar</b>: a busca (com lupa), a classe de giro e o "Só simulados" (liga/desliga, com a
 *   contagem dentro);
 * - <b>Simular</b>: "Novo produto", "Desfazer" e o menu "⋯" com o "Limpar simulações" — ação que
 *   apaga, fora da vista e com a confirmação de sempre;
 * - <b>Salvar</b>: o único botão cheio, com o aviso de alterações não salvas logo acima.
 *
 * As informações (base, total, hora, região) ficam numa linha fina embaixo. Os botões ficam
 * SEMPRE no lugar: sem uso possível, desabilitados com o motivo na dica — a barra não muda de
 * forma. Ícones desenhados aqui (traço de 1,6 na grade de 20, como `components/layout/Icones.tsx`).
 */

const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";

/** Botão de contorno, na altura dos filtros de cima. */
const BOTAO = cn(
  "inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-3 font-medium text-[var(--text-secondary)]",
  "hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent",
  FOCO,
);

/** Estado ligado (o "Só simulados" ativo) e o "Novo produto": contorno e fundo azuis. */
const BOTAO_AZUL =
  "border-[var(--primary)] bg-[var(--primary-dim)] text-[var(--primary)] hover:bg-[var(--primary-glow)] hover:text-[var(--primary)]";

export interface PropsDaBarraDeAcoes {
  temConsulta: boolean;
  /** A linha de informações; nula sem consulta. */
  info: {
    base: string | null;
    totalItens: number;
    filtrando: boolean;
    momento: string | null;
    regiao: number | null;
    /** O nome da região (PCREGIAO.REGIAO), quando há. */
    regiaoNome: string | null;
    /** Uma região escolhida pelo comprador, e não a do vínculo da filial (30/11/2026). */
    regiaoEscolhida: boolean;
  } | null;
  classes: readonly Classe[];
  onClasses: (novas: Classe[]) => void;
  busca: string;
  onBusca: (texto: string) => void;
  /** Produtos simulados nesta filial e região (de todos os fornecedores). */
  simulados: number;
  /** Os códigos simulados, para a dica. */
  codigos: readonly string[];
  soSimuladosLigado: boolean;
  /** Nulo = pode ligar; senão, o motivo de não poder (vai na dica). */
  motivoSemSoSimulados: string | null;
  onAlternarSoSimulados: () => void;
  onNovoProduto: () => void;
  onDesfazerTodas: () => void;
  temAlgoParaLimpar: boolean;
  onLimpar: () => void;
  pendencias: number;
  onSalvar: () => void;
}

export function BarraDeAcoes(p: PropsDaBarraDeAcoes) {
  const podeDesfazer = p.temConsulta && p.simulados > 0;

  return (
    <section
      aria-label="Ações da simulação"
      className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3 p-3">
        {/* ── Encontrar ── */}
        <Grupo titulo="Encontrar">
          <label className="relative flex items-center">
            <span className="sr-only">
              Buscar produto, código ou vários códigos separados por vírgula (consulta ao parar de digitar)
            </span>
            <IconeLupa className="pointer-events-none absolute left-2.5 size-4 text-[var(--text-muted)]" />
            <input
              type="search"
              value={p.busca}
              onChange={(e) => p.onBusca(e.target.value)}
              disabled={!p.temConsulta}
              maxLength={TAMANHO_MAXIMO_DA_BUSCA}
              placeholder={p.temConsulta ? "Produto, código ou códigos com vírgula" : "Consulte para buscar"}
              title="Um produto pelo nome ou código, ou vários códigos separados por vírgula: 49555,49556,66635"
              className={cn(
                "h-[var(--altura-controle)] w-72 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] pr-3 pl-8",
                "text-[length:var(--fs-base)] text-[var(--text-primary)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]",
                "disabled:cursor-not-allowed disabled:opacity-50",
              )}
            />
          </label>
          <FiltroDeClasses marcadas={p.classes} onMudar={p.onClasses} desabilitado={!p.temConsulta} />
          <button
            type="button"
            aria-pressed={p.soSimuladosLigado}
            disabled={!p.soSimuladosLigado && p.motivoSemSoSimulados !== null}
            title={p.motivoSemSoSimulados ?? (p.soSimuladosLigado ? "Volta a mostrar todos os produtos" : "Mostra só os produtos que você alterou")}
            onClick={p.onAlternarSoSimulados}
            className={cn(BOTAO, p.soSimuladosLigado && BOTAO_AZUL)}
          >
            <IconeEstrela className="size-4" cheia={p.soSimuladosLigado} />
            Só simulados
            <span
              className={cn(
                "tabular rounded-full px-1.5 text-[length:var(--fs-apoio)]",
                p.simulados > 0 ? "bg-[var(--primary)] text-white" : "bg-[var(--surface-3)] text-[var(--text-muted)]",
              )}
              title={p.codigos.length > 0 ? `Códigos: ${p.codigos.join(", ")}` : undefined}
            >
              {p.simulados}
            </span>
          </button>
        </Grupo>

        {/* ── Simular ── */}
        <Grupo titulo="Simular">
          <button type="button" onClick={p.onNovoProduto} className={cn(BOTAO, BOTAO_AZUL)} title="Simula um produto que não está no cadastro">
            <IconeMais className="size-4" />
            Novo produto
          </button>
          <button
            type="button"
            onClick={p.onDesfazerTodas}
            disabled={!podeDesfazer}
            title={
              podeDesfazer
                ? "Volta ao SQL todas as edições desta filial e região, de todos os fornecedores (vale depois do Salvar)"
                : "Nenhum produto simulado nesta filial e região"
            }
            className={BOTAO}
          >
            <IconeDesfazer className="size-4" />
            Desfazer
          </button>
          <MenuMais temAlgoParaLimpar={p.temAlgoParaLimpar} onLimpar={p.onLimpar} />
        </Grupo>

        {/* ── Salvar ── à direita; o aviso fica em cima, para o botão não andar quando ele aparece. */}
        <div className="ml-auto flex flex-col items-end gap-1">
          <span aria-live="polite" className="tabular min-h-4 text-[length:var(--fs-apoio)] font-medium text-[var(--warning)]">
            {p.pendencias > 0 &&
              `${p.pendencias} ${p.pendencias === 1 ? "alteração não salva" : "alterações não salvas"}`}
          </span>
          <button
            type="button"
            onClick={p.onSalvar}
            disabled={p.pendencias === 0}
            title={p.pendencias === 0 ? "Nada a salvar" : "Guarda as edições e os produtos novos neste navegador"}
            className={cn(
              "relative inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] bg-[var(--primary)] px-4 font-semibold text-white",
              "hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100",
              FOCO,
            )}
          >
            <IconeSalvar className="size-4" />
            Salvar simulação
            {p.pendencias > 0 && (
              <span
                aria-hidden
                className="absolute -top-1 -right-1 size-3 rounded-full border-2 border-[var(--surface-1)] bg-[var(--warning)]"
              />
            )}
          </button>
        </div>
      </div>

      {/* ── As informações da consulta, numa linha fina ── */}
      {p.info && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-[var(--border)] px-3 py-2 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
          {p.info.base && (
            <span className="rounded-[var(--radius-sm)] bg-[var(--surface-3)] px-2 py-0.5 font-medium text-[var(--text-primary)]">
              {p.info.base}
            </span>
          )}
          <span className="tabular">
            {p.info.totalItens.toLocaleString("pt-BR")} produto{p.info.totalItens === 1 ? "" : "s"}
            {p.info.filtrando && " no filtro"}
          </span>
          {p.simulados > 0 && (
            <>
              <Ponto />
              {/* "nesta filial e região" (Gabriel, 24/11/2026): a simulação acompanha o produto,
                  então conta as edições de TODOS os fornecedores, e não só os do filtro. */}
              <b className="font-medium text-[var(--primary)]">
                {p.simulados} simulado{p.simulados === 1 ? "" : "s"} nesta filial e região
              </b>
            </>
          )}
          {/* O dado envelhece: sem a hora, alguém simularia sobre o custo da manhã achando que é
              o de agora. Para atualizar, o "Consultar" com o mesmo filtro busca de novo. */}
          {p.info.momento && (
            <>
              <Ponto />
              <span className="tabular">{p.info.momento}</span>
            </>
          )}
          {/* A região: a do vínculo do comprador com a filial (TAB_REG_PR_FILIAL, 25/11/2026) ou
              outra ativa do cadastro dele, escolhida no filtro (30/11/2026). */}
          {p.info.regiao !== null && (
            <>
              <Ponto />
              <span
                title={
                  p.info.regiaoEscolhida
                    ? "Região escolhida no filtro, entre as ativas do seu cadastro."
                    : "A região vem do vínculo do comprador com a filial (TAB_REG_PR_FILIAL), como na rotina em operação."
                }
              >
                Região {p.info.regiao}
                {p.info.regiaoNome && ` — ${p.info.regiaoNome}`} ({p.info.regiaoEscolhida ? "escolhida" : "vínculo"})
              </span>
            </>
          )}
        </p>
      )}
    </section>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={titulo} className="flex flex-col gap-1">
      <span className="text-[length:var(--fs-rotulo)] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
        {titulo}
      </span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

const Ponto = () => <span aria-hidden>·</span>;

/** O "⋯": hoje só o "Limpar simulações" — ação que apaga, fora da vista. */
function MenuMais({ temAlgoParaLimpar, onLimpar }: { temAlgoParaLimpar: boolean; onLimpar: () => void }) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false);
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
    <div ref={caixa} className="relative">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        aria-haspopup="menu"
        aria-label="Mais ações"
        title="Mais ações"
        className={cn(BOTAO, "px-2.5", aberto && "border-[var(--primary)] text-[var(--text-primary)]")}
      >
        <IconeReticencias className="size-4" />
      </button>
      {aberto && (
        <div
          role="menu"
          className="absolute top-full right-0 z-30 mt-1 w-64 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-1.5 shadow-[var(--shadow-float)]"
        >
          <button
            type="button"
            role="menuitem"
            disabled={!temAlgoParaLimpar}
            onClick={() => {
              setAberto(false);
              onLimpar();
            }}
            title={temAlgoParaLimpar ? undefined : "Nada salvo para limpar"}
            className={cn(
              "flex w-full items-start gap-2 rounded-[var(--radius-md)] px-2.5 py-2 text-left text-[var(--negative)]",
              "hover:bg-[var(--negative-glow)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent",
              FOCO,
            )}
          >
            <IconeLixeira className="mt-0.5 size-4 shrink-0" />
            <span className="flex flex-col">
              <span className="font-medium">Limpar simulações</span>
              <span className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                Apaga o que estiver salvo, com confirmação
              </span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

// ── Ícones (traço 1,6, grade 20, cor do texto) ────────────────────────────────

function Traco({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 20"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

const IconeLupa = ({ className }: { className?: string }) => (
  <Traco className={className}>
    <circle cx="8.5" cy="8.5" r="5.5" />
    <path d="M12.5 12.5 17 17" />
  </Traco>
);

const IconeMais = ({ className }: { className?: string }) => (
  <Traco className={className}>
    <path d="M10 4v12M4 10h12" />
  </Traco>
);

const IconeDesfazer = ({ className }: { className?: string }) => (
  <Traco className={className}>
    <path d="M7 5 3.5 8.5 7 12" />
    <path d="M3.5 8.5H12a4.5 4.5 0 0 1 0 9H8" />
  </Traco>
);

const IconeSalvar = ({ className }: { className?: string }) => (
  <Traco className={className}>
    <path d="M4 3.5h9.5L16.5 6.5V16a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5Z" />
    <path d="M6.5 3.5v4h6v-4M6.5 16.5v-5h7v5" />
  </Traco>
);

const IconeReticencias = ({ className }: { className?: string }) => (
  <Traco className={className}>
    <path d="M4.5 10h.01M10 10h.01M15.5 10h.01" strokeWidth={2.6} />
  </Traco>
);

const IconeLixeira = ({ className }: { className?: string }) => (
  <Traco className={className}>
    <path d="M3.5 5.5h13M8 5.5V4h4v1.5M5 5.5l.8 10.5a1 1 0 0 0 1 .9h6.4a1 1 0 0 0 1-.9L15 5.5" />
    <path d="M8.5 9v5M11.5 9v5" />
  </Traco>
);

const IconeEstrela = ({ className, cheia }: { className?: string; cheia: boolean }) => (
  <Traco className={className}>
    <path
      d="m10 3 2.1 4.3 4.7.7-3.4 3.3.8 4.7L10 13.8 5.8 16l.8-4.7L3.2 8l4.7-.7L10 3Z"
      fill={cheia ? "currentColor" : "none"}
    />
  </Traco>
);
