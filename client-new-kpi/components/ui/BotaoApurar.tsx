"use client";

import { cn } from "@/lib/cn";

/** Triângulo de "executar", preenchido com a cor do texto do botão — branco quando ativo,
 *  apagado quando desabilitado. */
export function PlayIcone() {
  return (
    <svg aria-hidden viewBox="0 0 12 12" className="size-3.5 shrink-0" fill="currentColor">
      <path d="M3 1.8v8.4a.6.6 0 0 0 .9.5l6.8-4.2a.6.6 0 0 0 0-1L3.9 1.3a.6.6 0 0 0-.9.5Z" />
    </svg>
  );
}

/**
 * O botão que dispara a apuração, o mesmo na DRE e na Rentabilidade (22/12/2026: "o Apurar do
 * tamanho do da DRE"). Vai dentro de um `Campo` sem rótulo, e ocupa a célula inteira.
 *
 * O que impede apurar fica no `title` do botão desabilitado; o texto à vista é de quem chama
 * — a DRE o escreve no corpo da página, a Rentabilidade também, e liga por `descritoPor`.
 */
export function BotaoApurar({
  motivo,
  apurando,
  onApurar,
  ref,
  descritoPor,
}: {
  /** O que impede a apuração, ou `null`. */
  motivo: string | null;
  apurando: boolean;
  onApurar: () => void;
  ref?: React.Ref<HTMLButtonElement>;
  /** O `id` do texto à vista com o motivo, quando há um na tela. */
  descritoPor?: string;
}) {
  const podeApurar = motivo === null && !apurando;

  return (
    <button
      ref={ref}
      type="button"
      onClick={onApurar}
      disabled={!podeApurar}
      title={motivo ?? undefined}
      aria-describedby={descritoPor}
      className={cn(
        "flex h-[var(--altura-controle)] w-full items-center justify-center gap-1.5 rounded-[var(--radius-md)] px-6 text-[length:var(--fs-base)] font-medium whitespace-nowrap xl:w-auto",
        // `h-full` para o botão ocupar a célula inteira da grade — rótulo mais controle
        // —, que é como ele sempre foi e o que o deixa com a presença de ação principal.
        // Nos modos com mais de uma linha de controles ele acompanha a altura; é o preço
        // de preencher a célula, e preferível a um botão flutuando no meio dela.
        "transition-colors duration-[var(--dur-fast)] h-full",
        podeApurar
          ? "bg-[var(--primary)] text-white hover:brightness-110"
          : "cursor-not-allowed bg-[var(--surface-3)] text-[var(--text-muted)]",
      )}
    >
      {/* O PLAY (26/10/2026, pedido do Gabriel): é o botão que dispara a consulta, e o
          triângulo diz "executar" antes de a palavra ser lida. Some enquanto apura — aí
          não há o que disparar, e o texto já diz o que está acontecendo. */}
      {!apurando && <PlayIcone />}
      {apurando ? "Apurando" : "Apurar"}
    </button>
  );
}
