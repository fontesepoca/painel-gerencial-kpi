"use client";

import { useEffect, useState, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { ControlesDeExibicao } from "@/components/layout/ControlesDeExibicao";
import { LinkDeNavegacao } from "@/components/ui/LinkDeNavegacao";
import { haOutraAba } from "@/lib/abaDeOrigem";

/**
 * A barra das telas de impressão do simulador: o termo, o pré-pedido e a tabela gabarito. Elas abrem numa aba nova, e
 * o "Voltar" (Gabriel, 22/12/2026) FECHA essa aba: o navegador mostra a de origem, com a simulação como estava. Se
 * nenhuma outra aba responde, ou o navegador não deixa fechar, esta aba mesma vai para a tela de origem.
 */
export function BarraDaImpressao({
  titulo,
  aviso,
  tituloDaAba,
  voltar,
  podeImprimir = true,
}: {
  titulo: string;
  aviso: string;
  /** O título na aba do navegador, que também é o nome sugerido do PDF. */
  tituloDaAba: string;
  voltar: { rotulo: string; href: string };
  podeImprimir?: boolean;
}) {
  const router = useRouter();
  const [outraAba, setOutraAba] = useState(false);

  // O Next escreve o <title> dele DEPOIS deste efeito, ao terminar de montar o <head>: escrever uma vez só deixava
  // "Época Analytics" na aba e no nome do PDF (visto na tela em 22/12/2026). Por isso o título é reaplicado.
  useEffect(() => {
    const anterior = document.title;
    const aplicar = () => {
      if (document.title !== tituloDaAba) document.title = tituloDaAba;
    };
    aplicar();
    const vigia = new MutationObserver(aplicar);
    vigia.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      vigia.disconnect();
      document.title = anterior;
    };
  }, [tituloDaAba]);

  useEffect(() => {
    let vivo = true;
    void haOutraAba().then((ha) => {
      if (vivo) setOutraAba(ha);
    });
    return () => {
      vivo = false;
    };
  }, []);

  const aoVoltar = async (e: MouseEvent<HTMLAnchorElement>) => {
    // Ctrl/Shift + clique abre o destino à parte, como em qualquer link.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    // Pergunta de novo: a outra aba pode ter sido fechada depois que esta abriu.
    if (await haOutraAba()) {
      window.close();
      await new Promise((ok) => window.setTimeout(ok, 300));
      if (window.closed) return;
    }
    router.push(voltar.href);
  };

  return (
    <div className="nao-imprime sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-[var(--border)] bg-[var(--surface-1)] px-5 py-3">
      <LinkDeNavegacao href={voltar.href} sentido="voltar" onClick={aoVoltar}>
        {voltar.rotulo}
      </LinkDeNavegacao>
      <h1 className="font-semibold">{titulo}</h1>
      <div className="min-w-0 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
        <p aria-live="polite">{aviso}</p>
        {outraAba && <p>A tela de onde você veio continua aberta na outra aba.</p>}
      </div>
      <div className="ml-auto flex items-center gap-2">
        <ControlesDeExibicao />
        <button
          type="button"
          onClick={() => window.print()}
          disabled={!podeImprimir}
          className="inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] bg-[var(--primary)] px-4 font-semibold whitespace-nowrap text-white hover:brightness-110 focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
        >
          Imprimir / salvar PDF
        </button>
      </div>
    </div>
  );
}
