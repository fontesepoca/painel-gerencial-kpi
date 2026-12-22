"use client";

import { useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { foraDoPadrao, opcoesAlteradas, reconciliarTravas, resumoDoAgrupamento, rotuloDoTipo } from "@/lib/rentabilidade/painel";
import { pedidoPadrao } from "@/lib/rentabilidade/pedido";
import { MODOS_DE_PERIODO, atalhosDaRentabilidade } from "@/lib/rentabilidade/periodo";
import { ModalAgruparEFiltrar, ModalOpcoes } from "@/app/rentabilidade/ModaisDeFiltros";
import { BotaoApurar } from "@/components/ui/BotaoApurar";
import { CAMPO, CAMPO_DATA, Campo, ROTULO } from "@/components/ui/CampoDoFiltro";
import { ContagemDeAlteracoes } from "@/components/ui/ContagemDeAlteracoes";
import { AtalhosDePeriodo, MenuDePeriodo } from "@/components/ui/MenusDoPeriodo";
import { SeletorDeFiliais } from "@/components/ui/SeletorDeFiliais";
import type { ApuracaoRentabilidade, OpcoesRentabilidade } from "@/types/rentabilidade";

/**
 * O cabeçalho da Rentabilidade (ESPECIFICACAO §6.1; tarefa 20c, aprovada pelo Gabriel em
 * 22/12/2026): **o cartão de filtros da DRE**, com as mesmas peças — o `Campo` com o rótulo em
 * cima, o seletor de filiais, o Período com o botão de modo e o relógio, o Apurar —, numa linha
 * só a partir de 1360px (ver `.grade-rentabilidade` no `globals.css`).
 *
 *   FILIAL · PERÍODO · AGRUPAR E FILTRAR (2) · OPÇÕES (1) · [lixeira] [▶ Apurar]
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
   * A lixeira: volta tudo ao padrão do `/opcoes`, sem pedir confirmação (decisão do controlador).
   * Só se habilita com algo fora do padrão (`foraDoPadrao`).
   */
  onLimpar: () => void;
  /** A página devolve o foco ao Apurar quando a apuração termina com o foco perdido. */
  refApurar: React.RefObject<HTMLButtonElement | null>;
}) {
  const refAgrupar = useRef<HTMLButtonElement>(null);
  const refOpcoes = useRef<HTMLButtonElement>(null);

  /**
   * O modal aberto e o rascunho dele, com os travados de quando abriu. O `/opcoes` revalida a
   * cada minuto: se os acessos mudarem com o modal aberto, o Aplicar passa o rascunho por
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
  // A lixeira só limpa o que há para limpar (pedido do Gabriel, 22/12/2026), e nunca no meio de
  // uma apuração: o pedido em andamento é o da tela.
  const limpavel = !apurando && foraDoPadrao(pedido, padrao);
  const tituloAgrupar = [agrupamento.titulo, ...agrupamento.travas.map((t) => `Travado: ${t}`)].join("\n");

  return (
    <>
      {/* O gabarito é o da DRE (`.grade-filtros`); `.grade-rentabilidade` troca as larguras
          da linha única pelas medidas desta tela. Ver o comentário no globals.css. */}
      <section aria-label="Filtros da apuração" className="grade-filtros grade-rentabilidade">
        <Campo rotulo="Filial">
          <SeletorDeFiliais
            filiais={opcoes.filiais.map((f) => ({
              codFilial: f.codFilial,
              label: f.label,
              detalhe: [f.empresa, f.unidade, f.uf].filter(Boolean).join(" · ") || undefined,
            }))}
            carregando={false}
            selecionadas={pedido.filiais}
            onMudar={(filiais) => onMudar({ ...pedido, filiais })}
          />
        </Campo>

        <CampoPeriodo pedido={pedido} onMudar={onMudar} />

        <Campo rotulo="Agrupar e filtrar">
          <button
            ref={refAgrupar}
            type="button"
            onClick={abrir("agrupar")}
            aria-haspopup="dialog"
            title={tituloAgrupar}
            className={cn(CAMPO, "flex items-center gap-2 text-left")}
          >
            <span className={cn("min-w-0 flex-1 truncate", agrupamento.vazio && "text-[var(--text-muted)]")}>
              {agrupamento.texto}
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
            <span className="min-w-0 flex-1 truncate">{rotuloDoTipo(pedido.tipoAnalise)}</span>
            {/* Opção do modal fora do padrão muda os números sem nada à vista dizer por quê; o
                balão diz, com o modal fechado. A frase inteira vai no `title`. */}
            <ContagemDeAlteracoes numero={alteradas} singular="opção alterada" plural="opções alteradas" />
            <IconeAjustes />
          </button>
        </Campo>

        <Campo>
          {/* A lixeira à esquerda do Apurar (pedido do Gabriel, 22/12/2026). O Apurar ocupa a
              altura da célula, como na DRE (o `h-full` dele). Em duas colunas a célula fica
              sozinha na última fileira e não tem de onde herdar altura: o mínimo é o de um
              controle. */}
          <div className="flex min-h-[var(--altura-controle)] flex-1 gap-2">
            {/* `aria-disabled`, e não `disabled`: depois do clique ela se desabilita (tudo voltou
                ao padrão), e um botão `disabled` jogaria o foco para o `<body>`. Assim o foco
                fica onde estava, e o `title` diz por que ela está apagada. */}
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
              <IconeLixeira />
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

      {/* Montados sempre, para o `<dialog>` existir quando o campo o abre; o conteúdo só é
          desenhado aberto. O rascunho, fechado, é o próprio pedido (não é desenhado). */}
      <ModalAgruparEFiltrar
        aberto={edicao?.modal === "agrupar"}
        opcoes={opcoes}
        rascunho={edicao?.rascunho ?? pedido}
        onMudar={mudarRascunho}
        onCancelar={cancelar}
        onAplicar={aplicar}
        devolverFocoA={refAgrupar}
      />
      <ModalOpcoes
        aberto={edicao?.modal === "opcoes"}
        opcoes={opcoes}
        rascunho={edicao?.rascunho ?? pedido}
        onMudar={mudarRascunho}
        onCancelar={cancelar}
        onAplicar={aplicar}
        devolverFocoA={refOpcoes}
      />
    </>
  );
}

