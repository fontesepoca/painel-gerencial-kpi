"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { formatarValor4 } from "@/lib/formato";
import type { ItemDoCarrinho } from "@/lib/carrinho";
import { avisoDePrazo, mensagemDeFalha, motivoDeBloqueio, pedidoDeGravacao, repetidos, rotuloDoBotao, type FornecedorDoCarrinho } from "@/lib/prePedido";
import { useGravarPrePedido } from "@/hooks/useGravarPrePedido";
import { ApiError } from "@/services/apiClient";
import { usePlanosDePagamento } from "@/hooks/usePlanosDePagamento";
import type { DiferencaDoItem } from "@/types/pre-pedido";

/**
 * O quadro "Gravar pré-pedido" de UM fornecedor (spec 2026-12-11-simulador-gravar-pre-pedido, seção 6).
 * Junta todos os termos do fornecedor (filiais, regiões, cenários) num pré-pedido só (D1). Quem
 * confere e grava é a API (D12): o quadro mostra o que ela devolveu.
 *
 * `<dialog>` com `showModal`, como o `QuadroLimpar`: o navegador prende o foco e cuida do Esc. Sem
 * rolagem: largo, com as observações em linhas curtas.
 */

const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";
const BOTAO_NEUTRO = cn(
  FOCO,
  "h-[var(--altura-controle)] rounded-[var(--radius-md)] border border-[var(--border-strong)] px-4 text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]",
);
const BOTAO_PRIMARIO = cn(
  FOCO,
  "h-[var(--altura-controle)] rounded-[var(--radius-md)] bg-[var(--primary)] px-4 font-semibold whitespace-nowrap text-white",
  "hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100",
);
const CAMPO = cn(
  FOCO,
  "h-[var(--altura-controle)] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-2 text-[var(--text-primary)]",
);
const TAMANHO_OBS = 100;

const NOME_DO_CAMPO: Record<DiferencaDoItem["campo"], string> = {
  custo: "Custo com ST",
  net: "NET sem ST",
  stEntrada: "ST entrada",
  vlIpi: "IPI",
};

/** "7", "7 e 27", "7, 12 e 27". */
function listaDeFiliais(itens: ItemDoCarrinho[]): string {
  const f = [...new Set(itens.map((i) => i.codFilial))].sort((a, b) => Number(a) - Number(b));
  return f.length <= 1 ? (f[0] ?? "") : `${f.slice(0, -1).join(", ")} e ${f[f.length - 1]}`;
}

type Tela =
  | { tipo: "formulario" }
  | { tipo: "mudou"; diferencas: DiferencaDoItem[] }
  | { tipo: "repetido"; grupos: ItemDoCarrinho[][] };

