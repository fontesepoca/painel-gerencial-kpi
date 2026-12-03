"use client";

import { useEffect, useState } from "react";
import { ControlesDeExibicao } from "@/components/layout/ControlesDeExibicao";
import { cn } from "@/lib/cn";
import {
  agruparEmTermos,
  esvaziar,
  removerItem,
  removerTermo,
  resumoDoCarrinho,
  totaisDoTermo,
  totalBrutoDoItem,
  type Carrinho as DadosDoCarrinho,
  type CondicoesDoTermo,
  type ItemDoCarrinho,
  type TermoAgrupado,
} from "@/lib/carrinho";
import { formatarValor, formatarValor4 } from "@/lib/formato";

/**
 * A tela do carrinho da pré-compra (spec 2026-12-03-pre-compra-carrinho-e-termo, 5.3). Tela cheia,
 * como a do resultado: o carrinho cresce sem limite e não cabe num quadro sem rolagem — a rolagem
 * fica aqui dentro. Um bloco por termo (fornecedor + filial + região + cenário), com as condições
 * que o comprador escreve e os itens, congelados: para mudar um item, ele volta à simulação e
 * adiciona de novo.
 */

const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";
const BOTAO = cn(
  FOCO,
  "inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-3 font-medium whitespace-nowrap text-[var(--text-secondary)]",
  "hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent",
);
const TH = "px-2 py-1.5 text-center font-medium text-[var(--text-secondary)]";
const TD = "px-2 py-1.5";
const TD_NUM = cn(TD, "tabular text-right");

const QTD = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const reais = (v: number) => `R$ ${formatarValor(v)}`;

