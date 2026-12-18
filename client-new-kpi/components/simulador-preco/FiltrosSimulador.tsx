"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { SelecaoDeFornecedores } from "@/components/dre-gerencial/SelecaoDeFornecedores";
import { SeletorFiliais } from "@/components/ui/SeletorFiliais";
import { SeloDoCenario } from "@/components/simulador-preco/SeloDoCenario";
import { CENARIOS, type IdCenario } from "@/lib/cenariosReforma";
import { FONTES_DO_CUSTO_MEDIO, type FonteDoCustoMedio } from "@/lib/custoMedio";
import {
  motivoParaNaoConsultar,
  regiaoNasOpcoes,
  regiaoParaPedido,
  rotuloDaRegiao,
  type RegiaoDoComprador,
} from "@/lib/filtroSimulador";
import type { FilialDoSimulador } from "@/hooks/useSimuladorPreco";
import type { Fornecedor } from "@/types/dre-gerencial";

/**
 * Os filtros do simulador: as filiais (VÁRIAS desde 01/12/2026, com o seletor do DRE — spec
 * 2026-12-01-simulador-varias-filiais) e os fornecedores. O desenho é o dos filtros do
 * DRE (`FiltrosDre.tsx`): mesmo rótulo, mesmo campo, mesmo botão de executar.
 *
 * <b>A região, por padrão, é a do vínculo</b> (spec 2026-11-25-simulador-regiao-pelo-vinculo-
 * do-comprador): como na rotina em operação, ela sai do vínculo do comprador com a filial na
 * TAB_REG_PR_FILIAL. A lista só tem as filiais com vínculo, e cada uma mostra a sua região.
 *
 * <b>O seletor "Região" (30/11/2026, spec 2026-11-30-simulador-escolher-regiao)</b>: o comprador
 * pode trocar para outra região ativa do cadastro dele. Vem na do vínculo, volta a ela quando a
 * filial muda, e a escolha não é lembrada. Vale no próximo Consultar, como a filial.
 *
 * <b>Uma linha só (Gabriel, 30/11/2026: compactar a tela)</b>: Filial · Região · Fornecedor ·
 * Cenário da Reforma · "Novo produto" · Consultar, com larguras fixas. Em tela estreita os campos
 * quebram em mais linhas (flex-wrap), sem barra de rolagem horizontal. O cenário (D10) saiu do
 * bloco de baixo do cartão: o selo curto fica no rótulo do campo e o "⚙" abre os Parâmetros.
 *
 * <b>Só o que consultar (Gabriel, 03/12/2026; spec 2026-12-03-simulador-cartao-do-resultado)</b>:
 * como o cartão de filtros do DRE. A busca e as ações foram para o cabeçalho do cartão do
 * resultado; os encaixes `busca` e `acoes` saíram. O texto abaixo é o histórico.
 *
 * <b>Gabriel, 30/11/2026: tudo numa linha à esquerda.</b> A barra de ações deixou de ser um cartão
 * à parte: Filial · Região · Fornecedor · Cenário [Parâmetros] · Produto · Giro · Só simulados ·
 * Desfazer · ⋯ · selo · Salvar correm da esquerda para a direita e quebram de linha quando não
 * cabem. As ações entram pelo encaixe `acoes`. <b>"Novo produto" e Consultar ficam à parte, no
 * canto direito da PRIMEIRA linha, sempre</b> — antes e depois de consultar (Gabriel, 30/11/2026).
 */

/** Foco de teclado visível nos botões — o mesmo anel da barra de ações. */
const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";

/** A dica da flag do custo médio (spec 2026-12-18-simulador-custo-medio). */
const DICA_CUSTO_MEDIO =
  "De onde vem a coluna Custo médio da grade: o CUSTOFIN do Winthor (o da 9815) ou a média ponderada das 3 últimas entradas de compra da filial. Vale no próximo Consultar; nenhuma conta muda.";

/** `whitespace-nowrap`: o rótulo nunca quebra palavras (Gabriel, 30/11/2026). */
export const ROTULO =
  "whitespace-nowrap text-[length:var(--fs-rotulo)] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]";

