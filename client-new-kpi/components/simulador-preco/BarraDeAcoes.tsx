"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { TAMANHO_MAXIMO_DA_BUSCA } from "@/lib/filtroSimulador";
import { MenuDeFiltros } from "@/components/simulador-preco/MenuDeFiltros";
import { SeloDoCenario } from "@/components/simulador-preco/SeloDoCenario";
import type { NaturezaDoCenario } from "@/lib/cenariosReforma";
import type { Classe } from "@/types/simulador-preco";

/**
 * As ações da simulação (Gabriel, 30/11/2026: "não está tão visual"): o "Giro", o "Só simulados"
 * (liga/desliga, com a contagem dentro), "Desfazer", o menu "⋯" com o "Limpar simulações" — ação
 * que apaga, fora da vista e com a confirmação de sempre —, o selo inteiro do cenário e o "Salvar
 * simulação", o único botão cheio, com o aviso de alterações não salvas ao lado.
 *
 * <b>Gabriel, 30/11/2026: tudo numa linha à esquerda.</b> Deixou de ser um cartão à parte: as ações
 * entram na linha dos filtros (`FiltrosSimulador`, encaixe `acoes`), entre a busca e o "Novo
 * produto". `AcoesDaSimulacao` devolve um fragmento, para cada controle ser um item da linha e
 * quebrar sozinho em tela estreita. As informações da consulta (`LinhaDeInformacoes`) ficam numa
 * linha fina no pé do cartão dos filtros. Ícones desenhados aqui (traço de 1,6 na grade de 20,
 * como `components/layout/Icones.tsx`). Cada botão tem a sua dica no `title`, como no DRE.
 *
 * A página só monta as ações depois de uma consulta — ou, sem consulta, com produto novo ou
 * alteração não salva, para o "Salvar simulação" seguir ao alcance —, e então sem o Giro, o "Só
 * simulados" e o selo, que dependem da consulta.
 */

const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";

/** Botão de contorno, na altura dos filtros. */
const BOTAO = cn(
  "inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-3 font-medium whitespace-nowrap text-[var(--text-secondary)]",
  "hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent",
  FOCO,
);

/** Estado ligado (o "Só simulados" ativo): contorno e fundo azuis. */
const BOTAO_AZUL =
  "border-[var(--primary)] bg-[var(--primary-dim)] text-[var(--primary)] hover:bg-[var(--primary-glow)] hover:text-[var(--primary)]";

export interface PropsDasAcoes {
  /** Com consulta na tela. Sem ela, só Desfazer, "⋯" e Salvar. */
  temConsulta: boolean;
  /** A natureza do cenário da Reforma escolhido: o selo inteiro vai na linha (D17). */
  natureza: NaturezaDoCenario;
  classes: readonly Classe[];
  onClasses: (novas: Classe[]) => void;
  /** "Fora de linha" (02/12/2026): falso = só os em linha. */
  foraDeLinha: boolean;
  onForaDeLinha: (incluir: boolean) => void;
  /** Produtos simulados nesta filial e região (de todos os fornecedores). */
  simulados: number;
  /** Os códigos simulados, para a dica. */
  codigos: readonly string[];
  soSimuladosLigado: boolean;
  /** Nulo = pode ligar; senão, o motivo de não poder (vai na dica). */
  motivoSemSoSimulados: string | null;
  onAlternarSoSimulados: () => void;
  onDesfazerTodas: () => void;
  temAlgoParaLimpar: boolean;
  onLimpar: () => void;
  pendencias: number;
  onSalvar: () => void;
  /** A tela cheia da grade (03/12/2026). Sem ela (sem consulta), o botão não aparece. */
  onTelaCheia?: () => void;
}

/**
 * Os cantos do `BotaoExpandir` do DRE: para fora = expandir; para dentro (`expandida`) = voltar.
 * Grade de 24, como o do DRE — é o mesmo desenho nas duas telas.
 */
export function IconeTelaCheia({ expandida = false, className }: { expandida?: boolean; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
        {expandida ? (
          <>
            <path d="M3 8h3a2 2 0 0 0 2-2V3" />
            <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
            <path d="M3 16h3a2 2 0 0 1 2 2v3" />
            <path d="M21 16h-3a2 2 0 0 0-2 2v3" />
          </>
        ) : (
          <>
            <path d="M8 3H5a2 2 0 0 0-2 2v3" />
            <path d="M16 3h3a2 2 0 0 1 2 2v3" />
            <path d="M8 21H5a2 2 0 0 1-2-2v-3" />
            <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
          </>
        )}
    </svg>
  );
}

