"use client";

import { cn } from "@/lib/cn";
import { formatarValor } from "@/lib/formato";
import type { TotaisDoTermo } from "@/lib/carrinho";
import { AVISO_VERBA_PASSA_DO_CUSTO } from "@/lib/precoReforma";
import { IconeAviso } from "@/components/simulador-preco/CelulasReforma";
import { IconeImpressora } from "@/components/dre-gerencial/impressao";

const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";
const QTD = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const reais = (v: number) => `R$ ${formatarValor(v)}`;

/**
 * O RODAPÉ DO CARRINHO (Gabriel, 04/12/2026), fixo embaixo da grade no modo Compra. Ele junta tudo
 * do carrinho num lugar só:
 *
 * - À ESQUERDA, os itens e o total a pagar do que já está no carrinho. Aparece também sem consulta.
 * - NO MEIO (encostado à direita), as linhas marcadas na grade: unidades, verbas e o total a pagar
 *   com impostos (bruto + ST + IPI, a mesma conta do carrinho e do termo: `totaisDoTermo`). Sem linha
 *   marcada, fica só a instrução: o rodapé não some e volta, para a grade não pular.
 * - NA PONTA DIREITA, os botões: o "Ver carrinho" (veio do cabeçalho do cartão, spec pré-compra 5.2)
 *   e, à direita dele, o "Adicionar ao carrinho" — o único botão de adicionar (Gabriel, 04/12/2026).
 */
export function RodapeDaSelecao({
  carrinho,
  onVerCarrinho,
  comGrade,
  linhas,
  totais,
  verbaAcima = 0,
  onAdicionar,
}: {
  /** O que já está no carrinho: itens (produto × filial) e o total a pagar. */
  carrinho: { itens: number; total: number };
  onVerCarrinho: () => void;
  /** Há grade na tela (consulta): só então a parte da seleção aparece. */
  comGrade: boolean;
  /** Quantas linhas (produto × filial) estão marcadas. */
  linhas: number;
  /** As somas das marcadas, congeladas como iriam ao carrinho agora. Nulo sem marcadas. */
  totais: TotaisDoTermo | null;
  /** Quantas das marcadas têm a verba chegando ao custo ou passando dele (04/12/2026). */
  verbaAcima?: number;
  onAdicionar: () => void;
}) {
  const marcadas = comGrade && linhas > 0 && totais !== null;
  return (
    <footer
      aria-label="Carrinho da pré-compra"
      className={cn(
        "nao-imprime flex flex-wrap items-center gap-x-6 gap-y-2 border-t px-4 py-2",
        marcadas ? "border-[var(--primary)] bg-[var(--primary-dim)]" : "border-[var(--border)]",
      )}
    >
      {/* O que já está no carrinho, na ponta esquerda (o botão que o abre foi para a direita). */}
      <span className="tabular text-[length:var(--fs-apoio)] whitespace-nowrap text-[var(--text-secondary)]">
        {carrinho.itens === 0
          ? "Carrinho vazio"
          : `No carrinho: ${carrinho.itens === 1 ? "1 item" : `${carrinho.itens} itens`} · ${reais(carrinho.total)}`}
      </span>

      {comGrade && !marcadas && (
        <p className="ml-auto text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
          Marque as linhas na coluna “Adicionar ao carrinho” para ver aqui quanto elas somam.
        </p>
      )}

      {marcadas && totais && (
        <div className="ml-auto flex flex-wrap items-center gap-x-6 gap-y-2">
          <p className="font-semibold text-[var(--primary)]">
            {linhas === 1 ? "1 linha marcada" : `${linhas} linhas marcadas`}
          </p>
          {verbaAcima > 0 && (
            <p
              className="inline-flex items-center gap-1 text-[length:var(--fs-apoio)] font-medium text-[var(--warning)]"
              title={AVISO_VERBA_PASSA_DO_CUSTO}
            >
              <IconeAviso titulo={AVISO_VERBA_PASSA_DO_CUSTO} />
              {verbaAcima === 1 ? "1 com verba > custo" : `${verbaAcima} com verba > custo`}
            </p>
          )}
          <dl className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
            <Par rotulo="Unidades">
              {QTD.format(totais.qtdComprada)}
              {totais.qtdBonificada > 0 && (
                <span className="text-[var(--text-secondary)]"> + {QTD.format(totais.qtdBonificada)} bonif.</span>
              )}
            </Par>
            {totais.verbas > 0 && <Par rotulo="Verbas">{reais(totais.verbas)}</Par>}
            <Par rotulo="Total a pagar" forte>
              {reais(totais.totalNfe)}
            </Par>
          </dl>
        </div>
      )}

      {/* Os botões juntos na ponta direita (Gabriel, 04/12/2026): o "Ver carrinho" logo à esquerda do
          "Adicionar ao carrinho". Sem linha marcada, fica só o "Ver carrinho". */}
      <div className={cn("flex items-center gap-2", !comGrade && "ml-auto")}>
        <button
          type="button"
          onClick={onVerCarrinho}
          title="Abre o carrinho: as condições de cada termo e o Emitir pedido"
          className={cn(
            FOCO,
            "inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] border px-3 font-medium whitespace-nowrap",
            carrinho.itens > 0
              ? "border-[var(--primary)] bg-[var(--surface-1)] text-[var(--primary)] hover:bg-[var(--primary-glow)]"
              : "border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]",
          )}
        >
          <span aria-hidden>🛒</span>
          Ver carrinho
        </button>
        {marcadas && (
          <button
            type="button"
            onClick={onAdicionar}
            className={cn(
              FOCO,
              "inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] bg-[var(--primary)] px-4 font-semibold whitespace-nowrap text-white shadow-[var(--shadow-card)] hover:brightness-110",
            )}
          >
            <span aria-hidden>🛒</span> Adicionar ao carrinho
          </button>
        )}
      </div>
    </footer>
  );
}

