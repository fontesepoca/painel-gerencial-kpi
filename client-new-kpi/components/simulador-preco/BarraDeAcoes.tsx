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
 * (liga/desliga, com a contagem dentro), "Desfazer", o menu "⋯" com o "Descartar edições" — ação
 * que apaga, fora da vista e com a confirmação de sempre —, o selo inteiro do cenário e o aviso
 * "N edições na simulação". O botão de salvar no navegador saiu em 17/12/2026 (spec
 * 2026-12-17-simulador-sem-salvar-simulacao): para guardar, a pessoa põe no carrinho.
 *
 * <b>O CARTÃO DO RESULTADO (Gabriel, 03/12/2026; spec 2026-12-03-simulador-cartao-do-resultado)</b>:
 * as ações saíram da linha dos filtros e foram para o cabeçalho do cartão da grade
 * (`CabecalhoDoResultado`), como as ferramentas da tabela do DRE. O Desfazer foi para o "⋯", com o
 * Limpar; o selo inteiro foi para o lado do título "Simulação". Em 04/12/2026 o Desfazer saiu do "⋯"
 * e voltou a ser um botão visível (Gabriel); o "⋯" ficou só com o Limpar. No mesmo dia os dois modos
 * passaram a ter UMA edição só: o Salvar e o "⋯" valem nos dois, e o "Importar simulação" saiu. O
 * texto abaixo é o histórico.
 *
 * <b>Gabriel, 30/11/2026: tudo numa linha à esquerda.</b> Deixou de ser um cartão à parte: as ações
 * entram na linha dos filtros (`FiltrosSimulador`, encaixe `acoes`), entre a busca e o "Novo
 * produto". `AcoesDaSimulacao` devolve um fragmento, para cada controle ser um item da linha e
 * quebrar sozinho em tela estreita. As informações da consulta (`LinhaDeInformacoes`) ficam numa
 * linha fina no pé do cartão dos filtros. Ícones desenhados aqui (traço de 1,6 na grade de 20,
 * como `components/layout/Icones.tsx`). Cada botão tem a sua dica no `title`, como no DRE.
 *
 * A página só monta as ações depois de uma consulta — ou, sem consulta, com produto novo ou
 * edição na simulação, para o "⋯" seguir ao alcance —, e então sem o Giro, o "Só simulados" e o
 * selo, que dependem da consulta.
 */

const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";

/*
 * OS BOTÕES DO CABEÇALHO SÃO OS DO DRE (Gabriel, 04/12/2026: "revise se o header está no padrão do
 * DRE"): os mesmos do "Exibição", do "Expandir" e do "Exportar" da Visão gerencial — canto pequeno,
 * borda fina (`--border`), texto de apoio, e a borda escurece ao passar o mouse, sem fundo. Antes eram
 * mais altos, com canto maior, borda forte e texto do corpo: pesavam mais que os do DRE.
 *
 * A FORMA e a COR em constantes separadas: o `cn` não resolve conflito, e uma borda azul somada à
 * borda neutra perderia ou ganharia pela ordem da folha de estilo. Cada botão escolhe UMA cor.
 */
const BOTAO_FORMA = cn(
  "inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-[length:var(--fs-apoio)] font-medium whitespace-nowrap",
  "disabled:cursor-not-allowed disabled:opacity-40",
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
);
/** A cor de repouso, a do DRE: borda fina, texto secundário; ao passar o mouse, borda e texto mais fortes. */
const COR_NEUTRA =
  "border-[var(--border)] text-[var(--text-secondary)] enabled:hover:border-[var(--border-strong)] enabled:hover:text-[var(--text-primary)]";
/** Menu aberto, como o "Exibição" e o "Exportar" do DRE abertos: borda azul, texto forte. */
const COR_ABERTA = "border-[var(--primary)] text-[var(--text-primary)]";
const BOTAO = cn(BOTAO_FORMA, COR_NEUTRA);

/** Estado ligado (o "Ver simulados" ativo): contorno e fundo azuis. */
const BOTAO_AZUL = cn(
  BOTAO_FORMA,
  "border-[var(--primary)] bg-[var(--primary-dim)] text-[var(--primary)] hover:bg-[var(--primary-glow)]",
);

