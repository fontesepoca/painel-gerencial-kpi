"use client";

import { useId, type ComponentProps, type ReactNode, type Ref } from "react";
import { useLeitura } from "@/context/LeituraProvider";
import { useBotoesAlinhados } from "@/hooks/useBotoesAlinhados";
import { cn } from "@/lib/cn";
import { SelecaoDeFornecedores } from "@/components/dre-gerencial/SelecaoDeFornecedores";
import { LinkDeNavegacao } from "@/components/ui/LinkDeNavegacao";
import { Segmentado } from "@/components/ui/Segmentado";
import { SeletorFiliais } from "@/components/ui/SeletorFiliais";
import { CENARIOS, type IdCenario } from "@/lib/cenariosReforma";
import { FONTES_DO_CUSTO_MEDIO, rotuloDaFonte, type FonteDoCustoMedio } from "@/lib/custoMedio";
import {
  motivoParaNaoConsultar,
  regiaoNasOpcoes,
  regiaoParaPedido,
  rotuloDaRegiao,
  type RegiaoDoComprador,
} from "@/lib/filtroSimulador";
import type { ModoDoSimulador } from "@/lib/modoCompra";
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
 * bloco de baixo do cartão, e o "⚙" abre os Parâmetros. O selo dele fica só na grade (22/12/2026).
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

/** O modo do simulador (spec 2026-12-03-simulador-modo-compra-design): o que cada um põe na tela. */
const MODOS: readonly { valor: ModoDoSimulador; rotulo: string; dica: string }[] = [
  { valor: "simulacao", rotulo: "Simulação", dica: "Simular preços e produtos novos, sem carrinho" },
  { valor: "compra", rotulo: "Compra", dica: "As mesmas edições da simulação, com o carrinho e o pré-pedido" },
];

/** `whitespace-nowrap`: o rótulo nunca quebra palavras (Gabriel, 30/11/2026). */
export const ROTULO =
  "whitespace-nowrap text-[length:var(--fs-rotulo)] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]";