export function AcoesDaSimulacao(p: PropsDasAcoes) {
  const podeDesfazer = p.temConsulta && p.simulados > 0;

  return (
    <>
      {/* "Só simulados": só com consulta. O Giro e o fora de linha foram para o menu "Filtros",
          ao lado do "⋯" (Gabriel, 02/12/2026: compactar os filtros). */}
      {p.temConsulta && (
        <>
          <button
            type="button"
            aria-pressed={p.soSimuladosLigado}
            disabled={!p.soSimuladosLigado && p.motivoSemSoSimulados !== null}
            title={p.motivoSemSoSimulados ?? (p.soSimuladosLigado ? "Volta a mostrar todos os produtos" : "Mostra só os produtos que você alterou")}
            onClick={p.onAlternarSoSimulados}
            className={cn(BOTAO, p.soSimuladosLigado && BOTAO_AZUL)}
          >
            <IconeEstrela className="size-4" cheia={p.soSimuladosLigado} />
            Só simulados
            <span
              className={cn(
                "tabular rounded-full px-1.5 text-[length:var(--fs-apoio)]",
                p.simulados > 0 ? "bg-[var(--primary)] text-white" : "bg-[var(--surface-3)] text-[var(--text-muted)]",
              )}
              title={p.codigos.length > 0 ? `Códigos: ${p.codigos.join(", ")}` : undefined}
            >
              {p.simulados}
            </span>
          </button>
        </>
      )}

      <button
        type="button"
        onClick={p.onDesfazerTodas}
        disabled={!podeDesfazer}
        title={
          podeDesfazer
            ? "Volta ao SQL todas as edições desta filial e região, de todos os fornecedores (vale depois do Salvar)"
            : !p.temConsulta
              ? // Sem consulta, as ações só existem por produto novo ou alteração não salva (30/11/2026).
                "Consulte para desfazer edições"
              : "Nenhum produto simulado nesta filial e região"
        }
        className={BOTAO}
      >
        <IconeDesfazer className="size-4" />
        Desfazer
      </button>
      <MenuMais temAlgoParaLimpar={p.temAlgoParaLimpar} onLimpar={p.onLimpar} />
      {p.temConsulta && (
        <MenuDeFiltros
          classes={p.classes}
          onClasses={p.onClasses}
          foraDeLinha={p.foraDeLinha}
          onForaDeLinha={p.onForaDeLinha}
        />
      )}
      {/* TELA CHEIA (Gabriel, 03/12/2026: "uma opção lá em cima, igual o DRE"): ícone E texto, como o
          `BotaoExpandir` do DRE. Leva só a grade a cobrir a janela; esta linha fica atrás, e quem
          volta é o mesmo ícone no canto da grade, ou o Esc. */}
      {p.temConsulta && p.onTelaCheia && (
        <button type="button" onClick={p.onTelaCheia} title="Expandir a grade para a tela inteira (Esc volta)" className={BOTAO}>
          <IconeTelaCheia className="size-4" />
          Tela cheia
        </button>
      )}

      {/* D17: o selo INTEIRO do cenário, junto dos preços; o curto fica no campo do cenário. Na
          altura dos controles, para o `items-end` da linha centralizá-lo com os botões. */}
      {p.temConsulta && (
        <div className="flex h-[var(--altura-controle)] items-center">
          <SeloDoCenario natureza={p.natureza} compacto className="whitespace-nowrap" />
        </div>
      )}

      {/* Salvar, com o aviso logo à esquerda; sem `ml-auto` (Gabriel, 30/11/2026: tudo numa linha
          à esquerda). */}
      <div className="flex h-[var(--altura-controle)] items-center gap-2">
        {/* Sempre montado, vazio sem pendências: o `aria-live` só anuncia se já existir. */}
        <span aria-live="polite" className="tabular text-[length:var(--fs-apoio)] font-medium whitespace-nowrap text-[var(--warning)] empty:hidden">
          {p.pendencias > 0 &&
            `${p.pendencias} ${p.pendencias === 1 ? "alteração não salva" : "alterações não salvas"}`}
        </span>
        <button
          type="button"
          onClick={p.onSalvar}
          disabled={p.pendencias === 0}
          title={p.pendencias === 0 ? "Nada a salvar" : "Guarda as edições e os produtos novos neste navegador"}
          className={cn(
            "relative inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] bg-[var(--primary)] px-4 font-semibold whitespace-nowrap text-white",
            "hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100",
            FOCO,
          )}
        >
          <IconeSalvar className="size-4" />
          Salvar simulação
          {p.pendencias > 0 && (
            <span
              aria-hidden
              className="absolute -top-1 -right-1 size-3 rounded-full border-2 border-[var(--surface-1)] bg-[var(--warning)]"
            />
          )}
        </button>
      </div>
    </>
  );
}

