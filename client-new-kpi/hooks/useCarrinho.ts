"use client";

import { useCallback, useSyncExternalStore } from "react";
import { CARRINHO_VAZIO, lerCarrinho, type Carrinho } from "@/lib/carrinho";
import { chaveDoCarrinho } from "@/lib/chavesPorBase";

/**
 * O carrinho da pré-compra guardado no navegador (spec 2026-12-03-pre-compra-carrinho-e-termo;
 * Gabriel, 03/12/2026: "por enquanto… no Local Storage. Posteriormente… no banco"). Desde 17/12/2026 é
 * o único dado do simulador no navegador: a simulação saiu dele (spec 2026-12-17-simulador-sem-salvar-
 * simulacao), e o carrinho é onde o comprador guarda o que simulou.
 *
 * O dado vive FORA do React e a tela o lê no próprio render (`useSyncExternalStore`, como o
 * `useOrdemSalva` do DRE, que explica o porquê): ler o `localStorage` num efeito faria a tela nascer
 * vazia e saltar no render seguinte. De graça, duas abas ficam em sincronia (o termo abre em outra).
 * Com o armazenamento bloqueado, o carrinho vive só na memória desta aba.
 *
 * Por base E matrícula (`chaveDoCarrinho`): o carrinho de uma pessoa não aparece para outra no mesmo
 * navegador, nem o da Época no Minas Rural.
 */

/** O texto cru da última leitura, por chave: o snapshot tem de ser estável. */
const cache = new Map<string, { bruto: string | null; valor: Carrinho }>();
/** Quando o navegador recusa o armazenamento, o carrinho fica aqui. */
const memoria = new Map<string, string>();
const ouvintes = new Set<() => void>();

function avisar() {
  for (const ouvinte of ouvintes) ouvinte();
}

function inscrever(ouvinte: () => void) {
  ouvintes.add(ouvinte);
  // `storage` só dispara nas OUTRAS abas; esta é avisada à mão por `gravar`.
  window.addEventListener("storage", ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
    window.removeEventListener("storage", ouvinte);
  };
}

function lerBruto(chave: string): string | null {
  try {
    return localStorage.getItem(chave) ?? memoria.get(chave) ?? null;
  } catch {
    return memoria.get(chave) ?? null;
  }
}

function ler(chave: string | null): Carrinho {
  if (chave === null) return CARRINHO_VAZIO;
  const bruto = lerBruto(chave);
  const anterior = cache.get(chave);
  if (anterior && anterior.bruto === bruto) return anterior.valor;
  // Texto corrompido ou de outra versão: `lerCarrinho` devolve o vazio em vez de quebrar a tela.
  const valor = lerCarrinho(bruto);
  cache.set(chave, { bruto, valor });
  return valor;
}

function gravar(chave: string, valor: Carrinho) {
  const texto = JSON.stringify(valor);
  memoria.set(chave, texto);
  try {
    localStorage.setItem(chave, texto);
  } catch {
    // Bloqueado ou cheio: fica na memória desta aba.
  }
  avisar();
}

/**
 * O carrinho da pessoa logada e a função para alterá-lo. `baseId` e `matricula` nulos (sessão
 * carregando): carrinho vazio, `pronto` falso, e nada é gravado — guardar antes de saber de quem é
 * poria o carrinho na chave errada.
 */
export function useCarrinho(baseId: string | null, matricula: number | null) {
  const chave = baseId !== null && matricula !== null ? chaveDoCarrinho(baseId, matricula) : null;

  const carrinho = useSyncExternalStore(
    inscrever,
    () => ler(chave),
    () => CARRINHO_VAZIO,
  );

  const mudar = useCallback(
    (mudanca: (atual: Carrinho) => Carrinho) => {
      if (chave === null) return;
      const atual = ler(chave);
      const novo = mudanca(atual);
      // Nada mudou (o mesmo objeto): não regrava nem avisa as outras telas.
      if (novo !== atual) gravar(chave, novo);
    },
    [chave],
  );

  return { carrinho, pronto: chave !== null, mudar };
}
