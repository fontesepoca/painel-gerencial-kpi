"use client";

import { memo, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { formatar } from "@/lib/rentabilidade/formato";
import { abreviar, barras, escalaDoEixo, type Barra } from "@/lib/rentabilidade/grafico";
import { nomeCurtoDoPeriodo } from "@/lib/rentabilidade/resumo";
import type { ColunaRentabilidade, ResultadoRentabilidade } from "@/types/rentabilidade";

/**
 * O gráfico de colunas da receita líquida (ESPECIFICACAO §6.4): um painel recolhível abaixo da
 * grade, com as N primeiras das linhas em exibição pela RL decrescente. O N é o "Colunas no gráfico" de agora, e não o do
 * pedido que produziu o resultado: mudá-lo redesenha, sem apurar de novo. Com dois ou mais
 * agrupamentos o painel não existe, como na 9815.
 *
 * **Abre recolhido**, no padrão da DRE: a grade é o principal e fica com a altura toda; quem quer
 * o gráfico gasta um clique. Aberto, continua aberto nas apurações seguintes. Aberto, o painel pede
 * um terço da janela e **encolhe** quando falta altura: a grade tem um piso (`globals.css`, pelo
 * `data-aberto`), e é o desenho das colunas que diminui.
 *
 * **SVG escrito no projeto, sem biblioteca e sem medir nada:** as posições são em porcentagem,
 * então a largura segue a caixa sozinha (janela, leitura ampliada). Os textos (eixo e rótulos)
 * são HTML, que quebra linha e segue os tokens de fonte; o SVG fica com a grade, as colunas e o
 * `<title>` de cada uma, com o valor completo.
 *
 * Uma série só, então sem legenda (o título a nomeia). **RL negativa** (o "só devolução") desce
 * a partir do zero, na cor negativa: o sinal se lê pela direção, e não só pela cor.
 *
 * **Na comparação de períodos** são duas colunas por item, lado a lado e na mesma escala: o período
 * principal na cor de sempre e o comparado num tom apagado (`--serie-comparada`), com legenda.
 *
 * `memo`: a página se redesenha a cada segundo da apuração, e o estado de aberto/recolhido mora
 * aqui — abrir o gráfico não redesenha a grade.
 */
export const GraficoDeColunas = memo(function GraficoDeColunas({
  resultado,
  emExibicao,
  limite,
  carregando,
}: {
  resultado: ResultadoRentabilidade;
  /** As posições das linhas à vista na grade (`linhasEmExibicao`). */
  emExibicao: Uint32Array;
  limite: number;
  /** As linhas ainda estão chegando: o painel fica recolhido até o fim, e volta como a pessoa o deixou. */
  carregando: boolean;
}) {
  const [abertoPelaPessoa, setAberto] = useState(false);
  const aberto = abertoPelaPessoa && !carregando;
  const idCorpo = useId();

  // Abrir e recolher o painel não percorre as linhas de novo.
  const lista = useMemo(() => barras(resultado, limite, emExibicao), [resultado, limite, emExibicao]);
  const colunaDaRl = resultado.colunas.find((c) => c.chave === "RECEITA_LIQUIDA");
  if (lista === null) return null;

  // A coluna que dá o rótulo: a descrição da dimensão, ou a única (como em `barras`).
  const textos = resultado.colunas.filter((c) => c.tipo === "texto");
  const dimensao = (textos[1] ?? textos[0])?.rotulo;
  const total = emExibicao.length;
  const porExtenso = total.toLocaleString("pt-BR");
  const quantas =
    carregando || lista.length === 0
      ? ""
      : lista.length < total
        ? `${lista.length} primeiras de ${porExtenso}`
        : `${porExtenso} ${total === 1 ? "linha" : "linhas"}`;

  return (
    <div
      data-aberto={aberto || undefined}
      className={cn(
        "painel-do-grafico flex shrink-0 flex-col border-t border-[var(--border)]",
        // No celular a grade já tem a altura mínima dela e a página rola: o painel não encolhe.
        aberto && lista.length > 0 && "basis-[clamp(12rem,34vh,19rem)] md:shrink",
        // A legenda da comparação ocupa uma linha: o piso sobe com ela.
        aberto && lista.length > 0 && (resultado.comparacao ? "md:min-h-[11.5rem]" : "md:min-h-[9.5rem]"),
      )}
    >
      <button
        type="button"
        aria-expanded={aberto}
        aria-controls={idCorpo}
        onClick={carregando ? undefined : () => setAberto(!aberto)}
        aria-disabled={carregando}
        title={carregando ? "O gráfico aparece quando a carga terminar." : undefined}
        className={cn(
          "flex w-full shrink-0 flex-wrap items-baseline gap-x-2 px-4 py-2 text-left text-[length:var(--fs-apoio)] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--primary)]",
          carregando ? "cursor-not-allowed text-[var(--text-muted)]" : "cursor-pointer hover:bg-[var(--surface-2)]",
        )}
      >
        <span aria-hidden className="text-[var(--text-muted)]">
          {aberto ? "▼" : "▶"}
        </span>
        <span className={cn("font-medium", !carregando && "text-[var(--text-primary)]")}>Gráfico da receita líquida</span>
        {quantas && (
          <span className="tabular text-[var(--text-muted)]">
            {quantas}
            {dimensao && ` · por ${dimensao}`}
          </span>
        )}
      </button>
      <div id={idCorpo} className={aberto ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
        {aberto &&
          (lista.length === 0 || !colunaDaRl ? (
            <p className="px-4 pb-3 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
              {total === 0
                ? "Nenhuma linha para desenhar."
                : "Nada para desenhar: confira “Colunas no gráfico”, em Opções."}
            </p>
          ) : (
            <Colunas resultado={resultado} lista={lista} coluna={colunaDaRl} />
          ))}
      </div>
    </div>
  );
});

/** A largura da coluna desenhada e a mínima de cada posição (cabe um rótulo em duas linhas). */
const LARGURA_DA_BARRA = 28;
/** Na comparação, a de cada uma das duas, com um vão entre elas. */
const LARGURA_DA_DUPLA = 20;
const VAO_DA_DUPLA = 2;
const LARGURA_MINIMA_EM = 8;
/** A faixa dos rótulos, igual no eixo e no desenho para os dois terminarem na mesma altura. */
const FAIXA_DOS_ROTULOS = "h-[3.25em] shrink-0";

function Colunas({
  resultado,
  lista,
  coluna,
}: {
  resultado: ResultadoRentabilidade;
  lista: Barra[];
  coluna: ColunaRentabilidade;
}) {
  // Resultado novo: a rolagem lateral volta ao começo (o contêiner é o mesmo entre apurações).
  const rolagem = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (rolagem.current) rolagem.current.scrollLeft = 0;
  }, [resultado]);
  const { inicio, fim, comparacao } = resultado.filtroAplicado;
  const nomes = comparacao && lista.some((b) => b.comparado !== undefined)
    ? {
        principal: nomeCurtoDoPeriodo(inicio ?? "", fim ?? ""),
        comparado: nomeCurtoDoPeriodo(comparacao.inicio ?? "", comparacao.fim ?? ""),
      }
    : null;
  const { min, max, marcas } = escalaDoEixo(lista.flatMap((b) => [b.valor, b.comparado ?? 0]));
  /** A posição vertical do valor, em % a partir do topo. */
  const y = (v: number) => ((max - v) / (max - min)) * 100;
  const fatia = 100 / lista.length;
  const larguraDoEixo = Math.max(...marcas.map((m) => abreviar(m).length));

  return (
    <div className="flex min-h-0 flex-1 flex-col px-4 pb-1 text-[length:var(--fs-rotulo)]">
      {nomes && (
        <ul className="flex shrink-0 flex-wrap gap-x-4 gap-y-1 text-[var(--text-secondary)]">
          <Legenda cor="var(--primary)" nome={nomes.principal} />
          <Legenda cor="var(--serie-comparada)" nome={nomes.comparado} />
        </ul>
      )}
      {/* A rolagem lateral (muitas colunas) leva o eixo junto, preso à esquerda: os dois têm a
          mesma altura mesmo quando a barra de rolagem come um pedaço dela. */}
      <div ref={rolagem} className="flex min-h-0 flex-1 overflow-x-auto overflow-y-hidden pt-2">
        <div aria-hidden className="sticky left-0 z-10 flex shrink-0 flex-col bg-[var(--surface-1)] pr-2">
          <div className="tabular relative min-h-0 flex-1 text-[var(--text-muted)]" style={{ width: `${larguraDoEixo}ch` }}>
            {marcas.map((m) => (
              <span key={m} className="absolute right-0 -translate-y-1/2 leading-none whitespace-nowrap" style={{ top: `${y(m)}%` }}>
                {abreviar(m)}
              </span>
            ))}
          </div>
          <div className={FAIXA_DOS_ROTULOS} />
        </div>

        <div className="flex flex-1 flex-col" style={{ minWidth: `${lista.length * LARGURA_MINIMA_EM}em` }}>
          <div className="relative min-h-0 flex-1">
            <svg
              role="img"
              aria-label={
                nomes
                  ? `Colunas da receita líquida em ${nomes.principal} e em ${nomes.comparado}, da maior para a menor em ${nomes.principal}. Os valores estão na grade acima.`
                  : "Colunas da receita líquida, da maior para a menor. Os valores estão na grade acima."
              }
              width="100%"
              height="100%"
              className="absolute inset-0 block overflow-visible"
            >
              {marcas.map((m) => (
                <line key={m} x1="0" x2="100%" y1={`${y(m)}%`} y2={`${y(m)}%`} stroke="var(--border)" strokeWidth={1} />
              ))}
              {lista.map((b, i) => (
                <g key={i} className="[&:hover>.barra]:opacity-75">
                  <title>
                    {nomes
                      ? `${b.rotulo}\n${nomes.principal}: ${formatar(b.valor, coluna)}\n${nomes.comparado}: ${formatar(b.comparado ?? 0, coluna)}`
                      : `${b.rotulo}: ${formatar(b.valor, coluna)}`}
                  </title>
                  {/* O alvo do ponteiro é a posição inteira, e não só a coluna: uma barra de
                      valor pequeno quase não tem altura. */}
                  <rect x={`${i * fatia}%`} y="0" width={`${fatia}%`} height="100%" fill="transparent" />
                  <rect
                    className="barra"
                    x={`${(i + 0.5) * fatia}%`}
                    y={`${y(Math.max(b.valor, 0))}%`}
                    width={nomes ? LARGURA_DA_DUPLA : LARGURA_DA_BARRA}
                    height={`${Math.abs(y(b.valor) - y(0))}%`}
                    transform={`translate(${nomes ? -LARGURA_DA_DUPLA - VAO_DA_DUPLA / 2 : -LARGURA_DA_BARRA / 2} 0)`}
                    rx={2}
                    fill={b.valor < 0 ? "var(--negative)" : "var(--primary)"}
                  />
                  {b.comparado !== undefined && (
                    <rect
                      className="barra"
                      x={`${(i + 0.5) * fatia}%`}
                      y={`${y(Math.max(b.comparado, 0))}%`}
                      width={LARGURA_DA_DUPLA}
                      height={`${Math.abs(y(b.comparado) - y(0))}%`}
                      transform={`translate(${VAO_DA_DUPLA / 2} 0)`}
                      rx={2}
                      fill="var(--serie-comparada)"
                    />
                  )}
                </g>
              ))}
              {/* A linha do zero por cima das colunas: é dela que todas partem. */}
              <line x1="0" x2="100%" y1={`${y(0)}%`} y2={`${y(0)}%`} stroke="var(--divisor-bloco)" strokeWidth={1} />
            </svg>
          </div>
          <ol
            aria-hidden
            className={cn("grid content-start pt-1.5 leading-tight text-[var(--text-secondary)]", FAIXA_DOS_ROTULOS)}
            style={{ gridTemplateColumns: `repeat(${lista.length}, minmax(0, 1fr))` }}
          >
            {lista.map((b, i) => (
              <li key={i} className="px-1 text-center">
                <span className="line-clamp-2 break-words" title={b.rotulo}>
                  {b.rotulo}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

function Legenda({ cor, nome }: { cor: string; nome: string }) {
  return (
    <li className="tabular flex items-center gap-1.5">
      <span aria-hidden className="size-[0.8em] shrink-0 rounded-[2px]" style={{ background: cor }} />
      {nome}
    </li>
  );
}