export interface InformacoesDaConsulta {
  base: string | null;
  /** PRODUTOS que passaram nos filtros (a página é contada em produtos desde 01/12/2026). */
  totalItens: number;
  /** Linhas (produto × filial). A tela só as mostra com mais de uma filial. */
  totalLinhas: number;
  filtrando: boolean;
  momento: string | null;
  /** A região de CADA filial da consulta (várias filiais, 01/12/2026), com o nome quando há. */
  regioes: { codFilial: string; numRegiao: number; nome: string | null }[];
  /** Uma região escolhida pelo comprador, e não a do vínculo da filial (30/11/2026). Só com uma filial. */
  regiaoEscolhida: boolean;
  /** O filtro "Fora de linha" em Sim (02/12/2026). */
  comForaDeLinha: boolean;
}

/**
 * As informações da consulta, numa linha fina no pé do cartão dos filtros, separada por uma borda
 * (Gabriel, 30/11/2026: tudo numa linha à esquerda — gasta menos altura que um cartão à parte).
 * Os `-mx-4 -mb-3` desfazem o `px-4 py-3` do cartão, para a borda ir de ponta a ponta.
 */
export function LinhaDeInformacoes({
  info,
  simulados,
  paginacao,
}: {
  info: InformacoesDaConsulta;
  simulados: number;
  /** Os botões de página, na ponta direita. Nulo = uma página só. */
  paginacao?: ReactNode;
}) {
  return (
    // `div`, e não `p`: a paginação traz um `nav`, que não pode ficar dentro de parágrafo.
    <div className="-mx-4 mt-3 -mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-[var(--border)] px-4 py-1.5 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
      {info.base && (
        <span className="rounded-[var(--radius-sm)] bg-[var(--surface-3)] px-2 py-0.5 font-medium text-[var(--text-primary)]">
          {info.base}
        </span>
      )}
      <span className="tabular">
        {info.totalItens.toLocaleString("pt-BR")} produto{info.totalItens === 1 ? "" : "s"}
        {/* Com várias filiais, as linhas também (produto × filial): "120 produtos · 240 linhas". */}
        {info.regioes.length > 1 &&
          ` · ${info.totalLinhas.toLocaleString("pt-BR")} linha${info.totalLinhas === 1 ? "" : "s"}`}
        {info.filtrando && " no filtro"}
        {info.comForaDeLinha && " · com fora de linha"}
      </span>
      {simulados > 0 && (
        <>
          <Ponto />
          {/* "nesta filial e região" (Gabriel, 24/11/2026): a simulação acompanha o produto,
              então conta as edições de TODOS os fornecedores, e não só os do filtro. */}
          <b className="font-medium text-[var(--primary)]">
            {simulados} simulado{simulados === 1 ? "" : "s"}{" "}
            {info.regioes.length > 1 ? "nestas filiais e regiões" : "nesta filial e região"}
          </b>
        </>
      )}
      {/* O dado envelhece: sem a hora, alguém simularia sobre o custo da manhã achando que é
          o de agora. Para atualizar, o "Consultar" com o mesmo filtro busca de novo. */}
      {info.momento && (
        <>
          <Ponto />
          <span className="tabular">{info.momento}</span>
        </>
      )}
      {/* A região: a do vínculo do comprador com a filial (TAB_REG_PR_FILIAL, 25/11/2026) ou
          outra ativa do cadastro dele, escolhida no filtro (30/11/2026). */}
      {/* Com várias filiais (01/12/2026), uma região por filial: "F7 · região 90 — NOME, F27 · …". */}
      {info.regioes.length === 1 && (
        <>
          <Ponto />
          <span
            title={
              info.regiaoEscolhida
                ? "Região escolhida no filtro, entre as ativas do seu cadastro."
                : "A região vem do vínculo do comprador com a filial (TAB_REG_PR_FILIAL), como na rotina em operação."
            }
          >
            Região {info.regioes[0]!.numRegiao}
            {info.regioes[0]!.nome && ` — ${info.regioes[0]!.nome}`} ({info.regiaoEscolhida ? "escolhida" : "vínculo"})
          </span>
        </>
      )}
      {info.regioes.length > 1 && (
        <>
          <Ponto />
          <span title="Cada filial usa a região do vínculo do comprador com ela (TAB_REG_PR_FILIAL), como na rotina em operação.">
            {info.regioes
              .map((r) => `F${r.codFilial} · região ${r.numRegiao}${r.nome ? ` — ${r.nome}` : ""}`)
              .join(", ")}
          </span>
        </>
      )}
      {/* A paginação, na ponta direita da linha (30/11/2026: era uma linha só para ela). */}
      {paginacao && <span className="ml-auto">{paginacao}</span>}
    </div>
  );
}

const Ponto = () => <span aria-hidden>·</span>;

/**
 * O "⋯": hoje só o "Limpar simulações" — ação que apaga, fora da vista. O painel abre para a
 * DIREITA do botão (`left-0`): com tudo numa linha à esquerda (Gabriel, 30/11/2026), o "⋯" fica no
 * meio da linha e há espaço depois dele.
 */
