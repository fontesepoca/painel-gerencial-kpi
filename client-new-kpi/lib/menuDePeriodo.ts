/**
 * O que o menu de modo do campo Período mostra (`components/ui/MenusDoPeriodo.tsx`),
 * compartilhado pela DRE e pela Rentabilidade. Puro, para o `rt20` o provar no Node.
 */

/** Um modo do menu. Sem `pronto`, o modo está pronto. */
export interface ModoDoMenu<T extends string = string> {
  valor: T;
  rotulo: string;
  /** Uma frase, mostrada sob o rótulo no menu. */
  explicacao: string;
  /**
   * `false` = o modo ainda não existe nesta tela. Ele **aparece desabilitado, com "— em
   * breve"**, em vez de sumir: é o mesmo recurso das análises da DRE que não estão prontas, e
   * diz a quem procura que o recurso vem, sem prometer que já dá para usar.
   */
  pronto?: boolean;
}

/** Um item como o menu o desenha. */
export interface ItemDoMenuDePeriodo<T extends string = string> {
  valor: T;
  /** O rótulo, com " — em breve" quando o modo não está pronto. */
  rotulo: string;
  explicacao: string;
  marcado: boolean;
  desabilitado: boolean;
}

/** Os itens do menu, na ordem dada, com o modo atual marcado. */
export function itensDoMenuDePeriodo<T extends string>(
  modos: readonly ModoDoMenu<T>[],
  atual: T,
): ItemDoMenuDePeriodo<T>[] {
  return modos.map((m) => {
    const pronto = m.pronto !== false;
    return {
      valor: m.valor,
      rotulo: pronto ? m.rotulo : `${m.rotulo} — em breve`,
      explicacao: m.explicacao,
      marcado: m.valor === atual,
      desabilitado: !pronto,
    };
  });
}
