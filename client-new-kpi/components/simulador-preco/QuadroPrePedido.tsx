"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { formatarValor4 } from "@/lib/formato";
import type { Carrinho, ItemDoCarrinho } from "@/lib/carrinho";
import { termosDoPedido } from "@/lib/termoGravado";
import {
  avisosDePrazo, mensagemDeFalha, motivoDeBloqueio, pedidoDeGravacao, planoInicialDaFilial, repetidos, rotuloDoBotao,
  type FornecedorDoCarrinho,
} from "@/lib/prePedido";
import { useGravarPrePedido } from "@/hooks/useGravarPrePedido";
import { ApiError } from "@/services/apiClient";
import { usePlanosDePagamento } from "@/hooks/usePlanosDePagamento";
import type { DiferencaDoItem, PrazoDaFilial } from "@/types/pre-pedido";

/**
 * O quadro "Gravar pré-pedido" de UM fornecedor (spec 2026-12-11-simulador-gravar-pre-pedido, seção 6).
 * Junta todos os termos do fornecedor (filiais, regiões, cenários) num pré-pedido só (D1). Quem
 * confere e grava é a API (D12): o quadro mostra o que ela devolveu.
 *
 * `<dialog>` com `showModal`, como o `QuadroLimpar`: o navegador prende o foco e cuida do Esc. Sem
 * rolagem: largo, com as observações em linhas curtas.
 *
 * Prazo por filial (spec 2026-12-16): um plano por filial. Com uma filial, o quadro de sempre (P6); com
 * mais de 4, as filiais vão para 2 colunas e o quadro alarga, para não rolar.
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
  condicoes,
  base,
  onGravado,
  onFechar,
  alteracao,
}: {
  fornecedor: FornecedorDoCarrinho;
  /** As condições dos termos do carrinho: vão gravadas com o pré-pedido (spec 2026-12-29). */
  condicoes: Carrinho["condicoes"];
  base: { id: string; rotulo: string };
  /** Gravou: quem chama tira o fornecedor do carrinho (D14) e mostra o número. */
  onGravado: (codPrePedido: number, posicao: string) => void;
  onFechar: () => void;
  /**
   * Etapa 4 (spec 2026-12-14, 6.2): a gravação da ALTERAÇÃO do pré-pedido `numero`. O quadro já vem
   * com os planos e as observações dele, e o pedido leva `substitui`. `onMexido`: a pessoa mudou um
   * plano ou uma observação (D12). `prazos` vazio: pré-pedido sem planos por filial, vale o `codPlPag` (P5).
   */
  alteracao?: { numero: number; codPlPag: number; prazos: PrazoDaFilial[]; obs: string[]; onMexido: () => void };
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  // A alteração é presa quando o quadro abre (revisão final, Important 1): uma mudança na página com o
  // quadro aberto não pode mandar a gravação sem o `substitui` e deixar o antigo 'L'.
  const [alteracaoFixa] = useState(alteracao);
  const planos = usePlanosDePagamento(base.id, fornecedor.codFornec);
  const gravar = useGravarPrePedido();

  // O plano de cada filial começa em planoInicialDaFilial (P7: o gravado na alteração, senão o do cadastro do
  // fornecedor, D5), assim que a lista chega; a escolha da pessoa vale depois. "Escolha o plano" volta ao inicial.
  const [escolhidos, setEscolhidos] = useState<Record<string, number>>({});
  const padrao = planos.data?.codParcelaDoFornecedor ?? null;
  const listaDePlanos = planos.data?.planos ?? [];
  const filiais = fornecedor.filiais;
  const planoDaFilial = (codFilial: string): number | null =>
    escolhidos[codFilial] ?? planoInicialDaFilial(codFilial, alteracaoFixa, padrao, listaDePlanos);
  const semPlano = filiais.find((f) => planoDaFilial(f.codFilial) === null)?.codFilial;

  const [obs, setObs] = useState(() => [0, 1, 2].map((i) => alteracaoFixa?.obs[i] ?? ""));
  const [tela, setTela] = useState<Tela>({ tipo: "formulario" });

  useEffect(() => {
    dialogo.current?.showModal();
  }, []);

  const bloqueio = motivoDeBloqueio(fornecedor.itens);
  const avisos = avisosDePrazo(filiais, (f) => listaDePlanos.find((p) => p.codigo === planoDaFilial(f)));
  const enviando = gravar.isPending;
  const podeGravar = !enviando && bloqueio === null && filiais.length > 0 && semPlano === undefined;
  const motivoSemPlano =
    semPlano === undefined ? undefined : filiais.length > 1 ? `Escolha o plano de pagamento da filial ${semPlano}` : "Escolha o plano de pagamento";

  // Trava síncrona contra o clique duplo: o isPending chega ao botão um ciclo depois, e dois cliques
  // nesse intervalo gravariam dois pré-pedidos (revisão final, 11/12/2026). Só solta se não gravou.
  const enviado = useRef(false);
  const enviar = () => {
    const prazos = filiais.flatMap((f) => {
      const codPlPag = planoDaFilial(f.codFilial);
      return codPlPag === null ? [] : [{ codFilial: f.codFilial, codPlPag }];
    });
    if (enviado.current) return;
    if (!podeGravar || prazos.length !== filiais.length) return;
    enviado.current = true;
    const termos = termosDoPedido(fornecedor.itens, condicoes, new Date());
    const pedido = pedidoDeGravacao(base.id, fornecedor.itens, fornecedor.codFornec, prazos, obs, termos);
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
  const emColunas = filiais.length > 4;

  const seletor = (codFilial: string, id: string) => (
    <select
      id={id}
      value={planoDaFilial(codFilial) ?? ""}
      disabled={planos.isPending || planos.isError || enviando}
      onChange={(e) => {
        const valor = e.target.value;
        setEscolhidos((atual) => {
          const { [codFilial]: _antes, ...resto } = atual;
          return valor === "" ? resto : { ...resto, [codFilial]: Number(valor) };
        });
        alteracaoFixa?.onMexido();
      }}
      className={cn(CAMPO, "w-auto min-w-56")}
    >
      <option value="">{planos.isPending ? "Carregando…" : "Escolha o plano"}</option>
      {listaDePlanos.map((p) => (
        <option key={p.codigo} value={p.codigo}>
          {p.codigo} - {p.descricao}
          {p.codigo === padrao ? " (do fornecedor)" : ""}
        </option>
      ))}
    </select>
  );
  const prazoNoTermo = (prazos: string[]) => (
    <span className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
      Prazo no termo: {prazos.length === 0 ? "não informado" : prazos.join("; ")}
    </span>
  );

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        e.preventDefault();
        // Durante o envio o quadro fica: fechar no meio deixaria a pessoa sem saber se gravou.
        if (!enviando) onFechar();
      }}
      className={cn(
        emColunas ? "w-[min(72rem,calc(100vw-2rem))]" : "w-[min(46rem,calc(100vw-2rem))]",
        "m-auto rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--surface-1)] p-0 text-[var(--text-primary)] shadow-[var(--shadow-modal)] backdrop:bg-black/50",
      )}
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

          {filiais.length <= 1 ? (
            <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2">
              <label htmlFor={`${idTitulo}-plano`} className="text-[var(--text-secondary)]">
                Plano de pagamento
              </label>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {seletor(filiais[0]?.codFilial ?? "", `${idTitulo}-plano`)}
                {prazoNoTermo(fornecedor.prazos)}
              </div>
            </div>
          ) : (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-[var(--text-secondary)]">Plano de pagamento por filial</legend>
              <div className={cn("grid gap-x-8 gap-y-2", emColunas && "grid-cols-2")}>
                {filiais.map((f) => (
                  <div key={f.codFilial} className="grid grid-cols-[4.5rem_1fr] items-center gap-x-3">
                    <label htmlFor={`${idTitulo}-plano-${f.codFilial}`} className="tabular text-[var(--text-secondary)]">
                      Filial {f.codFilial}
                    </label>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      {seletor(f.codFilial, `${idTitulo}-plano-${f.codFilial}`)}
                      {prazoNoTermo(f.prazos)}
                    </div>
                  </div>
                ))}
              </div>
            </fieldset>
          )}
          {planos.isError && (
            <p role="alert" className="text-[var(--negative)]">
              Não foi possível carregar os planos: {planos.error.message}
            </p>
          )}
          {avisos.map((aviso) => (
            <p
              key={aviso}
              className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--warning)] bg-[var(--warning-glow)] px-3 py-2"
            >
              <span aria-hidden>⚠</span> {aviso}
            </p>
          ))}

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

          {/* Os itens e as condições saem do carrinho (D14); desde 30/12/2026 o termo fica gravado (spec 2026-12-29). */}
          <p className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
            Depois de gravar, os itens deste fornecedor saem do carrinho. O termo de negociação fica gravado com o pré-pedido: imprima pela consulta.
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
            title={bloqueio ?? motivoSemPlano}
            className={BOTAO_PRIMARIO}
          >
            {enviando ? "Gravando…" : alteracaoFixa ? `Gravar alteração do ${alteracaoFixa.numero}` : rotuloDoBotao(base)}
          </button>
        )}
      </footer>
    </dialog>
  );
}
