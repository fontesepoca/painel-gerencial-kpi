"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { SEM_VARIACAO, colunaDeCodigos, formatar, larguraEmCaracteres } from "@/lib/rentabilidade/formato";
import {
  alturaDaLinha,
  colunasPresas,
  escalaDaCaixa,
  faixaDesenhada,
  passoDasLinhas,
  rolagemPara,
  type Faixa,
} from "@/lib/rentabilidade/janela";
import type { Linhas } from "@/lib/rentabilidade/linhas";
import { proximaOrdem, resolverOrdem, type Direcao, type Ordem } from "@/lib/rentabilidade/ordenacao";
import type { ColunaDaTabela, TabelaDaGrade } from "@/lib/rentabilidade/tabelaDaGrade";
import type { ColunaRentabilidade } from "@/types/rentabilidade";

/**
 * A grade da Rentabilidade (ESPECIFICACAO §6.3), no desenho da tabela da DRE (`TabelaDre`): as
 * mesmas células, a mesma densidade, o cabeçalho em caixa alta, a zebra e o realce da linha sob o
 * ponteiro, os números em `tabular-nums`. A rolagem é a `.tabela-rolagem` da DRE.
 *
 * **Desenha só as linhas visíveis**, sem biblioteca: o R58 tem 7.289 linhas, e todas no DOM são
 * mais de 200 mil células. Com as linhas de altura fixa, o corpo é um espaçador em cima, as linhas
 * da `faixaDesenhada()` e um espaçador embaixo: a tabela tem a altura de todas as linhas, a barra de
 * rolagem é a de verdade, e só ~50 `<tr>` existem. Acima de umas 566 mil linhas (380 mil na leitura
 * ampliada) a altura para de crescer, e a rolagem passa a ser proporcional.
 *
 * Espaçadores, e não `transform` nas linhas: numa `<table>`, a linha deslocada continua ocupando o
 * lugar antigo no fluxo, e o cabeçalho, o rodapé e as colunas presas (todos `sticky`) precisam da
 * tabela inteira no fluxo para grudar.
 *
 * **A largura de cada coluna vem de TODAS as linhas**, não das desenhadas — senão a coluna mudaria
 * a cada rolagem. Uma medida invisível no rodapé (`.medida-da-coluna`) segura a largura do texto
 * mais comprido da coluna (`larguraEmCaracteres`), nas linhas e no rodapé: é o que faz caber o
 * 15.113.796,59 do R58, que a 9815 corta. O rótulo e o rodapé estão sempre desenhados, então o
 * navegador os mede sozinho.
 *
 * - **Cabeçalho e rodapé** fixos (`sticky`); o Rank e as colunas de agrupamento presas na rolagem
 *   lateral até a metade da largura (`colunasPresas`).
 * - **Ordem:** a da 9815 (RL decrescente) ao abrir; o clique no cabeçalho alterna a direção. O
 *   Rank é a posição na ordem atual. A escolha e as linhas em exibição moram em quem usa a grade
 *   (`ordem` / `emExibicao`), porque o gráfico e a planilha usam as mesmas.
 * - **Na comparação de períodos** (`tabelaDaGrade`) o cabeçalho tem dois andares: a métrica em cima,
 *   os dois períodos e a variação embaixo. O resto é igual: para o corpo, são só mais colunas.
 * - **Enquanto as linhas chegam** (`carregando`) ela mostra só as primeiras, sem total e sem ordenar: os dois
 *   dependem de todas. No fim a rolagem fica onde estava.
 */

const CELULA = "px-[var(--celula-x)] py-[var(--celula-y)] whitespace-nowrap";
/** O cabeçalho da DRE (`Th` da `TabelaDre`), sem a cor: ela muda com a coluna ordenada. */
const CABECALHO =
  "px-[var(--celula-x)] py-[var(--celula-y)] text-[length:var(--fs-rotulo)] font-medium tracking-[0.14em] uppercase whitespace-nowrap";
/** Linhas além das visíveis, de cada lado. */
const FOLGA = 10;
/** A altura da linha até a primeira ser medida — antes da pintura, então nunca aparece. */
const ALTURA_INICIAL = 26;
/**
 * A largura média de uma letra dos nomes, em `em`. Os nomes do Winthor são em caixa alta, e numa
 * fonte proporcional "W" e "I" não medem o mesmo: a média põe a coluna perto do nome mais
 * comprido, e o que passar sai com reticências e o nome inteiro no `title`.
 */
