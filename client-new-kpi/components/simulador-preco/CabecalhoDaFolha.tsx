/**
 * O CABEÇALHO DA FOLHA IMPRESSA da grade (spec 2026-12-07-simulador-impressao-da-grade-design). Só
 * existe no papel (`so-no-papel`): na tela, o cartão de filtros e o cabeçalho do resultado já dizem
 * tudo isto, e ficam fora do papel. Uma folha impressa circula e é conferida dias depois, quando
 * ninguém lembra qual filial, cenário ou filtro estava na tela — então ela mesma diz.
 */
export function CabecalhoDaFolha({ linhas }: { linhas: readonly string[] }) {
  return (
    <header className="so-no-papel mb-3 text-[length:var(--fs-apoio)] text-[var(--text-primary)]">
      <p className="text-[length:var(--fs-base)] font-bold">Simulador de Preço</p>
      {linhas.map((l) => (
        <p key={l}>{l}</p>
      ))}
    </header>
  );
}
