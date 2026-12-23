"use client";

import { useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { foraDoPadrao, opcoesAlteradas, reconciliarTravas, resumoDoAgrupamento, rotuloDoTipo } from "@/lib/rentabilidade/painel";
import { pedidoPadrao } from "@/lib/rentabilidade/pedido";
import {
  atalhosDaComparacao,
  comparando,
  desligarComparacao,
  escolherComparado,
  ligarComparacao,
  mudarComparado,
  mudarPeriodo,
} from "@/lib/rentabilidade/pedidoComparado";
import { MODOS_DE_PERIODO, atalhosDaRentabilidade } from "@/lib/rentabilidade/periodo";
import { avisoDeDuracoes } from "@/lib/periodoComparado";
import { ModalAgruparEFiltrar, ModalOpcoes } from "@/app/rentabilidade/ModaisDeFiltros";
import { BotaoApurar } from "@/components/ui/BotaoApurar";
import { CAMPO, CAMPO_DATA, Campo, ROTULO } from "@/components/ui/CampoDoFiltro";
import { ContagemDeAlteracoes } from "@/components/ui/ContagemDeAlteracoes";
import { AtalhosDePeriodo, MenuDePeriodo } from "@/components/ui/MenusDoPeriodo";
import { SeletorDeFiliais } from "@/components/ui/SeletorDeFiliais";
import type { ApuracaoRentabilidade, OpcoesRentabilidade } from "@/types/rentabilidade";

/**
 * As opções de enquanto o `/opcoes` não chega: o cabeçalho é desenhado com elas, já no lugar e
 * travado (`carregando`), como o da DRE enquanto as filiais carregam — e não um texto solto no
 * lugar dele. Nada daqui chega à API: com `carregando`, nenhum controle responde.
 */
export const OPCOES_CARREGANDO: OpcoesRentabilidade = {
  filiais: [],
  tiposVenda: [],
  dimensoes: [],
  acessos: { veCusto: false, veDespesas: false, veEstoque: false, veCkt: false, filtrosTravados: {} },
  padroes: { tipoAnalise: "", clienteEspecial: "", deduzirDevolucao: true, tiposCliente: [], tiposVenda: [], limiteGrafico: 10 },
};

/**
 * O cabeçalho da Rentabilidade (ESPECIFICACAO §6.1; tarefa 20c, aprovada pelo Gabriel em
 * 22/12/2026): **o cartão de filtros da DRE**, com as mesmas peças — o `Campo` com o rótulo em
 * cima, o seletor de filiais, o Período com o botão de modo e o relógio, o Apurar —, numa linha
 * só a partir de 1360px (ver `.grade-rentabilidade` no `globals.css`).
 *
 *   FILIAL · PERÍODO · OPÇÕES (1) · AGRUPAR E FILTRAR (2) · [limpar] [▶ Apurar]
 *
 * Opções antes de Agrupar e filtrar, também na ordem do Tab (pedido do Gabriel, 22/12/2026: "ele
 * deve aparecer primeiro no fluxo").
 *
 * Os números em balão azul são o do menu Exibição da DRE (`ContagemDeAlteracoes`): quantos
 * filtros e quantas opções saíram do padrão sem estarem à vista no campo.
 *
 * O que não cabe numa linha — as 37 dimensões com os filtros, as opções da 9815 — mora em dois
 * MODAIS, abertos pelos campos "Agrupar e filtrar" e "Opções", que mostram o resumo do que está
 * escolhido. Substitui a barra de duas linhas com painéis que expandiam na página (tarefa 20b),
 * que o Gabriel recusou: "seguir o padrão do DRE".
 *
 * **Os modais editam um rascunho.** Abrir copia o pedido; Aplicar o devolve à página
 * (`onMudar`); Cancelar, o × e o `Esc` o jogam fora. Quem decide se pode apurar, o aviso de
 * pedido pesado e o que vai para a API continua sendo a página.
 */
export function FiltrosRentabilidade({
  opcoes,
  pedido,
  onMudar,
  apurando,
  motivo,
  idMotivo,
  onApurar,
  onLimpar,
  refApurar,
  carregando = false,
}: {
  opcoes: OpcoesRentabilidade;
  pedido: ApuracaoRentabilidade;
  onMudar: (pedido: ApuracaoRentabilidade) => void;
  apurando: boolean;
  /** O que impede apurar, ou `null`. */
  motivo: string | null;
  /** O `id` do texto à vista com o motivo, quando a página o mostra. */
  idMotivo: string | undefined;
  onApurar: () => void;
  /**
   * O limpar: volta tudo ao padrão do `/opcoes`, sem pedir confirmação (decisão do controlador).
   * Só se habilita com algo fora do padrão (`foraDoPadrao`).
   */
  onLimpar: () => void;
  /** A página devolve o foco ao Apurar quando a apuração termina com o foco perdido. */
  refApurar: React.RefObject<HTMLButtonElement | null>;
  /**
   * O `/opcoes` ainda não chegou: o cabeçalho aparece fixo, com o seletor de filiais em
   * "Carregando…" (como na DRE) e o resto travado por um `<fieldset disabled>` — que desabilita
   * de uma vez todo controle dentro dele, inclusive os menus do Período.
   */
  carregando?: boolean;
}) {
  const refAgrupar = useRef<HTMLButtonElement>(null);
  const refOpcoes = useRef<HTMLButtonElement>(null);

  /**
   * O modal aberto e o rascunho dele, com os travados de quando abriu. O `/opcoes` recarrega quando a
   * rede volta: se os acessos mudarem com o modal aberto, o Aplicar passa o rascunho por
   * `reconciliarTravas` — a trava que deixou de existir sai, a nova entra —, como a página faz
   * com o pedido editado.
   */
  const [edicao, setEdicao] = useState<{
    modal: "agrupar" | "opcoes";
    rascunho: ApuracaoRentabilidade;
    travados: Record<string, string>;
  } | null>(null);

  const abrir = (modal: "agrupar" | "opcoes") => () =>
    setEdicao({ modal, rascunho: pedido, travados: opcoes.acessos.filtrosTravados });
  const mudarRascunho = (rascunho: ApuracaoRentabilidade) => setEdicao((e) => e && { ...e, rascunho });
  const cancelar = () => setEdicao(null);
  const aplicar = () => {
    if (edicao) onMudar(reconciliarTravas(edicao.rascunho, edicao.travados, opcoes.acessos.filtrosTravados));
    setEdicao(null);
  };

  const agrupamento = resumoDoAgrupamento(opcoes.dimensoes, pedido, opcoes.acessos);
  const padrao = pedidoPadrao(opcoes);
  const alteradas = opcoesAlteradas(pedido, padrao);
  const textoAlteradas = `${alteradas} ${alteradas === 1 ? "opção alterada" : "opções alteradas"}`;
  // O limpar só limpa o que há para limpar (pedido do Gabriel, 22/12/2026), e nunca no meio de
  // uma apuração: o pedido em andamento é o da tela.
  const limpavel = !apurando && foraDoPadrao(pedido, padrao);
  const tituloAgrupar = [agrupamento.titulo, ...agrupamento.travas.map((t) => `Travado: ${t}`)].join("\n");

  return (
    <>
      {/* O gabarito é o da DRE (`.grade-filtros`); `.grade-rentabilidade` troca as larguras
          da linha única pelas medidas desta tela. Ver o comentário no globals.css. */}
      <fieldset disabled={carregando} aria-busy={carregando} className="m-0 min-w-0 border-0 p-0">
        <section aria-label="Filtros da apuração" className="grade-filtros grade-rentabilidade">
          <Campo rotulo="Filial">
            <SeletorDeFiliais
              filiais={opcoes.filiais.map((f) => ({
                codFilial: f.codFilial,
                label: f.label,
                detalhe: [f.empresa, f.unidade, f.uf].filter(Boolean).join(" · ") || undefined,
              }))}
              carregando={carregando}
              selecionadas={pedido.filiais}
              onMudar={(filiais) => onMudar({ ...pedido, filiais })}
            />
          </Campo>

          <CampoPeriodo pedido={pedido} onMudar={onMudar} />

          <Campo rotulo="Opções">
            <button
              ref={refOpcoes}
              type="button"
              onClick={abrir("opcoes")}
              aria-haspopup="dialog"
              title={
                alteradas > 0
                  ? `${rotuloDoTipo(pedido.tipoAnalise)} — ${textoAlteradas} em relação ao padrão`
                  : `${rotuloDoTipo(pedido.tipoAnalise)} — as outras opções no padrão`
              }
              className={cn(CAMPO, "flex items-center gap-2 text-left")}
            >
              <span className={cn("min-w-0 flex-1 truncate", carregando && "text-[var(--text-muted)]")}>
                {carregando ? "Carregando…" : rotuloDoTipo(pedido.tipoAnalise)}
              </span>
              {/* Opção do modal fora do padrão muda os números sem nada à vista dizer por quê; o
                  balão diz, com o modal fechado. A frase inteira vai no `title`. */}
              <ContagemDeAlteracoes numero={alteradas} singular="opção alterada" plural="opções alteradas" />
              <IconeAjustes />
            </button>
          </Campo>

          <Campo rotulo="Agrupar e filtrar">
            <button
              ref={refAgrupar}
              type="button"
              onClick={abrir("agrupar")}
              aria-haspopup="dialog"
              title={tituloAgrupar}
              className={cn(CAMPO, "flex items-center gap-2 text-left")}
            >
              <span className={cn("min-w-0 flex-1 truncate", (carregando || agrupamento.vazio) && "text-[var(--text-muted)]")}>
                {carregando ? "Carregando…" : agrupamento.texto}
              </span>
              {/* Quantos filtros a pessoa digitou: só se veem abrindo o modal (a lista vai no
                  `title`). Os travados não contam — o cadeado ao lado os mostra. */}
              <ContagemDeAlteracoes
                numero={agrupamento.filtrosAlterados}
                singular="filtro alterado"
                plural="filtros alterados"
              />
              {/* O cadeado: um filtro é fixado pelos acessos. As razões vão no `title` e, por
                  extenso, dentro do modal; o fornecedor sem liberação, que impede apurar, em
                  vermelho. */}
              {agrupamento.travas.length > 0 && (
                <span className={agrupamento.semFornecedor ? "text-[var(--negative)]" : "text-[var(--warning)]"}>
                  <IconeCadeado />
                  <span className="sr-only">(com filtro travado pelos seus acessos)</span>
                </span>
              )}
              <IconeAjustes />
            </button>
          </Campo>

          <Campo>
            {/* O limpar à esquerda do Apurar (pedido do Gabriel, 22/12/2026). O Apurar ocupa a
                altura da célula, como na DRE (o `h-full` dele). Em duas colunas a célula fica
                sozinha na última fileira e não tem de onde herdar altura: o mínimo é o de um
                controle. */}
            <div className="flex min-h-[var(--altura-controle)] flex-1 gap-2">
              {/* `aria-disabled`, e não `disabled`: depois do clique ele se desabilita (tudo voltou
                  ao padrão), e um botão `disabled` jogaria o foco para o `<body>`. Assim o foco
                  fica onde estava, e o `title` diz por que ele está apagado. */}
              <button
                type="button"
                onClick={limpavel ? onLimpar : undefined}
                aria-disabled={!limpavel}
                aria-label="Limpar filtros"
                title={
                  limpavel
                    ? "Limpar filtros (volta ao padrão)"
                    : apurando
                      ? "Limpar filtros: espere a apuração terminar"
                      : "Limpar filtros: tudo já está no padrão"
                }
                className={cn(
                  "grid h-full w-[var(--altura-controle)] shrink-0 place-items-center rounded-[var(--radius-md)]",
                  "border border-[var(--border-strong)] bg-[var(--surface-2)] transition-colors duration-[var(--dur-fast)]",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
                  "text-[var(--text-secondary)]",
                  limpavel ? "cursor-pointer hover:text-[var(--negative)]" : "cursor-not-allowed opacity-50",
                )}
              >
                <IconeLimpar />
              </button>
              <BotaoApurar
                ref={refApurar}
                motivo={motivo}
                apurando={apurando}
                onApurar={onApurar}
                descritoPor={idMotivo}
              />
            </div>
          </Campo>
        </section>
      </fieldset>

      {/* Montados sempre, para o `<dialog>` existir quando o campo o abre; o conteúdo só é
          desenhado aberto. O rascunho, fechado, é o próprio pedido (não é desenhado). */}
      <ModalOpcoes
        aberto={edicao?.modal === "opcoes"}
        opcoes={opcoes}
        rascunho={edicao?.rascunho ?? pedido}
        onMudar={mudarRascunho}
        onCancelar={cancelar}
        onAplicar={aplicar}
        devolverFocoA={refOpcoes}
      />
      <ModalAgruparEFiltrar
        aberto={edicao?.modal === "agrupar"}
        opcoes={opcoes}
        rascunho={edicao?.rascunho ?? pedido}
        onMudar={mudarRascunho}
        onCancelar={cancelar}
        onAplicar={aplicar}
        devolverFocoA={refAgrupar}
      />
    </>
  );
}

/**
 * O Período, no desenho do da DRE (`CampoPeriodo` de `FiltrosDre`): o botão de modo à esquerda,
 * as duas datas de dia, o relógio dos atalhos à direita. Os atalhos terminam hoje no "Mês atual",
 * porque a Rentabilidade apura em Tempo Real (`atalhosDaRentabilidade`).
 *
 * **Comparar períodos** abre a segunda linha, com o "vs" no lugar do botão de modo, como o
 * comparativo da DRE. O segundo período acompanha o primeiro até a pessoa digitar uma data nele
 * (`lib/rentabilidade/pedidoComparado.ts`).
 *
 * Equivalente, e não o da DRE: o de lá edita o `FiltroApuracao` (modos por mês, por ano,
 * comparativo em que os intervalos são independentes), que não tem par aqui. As peças, as classes e
 * a ordem são as mesmas.
 */
function CampoPeriodo({
  pedido,
  onMudar,
}: {
  pedido: ApuracaoRentabilidade;
  onMudar: (pedido: ApuracaoRentabilidade) => void;
}) {
  const rotuloId = useId();
  const ligada = comparando(pedido);
  const comparado = pedido.comparacao ?? { inicio: null, fim: null };
  return (
    <div role="group" aria-labelledby={rotuloId} className="flex min-w-0 flex-col gap-2">
      <span id={rotuloId} className={ROTULO}>
        Período
      </span>
      {/* `linha-do-periodo`: no celular as datas não cabem lado a lado e a linha quebra
          (globals.css, fim da seção da Rentabilidade). */}
      <div className="linha-do-periodo flex items-center gap-1.5">
        <MenuDePeriodo
          modos={MODOS_DE_PERIODO}
          modo={ligada ? "comparar" : "periodo"}
          padrao={!ligada}
          rotulo={ligada ? "Período: dois períodos comparados" : "Período: um intervalo de datas"}
          onModo={(modo) => onMudar(modo === "comparar" ? ligarComparacao(pedido) : desligarComparacao(pedido))}
        />
        <input
          type="date"
          aria-label="Data inicial"
          value={pedido.inicio ?? ""}
          max={pedido.fim ?? undefined}
          onChange={(e) => onMudar(mudarPeriodo(pedido, { inicio: e.target.value || null }))}
          className={cn(CAMPO_DATA, "tabular")}
        />
        <span aria-hidden className="text-[var(--text-muted)]">
          →
        </span>
        <input
          type="date"
          aria-label="Data final"
          value={pedido.fim ?? ""}
          min={pedido.inicio ?? undefined}
          onChange={(e) => onMudar(mudarPeriodo(pedido, { fim: e.target.value || null }))}
          className={cn(CAMPO_DATA, "tabular")}
        />
        <AtalhosDePeriodo
          atalhos={atalhosDaRentabilidade}
          onEscolher={(inicio, fim) => onMudar(mudarPeriodo(pedido, { inicio, fim }))}
        />
      </div>
      {ligada && (
        <div className="linha-do-periodo flex items-center gap-1.5">
          <span
            aria-hidden
            className="grid h-[var(--altura-controle)] w-[var(--altura-controle)] shrink-0 place-items-center text-[length:var(--fs-rotulo)] font-semibold tracking-[0.08em] text-[var(--text-muted)] uppercase"
          >
            vs
          </span>
          <input
            type="date"
            aria-label="Comparar com: data inicial"
            value={comparado.inicio ?? ""}
            max={comparado.fim ?? undefined}
            onChange={(e) => onMudar(mudarComparado(pedido, { inicio: e.target.value || null }))}
            className={cn(CAMPO_DATA, "tabular")}
          />
          <span aria-hidden className="text-[var(--text-muted)]">
            →
          </span>
          <input
            type="date"
            aria-label="Comparar com: data final"
            value={comparado.fim ?? ""}
            min={comparado.inicio ?? undefined}
            onChange={(e) => onMudar(mudarComparado(pedido, { fim: e.target.value || null }))}
            className={cn(CAMPO_DATA, "tabular")}
          />
          <AtalhosDePeriodo
            atalhos={() => atalhosDaComparacao(pedido)}
            rotulo="Atalhos do período de comparação"
            onEscolher={(inicio, fim, id) => onMudar(escolherComparado(pedido, inicio, fim, id))}
          />
        </div>
      )}
      {/* A região viva existe com o modo ligado, e só o texto entra e sai (ver `AreaDoResultado`). */}
      {ligada && (
        <p role="status" className="text-[length:var(--fs-apoio)] leading-snug text-[var(--warning)] empty:sr-only">
          {avisoDeDuracoes(pedido, comparado)}
        </p>
      )}
    </div>
  );
}

/** Três controles deslizantes: "aqui se ajusta" — o campo abre um modal de edição. */
function IconeAjustes() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      className="size-[1.1em] shrink-0 text-[var(--text-muted)]"
    >
      <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" />
      <circle cx="15" cy="6" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="17" cy="18" r="2" />
    </svg>
  );
}

