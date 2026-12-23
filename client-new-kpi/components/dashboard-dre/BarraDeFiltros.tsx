"use client";

import { useId, useState } from "react";
import { useIsFetching } from "@tanstack/react-query";
import { cn } from "@/lib/cn";
import { useFiliais } from "@/hooks/useDreGerencial";
import { useFiltrosDoDashboard } from "@/hooks/useFiltrosDoDashboard";
import {
  ajustar,
  atalhosDaBase,
  atalhosDoDashboard,
  type FiltrosDoDashboard,
} from "@/lib/dashboardDre/filtros";
import { Segmentado } from "@/components/dre-gerencial/FiltrosDre";
import { PlayIcone } from "@/components/ui/BotaoApurar";
import { CAMPO_DATA, Campo } from "@/components/ui/CampoDoFiltro";
import { AtalhosDePeriodo } from "@/components/ui/MenusDoPeriodo";
import { SeletorFiliais } from "@/components/ui/SeletorFiliais";

/**
 * Os filtros do dashboard, com as MESMAS peças da barra do DRE Gerencial — seletor de filiais,
 * controle segmentado, datas com o relógio de atalhos e o Apurar com o play, do mesmo tamanho.
 * **Numa linha só** (08/12/2026): filial estreita, estornados num interruptor e os dois
 * períodos lado a lado.
 *
 * **Dois períodos independentes** (08/12/2026): o principal e a base, cada um com as suas datas
 * e o seu relógio, como o comparativo do DRE. "Período anterior" e "Mesmo período do ano
 * anterior" são atalhos da base — enquanto ela vem de um deles, acompanha o principal; mexer
 * numa data dela a torna personalizada (`ajustar`, testado no dd1).
 *
 * É um rascunho: só o **Apurar** escreve na URL — uma apuração leva dezenas de segundos, e
 * cada clique num controle não pode disparar uma.
 */
export function BarraDeFiltros() {
  const { filtros, aplicar } = useFiltrosDoDashboard();
  // O rascunho recomeça quando a URL muda por fora (voltar do navegador, link novo): ele guarda
  // a URL de que partiu, e se ela mudou usa os filtros novos.
  const chaveDaUrl = JSON.stringify(filtros);
  const [rascunho, setRascunho] = useState<{ chave: string; f: FiltrosDoDashboard }>({
    chave: chaveDaUrl,
    f: filtros,
  });
  const f = rascunho.chave === chaveDaUrl ? rascunho.f : filtros;
  const mudar = (parte: Partial<FiltrosDoDashboard>) =>
    setRascunho({ chave: chaveDaUrl, f: ajustar(f, parte) });

  const filiais = useFiliais();
  const apurando = useIsFetching({ queryKey: ["dashboard-dre"] }) > 0;
  const motivo = impedimento(f);
  const podeApurar = motivo === null && !apurando;

  return (
    <form
      className="grade-filtros-dashboard"
      onSubmit={(e) => {
        e.preventDefault();
        if (podeApurar) aplicar(f);
      }}
    >
      <Campo rotulo="Filial">
        <SeletorFiliais
          filiais={filiais.data ?? []}
          carregando={filiais.isPending}
          selecionadas={f.filiais}
          onMudar={(filiaisEscolhidas) => mudar({ filiais: filiaisEscolhidas })}
        />
      </Campo>

      <Campo rotulo="Regime">
        <Segmentado
          opcoes={[
            { valor: "competencia", rotulo: "Competência", ativa: true },
            { valor: "caixa", rotulo: "Caixa", ativa: true },
          ]}
          valor={f.regime}
          onMudar={(v) => mudar({ regime: v as FiltrosDoDashboard["regime"] })}
        />
      </Campo>

      {/* Interruptor (08/12/2026), e não o segmentado "Ocultar | Incluir": a metade da largura,
          para a barra caber numa linha. O texto ao lado do trilho diz o estado ATUAL. */}
      <Campo rotulo="Estornados">
        <InterruptorDeEstornados
          ocultar={f.ocultarBaixas}
          onMudar={(ocultarBaixas) => mudar({ ocultarBaixas })}
        />
      </Campo>

      <Campo rotulo="Principal">
        <Intervalo
          nome="período principal"
          inicio={f.inicio}
          fim={f.fim}
          onInicio={(inicio) => mudar({ inicio })}
          onFim={(fim) => mudar({ fim })}
          atalhos={atalhosDoDashboard}
          onAtalho={(inicio, fim) => mudar({ inicio, fim })}
        />
      </Campo>

      <CampoDaBase f={f} mudar={mudar} />

      <Campo>
        <button
          type="submit"
          disabled={!podeApurar}
          // O motivo fica no title, como no DRE: "escolha ao menos uma filial" é o estado de
          // quem acabou de abrir a tela, e o corpo da página já diz isso com espaço.
          title={motivo ?? undefined}
          className={cn(
            // As classes do Apurar do DRE: `h-full` ocupa a célula inteira — rótulo mais os dois
            // períodos —, que é o que dá ao botão a presença de ação principal.
            "flex h-full w-full items-center justify-center gap-1.5 rounded-[var(--radius-md)] px-6 text-[length:var(--fs-base)] font-medium whitespace-nowrap",
            "transition-colors duration-[var(--dur-fast)]",
            podeApurar
              ? "bg-[var(--primary)] text-white hover:brightness-110"
              : "cursor-not-allowed bg-[var(--surface-3)] text-[var(--text-muted)]",
          )}
        >
          {!apurando && <PlayIcone />}
          {apurando ? "Apurando" : "Apurar"}
        </button>
      </Campo>
    </form>
  );
}