const EM_POR_LETRA = 0.62;

/** Como a coluna se desenha: número (à direita, com casas), código (à direita) ou nome. */
type Forma = "numero" | "codigo" | "nome";

interface ColunaDaGrade {
  coluna: ColunaDaTabela;
  indice: number;
  forma: Forma;
  /** A largura do texto mais comprido da coluna, em CSS (`13ch` nos números, `em` nos nomes). */
  largura: string;
  /** A divisória à esquerda: a forte abre o grupo da métrica, a fina separa as outras. */
  divisoria: "col-bloco" | "col-interna" | undefined;
}

/** A coluna presa: a classe e o `left` medido. A última leva a divisória da direita. */
interface Presa {
  left: number;
  ultima: boolean;
}

/**
 * `memo`: a página se redesenha a cada segundo da apuração (o relógio do aviso), e o resultado
 * na tela é o mesmo objeto — a grade não tem por que se desenhar de novo.
 */
export const GradeVirtual = memo(function GradeVirtual({
  tabela,
  emExibicao,
  ordem,
  aoMudarOrdem,
  carregando,
}: {
  tabela: TabelaDaGrade;
  /** As posições das linhas, na ordem em que aparecem (`linhasEmExibicao`). */
  emExibicao: Uint32Array;
  /** A ordem escolhida pelo clique; `null` = a padrão (RL decrescente). */
  ordem: Ordem | null;
  aoMudarOrdem: (ordem: Ordem) => void;
  /** As linhas ainda estão chegando, e estas são as primeiras. */
  carregando: boolean;
}) {
  const { origem, colunas, linhas, rodape, grupos } = tabela;
  const total = emExibicao.length;
  const andares = grupos === null ? 1 : 2;

  const rolagem = useRef<HTMLDivElement>(null);
  const cabecalho = useRef<HTMLTableRowElement>(null);
  const corpo = useRef<HTMLTableSectionElement>(null);
  const rodapeFixo = useRef<HTMLTableSectionElement>(null);

  const efetiva = resolverOrdem(ordem, colunas);
  const indiceDaOrdem = efetiva?.indice ?? -1;
  const direcao: Direcao = efetiva?.direcao ?? "desc";

  const grade = useMemo<ColunaDaGrade[]>(
    () =>
      colunas.map((coluna, indice) => {
        const caracteres = larguraEmCaracteres(linhas, indice, coluna, rodape[indice] ?? null);
        const forma: Forma = coluna.tipo !== "texto" ? "numero" : colunaDeCodigos(linhas, indice) ? "codigo" : "nome";
        return {
          coluna,
          indice,
          forma,
          largura: forma === "nome" ? `${(caracteres * EM_POR_LETRA).toFixed(2)}em` : `${caracteres}ch`,
          divisoria: forma !== "numero" ? undefined : coluna.abreGrupo ? "col-bloco" : "col-interna",
        };
      }),
    [colunas, linhas, rodape],
  );
  /** O Rank e as colunas de agrupamento (as de texto, que a API manda primeiro) podem ficar presas. */
  const candidatas = 1 + grade.filter((c) => c.coluna.tipo === "texto").length;
  const larguraDoRank = `${Math.max(1, String(total).length)}ch`;

  const [faixa, setFaixa] = useState<Faixa>(() => faixaDesenhada(0, 0, 0, ALTURA_INICIAL, total, FOLGA));
  /** A altura da linha em uso (`null` até a primeira medida). Muda só pela regra `alturaDaLinha`. */
  const alturaEmUso = useRef<number | null>(null);
  const [lefts, setLefts] = useState<number[]>([]);

  /** O cabeçalho (os dois andares) e o total, que ficam por cima do corpo. */
  const alturaFixa = () => (cabecalho.current?.parentElement?.offsetHeight ?? 0) + (rodapeFixo.current?.offsetHeight ?? 0);

  /**
   * Lê do DOM o que a aritmética precisa — a altura de uma linha, a área visível, a largura das
   * colunas candidatas a presas — e acerta o estado. Chamada na rolagem, depois de cada desenho e
   * quando a caixa ou o cabeçalho mudam de tamanho (janela redimensionada, leitura ampliada).
   * Cada `set` só muda o estado se o valor mudou: medir de novo sem mudança não redesenha.
   *
   * **A janela sai da altura EM USO, e não do passo medido agora.** O passo vem das linhas
   * desenhadas, que vêm da janela: usar a medida crua fechava um ciclo que derrubou a tela do
   * Gabriel em escala 125% (ver `alturaDaLinha`). Com a altura estável, a janela é função só do
   * `scrollTop`, e a segunda chamada (a do efeito, depois do desenho) não muda nada.
   */
  const medir = useCallback(() => {
    const caixa = rolagem.current;
    if (!caixa) return;
    // O passo médio das linhas desenhadas (`passoDasLinhas`), por `offsetTop` e não pelo
    // retângulo: tem de estar na unidade do `scrollTop` e dos espaçadores (px de layout). Sob
    // `zoom` CSS, o retângulo vem multiplicado pelo zoom (43,3 px a 110%, contra 39,4 de layout),
    // e a grade não alcançava o fim da lista.
    const desenhadas = Array.from(corpo.current?.querySelectorAll<HTMLTableRowElement>("tr[data-posicao]") ?? []);
    const passo = passoDasLinhas(
      desenhadas.map((tr) => tr.offsetTop),
      desenhadas[0]?.offsetHeight ?? 0,
    );
    const altura = alturaDaLinha(alturaEmUso.current, passo);
    alturaEmUso.current = altura;

    // As larguras precisam da fração (um `left` arredondado abre fresta entre as presas), então
    // vêm do retângulo — convertidas para px de layout pela escala da própria caixa (1 sem `zoom`).
    const escala = escalaDaCaixa(caixa.getBoundingClientRect().width, caixa.offsetWidth);
    const larguras = cabecalho.current
      ? Array.from(cabecalho.current.cells)
          .slice(0, candidatas)
          .map((th) => th.getBoundingClientRect().width / escala)
      : [];
    const presas = colunasPresas(larguras, candidatas, caixa.clientWidth / 2);
    const nova = faixaDesenhada(caixa.scrollTop, caixa.clientHeight, alturaFixa(), altura ?? ALTURA_INICIAL, total, FOLGA);

    setFaixa((f) => (f.inicio === nova.inicio && f.fim === nova.fim && f.acima === nova.acima && f.abaixo === nova.abaixo ? f : nova));
    setLefts((l) => (l.length === presas.length && l.every((x, i) => Math.abs(x - (presas[i] ?? 0)) < 0.01) ? l : presas));
  }, [candidatas, total]);

  // Resultado novo: volta ao topo e à esquerda. Antes da medida abaixo, que lê a posição. Marcar uma
  // coluna faz outra tabela do MESMO resultado, e a rolagem fica onde estava.
  useLayoutEffect(() => {
    const caixa = rolagem.current;
    if (!caixa) return;
    caixa.scrollTop = 0;
    caixa.scrollLeft = 0;
  }, [origem]);

  // As outras linhas chegaram: a que estava no alto continua no alto. A prévia rola px a px; o resultado inteiro, talvez não.
  useLayoutEffect(() => {
    const caixa = rolagem.current;
    if (!caixa || caixa.scrollTop === 0) return;
    caixa.scrollTop = rolagemPara(caixa.scrollTop, caixa.clientHeight, alturaFixa(), alturaEmUso.current ?? ALTURA_INICIAL, total);
  }, [total]);

  // Depois de cada desenho, antes da pintura: a linha medida e as colunas presas nunca aparecem
  // erradas, nem no primeiro quadro.
  useLayoutEffect(() => {
    medir();
  });

  // A caixa muda de tamanho com a janela; o cabeçalho, com a leitura ampliada (a fonte cresce e a
  // linha fica mais alta, sem nenhum desenho do React) e com a troca da fonte de reserva pela Geist.
  // Aqui a altura em uso é DESCARTADA antes de medir: a histerese de `alturaDaLinha` seguraria
  // para sempre uma primeira medida errada por menos de 1 px (tirada com a fonte de reserva, por
  // exemplo). O observador só dispara em mudança real de tamanho, nunca na rolagem — fica fora do
  // laço medir → janela → desenho, que a histerese protege.
  useEffect(() => {
    const observador = new ResizeObserver(() => {
      alturaEmUso.current = null;
      medir();
    });
    if (rolagem.current) observador.observe(rolagem.current);
    if (cabecalho.current) observador.observe(cabecalho.current);
    return () => observador.disconnect();
  }, [medir]);

  const aoOrdenar = (coluna: ColunaRentabilidade) => {
    const atual = efetiva ? { chave: colunas[efetiva.indice]?.chave ?? "", direcao: efetiva.direcao } : null;
    aoMudarOrdem(proximaOrdem(atual, coluna));
    // A ordem nova se lê do começo: quem ordena por Lucro Bruto procura o maior.
    if (rolagem.current) rolagem.current.scrollTop = 0;
  };

  // Memorizadas: vão como props a cada `LinhaDaGrade`, e um objeto novo a cada desenho faria o
  // `memo` dela falhar — na rolagem, todas as linhas da janela se desenhariam de novo, e não só
  // as que entram. Mudam só quando as presas mudam (largura da janela, leitura ampliada).
  const presaDoRank = useMemo(() => presaDe(lefts, 0), [lefts]);
  const presasDaGrade = useMemo(
    () => grade.map((c, j) => (c.coluna.tipo === "texto" && j + 1 < candidatas ? presaDe(lefts, j + 1) : null)),
    [grade, candidatas, lefts],
  );

  const inicio = Math.min(faixa.inicio, total);
  const fim = Math.min(Math.max(faixa.fim, inicio), total);
  const visiveis = Array.from(emExibicao.subarray(inicio, fim));
  const totalDeColunas = grade.length + 1;

  /** O título de uma coluna, que a ordena. Embaixo de um grupo, o nome é o curto. */
  const titulo = (c: ColunaDaGrade, p: Presa | null, rowSpan?: number) => {
    const ativa = c.indice === indiceDaOrdem;
    const { coluna } = c;
    const dica = carregando
      ? "Espere a carga terminar para ordenar."
      : ativa
        ? `Ordenado por ${coluna.rotulo}, ${direcao === "asc" ? "do menor para o maior" : "do maior para o menor"}. Clique para inverter.`
        : `Ordenar por ${coluna.rotulo}`;
    return (
      <th
        key={coluna.chave}
        scope="col"
        rowSpan={rowSpan}
        aria-sort={ativa ? (direcao === "asc" ? "ascending" : "descending") : undefined}
        className={cn(
          CABECALHO,
          // Títulos centralizados, como na DRE; só os nomes à esquerda (a Descrição de lá).
          c.forma === "nome" ? "text-left" : "text-center",
          ativa ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]",
          c.divisoria,
          classeDaPresa(p),
        )}
        style={estiloDaPresa(p)}
      >
        <button
          type="button"
          onClick={carregando ? undefined : () => aoOrdenar(coluna)}
          aria-disabled={carregando}
          title={coluna.dica ? `${coluna.dica}\n${dica}` : dica}
          className={cn(
            "inline-flex w-full items-center gap-1 rounded-[var(--radius-sm)] uppercase transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]",
            carregando ? "cursor-not-allowed" : "cursor-pointer hover:text-[var(--primary)]",
            c.forma === "nome" ? "justify-start" : "justify-center",
          )}
        >
          {coluna.curto ?? coluna.rotulo}
          {/* A seta só na coluna ordenada, mas o lugar dela em todas: ordenar não
              alarga a coluna e não empurra as outras. */}
          <span aria-hidden className={cn("text-[0.85em] leading-none", !ativa && "invisible")}>
            {direcao === "asc" ? "▲" : "▼"}
          </span>
        </button>
      </th>
    );
  };

  return (
    <div
      ref={rolagem}
      onScroll={medir}
      // Focável: quem usa o teclado rola a grade com as setas.
      tabIndex={0}
      role="region"
      aria-label="Grade da rentabilidade"
      className="tabela-rolagem grade-virtual focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--primary)]"
    >
      <table aria-rowcount={carregando ? -1 : total + andares + 1} className="w-full border-collapse text-[length:var(--fs-base)]">
        <thead>
          <tr ref={cabecalho} aria-rowindex={1}>
            {/* Com dois andares, o Rank e os agrupamentos ocupam os dois; é esta linha que `medir` lê
                para prendê-los. */}
            <th
              scope="col"
              rowSpan={grupos ? 2 : undefined}
              className={cn(CABECALHO, "text-center text-[var(--text-muted)]", classeDaPresa(presaDoRank))}
              style={estiloDaPresa(presaDoRank)}
              title="A posição na ordem atual da grade"
            >
              Rank
            </th>
            {grade.map((c, j) =>
              grupos === null
                ? titulo(c, presasDaGrade[j] ?? null)
                : c.coluna.tipo === "texto" && titulo(c, presasDaGrade[j] ?? null, 2),
            )}
            {grupos?.map((g) => (
              <th
                key={g.chave}
                scope="colgroup"
                colSpan={g.colunas}
                title={g.dica}
                className={cn(CABECALHO, "col-bloco text-center text-[var(--text-secondary)]")}
              >
                {g.rotulo}
              </th>
            ))}
          </tr>
          {grupos && (
            <tr aria-rowindex={2}>{grade.map((c) => c.coluna.tipo !== "texto" && titulo(c, null))}</tr>
          )}
        </thead>

        <tbody ref={corpo}>
          {inicio > 0 && <Espacador altura={faixa.acima} colunas={totalDeColunas} />}
          {visiveis.map((linha, k) => (
            <LinhaDaGrade
              key={inicio + k}
              posicao={inicio + k}
              indiceAria={inicio + k + andares + 1}
              linhas={linhas}
              linha={linha}
              grade={grade}
              presaDoRank={presaDoRank}
              presas={presasDaGrade}
            />
          ))}
          {fim < total && <Espacador altura={faixa.abaixo} colunas={totalDeColunas} />}
          {carregando && (
            <tr>
              <td colSpan={totalDeColunas} className="px-[var(--celula-x)] py-3 text-[length:var(--fs-base)] text-[var(--text-secondary)]">
                <span className="sticky left-[var(--celula-x)]">As outras linhas aparecem quando a carga terminar.</span>
              </td>
            </tr>
          )}
          {total === 0 && (
            <tr>
              <td
                colSpan={totalDeColunas}
                className="px-[var(--celula-x)] py-12 text-center text-[length:var(--fs-base)] text-[var(--text-muted)]"
              >
                Nenhuma linha: não houve movimento com estes filtros {grupos ? "em nenhum dos dois períodos" : "no período"}.
              </td>
            </tr>
          )}
        </tbody>

        <tfoot ref={rodapeFixo}>
          <tr aria-rowindex={total + andares + 1}>
            <td
              className={cn(CELULA, "text-left font-semibold text-[var(--text-primary)]", classeDaPresa(presaDoRank))}
              style={estiloDaPresa(presaDoRank)}
            >
              Total
              <Medida largura={larguraDoRank} />
            </td>
            {grade.map((c, j) => {
              const p = presasDaGrade[j] ?? null;
              const texto = formatar(rodape[c.indice] ?? null, c.coluna);
              return (
                <td
                  key={c.coluna.chave}
                  className={cn(
                    CELULA,
                    c.forma === "nome" ? "text-left" : "tabular text-right font-bold",
                    c.divisoria,
                    corDoNumero(texto),
                    classeDaPresa(p),
                  )}
                  style={estiloDaPresa(p)}
                  title={carregando ? "O total aparece quando a carga terminar." : c.coluna.dicaDoTotal}
                >
                  {texto}
                  <Medida largura={c.largura} />
                </td>
              );
            })}
          </tr>
        </tfoot>
      </table>
    </div>
  );
});