export const CAMPO =
  "h-[var(--altura-controle)] w-full min-w-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] " +
  "bg-[var(--surface-2)] px-[var(--campo-x,0.75rem)] text-[length:var(--fs-base)] text-[var(--text-primary)] " +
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
  temAlgoParaLimpar,
  onLimparSimulacao,
  fornecedorTravado,
  modo,
  onMudarModo,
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
  /** Há edição ou produto novo na aba? Sem nada, o "Limpar simulação" fica apagado. */
  temAlgoParaLimpar: boolean;
  /** Abre o quadro que pede a confirmação. O botão acompanha o "Novo produto": só no modo Simulação. */
  onLimparSimulacao: () => void;
  /** Etapa 4 (spec 2026-12-14, 6.2): na alteração, o fornecedor do pré-pedido, só para ler. */
  fornecedorTravado?: string;
  modo: ModoDoSimulador;
  /** Ausente na alteração do pré-pedido, que é sempre Compra (spec 2026-12-14, 6.2). */
  onMudarModo?: (modo: ModoDoSimulador) => void;
}) {
  const motivo = motivoParaNaoConsultar(filtros);
  const pode = motivo === null && !consultando;
  const vinculo = regioes.find((r) => r.vinculo)?.numRegiao ?? null;
  /** Mais de uma filial marcada: cada uma usa a região do seu vínculo, e o seletor fica desligado. */
  const varias = filtros.filiais.length > 1;
  const idCenario = useId();
  const { ampliada } = useLeitura();
  const { filial: refFilial, regiao: refRegiao, botoes: refBotoes } = useBotoesAlinhados(onNovoProduto !== undefined);

  return (
    <form
      // Larguras fixas a partir de `sm`; abaixo, cada campo ocupa a linha (Gabriel, 30/11/2026:
      // compactar a tela). `flex-wrap` quebra em mais linhas em vez de criar rolagem horizontal.
      // Dois blocos (Gabriel, 30/11/2026): à esquerda, os campos e as ações, correndo da esquerda
      // para a direita e quebrando de linha quando não cabem; à direita, "Novo produto" e
      // Consultar, SEMPRE na primeira linha e no canto direito — antes e depois de consultar.
      //
      // `--campo-x`: 8px de folga nos campos e nos botões, e 8px entre eles (Gabriel, 22/12/2026: tudo
      // numa linha só). O DRE usa os mesmos campos e, sem definir a variável, segue com 12px.
      className="flex flex-col gap-3 [--campo-x:0.5rem] sm:flex-row sm:items-start sm:gap-2"
      onSubmit={(e) => {
        // Enter num campo consulta, como o botão — sem recarregar a página.
        e.preventDefault();
        if (pode) onConsultar();
      }}
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-end gap-x-2 gap-y-3">
      {/* Cada campo tem um mínimo, que decide a quebra da linha, e um máximo (22/12/2026). O espaço que
          sobra vai primeiro ao Custo médio e à Região, os textos longos. */}
      <Campo
        ref={refFilial}
        rotulo="Filial"
        // Na ampliada, 1rem a mais, tirado do Fornecedor: o "Novo produto" copia esta largura ao descer.
        className={
          ampliada ? "w-full sm:max-w-[12rem] sm:flex-[1_1_9rem]" : "w-full sm:max-w-[12rem] sm:flex-[1_1_8rem]"
        }
      >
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
      <Campo
        ref={refRegiao}
        rotulo="Região"
        className={
          ampliada
            ? "w-full sm:max-w-[12rem] sm:flex-[8_1_calc(var(--fs-base)*6.7+2.3rem)]"
            : "w-full sm:max-w-[12rem] sm:flex-[8_1_7.5rem]"
        }
      >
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
        // Escolhido, o campo mostra só o código ou "3 forn."; na alteração, o nome do fornecedor.
        className={
          fornecedorTravado
            ? "w-full sm:w-[17rem]"
            : ampliada
              ? "w-full sm:max-w-[12rem] sm:flex-[1_1_7rem]"
              : "w-full sm:max-w-[12rem] sm:flex-[1_1_8rem]"
        }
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
          da consulta, com o rótulo em cima e a mesma altura dos outros. Na leitura ampliada os nomes
          são os curtos (`rotuloDaFonte`), e o campo é mais estreito: a sobra vai para a Região. */}
      <Campo
        rotulo="Custo médio"
        className={
          ampliada
            ? "w-full sm:max-w-[12rem] sm:flex-[1_1_calc(var(--fs-base)*7.6+2.3rem)]"
            : "w-full sm:max-w-[18rem] sm:flex-[10_1_calc(var(--fs-base)*11.2+2.3rem)]"
        }
        dica={DICA_CUSTO_MEDIO}
      >
        {(id) => (
          <SelectComSeta
            id={id}
            value={filtros.custoMedio ?? custoMedioNaTela}
            onChange={(e) => onMudar({ ...filtros, custoMedio: e.target.value as FonteDoCustoMedio })}
          >
            {FONTES_DO_CUSTO_MEDIO.map((f) => (
              <option key={f.id} value={f.id}>
                {rotuloDaFonte(f.id, ampliada)}
              </option>
            ))}
          </SelectComSeta>
        )}
      </Campo>

      {/* O cenário da Reforma (D10), com a cara do "Tipo de análise" do DRE. Uma grade de 2 colunas:
          em cima, o rótulo; embaixo, o seletor e o botão "Parâmetros". O selo curto que ficava em cima
          do botão saiu (Gabriel, 22/12/2026): repetia o inteiro, que fica junto dos preços, no
          cabeçalho da grade (D17). O rótulo tem a altura dos do `Campo` (`min-h-5`), para o
          Consultar terminar na linha dos campos. */}
      <div className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-end gap-x-1.5 gap-y-2 sm:w-auto sm:grid-cols-[11.25rem_auto]">
        <div className="col-span-2 flex min-h-5 items-center">
          <label htmlFor={idCenario} className={ROTULO}>
            Cenário da Reforma
          </label>
        </div>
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
                "inline-flex h-[var(--altura-controle)] shrink-0 items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-2",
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

      {/* O MODO, depois do "Parâmetros" (Gabriel, 22/12/2026), no desenho do Regime do DRE: as duas
          opções à vista. Antes era um interruptor na barra do topo, que só mostrava o modo ligado.
          Na leitura normal, as duas com a mesma largura; na ampliada, a linha não tem essa sobra. */}
      {onMudarModo && (
        <Campo rotulo="Modo" className={ampliada ? "w-full sm:w-auto" : "w-full sm:w-[11rem]"}>
          {() => (
            <Segmentado
              destaque
              rotulo="Modo"
              opcoes={MODOS}
              valor={modo}
              onMudar={(v) => onMudarModo(v as ModoDoSimulador)}
            />
          )}
        </Campo>
      )}
      {/* NA LEITURA NORMAL, OS DOIS MODOS COM AS MESMAS MEDIDAS (Gabriel, 22/12/2026): no Compra, este
          vazio guarda o lugar do "Novo produto" e do "Limpar" (as larguras mais os espaços), e os campos não mudam
          de tamanho nem de posição ao trocar de modo. Só onde a Simulação cabe em uma linha (o "ICMS MG"
          pede mais 68px): abaixo disso os dois descem, e a linha já é igual nos dois modos. */}
      {!ampliada && onMudarModo && !onNovoProduto && (
        <div
          aria-hidden
          className={cn(
            "-ml-2 hidden max-w-[15.125rem] flex-[1000_1_0%]",
            icmsSobreCbsLigada ? "min-[1838px]:block" : "min-[1770px]:block",
          )}
        />
      )}

      {/* "Novo produto" e "Limpar simulação", juntos: os últimos da linha dos campos, para serem os
          PRIMEIROS a descer quando falta espaço (Gabriel, 22/12/2026) — antes era o Modo, que saía do
          lugar ao ser clicado. Na mesma linha, ficam ao lado do Modo; embaixo, no começo, com as larguras
          da Filial e da Região (`useBotoesAlinhados`). `type="button"`, para não enviar o formulário. */}
      {onNovoProduto && (
      <div ref={refBotoes} className="flex gap-2">
      <button
        type="button"
        onClick={onNovoProduto}
        title="Simula um produto que não está no cadastro"
        className={cn(
          "inline-flex h-[var(--altura-controle)] w-[var(--largura-filial,auto)] items-center justify-center gap-1.5 rounded-[var(--radius-md)] border px-2 text-[length:var(--fs-base)] font-medium whitespace-nowrap",
          "border-[var(--primary)] bg-[var(--primary-dim)] text-[var(--primary)] hover:bg-[var(--primary-glow)]",
          FOCO,
        )}
      >
        <IconeMais className="size-4 shrink-0" />
        Novo produto
      </button>
      {/* O mesmo quadro do "Descartar edições" do "⋯", com a confirmação (Gabriel, 22/12/2026). Em duas
          linhas e na letra de apoio, como o link dos pré-pedidos: "Limpar" sozinho pareceria os filtros. */}
      <button
        type="button"
        disabled={!temAlgoParaLimpar}
        onClick={onLimparSimulacao}
        title={temAlgoParaLimpar ? "Apaga as edições e os produtos novos desta aba, com confirmação" : "Nenhuma edição para limpar"}
        className={cn(
          "inline-flex h-[var(--altura-controle)] w-[var(--largura-regiao,auto)] items-center justify-center gap-1.5 rounded-[var(--radius-md)] border px-2 text-left text-[length:var(--fs-apoio)] leading-[1.15] font-medium whitespace-nowrap",
          temAlgoParaLimpar
            ? "border-[var(--border-strong)] text-[var(--negative)] hover:border-[var(--negative)] hover:bg-[var(--negative-glow)]"
            : "cursor-not-allowed border-[var(--border)] text-[var(--text-muted)]",
          FOCO,
        )}
      >
        <IconeLixeira className="size-4 shrink-0" />
        <span>
          Limpar
          <br />
          simulação
        </span>
      </button>
      </div>
      )}
      </div>

      {/* O link dos pré-pedidos e o Consultar no canto direito da PRIMEIRA linha, sempre (Gabriel,
          30/11/2026), os dois com a ALTURA DO APURAR do DRE (Gabriel, 03/12 e 22/12/2026): do topo dos
          rótulos ao pé dos controles — rótulo (1,25rem) + espaço (0,5rem) + controle. */}
      <div className="flex shrink-0 flex-wrap items-end justify-end gap-2">
      {/* A lista de pré-pedidos e a exportação (spec 2026-12-11-simulador-exportar, 6), ao lado do
          Consultar (Gabriel, 22/12/2026). O "existentes" separa o que ela consulta do que ele consulta. */}
      <LinkDeNavegacao emDuasLinhas href="/simulador-preco/pre-pedidos" sentido="ir">
        <span>
          Consultar pré-pedidos
          <br />
          existentes
        </span>
      </LinkDeNavegacao>

      <button
        type="submit"
        disabled={!pode}
        title={
          motivo ??
          (consultando ? "Consultando os produtos…" : "Busca os produtos da filial, região e fornecedores escolhidos")
        }
        className={cn(
          // A forma do Apurar do DRE, `px-6` inclusive (Gabriel, 22/12/2026: "deixe ele como o do DRE").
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
 * entra à direita do rótulo; `dica` é o `title` do campo inteiro,
 * repetida em `sr-only` para o leitor de tela, como no DRE.
 */
function Campo({
  ref,
  rotulo,
  className,
  extra,
  dica,
  children,
}: {
  ref?: Ref<HTMLDivElement>;
  rotulo: string;
  className?: string;
  extra?: ReactNode;
  dica?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div ref={ref} title={dica} className={cn("flex min-w-0 flex-col gap-2", className)}>
      {/* `min-h-5`: a linha do rótulo tem a mesma altura em todos os campos; o `items-end` do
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
 * cima; o `pr` (36px, ou 28 com a `--campo-x` do cartão) abre o espaço dela, e o `pointer-events-none` deixa o clique na seta abrir a lista.
 */
export function SelectComSeta({ className, ...props }: ComponentProps<"select">) {
  return (
    <div className="relative">
      <select {...props} className={cn(CAMPO, "appearance-none pr-[calc(var(--campo-x,0.75rem)*2+0.75rem)] text-ellipsis", className)} />
      <Seta className="pointer-events-none absolute top-1/2 right-[calc(var(--campo-x,0.75rem)+1px)] -translate-y-1/2" />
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

/** A lixeira do "⋯" (`BarraDeAcoes`), copiada: importar de lá fecharia um ciclo com este arquivo. */
function IconeLixeira({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3.5 5.5h13M8 5.5V4h4v1.5M5 5.5l.8 10.5a1 1 0 0 0 1 .9h6.4a1 1 0 0 0 1-.9L15 5.5" />
      <path d="M8.5 9v5M11.5 9v5" />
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