/** O que impede a apuração, em texto — o mesmo que a tela vazia mostra, centralizado. */
export function impedimento(f: FiltrosDoDashboard): string | null {
  if (f.filiais.length === 0) return "Escolha ao menos uma filial";
  if (!f.inicio || !f.fim) return "Preencha as datas do período principal";
  if (f.inicio > f.fim) return "A data inicial do período principal é depois da final";
  if (!f.baseInicio || !f.baseFim) return "Preencha as datas do período base";
  if (f.baseInicio > f.baseFim) return "A data inicial do período base é depois da final";
  return null;
}

/** De onde a base veio, curto: cabe na linha do rótulo ao lado de "Base". */
const ORIGEM_DA_BASE: Record<FiltrosDoDashboard["comparacao"], { curta: string; longa: string }> = {
  anterior: {
    curta: "período anterior",
    longa: "Período anterior ao principal — acompanha o principal até você mudar uma data da base",
  },
  "ano-anterior": {
    curta: "ano anterior",
    longa: "Mesmo período do ano anterior — acompanha o principal até você mudar uma data da base",
  },
  personalizado: {
    curta: "datas escolhidas",
    longa: "Datas escolhidas — não mudam quando o principal muda",
  },
};

/**
 * A base, ao lado do principal (08/12/2026: antes, um embaixo do outro, dobravam a altura da
 * barra). Na linha do rótulo, à direita, a ORIGEM da base — sem ela, a base mudar sozinha
 * quando o principal muda pareceria defeito. O texto longo fica no `title`.
 */
function CampoDaBase({
  f,
  mudar,
}: {
  f: FiltrosDoDashboard;
  mudar: (parte: Partial<FiltrosDoDashboard>) => void;
}) {
  const rotuloId = useId();
  const origem = ORIGEM_DA_BASE[f.comparacao];

  return (
    <div role="group" aria-labelledby={rotuloId} className="flex min-w-0 flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        {/* O mesmo estilo do `ROTULO` dos outros campos (FiltrosDre). */}
        <span
          id={rotuloId}
          className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.14em] text-[var(--text-muted)] uppercase"
        >
          Base
        </span>
        <span
          title={origem.longa}
          className="truncate text-[length:var(--fs-rotulo)] text-[var(--text-muted)]"
        >
          {origem.curta}
        </span>
      </div>
      <Intervalo
        nome="período base"
        inicio={f.baseInicio}
        fim={f.baseFim}
        onInicio={(baseInicio) => mudar({ baseInicio })}
        onFim={(baseFim) => mudar({ baseFim })}
        atalhos={() => atalhosDaBase({ inicio: f.inicio, fim: f.fim })}
        onAtalho={(baseInicio, baseFim, id) =>
          id === "anterior" || id === "ano-anterior"
            ? mudar({ comparacao: id })
            : mudar({ baseInicio, baseFim, comparacao: "personalizado" })
        }
      />
    </div>
  );
}

/**
 * Ocultar ou incluir os títulos estornados. Interruptor de verdade (`role="switch"`), com o
 * desenho do "Tema claro" do cabeçalho, mas na altura dos controles da barra. Ligado = oculta,
 * que é o padrão e o que a 9815 mostra.
 */
function InterruptorDeEstornados({
  ocultar,
  onMudar,
}: {
  ocultar: boolean;
  onMudar: (ocultar: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ocultar}
      aria-label="Ocultar títulos estornados"
      title={
        ocultar
          ? "Os títulos estornados estão fora da apuração. Clique para incluí-los."
          : "Os títulos estornados entram na apuração. Clique para ocultá-los."
      }
      onClick={() => onMudar(!ocultar)}
      className={cn(
        "flex h-[var(--altura-controle)] w-full items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3",
        "text-[length:var(--fs-base)] whitespace-nowrap text-[var(--text-secondary)] transition-colors duration-[var(--dur-fast)] hover:text-[var(--text-primary)]",
        "focus-visible:border-[var(--primary)] focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)] focus-visible:outline-none",
      )}
    >
      <span
        aria-hidden
        className="relative h-5 w-9 shrink-0 rounded-full transition-colors duration-[var(--dur-fast)]"
        style={{ background: ocultar ? "var(--primary)" : "var(--surface-4)" }}
      >
        <span
          className="absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.35)] transition-transform duration-[var(--dur-fast)] motion-reduce:transition-none"
          style={{ transform: ocultar ? "translateX(1rem)" : "translateX(0)" }}
        />
      </span>
      {ocultar ? "Ocultar" : "Incluir"}
    </button>
  );
}

function Intervalo({
  nome,
  inicio,
  fim,
  onInicio,
  onFim,
  atalhos,
  onAtalho,
}: {
  nome: string;
  inicio: string;
  fim: string;
  onInicio: (v: string) => void;
  onFim: (v: string) => void;
  atalhos: () => { id: string; rotulo: string; dataInicio: string; dataFim: string }[];
  onAtalho: (inicio: string, fim: string, id: string) => void;
}) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <input
        type="date"
        aria-label={`Data inicial do ${nome}`}
        value={inicio}
        max={fim || undefined}
        onChange={(e) => onInicio(e.target.value)}
        className={cn(CAMPO_DATA, "tabular")}
      />
      <span aria-hidden className="text-[var(--text-muted)]">
        →
      </span>
      <input
        type="date"
        aria-label={`Data final do ${nome}`}
        value={fim}
        min={inicio || undefined}
        onChange={(e) => onFim(e.target.value)}
        className={cn(CAMPO_DATA, "tabular")}
      />
      <AtalhosDePeriodo rotulo={`Atalhos do ${nome}`} atalhos={atalhos} onEscolher={onAtalho} />
    </div>
  );
}