export const CAMPO =
  "h-[var(--altura-controle)] w-full min-w-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] " +
  "bg-[var(--surface-2)] px-3 text-[length:var(--fs-base)] text-[var(--text-primary)] " +
  "focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]";

export interface EstadoDosFiltros {
  /** Várias desde 01/12/2026 (spec 2026-12-01-simulador-varias-filiais); ao menos uma. */
  filiais: string[];
  /** Vários desde 24/11/2026; ao menos um, obrigatório desde 01/12/2026 (Gabriel). */
  fornecedores: Fornecedor[];
  /** A região escolhida (30/11/2026). Nula = a do vínculo da filial. Só com UMA filial marcada. */
  numRegiao: number | null;
  /** A fonte do custo médio (18/12/2026). Nula = o padrão da base; vale no próximo Consultar. */
  custoMedio: FonteDoCustoMedio | null;
}

// O motivo do Consultar desligado mora em lib/filtroSimulador.ts (testado na sp28).
export { motivoParaNaoConsultar };

export function FiltrosSimulador({
  filtros,
  onMudar,
  filiais,
  regioes,
  carregandoFiliais,
  consultando,
  onConsultar,
  cenario,
  onEscolherCenario,
  icmsSobreCbsLigada,
  custoMedioNaTela,
  onParametros,
  onNovoProduto,
  fornecedorTravado,
}: {
  filtros: EstadoDosFiltros;
  onMudar: (f: EstadoDosFiltros) => void;
  filiais: FilialDoSimulador[];
  /**
   * As regiões que o comprador pode escolher (`regioesDoComprador`), a do vínculo primeiro — só
   * com UMA filial marcada. Com várias, vem vazia: cada filial usa a região do seu vínculo.
   */
  regioes: RegiaoDoComprador[];
  carregandoFiliais: boolean;
  consultando: boolean;
  onConsultar: () => void;
  /** O cenário da Reforma (D10). Trocar não chama a rede: a grade recalcula na hora. */
  cenario: IdCenario;
  onEscolherCenario: (id: IdCenario) => void;
  /**
   * A lei "ICMS sobre a CBS (lei MG)" está valendo na conta (marcada E vale no cenário)? A flag mora
   * no quadro Parâmetros desde 18/12/2026 (Gabriel); o botão avisa "ICMS MG" para ela não sumir da vista.
   */
  icmsSobreCbsLigada: boolean;
  /** A fonte que o seletor mostra enquanto o comprador não escolhe: a da última consulta, ou o Winthor. */
  custoMedioNaTela: FonteDoCustoMedio;
  /** Abre o quadro "Parâmetros" dos cenários. */
  onParametros: () => void;
  /** Abre o quadro do produto novo — não depende de consulta (D23). */
  /** Ausente no modo Compra (spec 2026-12-03-simulador-modo-compra-design): produto novo não entra no termo. */
  onNovoProduto?: () => void;
  /** Etapa 4 (spec 2026-12-14, 6.2): na alteração, o fornecedor do pré-pedido, só para ler. */
  fornecedorTravado?: string;
}) {
  const motivo = motivoParaNaoConsultar(filtros);
  const pode = motivo === null && !consultando;
  const vinculo = regioes.find((r) => r.vinculo)?.numRegiao ?? null;
  /** Mais de uma filial marcada: cada uma usa a região do seu vínculo, e o seletor fica desligado. */
  const varias = filtros.filiais.length > 1;
  const natureza = CENARIOS.find((c) => c.id === cenario)?.natureza ?? "estimativa";
  const idCenario = useId();

  return (
    <form
      // Larguras fixas a partir de `sm`; abaixo, cada campo ocupa a linha (Gabriel, 30/11/2026:
      // compactar a tela). `flex-wrap` quebra em mais linhas em vez de criar rolagem horizontal.
      // Dois blocos (Gabriel, 30/11/2026): à esquerda, os campos e as ações, correndo da esquerda
      // para a direita e quebrando de linha quando não cabem; à direita, "Novo produto" e
      // Consultar, SEMPRE na primeira linha e no canto direito — antes e depois de consultar.
      className="flex flex-col gap-3 sm:flex-row sm:items-start"
      onSubmit={(e) => {
        // Enter num campo consulta, como o botão — sem recarregar a página.
        e.preventDefault();
        if (pode) onConsultar();
      }}
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-end gap-3">
      <Campo rotulo="Filial" className="w-full sm:w-[12rem]">
        {() => (
          // O seletor de filiais do DRE (Gabriel, 01/12/2026: "o mesmo padrão e comportamento"). A
          // lista é a das filiais com região vinculada, como antes. Trocar de filial volta à região
          // do vínculo: a escolha de região não é lembrada.
          <SeletorFiliais
            filiais={filiais}
            carregando={carregandoFiliais}
            selecionadas={filtros.filiais}
            onMudar={(lista) => onMudar({ ...filtros, filiais: lista, numRegiao: null })}
          />
        )}
      </Campo>

      {/* A região (30/11/2026): as ativas do cadastro do comprador, com a do vínculo primeiro.
          Uma opção só (ou nenhuma filial): desabilitado. */}
      <Campo rotulo="Região" className="w-full sm:w-[12rem]">
        {(id) => (
          <SelectComSeta
            id={id}
            // Uma escolhida que saiu das opções (ficou inativa) aparece como a do vínculo — e é
            // ela que o Consultar envia (a página aplica o mesmo regiaoNasOpcoes).
            value={varias ? "" : (regiaoNasOpcoes(filtros.numRegiao, regioes) ?? vinculo ?? "")}
            onChange={(e) => onMudar({ ...filtros, numRegiao: regiaoParaPedido(Number(e.target.value), vinculo) })}
            disabled={varias || regioes.length <= 1}
            title={
              varias
                ? "Com várias filiais, cada uma usa a região do seu vínculo."
                : regioes.length === 0
                ? "Escolha a filial"
                : regioes.length === 1
                  ? "A região do seu vínculo com a filial — a única ativa no seu cadastro"
                  : "A região dos preços: vem na do seu vínculo com a filial; dá para trocar por outra ativa do seu cadastro"
            }
            className="disabled:cursor-not-allowed disabled:opacity-70"
          >
            {/* Curto: "Do vínculo de cada filial" cortava em 12rem (print de 01/12/2026); a frase inteira está no title. */}
            {varias && <option value="">Do vínculo</option>}
            {!varias && regioes.length === 0 && <option value="">Escolha a filial</option>}
            {regioes.map((r) => (
              <option key={r.numRegiao} value={r.numRegiao}>
                {rotuloDaRegiao(r)}
              </option>
            ))}
          </SelectComSeta>
        )}
      </Campo>

      {/* A busca do DRE, com VÁRIOS fornecedores (24/11/2026): código + Enter vira ficha, e o
          próximo código entra junto. Obrigatório desde 01/12/2026 (Gabriel). */}
      <Campo
        rotulo="Fornecedor"
        className="w-full sm:w-[17rem]"
        dica="Obrigatório: digite o código e tecle Enter para incluir um fornecedor (pode incluir vários)"
      >
        {() =>
          fornecedorTravado ? (
            <span
              title="Na alteração, só o fornecedor do pré-pedido"
              className="flex h-[var(--altura-controle)] items-center rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] px-2 text-[var(--text-secondary)]"
            >
              {fornecedorTravado}
            </span>
          ) : (
          <SelecaoDeFornecedores
            tela="simulador"
            selecionados={filtros.fornecedores}
            onMudar={(lista) => onMudar({ ...filtros, fornecedores: lista })}
          />
          )
        }
      </Campo>

      {/* A fonte do custo médio (spec 2026-12-18), logo depois do Fornecedor (Gabriel, 18/12/2026):
          muda a consulta e vale no próximo Consultar, como a filial — por isso fica com os campos
          da consulta, com o rótulo em cima e a mesma altura dos outros. */}
      <Campo rotulo="Custo médio" className="w-full sm:w-[18.5rem]" dica={DICA_CUSTO_MEDIO}>
        {(id) => (
          <SelectComSeta
            id={id}
            value={filtros.custoMedio ?? custoMedioNaTela}
            onChange={(e) => onMudar({ ...filtros, custoMedio: e.target.value as FonteDoCustoMedio })}
          >
            {FONTES_DO_CUSTO_MEDIO.map((f) => (
              <option key={f.id} value={f.id}>
                {f.rotulo}
              </option>
            ))}
          </SelectComSeta>
        )}
      </Campo>

      {/* O cenário da Reforma (D10), com a cara do "Tipo de análise" do DRE. O selo CURTO vai no
          rótulo — sempre visível e sem alargar o campo (D17); o texto inteiro fica nesta mesma
          linha, entre as ações, só com preços na tela (Gabriel, 30/11/2026). */}
      {/* Uma grade de 2 colunas (Gabriel, 30/11/2026): em cima, o rótulo e o selo; embaixo, o
          seletor e o botão "Parâmetros". O selo fica na MESMA coluna do botão, com a largura
          dele e centralizado — exatamente alinhados. O rótulo não quebra palavras. */}
      <div className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-end gap-x-2 gap-y-2 sm:w-auto sm:grid-cols-[13rem_auto]">
        <label htmlFor={idCenario} className={ROTULO}>
          Cenário da Reforma
        </label>
        <SeloDoCenario natureza={natureza} curto className="justify-self-stretch text-center whitespace-nowrap" />
        <SelectComSeta
          id={idCenario}
          value={cenario}
          onChange={(e) => onEscolherCenario(e.target.value as IdCenario)}
          title="As alíquotas da Reforma usadas nas colunas de preço — trocar não consulta de novo"
        >
          {CENARIOS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.rotulo}
            </option>
          ))}
        </SelectComSeta>
            <button
              type="button"
              onClick={onParametros}
              title="Parâmetros dos cenários: as alíquotas de cada cenário e o crédito do fornecedor do Simples"
              className={cn(
                // `justify-self-stretch`: o botão e o selo de cima têm sempre a mesma largura.
                "inline-flex h-[var(--altura-controle)] shrink-0 justify-self-stretch items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-3",
                "text-[length:var(--fs-base)] font-medium whitespace-nowrap text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]",
                FOCO,
              )}
            >
              <IconeEngrenagem className="size-4" />
              Parâmetros
              {/* A lei MG ligada (18/12/2026): a flag está no quadro, mas o estado fica à vista. */}
              {icmsSobreCbsLigada && (
                <span
                  title="ICMS sobre a CBS (lei MG) ligado — altere no quadro Parâmetros"
                  className="rounded-[var(--radius-sm)] bg-[var(--primary-dim)] px-1.5 text-[length:var(--fs-rotulo)] font-semibold text-[var(--primary)]"
                >
                  ICMS MG
                </span>
              )}
            </button>
      </div>

      </div>

      {/* "Novo produto" e Consultar no canto direito da PRIMEIRA linha, sempre (Gabriel,
          30/11/2026). O "Novo produto" fica embaixo, na linha dos controles; o Consultar tem a
          ALTURA DO APURAR do DRE (Gabriel, 03/12/2026): do topo dos rótulos ao pé dos controles —
          rótulo (1,25rem) + espaço (0,5rem) + controle. `type="button"`, para não enviar o formulário. */}
      <div className="flex shrink-0 items-end justify-end gap-3">
      {onNovoProduto && (
      <button
        type="button"
        onClick={onNovoProduto}
        title="Simula um produto que não está no cadastro"
        className={cn(
          "inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] border px-3 text-[length:var(--fs-base)] font-medium whitespace-nowrap",
          "border-[var(--primary)] bg-[var(--primary-dim)] text-[var(--primary)] hover:bg-[var(--primary-glow)]",
          FOCO,
        )}
      >
        <IconeMais className="size-4" />
        Novo produto
      </button>
      )}

      <button
        type="submit"
        disabled={!pode}
        title={
          motivo ??
          (consultando ? "Consultando os produtos…" : "Busca os produtos da filial, região e fornecedores escolhidos")
        }
        className={cn(
          "flex h-[var(--altura-controle)] items-center justify-center gap-1.5 rounded-[var(--radius-md)] px-6 text-[length:var(--fs-base)] font-medium whitespace-nowrap sm:h-[calc(var(--altura-controle)+1.75rem)]",
          FOCO,
          "transition-colors duration-[var(--dur-fast)]",
          pode
            ? "bg-[var(--primary)] text-white hover:brightness-110"
            : "cursor-not-allowed bg-[var(--surface-3)] text-[var(--text-muted)]",
        )}
      >
        {!consultando && (
          <svg aria-hidden viewBox="0 0 12 12" className="size-3.5 shrink-0" fill="currentColor">
            <path d="M3 1.8v8.4a.6.6 0 0 0 .9.5l6.8-4.2a.6.6 0 0 0 0-1L3.9 1.3a.6.6 0 0 0-.9.5Z" />
          </svg>
        )}
        {consultando ? "Consultando" : "Consultar"}
      </button>
      </div>
    </form>
  );
}

