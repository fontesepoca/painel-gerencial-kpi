"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { lerFiltros, paraQuery, type FiltrosDoDashboard } from "@/lib/dashboardDre/filtros";
import { apuracaoAutorizada, assinar, autorizar } from "@/lib/dashboardDre/apuracaoAutorizada";

/**
 * Os filtros do dashboard **moram na URL**: trocar de tela, voltar no navegador e mandar o link
 * já filtrado funcionam sem estado nenhum a mais. A URL só muda no botão Apurar — o formulário da
 * barra é um rascunho —, porque cada mudança de URL dispara uma apuração de dezenas de segundos.
 *
 * **E a URL sozinha não apura** (08/12/2026): `pronto` exige que esses filtros tenham sido
 * mandados pelo Apurar nesta aba (`apuracaoAutorizada`). Entrar na tela, recarregar ou voltar no
 * navegador mostra os filtros preenchidos e espera o clique.
 */
export function useFiltrosDoDashboard() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const texto = params.toString();
  // O período padrão depende de "hoje": lido uma vez por mudança da URL, não a cada render.
  const filtros = useMemo(() => lerFiltros(new URLSearchParams(texto), new Date()), [texto]);
  // A chave dos FILTROS, e não o texto cru da URL: o foco da Investigação viaja na mesma URL e
  // não pode desautorizar uma apuração que já foi pedida.
  const chave = paraQuery(filtros);

  const autorizada = useSyncExternalStore(assinar, apuracaoAutorizada, () => null);

  const queryClient = useQueryClient();
  const aplicar = useCallback(
    (f: FiltrosDoDashboard) => {
      autorizar(paraQuery(f));
      router.replace(`${pathname}?${paraQuery(f)}`);
      // Apurar de novo com os MESMOS filtros não muda a URL, e o React Query não pede nada: um
      // erro (API fora do ar, rota recusada) ficaria na tela para sempre. O que falhou é pedido
      // outra vez; o que deu certo continua vindo do cache, que é o motivo de ele existir.
      void queryClient.refetchQueries({
        queryKey: ["dashboard-dre"],
        predicate: (q) => q.state.status === "error",
      });
    },
    [router, pathname, queryClient],
  );

  return {
    filtros,
    aplicar,
    pronto: filtros.filiais.length > 0 && autorizada === chave,
    query: texto,
  };
}
