"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import {
  TIPOS_DE_ANALISE,
  acrescentarCodigo,
  agruparDimensoes,
  limiteDoCampo,
  marcarDimensao,
  motivoDaTrava,
  mudarTipoAnalise,
} from "@/lib/rentabilidade/painel";
import { LupaDaDimensao } from "@/app/rentabilidade/LupaDaDimensao";
import type {
  AcessosDaTela,
  ApuracaoRentabilidade,
  DimensaoRentabilidade,
  OpcoesRentabilidade,
} from "@/types/rentabilidade";

const ROTULO =
  "text-[length:var(--fs-rotulo)] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]";

const CAMPO_SEM_ALTURA =
  "w-full min-w-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] " +
  "bg-[var(--surface-2)] px-3 text-[length:var(--fs-base)] text-[var(--text-primary)] " +
  "focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)] " +
  "disabled:cursor-not-allowed disabled:text-[var(--text-muted)] disabled:bg-[var(--surface-3)]";

const CAMPO = "h-[var(--altura-controle)] " + CAMPO_SEM_ALTURA;

/** O filtro ao lado da dimensão: mais baixo, para a lista de 37 caber. Constante própria, e não
 *  `cn(CAMPO, "h-8")`: duas alturas no atributo quem decide é a ordem da folha, não a da string. */
const CAMPO_FILTRO = "h-8 " + CAMPO_SEM_ALTURA;

/** Recuo menor nas datas: a data não trunca com reticências, ela corta (ver `FiltrosDre`). */
const CAMPO_DATA = CAMPO.replace("px-3", "px-2");

const CAIXA = "size-4 shrink-0 accent-[var(--primary)]";

const BOTAO_SECUNDARIO =
  "flex h-[var(--altura-controle)] items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-4 " +
  "text-[length:var(--fs-base)] font-medium whitespace-nowrap transition-colors " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]";

const BLOCO = "flex min-w-0 flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--border)] p-3";

/** O que aparece como placeholder de cada tipo de filtro. Pedido e NF são um número só (`=` na 9815). */
function exemploDoFiltro(d: DimensaoRentabilidade): string {
  if (d.filtro === "decimal") return "12,5; 7";
  if (d.chave === "pedido" || d.chave === "nf") return "um número";
  return "197, 198";
}

/**
 * O painel de filtros da Rentabilidade (ESPECIFICACAO §6.1): três blocos — Opções, Filiais e
 * Agrupar por —, e a barra com Apurar, Limpar filtros e Exportar. **Recolhido**, vira uma linha
 * com o resumo do que está na grade; um clique o reabre.
 *
 * Quem decide se pode apurar, o aviso de pedido pesado e o que vai para a API é a página; aqui
 * só se edita o pedido (`onMudar`) com as regras puras de `lib/rentabilidade/painel.ts`.
 */
