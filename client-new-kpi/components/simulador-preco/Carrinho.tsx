"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { ControlesDeExibicao } from "@/components/layout/ControlesDeExibicao";
import { cn } from "@/lib/cn";
import {
  agruparEmTermos,
  esvaziar,
  cenarioDoTermo,
  impostosDoTermo,
  percentualDe,
  removerItem,
  removerTermo,
  resumoDoCarrinho,
  stDoItem,
  textoDaVerba,
  totaisDoTermo,
  totalBrutoDoItem,
  type Carrinho as DadosDoCarrinho,
  type CondicoesDoTermo,
  type ItemDoCarrinho,
  type TermoAgrupado,
} from "@/lib/carrinho";
import { formatarPercentual, formatarValor, formatarValor4 } from "@/lib/formato";
import { AVISO_VERBA_PASSA_DO_CUSTO } from "@/lib/precoReforma";
import { baseDaVerbaEmTexto } from "@/lib/verbaTotal";
import { IconeAviso } from "@/components/simulador-preco/CelulasReforma";
import { ConfirmarRemocao, type AlvoDaRemocao } from "@/components/simulador-preco/ConfirmarRemocao";
import { QuadroPrePedido } from "@/components/simulador-preco/QuadroPrePedido";
import { fornecedoresDoCarrinho, linkDaLista, motivoDeBloqueio, rotuloDoBotao, semOFornecedor, type FornecedorDoCarrinho } from "@/lib/prePedido";
import type { PrazoDaFilial } from "@/types/pre-pedido";

/**
 * O carrinho da pré-compra (spec 2026-12-03-pre-compra-carrinho-e-termo, 5.3). Um PAINEL LATERAL na
 * metade direita da tela (Gabriel, 04/12/2026; antes era tela cheia): abre pelo "Ver carrinho" e fecha
 * no clique fora dele (o véu sobre a grade), no "Voltar à simulação" ou no Esc. Em tela estreita
 * (< 768px) ocupa a largura toda. O carrinho cresce sem limite e não cabe num quadro sem rolagem — a
 * rolagem fica aqui dentro. Um bloco por termo (fornecedor + filial + região + cenário), com as condições
 * que o comprador escreve e os itens, congelados: para mudar um item, ele volta à simulação e
 * adiciona de novo.
 */

const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";
const BOTAO = cn(
  FOCO,
  "inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-3 font-medium whitespace-nowrap text-[var(--text-secondary)]",
  "hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent",
);
/**
 * O "Esvaziar" em vermelho (Gabriel, 16/12/2026): apaga o carrinho inteiro. Contorno e texto no
 * `--negative` (que muda com o tema), e o fundo vermelho claro ao passar o mouse; cheio não, para não
 * disputar com o "Emitir termo", a ação principal.
 */
const BOTAO_ESVAZIAR = cn(
  BOTAO,
  "border-[var(--negative)] text-[var(--negative)] hover:bg-[var(--negative-glow)] hover:text-[var(--negative)]",
);
const TH = "px-2 py-1.5 text-center font-medium text-[var(--text-secondary)]";
const TD = "px-2 py-1.5";
const TD_NUM = cn(TD, "tabular whitespace-nowrap text-right");

const QTD = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const reais = (v: number) => `R$ ${formatarValor(v)}`;
/**
 * O % ao lado dos totais (04/12/2026): uma casa, "7,5%". Sem base, vazio. O ST de entrada usa duas
 * (Gabriel, 10/12/2026), para bater com a alíquota da grade e do quadro: 27,68%, não 27,7%.
 */
const pct = (parte: number, base: number, casas: 1 | 2 = 1) => {
  const p = percentualDe(parte, base);
  return p === null ? "" : `${formatarPercentual(p, casas)}%`;
};