export interface PropsDasAcoes {
  /** Com consulta na tela. Sem ela, só o "⋯" e o aviso de edições. */
  temConsulta: boolean;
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
  /** Volta ao SQL todas as edições da consulta (pergunta antes). */
  onDesfazerTodas: () => void;
  temAlgoParaLimpar: boolean;
  onLimpar: () => void;
  /** Abre a Tabela gabarito do Relatório Pré-Compra (spec 2026-12-17-simulador-tabela-gabarito). */
  onAbrirGabarito: () => void;
  /** Edições na simulação (linhas, totais e produtos novos): só vivem na aba. */
  pendencias: number;
  /** A tela cheia do cartão do resultado (03/12/2026), como no DRE: o mesmo botão liga e desliga. */
  expandida: boolean;
  onAlternarTelaCheia: () => void;
  /** O menu Exportar (Imprimir e PDF) da grade (spec 2026-12-07-simulador-impressao-da-grade-design). */
  exportar?: ReactNode;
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
            className={p.soSimuladosLigado ? BOTAO_AZUL : BOTAO}
          >
            <IconeEstrela className="size-4" cheia={p.soSimuladosLigado} />
            {/* "Ver simulados" desde 04/12/2026 (Gabriel; antes "Só simulados"). */}
            Ver simulados
            {/* A contagem no selo redondo do "Exibição" do DRE (04/12/2026). */}
            <span
              className={cn(
                "tabular grid min-w-[1.4em] place-items-center rounded-full px-1 text-[length:var(--fs-rotulo)] font-semibold",
                p.simulados > 0 ? "bg-[var(--primary)] text-[var(--surface-1)]" : "bg-[var(--surface-3)] text-[var(--text-muted)]",
              )}
              title={p.codigos.length > 0 ? `Códigos: ${p.codigos.join(", ")}` : undefined}
            >
              {p.simulados}
            </span>
          </button>
        </>
      )}

      {p.temConsulta && (
        <MenuDeFiltros
          classes={p.classes}
          onClasses={p.onClasses}
          foraDeLinha={p.foraDeLinha}
          onForaDeLinha={p.onForaDeLinha}
        />
      )}
      {/* EXPORTAR (07/12/2026): imprimir a página ou as marcadas, antes da tela cheia — no DRE ele
          também fica ao lado do expandir. */}
      {p.exportar}
      {/* TELA CHEIA, como o `BotaoExpandir` do DRE (Gabriel, 03/12/2026): ícone E texto, e o MESMO
          botão volta — ele vai junto com o cartão para a tela cheia. Esc também volta. */}
      {p.temConsulta && (
        <button
          type="button"
          onClick={p.onAlternarTelaCheia}
          aria-pressed={p.expandida}
          title={p.expandida ? "Voltar ao normal (Esc)" : "Expandir a grade para a tela inteira"}
          className={BOTAO}
        >
          <IconeTelaCheia expandida={p.expandida} className="size-4" />
          {p.expandida ? "Voltar ao normal" : "Tela cheia"}
        </button>
      )}
      {/* O "⋯" com o "Descartar edições", a ação que apaga, fora da vista (03/12/2026). Nos dois
          modos desde que eles têm uma edição só (04/12/2026). */}
      <MenuMais temAlgoParaLimpar={p.temAlgoParaLimpar} onLimpar={p.onLimpar} onAbrirGabarito={p.onAbrirGabarito} />

      {/* DESFAZER, VISÍVEL (Gabriel, 04/12/2026): saiu do "⋯" e fica antes do aviso (o "Importar
          simulação", depois do qual ele ficava, saiu). Só acende com produto simulado. */}
      {p.temConsulta && (
      <button
        type="button"
        onClick={p.onDesfazerTodas}
        disabled={p.simulados === 0}
        title={
          p.simulados > 0
            ? "Volta ao SQL todas as edições desta filial e região, de todos os fornecedores (pergunta antes)"
            : "Nenhum produto simulado nesta filial e região"
        }
        className={cn(BOTAO, "disabled:cursor-not-allowed disabled:opacity-40")}
      >
        <IconeDesfazer className="size-4" />
        Desfazer
      </button>
      )}

      {/* O "Ver carrinho" e o "Adicionar selecionados" saíram daqui (Gabriel, 04/12/2026): o "Ver
          carrinho" foi para o rodapé da grade (`RodapeDaSelecao`), à esquerda do adicionar, que ficou só lá. */}

      {/* O AVISO DE EDIÇÕES, no lugar do botão de salvar (17/12/2026): o rascunho só vive na aba, e o
          F5 o perde (o navegador pergunta antes). Sempre montado, vazio sem edições: o `aria-live` só
          anuncia se já existir. */}
      <span
        aria-live="polite"
        title="As edições vivem só nesta aba e se perdem ao recarregar. Para guardar, ponha os itens no carrinho (modo Compra)."
        className="tabular text-[length:var(--fs-apoio)] font-medium whitespace-nowrap text-[var(--warning)] empty:hidden"
      >
        {p.pendencias > 0 && `${p.pendencias} ${p.pendencias === 1 ? "edição na simulação" : "edições na simulação"}`}
      </span>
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
 * O resumo da consulta, embaixo do título "Simulação" (03/12/2026, como a linha embaixo da "Visão
 * gerencial" do DRE; desde 04/12/2026 na coluna do título, como lá). Antes ficava no pé do cartão dos
 * filtros. A paginação vem no fim.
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
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
      {info.base && (
        // A base em destaque de texto, como a "base apurada" do DRE (04/12/2026; era uma pílula).
        <span className="font-medium text-[var(--text-secondary)]">{info.base}</span>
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
      {/* A paginação no fim do resumo (30/11/2026: era uma linha só para ela; desde 04/12/2026 o
          resumo fica embaixo do título, como no DRE, e ela vem logo depois dele). */}
      {paginacao && (
        <>
          <Ponto />
          {paginacao}
        </>
      )}
    </div>
  );
}

/**
 * O CABEÇALHO DO CARTÃO DO RESULTADO (Gabriel, 03/12/2026; spec 2026-12-03-simulador-cartao-do-
 * resultado), com a cara do da "Visão gerencial" do DRE: à esquerda o título "Simulação" e o selo
 * INTEIRO do cenário (D17: perto dos preços — eles estão logo abaixo), com o resumo da consulta
 * embaixo deles; à direita a busca e as ações da grade.
 * `flex-wrap`: em tela estreita as ações descem para a própria linha, sem rolagem horizontal.
 */
export function CabecalhoDoResultado({
  natureza,
  busca,
  acoes,
  resumo,
}: {
  /** O selo inteiro do cenário. Nulo = sem preços na tela (sem consulta e sem produto novo). */
  natureza: NaturezaDoCenario | null;
  /** A busca de produto (`CampoDeBusca`), só com consulta. */
  busca?: ReactNode;
  /** `AcoesDaSimulacao`: um fragmento, cada controle um item da linha. */
  acoes: ReactNode;
  /** `LinhaDeInformacoes`, só com consulta. */
  resumo?: ReactNode;
}) {
  return (
    // A MESMA CAIXA DO DRE (`cabecalho-da-apuracao` em app/dre-gerencial/page.tsx, 04/12/2026): uma
    // linha só, com a IDENTIFICAÇÃO à esquerda — o título e, embaixo dele, o resumo da consulta, como a
    // linha de período e filiais embaixo da "Visão gerencial" — e os controles à direita, centrados na
    // altura dela. Antes o resumo era uma segunda linha de ponta a ponta, embaixo dos controles.
    // `nao-imprime` (07/12/2026): título, busca, ações e paginação são tela; a folha tem o cabeçalho dela.
    <div className="nao-imprime flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-2.5">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h2 className="text-[length:var(--fs-rotulo)] font-semibold tracking-[0.14em] whitespace-nowrap text-[var(--text-secondary)] uppercase">
            Simulação
          </h2>
          {natureza && <SeloDoCenario natureza={natureza} compacto className="whitespace-nowrap" />}
        </div>
        {resumo && <div className="mt-1">{resumo}</div>}
      </div>
      {/* O espaço entre os controles do DRE (`gap-x-4`); a busca na largura do "Filtrar linhas…". */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {busca && <div className="w-full sm:w-[13rem]">{busca}</div>}
        {acoes}
      </div>
    </div>
  );
}

const Ponto = () => <span aria-hidden>·</span>;

/**
 * O "⋯": o "Descartar edições" (o "Desfazer" esteve aqui de 03/12 a 04/12/2026, quando o Gabriel o tirou) — as ações que apagam, fora
 * da vista, cada uma com a confirmação de sempre. O painel abre ALINHADO À DIREITA do botão
 * (`right-0`): no cabeçalho do cartão do resultado o "⋯" fica perto da borda direita.
 */
function MenuMais({
  temAlgoParaLimpar,
  onLimpar,
  onAbrirGabarito,
}: {
  temAlgoParaLimpar: boolean;
  onLimpar: () => void;
  onAbrirGabarito: () => void;
}) {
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
        title="Mais ações: a Tabela gabarito e descartar as edições"
        className={cn(BOTAO_FORMA, aberto ? COR_ABERTA : COR_NEUTRA)}
      >
        <IconeReticencias className="size-4" />
      </button>
      {aberto && (
        <div
          role="menu"
          className="absolute top-full right-0 z-30 mt-1 w-72 max-w-[90vw] rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-1.5 shadow-[var(--shadow-float)]"
        >
          {/* A TABELA GABARITO (17/12/2026): sempre habilitada, com ou sem consulta na tela. */}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAberto(false);
              onAbrirGabarito();
            }}
            title="Abre a explicação de cada campo e de cada conta do Relatório Pré-Compra"
            className={cn(
              "flex w-full items-start gap-2 rounded-[var(--radius-md)] px-2.5 py-2 text-left text-[var(--text-primary)]",
              "hover:bg-[var(--surface-3)]",
              FOCO,
            )}
          >
            <IconeLivro className="mt-0.5 size-4 shrink-0" />
            <span className="flex flex-col">
              <span className="font-medium">Tabela gabarito</span>
              <span className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                O que é cada campo do Relatório Pré-Compra e como se calcula
              </span>
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!temAlgoParaLimpar}
            onClick={() => {
              setAberto(false);
              onLimpar();
            }}
            title={temAlgoParaLimpar ? "Apaga as edições e os produtos novos desta aba, com confirmação" : "Nenhuma edição para descartar"}
            className={cn(
              "flex w-full items-start gap-2 rounded-[var(--radius-md)] px-2.5 py-2 text-left text-[var(--negative)]",
              "hover:bg-[var(--negative-glow)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent",
              FOCO,
            )}
          >
            <IconeLixeira className="mt-0.5 size-4 shrink-0" />
            <span className="flex flex-col">
              <span className="font-medium">Descartar edições</span>
              <span className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                Apaga as edições e os produtos novos, com confirmação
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

const IconeReticencias = ({ className }: { className?: string }) => (
  <Traco className={className}>
    <path d="M4.5 10h.01M10 10h.01M15.5 10h.01" strokeWidth={2.6} />
  </Traco>
);

const IconeLivro = ({ className }: { className?: string }) => (
  <Traco className={className}>
    <path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H16v12H5.5A1.5 1.5 0 0 0 4 16.5z" />
    <path d="M4 16.5A1.5 1.5 0 0 0 5.5 18H16v-3M7.5 6.5h5M7.5 9h5" />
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
      <IconeLupa className="pointer-events-none absolute left-3 size-[1.1em] text-[var(--text-muted)]" />
      <input
        id={id}
        type="search"
        value={busca}
        onChange={(e) => onBusca(e.target.value)}
        maxLength={TAMANHO_MAXIMO_DA_BUSCA}
        placeholder="Buscar produto"
        title="Um produto pelo nome ou código, ou vários códigos separados por vírgula: 49555,49556,66635"
        className={cn(
          "w-full min-w-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-1)] py-2 pr-3 pl-9",
          "text-[length:var(--fs-base)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]",
          "focus-visible:border-[var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--primary)]",
        )}
      />
    </label>
  );
}
