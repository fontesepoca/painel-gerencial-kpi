import { Icone, type NomeDoIcone } from "@/app/rentabilidade/IconesDaConta";
import { cn } from "@/lib/cn";
import { motivoDeSoNaWeb } from "@/lib/rentabilidade/contaArmada";
import { MAXIMO_DO_NOME } from "@/lib/rentabilidade/editorDaConta";
import type { ItemDaConta } from "@/types/rentabilidade";

/**
 * As peças das janelas das colunas calculadas e do Exportar. Quem as usa pode ter pouca vista e pouca prática: todo alvo tem ao menos 48 px
 * de altura, e nenhum texto é menor que o da tabela (`--fs-base`).
 */

export const FOCO = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]";

const TONS = {
  comum: "border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text-primary)] hover:border-[var(--primary)]",
  principal: "border-transparent bg-[var(--primary)] font-semibold text-white hover:opacity-90",
  perigo: "border-[var(--negative)] font-medium text-[var(--negative)] hover:bg-[var(--negative-glow)]",
};

export function Botao({
  tom = "comum",
  icone,
  className,
  children,
  ...props
}: React.ComponentProps<"button"> & { tom?: keyof typeof TONS; icone?: NomeDoIcone }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "min-h-12 cursor-pointer rounded-[var(--radius-md)] border px-2.5 py-1.5 text-[length:var(--fs-base)] xl:px-4",
        // Quem não pede ícone arruma o próprio conteúdo.
        icone && "inline-flex items-center justify-center gap-2",
        TONS[tom],
        FOCO,
        className,
      )}
    >
      {icone && <Icone nome={icone} />}
      {children}
    </button>
  );
}

/**
 * Por quanto tempo, em ms, o que acabou de surgir não aceita o mouse. Quem dá duplo clique em tudo escolheria, com o segundo, o que apareceu
 * no mesmo lugar, sem ter pedido.
 */
const DUPLO_CLIQUE = 500;

/** Em volta de uma janela, descarta o segundo clique. `desde` é a hora (`performance.now`) em que a tela da vez surgiu. */
export function SemSegundoClique({ desde, children }: { desde: React.RefObject<number>; children: React.ReactNode }) {
  /** `detail` é 0 no teclado e no leitor de tela, que não dão duplo clique. No `mousedown`, evita que ele leve o foco e marque o texto. */
  const descartar = (e: React.MouseEvent) => {
    if (e.detail === 0 || e.timeStamp - desde.current > DUPLO_CLIQUE) return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <div className="contents" onMouseDownCapture={descartar} onClickCapture={descartar}>
      {children}
    </div>
  );
}

/**
 * A pergunta da vez. Recebe o foco quando muda, para o leitor de tela dizê-la e o teclado seguir dali. Sem a moldura do foco (o `!` vence
 * a do `globals.css`): em volta de um título, ela parece um campo de texto.
 */
export function Pergunta({ className, ...props }: React.ComponentProps<"h3">) {
  return (
    <h3
      tabIndex={-1}
      {...props}
      className={cn("text-[length:calc(var(--fs-base)*1.2)] font-semibold text-[var(--text-primary)] outline-none!", className)}
    />
  );
}

/**
 * A última linha da tela, encostada no fim da janela: à esquerda, a ação da vez; à direita, a outra forma de montar a conta. As duas
 * ficam no mesmo lugar em todos os passos.
 */
export function UltimaLinha({
  outraForma,
  icone,
  onOutraForma,
  children,
}: {
  outraForma: string | null;
  icone: NomeDoIcone;
  onOutraForma: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="mt-auto flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
      {children}
      {outraForma !== null && (
        <button
          type="button"
          onClick={onOutraForma}
          className={cn(
            "ml-auto inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] text-[length:var(--fs-base)] text-[var(--text-secondary)] underline underline-offset-4 hover:text-[var(--text-primary)]",
            FOCO,
          )}
        >
          <Icone nome={icone} />
          {outraForma}
        </button>
      )}
    </div>
  );
}

/** De qual linha da grade são os números, e como ver com outra. */
export function LinhaDeExemplo({ linha, varias, onOutra }: { linha: string | undefined; varias: boolean; onOutra: () => void }) {
  if (linha === undefined) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[length:var(--fs-base)] text-[var(--text-secondary)]">
      <p title={linha} className="line-clamp-3 min-w-[14em] flex-1">
        Exemplo com uma linha da sua grade: <span className="font-medium text-[var(--text-primary)]">{linha}</span>
      </p>
      {varias && (
        <Botao icone="trocar" onClick={onOutra}>
          Ver com outra linha
        </Botao>
      )}
    </div>
  );
}

/** O aviso da coluna que a 9815 não executa, com a razão. */
export function SoNaWeb({ itens }: { itens: readonly ItemDaConta[] }) {
  const motivo = motivoDeSoNaWeb(itens);
  if (motivo === null) return null;
  return <p className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">Esta coluna aparece só na web: {motivo}.</p>;
}

/** O nome que vai no título da grade. Vazio, vale o sugerido. */
export function CampoDoNome({
  id,
  nome,
  sugerido,
  onMudar,
  onConfirmar,
}: {
  id: string;
  /** `null`: a pessoa não mexeu. */
  nome: string | null;
  sugerido: string;
  onMudar: (nome: string | null) => void;
  onConfirmar: () => void;
}) {
  return (
    <div className="flex flex-col gap-1.5 text-[length:var(--fs-base)]">
      <div className="flex flex-wrap gap-x-3">
        <label htmlFor={id} className="font-medium text-[var(--text-primary)]">
          Nome da coluna na grade
        </label>
        <span id={`${id}-dica`} className="text-[var(--text-secondary)]">
          Pode trocar, com até {MAXIMO_DO_NOME} letras.
        </span>
      </div>
      <input
        id={id}
        type="text"
        value={nome ?? sugerido}
        maxLength={MAXIMO_DO_NOME}
        autoComplete="off"
        aria-describedby={`${id}-dica`}
        onChange={(e) => onMudar(e.target.value)}
        onBlur={() => nome?.trim() === "" && onMudar(null)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          onConfirmar();
        }}
        className={cn(
          "h-12 w-full max-w-[28em] rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 text-[var(--text-primary)]",
          FOCO,
        )}
      />
    </div>
  );
}