export function QuadroPrePedido({
  fornecedor,
  base,
  onGravado,
  onFechar,
  alteracao,
}: {
  fornecedor: FornecedorDoCarrinho;
  base: { id: string; rotulo: string };
  /** Gravou: quem chama tira o fornecedor do carrinho (D14) e mostra o número. */
  onGravado: (codPrePedido: number, posicao: string) => void;
  onFechar: () => void;
  /**
   * Etapa 4 (spec 2026-12-14, 6.2): a gravação da ALTERAÇÃO do pré-pedido `numero`. O quadro já vem
   * com o plano e as observações dele, e o pedido leva `substitui`. `onMexido`: a pessoa mudou o
   * plano ou uma observação (D12).
   */
  alteracao?: { numero: number; codPlPag: number; obs: string[]; onMexido: () => void };
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  // A alteração é presa quando o quadro abre (revisão final, Important 1): uma mudança na página com o
  // quadro aberto não pode mandar a gravação sem o `substitui` e deixar o antigo 'L'.
  const [alteracaoFixa] = useState(alteracao);
  const planos = usePlanosDePagamento(base.id, fornecedor.codFornec);
  const gravar = useGravarPrePedido();

  // O plano começa no do cadastro do fornecedor (D5), assim que a lista chega; a escolha da pessoa vale depois.
  const [escolhido, setEscolhido] = useState<number | null>(null);
  const padrao = planos.data?.codParcelaDoFornecedor ?? null;
  // Na alteração, o plano do pré-pedido (se ainda está na lista); senão, o do cadastro.
  const doPrePedido =
    alteracaoFixa && planos.data?.planos.some((p) => p.codigo === alteracaoFixa.codPlPag) ? alteracaoFixa.codPlPag : null;
  const planoAtual = escolhido ?? doPrePedido ?? (planos.data?.planos.some((p) => p.codigo === padrao) ? padrao : null);
  const plano = planos.data?.planos.find((p) => p.codigo === planoAtual);

  const [obs, setObs] = useState(() => [0, 1, 2].map((i) => alteracaoFixa?.obs[i] ?? ""));
  const [tela, setTela] = useState<Tela>({ tipo: "formulario" });

  useEffect(() => {
    dialogo.current?.showModal();
  }, []);

  const bloqueio = motivoDeBloqueio(fornecedor.itens);
  const aviso = avisoDePrazo(fornecedor.prazos, plano);
  const enviando = gravar.isPending;
  const podeGravar = !enviando && bloqueio === null && planoAtual !== null;

  // Trava síncrona contra o clique duplo: o isPending chega ao botão um ciclo depois, e dois cliques
  // nesse intervalo gravariam dois pré-pedidos (revisão final, 11/12/2026). Só solta se não gravou.
  const enviado = useRef(false);
  const enviar = () => {
    if (enviado.current) return;
    if (!podeGravar || planoAtual === null) return;
    enviado.current = true;
    const pedido = pedidoDeGravacao(base.id, fornecedor.itens, fornecedor.codFornec, planoAtual, obs);
    gravar.mutate(alteracaoFixa ? { ...pedido, substitui: alteracaoFixa.numero } : pedido, {
      onSuccess: (r) => {
        if (r.tipo === "gravado") {
          onGravado(r.codPrePedido, r.posicao);
          return;
        }
        enviado.current = false;
        if (r.tipo === "mudou") setTela({ tipo: "mudou", diferencas: r.diferencas });
        else setTela({ tipo: "repetido", grupos: repetidos(fornecedor.itens) });
      },
      onError: () => {
        enviado.current = false;
      },
    });
  };

  const n = fornecedor.itens.length;

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        e.preventDefault();
        // Durante o envio o quadro fica: fechar no meio deixaria a pessoa sem saber se gravou.
        if (!enviando) onFechar();
      }}
      className="m-auto w-[min(46rem,calc(100vw-2rem))] rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--surface-1)] p-0 text-[var(--text-primary)] shadow-[var(--shadow-modal)] backdrop:bg-black/50"
    >
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-[var(--border)] px-5 py-4">
        <h2 id={idTitulo} className="text-[length:var(--fs-base)] font-semibold">
          {alteracaoFixa ? `Gravar alteração do ${alteracaoFixa.numero}` : "Gravar pré-pedido"}
        </h2>
        <span className="ml-auto text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">Base: {base.rotulo}</span>
        <p className="w-full text-[var(--text-secondary)]">
          <span className="text-[var(--text-primary)]">
            Fornecedor {fornecedor.codFornec} · {fornecedor.fornecedor}
          </span>
          <span className="tabular">
            {" "}
            — {n === 1 ? "1 item" : `${n} itens`} · {listaDeFiliais(fornecedor.itens).includes(" e ") ? "filiais" : "filial"}{" "}
            {listaDeFiliais(fornecedor.itens)}
          </span>
        </p>
      </header>

      {tela.tipo === "formulario" && (
        <div className="flex flex-col gap-3 px-5 py-4">
          {bloqueio && (
            <p role="alert" className="rounded-[var(--radius-md)] border border-[var(--negative)] bg-[var(--negative-glow)] px-3 py-2">
              {bloqueio}
            </p>
          )}

          <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2">
            <label htmlFor={`${idTitulo}-plano`} className="text-[var(--text-secondary)]">
              Plano de pagamento
            </label>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <select
                id={`${idTitulo}-plano`}
                value={planoAtual ?? ""}
                disabled={planos.isPending || planos.isError || enviando}
                onChange={(e) => {
                  setEscolhido(e.target.value === "" ? null : Number(e.target.value));
                  alteracaoFixa?.onMexido();
                }}
                className={cn(CAMPO, "w-auto min-w-56")}
              >
                <option value="">{planos.isPending ? "Carregando…" : "Escolha o plano"}</option>
                {planos.data?.planos.map((p) => (
                  <option key={p.codigo} value={p.codigo}>
                    {p.codigo} - {p.descricao}
                    {p.codigo === padrao ? " (do fornecedor)" : ""}
                  </option>
                ))}
              </select>
              <span className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
                Prazo no termo: {fornecedor.prazos.length === 0 ? "não informado" : fornecedor.prazos.join("; ")}
              </span>
            </div>
          </div>
          {planos.isError && (
            <p role="alert" className="text-[var(--negative)]">
              Não foi possível carregar os planos: {planos.error.message}
            </p>
          )}
          {aviso && (
            <p className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--warning)] bg-[var(--warning-glow)] px-3 py-2">
              <span aria-hidden>⚠</span> {aviso}
            </p>
          )}

          {obs.map((o, i) => (
            <div key={i} className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3">
              <label htmlFor={`${idTitulo}-obs${i}`} className="text-[var(--text-secondary)]">
                Observação {i + 1}
              </label>
              <input
                id={`${idTitulo}-obs${i}`}
                value={o}
                maxLength={TAMANHO_OBS}
                disabled={enviando}
                onChange={(e) => {
                  setObs((atual) => atual.map((x, j) => (j === i ? e.target.value : x)));
                  alteracaoFixa?.onMexido();
                }}
                className={CAMPO}
              />
              <span className="tabular w-14 text-right text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
                {o.length}/{TAMANHO_OBS}
              </span>
            </div>
          ))}

          {/* Gabriel, 11/12/2026: as condições do termo não vão ao banco e saem do carrinho com os itens (D14). */}
          <p className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
            Depois de gravar, os itens e os termos deste fornecedor saem do carrinho. Emita o termo antes, se precisar dele.
          </p>

          {gravar.isError && (
            <p role="alert" className="rounded-[var(--radius-md)] border border-[var(--negative)] bg-[var(--negative-glow)] px-3 py-2">
              {mensagemDeFalha(gravar.error instanceof ApiError ? gravar.error.status : 0, gravar.error.message)}
            </p>
          )}
        </div>
      )}

      {tela.tipo === "mudou" && (
        <div className="flex flex-col gap-3 px-5 py-4">
          <p role="alert" className="rounded-[var(--radius-md)] border border-[var(--warning)] bg-[var(--warning-glow)] px-3 py-2">
            <b>Nada foi gravado.</b> Os valores do banco mudaram desde que estes itens entraram no carrinho. Remova os itens
            abaixo e adicione de novo pela grade.
          </p>
          <table className="w-full text-[length:var(--fs-apoio)]">
            <thead>
              <tr className="text-[var(--text-secondary)]">
                <th className="px-2 py-1 text-left font-medium">Produto</th>
                <th className="px-2 py-1 text-left font-medium">Filial</th>
                <th className="px-2 py-1 text-left font-medium">Campo</th>
                <th className="px-2 py-1 text-right font-medium">No carrinho</th>
                <th className="px-2 py-1 text-right font-medium">Hoje</th>
              </tr>
            </thead>
            <tbody>
              {tela.diferencas.map((d) => (
                <tr key={`${d.codProd}|${d.codFilial}|${d.campo}`} className="border-t border-[var(--border)]">
                  <td className="tabular px-2 py-1">{d.codProd}</td>
                  <td className="tabular px-2 py-1">{d.codFilial}</td>
                  <td className="px-2 py-1">{NOME_DO_CAMPO[d.campo]}</td>
                  <td className="tabular px-2 py-1 text-right">{formatarValor4(d.carrinho)}</td>
                  <td className="tabular px-2 py-1 text-right">{formatarValor4(d.hoje)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tela.tipo === "repetido" && (
        <div className="flex flex-col gap-3 px-5 py-4">
          <p role="alert" className="rounded-[var(--radius-md)] border border-[var(--warning)] bg-[var(--warning-glow)] px-3 py-2">
            <b>Nada foi gravado.</b> O pré-pedido aceita um produto por filial. Remova do carrinho o que não quer.
          </p>
          <table className="w-full text-[length:var(--fs-apoio)]">
            <thead>
              <tr className="text-[var(--text-secondary)]">
                <th className="px-2 py-1 text-left font-medium">Produto</th>
                <th className="px-2 py-1 text-left font-medium">Filial</th>
                <th className="px-2 py-1 text-left font-medium">Região</th>
                <th className="px-2 py-1 text-left font-medium">Cenário</th>
                <th className="px-2 py-1 text-right font-medium">Qtd.</th>
              </tr>
            </thead>
            <tbody>
              {tela.grupos.flat().map((i) => (
                <tr key={i.chave} className="border-t border-[var(--border)]">
                  <td className="tabular px-2 py-1">{i.codProd}</td>
                  <td className="tabular px-2 py-1">{i.codFilial}</td>
                  <td className="px-2 py-1">{i.nomeRegiao}</td>
                  <td className="px-2 py-1">{i.cenario.rotulo}</td>
                  <td className="tabular px-2 py-1 text-right">{i.qtdComprada}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <footer className="flex justify-end gap-2 border-t border-[var(--border)] px-5 py-3">
        <button type="button" onClick={onFechar} disabled={enviando} className={BOTAO_NEUTRO}>
          {tela.tipo === "formulario" ? "Cancelar" : "Fechar"}
        </button>
        {tela.tipo === "formulario" && (
          <button
            type="button"
            onClick={enviar}
            disabled={!podeGravar}
            title={bloqueio ?? (planoAtual === null ? "Escolha o plano de pagamento" : undefined)}
            className={BOTAO_PRIMARIO}
          >
            {enviando ? "Gravando…" : alteracaoFixa ? `Gravar alteração do ${alteracaoFixa.numero}` : rotuloDoBotao(base)}
          </button>
        )}
      </footer>
    </dialog>
  );
}
