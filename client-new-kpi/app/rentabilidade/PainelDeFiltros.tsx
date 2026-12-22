"use client";

import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { cn } from "@/lib/cn";
import {
  TIPOS_DE_ANALISE,
  acrescentarCodigo,
  agruparDimensoes,
  cadeiaDeAgrupamento,
  etiquetasDeFiltro,
  fechaOsPaineis,
  filtrarDimensoes,
  limiteDoCampo,
  marcarDimensao,
  motivoDaTrava,
  mudarTipoAnalise,
  opcoesAlteradas,
  type EtiquetaDeFiltro,
} from "@/lib/rentabilidade/painel";
import { pedidoPadrao } from "@/lib/rentabilidade/pedido";
import { LupaDaDimensao } from "@/app/rentabilidade/LupaDaDimensao";
import { SeletorDeFiliais, Seta } from "@/components/ui/SeletorDeFiliais";
import type {
  AcessosDaTela,
  ApuracaoRentabilidade,
  DimensaoRentabilidade,
  OpcoesRentabilidade,
} from "@/types/rentabilidade";

const ROTULO =
  "shrink-0 whitespace-nowrap text-[length:var(--fs-rotulo)] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]";

/** O campo sem altura nem largura: cada uso põe as suas, sem duas classes da mesma propriedade
 *  no atributo (`cn` não resolve conflito — quem decide é a ordem da folha, ver `lib/cn.ts`). */
const CAMPO_BASE =
  "min-w-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] " +
  "bg-[var(--surface-2)] text-[length:var(--fs-base)] text-[var(--text-primary)] " +
  "focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)] " +
  "disabled:cursor-not-allowed disabled:text-[var(--text-muted)] disabled:bg-[var(--surface-3)]";

/** Ocupa a largura do invólucro (que a mede em `em`, para acompanhar a leitura ampliada). */
const CAMPO = "h-[var(--altura-controle)] w-full px-3 " + CAMPO_BASE;

/** O filtro ao lado da dimensão: mais baixo, para a lista de 37 caber. */
const CAMPO_FILTRO = "h-8 w-full px-3 " + CAMPO_BASE;

/** Recuo menor nas datas: a data não trunca com reticências, ela corta (ver `FiltrosDre`). A
 *  largura vem de `.campo-data`, no `globals.css`. */
const CAMPO_DATA = "h-[var(--altura-controle)] px-2 " + CAMPO_BASE;

const CAIXA = "size-4 shrink-0 accent-[var(--primary)]";

const FOCO = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]";

const BOTAO_SECUNDARIO =
  "flex h-[var(--altura-controle)] items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-4 " +
  "text-[length:var(--fs-base)] font-medium whitespace-nowrap transition-colors " +
  FOCO;

/** Os botões da segunda linha: mais baixos que os da primeira, para a linha ficar leve. */
const BOTAO_DA_LINHA_2 =
  "flex h-[calc(var(--altura-controle)*0.8)] shrink-0 items-center gap-1.5 rounded-[var(--radius-md)] border px-3 " +
  "text-[length:var(--fs-apoio)] font-medium whitespace-nowrap transition-colors " +
  FOCO;

const LINHA_2_FECHADO =
  "border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]";
const LINHA_2_ABERTO = "border-[var(--primary)] bg-[var(--primary-dim)] text-[var(--text-primary)]";

/** As etiquetas da segunda linha. A altura acompanha a do controle (e a leitura ampliada). */
const ETIQUETA =
  "inline-flex min-h-[calc(var(--altura-controle)*0.7)] max-w-full items-center gap-1 rounded-[var(--radius-sm)] " +
  "text-[length:var(--fs-apoio)] text-[var(--text-primary)]";

/** O que aparece como placeholder de cada tipo de filtro. Pedido e NF são um número só (`=` na 9815). */
function exemploDoFiltro(d: DimensaoRentabilidade): string {
  if (d.filtro === "decimal") return "12,5; 7";
  if (d.chave === "pedido" || d.chave === "nf") return "um número";
  return "197, 198";
}

/**
 * A barra de filtros da Rentabilidade (ESPECIFICACAO §6.1; aprovada pelo Gabriel em 22/12/2026
 * a partir de um protótipo): **duas linhas sempre à vista** e **dois painéis que abrem na
 * página**, logo abaixo, quando é preciso editar mais.
 *
 * - **Linha 1, o recorte:** Filial · Período · Análise · Limpar filtros · Exportar · Apurar.
 * - **Linha 2, as colunas e os filtros:** a cadeia "Agrupar por" na ordem da grade, o botão
 *   "Dimensões e filtros", as etiquetas dos filtros ativos e o "Mais opções" com o selo do que
 *   está fora do padrão.
 * - Abaixo, em texto: a razão de cada filtro travado e o que impede apurar.
 *
 * Quem decide se pode apurar, o aviso de pedido pesado e o que vai para a API é a página; aqui
 * só se edita o pedido (`onMudar`) com as regras puras de `lib/rentabilidade/painel.ts`.
 */
