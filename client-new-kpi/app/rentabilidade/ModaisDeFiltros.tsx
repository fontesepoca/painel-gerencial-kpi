"use client";

import { useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import {
  TIPOS_DE_ANALISE,
  acrescentarCodigo,
  agruparDimensoes,
  filtrarDimensoes,
  limiteDoCampo,
  marcarDimensao,
  motivoDaTrava,
  mudarTipoAnalise,
} from "@/lib/rentabilidade/painel";
import { SEM_COMPARACAO, comparando } from "@/lib/rentabilidade/pedidoComparado";
import { LupaDaDimensao } from "@/app/rentabilidade/LupaDaDimensao";
import { CAMPO, ROTULO } from "@/components/ui/CampoDoFiltro";
import { ModalDeEdicao } from "@/components/ui/ModalDeEdicao";
import { Seta } from "@/components/ui/SeletorDeFiliais";
import type {
  AcessosDaTela,
  ApuracaoRentabilidade,
  DimensaoRentabilidade,
  OpcoesRentabilidade,
} from "@/types/rentabilidade";

/**
 * Os dois modais do cabeçalho da Rentabilidade (ESPECIFICACAO §6.1; tarefa 20c, aprovada pelo
 * Gabriel em 22/12/2026): **"Agrupar e filtrar"** (as 37 dimensões, os filtros e a lupa) e
 * **"Opções"** (o tipo de análise e as opções da 9815 que não estão no cabeçalho). Substituem os
 * painéis que expandiam na página (tarefa 20b).
 *
 * Os dois editam um RASCUNHO, que o cabeçalho guarda: aqui cada mudança vai a `onMudar` (o
 * rascunho), e só o Aplicar a leva ao pedido. As regras são as puras de
 * `lib/rentabilidade/painel.ts`, as mesmas de antes.
 */

/** O campo sem altura nem largura: cada uso põe as suas, sem duas classes da mesma propriedade
 *  no atributo (`cn` não resolve conflito — quem decide é a ordem da folha, ver `lib/cn.ts`). */
const CAMPO_BASE =
  "min-w-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] " +
  "bg-[var(--surface-2)] text-[length:var(--fs-base)] text-[var(--text-primary)] " +
  "focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)] " +
  "disabled:cursor-not-allowed disabled:text-[var(--text-muted)] disabled:bg-[var(--surface-3)]";

/** O filtro ao lado da dimensão e a busca: mais baixos, para a lista de 37 caber. */
const CAMPO_FILTRO = "h-8 w-full px-3 " + CAMPO_BASE;

const CAIXA = "size-4 shrink-0 accent-[var(--primary)]";

const FOCO = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]";

interface PropsDoModal {
  aberto: boolean;
  opcoes: OpcoesRentabilidade;
  /** O rascunho em edição (fechado, o pedido — não é desenhado). */
  rascunho: ApuracaoRentabilidade;
  onMudar: (rascunho: ApuracaoRentabilidade) => void;
  onCancelar: () => void;
  onAplicar: () => void;
  /** O campo do cabeçalho que abriu o modal: o foco volta a ele. */
  devolverFocoA: React.RefObject<HTMLElement | null>;
}

// ── Agrupar e filtrar ────────────────────────────────────────────────────────────────────

/**
 * As dimensões em grupos, cada uma com a caixa de marcar, o filtro ao lado e a lupa onde o
 * catálogo a tem. A busca fica fixa no alto (é onde o foco começa) e só a lista rola.
 */
