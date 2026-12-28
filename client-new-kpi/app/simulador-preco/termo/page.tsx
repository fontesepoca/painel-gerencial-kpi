"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BarraDaImpressao } from "@/components/simulador-preco/BarraDaImpressao";
import { TermoDeNegociacao } from "@/components/simulador-preco/TermoDeNegociacao";
import { useCarrinho } from "@/hooks/useCarrinho";
import { usePartesDoTermo } from "@/hooks/usePartesDoTermo";
import { useSessao } from "@/hooks/useSessao";
import { montarTermos, tituloDosTermos } from "@/lib/termoDeNegociacao";

/**
 * Os Termos de Negociação da pré-compra, prontos para imprimir ou salvar em PDF (spec
 * 2026-12-03-pre-compra-carrinho-e-termo, 5.4). Abre numa aba nova pelo "Emitir termo" do
 * carrinho e lê o MESMO carrinho do navegador; não o esvazia.
 *
 * As partes (razão social, CNPJ, IE, endereço) vêm da API na hora (`/partes`). Se ela falhar, o
 * termo sai assim mesmo, com `[ ]` para preencher à mão. A impressão abre sozinha quando as partes
 * chegam (ou falham); o botão deixa imprimir de novo. O portão de acesso é o layout do simulador.
 */
export default function PaginaDoTermo() {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id ?? null;
  const { carrinho, pronto } = useCarrinho(baseId, usuario?.matricula ?? null);
  // A data do termo é a da abertura: número, emissão e "local, data" não mudam a cada render.
  const [agora] = useState(() => new Date());

  const partes = usePartesDoTermo(baseId, carrinho, pronto);

  const termos = useMemo(
    () => montarTermos(carrinho, partes.data ?? null, usuario?.nome ?? "", agora),
    [carrinho, partes.data, usuario?.nome, agora],
  );

  // Imprime sozinho UMA vez, quando as partes resolvem (com ou sem sucesso).
  const resolvido = pronto && termos.length > 0 && (partes.isSuccess || partes.isError);
  const jaImprimiu = useRef(false);
  useEffect(() => {
    if (!resolvido || jaImprimiu.current) return;
    jaImprimiu.current = true;
    // Um respiro para o navegador desenhar as folhas antes do diálogo.
    const t = window.setTimeout(() => window.print(), 300);
    return () => window.clearTimeout(t);
  }, [resolvido]);

  return (
    <div className="pagina-termo min-h-dvh bg-[var(--bg)] text-[var(--text-primary)]">
      {/* A folha é sempre A4 em pé, em milímetros (nome de tamanho no `size` já invalidou a regra
          no DRE). MARGEM DE 18mm NOS QUATRO LADOS (03/12/2026): com os 12mm laterais do @page
          global, o termo saiu com as bordas cortadas NO PAPEL (o PDF vinha inteiro): o texto
          justificado vai de lado a lado e entra na faixa que a impressora não imprime. 18mm é o
          que o DRE já usa em cima e embaixo pelo mesmo motivo. Este `<style>` vem depois do
          globals.css no documento, então a margem dele vence a global só nesta página. As tabelas
          cabem nos 174mm que sobram (medido com o termo do sp35). */}
      <style>{"@media print { @page { size: 210mm 297mm; margin: 18mm; } }"}</style>
      <BarraDaImpressao
        titulo="Termos de negociação"
        tituloDaAba={tituloDosTermos(termos)}
        voltar={{ rotulo: "Voltar ao carrinho", href: "/simulador-preco" }}
        podeImprimir={termos.length > 0}
        aviso={
          !pronto
            ? "Carregando a sessão…"
            : termos.length === 0
              ? "O carrinho está vazio."
              : partes.isPending
                ? "Buscando razão social, CNPJ e endereço das partes…"
                : partes.isError
                  ? "Não foi possível buscar os dados das partes: os campos saem [ ] para preencher à mão."
                  : `${termos.length === 1 ? "1 termo" : `${termos.length} termos`}, um por folha.`
        }
      />

      {pronto && termos.length === 0 ? (
        <p className="nao-imprime mx-auto mt-16 max-w-xl text-center text-[var(--text-secondary)]">
          Nada para emitir: o carrinho está vazio. Volte ao simulador e adicione produtos pelo quadro do produto.
        </p>
      ) : (
        <div className="termo-folhas">
          {termos.map((t) => (
            <TermoDeNegociacao key={t.chave} termo={t} />
          ))}
        </div>
      )}
    </div>
  );
}
