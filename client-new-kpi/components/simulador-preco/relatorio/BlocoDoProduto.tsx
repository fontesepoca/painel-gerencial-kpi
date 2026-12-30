import type { CSSProperties, ReactNode } from "react";
import { corDaFilial, filialDaLinha, type LinhaDoRelatorio, type ProdutoDoRelatorio, type TotalDoProduto } from "@/lib/relatorioPreCompra";
import { cn } from "@/lib/cn";
import {
  celulasDaFilial,
  celulasDoTotal,
  motivoDaReforma,
  painelDoProduto,
  type ColunaSomada,
  type Valor,
} from "@/components/simulador-preco/relatorio/celulasDoPapel";
import {
  COLUNAS,
  GRUPOS_QUE_ABREM_ETAPA,
  LARGURA_DO_PAINEL_MM,
  LETRA_DO_PAPEL_PT,
  TITULO_DO_GRUPO,
  escalaNoPapel,
  tituloDaSoma,
  titulosDoPapel,
  type GrupoDoPapel,
} from "@/components/simulador-preco/relatorio/formatoDoPapel";

/**
 * O DESENHO DE UM PRODUTO no Relatório Pré-Compra (Gabriel, 30/12/2026, spec
 * 2026-12-30-simulador-impressao-da-grade-mais-fluida): o painel do produto à esquerda, como na 9815, e as colunas à
 * direita. No topo saem só os grupos; em cada filial e no TOTAL, o NOME EM CIMA DO SEU VALOR, em quatro linhas: nomes,
 * valores, nomes, valores (Gabriel, 30/12/2026: "Pode alterar para a versão com titulos - valores - titulos - valores").
 * Embaixo, o espaço para anotar.
 *
 * As colunas vêm da lista (`COLUNAS_DO_PAPEL`) e os textos, de `celulasDoPapel`: aqui só se decide onde cada um fica.
 */

const LARGURA_DAS_COLUNAS_MM = COLUNAS.reduce((soma, c) => soma + c.mm, 0);

/** O TOTAL preenche estas; as outras ficam em branco. O tipo garante que nenhuma falte. */
const E_SOMADA: Record<ColunaSomada, true> = { mes0: true, mes1: true, mes2: true, mes3: true, res: true, disp: true, cobe: true, compraQde: true };
const eSomada = (id: string): id is ColunaSomada => id in E_SOMADA;

/** Os dois nomes de cada coluna, o de cima e o de baixo (`titulosDoPapel`). */
type Titulos = ReturnType<typeof titulosDoPapel>;

/** O fio à esquerda da coluna `i`: fino entre grupos, mais grosso onde começa uma etapa, nenhum dentro do grupo. */
function fio(i: number): string | undefined {
  const grupo = COLUNAS[i]?.grupo;
  if (i === 0 || grupo === undefined || grupo === COLUNAS[i - 1]?.grupo) return undefined;
  return GRUPOS_QUE_ABREM_ETAPA.has(grupo) ? "rpc-inicio-etapa" : "rpc-inicio-grupo";
}

/** Os grupos seguidos: onde cada um começa e quantas colunas tem. */
const GRUPOS = COLUNAS.reduce<{ grupo: GrupoDoPapel; primeira: number; quantas: number }[]>((grupos, c, i) => {
  const ultimo = grupos.at(-1);
  if (ultimo?.grupo === c.grupo) ultimo.quantas++;
  else grupos.push({ grupo: c.grupo, primeira: i, quantas: 1 });
  return grupos;
}, []);

/** O zero sai com um traço claro (Gabriel, 21/12/2026): não some, e não disputa o olho com os números. */
const escrito = (texto: string): ReactNode => (texto === "-" ? <i className="rpc-traco">–</i> : texto);

const letra = (escala: number): CSSProperties | undefined =>
  escala < 1 ? { fontSize: `${(LETRA_DO_PAPEL_PT * escala).toFixed(2)}pt` } : undefined;

/**
 * Uma célula de número, na coluna `i`. NENHUM NÚMERO SAI CORTADO (23/12/2026): o texto que não cabe diminui só o bastante
 * para caber (`escalaNoPapel`), em vez de perder o fim.
 */
function Celula({ i, valor, negrito = false }: { i: number; valor: Valor; negrito?: boolean }) {
  const coluna = COLUNAS[i];
  return (
    <td
      className={cn(fio(i), coluna?.escrever && "rpc-escrever", valor.cor && `rpc-${valor.cor}`)}
      style={letra(escalaNoPapel(valor.texto, coluna?.mm ?? 0, negrito))}
    >
      {escrito(valor.texto)}
    </td>
  );
}

