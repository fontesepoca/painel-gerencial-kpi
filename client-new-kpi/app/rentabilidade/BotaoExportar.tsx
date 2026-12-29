"use client";

import { useEffect, useRef, useState } from "react";
import { IconeExportar } from "@/components/dre-gerencial/MenuExportar";
import { cn } from "@/lib/cn";
import { avisoDePlanilhaGrande, exportarRentabilidade, type ContextoDaExportacao } from "@/lib/rentabilidade/exportar";
import type { ResultadoRentabilidade } from "@/types/rentabilidade";

/** Antes disso o progresso não aparece: numa planilha pequena ele só piscaria. */
const ESPERA_DO_PROGRESSO_MS = 400;

/**
 * Resolve depois de o navegador pintar o que está pendente. O temporizador cobre a aba em segundo
 * plano, onde o `requestAnimationFrame` não roda.
 */
function proximaPintura(): Promise<void> {
  return new Promise((resolver) => {
    requestAnimationFrame(() => setTimeout(resolver, 0));
    setTimeout(resolver, 100);
  });
}

/**
 * O Exportar da barra, no desenho do da DRE, mas direto: aqui só há o Excel (a grade virtual não
 * se imprime), e um menu de um item só seria um clique a mais. Exporta o que está na tela — o
 * resultado exibido, na ordem da grade —, por isso fica desabilitado enquanto apura (a grade é a
 * anterior) e sem linhas. A falha ao gerar fica escrita ao lado, como na DRE.
 *
 * A planilha demorada troca o botão pelo progresso, com o Cancelar; a grande de verdade avisa o que
 * esperar.
 *
 * `aria-disabled`, e não `disabled`, como no Limpar: ele se desabilita logo após o clique, e um
 * botão `disabled` jogaria o foco para o `<body>`. Assim o foco fica, e o `title` diz o porquê.
 */
export function BotaoExportar({
  resultado,
  contexto,
  apurando,
}: {
  resultado: ResultadoRentabilidade;
  contexto: ContextoDaExportacao;
  apurando: boolean;
}) {
  const [gerando, setGerando] = useState(false);
  /** Quanto já foi escrito, em %; `null` enquanto ainda não vale a pena mostrar. */
  const [progresso, setProgresso] = useState<number | null>(null);
  /** A geração em curso, lida na hora: dois cliques antes do redesenho ainda veriam `gerando` falso. */
  const emCurso = useRef<AbortController | null>(null);
  /** O aviso da planilha em curso: a grade pode mudar no meio, e a planilha não. */
  const [aviso, setAviso] = useState<string | null>(null);
  /** A falha, presa ao resultado em que aconteceu: com outro resultado ela não vale mais. */
  const [falha, setFalha] = useState<{ de: ResultadoRentabilidade; mensagem: string } | null>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const semLinhas = contexto.emExibicao.length === 0;
  const desabilitado = apurando || gerando || semLinhas;

  // O progresso toma o lugar do botão e o devolve no fim: quem estava num deles continua no outro.
  const comProgresso = progresso !== null;
  const jaTeveProgresso = useRef(false);
  useEffect(() => {
    jaTeveProgresso.current ||= comProgresso;
    const ativo = document.activeElement;
    if (jaTeveProgresso.current && (ativo === null || ativo === document.body)) botao.current?.focus({ preventScroll: true });
  }, [comProgresso]);

  const exportar = async () => {
    if (emCurso.current) return;
    const controle = new AbortController();
    emCurso.current = controle;
    setGerando(true);
    setAviso(avisoDePlanilhaGrande(contexto.emExibicao.length));
    setFalha(null);
    const inicio = performance.now();
    try {
      // O "Gerando…" tem de ser pintado antes: as larguras e o primeiro bloco ocupam a linha principal.
      await proximaPintura();
      await exportarRentabilidade(resultado, contexto, {
        signal: controle.signal,
        aoAvancar: (parte) => {
          if (performance.now() - inicio >= ESPERA_DO_PROGRESSO_MS) setProgresso(Math.floor(100 * parte));
        },
      });
    } catch (e) {
      if (!controle.signal.aborted) setFalha({ de: resultado, mensagem: e instanceof Error ? e.message : "erro desconhecido" });
    } finally {
      emCurso.current = null;
      setGerando(false);
      setProgresso(null);
    }
  };

  return (
    <div className="flex min-w-0 flex-col items-end gap-1">
      {comProgresso ? (
        // Duas linhas, a altura dos indicadores ao lado: a barra não cresce, e a grade não desce no meio da exportação.
        <div className="flex items-center justify-end gap-x-3 text-[length:var(--fs-apoio)] leading-tight text-[var(--text-primary)]">
          <div className="flex min-w-0 flex-col items-end text-right">
            <span role="progressbar" aria-label="Gerando a planilha" aria-valuenow={progresso} className="tabular">
              Gerando a planilha… {progresso}%
            </span>
            {aviso && <span className="text-[var(--text-secondary)]">{aviso}</span>}
          </div>
          <button
            ref={botao}
            type="button"
            onClick={() => emCurso.current?.abort()}
            className="shrink-0 cursor-pointer rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-2.5 py-1.5 font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
          >
            Cancelar
          </button>
        </div>
      ) : (
        <button
          ref={botao}
          type="button"
          onClick={desabilitado ? undefined : () => void exportar()}
          aria-disabled={desabilitado}
          aria-busy={gerando}
          title={
            apurando
              ? "Espere a apuração terminar para exportar."
              : semLinhas
                ? "Não há linhas para exportar."
                : "Baixar em Excel (.xlsx) o que está na tela, na ordem da grade"
          }
          className={cn(
            "flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] px-2.5 py-1.5",
            "text-[length:var(--fs-apoio)] font-medium",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
            desabilitado
              ? "cursor-not-allowed text-[var(--text-muted)]"
              : "cursor-pointer text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
          )}
        >
          <IconeExportar />
          {gerando ? "Gerando…" : "Exportar"}
        </button>
      )}
      {falha?.de === resultado && (
        <p role="alert" className="text-[length:var(--fs-apoio)] text-[var(--negative)]">
          Não foi possível exportar: {falha.mensagem}
        </p>
      )}
    </div>
  );
}