/**
 * Uma linha do corpo. `memo`: na rolagem, as linhas que continuam na janela têm as mesmas props
 * (a mesma linha, a mesma posição) e não se desenham de novo — só as que entram.
 */
const LinhaDaGrade = memo(function LinhaDaGrade({
  posicao,
  indiceAria,
  linhas,
  linha,
  grade,
  presaDoRank,
  presas,
}: {
  posicao: number;
  /** A linha da tabela, contando o cabeçalho. */
  indiceAria: number;
  linhas: Linhas;
  /** A linha, entre todas as do resultado. */
  linha: number;
  grade: ColunaDaGrade[];
  presaDoRank: Presa | null;
  presas: (Presa | null)[];
}) {
  return (
    <tr
      data-posicao={posicao}
      aria-rowindex={indiceAria}
      className={cn(
        "border-b border-[var(--border)] transition-colors duration-[var(--dur-instant)]",
        // A zebra da DRE, pela posição na lista inteira (e não `odd:`, que contaria o espaçador
        // e trocaria a cor das linhas a cada rolagem).
        posicao % 2 === 0 && "zebrada bg-[var(--zebra)]",
      )}
    >
      <td
        className={cn(CELULA, "tabular text-right text-[var(--text-secondary)]", classeDaPresa(presaDoRank))}
        style={estiloDaPresa(presaDoRank)}
      >
        {posicao + 1}
      </td>
      {grade.map((c, j) => {
        const p = presas[j] ?? null;
        const texto = formatar(linhas.colunas[c.indice]?.valor(linha) ?? null, c.coluna);
        if (c.forma === "nome") {
          return (
            <td key={c.coluna.chave} className={cn(CELULA, "text-[var(--text-primary)]", classeDaPresa(p))} style={estiloDaPresa(p)}>
              {/* A largura da coluna, e não a do nome: um nome maior sai com reticências e
                  inteiro no `title`, sem alargar a coluna no meio da rolagem. */}
              <div className="truncate" style={{ width: c.largura }} title={texto || undefined}>
                {texto}
              </div>
            </td>
          );
        }
        return (
          <td
            key={c.coluna.chave}
            className={cn(
              CELULA,
              "tabular text-right",
              c.forma === "numero" ? corDoNumero(texto) : "text-[var(--text-primary)]",
              c.divisoria,
              classeDaPresa(p),
            )}
            style={estiloDaPresa(p)}
          >
            {texto}
          </td>
        );
      })}
    </tr>
  );
});

