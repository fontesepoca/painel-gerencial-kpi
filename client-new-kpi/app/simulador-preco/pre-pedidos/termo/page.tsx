"use client";

import { Suspense, useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { BarraDaImpressao } from "@/components/simulador-preco/BarraDaImpressao";
import { TermoDeNegociacao } from "@/components/simulador-preco/TermoDeNegociacao";
import { useSessao } from "@/hooks/useSessao";
import { useTermoDoPrePedido } from "@/hooks/useTermoDoPrePedido";
import { faixaDoTermo, montarTermosGravados, tituloDosTermos } from "@/lib/termoDeNegociacao";

/**
 * Os termos de negociação GRAVADOS com um pré-pedido, prontos para imprimir ou salvar em PDF (spec
 * 2026-12-29-simulador-alterar-com-as-escolhas-e-termo-gravado, seção 9). Abre numa aba nova pelo "Imprimir ▾ → Termo
 * de negociação" da consulta, com `?numero=N`. É o papel de `/simulador-preco/termo`, com outra origem: o banco, e não
 * o carrinho. A API só devolve o pré-pedido com item numa filial do token. O portão de acesso é o layout do simulador.
 */
export default function PaginaDoTermoGravado() {
  return (
    <Suspense fallback={null}>
      <TermoGravado />
    </Suspense>
  );
}

/** O número de `?numero=`: inteiro positivo, ou nulo. */
function numeroDaUrl(texto: string | null): number | null {
  if (!texto || !/^\d{1,12}$/.test(texto)) return null;
  const n = Number(texto);
  return n > 0 ? n : null;
}

function TermoGravado() {
  const numero = numeroDaUrl(useSearchParams().get("numero"));
  const { data: usuario } = useSessao();
  const consulta = useTermoDoPrePedido(usuario?.base.id ?? null, numero);
  const dados = consulta.data;
  const termos = useMemo(() => (dados && dados.motivo === null ? montarTermosGravados(dados) : []), [dados]);
  const faixa = dados ? faixaDoTermo(dados.posicao) : null;

  // Imprime sozinho UMA vez, quando os termos chegam; o botão imprime de novo.
  const pronto = termos.length > 0;
  const jaImprimiu = useRef(false);
  useEffect(() => {
    if (!pronto || jaImprimiu.current) return;
    jaImprimiu.current = true;
    // Um respiro para o navegador desenhar as folhas antes do diálogo.
    const t = window.setTimeout(() => window.print(), 300);
    return () => window.clearTimeout(t);
  }, [pronto]);

  const aviso =
    numero === null
      ? "Número de pré-pedido inválido no endereço."
      : consulta.isPending
        ? `Carregando o termo do pré-pedido ${numero}…`
        : consulta.isError
          ? consulta.error.message
          : (dados?.motivo ?? `Pré-pedido ${numero}: ${termos.length === 1 ? "1 termo" : `${termos.length} termos`}, um por folha.`);

  return (
    <div className="pagina-termo min-h-dvh bg-[var(--bg)] text-[var(--text-primary)]">
      {/* A mesma folha do termo do carrinho: A4 em pé, 18mm nos quatro lados (o porquê está em simulador-preco/termo). */}
      <style>{"@media print { @page { size: 210mm 297mm; margin: 18mm; } }"}</style>
      <BarraDaImpressao
        titulo="Termo de negociação"
        tituloDaAba={numero === null ? "Termo de negociação" : `${tituloDosTermos(termos)} - Pré-pedido ${numero}`}
        voltar={{ rotulo: "Voltar aos pré-pedidos", href: "/simulador-preco/pre-pedidos" }}
        podeImprimir={pronto}
        aviso={aviso}
      />
      <div className="termo-folhas">
        {termos.map((t) => (
          <TermoDeNegociacao key={t.chave} termo={t} faixa={faixa} />
        ))}
      </div>
    </div>
  );
}
