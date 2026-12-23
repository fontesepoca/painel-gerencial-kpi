"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useSessao } from "@/hooks/useSessao";
import { criarLojaDasColunas, type Escolha } from "@/lib/rentabilidade/colunasDoComparativo";
import { apiClient } from "@/services/apiClient";

/**
 * As colunas escolhidas para a comparação de períodos, guardadas por usuário no banco. A regra mora
 * em `lib/rentabilidade/colunasDoComparativo.ts`; aqui é só a rede, no molde do `useExibicao`.
 */

const CAMINHO = "/api/preferencias/rentabilidade";

/** Uma gravação de cada vez, na ordem dos cliques. Falhou, segue: a escolha vale até fechar a aba. */
let fila: Promise<unknown> = Promise.resolve();

const loja = criarLojaDasColunas((trecho) => {
  fila = fila.then(() => apiClient.post(CAMINHO, trecho)).catch(() => undefined);
});

/** A escolha (`null` = o padrão) e como mudá-la. Lê o banco uma vez por base e matrícula. */
export function useColunasDoComparativo(): [Escolha, (escolha: Escolha) => void] {
  const { data: usuario } = useSessao();
  const baseId = usuario?.base.id;
  const matricula = usuario?.matricula;

  useEffect(() => {
    if (!baseId || matricula === undefined) return;
    const chave = `${baseId}:${matricula}`;
    if (loja.jaCarregou(chave)) return;

    let viva = true;
    apiClient
      .get<unknown>(CAMINHO)
      .catch(() => ({}))
      .then((salvo) => {
        if (viva) loja.carregar(chave, salvo);
      });
    return () => {
      viva = false;
    };
  }, [baseId, matricula]);

  // No servidor, o padrão: o HTML inicial e a hidratação concordam.
  return [useSyncExternalStore(loja.inscrever, loja.ler, () => null), loja.mudar];
}