export function Carrinho({
  carrinho,
  onMudar,
  onFechar,
  onEmitir,
}: {
  carrinho: DadosDoCarrinho;
  onMudar: (mudanca: (atual: DadosDoCarrinho) => DadosDoCarrinho) => void;
  onFechar: () => void;
  onEmitir: () => void;
}) {
  // A data das condições padrão (validade até o fim do mês): a da abertura da tela.
  const [agora] = useState(() => new Date());
  const termos = agruparEmTermos(carrinho, agora);
  const resumo = resumoDoCarrinho(carrinho);

  // Esc fecha — menos com um diálogo ou menu aberto por cima (a mesma guarda da Tela cheia).
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector('dialog[open], [role="dialog"]:not([data-carrinho]), [aria-haspopup][aria-expanded="true"]')) return;
      onFechar();
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  const esvaziarTudo = () => {
    const quantos = resumo.itens === 1 ? "o item" : `os ${resumo.itens} itens`;
    if (!window.confirm(`Tirar ${quantos} do carrinho? As condições escritas nos termos também são apagadas. Não dá para desfazer.`)) return;
    onMudar(() => esvaziar());
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-carrinho"
      data-carrinho
      className="fixed inset-0 z-50 flex flex-col bg-[var(--bg)] text-[var(--text-primary)]"
    >
      <header className="flex flex-wrap items-center gap-3 border-b border-[var(--border)] bg-[var(--surface-1)] px-5 py-3">
        <h2 id="titulo-carrinho" className="text-[length:var(--fs-titulo,1.125rem)] font-semibold">
          <span aria-hidden>🛒</span> Carrinho da pré-compra
        </h2>
        <span className="tabular text-[var(--text-secondary)]">
          {resumo.itens === 0
            ? "Carrinho vazio"
            : `${resumo.itens === 1 ? "1 item" : `${resumo.itens} itens`} · ${termos.length === 1 ? "1 termo" : `${termos.length} termos`} · Total a pagar: ${reais(resumo.total)}`}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <ControlesDeExibicao />
          <button type="button" onClick={esvaziarTudo} disabled={resumo.itens === 0} className={BOTAO} title="Tira todos os itens do carrinho">
            {/* A lixeira (Gabriel, 03/12/2026): SVG no traço dos outros ícones da casa, na cor do texto. */}
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="size-4 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 6h18" />
              <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
              <path d="M10 11v6M14 11v6" />
            </svg>
            Esvaziar
          </button>
          {/* Ênfase (Gabriel, 03/12/2026): contorno azul de 2px, fundo azulado e texto azul — chama a
              atenção sem disputar com o "Emitir pedido", que é o único azul cheio. À ESQUERDA dele
              (Gabriel, mesmo dia): o Emitir é a ação final e fecha a fila, como o Consultar nos filtros. */}
          <button
            type="button"
            onClick={onFechar}
            title="Volta à simulação (Esc)"
            className={cn(
              FOCO,
              "inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] border-2 border-[var(--primary)] bg-[var(--primary-dim)] px-4 font-semibold whitespace-nowrap text-[var(--primary)]",
              "hover:bg-[var(--primary-glow)]",
            )}
          >
            <span aria-hidden>←</span> Voltar à simulação
          </button>
          <button
            type="button"
            onClick={onEmitir}
            disabled={resumo.itens === 0}
            title={resumo.itens === 0 ? "O carrinho está vazio" : "Abre os termos de negociação numa aba nova, prontos para imprimir ou salvar em PDF"}
            className={cn(
              FOCO,
              "inline-flex h-[var(--altura-controle)] items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--primary)] px-4 font-semibold whitespace-nowrap text-white",
              "hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100",
            )}
          >
            {/* A setinha do "Consultar" (FiltrosSimulador) e do "Apurar" do DRE: o mesmo desenho. */}
            <svg aria-hidden viewBox="0 0 12 12" className="size-3.5 shrink-0" fill="currentColor">
              <path d="M3 1.8v8.4a.6.6 0 0 0 .9.5l6.8-4.2a.6.6 0 0 0 0-1L3.9 1.3a.6.6 0 0 0-.9.5Z" />
            </svg>
            Emitir pedido
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
        {termos.length === 0 ? (
          <div className="mx-auto mt-16 max-w-xl rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] px-6 py-12 text-center">
            <p className="text-[var(--text-primary)]">O carrinho está vazio.</p>
            <p className="mt-2 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
              Preencha a qtd. negociada de um produto e use o 🛒 da grade ou o “🛒 Adicionar ao carrinho” do quadro do produto.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {termos.map((t) => (
              <BlocoDoTermo
                key={t.chave}
                termo={t}
                onCondicao={(campo, valor) =>
                  onMudar((c) => ({ ...c, condicoes: { ...c.condicoes, [t.chave]: { ...t.condicoes, ...(c.condicoes[t.chave] ?? {}), [campo]: valor } } }))
                }
                onRemoverTermo={() => {
                  const n = t.itens.length;
                  if (!window.confirm(`Tirar este termo do carrinho (${n === 1 ? "1 item" : `${n} itens`})? As condições escritas nele também são apagadas.`)) return;
                  onMudar((c) => removerTermo(c, t.chave));
                }}
                onRemoverItem={(chave) => onMudar((c) => removerItem(c, chave))}
              />
            ))}
            {termos.length > 1 && (
              <section className="flex flex-wrap items-baseline justify-end gap-x-3 rounded-[var(--radius-lg)] border-2 border-[var(--primary)] bg-[var(--primary-dim)] px-4 py-3">
                <span className="font-semibold">Total a pagar do carrinho ({termos.length} termos)</span>
                <span className="tabular text-[length:var(--fs-titulo,1.125rem)] font-bold text-[var(--primary)]">
                  {reais(totaisDoTermo(carrinho.itens).totalNfe)}
                </span>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function BlocoDoTermo({
  termo,
  onCondicao,
  onRemoverTermo,
  onRemoverItem,
}: {
  termo: TermoAgrupado;
  onCondicao: (campo: keyof CondicoesDoTermo, valor: string) => void;
  onRemoverTermo: () => void;
  onRemoverItem: (chave: string) => void;
}) {
  const i0 = termo.itens[0]!;
  const totais = totaisDoTermo(termo.itens);
  const regiao = i0.nomeRegiao || (i0.numRegiao !== null ? `região ${i0.numRegiao}` : "");
  const c = termo.condicoes;

  return (
    <section className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] shadow-[var(--shadow-card)]">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--border)] px-4 py-2">
        <h3 className="font-semibold">
          {i0.fornecedor || "Fornecedor sem nome"} ({i0.codFornec ?? "—"})
        </h3>
        {/* A filial no selo amarelo (Gabriel, 03/12/2026), o mesmo do quadro do produto e da pergunta do 🛒. */}
        <span className="tabular rounded-[var(--radius-md)] border border-[var(--warning)] bg-[var(--warning-glow)] px-2 py-0.5 font-bold whitespace-nowrap text-[var(--warning)]">
          Filial {i0.codFilial.trim()}
        </span>
        <span className="text-[var(--text-secondary)]">
          {regiao && `${regiao} · `}
          {i0.cenario.rotulo} · {totais.skus === 1 ? "1 item" : `${totais.skus} itens`} · a pagar{" "}
          <span className="tabular font-semibold text-[var(--text-primary)]">{reais(totais.totalNfe)}</span>
        </span>
        <button type="button" onClick={onRemoverTermo} className={cn(BOTAO, "ml-auto")} title="Tira este termo inteiro do carrinho">
          Remover termo
        </button>
      </header>

      <div className="grid gap-3 px-4 py-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_auto]">
        <CampoDeTexto rotulo="Representante" valor={c.representante} onMudar={(v) => onCondicao("representante", v)} />
        <CampoDeTexto rotulo="Prazo de pagamento" valor={c.prazo} onMudar={(v) => onCondicao("prazo", v)} />
        <CampoDeTexto rotulo="Frete / entrega" valor={c.freteEntrega} onMudar={(v) => onCondicao("freteEntrega", v)} />
        <fieldset className="flex min-w-0 flex-col gap-1">
          <legend className="mb-1 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">Validade</legend>
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Validade: início"
              value={c.validadeInicio}
              onChange={(e) => onCondicao("validadeInicio", e.target.value)}
              className={CAMPO}
            />
            <span className="text-[var(--text-muted)]">a</span>
            <input
              type="date"
              aria-label="Validade: fim"
              value={c.validadeFim}
              onChange={(e) => onCondicao("validadeFim", e.target.value)}
              className={CAMPO}
            />
          </div>
        </fieldset>
      </div>

      <div className="overflow-x-auto px-4 pb-3">
        <table className="w-full border-collapse text-[length:var(--fs-base)]">
          <thead>
            <tr className="border-b-2 border-[var(--text-muted)]">
              <th className={TH}>Cód.</th>
              <th className={cn(TH, "text-left")}>Descrição</th>
              <th className={TH}>Qtd.</th>
              <th className={TH}>Bonif.</th>
              <th className={TH}>Custo</th>
              <th className={TH}>Verba</th>
              <th className={TH}>Base</th>
              <th className={TH}>Total bruto</th>
              <th className={TH}>
                <span className="sr-only">Remover</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {termo.itens.map((i) => (
              <LinhaDoItem key={i.chave} item={i} onRemover={() => onRemoverItem(i.chave)} />
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-[var(--border-strong)] font-semibold">
              <td className={TD} colSpan={2}>
                Total
              </td>
              <td className={TD_NUM}>{QTD.format(totais.qtdComprada)}</td>
              <td className={TD_NUM}>{QTD.format(totais.qtdBonificada)}</td>
              <td className={TD} colSpan={3} />
              <td className={TD_NUM}>{reais(totais.totalBruto)}</td>
              <td className={TD} />
            </tr>
          </tfoot>
        </table>
        <TotalAPagar totais={totais} />
      </div>
    </section>
  );
}

/**
 * O PREÇO TOTAL A SER PAGO (Gabriel, 03/12/2026), abaixo dos itens: o total da NF-e do termo —
 * total bruto (qtd. comprada × custo) + ST + IPI, as mesmas contas do termo impresso. ST e IPI como
 * na NF-e de hoje. Verba e créditos não entram: não abatem a nota.
 */
function TotalAPagar({ totais }: { totais: ReturnType<typeof totaisDoTermo> }) {
  const parcela = (rotulo: string, valor: number) => (
    <>
      <dt className="text-[var(--text-secondary)]">{rotulo}</dt>
      <dd className="tabular text-right">{reais(valor)}</dd>
    </>
  );
  return (
    <dl className="mt-3 ml-auto grid w-fit grid-cols-[auto_auto] items-baseline gap-x-6 gap-y-1">
      {parcela("Total bruto", totais.totalBruto)}
      {parcela("+ ST", totais.totalSt)}
      {parcela("+ IPI", totais.totalIpi)}
      <dt className="mt-1 border-t-2 border-[var(--primary)] pt-1.5 font-semibold">Total a pagar</dt>
      <dd className="tabular mt-1 border-t-2 border-[var(--primary)] pt-1.5 text-right text-[length:var(--fs-titulo,1.125rem)] font-bold text-[var(--primary)]">
        {reais(totais.totalNfe)}
      </dd>
    </dl>
  );
}

function LinhaDoItem({ item: i, onRemover }: { item: ItemDoCarrinho; onRemover: () => void }) {
  const verba =
    i.verbaPct > 0 ? `${QTD.format(i.verbaPct)}%` : i.verbaFixa > 0 ? `R$ ${formatarValor4(i.verbaFixa)}/un` : "—";
  return (
    <tr className="border-b border-[var(--border)] hover:bg-[var(--surface-2)]">
      <td className={cn(TD_NUM, "text-center")}>{i.codProd}</td>
      <td className={TD}>{i.descricao}</td>
      <td className={TD_NUM}>{QTD.format(i.qtdComprada)}</td>
      <td className={TD_NUM}>{i.qtdBonificada > 0 ? QTD.format(i.qtdBonificada) : "—"}</td>
      <td className={TD_NUM}>{formatarValor4(i.custoCompra)}</td>
      <td className={TD_NUM}>{verba}</td>
      <td className={cn(TD, "text-center")}>{i.verbaPct > 0 ? (i.baseVerba ?? "—") : "—"}</td>
      <td className={TD_NUM}>{reais(totalBrutoDoItem(i))}</td>
      <td className={cn(TD, "text-center")}>
        <button
          type="button"
          onClick={onRemover}
          aria-label={`Tirar ${i.codProd} da filial ${i.codFilial} do carrinho`}
          title="Tira este item do carrinho"
          className={cn(FOCO, "grid size-7 place-items-center rounded-[var(--radius-md)] text-[var(--text-muted)] hover:bg-[var(--surface-3)] hover:text-[var(--negative)]")}
        >
          ✕
        </button>
      </td>
    </tr>
  );
}

const CAMPO = cn(
  "h-[var(--altura-controle)] w-full min-w-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-2 text-[length:var(--fs-base)] text-[var(--text-primary)]",
  "focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]",
);

function CampoDeTexto({ rotulo, valor, onMudar }: { rotulo: string; valor: string; onMudar: (v: string) => void }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">{rotulo}</span>
      <input type="text" value={valor} onChange={(e) => onMudar(e.target.value)} maxLength={200} className={CAMPO} />
    </label>
  );
}