export function PainelDeFiltros({
  opcoes,
  pedido,
  onMudar,
  aberto,
  onAlternar,
  podeRecolher,
  resumo,
  apurando,
  motivo,
  onApurar,
  onLimpar,
  onExportar,
  motivoExportar,
  refAlternar,
  refApurar,
}: {
  opcoes: OpcoesRentabilidade;
  pedido: ApuracaoRentabilidade;
  onMudar: (pedido: ApuracaoRentabilidade) => void;
  aberto: boolean;
  onAlternar: () => void;
  /** Só há o que recolher depois de apurar ao menos uma vez. */
  podeRecolher: boolean;
  resumo: string;
  apurando: boolean;
  /** O que impede apurar, ou `null`. */
  motivo: string | null;
  onApurar: () => void;
  onLimpar: () => void;
  /** `undefined` desabilita o Exportar, com `motivoExportar` no `title`. */
  onExportar: (() => void) | undefined;
  motivoExportar: string | null;
  /** O botão que alterna o painel (existe com `podeRecolher`); a página devolve o foco a ele. */
  refAlternar: React.RefObject<HTMLButtonElement | null>;
  refApurar: React.RefObject<HTMLButtonElement | null>;
}) {
  const idCorpo = useId();
  const idMotivo = useId();
  const podeApurar = motivo === null && !apurando;
  const mostraMotivo = aberto && motivo !== null && !apurando;

  return (
    <section
      aria-label="Filtros da apuração"
      className="nao-imprime rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-center gap-3 p-3">
        {/* UM botão só para recolher e reabrir, nos dois estados: é o mesmo elemento que muda de
            texto, então o foco fica nele ao alternar. Dois botões (um em cada estado) desmontavam
            o que estava focado, e o foco caía no <body>. Antes da primeira apuração não há o que
            recolher, e no lugar dele fica só o título. */}
        {podeRecolher ? (
          <button
            ref={refAlternar}
            type="button"
            onClick={onAlternar}
            aria-expanded={aberto}
            aria-controls={idCorpo}
            title={aberto ? undefined : "Clique para alterar os filtros"}
            className="mr-auto flex min-w-0 flex-1 items-center gap-2 rounded-[var(--radius-md)] px-2 py-1.5 text-left hover:bg-[var(--surface-2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
          >
            <Seta aberta={aberto} />
            {aberto ? (
              <span className="min-w-0 flex-1 text-[length:var(--fs-base)] font-semibold text-[var(--text-primary)]">
                Filtros
              </span>
            ) : (
              <span className="resumo-da-rentabilidade tabular min-w-0 flex-1 text-[length:var(--fs-base)] text-[var(--text-primary)]">
                {resumo}
              </span>
            )}
            <span className="shrink-0 text-[length:var(--fs-apoio)] text-[var(--primary)]">
              {aberto ? "Recolher" : "Alterar filtros"}
            </span>
          </button>
        ) : (
          <h2 className="mr-auto pl-1 text-[length:var(--fs-base)] font-semibold text-[var(--text-primary)]">
            Filtros
          </h2>
        )}

        {/* O motivo do Apurar desabilitado, em texto e não só no `title` (que não aparece no toque
            nem para quem navega pelo teclado). Ligado ao botão por `aria-describedby`. */}
        {mostraMotivo && (
          <p id={idMotivo} className="text-[length:var(--fs-apoio)] text-[var(--warning)]">
            {motivo}
          </p>
        )}

        {aberto && (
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
        )}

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
          onClick={onApurar}
          disabled={!podeApurar}
          title={motivo ?? undefined}
          aria-describedby={mostraMotivo ? idMotivo : undefined}
          className={cn(
            "flex h-[var(--altura-controle)] items-center gap-1.5 rounded-[var(--radius-md)] px-6 text-[length:var(--fs-base)] font-medium whitespace-nowrap transition-colors duration-[var(--dur-fast)]",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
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

      {/* Sempre montado, escondido com `hidden` quando recolhido: o `aria-controls` do botão
          aponta para um elemento que existe, e o que estava aberto (uma lupa) não perde estado. */}
      <div id={idCorpo} hidden={!aberto} className="painel-rentabilidade border-t border-[var(--border)] p-3">
        <BlocoOpcoes opcoes={opcoes} pedido={pedido} onMudar={onMudar} />
        <BlocoFiliais opcoes={opcoes} pedido={pedido} onMudar={onMudar} />
        <BlocoAgrupar opcoes={opcoes} pedido={pedido} onMudar={onMudar} />
      </div>
    </section>
  );
}

function Seta({ aberta }: { aberta: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 12 12"
      className={cn("size-3 shrink-0 text-[var(--text-muted)]", aberta && "rotate-180")}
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

interface PropsDoBloco {
  opcoes: OpcoesRentabilidade;
  pedido: ApuracaoRentabilidade;
  onMudar: (pedido: ApuracaoRentabilidade) => void;
}

function alternar<T>(lista: readonly T[], item: T, marcado: boolean): T[] {
  return marcado ? (lista.includes(item) ? [...lista] : [...lista, item]) : lista.filter((x) => x !== item);
}

/** Campo com rótulo em cima. */
function Campo({ rotulo, children, htmlFor }: { rotulo: string; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={htmlFor} className={ROTULO}>
        {rotulo}
      </label>
      {children}
    </div>
  );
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
        "flex items-center gap-2 text-[length:var(--fs-base)]",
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

// ── Opções ───────────────────────────────────────────────────────────────────────────────

function BlocoOpcoes({ opcoes, pedido, onMudar }: PropsDoBloco) {
  const id = useId();
  const { acessos } = opcoes;
  const emVenda = pedido.tipoAnalise === "venda";
  const situacaoTitle = emVenda ? undefined : "Só vale com Tipo análise VENDA, como na 9815.";

  return (
    <fieldset className={cn(BLOCO, "bloco-opcoes")}>
      <legend className={cn(ROTULO, "px-1")}>Opções</legend>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Campo rotulo="Tipo análise" htmlFor={`${id}-tipo`}>
          <select
            id={`${id}-tipo`}
            className={CAMPO}
            value={pedido.tipoAnalise}
            onChange={(e) => onMudar(mudarTipoAnalise(pedido, e.target.value))}
          >
            {TIPOS_DE_ANALISE.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.rotulo}
              </option>
            ))}
          </select>
        </Campo>

        <div className="flex min-w-0 flex-col gap-1.5" title={situacaoTitle}>
          <span className={ROTULO} id={`${id}-situacao`}>
            Situação da venda <Todos marcados={emVenda ? pedido.situacaoVenda.length : 0} total={2} />
          </span>
          <div
            className="flex h-[var(--altura-controle)] items-center gap-4"
            role="group"
            aria-labelledby={`${id}-situacao`}
          >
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

        <div className="flex min-w-0 flex-col gap-1.5 sm:col-span-2">
          <span className={ROTULO} id={`${id}-periodo`}>
            Período
          </span>
          <div className="flex items-center gap-1.5" role="group" aria-labelledby={`${id}-periodo`}>
            <input
              type="date"
              aria-label="Início do período"
              className={cn(CAMPO_DATA, "tabular")}
              value={pedido.inicio ?? ""}
              onChange={(e) => onMudar({ ...pedido, inicio: e.target.value || null })}
            />
            <span aria-hidden className="text-[var(--text-muted)]">
              a
            </span>
            <input
              type="date"
              aria-label="Fim do período"
              className={cn(CAMPO_DATA, "tabular")}
              value={pedido.fim ?? ""}
              min={pedido.inicio ?? undefined}
              onChange={(e) => onMudar({ ...pedido, fim: e.target.value || null })}
            />
          </div>
        </div>

        <Campo rotulo="Mostra cliente especial" htmlFor={`${id}-cli`}>
          <div className="flex items-center gap-3">
            <select
              id={`${id}-cli`}
              className={CAMPO}
              value={pedido.clienteEspecial}
              onChange={(e) => onMudar({ ...pedido, clienteEspecial: e.target.value })}
            >
              <option value="nao">Não</option>
              <option value="sim">Sim</option>
              <option value="apenas">Apenas</option>
            </select>
            {/* FCont: só com o acesso 15 (custo). Sem ele a opção não aparece. */}
            {acessos.veCusto && (
              <Marca rotulo="FCont" marcado={pedido.fCont} onMudar={(m) => onMudar({ ...pedido, fCont: m })} />
            )}
          </div>
        </Campo>

        <Campo rotulo="Deduzir devolução" htmlFor={`${id}-dev`}>
          <div className="flex items-center gap-3">
            <select
              id={`${id}-dev`}
              className={CAMPO}
              value={pedido.deduzirDevolucao ? "sim" : "nao"}
              onChange={(e) => onMudar({ ...pedido, deduzirDevolucao: e.target.value === "sim" })}
            >
              <option value="sim">Sim</option>
              <option value="nao">Não</option>
            </select>
            {/* CKT: só com o acesso 48. */}
            {acessos.veCkt && <Marca rotulo="CKT" marcado={pedido.ckt} onMudar={(m) => onMudar({ ...pedido, ckt: m })} />}
          </div>
        </Campo>

        <div className="flex min-w-0 flex-col gap-1.5">
          <span className={ROTULO} id={`${id}-tipocli`}>
            Tipo cliente <Todos marcados={pedido.tiposCliente.length} total={2} />
          </span>
          <div
            className="flex h-[var(--altura-controle)] items-center gap-4"
            role="group"
            aria-labelledby={`${id}-tipocli`}
          >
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

        <Campo rotulo="Colunas no gráfico" htmlFor={`${id}-graf`}>
          <CampoLimite
            id={`${id}-graf`}
            valor={pedido.limiteGrafico}
            padrao={opcoes.padroes.limiteGrafico}
            onMudar={(limiteGrafico) => onMudar({ ...pedido, limiteGrafico })}
          />
        </Campo>

        <div className="flex min-w-0 flex-col gap-1.5 sm:col-span-2">
          <span className={ROTULO}>
            Tipos de venda{" "}
            <span className="normal-case tracking-normal">
              ({pedido.tiposVenda.length === 0 ? "todos" : [...pedido.tiposVenda].sort((a, b) => a - b).join(", ")})
            </span>
          </span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tipos de venda">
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
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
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
    </fieldset>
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

// ── Filiais ──────────────────────────────────────────────────────────────────────────────

function BlocoFiliais({ opcoes, pedido, onMudar }: PropsDoBloco) {
  const todas = opcoes.filiais.map((f) => f.codFilial);
  return (
    <fieldset className={cn(BLOCO, "bloco-filiais")}>
      <legend className={cn(ROTULO, "px-1")}>
        Filiais{" "}
        <span className="normal-case tracking-normal">
          ({pedido.filiais.length} de {todas.length})
        </span>
      </legend>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onMudar({ ...pedido, filiais: todas })}
          className="rounded-[var(--radius-sm)] px-2 py-1 text-[length:var(--fs-apoio)] text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]"
        >
          Todas
        </button>
        <button
          type="button"
          onClick={() => onMudar({ ...pedido, filiais: [] })}
          className="rounded-[var(--radius-sm)] px-2 py-1 text-[length:var(--fs-apoio)] text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]"
        >
          Nenhuma
        </button>
      </div>
      <div className="lista-de-filiais flex flex-col gap-0.5 overflow-y-auto">
        {opcoes.filiais.map((f) => (
          <label
            key={f.codFilial}
            title={[f.empresa, f.unidade, f.uf].filter(Boolean).join(" · ") || undefined}
            className="flex cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] px-1.5 py-[var(--celula-y)] text-[length:var(--fs-base)] hover:bg-[var(--surface-2)]"
          >
            <input
              type="checkbox"
              className={CAIXA}
              checked={pedido.filiais.includes(f.codFilial)}
              onChange={(e) => onMudar({ ...pedido, filiais: alternar(pedido.filiais, f.codFilial, e.target.checked) })}
            />
            <span className="truncate">{f.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// ── Agrupar por ──────────────────────────────────────────────────────────────────────────

function BlocoAgrupar({ opcoes, pedido, onMudar }: PropsDoBloco) {
  const grupos = agruparDimensoes(opcoes.dimensoes);
  return (
    <fieldset className={cn(BLOCO, "bloco-agrupar")}>
      <legend className={cn(ROTULO, "px-1")}>
        Agrupar por{" "}
        <span className="normal-case tracking-normal">({pedido.agrupamentos.length} marcados)</span>
      </legend>
      <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
        As colunas saem na ordem fixa da 9815, não na do clique. O filtro ao lado vale mesmo com a
        dimensão desmarcada.
      </p>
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
                />
              ))}
          </div>
        ))}
      </div>
    </fieldset>
  );
}

function LinhaDaDimensao({
  dimensao: d,
  opcoes,
  pedido,
  onMudar,
}: PropsDoBloco & { dimensao: DimensaoRentabilidade }) {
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
        {d.filtro !== "nenhum" && <FiltroDaDimensao dimensao={d} acessos={opcoes.acessos} pedido={pedido} onMudar={onMudar} />}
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
  dimensao: d,
  acessos,
  pedido,
  onMudar,
}: {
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