function MenuMais({ temAlgoParaLimpar, onLimpar }: { temAlgoParaLimpar: boolean; onLimpar: () => void }) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fechar);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fechar);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  return (
    <div ref={caixa} className="relative">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        aria-haspopup="menu"
        aria-label="Mais ações"
        title="Mais ações: limpar as simulações salvas"
        className={cn(BOTAO, "px-2.5", aberto && "border-[var(--primary)] text-[var(--text-primary)]")}
      >
        <IconeReticencias className="size-4" />
      </button>
      {aberto && (
        <div
          role="menu"
          className="absolute top-full left-0 z-30 mt-1 w-64 max-w-[90vw] rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-1.5 shadow-[var(--shadow-float)]"
        >
          <button
            type="button"
            role="menuitem"
            disabled={!temAlgoParaLimpar}
            onClick={() => {
              setAberto(false);
              onLimpar();
            }}
            title={temAlgoParaLimpar ? "Apaga o que estiver salvo, com confirmação" : "Nada salvo para limpar"}
            className={cn(
              "flex w-full items-start gap-2 rounded-[var(--radius-md)] px-2.5 py-2 text-left text-[var(--negative)]",
              "hover:bg-[var(--negative-glow)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent",
              FOCO,
            )}
          >
            <IconeLixeira className="mt-0.5 size-4 shrink-0" />
            <span className="flex flex-col">
              <span className="font-medium">Limpar simulações</span>
              <span className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                Apaga o que estiver salvo, com confirmação
              </span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

// ── Ícones (traço 1,6, grade 20, cor do texto) ────────────────────────────────

function Traco({ className, children }: { className?: string; children: ReactNode }) {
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
      {children}
    </svg>
  );
}

const IconeLupa = ({ className }: { className?: string }) => (
  <Traco className={className}>
    <circle cx="8.5" cy="8.5" r="5.5" />
    <path d="M12.5 12.5 17 17" />
  </Traco>
);

const IconeDesfazer = ({ className }: { className?: string }) => (
  <Traco className={className}>
    <path d="M7 5 3.5 8.5 7 12" />
    <path d="M3.5 8.5H12a4.5 4.5 0 0 1 0 9H8" />
  </Traco>
);

const IconeSalvar = ({ className }: { className?: string }) => (
  <Traco className={className}>
    <path d="M4 3.5h9.5L16.5 6.5V16a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5Z" />
    <path d="M6.5 3.5v4h6v-4M6.5 16.5v-5h7v5" />
  </Traco>
);

const IconeReticencias = ({ className }: { className?: string }) => (
  <Traco className={className}>
    <path d="M4.5 10h.01M10 10h.01M15.5 10h.01" strokeWidth={2.6} />
  </Traco>
);

const IconeLixeira = ({ className }: { className?: string }) => (
  <Traco className={className}>
    <path d="M3.5 5.5h13M8 5.5V4h4v1.5M5 5.5l.8 10.5a1 1 0 0 0 1 .9h6.4a1 1 0 0 0 1-.9L15 5.5" />
    <path d="M8.5 9v5M11.5 9v5" />
  </Traco>
);

const IconeEstrela = ({ className, cheia }: { className?: string; cheia: boolean }) => (
  <Traco className={className}>
    <path
      d="m10 3 2.1 4.3 4.7.7-3.4 3.3.8 4.7L10 13.8 5.8 16l.8-4.7L3.2 8l4.7-.7L10 3Z"
      fill={cheia ? "currentColor" : "none"}
    />
  </Traco>
);

/**
 * A busca de produto (nome, código ou vários códigos com vírgula). Desde 30/11/2026 mora na
 * linha dos filtros, com 14rem (Gabriel, 30/11/2026: tudo numa linha à esquerda), e só aparece depois de consultar (Gabriel: subir o
 * cabeçalho). Ocupa a largura que receber.
 */
export function CampoDeBusca({ busca, onBusca, id }: { busca: string; onBusca: (texto: string) => void; id?: string }) {
  return (
    <label className="relative flex w-full items-center">
      <span className="sr-only">
        Buscar produto, código ou vários códigos separados por vírgula (consulta ao parar de digitar)
      </span>
      <IconeLupa className="pointer-events-none absolute left-2.5 size-4 text-[var(--text-muted)]" />
      <input
        id={id}
        type="search"
        value={busca}
        onChange={(e) => onBusca(e.target.value)}
        maxLength={TAMANHO_MAXIMO_DA_BUSCA}
        placeholder="Buscar produto"
        title="Um produto pelo nome ou código, ou vários códigos separados por vírgula: 49555,49556,66635"
        className={cn(
          "h-[var(--altura-controle)] w-full min-w-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] pr-3 pl-8",
          "text-[length:var(--fs-base)] text-[var(--text-primary)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]",
        )}
      />
    </label>
  );
}