/** O nome da coluna `i`, em cima do valor dela. */
function Nome({ i, texto }: { i: number; texto: string }) {
  return <td className={cn(fio(i), COLUNAS[i]?.escrever && "rpc-escrever")}>{texto}</td>;
}

function LargurasDasColunas() {
  return (
    <colgroup>
      {COLUNAS.map((c) => (
        <col key={c.id} style={{ width: `${c.mm}mm` }} />
      ))}
    </colgroup>
  );
}

/**
 * O topo do produto: só os grupos, na ordem da 9815. O nome de cada coluna sai em cima do valor, em cada filial.
 * `soAsSomadas`: no TOTAL FORNECEDOR só têm título os grupos com alguma coluna que ele soma.
 */
function CabecalhoDosGrupos({ cenario = "", soAsSomadas = false }: { cenario?: string; soAsSomadas?: boolean }) {
  const doGrupo = (g: (typeof GRUPOS)[number]): string => {
    if (soAsSomadas && !COLUNAS.slice(g.primeira, g.primeira + g.quantas).some((c) => eSomada(c.id))) return "";
    if (g.primeira === 0) return COLUNAS[0]?.cima ?? "";
    return g.grupo === "reforma" ? `${TITULO_DO_GRUPO.reforma} · ${cenario}` : TITULO_DO_GRUPO[g.grupo];
  };
  return (
    <thead>
      <tr>
        {GRUPOS.map((g) => (
          <th key={g.grupo} colSpan={g.quantas} className={fio(g.primeira)}>
            {doGrupo(g)}
          </th>
        ))}
      </tr>
    </thead>
  );
}

