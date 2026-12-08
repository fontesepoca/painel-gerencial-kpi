"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * Os dois estados que cercam toda apuração — antes de ela existir e enquanto roda —, num lugar
 * só, para o DRE Gerencial e o Dashboard dizerem a mesma coisa do mesmo jeito (08/12/2026: o
 * Dashboard tinha os seus, e a diferença entre as telas se lia como defeito).
 */

/**
 * A tela antes da apuração: o que falta fazer, centralizado onde a tabela vai aparecer.
 *
 * O motivo (ex.: "escolha ao menos uma filial") é escrito **aqui, e não sob o filtro**: uma
 * linha de aviso lá empurra o botão Apurar e cresce o header, e esse é o estado normal de quem
 * acabou de abrir a tela, não um erro. O botão desabilitado leva o mesmo texto no `title`.
 */
export function AntesDaApuracao({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] px-6 py-16 text-center">
      <p className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">{titulo}</p>
      {children && (
        <p className="mx-auto mt-2 max-w-xl text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
          {children}
        </p>
      )}
    </div>
  );
}

/**
 * Estado de apuração em andamento.
 *
 * A apuração leva de segundos a vários minutos, e nesse intervalo a única pergunta de quem
 * espera é "travou?". Uma barra indeterminada sozinha não responde: depois de dois minutos,
 * movimento repetitivo lê como tela congelada.
 *
 * Por isso o cronômetro. Ele é a única informação **verdadeira** que temos para mostrar — a
 * consulta não reporta avanço, então qualquer porcentagem seria inventada. Um número que muda a
 * cada segundo prova que a página está viva, e de quebra dá a noção de quanto costuma demorar.
 *
 * `desde` (08/12/2026): a hora em que o PEDIDO saiu. O Dashboard passa a do cronômetro dele, e
 * o relógio continua de onde estava quando a pessoa troca de aba e volta; sem `desde` (o DRE
 * Gerencial), conta da montagem, que ali é o mesmo instante do clique.
 */
export function Apurando({ titulo = "Apurando o DRE…", desde }: { titulo?: string; desde?: number }) {
  const [montagem] = useState(() => Date.now());
  const [agora, setAgora] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const segundos = Math.max(0, Math.floor((agora - (desde ?? montagem)) / 1000));

  const mm = Math.floor(segundos / 60);
  const ss = `${segundos % 60}`.padStart(2, "0");

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] px-6 py-14 text-center"
    >
      {/* Três pontos em cascata: o movimento continua legível de longe e com pouca visão, ao
          contrário de uma barra de 2px. */}
      <div className="mb-6 flex justify-center gap-2.5" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="pulsa size-3 rounded-full bg-[var(--primary)]"
            style={{ animationDelay: `${i * 0.16}s` }}
          />
        ))}
      </div>

      <p className="text-[length:var(--fs-base)] text-[var(--text-primary)]">{titulo}</p>

      <p className="tabular mt-3 text-[length:var(--fs-titulo)] font-semibold text-[var(--text-primary)]">
        {mm}:{ss}
      </p>

      <div className="mx-auto mt-5 h-[3px] w-56 overflow-hidden rounded-full bg-[var(--surface-3)]">
        <div className="cometa h-full w-1/3 rounded-full bg-[var(--primary)]" />
      </div>

      <p className="mx-auto mt-5 max-w-md text-[length:var(--fs-apoio)] leading-relaxed text-[var(--text-muted)]">
        A consulta percorre o período inteiro no banco e não reporta progresso — por isso o
        relógio, e não uma porcentagem. Não recarregue a página: isso dispararia uma segunda
        apuração.
      </p>
    </div>
  );
}