function IconeCadeado() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 12 12"
      className="size-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="2.5" y="5.5" width="7" height="5" rx="1" />
      <path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" />
    </svg>
  );
}

/**
 * Limpar: uma vassoura varrendo (pedido do Gabriel, 22/12/2026 — "no lugar de um ícone de
 * lixeira, … algo como uma vassoura limpando"). No traço da `Seta` e no `viewBox` dela e do
 * play do Apurar: contorno em `currentColor`, 12 × 12 e o mesmo `strokeWidth`. O cabo sobe
 * para a direita; embaixo à esquerda, a amarração e quatro cerdas que se abrem (desenhadas em pé e
 * giradas 45°); ao lado, dois traços curtos são o varrido. No tamanho do botão o traço grosso
 * junta as cerdas num leque cheio, que é o que se lê de longe — o peso fica o do play ao lado.
 * Do tamanho dos ícones vizinhos do cabeçalho (o relógio e as colunas do Período, `1.25em`),
 * para acompanhar a leitura ampliada.
 */
function IconeLimpar() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-[1.25em] shrink-0"
    >
      <path d="M11.23 0.77 7.27 4.73" />
      <path d="M6.07 3.53 8.47 5.93 7.34 7.06 4.94 4.66Z" />
      <path d="M4.94 4.66 0.56 7.06M5.75 5.47 2 8.51M6.53 6.25 3.49 10M7.34 7.06 4.94 11.44" />
      <path d="M8 11h2.6M9.4 9h1.4" />
    </svg>
  );
}