/**
 * O Período, no desenho do da DRE (`CampoPeriodo` de `FiltrosDre`): o botão de modo à esquerda,
 * as duas datas de dia, o relógio dos atalhos à direita. O modo é um só por ora — "Comparar
 * períodos" aparece no menu como "em breve" (`MODOS_DE_PERIODO`) —, e os atalhos terminam hoje
 * no "Mês atual", porque a Rentabilidade apura em Tempo Real (`atalhosDaRentabilidade`).
 *
 * Equivalente, e não o da DRE: o de lá edita o `FiltroApuracao` (modos por mês, por ano,
 * comparativo com segundo intervalo), que não tem par aqui. As peças, as classes e a ordem são
 * as mesmas.
 */
function CampoPeriodo({
  pedido,
  onMudar,
}: {
  pedido: ApuracaoRentabilidade;
  onMudar: (pedido: ApuracaoRentabilidade) => void;
}) {
  const rotuloId = useId();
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
          modo="periodo"
          padrao
          rotulo="Período: um intervalo de datas"
          // O único modo pronto é o atual: escolhê-lo não muda nada.
          onModo={() => {}}
        />
        <input
          type="date"
          aria-label="Data inicial"
          value={pedido.inicio ?? ""}
          max={pedido.fim ?? undefined}
          onChange={(e) => onMudar({ ...pedido, inicio: e.target.value || null })}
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
          onChange={(e) => onMudar({ ...pedido, fim: e.target.value || null })}
          className={cn(CAMPO_DATA, "tabular")}
        />
        <AtalhosDePeriodo
          atalhos={atalhosDaRentabilidade}
          onEscolher={(inicio, fim) => onMudar({ ...pedido, inicio, fim })}
        />
      </div>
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

/** A lixeira, no traço dos outros ícones do campo (o relógio, as colunas). */
function IconeLixeira() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-[1.25em]"
    >
      <path d="M4 7h16" />
      <path d="M10 11v6M14 11v6" />
      <path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" />
      <path d="M9 7V4h6v3" />
    </svg>
  );
}