export function PainelDeFiltros({
  opcoes,
  pedido,
  onMudar,
  apurando,
  motivo,
  onApurar,
  onLimpar,
  onExportar,
  motivoExportar,
  refApurar,
}: {
  opcoes: OpcoesRentabilidade;
  pedido: ApuracaoRentabilidade;
  onMudar: (pedido: ApuracaoRentabilidade) => void;
  apurando: boolean;
  /** O que impede apurar, ou `null`. */
  motivo: string | null;
  onApurar: () => void;
  onLimpar: () => void;
  /** `undefined` desabilita o Exportar, com `motivoExportar` no `title`. */
  onExportar: (() => void) | undefined;
  motivoExportar: string | null;
  /** A página devolve o foco ao Apurar quando a apuração termina com o foco perdido. */
  refApurar: React.RefObject<HTMLButtonElement | null>;
}) {
  const id = useId();
  const idDimensoes = `${id}-dimensoes`;
  const idOpcoes = `${id}-opcoes`;
  const idMotivo = `${id}-motivo`;
  const idDoFiltro = (chave: string) => `${id}-filtro-${chave}`;

  const [dimensoesAberto, setDimensoesAberto] = useState(false);
  const [opcoesAberto, setOpcoesAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const refCadeia = useRef<HTMLOListElement>(null);
  const refDimensoes = useRef<HTMLButtonElement>(null);

  /**
   * Os dois painéis fecham quando a apuração é disparada — pelo Apurar ou pela confirmação do
   * pedido pesado; a regra (só na passagem para "apurando") é `fechaOsPaineis`, provada no rt20.
   * Ajuste durante o render, não num efeito: um efeito desenharia uma vez a barra com os painéis
   * ainda abertos, empurrando o aviso da apuração para baixo.
   */
  const [apurandoAntes, setApurandoAntes] = useState(apurando);
  if (apurandoAntes !== apurando) {
    setApurandoAntes(apurando);
    if (fechaOsPaineis(apurandoAntes, apurando)) {
      setDimensoesAberto(false);
      setOpcoesAberto(false);
    }
  }

  const { acessos, dimensoes } = opcoes;
  const podeApurar = motivo === null && !apurando;
  const mostraMotivo = motivo !== null && !apurando;

  const cadeia = cadeiaDeAgrupamento(dimensoes, pedido.agrupamentos, pedido.fornecedorExclusivo);
  const etiquetas = etiquetasDeFiltro(dimensoes, pedido, acessos);
  const alteradas = opcoesAlteradas(pedido, pedidoPadrao(opcoes));
  const semFornecedor = etiquetas.some((e) => e.tipo === "sem-fornecedor");

  // As razões das travas em texto. A do fornecedor vazio é a mesma frase do impedimento (é ele
  // que impede apurar): com o motivo à vista, ela não sai duas vezes.
  const razoes = etiquetas.filter(
    (e): e is Exclude<EtiquetaDeFiltro, { tipo: "digitado" }> =>
      e.tipo === "travado" || (e.tipo === "sem-fornecedor" && !mostraMotivo),
  );

  /**
   * A etiqueta de um filtro digitado leva ao campo dele: abre o painel e foca o campo. O
   * `flushSync` desenha o painel antes do `focus()` (escondido, o campo não recebe foco); se a
   * busca estiver escondendo a dimensão, ela é limpa.
   */
  const irAoFiltro = (chave: string) => {
    flushSync(() => {
      setDimensoesAberto(true);
      if (!filtrarDimensoes(dimensoes, busca).some((d) => d.chave === chave)) setBusca("");
    });
    document.getElementById(idDoFiltro(chave))?.focus();
  };

  /**
   * O `×` de uma etiqueta da cadeia: desmarca pela mesma regra da caixa (`marcarDimensao` — o
   * pai leva as subopções e o Exclusivo). A etiqueta some com o botão focado; o foco vai à
   * etiqueta que ficou no lugar, à anterior, ou ao "Dimensões e filtros" se a cadeia esvaziou.
   */
  const tirar = (chave: string, indice: number) => {
    flushSync(() => onMudar(marcarDimensao(pedido, dimensoes, chave, false)));
    const botoes = refCadeia.current?.querySelectorAll<HTMLButtonElement>("button[data-tirar]");
    const proximo = botoes && botoes.length > 0 ? botoes[Math.min(indice, botoes.length - 1)] : undefined;
    (proximo ?? refDimensoes.current)?.focus();
  };

  /**
   * O Apurar. Se o foco está num dos painéis — o clique do mouse não foca o botão em todo
   * navegador (no Safari, não) —, ele vai antes ao Apurar: o painel fecha quando a apuração
   * começa, e um foco escondido cairia no `<body>`. Vale também quando o Apurar abre a
   * confirmação do pedido pesado: ao fechar o diálogo, o navegador devolve o foco a quem o tinha
   * antes dele, e esse passa a ser o Apurar, não um campo que sumiu com o painel.
   */
  const apurar = () => {
    const ativo = document.activeElement;
    const noPainel = [idDimensoes, idOpcoes].some((i) => document.getElementById(i)?.contains(ativo) ?? false);
    if (noPainel) refApurar.current?.focus();
    onApurar();
  };

  return (
    <section
      aria-label="Filtros da apuração"
      className="barra-rentabilidade nao-imprime rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] shadow-[var(--shadow-card)]"
    >
      {/* ── Linha 1: o recorte ─────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
        <div role="group" aria-labelledby={`${id}-filial`} className="flex items-center gap-2">
          <span id={`${id}-filial`} className={ROTULO}>
            Filial
          </span>
          <div className="campo-filial">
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
          </div>
        </div>

        <div role="group" aria-labelledby={`${id}-periodo`} className="grupo-periodo flex items-center gap-2">
          <span id={`${id}-periodo`} className={ROTULO}>
            Período
          </span>
          <input
            type="date"
            aria-label="Início do período"
            className={cn(CAMPO_DATA, "campo-data tabular")}
            value={pedido.inicio ?? ""}
            onChange={(e) => onMudar({ ...pedido, inicio: e.target.value || null })}
          />
          <span aria-hidden className="text-[length:var(--fs-base)] text-[var(--text-muted)]">
            a
          </span>
          <input
            type="date"
            aria-label="Fim do período"
            className={cn(CAMPO_DATA, "campo-data tabular")}
            value={pedido.fim ?? ""}
            min={pedido.inicio ?? undefined}
            onChange={(e) => onMudar({ ...pedido, fim: e.target.value || null })}
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor={`${id}-tipo`} className={ROTULO}>
            Análise
          </label>
          <Lista
            id={`${id}-tipo`}
            className="campo-analise"
            value={pedido.tipoAnalise}
            onChange={(v) => onMudar(mudarTipoAnalise(pedido, v))}
          >
            {TIPOS_DE_ANALISE.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.rotulo}
              </option>
            ))}
          </Lista>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onLimpar}
            disabled={apurando}
            className={cn(
              BOTAO_SECUNDARIO,
              "text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-60",
            )}
          >
            Limpar filtros
          </button>

          <button
            type="button"
            onClick={onExportar}
            disabled={onExportar === undefined}
            title={motivoExportar ?? undefined}
            className={cn(
              BOTAO_SECUNDARIO,
              onExportar
                ? "text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"
                : "cursor-not-allowed text-[var(--text-muted)]",
            )}
          >
            Exportar
          </button>

          <button
            ref={refApurar}
            type="button"
            onClick={apurar}
            disabled={!podeApurar}
            title={motivo ?? undefined}
            aria-describedby={mostraMotivo ? idMotivo : undefined}
            className={cn(
              "flex h-[var(--altura-controle)] items-center gap-1.5 rounded-[var(--radius-md)] px-6 text-[length:var(--fs-base)] font-medium whitespace-nowrap transition-colors duration-[var(--dur-fast)]",
              FOCO,
              podeApurar
                ? "bg-[var(--primary)] text-white hover:brightness-110"
                : "cursor-not-allowed bg-[var(--surface-3)] text-[var(--text-muted)]",
            )}
          >
            {!apurando && (
              <svg aria-hidden viewBox="0 0 12 12" className="size-3.5 shrink-0" fill="currentColor">
                <path d="M3 1.8v8.4a.6.6 0 0 0 .9.5l6.8-4.2a.6.6 0 0 0 0-1L3.9 1.3a.6.6 0 0 0-.9.5Z" />
              </svg>
            )}
            {apurando ? "Apurando" : "Apurar"}
          </button>
        </div>
      </div>

      {/* ── Linha 2: as colunas e os filtros ───────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[var(--border)] px-3 py-2">
        <div role="group" aria-labelledby={`${id}-agrupar`} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span id={`${id}-agrupar`} className={ROTULO}>
            Agrupar por
          </span>
          {cadeia.length === 0 ? (
            <span className="text-[length:var(--fs-apoio)] text-[var(--warning)]">escolha ao menos uma dimensão</span>
          ) : (
            // Na ordem das colunas da grade (`posicao` do catálogo), nunca na do clique.
            <ol ref={refCadeia} className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-1">
              {cadeia.map((e, i) => (
                <li key={e.chave} className="flex min-w-0 items-center gap-1">
                  {i > 0 && (
                    <span aria-hidden className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                      ›
                    </span>
                  )}
                  <span className={cn(ETIQUETA, "bg-[var(--primary-glow)] pr-0.5 pl-2")}>
                    <span className="truncate">{e.rotulo}</span>
                    <button
                      type="button"
                      data-tirar
                      aria-label={`Tirar ${e.rotulo} do agrupamento`}
                      title={`Tirar ${e.rotulo} do agrupamento`}
                      onClick={() => tirar(e.chave, i)}
                      className={cn(
                        "grid size-6 shrink-0 place-items-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]",
                        FOCO,
                      )}
                    >
                      <IconeX />
                    </button>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <button
          ref={refDimensoes}
          type="button"
          onClick={() => setDimensoesAberto((a) => !a)}
          aria-expanded={dimensoesAberto}
          aria-controls={idDimensoes}
          className={cn(BOTAO_DA_LINHA_2, dimensoesAberto ? LINHA_2_ABERTO : LINHA_2_FECHADO)}
        >
          Dimensões e filtros
          <Seta className={cn(dimensoesAberto && "rotate-180")} />
        </button>

        {/* Em tela estreita a linha quebra, e o divisor sobraria solto no fim de uma fileira. */}
        <span aria-hidden className="h-5 w-px shrink-0 bg-[var(--border-strong)] max-md:hidden" />

        <div role="group" aria-labelledby={`${id}-filtros`} className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
          <span id={`${id}-filtros`} className={ROTULO}>
            Filtros
          </span>
          {etiquetas.length === 0 ? (
            <span className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">nenhum</span>
          ) : (
            etiquetas.map((e) => <EtiquetaFiltro key={e.chave} etiqueta={e} onIr={() => irAoFiltro(e.chave)} />)
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpcoesAberto((a) => !a)}
          aria-expanded={opcoesAberto}
          aria-controls={idOpcoes}
          className={cn(BOTAO_DA_LINHA_2, "ml-auto", opcoesAberto ? LINHA_2_ABERTO : LINHA_2_FECHADO)}
        >
          Mais opções{" "}
          {/* O selo: opção escondida fora do padrão muda os números sem nada à vista dizer por
              quê. Ele diz, mesmo com o painel fechado. */}
          {alteradas > 0 && (
            <span className="rounded-full bg-[var(--warning-glow)] px-1.5 font-semibold text-[var(--warning)]">
              {alteradas} {alteradas === 1 ? "alterada" : "alteradas"}
            </span>
          )}
          <Seta className={cn(opcoesAberto && "rotate-180")} />
        </button>
      </div>

      {/* ── Em texto, não só no `title` (que não aparece no toque nem para quem usa o
          teclado): a razão de cada trava e o que impede apurar. ─────────────────────── */}
      {(razoes.length > 0 || mostraMotivo) && (
        <div className="flex flex-col gap-0.5 border-t border-[var(--border)] px-3 py-2">
          {razoes.map((e) => (
            <p
              key={e.chave}
              className={cn(
                "text-[length:var(--fs-apoio)] leading-snug",
                e.tipo === "sem-fornecedor" ? "text-[var(--negative)]" : "text-[var(--warning)]",
              )}
            >
              <span className="font-semibold">{e.rotulo}:</span> {e.motivo}
            </p>
          ))}
          {mostraMotivo && (
            <p
              id={idMotivo}
              className={cn(
                "text-[length:var(--fs-apoio)] leading-snug",
                semFornecedor ? "text-[var(--negative)]" : "text-[var(--warning)]",
              )}
            >
              {motivo}
            </p>
          )}
        </div>
      )}

      {/* Os dois painéis ficam sempre montados, escondidos com `hidden`: o `aria-controls` aponta
          para um elemento que existe, e o que estava aberto (uma lupa, a busca) não perde estado.
          Abrem NA PÁGINA, empurrando o resultado — edição longa não deve cobrir a grade. O "Mais
          opções" vem primeiro por ser curto: o painel de dimensões, alto, não o empurra para longe. */}
      <div id={idOpcoes} hidden={!opcoesAberto} className="mais-opcoes border-t border-[var(--border)] px-3 py-3">
        <MaisOpcoes opcoes={opcoes} pedido={pedido} onMudar={onMudar} />
      </div>

      <div id={idDimensoes} hidden={!dimensoesAberto} className="painel-de-dimensoes border-t border-[var(--border)] px-3 py-3">
        <PainelDeDimensoes
          opcoes={opcoes}
          pedido={pedido}
          onMudar={onMudar}
          busca={busca}
          onBuscar={setBusca}
          idDoFiltro={idDoFiltro}
        />
      </div>
    </section>
  );
}

/** Um `<select>` com a seta desenhada (a mesma do seletor de filiais), na largura do invólucro. */
function Lista({
  id,
  className,
  value,
  onChange,
  children,
}: {
  id: string;
  className: string;
  value: string;
  onChange: (valor: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("relative", className)}>
      <select id={id} className={cn(CAMPO, "appearance-none pr-9")} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <Seta className="pointer-events-none absolute top-1/2 right-[13px] -translate-y-1/2" />
    </div>
  );
}

function IconeX() {
  return (
    <svg aria-hidden viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
      <path d="m3 3 6 6M9 3 3 9" />
    </svg>
  );
}

function IconeCadeado() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 12 12"
      className="size-3 shrink-0"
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
 * Uma etiqueta de filtro:
 * - **digitado** — botão com contorno; clicar abre o painel e foca o campo, que é o lugar de
 *   editar (por isso sem `×`);
 * - **travado** — na cor de aviso, com cadeado e a razão no `title` (e em texto abaixo da barra);
 * - **sem-fornecedor** — na cor negativa: é o que impede apurar.
 */
function EtiquetaFiltro({ etiqueta: e, onIr }: { etiqueta: EtiquetaDeFiltro; onIr: () => void }) {
  if (e.tipo === "digitado") {
    return (
      <button
        type="button"
        onClick={onIr}
        title={`${e.rotulo}: ${e.valor} — clique para editar`}
        className={cn(
          ETIQUETA,
          "etiqueta-de-filtro border border-[var(--border-strong)] px-2 transition-colors hover:bg-[var(--surface-2)]",
          FOCO,
        )}
      >
        <span className="truncate">
          {e.rotulo}: <span className="tabular">{e.valor}</span>
        </span>
      </button>
    );
  }
  const negativa = e.tipo === "sem-fornecedor";
  return (
    <span
      title={e.motivo}
      className={cn(
        ETIQUETA,
        "etiqueta-de-filtro border px-2",
        negativa ? "border-[var(--negative)] bg-[var(--negative-glow)]" : "border-[var(--warning)] bg-[var(--warning-glow)]",
      )}
    >
      <span className={negativa ? "text-[var(--negative)]" : "text-[var(--warning)]"}>
        <IconeCadeado />
      </span>
      <span className="sr-only">Travado: </span>
      {negativa ? (
        <span className="truncate">Nenhum fornecedor liberado</span>
      ) : (
        <span className="truncate">
          {e.rotulo} <span className="tabular">{e.valor}</span>
        </span>
      )}
    </span>
  );
}

interface PropsDoBloco {
  opcoes: OpcoesRentabilidade;
  pedido: ApuracaoRentabilidade;
  onMudar: (pedido: ApuracaoRentabilidade) => void;
}

function alternar<T>(lista: readonly T[], item: T, marcado: boolean): T[] {
  return marcado ? (lista.includes(item) ? [...lista] : [...lista, item]) : lista.filter((x) => x !== item);
}

function Marca({
  rotulo,
  marcado,
  onMudar,
  desabilitado,
  title,
}: {
  rotulo: string;
  marcado: boolean;
  onMudar: (marcado: boolean) => void;
  desabilitado?: boolean;
  title?: string;
}) {
  return (
    <label
      title={title}
      className={cn(
        "flex items-center gap-2 text-[length:var(--fs-base)] whitespace-nowrap",
        desabilitado ? "cursor-not-allowed text-[var(--text-muted)]" : "cursor-pointer text-[var(--text-primary)]",
      )}
    >
      <input
        type="checkbox"
        className={CAIXA}
        checked={marcado}
        disabled={desabilitado}
        onChange={(e) => onMudar(e.target.checked)}
      />
      {rotulo}
    </label>
  );
}

// ── Mais opções ──────────────────────────────────────────────────────────────────────────

/** Uma opção da faixa: rótulo à esquerda, controle(s) à direita. */
const ITEM_DA_FAIXA = "flex min-h-[var(--altura-controle)] items-center gap-2";

function MaisOpcoes({ opcoes, pedido, onMudar }: PropsDoBloco) {
  const id = useId();
  const { acessos } = opcoes;
  const emVenda = pedido.tipoAnalise === "venda";
  const situacaoTitle = emVenda ? undefined : "Só vale com Tipo análise VENDA, como na 9815.";

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <div className={ITEM_DA_FAIXA} title={situacaoTitle}>
        <span className={ROTULO} id={`${id}-situacao`}>
          Situação da venda <Todos marcados={emVenda ? pedido.situacaoVenda.length : 0} total={2} />
        </span>
        <div className="flex items-center gap-3" role="group" aria-labelledby={`${id}-situacao`}>
          <Marca
            rotulo="Faturado"
            marcado={emVenda && pedido.situacaoVenda.includes("faturado")}
            desabilitado={!emVenda}
            title={situacaoTitle}
            onMudar={(m) => onMudar({ ...pedido, situacaoVenda: alternar(pedido.situacaoVenda, "faturado", m) })}
          />
          <Marca
            rotulo="Não faturado"
            marcado={emVenda && pedido.situacaoVenda.includes("nao-faturado")}
            desabilitado={!emVenda}
            title={situacaoTitle}
            onMudar={(m) => onMudar({ ...pedido, situacaoVenda: alternar(pedido.situacaoVenda, "nao-faturado", m) })}
          />
        </div>
      </div>

      <div className={ITEM_DA_FAIXA}>
        <label htmlFor={`${id}-cli`} className={ROTULO}>
          Cliente especial
        </label>
        <Lista
          id={`${id}-cli`}
          className="campo-curto"
          value={pedido.clienteEspecial}
          onChange={(v) => onMudar({ ...pedido, clienteEspecial: v })}
        >
          <option value="nao">Não</option>
          <option value="sim">Sim</option>
          <option value="apenas">Apenas</option>
        </Lista>
        {/* FCont: só com o acesso 15 (custo). Sem ele a opção não aparece. */}
        {acessos.veCusto && <Marca rotulo="FCont" marcado={pedido.fCont} onMudar={(m) => onMudar({ ...pedido, fCont: m })} />}
      </div>

      <div className={ITEM_DA_FAIXA}>
        <label htmlFor={`${id}-dev`} className={ROTULO}>
          Deduzir devolução
        </label>
        <Lista
          id={`${id}-dev`}
          className="campo-curto"
          value={pedido.deduzirDevolucao ? "sim" : "nao"}
          onChange={(v) => onMudar({ ...pedido, deduzirDevolucao: v === "sim" })}
        >
          <option value="sim">Sim</option>
          <option value="nao">Não</option>
        </Lista>
        {/* CKT: só com o acesso 48. */}
        {acessos.veCkt && <Marca rotulo="CKT" marcado={pedido.ckt} onMudar={(m) => onMudar({ ...pedido, ckt: m })} />}
      </div>

      <div className={ITEM_DA_FAIXA}>
        <span className={ROTULO} id={`${id}-tipocli`}>
          Tipo cliente <Todos marcados={pedido.tiposCliente.length} total={2} />
        </span>
        <div className="flex items-center gap-3" role="group" aria-labelledby={`${id}-tipocli`}>
          <Marca
            rotulo="CPF"
            marcado={pedido.tiposCliente.includes("F")}
            onMudar={(m) => onMudar({ ...pedido, tiposCliente: alternar(pedido.tiposCliente, "F", m) })}
          />
          <Marca
            rotulo="CNPJ"
            marcado={pedido.tiposCliente.includes("J")}
            onMudar={(m) => onMudar({ ...pedido, tiposCliente: alternar(pedido.tiposCliente, "J", m) })}
          />
        </div>
      </div>

      <div className={ITEM_DA_FAIXA}>
        <label htmlFor={`${id}-graf`} className={ROTULO}>
          Colunas no gráfico
        </label>
        <div className="campo-limite">
          <CampoLimite
            id={`${id}-graf`}
            valor={pedido.limiteGrafico}
            padrao={opcoes.padroes.limiteGrafico}
            onMudar={(limiteGrafico) => onMudar({ ...pedido, limiteGrafico })}
          />
        </div>
      </div>

      <div className={cn(ITEM_DA_FAIXA, "flex-wrap")}>
        <span className={ROTULO} id={`${id}-tiposvenda`}>
          Tipos de venda{" "}
          <span className="normal-case tracking-normal">
            ({pedido.tiposVenda.length === 0 ? "todos" : [...pedido.tiposVenda].sort((a, b) => a - b).join(", ")})
          </span>
        </span>
        <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby={`${id}-tiposvenda`}>
          {opcoes.tiposVenda.map((t) => {
            const marcado = pedido.tiposVenda.includes(t.codigo);
            return (
              <button
                key={t.codigo}
                type="button"
                aria-pressed={marcado}
                title={t.rotulo}
                onClick={() => onMudar({ ...pedido, tiposVenda: alternar(pedido.tiposVenda, t.codigo, !marcado) })}
                className={cn(
                  "tabular h-8 min-w-8 rounded-[var(--radius-sm)] border px-2 text-[length:var(--fs-apoio)] font-medium transition-colors",
                  FOCO,
                  marcado
                    ? "border-[var(--primary)] bg-[var(--primary-dim)] text-[var(--text-primary)]"
                    : "border-[var(--border-strong)] text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                )}
              >
                {t.codigo}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * "(todos)" quando nada está marcado ou tudo está: nos dois casos a API não filtra. Mesma
 * marcação dos tipos de venda, para "tudo desmarcado" não parecer "nada".
 */
function Todos({ marcados, total }: { marcados: number; total: number }) {
  if (marcados !== 0 && marcados !== total) return null;
  return <span className="normal-case tracking-normal">(todos)</span>;
}

/**
 * "Colunas no gráfico". O rascunho mora aqui enquanto a pessoa digita: esvaziar o campo para
 * trocar o número não pode virar 0 no pedido. Ao sair do campo, vazio ou inválido volta ao
 * padrão do `/opcoes` (`limiteDoCampo`).
 */
function CampoLimite({
  id,
  valor,
  padrao,
  onMudar,
}: {
  id: string;
  valor: number;
  padrao: number;
  onMudar: (valor: number) => void;
}) {
  const [rascunho, setRascunho] = useState<string | null>(null);
  return (
    <input
      id={id}
      type="number"
      min={0}
      className={cn(CAMPO, "tabular")}
      value={rascunho ?? String(valor)}
      onChange={(e) => {
        setRascunho(e.target.value);
        if (e.target.value.trim() !== "") onMudar(limiteDoCampo(e.target.value, padrao));
      }}
      onBlur={() => {
        if (rascunho !== null) onMudar(limiteDoCampo(rascunho, padrao));
        setRascunho(null);
      }}
    />
  );
}

// ── Dimensões e filtros ──────────────────────────────────────────────────────────────────

function PainelDeDimensoes({
  opcoes,
  pedido,
  onMudar,
  busca,
  onBuscar,
  idDoFiltro,
}: PropsDoBloco & { busca: string; onBuscar: (termo: string) => void; idDoFiltro: (chave: string) => string }) {
  const id = useId();
  const grupos = agruparDimensoes(filtrarDimensoes(opcoes.dimensoes, busca));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <label htmlFor={`${id}-busca`} className={ROTULO}>
            Buscar dimensão
          </label>
          <div className="busca-de-dimensoes">
            <input
              id={`${id}-busca`}
              type="search"
              value={busca}
              onChange={(e) => onBuscar(e.target.value)}
              placeholder="rca, cidade, produto…"
              className={cn(CAMPO_FILTRO, "placeholder:text-[var(--text-muted)]")}
            />
          </div>
        </div>
        <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
          As colunas saem na ordem fixa da 9815, não na do clique. O filtro vale mesmo com a dimensão desmarcada.
        </p>
      </div>

      {grupos.length === 0 ? (
        <p role="status" className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">
          Nenhuma dimensão encontrada para “{busca.trim()}”.
        </p>
      ) : (
        <div className="grupos-de-dimensoes">
          {grupos.map((g) => (
            <div key={g.titulo} className="flex min-w-0 flex-col gap-1.5">
              <h3 className="border-b border-[var(--border)] pb-1 text-[length:var(--fs-apoio)] font-semibold text-[var(--text-secondary)]">
                {g.titulo}
              </h3>
              {g.dimensoes
                .filter((d) => d.pai === null || pedido.agrupamentos.includes(d.pai))
                .map((d) => (
                  <LinhaDaDimensao
                    key={d.chave}
                    dimensao={d}
                    opcoes={opcoes}
                    pedido={pedido}
                    onMudar={onMudar}
                    idDoFiltro={idDoFiltro(d.chave)}
                  />
                ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function LinhaDaDimensao({
  dimensao: d,
  opcoes,
  pedido,
  onMudar,
  idDoFiltro,
}: PropsDoBloco & { dimensao: DimensaoRentabilidade; idDoFiltro: string }) {
  const marcado = pedido.agrupamentos.includes(d.chave);
  const subopcao = d.pai !== null;
  const travado = d.filtro !== "nenhum" ? opcoes.acessos.filtrosTravados[d.chave] : undefined;

  return (
    <div className={cn("flex min-w-0 flex-col gap-1", subopcao && "pl-6")}>
      <div className="flex min-w-0 items-center gap-2">
        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-0.5 text-[length:var(--fs-base)] text-[var(--text-primary)]">
          <input
            type="checkbox"
            className={CAIXA}
            checked={marcado}
            onChange={(e) => onMudar(marcarDimensao(pedido, opcoes.dimensoes, d.chave, e.target.checked))}
          />
          {!subopcao && (
            <span className="tabular w-6 shrink-0 text-right text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
              {d.codigo}
            </span>
          )}
          <span className="truncate" title={d.rotulo}>
            {d.rotulo}
          </span>
        </label>
        {d.filtro !== "nenhum" && (
          <FiltroDaDimensao id={idDoFiltro} dimensao={d} acessos={opcoes.acessos} pedido={pedido} onMudar={onMudar} />
        )}
      </div>

      {/* A razão da trava, em texto e na largura da linha (no campo estreito ela viraria cinco
          linhas). Fornecedor travado e vazio: em vermelho, porque impede a apuração. */}
      {travado !== undefined && (
        <p
          className={cn(
            "pl-6 text-[length:var(--fs-apoio)] leading-snug",
            travado.trim() === "" ? "text-[var(--negative)]" : "text-[var(--warning)]",
          )}
        >
          {motivoDaTrava(d.chave, travado)}
        </p>
      )}

      {/* O Exclusivo da 9815: modo do filtro do fornecedor principal, só com ele marcado. */}
      {d.chave === "fornecprinc" && marcado && (
        <div className="pl-6">
          <Marca
            rotulo="Exclusivo"
            marcado={pedido.fornecedorExclusivo}
            title="Usa a lista de fornecedores exclusivos como filtro do fornecedor principal."
            onMudar={(m) => onMudar({ ...pedido, fornecedorExclusivo: m })}
          />
        </div>
      )}
    </div>
  );
}

function FiltroDaDimensao({
  id,
  dimensao: d,
  acessos,
  pedido,
  onMudar,
}: {
  /** O id do campo: a etiqueta do filtro, na barra, foca por ele. */
  id: string;
  dimensao: DimensaoRentabilidade;
  acessos: AcessosDaTela;
  pedido: ApuracaoRentabilidade;
  onMudar: (pedido: ApuracaoRentabilidade) => void;
}) {
  const travado = acessos.filtrosTravados[d.chave];
  const valor = travado ?? pedido.filtros[d.chave] ?? "";
  const mudar = (texto: string) => onMudar({ ...pedido, filtros: { ...pedido.filtros, [d.chave]: texto } });

  if (travado !== undefined) {
    const motivo = motivoDaTrava(d.chave, travado);
    // Fornecedor travado e vazio: um campo travado em branco não diz nada. O texto diz, e a
    // razão inteira vem logo abaixo da linha (LinhaDaDimensao).
    if (travado.trim() === "") {
      return (
        <p
          title={motivo}
          className="filtro-da-dimensao text-[length:var(--fs-apoio)] leading-snug font-medium text-[var(--negative)]"
        >
          Nenhum fornecedor liberado
        </p>
      );
    }
    return (
      <div className="filtro-da-dimensao">
        <input
          id={id}
          type="text"
          value={valor}
          disabled
          title={motivo}
          aria-label={`Filtro de ${d.rotulo} (travado: ${motivo})`}
          className={cn(CAMPO_FILTRO, "tabular")}
        />
      </div>
    );
  }

  return (
    <div className="filtro-da-dimensao flex items-center gap-1">
      <input
        id={id}
        type="text"
        // `numeric` só onde é um número só: nos outros o teclado numérico do celular não tem a
        // vírgula de "197, 198" nem o ponto e vírgula de "12,5; 7".
        inputMode={d.chave === "pedido" || d.chave === "nf" ? "numeric" : undefined}
        value={valor}
        placeholder={exemploDoFiltro(d)}
        aria-label={`Filtro de ${d.rotulo}`}
        title={
          d.filtro === "decimal"
            ? "Separe os valores com ponto e vírgula; o decimal pode ser vírgula ou ponto."
            : d.chave === "pedido" || d.chave === "nf"
              ? "Um número só, como na 9815."
              : "Códigos separados por vírgula."
        }
        onChange={(e) => mudar(e.target.value)}
        className={cn(CAMPO_FILTRO, "tabular placeholder:text-[var(--text-muted)]")}
      />
      {/* Lupa só onde o catálogo diz que há: nas outras a API responde 404. */}
      {d.temLupa && (
        <LupaDaDimensao chave={d.chave} rotulo={d.rotulo} onEscolher={(codigo) => mudar(acrescentarCodigo(valor, codigo))} />
      )}
    </div>
  );
}
