"use client";

import Link from "next/link";
import type { ItemQueNaoVoltou } from "@/lib/alteracaoDoPrePedido";
import type { PrePedidoCompleto } from "@/types/pre-pedido";

/**
 * O topo do modo alteração (etapa 4, spec 6.2): qual pré-pedido está sendo alterado, o [Desistir] em
 * vermelho (D11) e, embaixo, os produtos que não voltaram na consulta (D8), que ficam até gravar ou
 * desistir.
 */
export function FaixaDaAlteracao({
  prePedido,
  naoVoltaram,
  onDesistir,
}: {
  prePedido: PrePedidoCompleto;
  naoVoltaram: ItemQueNaoVoltou[];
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
    </section>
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
