import { PlayIcone } from "@/components/dre-gerencial/FiltrosDre";

/**
 * A tela do dashboard antes da apuração (08/12/2026). Ela não apura sozinha — nem ao entrar,
 * nem ao recarregar —, então este é o primeiro quadro que todo mundo vê, e ele ensina o
 * caminho: a cascata animada mostra O QUE vai aparecer, e os três passos, COMO chegar lá.
 *
 * Os passos são numerados porque são uma sequência de verdade: sem filial não há o que apurar,
 * e o Apurar é o último. O período já vem preenchido (último mês fechado, base no período
 * anterior), e o passo 2 diz isso — quem não quer mudar nada só escolhe a filial e apura.
 */
export function ComoApurar() {
  return (
    <section
      aria-labelledby="como-apurar-titulo"
      className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] px-6 py-12"
    >
      <div className="mx-auto flex max-w-5xl flex-col items-center text-center">
        <Cascata />

        <h2
          id="como-apurar-titulo"
          className="mt-6 text-[length:var(--fs-titulo)] font-semibold text-[var(--text-primary)]"
        >
          Monte a comparação e apure
        </h2>
        <p className="mt-1 text-[length:var(--fs-base)] text-[var(--text-secondary)]">
          O dashboard só consulta o banco quando você clica em Apurar.
        </p>

        <ol className="mt-8 grid w-full gap-3 text-left sm:grid-cols-3">
          <Passo numero={1} titulo="Escolha a filial" icone={<IconeFilial />}>
            No campo <strong className="font-medium text-[var(--text-primary)]">Filial</strong>,
            marque uma ou mais.
          </Passo>
          <Passo numero={2} titulo="Confira o período" icone={<IconeCalendario />}>
            Já vem o último mês fechado contra o anterior. Ajuste o
            <strong className="font-medium text-[var(--text-primary)]"> Principal</strong> ou a
            <strong className="font-medium text-[var(--text-primary)]"> Base</strong> se quiser.
          </Passo>
          <Passo numero={3} titulo="Clique em Apurar" icone={<PlayIcone />} destaque>
            Leva de segundos a alguns minutos, conforme o período e as filiais.
          </Passo>
        </ol>
      </div>
    </section>
  );
}

function Passo({
  numero,
  titulo,
  icone,
  destaque,
  children,
}: {
  numero: number;
  titulo: string;
  icone: React.ReactNode;
  destaque?: boolean;
  children: React.ReactNode;
}) {
  return (
    <li
      className="flex gap-3 rounded-[var(--radius-md)] border bg-[var(--surface-1)] p-4"
      style={{ borderColor: destaque ? "var(--primary)" : "var(--border)" }}
    >
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full"
        style={{
          background: destaque ? "var(--primary)" : "var(--surface-3)",
          color: destaque ? "white" : "var(--text-secondary)",
        }}
      >
        {icone}
      </span>
      <div className="min-w-0">
        <p className="text-[length:var(--fs-base)] font-medium text-[var(--text-primary)]">
          <span className="sr-only">Passo {numero}: </span>
          <span aria-hidden className="mr-1.5 text-[var(--text-muted)] tabular">
            {numero}.
          </span>
          {titulo}
        </p>
        <p className="mt-1 text-[length:var(--fs-apoio)] leading-relaxed text-[var(--text-muted)]">
          {children}
        </p>
      </div>
    </li>
  );
}

/**
 * A cascata do DRE em miniatura: receita, o custo que desce dela e o resultado que sobra. As
 * barras crescem em sequência e recolhem (`.cascata-barra` em globals.css); quem pediu menos
 * movimento vê a cascata parada, inteira.
 */
function Cascata() {
  const barras = [
    { x: 6, y: 8, h: 52, cor: "var(--primary)" }, // receita
    { x: 34, y: 8, h: 20, cor: "var(--negative)" }, // custo: desce do topo da receita
    { x: 62, y: 28, h: 14, cor: "var(--negative)" }, // despesa
    { x: 90, y: 42, h: 18, cor: "var(--positive)" }, // resultado: o que sobra
  ];

  return (
    <svg
      viewBox="0 0 120 64"
      className="h-20 w-auto"
      role="img"
      aria-label="Cascata do DRE: receita, custos, despesas e resultado"
    >
      <line x1="0" y1="61" x2="120" y2="61" stroke="var(--border-strong)" strokeWidth="1" />
      {barras.map((b, i) => (
        <rect
          key={i}
          className="cascata-barra"
          x={b.x}
          y={b.y}
          width={22}
          height={b.h}
          rx={2}
          fill={b.cor}
          // A receita e o resultado crescem do chão; custo e despesa descem do degrau de cima,
          // como no DRE — a barra "cai" do valor anterior.
          style={{
            ["--i" as string]: i,
            transformOrigin: i === 1 || i === 2 ? "top" : "bottom",
          }}
        />
      ))}
    </svg>
  );
}

function IconeFilial() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden>
      <path d="M2.5 14V6.5L8 3l5.5 3.5V14" />
      <path d="M6 14v-4h4v4" />
    </svg>
  );
}

function IconeCalendario() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
      <rect x="2.5" y="3.5" width="11" height="10" rx="1.5" />
      <path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" />
    </svg>
  );
}