export function ModalAgruparEFiltrar({
  aberto,
  opcoes,
  rascunho,
  onMudar,
  onCancelar,
  onAplicar,
  devolverFocoA,
}: PropsDoModal) {
  const id = useId();
  const [busca, setBusca] = useState("");
  const refBusca = useRef<HTMLInputElement>(null);
  // A busca recomeça vazia a cada abertura: uma busca esquecida esconderia dimensões.
  const fechar = (saida: () => void) => () => {
    setBusca("");
    saida();
  };
  const grupos = agruparDimensoes(filtrarDimensoes(opcoes.dimensoes, busca));

  return (
    <ModalDeEdicao
      aberto={aberto}
      titulo="Agrupar e filtrar"
      largura="72rem"
      focoInicial={refBusca}
      devolverFocoA={devolverFocoA}
      onCancelar={fechar(onCancelar)}
      onAplicar={fechar(onAplicar)}
      barra={
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <label htmlFor={`${id}-busca`} className={cn(ROTULO, "whitespace-nowrap")}>
              Buscar dimensão
            </label>
            <div className="busca-de-dimensoes">
              <input
                ref={refBusca}
                id={`${id}-busca`}
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="rca, cidade, 17…"
                className={cn(CAMPO_FILTRO, "placeholder:text-[var(--text-muted)]")}
              />
            </div>
          </div>
          <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
            Marque para virar coluna; o filtro ao lado vale mesmo desmarcado. As colunas saem na ordem da 9815.
          </p>
        </div>
      }
    >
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
                .filter((d) => d.pai === null || rascunho.agrupamentos.includes(d.pai))
                .map((d) => (
                  <LinhaDaDimensao key={d.chave} dimensao={d} opcoes={opcoes} pedido={rascunho} onMudar={onMudar} />
                ))}
            </div>
          ))}
        </div>
      )}
    </ModalDeEdicao>
  );
}

interface PropsDaLinha {
  opcoes: OpcoesRentabilidade;
  pedido: ApuracaoRentabilidade;
  onMudar: (pedido: ApuracaoRentabilidade) => void;
}

