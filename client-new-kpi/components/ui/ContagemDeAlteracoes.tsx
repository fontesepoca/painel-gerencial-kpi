/**
 * O balão azul com quantas escolhas saíram do padrão, no botão que as abre. Nasceu no menu
 * Exibição da DRE (`MenuDeExibicao`): o botão avisa que a tabela está recortada sem precisar
 * abri-lo. A Rentabilidade o usa nos campos "Agrupar e filtrar" e "Opções", a pedido do Gabriel
 * em 22/12/2026 ("semelhante aos filtros de visualização do DRE").
 *
 * Com zero não aparece. O número vai à vista; a frase ("2 opções alteradas"), no nome do botão
 * para o leitor de tela.
 */
export function ContagemDeAlteracoes({
  numero,
  singular,
  plural,
}: {
  numero: number;
  /** "opção alterada" */
  singular: string;
  /** "opções alteradas" */
  plural: string;
}) {
  if (numero <= 0) return null;
  return (
    <span
      aria-label={`${numero} ${numero === 1 ? singular : plural}`}
      className="tabular grid min-w-[1.4em] place-items-center rounded-full bg-[var(--primary)] px-1 text-[length:var(--fs-rotulo)] font-semibold text-[var(--surface-1)]"
    >
      {numero}
    </span>
  );
}