/** O espaço das linhas que não estão desenhadas, para a rolagem ter o tamanho da lista inteira. */
function Espacador({ altura, colunas }: { altura: number; colunas: number }) {
  return (
    <tr aria-hidden className="espacador">
      <td colSpan={colunas} style={{ height: altura, padding: 0 }} />
    </tr>
  );
}

/**
 * A largura da coluna, invisível, no rodapé (que está sempre desenhado). Na fonte dos números:
 * `ch` é a largura de um dígito, e na fonte monoespaçada a do ponto, da vírgula e dos parênteses
 * também — então "13ch" é exatamente o "15.113.796,59".
 */
function Medida({ largura }: { largura: string }) {
  return <span aria-hidden className="medida-da-coluna tabular" style={{ width: largura }} />;
}

/**
 * A cor do número, pelo texto que aparece: negativo (entre parênteses) na cor negativa, zero
 * apagado — como na DRE —, o resto na cor do texto. Sem o verde do positivo da DRE: numa grade de
 * 27 colunas de valores quase todos positivos, tudo verde não destaca nada. A variação negativa
 * ("-14,0") fica na cor do texto: devolução que cai é boa, receita que cai é ruim, e a grade não julga.
 */
function corDoNumero(texto: string): string {
  if (texto.startsWith("(")) return "text-[var(--negative)]";
  if (texto === "" || texto === SEM_VARIACAO || /^[0.,]+$/.test(texto)) return "text-[var(--text-muted)]";
  return "text-[var(--text-primary)]";
}

/** A coluna `k` entre as candidatas (0 = Rank), presa ou não. */
function presaDe(lefts: readonly number[], k: number): Presa | null {
  const left = lefts[k];
  return left === undefined ? null : { left, ultima: k === lefts.length - 1 };
}

function classeDaPresa(p: Presa | null): string | undefined {
  if (!p) return undefined;
  return p.ultima ? "celula-presa ultima-presa" : "celula-presa";
}

function estiloDaPresa(p: Presa | null): React.CSSProperties | undefined {
  return p ? { left: p.left } : undefined;
}