/** As quatro linhas de uma filial. O fundo é a cor da FILIAL (Gabriel, 23/12/2026): cheia na Fil, bem clara no resto. */
function LinhasDaFilial({ l, titulos }: { l: LinhaDoRelatorio; titulos: Titulos }) {
  const celulas = celulasDaFilial(l);
  const motivo = motivoDaReforma(l);
  const classeDaCor = `rpc-cor-${corDaFilial(filialDaLinha(l))}`;
  // A Fil ocupa as quatro linhas; sem Reforma, o motivo dela também.
  const colunas = COLUNAS.map((c, i) => ({ id: c.id, i, fora: c.id === "fil" || (c.grupo === "reforma" && motivo !== null) })).filter((c) => !c.fora);
  const nomes = (qual: 0 | 1) => colunas.map(({ id, i }) => <Nome key={id} i={i} texto={titulos[i]?.[qual] ?? ""} />);
  return (
    <>
      <tr className={cn("rpc-nomes", classeDaCor)}>
        {/* A Fil em destaque (Gabriel, 18/12/2026); o "#2" é a mesma filial com outra tributação. */}
        <td rowSpan={4} className="rpc-fil">
          {celulas.fil.cima.texto}
          {l.produto.ocorrencia > 1 ? <small>#{l.produto.ocorrencia}</small> : null}
        </td>
        {nomes(0)}
        {motivo === null ? null : (
          <td colSpan={3} rowSpan={4} className="rpc-motivo rpc-inicio-etapa">
            {motivo}
          </td>
        )}
      </tr>
      <tr className={cn("rpc-l1", classeDaCor)}>{colunas.map(({ id, i }) => <Celula key={id} i={i} valor={celulas[id].cima} />)}</tr>
      <tr className={cn("rpc-nomes", classeDaCor)}>{nomes(1)}</tr>
      <tr className={cn("rpc-l2", classeDaCor)}>{colunas.map(({ id, i }) => <Celula key={id} i={i} valor={celulas[id].baixo} />)}</tr>
    </>
  );
}

/** As colunas em trechos seguidos: os que o TOTAL soma e os que ele deixa em branco. */
const TRECHOS_DO_TOTAL = COLUNAS.reduce<{ soma: boolean; primeira: number; quantas: number }[]>((trechos, c, i) => {
  const soma = eSomada(c.id);
  const ultimo = trechos.at(-1);
  if (ultimo?.soma === soma) ultimo.quantas++;
  else trechos.push({ soma, primeira: i, quantas: 1 });
  return trechos;
}, []);

/** As colunas que o TOTAL preenche, cada uma com o seu lugar na lista. */
const SOMADAS = COLUNAS.flatMap((c, i) => (eSomada(c.id) ? [{ id: c.id, i }] : []));

/**
 * O TOTAL do produto e o do fornecedor: o rótulo nas colunas da esquerda e, em cada soma, o nome (com o "T.") em cima do
 * valor. O do fornecedor não tem as coberturas: nem o número, nem o nome.
 */
function LinhasDoTotal({ t, rotulo, titulos, coberturas = true }: { t: TotalDoProduto; rotulo: string; titulos: Titulos; coberturas?: boolean }) {
  const celulas = celulasDoTotal(t, { coberturas });
  const nome = (i: number, qual: 0 | 1) => {
    const titulo = titulos[i]?.[qual] ?? "";
    return <Nome key={i} i={i} texto={!coberturas && titulo.startsWith("Cobe") ? "" : tituloDaSoma(titulo)} />;
  };
  return (
    <>
      <tr className="rpc-total rpc-nomes">
        {TRECHOS_DO_TOTAL.map((trecho) =>
          trecho.soma ? (
            Array.from({ length: trecho.quantas }, (_, k) => nome(trecho.primeira + k, 0))
          ) : (
            <td key={trecho.primeira} colSpan={trecho.quantas} rowSpan={4} className={cn(fio(trecho.primeira), trecho.primeira === 0 && "rpc-total-rotulo")}>
              {trecho.primeira === 0 ? rotulo : null}
            </td>
          ),
        )}
      </tr>
      <tr className="rpc-total rpc-l1">{SOMADAS.map(({ id, i }) => <Celula key={id} i={i} valor={celulas[id].cima} negrito />)}</tr>
      <tr className="rpc-total rpc-nomes">{SOMADAS.map(({ i }) => nome(i, 1))}</tr>
      <tr className="rpc-total rpc-l2">{SOMADAS.map(({ id, i }) => <Celula key={id} i={i} valor={celulas[id].baixo} negrito />)}</tr>
    </>
  );
}

/**
 * Um produto da folha. As ANOTAÇÕES (Gabriel, 21 e 30/12/2026) ocupam o que sobra embaixo da tabela, com linhas claras
 * para escrever; o painel também sobra em branco embaixo dos dados. A altura é um mínimo: se a tabela medir um pouco
 * mais do que a conta, as anotações cedem, e nada é cortado.
 */
export function BlocoDoProduto({
  produto,
  meses,
  cenario,
  forte,
  linha,
  altura,
}: {
  produto: ProdutoDoRelatorio;
  meses: string[];
  cenario: string;
  /** O tom mais forte da cor: o segundo produto da folha, para não se confundir com o de cima. */
  forte: boolean;
  /** Os mm de cada filial nesta folha. */
  linha: number;
  /** Os mm deste produto, com as anotações. */
  altura: number;
}) {
  const extra = produto.linhas.find((l) => l.extra !== null)?.extra ?? null;
  const titulos = titulosDoPapel(meses);
  return (
    <article
      className={cn("rpc-produto", forte && "rpc-tom-forte")}
      style={{ minHeight: `${altura}mm`, "--rpc-linha": `${linha}mm` } as CSSProperties}
    >
      <aside className="rpc-painel" style={{ width: `${LARGURA_DO_PAINEL_MM}mm` }}>
        <strong className="rpc-codigo">{produto.codProd}</strong>
        <strong>{produto.descricao}</strong>
        <dl>
          {painelDoProduto(extra).map(([campo, valor]) => (
            <div key={campo}>
              <dt>{campo}</dt>
              <dd>{escrito(valor)}</dd>
            </div>
          ))}
        </dl>
      </aside>
      <div className="rpc-direita" style={{ width: `${LARGURA_DAS_COLUNAS_MM}mm` }}>
        <table>
          <LargurasDasColunas />
          <CabecalhoDosGrupos cenario={cenario} />
          <tbody>
            {produto.linhas.map((l, i) => (
              <LinhasDaFilial key={`${l.produto.codFilial}-${l.produto.ocorrencia}-${i}`} l={l} titulos={titulos} />
            ))}
            <LinhasDoTotal t={produto.total} rotulo="TOTAL" titulos={titulos} />
          </tbody>
        </table>
        <div className="rpc-notas">Anotações</div>
      </div>
    </article>
  );
}

/** O total de todos os produtos impressos do fornecedor (spec 2026-12-18), com as colunas alinhadas às dos produtos. */
export function TotalDoFornecedor({ t, rotulo, meses }: { t: TotalDoProduto; rotulo: string; meses: string[] }) {
  return (
    <div className="rpc-produto rpc-total-fornecedor">
      <div style={{ width: `${LARGURA_DO_PAINEL_MM}mm` }} />
      <div className="rpc-direita" style={{ width: `${LARGURA_DAS_COLUNAS_MM}mm` }}>
        <table>
          <LargurasDasColunas />
          <CabecalhoDosGrupos soAsSomadas />
          <tbody>
            <LinhasDoTotal t={t} rotulo={rotulo} titulos={titulosDoPapel(meses)} coberturas={false} />
          </tbody>
        </table>
      </div>
    </div>
  );
}