function Par({ rotulo, forte = false, children }: { rotulo: string; forte?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-2">
      <dt className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">{rotulo}</dt>
      <dd className={cn("tabular", forte ? "text-[length:var(--fs-numero)] font-bold text-[var(--text-primary)]" : "font-medium text-[var(--text-primary)]")}>
        {children}
      </dd>
    </div>
  );
}

/**
 * O RODAPÉ DA IMPRESSÃO (spec 2026-12-07-simulador-impressao-da-grade-design), no modo Simulação: o
 * mesmo lugar e o mesmo visual do rodapé do carrinho. As linhas marcadas para imprimir, o Desmarcar e o
 * "Imprimir marcadas". Sem marcadas, fica a instrução — o rodapé não some e volta, para a grade não
 * pular. Não vai ao papel (`nao-imprime`).
 */
export function RodapeDaImpressao({
  linhas,
  onDesmarcar,
  onImprimir,
}: {
  /** Quantas linhas estão marcadas para imprimir (de qualquer página). */
  linhas: number;
  onDesmarcar: () => void;
  onImprimir: () => void;
}) {
  const marcadas = linhas > 0;
  return (
    <footer
      aria-label="Linhas marcadas para imprimir"
      className={cn(
        "nao-imprime flex flex-wrap items-center gap-x-6 gap-y-2 border-t px-4 py-2",
        marcadas ? "border-[var(--primary)] bg-[var(--primary-dim)]" : "border-[var(--border)]",
      )}
    >
      {!marcadas && (
        <p className="ml-auto text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
          Marque as linhas na coluna “Marcar para imprimir” para imprimir só elas. Sem marcar, Exportar ▸ Imprimir sai com esta página.
        </p>
      )}
      {marcadas && (
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <p className="mr-4 font-semibold text-[var(--primary)]">{linhas === 1 ? "1 linha marcada" : `${linhas} linhas marcadas`}</p>
          <button
            type="button"
            onClick={onDesmarcar}
            title="Desmarca todas as linhas, de todas as páginas"
            className={cn(
              FOCO,
              "inline-flex h-[var(--altura-controle)] items-center rounded-[var(--radius-md)] border border-[var(--border-strong)] px-3 font-medium whitespace-nowrap text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]",
            )}
          >
            Desmarcar
          </button>
          <button
            type="button"
            onClick={onImprimir}
            title="Abre o diálogo de impressão só com as linhas marcadas (para PDF, escolha Salvar como PDF)"
            className={cn(
              FOCO,
              "inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] bg-[var(--primary)] px-4 font-semibold whitespace-nowrap text-white shadow-[var(--shadow-card)] hover:brightness-110",
            )}
          >
            <IconeImpressora />
            Imprimir marcadas
          </button>
        </div>
      )}
    </footer>
  );
}