export function Carrinho({
  carrinho,
  onMudar,
  onFechar,
  onEmitir,
  sessao,
  alteracao,
}: {
  carrinho: DadosDoCarrinho;
  onMudar: (mudanca: (atual: DadosDoCarrinho) => DadosDoCarrinho) => void;
  onFechar: () => void;
  onEmitir: () => void;
  /** A base da sessão e se ela grava o pré-pedido (spec 2026-12-11, D17). Nulo enquanto a sessão carrega. */
  sessao: { base: { id: string; rotulo: string } } | null;
  /**
   * O carrinho da ALTERAÇÃO do pré-pedido `numero` (etapa 4, spec 2026-12-14, 6.2): um fornecedor só,
   * o botão diz "Gravar alteração do N", e o quadro de gravar vem com o plano e as observações dele.
   */
  alteracao?: {
    numero: number;
    codFornec: number;
    codPlPag: number;
    /** Os planos por filial do pré-pedido; vazio = todas no `codPlPag` (P5). */
    prazos: PrazoDaFilial[];
    obs: string[];
    onGravada: (r: { codPrePedido: number; posicao: string }) => void;
    onQuadroMexido: () => void;
  };
}) {
  // A data das condições padrão (validade até o fim do mês): a da abertura da tela.
  const [agora] = useState(() => new Date());
  const termos = agruparEmTermos(carrinho, agora);
  const resumo = resumoDoCarrinho(carrinho);
  // O pré-pedido é por FORNECEDOR, juntando os termos dele (D1): um botão por fornecedor.
  const fornecedores = fornecedoresDoCarrinho(carrinho);
  const [gravando, setGravando] = useState<FornecedorDoCarrinho | null>(null);
  // O ✕, o "Remover termo" e o "Esvaziar" perguntam antes, no mesmo quadro (Gabriel, 22/12/2026).
  const [removendo, setRemovendo] = useState<AlvoDaRemocao | null>(null);
  // O texto do aviso e o link para o pré-pedido na lista (etapa 3: "Ver na lista de pré-pedidos").
  const [gravado, setGravado] = useState<{ texto: string; link: string } | null>(null);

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

  /** O que o quadro confirmou: só daqui um item, um termo ou tudo sai do carrinho a pedido do comprador. */
  const removerDeVez = (alvo: AlvoDaRemocao) => {
    if (alvo.tipo === "item") onMudar((c) => removerItem(c, alvo.item.chave));
    else if (alvo.tipo === "termo") onMudar((c) => removerTermo(c, alvo.termo.chave));
    else onMudar(() => esvaziar());
    setRemovendo(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* O VÉU sobre o resto da tela: escurece a grade (o mesmo `bg-black/50` dos quadros) e, clicado,
          fecha o carrinho. Não é um botão de teclado: para o teclado, o Esc e o "Voltar à simulação". */}
      <div aria-hidden className="carrinho-veu absolute inset-0 bg-black/50" onClick={onFechar} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-carrinho"
        data-carrinho
        // `@container`: o painel não tem a largura da tela, então as colunas de dentro olham a largura DELE.
        className="carrinho-lateral @container relative flex h-full w-full flex-col border-l border-[var(--border-strong)] bg-[var(--bg)] text-[var(--text-primary)] max-w-full shadow-[var(--shadow-modal)] md:w-[max(50%,var(--largura-carrinho))]"
      >
        {/* O PAINEL EM TRÊS FAIXAS (Gabriel, 04/12/2026), o desenho de carrinho lateral de loja: o
            cabeçalho e o rodapé ficam presos, e só a lista de termos rola entre eles.
            - Cabeçalho: o título à esquerda e o "Voltar à simulação" à direita, na mesma linha, a mais
              alta do painel (a saída no canto de sempre); embaixo, o resumo e os controles de exibição.
            - Rodapé: o que fecha a compra fica sempre à vista, por maior que seja a lista — o "Total a
              pagar" (com impostos) e o "Emitir termo" à direita, onde termina a leitura; o "Esvaziar",
              que apaga, longe dele, à esquerda. */}
        <header className="flex flex-col gap-2 border-b border-[var(--border)] bg-[var(--surface-1)] px-5 py-3">
          <div className="flex items-center justify-between gap-3">
            <h2 id="titulo-carrinho" className="text-[length:var(--fs-titulo,1.125rem)] font-semibold">
              <span aria-hidden>🛒</span> Carrinho da pré-compra
            </h2>
            {/* Ênfase (Gabriel, 03/12/2026): contorno azul de 2px, fundo azulado e texto azul — chama a
                atenção sem disputar com o "Emitir termo", que é o único azul cheio. */}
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
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="tabular text-[var(--text-secondary)]">
              {resumo.itens === 0
                ? "Carrinho vazio"
                : `${resumo.itens === 1 ? "1 item" : `${resumo.itens} itens`} · ${termos.length === 1 ? "1 termo" : `${termos.length} termos`}`}
            </span>
            <div className="ml-auto">
              <ControlesDeExibicao />
            </div>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          {gravado && (
            <p role="status" className="mb-4 flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--positive)] bg-[var(--positive-glow)] px-3 py-2">
              <span className="flex-1">
                {gravado.texto}{" "}
                <Link href={gravado.link} className="font-semibold underline underline-offset-4">
                  Ver na lista de pré-pedidos
                </Link>
              </span>
              <button type="button" onClick={() => setGravado(null)} className={cn(FOCO, "text-[var(--text-secondary)] hover:text-[var(--text-primary)]")} title="Fechar o aviso">
                ✕
              </button>
            </p>
          )}
          {termos.length === 0 ? (
            <div className="mx-auto mt-16 max-w-xl rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] px-6 py-12 text-center">
              <p className="text-[var(--text-primary)]">O carrinho está vazio.</p>
              <p className="mt-2 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
                Preencha a qtd. negociada de um produto e use o 🛒 da grade ou o “🛒 Adicionar ao carrinho” do quadro do produto.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {sessao && fornecedores.length > 0 && (
                <FaixaDePrePedidos
                  fornecedores={fornecedores}
                  sessao={sessao}
                  alteracao={alteracao}
                  onGravar={(f) => {
                    setGravado(null);
                    setGravando(f);
                  }}
                />
              )}
              {termos.map((t) => (
                <BlocoDoTermo
                  key={t.chave}
                  termo={t}
                  onCondicao={(campo, valor) =>
                    onMudar((c) => ({ ...c, condicoes: { ...c.condicoes, [t.chave]: { ...t.condicoes, ...(c.condicoes[t.chave] ?? {}), [campo]: valor } } }))
                  }
                  onRemoverTermo={() => setRemovendo({ tipo: "termo", termo: t })}
                  onRemoverItem={(item) => setRemovendo({ tipo: "item", item, ultimoDoTermo: t.itens.length === 1 })}
                />
              ))}
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center gap-3 border-t border-[var(--border)] bg-[var(--surface-1)] px-5 py-3">
          <button
            type="button"
            onClick={() => setRemovendo({ tipo: "tudo", itens: resumo.itens, termos: termos.length })}
            disabled={resumo.itens === 0}
            className={BOTAO_ESVAZIAR}
            title="Tira todos os itens do carrinho"
          >
            {/* A lixeira (Gabriel, 03/12/2026): SVG no traço dos outros ícones da casa, na cor do texto
                (vermelho, como o botão). */}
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
          <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2">
            {resumo.itens > 0 && (
              <p className="flex items-baseline gap-2">
                <span className="text-[var(--text-secondary)]">
                  Total a pagar{termos.length > 1 ? ` (${termos.length} termos)` : ""}
                </span>
                <span className="tabular text-[length:var(--fs-titulo,1.125rem)] font-bold text-[var(--primary)]">
                  {reais(resumo.total)}
                </span>
              </p>
            )}
            <button
              type="button"
              onClick={onEmitir}
              // Na alteração, o termo (outra aba) leria o carrinho normal do navegador, não este.
              disabled={resumo.itens === 0 || alteracao !== undefined}
              title={
                alteracao
                  ? "Na alteração, o termo não sai daqui: grave a alteração e imprima o termo pela consulta de pré-pedidos"
                  : resumo.itens === 0
                    ? "O carrinho está vazio"
                    : "Abre os termos de negociação numa aba nova, prontos para imprimir ou salvar em PDF"
              }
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
              Emitir termo
            </button>
          </div>
        </footer>
      </div>
      {removendo && (
        <ConfirmarRemocao alvo={removendo} onVoltar={() => setRemovendo(null)} onRemover={() => removerDeVez(removendo)} />
      )}
      {gravando && sessao && (
        <QuadroPrePedido
          fornecedor={gravando}
          condicoes={carrinho.condicoes}
          base={sessao.base}
          onFechar={() => setGravando(null)}
          alteracao={
            alteracao && {
              numero: alteracao.numero,
              codPlPag: alteracao.codPlPag,
              prazos: alteracao.prazos,
              obs: alteracao.obs,
              onMexido: alteracao.onQuadroMexido,
            }
          }
          onGravado={(numero, posicao) => {
            if (alteracao) {
              // O carrinho da alteração é descartado por quem o abriu; o carrinho normal não muda.
              setGravando(null);
              alteracao.onGravada({ codPrePedido: numero, posicao });
              return;
            }
            const codFornec = gravando.codFornec;
            // D14: os itens do fornecedor gravado saem do carrinho, com as condições dos termos dele.
            onMudar((c) => semOFornecedor(c, codFornec));
            setGravando(null);
            setGravado({
              texto:
                posicao === "A"
                  ? `Pré-pedido ${numero} gravado em análise; liberar exige o controle 30.`
                  : `Pré-pedido ${numero} gravado na ${sessao.base.rotulo}.`,
              link: linkDaLista(numero, new Date()),
            });
          }}
        />
      )}
    </div>
  );
}

/**
 * Um botão "Gravar pré-pedido · <base>" por fornecedor (spec 2026-12-11, seção 6). Bloqueado, com o
 * motivo na dica, quando a base não grava (D17) ou o fornecedor tem item que não pode ir (D2).
 */
function FaixaDePrePedidos({
  fornecedores,
  sessao,
  onGravar,
  alteracao,
}: {
  fornecedores: FornecedorDoCarrinho[];
  sessao: { base: { id: string; rotulo: string } };
  alteracao?: { numero: number; codFornec: number };
  onGravar: (f: FornecedorDoCarrinho) => void;
}) {
  return (
    <section aria-label="Pré-pedidos" className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] px-4 py-3">
      <h3 className="mb-2 font-semibold">Pré-pedidos</h3>
      <ul className="flex flex-col gap-2">
        {fornecedores.map((f) => {
          const motivo =
            alteracao && f.codFornec !== alteracao.codFornec
              ? `A alteração do ${alteracao.numero} só grava o fornecedor ${alteracao.codFornec}: tire os itens deste.`
              : motivoDeBloqueio(f.itens);
          const filiais = new Set(f.itens.map((i) => i.codFilial)).size;
          return (
            <li key={f.codFornec} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="min-w-0 flex-1">
                {f.codFornec} · {f.fornecedor}
                <span className="tabular text-[var(--text-secondary)]">
                  {" "}
                  — {f.itens.length === 1 ? "1 item" : `${f.itens.length} itens`}
                  {filiais > 1 ? ` em ${filiais} filiais` : ""}
                </span>
              </span>
              <button
                type="button"
                onClick={() => onGravar(f)}
                disabled={motivo !== null}
                title={motivo ?? "Confere com o banco de hoje e grava um pré-pedido com todos os itens deste fornecedor"}
                className={BOTAO}
              >
                {alteracao && f.codFornec === alteracao.codFornec ? `Gravar alteração do ${alteracao.numero}` : rotuloDoBotao(sessao.base)}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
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
  onRemoverItem: (item: ItemDoCarrinho) => void;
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
          {cenarioDoTermo(i0)} · {totais.skus === 1 ? "1 item" : `${totais.skus} itens`} · a pagar{" "}
          <span className="tabular font-semibold text-[var(--text-primary)]">{reais(totais.totalNfe)}</span>
        </span>
        <button type="button" onClick={onRemoverTermo} className={cn(BOTAO, "ml-auto")} title="Tira este termo inteiro do carrinho">
          Remover termo
        </button>
      </header>

      <div className="grid gap-3 px-4 py-3 @lg:grid-cols-2 @5xl:grid-cols-[1fr_1fr_1fr_auto]">
        <CampoDeTexto rotulo="Representante" maximo={100} valor={c.representante} onMudar={(v) => onCondicao("representante", v)} />
        <CampoDeTexto rotulo="Prazo de pagamento" maximo={60} valor={c.prazo} onMudar={(v) => onCondicao("prazo", v)} />
        <CampoDeTexto rotulo="Frete / entrega" maximo={100} valor={c.freteEntrega} onMudar={(v) => onCondicao("freteEntrega", v)} />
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
              {/* O ST de cada item (Gabriel, 22/12/2026): o de entrada já está no custo, o de saída soma. */}
              <th className={cn(TH, "whitespace-nowrap")} title="ST de entrada do item: qtd. × ST por unidade. Já está dentro do custo. O % é sobre o total bruto do item.">
                ST entrada
                <span className="block text-[length:var(--fs-apoio)] font-normal text-[var(--text-muted)]">(no custo)</span>
              </th>
              <th className={cn(TH, "whitespace-nowrap")} title="ST de saída do item: qtd. × ST por unidade. Soma no total a pagar. O % é sobre o total bruto do item.">
                ST saída
                <span className="block text-[length:var(--fs-apoio)] font-normal text-[var(--text-muted)]">(+)</span>
              </th>
              <th className={TH}>
                <span className="sr-only">Remover</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {termo.itens.map((i) => (
              <LinhaDoItem key={i.chave} item={i} onRemover={() => onRemoverItem(i)} />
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
              <td className={TD_NUM}>{reais(totais.totalStEntrada)}</td>
              <td className={TD_NUM}>{reais(totais.totalSt)}</td>
              <td className={TD} />
            </tr>
          </tfoot>
        </table>
        <TotalAPagar totais={totais} itens={termo.itens} />
      </div>
    </section>
  );
}

/**
 * O PREÇO TOTAL A SER PAGO (Gabriel, 03/12/2026), abaixo dos itens: o total da NF-e do termo —
 * total bruto (qtd. comprada × custo) + ST + IPI, as mesmas contas do termo impresso. ST e IPI como
 * na NF-e de hoje. Verba e créditos não entram: não abatem a nota.
 *
 * O % AO LADO (Gabriel, 04/12/2026): ST e IPI sobre o total bruto, e embaixo a CARGA na nota — o
 * total em impostos (ST, IPI, ICMS, PIS, COFINS, CBS e IBS, `impostosDoTermo`) sobre o total a pagar.
 *
 * A LINHA "IMPOSTOS NA NOTA" É O ABRE-FECHA (Gabriel, 04/12/2026; antes era um botão "Ver impostos /
 * Ocultar impostos" embaixo do bloco, e o detalhe abria num quadro à esquerda): a linha inteira é
 * clicável, o rótulo não muda — só a seta gira —, e cada imposto desce logo abaixo dela, nas MESMAS
 * colunas de R$ e %, recuado e com um fio à esquerda: é a explicação da linha de cima. O total não se
 * repete embaixo. Uma linha por termo, aberta ou fechada à parte.
 */
function TotalAPagar({ totais, itens }: { totais: ReturnType<typeof totaisDoTermo>; itens: readonly ItemDoCarrinho[] }) {
  const [aberto, setAberto] = useState(false);
  const idDoDetalhe = useId();
  const imp = impostosDoTermo(itens);
  // Item que entrou antes da decomposição: a carga sai parcial (só o ST e o IPI dele).
  const parcial = imp.semDecomposicao > 0;
  /** Uma linha do bloco: as três colunas da grade de fora (subgrid), para os R$ e os % alinharem. */
  const LINHA = "col-span-3 grid grid-cols-subgrid items-baseline";
  const VALOR = "tabular text-right";
  const PCT = "tabular text-right text-[length:var(--fs-apoio)] text-[var(--text-secondary)]";
  const parcela = (rotulo: string, valor: number, percentual = "") => (
    <div className={LINHA}>
      <dt className="text-[var(--text-secondary)]">{rotulo}</dt>
      <dd className={VALOR}>{reais(valor)}</dd>
      <dd className={PCT}>{percentual}</dd>
    </div>
  );
  const imposto = (rotulo: string, valor: number) => (
    <div className={LINHA}>
      <dt className="pl-3 text-[var(--text-secondary)]">{rotulo}</dt>
      <dd className={VALOR}>{reais(valor)}</dd>
      <dd className={PCT}>{pct(valor, totais.totalNfe)}</dd>
    </div>
  );
  const grupo = (titulo: string) => (
    <div className="col-span-3 mt-1 first:mt-0">
      <dt className="text-[length:var(--fs-apoio)] font-semibold text-[var(--text-primary)]">{titulo}</dt>
    </div>
  );

  return (
    <dl className="mt-3 ml-auto grid w-fit grid-cols-[auto_auto_auto] gap-x-6 gap-y-1">
      {parcela("Total bruto", totais.totalBruto)}
      {/* Os dois STs (spec 2026-12-10). O de ENTRADA já está no custo de compra, logo no bruto: aparece
          para ser conferido, sem somar de novo. O de SAÍDA soma, como antes. */}
      {parcela("ST entrada (no custo)", totais.totalStEntrada, pct(totais.totalStEntrada, totais.totalBruto, 2))}
      {parcela("+ ST saída", totais.totalSt, pct(totais.totalSt, totais.totalBruto))}
      {parcela("+ IPI", totais.totalIpi, pct(totais.totalIpi, totais.totalBruto))}
      <div className={cn(LINHA, "mt-1 border-t-2 border-[var(--primary)] pt-1.5")}>
        <dt className="font-semibold">Total a pagar</dt>
        <dd className="tabular text-right text-[length:var(--fs-titulo,1.125rem)] font-bold text-[var(--primary)]">
          {reais(totais.totalNfe)}
        </dd>
        <dd />
      </div>

      {/* A linha que abre e fecha. O botão fica no rótulo (o leitor de tela anuncia "Impostos na
          nota, recolhido/expandido"), e o ::after dele cobre a linha toda: R$ e % também são clique. */}
      <div
        className={cn(
          LINHA,
          "relative -mx-2 rounded-[var(--radius-sm)] px-2 py-0.5 hover:bg-[var(--surface-3)]",
          "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-[var(--primary)]",
        )}
      >
        <dt>
          <button
            type="button"
            onClick={() => setAberto((a) => !a)}
            aria-expanded={aberto}
            aria-controls={idDoDetalhe}
            title={
              parcial
                ? "Parcial: há item que entrou antes desta conta, e dele só contam o ST e o IPI"
                : aberto
                  ? "Esconde cada imposto"
                  : "Mostra cada imposto: ST, IPI, ICMS, PIS, COFINS, CBS e IBS"
            }
            className="flex cursor-pointer items-center gap-1.5 text-left font-medium text-[var(--text-primary)] outline-none after:absolute after:inset-0"
          >
            <svg
              aria-hidden
              viewBox="0 0 12 12"
              className={cn("size-3 shrink-0 text-[var(--text-secondary)] transition-transform motion-reduce:transition-none", aberto && "rotate-90")}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4.5 2.5 8 6l-3.5 3.5" />
            </svg>
            Impostos na nota{parcial && " *"}
          </button>
        </dt>
        <dd className={VALOR}>{reais(imp.total)}</dd>
        <dd className="tabular text-right font-semibold text-[var(--text-primary)]">{pct(imp.total, totais.totalNfe)}</dd>
      </div>

      {/* O detalhe: recuado, com um fio à esquerda, nas mesmas colunas. % de cada um sobre o total a
          pagar — somados, dão a carga da linha acima. */}
      {aberto && (
        <div id={idDoDetalhe} role="group" aria-label="Cada imposto do termo" className={cn(LINHA, "ml-1.5 border-l-2 border-[var(--border-strong)] pl-2.5 gap-y-1")}>
          {grupo("Somam ao preço")}
          {imposto("ST saída", imp.st)}
          {imposto("IPI", imp.ipi)}
          {grupo("Já estão no preço")}
          {imposto("ICMS", imp.icms)}
          {imposto("PIS", imp.pis)}
          {imposto("COFINS", imp.cofins)}
          {imposto("CBS", imp.cbs)}
          {imposto("IBS estadual", imp.ibsUf)}
          {imposto("IBS municipal", imp.ibsMun)}
          {parcial && (
            <p className="col-span-3 mt-1 max-w-[24rem] text-[length:var(--fs-apoio)] text-[var(--warning)]">
              {imp.semDecomposicao === 1 ? "1 item entrou" : `${imp.semDecomposicao} itens entraram`} no carrinho antes desta conta: dele
              {imp.semDecomposicao === 1 ? "" : "s"} só contam o ST e o IPI. Adicione de novo pela grade para ver o resto.
            </p>
          )}
        </div>
      )}
    </dl>
  );
}

/**
 * O ST de um item (spec 2026-12-22-simulador-st-por-item): o R$ e, embaixo, o % sobre o total bruto do item, com as
 * casas do resumo. Sem ST, só o traço.
 */
function CelulaDoSt({ valor, base, casas, dica }: { valor: number | null; base: number; casas: 1 | 2; dica?: string }) {
  return (
    <td className={TD_NUM} title={dica}>
      {valor === null || valor === 0 ? (
        "—"
      ) : (
        <>
          {reais(valor)}
          <span className="block text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">{pct(valor, base, casas)}</span>
        </>
      )}
    </td>
  );
}

function LinhaDoItem({ item: i, onRemover }: { item: ItemDoCarrinho; onRemover: () => void }) {
  const bruto = totalBrutoDoItem(i);
  const st = stDoItem(i);
  const verba = textoDaVerba(i, {
    pct: (n) => `${QTD.format(n)}%`,
    fixa: (n) => `R$\u00a0${formatarValor4(n)}/un`,
    nenhuma: "—",
  });
  return (
    <tr className="border-b border-[var(--border)] hover:bg-[var(--surface-2)]">
      <td className={cn(TD_NUM, "text-center")}>{i.codProd}</td>
      <td className={TD}>
        {i.descricao}
        {/* A verba que passou do custo quando o item entrou (04/12/2026). Só aqui: o termo não leva. */}
        {i.verbaPassaDoCusto && (
          <span
            className="ml-2 inline-flex items-center gap-1 text-[length:var(--fs-apoio)] font-medium whitespace-nowrap text-[var(--warning)]"
            title={AVISO_VERBA_PASSA_DO_CUSTO}
          >
            <IconeAviso titulo={AVISO_VERBA_PASSA_DO_CUSTO} />
            Verba &gt; custo
          </span>
        )}
      </td>
      <td className={TD_NUM}>{QTD.format(i.qtdComprada)}</td>
      <td className={TD_NUM}>{i.qtdBonificada > 0 ? QTD.format(i.qtdBonificada) : "—"}</td>
      <td className={TD_NUM}>{formatarValor4(i.custoCompra)}</td>
      {/* Sem o `nowrap` do TD_NUM: com % e R$ juntos, quebra antes do "+" se faltar largura. */}
      <td className={cn(TD, "tabular text-right")}>{verba}</td>
      <td className={cn(TD, "text-center")}>{baseDaVerbaEmTexto(i)}</td>
      <td className={TD_NUM}>{reais(bruto)}</td>
      <CelulaDoSt
        valor={st.entrada}
        base={bruto}
        casas={2}
        dica={st.entrada === null ? "Entrou no carrinho antes desta conta. Adicione de novo pela grade para ver." : undefined}
      />
      <CelulaDoSt valor={st.saida} base={bruto} casas={1} />
      <td className={cn(TD, "text-center")}>
        <button
          type="button"
          onClick={onRemover}
          aria-label={`Remover ${i.codProd} da filial ${i.codFilial} do carrinho`}
          title="Remove este item do carrinho"
          className={cn(FOCO, "grid size-7 place-items-center rounded-[var(--radius-md)] font-semibold text-[var(--negative)] hover:bg-[var(--negative-glow)]")}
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

/** `maximo`: o tamanho que a API grava no termo (spec 2026-12-29, seção 7). */
function CampoDeTexto({ rotulo, valor, maximo, onMudar }: { rotulo: string; valor: string; maximo: number; onMudar: (v: string) => void }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">{rotulo}</span>
      <input type="text" value={valor} onChange={(e) => onMudar(e.target.value)} maxLength={maximo} className={CAMPO} />
    </label>
  );
}