/**
 * Rótulo + controle. O `id` liga o `<label>` ao campo, para o leitor de tela e o clique. `extra`
 * entra à direita do rótulo (o selo e o "⚙" do cenário); `dica` é o `title` do campo inteiro,
 * repetida em `sr-only` para o leitor de tela, como no DRE.
 */
function Campo({
  rotulo,
  className,
  extra,
  dica,
  children,
}: {
  rotulo: string;
  className?: string;
  extra?: ReactNode;
  dica?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div title={dica} className={cn("flex min-w-0 flex-col gap-2", className)}>
      {/* `min-h-5`: a linha do rótulo reserva a altura do selo do cenário; o `items-end` do
          formulário alinha os controles pela base de qualquer jeito. */}
      <div className="flex min-h-5 items-center justify-between gap-2 whitespace-nowrap">
        <label htmlFor={id} className={ROTULO}>
          {rotulo}
          {dica && <span className="sr-only">. {dica}</span>}
        </label>
        {extra}
      </div>
      {children(id)}
    </div>
  );
}

/**
 * O `<select>` com a cara do "Tipo de análise" do DRE — os três da linha 1 iguais (Gabriel,
 * 30/11/2026: compactar a tela). `appearance-none` apaga a seta do navegador e a nossa entra por
 * cima; o `pr-9` abre o espaço dela, e o `pointer-events-none` deixa o clique na seta abrir a lista.
 */