function LinhaDaDimensao({ dimensao: d, opcoes, pedido, onMudar }: PropsDaLinha & { dimensao: DimensaoRentabilidade }) {
  const marcado = pedido.agrupamentos.includes(d.chave);
  const subopcao = d.pai !== null;
  // Já marcada quando a comparação foi ligada, ela continua marcada e se desmarca; desmarcada, não
  // volta. Quem diz que assim não se apura é o Apurar.
  const naoAgrupa = comparando(pedido) && SEM_COMPARACAO.includes(d.chave);
  const travado = d.filtro !== "nenhum" ? opcoes.acessos.filtrosTravados[d.chave] : undefined;

  return (
    <div className={cn("flex min-w-0 flex-col gap-1", subopcao && "pl-6")}>
      <div className="flex min-w-0 items-center gap-2">
        <label
          className={cn(
            "flex min-w-0 flex-1 items-center gap-2 py-0.5 text-[length:var(--fs-base)]",
            naoAgrupa && !marcado
              ? "cursor-not-allowed text-[var(--text-muted)]"
              : "cursor-pointer text-[var(--text-primary)]",
          )}
        >
          <input
            type="checkbox"
            className={CAIXA}
            checked={marcado}
            disabled={naoAgrupa && !marcado}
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
          <FiltroDaDimensao dimensao={d} acessos={opcoes.acessos} pedido={pedido} onMudar={onMudar} />
        )}
      </div>

      {naoAgrupa && (
        <p className="pl-6 text-[length:var(--fs-apoio)] leading-snug text-[var(--text-muted)]">
          Não agrupa na comparação de períodos: quase nada se repete nos dois.
        </p>
      )}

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

      {/* O Exclusivo da 9815: modo do filtro do fornecedor principal, só com ele marcado. Ligado, a
          lista é o filtro: o campo ao lado trava, e o que estava digitado volta ao desligar. */}
      {d.chave === "fornecprinc" && marcado && (
        <div className="flex flex-col gap-1 pl-6">
          <Marca
            rotulo="Exclusivo"
            marcado={pedido.fornecedorExclusivo}
            title="Usa a lista de fornecedores exclusivos como filtro do fornecedor principal."
            onMudar={(m) => onMudar({ ...pedido, fornecedorExclusivo: m })}
          />
          {pedido.fornecedorExclusivo && (
            <p className="text-[length:var(--fs-apoio)] leading-snug text-[var(--text-muted)]">
              O filtro é a lista de fornecedores exclusivos das filiais escolhidas.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** O que aparece como placeholder de cada tipo de filtro. Pedido e NF são um número só (`=` na 9815). */
function exemploDoFiltro(d: DimensaoRentabilidade): string {
  if (d.filtro === "decimal") return "12,5; 7";
  if (d.chave === "pedido" || d.chave === "nf") return "um número";
  return "197, 198";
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

  const peloExclusivo = d.chave === "fornecprinc" && pedido.fornecedorExclusivo;

  return (
    <div className="filtro-da-dimensao flex items-center gap-1">
      <input
        type="text"
        // `numeric` só onde é um número só: nos outros o teclado numérico do celular não tem a
        // vírgula de "197, 198" nem o ponto e vírgula de "12,5; 7".
        inputMode={d.chave === "pedido" || d.chave === "nf" ? "numeric" : undefined}
        value={peloExclusivo ? "" : valor}
        disabled={peloExclusivo}
        placeholder={peloExclusivo ? "lista de exclusivos" : exemploDoFiltro(d)}
        aria-label={`Filtro de ${d.rotulo}${peloExclusivo ? " (travado: o filtro é a lista de exclusivos)" : ""}`}
        title={
          peloExclusivo
            ? "Com o Exclusivo ligado, o filtro é a lista de fornecedores exclusivos."
            : d.filtro === "decimal"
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
        <LupaDaDimensao
          chave={d.chave}
          rotulo={d.rotulo}
          desabilitada={peloExclusivo}
          onEscolher={(codigo) => mudar(acrescentarCodigo(valor, codigo))}
        />
      )}
    </div>
  );
}

// ── Opções ───────────────────────────────────────────────────────────────────────────────

/**
 * Uma linha por opção: o rótulo à esquerda, os controles à direita (em tela estreita, o rótulo
 * em cima). O tipo de análise vem primeiro, porque é o que o campo do cabeçalho mostra.
 */
export function ModalOpcoes({ aberto, opcoes, rascunho, onMudar, onCancelar, onAplicar, devolverFocoA }: PropsDoModal) {
  const id = useId();
  const refTipo = useRef<HTMLSelectElement>(null);
  const { acessos } = opcoes;
  const p = rascunho;
  const emVenda = p.tipoAnalise === "venda";

  return (
    <ModalDeEdicao
      aberto={aberto}
      titulo="Opções"
      largura="44rem"
      focoInicial={refTipo}
      devolverFocoA={devolverFocoA}
      onCancelar={onCancelar}
      onAplicar={onAplicar}
    >
      <div className="linhas-de-opcoes">
        <label htmlFor={`${id}-tipo`} className={ROTULO}>
          Tipo de análise
        </label>
        <Lista ref={refTipo} id={`${id}-tipo`} value={p.tipoAnalise} onChange={(v) => onMudar(mudarTipoAnalise(p, v))}>
          {TIPOS_DE_ANALISE.map((t) => (
            <option key={t.valor} value={t.valor}>
              {t.rotulo}
            </option>
          ))}
        </Lista>

        <span id={`${id}-situacao`} className={ROTULO}>
          Situação da venda <Todos marcados={emVenda ? p.situacaoVenda.length : 0} total={2} />
        </span>
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1" role="group" aria-labelledby={`${id}-situacao`}>
            <Marca
              rotulo="Faturado"
              marcado={emVenda && p.situacaoVenda.includes("faturado")}
              desabilitado={!emVenda}
              onMudar={(m) => onMudar({ ...p, situacaoVenda: alternar(p.situacaoVenda, "faturado", m) })}
            />
            <Marca
              rotulo="Não faturado"
              marcado={emVenda && p.situacaoVenda.includes("nao-faturado")}
              desabilitado={!emVenda}
              onMudar={(m) => onMudar({ ...p, situacaoVenda: alternar(p.situacaoVenda, "nao-faturado", m) })}
            />
          </div>
          {/* A razão à vista, não só no `title` (que não aparece no toque nem no teclado). */}
          {!emVenda && (
            <p className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
              Só vale com o tipo de análise Venda, como na 9815.
            </p>
          )}
        </div>

        <label htmlFor={`${id}-cli`} className={ROTULO}>
          Cliente especial
        </label>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Lista id={`${id}-cli`} value={p.clienteEspecial} onChange={(v) => onMudar({ ...p, clienteEspecial: v })}>
            <option value="nao">Não</option>
            <option value="sim">Sim</option>
            <option value="apenas">Apenas</option>
          </Lista>
          {/* FCont: só com o acesso 15 (custo). Sem ele a opção não aparece. */}
          {acessos.veCusto && <Marca rotulo="FCont" marcado={p.fCont} onMudar={(m) => onMudar({ ...p, fCont: m })} />}
        </div>

        <label htmlFor={`${id}-dev`} className={ROTULO}>
          Deduzir devolução
        </label>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Lista
            id={`${id}-dev`}
            value={p.deduzirDevolucao ? "sim" : "nao"}
            onChange={(v) => onMudar({ ...p, deduzirDevolucao: v === "sim" })}
          >
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </Lista>
          {/* CKT: só com o acesso 48. */}
          {acessos.veCkt && <Marca rotulo="CKT" marcado={p.ckt} onMudar={(m) => onMudar({ ...p, ckt: m })} />}
        </div>

        <span id={`${id}-tipocli`} className={ROTULO}>
          Tipo cliente <Todos marcados={p.tiposCliente.length} total={2} />
        </span>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1" role="group" aria-labelledby={`${id}-tipocli`}>
          <Marca
            rotulo="CPF"
            marcado={p.tiposCliente.includes("F")}
            onMudar={(m) => onMudar({ ...p, tiposCliente: alternar(p.tiposCliente, "F", m) })}
          />
          <Marca
            rotulo="CNPJ"
            marcado={p.tiposCliente.includes("J")}
            onMudar={(m) => onMudar({ ...p, tiposCliente: alternar(p.tiposCliente, "J", m) })}
          />
        </div>

        <span id={`${id}-tiposvenda`} className={ROTULO}>
          Tipos de venda{" "}
          <span className="normal-case tracking-normal">
            ({p.tiposVenda.length === 0 ? "todos" : [...p.tiposVenda].sort((a, b) => a - b).join(", ")})
          </span>
        </span>
        <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby={`${id}-tiposvenda`}>
          {opcoes.tiposVenda.map((t) => {
            const marcado = p.tiposVenda.includes(t.codigo);
            return (
              <button
                key={t.codigo}
                type="button"
                aria-pressed={marcado}
                title={t.rotulo}
                onClick={() => onMudar({ ...p, tiposVenda: alternar(p.tiposVenda, t.codigo, !marcado) })}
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

        <label htmlFor={`${id}-graf`} className={ROTULO}>
          Colunas no gráfico
        </label>
        <div className="campo-limite">
          <CampoLimite
            id={`${id}-graf`}
            valor={p.limiteGrafico}
            padrao={opcoes.padroes.limiteGrafico}
            onMudar={(limiteGrafico) => onMudar({ ...p, limiteGrafico })}
          />
        </div>
      </div>
    </ModalDeEdicao>
  );
}

/**
 * Um `<select>` com a seta desenhada (a mesma do seletor de filiais e do Tipo de análise da
 * DRE), na largura de `.campo-de-opcao`.
 */
function Lista({
  id,
  value,
  onChange,
  ref,
  children,
}: {
  id: string;
  value: string;
  onChange: (valor: string) => void;
  ref?: React.Ref<HTMLSelectElement>;
  children: React.ReactNode;
}) {
  return (
    <div className="campo-de-opcao relative">
      <select ref={ref} id={id} className={cn(CAMPO, "appearance-none pr-9")} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <Seta className="pointer-events-none absolute top-1/2 right-[13px] -translate-y-1/2" />
    </div>
  );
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
        "flex min-h-6 items-center gap-2 text-[length:var(--fs-base)] whitespace-nowrap",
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
