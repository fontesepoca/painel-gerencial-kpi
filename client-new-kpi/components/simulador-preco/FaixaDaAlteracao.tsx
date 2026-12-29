"use client";

import { useState } from "react";
import Link from "next/link";
import { textoDoPreco, type ItemQueNaoVoltou, type PrecoDiferente } from "@/lib/alteracaoDoPrePedido";
import type { PrePedidoCompleto } from "@/types/pre-pedido";

/**
 * O topo do modo alteração (etapa 4, spec 6.2): qual pré-pedido está sendo alterado, o [Desistir] em
 * vermelho (D11) e, embaixo, os produtos que não voltaram na consulta (D8) e os preços que não são os de
 * hoje (spec 2026-12-29, 5.2), que ficam até gravar ou desistir.
 */
export function FaixaDaAlteracao({
  prePedido,
  naoVoltaram,
  precos,
  onDesistir,
}: {
  prePedido: PrePedidoCompleto;
  naoVoltaram: ItemQueNaoVoltou[];
  precos: PrecoDiferente[];
  onDesistir: () => void;
}) {
  const filiais = [...new Set(prePedido.itens.map((i) => i.codFilial.trim()))].sort((a, b) => Number(a) - Number(b));
  return (
    <section aria-label={`Alteração do pré-pedido ${prePedido.codPrePedido}`} className="nao-imprime flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-lg)] border border-[var(--warning)] bg-[var(--warning-glow)] px-4 py-2">
        <p className="min-w-0 flex-1">
          Alterando o pré-pedido <span className="tabular font-semibold">{prePedido.codPrePedido}</span> ·{" "}
          {prePedido.codFornec} {prePedido.fornecedor} · {filiais.length === 1 ? "filial" : "filiais"}{" "}
          <span className="tabular">{filiais.join(", ")}</span>
        </p>
        <button
          type="button"
          onClick={onDesistir}
          className="inline-flex h-[var(--altura-controle)] items-center rounded-[var(--radius-md)] bg-[var(--negative)] px-4 font-semibold text-white hover:brightness-110 focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)] focus-visible:outline-none"
        >
          Desistir
        </button>
      </div>
      {naoVoltaram.length > 0 && (
        <div role="status" className="rounded-[var(--radius-md)] border border-[var(--warning)] px-4 py-2 text-[length:var(--fs-apoio)]">
          <p className="font-semibold">
            ⚠ {naoVoltaram.length === 1 ? "1 produto do pré-pedido não voltou" : `${naoVoltaram.length} produtos do pré-pedido não voltaram`}{" "}
            na consulta e não estão no carrinho da alteração:
          </p>
          <ul className="mt-1 flex flex-col gap-0.5">
            {naoVoltaram.map((n) => (
              <li key={`${n.codFilial}|${n.codProd}`} className="tabular">
                {n.codProd} {n.descricao ?? ""} (filial {n.codFilial}), {n.qtd} un. — {n.motivo}
              </li>
            ))}
          </ul>
        </div>
      )}
      {precos.length > 0 && <AvisoDosPrecos precos={precos} />}
    </section>
  );
}

/** Quantos preços o aviso mostra antes do "Ver todos". */
const PRECOS_A_VISTA = 5;

const LINK_DO_AVISO =
  "rounded-[var(--radius-sm)] underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)] focus-visible:outline-none";

/**
 * Os preços do pré-pedido que não são os de hoje (spec 2026-12-29, 5.2): qual ficou, e como usar o outro.
 * Recolhe até o título, que não some: numa janela baixa, aberto ele toma o lugar das linhas da grade.
 */
function AvisoDosPrecos({ precos }: { precos: PrecoDiferente[] }) {
  const [aberto, setAberto] = useState(true);
  const [todos, setTodos] = useState(false);
  const lista = todos ? precos : precos.slice(0, PRECOS_A_VISTA);
  return (
    <div role="status" className="rounded-[var(--radius-md)] border border-[var(--warning)] px-4 py-2 text-[length:var(--fs-apoio)]">
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold">
          ⚠ {precos.length === 1 ? "1 preço do pré-pedido é diferente do de hoje" : `${precos.length} preços do pré-pedido são diferentes dos de hoje`}{" "}
          (Custo NET, sem ST){aberto ? ":" : ""}
        </p>
        <button type="button" aria-expanded={aberto} onClick={() => setAberto((a) => !a)} className={`shrink-0 ${LINK_DO_AVISO}`}>
          {aberto ? "Recolher" : "Ver preços"}
        </button>
      </div>
      {aberto && (
        <>
          <ul className="mt-1 flex flex-col gap-0.5">
            {lista.map((p) => (
              <li key={`${p.codFilial}|${p.codProd}`} className="tabular">
                {p.codProd} {p.descricao ?? ""} (filial {p.codFilial}): {textoDoPreco(p)}
              </li>
            ))}
          </ul>
          {precos.length > PRECOS_A_VISTA && (
            <button type="button" aria-expanded={todos} onClick={() => setTodos((t) => !t)} className={`mt-1 ${LINK_DO_AVISO}`}>
              {todos ? "Ver menos" : `Ver todos (${precos.length})`}
            </button>
          )}
          {precos.some((p) => p.ficou === "gravado") && (
            <p className="mt-1 text-[var(--text-secondary)]">
              Para usar o de hoje, apague o Custo NET da linha e adicione de novo ao carrinho.
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** O pré-pedido que não pode ser alterado (spec 6.2): o porquê e o caminho de volta à lista. */
export function FaixaSemAlteracao({ numero, motivo }: { numero: number; motivo: string }) {
  return (
    <p role="alert" className="nao-imprime rounded-[var(--radius-md)] border border-[var(--negative)] bg-[var(--negative-glow)] px-4 py-3">
      O pré-pedido <span className="tabular font-semibold">{numero}</span> não pode ser alterado: {motivo}{" "}
      <Link href="/simulador-preco/pre-pedidos" className="underline underline-offset-4">
        Voltar à lista de pré-pedidos
      </Link>
    </p>
  );
}
