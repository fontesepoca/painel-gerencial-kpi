"use client";

import { useLayoutEffect, useRef } from "react";
import { larguraDosBotoes } from "@/lib/larguraDosBotoes";

/**
 * Mede os campos e põe no bloco dos botões as larguras da Filial e da Região, quando os botões descem
 * (a regra está em `larguraDosBotoes`). É medida, e não CSS, porque os campos esticam com a tela e uma
 * linha do flex não enxerga as larguras da outra.
 */
export function useBotoesAlinhados(botoesNaTela: boolean) {
  const filial = useRef<HTMLDivElement>(null);
  const regiao = useRef<HTMLDivElement>(null);
  const botoes = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const f = filial.current;
    const r = regiao.current;
    const b = botoes.current;
    if (!botoesNaTela || !f || !r || !b?.parentElement) return;

    const medir = () => {
      // Sempre a partir da largura do texto: com a dos campos, os botões não voltariam para cima na
      // hora certa ao alargar a tela.
      b.style.removeProperty("--largura-filial");
      b.style.removeProperty("--largura-regiao");
      const larguras = larguraDosBotoes(f.getBoundingClientRect(), r.getBoundingClientRect(), b.getBoundingClientRect());
      if (!larguras) return;
      b.style.setProperty("--largura-filial", `${larguras.filial}px`);
      b.style.setProperty("--largura-regiao", `${larguras.regiao}px`);
    };

    medir();
    // A linha e cada campo: o selo "ICMS MG" e a leitura ampliada mudam os campos sem mudar a tela.
    const observador = new ResizeObserver(medir);
    observador.observe(b.parentElement);
    for (const campo of b.parentElement.children) if (campo !== b) observador.observe(campo);
    return () => observador.disconnect();
  }, [botoesNaTela]);

  return { filial, regiao, botoes };
}