export function SelectComSeta({ className, ...props }: ComponentProps<"select">) {
  return (
    <div className="relative">
      <select {...props} className={cn(CAMPO, "appearance-none pr-9", className)} />
      <Seta className="pointer-events-none absolute top-1/2 right-[13px] -translate-y-1/2" />
    </div>
  );
}

/** A seta do "Tipo de análise" do DRE (cópia de `FiltrosDre.tsx`): o mesmo desenho, nos dois temas. */
export function Seta({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 12 12"
      className={cn(
        "size-3 shrink-0 text-[var(--text-muted)] transition-transform duration-[var(--dur-fast)] motion-reduce:transition-none",
        className,
      )}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2.5 4.5 6 8l3.5-3.5" />
    </svg>
  );
}

/** O "＋" do "Novo produto": o traço dos ícones da barra de ações (1,6 na grade de 20). */
function IconeMais({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round">
      <path d="M10 4v12M4 10h12" />
    </svg>
  );
}

/** A engrenagem dos "Parâmetros dos cenários", no mesmo traço. */
function IconeEngrenagem({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 20"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Engrenagem de 8 dentes (30/11/2026: o desenho anterior, raios soltos, parecia um sol).
          Desenhada aqui: o projeto não tem biblioteca de ícones (components/layout/Icones.tsx). */}
      <path d="M16.12 8.14L18.01 8.24L18.01 11.76L16.12 11.86L15.64 13.02L16.91 14.42L14.42 16.91L13.02 15.64L11.86 16.12L11.76 18.01L8.24 18.01L8.14 16.12L6.98 15.64L5.58 16.91L3.09 14.42L4.36 13.02L3.88 11.86L1.99 11.76L1.99 8.24L3.88 8.14L4.36 6.98L3.09 5.58L5.58 3.09L6.98 4.36L8.14 3.88L8.24 1.99L11.76 1.99L11.86 3.88L13.02 4.36L14.42 3.09L16.91 5.58L15.64 6.98Z" />
      <circle cx="10" cy="10" r="2.6" />
    </svg>
  );
}
