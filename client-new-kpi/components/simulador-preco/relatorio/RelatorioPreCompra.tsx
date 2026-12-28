"use client";

import { createPortal } from "react-dom";
import type { Folha } from "@/lib/relatorioPreCompra";
import type { ResumoDoFornecedor as Resumo } from "@/types/simulador-preco";
import { BlocoDoProduto } from "@/components/simulador-preco/relatorio/BlocoDoProduto";
import { ResumoDoFornecedor } from "@/components/simulador-preco/relatorio/ResumoDoFornecedor";
import { CabecalhoDoRelatorio, type CenarioNoPapel } from "@/components/simulador-preco/relatorio/CabecalhoDoRelatorio";
import { MARGEM_LATERAL_MM, rotulosDosMeses } from "@/components/simulador-preco/relatorio/formatoDoPapel";

/**
 * O Relatório Pré-Compra no papel (spec 2026-12-15): as folhas, no desenho da 9815.
 *
 * Desenhado FORA da grade, num portal no fim do `<body>`: com a classe `imprimindo-relatorio` no
 * `<html>`, o CSS de impressão esconde tudo o mais e mostra só isto. Na tela nunca aparece. A regra
 * `@page` daqui (A4 deitada) vem depois da que a grade escreve no `beforeprint` (`useEscalaDeImpressao`)
 * e por isso vale. Sempre claro: o papel não tem tema.
 *
 * Só é montado depois do clique em Imprimir (nunca no servidor), então o `document` existe.
 */
export function RelatorioPreCompra({
  folhas,
  resumos,
  cenario,
  emissao,
  regiao,
}: {
  folhas: Folha[];
  /** O resumo de cada fornecedor (spec 2026-12-18); os pedaços de cada folha apontam para ele. */
  resumos: Resumo[];
  cenario: CenarioNoPapel;
  emissao: Date;
  regiao: string;
}) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="relatorio-pre-compra">
      <style>{`@media print { @page { size: 297mm 210mm; margin: 8mm ${MARGEM_LATERAL_MM}mm; } }`}</style>
      {folhas.map((folha) => (
        <section
          key={folha.numero}
          className="rpc-folha"
          // O respiro desta folha (os mm a mais por linha dupla) e o vão acima de cada produto (a
          // sobra depois do respiro): os produtos ocupam a altura.
          style={{ "--rpc-respiro": `${folha.respiro}mm`, "--rpc-vao": `${folha.vao}mm`, "--rpc-aperto": String(folha.aperto) } as React.CSSProperties}
        >
          <CabecalhoDoRelatorio folha={folha} cenario={cenario} emissao={emissao} regiao={regiao} />
          {folha.produtos.map((produto, i) => (
            <BlocoDoProduto
              key={`${produto.codFornec}-${produto.codProd}`}
              produto={produto}
              meses={rotulosDosMeses(emissao)}
              cenario={cenario.rotulo}
              forte={i % 2 === 1}
            />
          ))}
          {folha.pedacosDoResumo.map((pedaco) => (
            <ResumoDoFornecedor
              key={`${pedaco.codFornec}-${pedaco.bloco}-${pedaco.inicio}`}
              pedaco={pedaco}
              resumo={resumos.find((r) => r.codFornec === pedaco.codFornec)}
              emissao={emissao}
            />
          ))}
        </section>
      ))}
    </div>,
    document.body,
  );
}
