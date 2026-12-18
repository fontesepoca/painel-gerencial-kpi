"use client";

import { useEffect, useState } from "react";
import { ControlesDeExibicao } from "@/components/layout/ControlesDeExibicao";
import {
  ABAS_DO_GABARITO,
  CAMPOS_DO_GABARITO,
  CONTAS_DO_GABARITO,
  CORES_DO_GABARITO,
  type CampoDoGabarito,
} from "@/lib/gabaritoDoRelatorio";

/**
 * A Tabela gabarito impressa (Gabriel, 17/12/2026): o gabarito inteiro, as quatro partes na ordem das
 * abas, numa folha A4 em pé, preto no branco. Abre numa aba nova pelo "Imprimir" do painel; a caixa
 * de impressão abre sozinha, e o botão deixa imprimir de novo. Não depende da consulta nem do
 * navegador: lê o mesmo lib/gabaritoDoRelatorio.ts do painel, e a sp78 confere.
 * O portão de acesso é o layout do simulador.
 */
export default function PaginaDoGabarito() {
  // A data da emissão é a da abertura.
  const [agora] = useState(() => new Date());

  useEffect(() => {
    // Um respiro para o navegador desenhar a folha antes do diálogo.
    const t = window.setTimeout(() => window.print(), 300);
    return () => window.clearTimeout(t);
  }, []);

  const titulo = (id: string) => ABAS_DO_GABARITO.find((a) => a.id === id)?.rotulo ?? id;
  let parte = 0;

  return (
    <div className="pagina-gabarito min-h-dvh bg-[var(--bg)] text-[var(--text-primary)]">
      {/* A4 em pé, em milímetros (nome de tamanho no `size` já invalidou a regra no DRE). 15mm nos
          quatro lados: fora da faixa que a impressora não imprime. O número da página no rodapé
          (caixa de margem do @page); navegador que não a conhece sai sem ele. */}
      <style>
        {
          '@media print { @page { size: 210mm 297mm; margin: 15mm; @bottom-right { content: "Página " counter(page) " de " counter(pages); font-size: 8pt; } } }'
        }
      </style>
      <div className="nao-imprime sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-[var(--border)] bg-[var(--surface-1)] px-5 py-3">
        <h1 className="font-semibold">Tabela gabarito</h1>
        <span className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
          O gabarito inteiro, em folhas A4 em pé. Imprima ou salve em PDF.
        </span>
        <div className="ml-auto flex items-center gap-2">
          <ControlesDeExibicao />
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] bg-[var(--primary)] px-4 font-semibold whitespace-nowrap text-white hover:brightness-110 focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)] focus-visible:outline-none"
          >
            Imprimir / salvar PDF
          </button>
        </div>
      </div>

      <article className="gabarito-impresso">
        <header className="gabarito-cabecalho">
          <h1>Relatório Pré-Compra — Tabela gabarito</h1>
          <p>O que é cada campo do relatório e como se calcula · emitido em {agora.toLocaleDateString("pt-BR")}</p>
        </header>

        {(["cabecalho", "colunas", "resumo"] as const).map((aba) => (
          <section key={aba}>
            <h2>
              {++parte}. {titulo(aba)}
              {aba === "colunas" && <span> (cada coluna tem a linha 1, em cima, e a linha 2, embaixo)</span>}
            </h2>
            <TabelaDeCampos campos={CAMPOS_DO_GABARITO.filter((c) => c.aba === aba)} />
          </section>
        ))}

        <section>
          <h2>
            {++parte}. {titulo("contas")} <span>(exemplo: produto 65118, filial 7)</span>
          </h2>
          <table>
            <colgroup>
              <col style={{ width: "14%" }} />
              <col style={{ width: "28%" }} />
              <col style={{ width: "24%" }} />
              <col style={{ width: "34%" }} />
            </colgroup>
            <thead>
              <tr>
                <th>Conta</th>
                <th>Como se calcula</th>
                <th>No exemplo</th>
                <th>Por quê</th>
              </tr>
            </thead>
            <tbody>
              {CONTAS_DO_GABARITO.map((c) => (
                <tr key={c.nome}>
                  <td className="gabarito-sigla">{c.nome}</td>
                  <td>{c.conta}</td>
                  <td>{c.exemplo}</td>
                  <td>{c.porque}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section>
          <h2>
            {++parte}. {titulo("cores")}
          </h2>
          <table>
            <colgroup>
              <col style={{ width: "26%" }} />
              <col style={{ width: "24%" }} />
              <col style={{ width: "50%" }} />
            </colgroup>
            <thead>
              <tr>
                <th>Onde</th>
                <th>Cor</th>
                <th>Quando</th>
              </tr>
            </thead>
            <tbody>
              {CORES_DO_GABARITO.map((c) => (
                <tr key={`${c.onde}·${c.cor}`}>
                  <td>{c.onde}</td>
                  <td>
                    <span className="gabarito-cor">
                      {c.tons.length === 0 ? (
                        <span aria-hidden className="gabarito-amostra" />
                      ) : (
                        c.tons.map((tom) => (
                          <span key={tom} aria-hidden className="gabarito-amostra" style={{ background: tom }} />
                        ))
                      )}
                      {c.cor}
                    </span>
                  </td>
                  <td>{c.quando}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </article>
    </div>
  );
}

function TabelaDeCampos({ campos }: { campos: readonly CampoDoGabarito[] }) {
  return (
    <table>
      <colgroup>
        <col style={{ width: "14%" }} />
        <col style={{ width: "24%" }} />
        <col style={{ width: "62%" }} />
      </colgroup>
      <thead>
        <tr>
          <th>Campo</th>
          <th>O que é</th>
          <th>Como se lê / se calcula</th>
        </tr>
      </thead>
      <tbody>
        {campos.map((c, i) => (
          <tr key={`${i}·${c.campo}`}>
            <td className="gabarito-sigla">
              {c.campo}
              {c.linha !== null && <small>linha {c.linha}</small>}
            </td>
            <td>{c.significado}</td>
            <td>{c.explicacao}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
