import type { Celula, Estilo } from "@/lib/excel";
import { ZipAosPoucos } from "@/lib/zipAosPoucos";

/**
 * O gravador de `.xlsx` aos poucos (ESPECIFICACAO_MUITAS_LINHAS §4.7), para a planilha que não cabe inteira na memória: as linhas são pedidas
 * uma a uma, viram XML em blocos e saem comprimidas. O ExcelJS (`lib/excel.ts`), que monta tudo antes, continua na DRE; o `rt23`
 * compara os dois célula a célula.
 *
 * Só desenha o que a Rentabilidade usa (`EstiloSimples`): sem cor de texto, fundo, recuo nem junção de células.
 */
export type EstiloSimples = Pick<Estilo, "negrito" | "tamanho" | "alinhar" | "borda">;
export type CelulaSimples = Pick<Celula, "v" | "z"> & { s?: EstiloSimples };

export interface Folha {
  /** Nome da aba. */
  aba: string;
  /** Largura de cada coluna, em caracteres. */
  larguras: readonly number[];
  /** Quantas colunas e linhas ficam congeladas. */
  congelar: { colunas: number; linhas: number };
  /** Percorridas uma vez só, uma linha de cada vez. */
  linhas: Iterable<readonly CelulaSimples[]>;
}

/** De quantas em quantas linhas o gravador comprime, avisa e devolve a vez ao navegador. */
const LINHAS_POR_BLOCO = 1_000;

const TIPO = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const PRINCIPAL = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const RELACOES = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACOTE = "http://schemas.openxmlformats.org/package/2006";
const MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml";

/** O arquivo, em memória. `aoEscrever` recebe quantas linhas já foram, somadas as abas. */
export async function escreverPlanilha(
  folhas: readonly Folha[],
  { signal, aoEscrever }: { signal?: AbortSignal; aoEscrever?: (linhas: number) => void } = {},
): Promise<Blob> {
  const zip = new ZipAosPoucos();
  const estilos = new Estilos();
  const numeradas = folhas.map((folha, i) => ({ folha, n: i + 1 }));

  await zip.arquivo("[Content_Types].xml", [
    `${XML}<Types xmlns="${PACOTE}/content-types">`,
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`,
    `<Default Extension="xml" ContentType="application/xml"/>`,
    `<Override PartName="/xl/workbook.xml" ContentType="${MIME}.sheet.main+xml"/>`,
    `<Override PartName="/xl/styles.xml" ContentType="${MIME}.styles+xml"/>`,
    ...numeradas.map(({ n }) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${MIME}.worksheet+xml"/>`),
    `</Types>`,
  ]);
  await zip.arquivo("_rels/.rels", [
    `${XML}<Relationships xmlns="${PACOTE}/relationships">`,
    `<Relationship Id="rId1" Type="${RELACOES}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  ]);
  await zip.arquivo("xl/workbook.xml", [
    `${XML}<workbook xmlns="${PRINCIPAL}" xmlns:r="${RELACOES}"><sheets>`,
    ...numeradas.map(({ folha, n }) => `<sheet name="${escapar(folha.aba)}" sheetId="${n}" r:id="rId${n}"/>`),
    `</sheets></workbook>`,
  ]);
  await zip.arquivo("xl/_rels/workbook.xml.rels", [
    `${XML}<Relationships xmlns="${PACOTE}/relationships">`,
    ...numeradas.map(({ n }) => `<Relationship Id="rId${n}" Type="${RELACOES}/worksheet" Target="worksheets/sheet${n}.xml"/>`),
    `<Relationship Id="rId${folhas.length + 1}" Type="${RELACOES}/styles" Target="styles.xml"/></Relationships>`,
  ]);

  let escritas = 0;
  for (const { folha, n } of numeradas) {
    await zip.arquivo(
      `xl/worksheets/sheet${n}.xml`,
      xmlDaFolha(folha, estilos, async (linhas) => {
        escritas += linhas;
        aoEscrever?.(escritas);
        await cederAVez();
        signal?.throwIfAborted();
      }),
    );
  }
  // Por último: os estilos são os que as células usaram.
  await zip.arquivo("xl/styles.xml", [estilos.xml()]);
  return zip.fechar(TIPO);
}

async function* xmlDaFolha(folha: Folha, estilos: Estilos, aoFecharBloco: (linhas: number) => Promise<void>): AsyncGenerator<string> {
  const { colunas, linhas: presas } = folha.congelar;
  const divisoes = colunas > 0 ? `xSplit="${colunas}" ySplit="${presas}"` : `ySplit="${presas}"`;
  yield `${XML}<worksheet xmlns="${PRINCIPAL}"><sheetViews><sheetView workbookViewId="0">` +
    `<pane ${divisoes} topLeftCell="${letras(colunas)}${presas + 1}" activePane="${colunas > 0 ? "bottomRight" : "bottomLeft"}" state="frozen"/>` +
    `</sheetView></sheetViews><cols>` +
    folha.larguras.map((l, i) => `<col min="${i + 1}" max="${i + 1}" width="${l}" customWidth="1"/>`).join("") +
    `</cols><sheetData>`;

  const nomes = folha.larguras.map((_, i) => letras(i));
  let bloco = "";
  let noBloco = 0;
  let r = 0;
  for (const linha of folha.linhas) {
    r++;
    bloco += `<row r="${r}">`;
    for (let c = 0; c < linha.length; c++) bloco += xmlDaCelula(linha[c]!, (nomes[c] ??= letras(c)) + r, estilos);
    bloco += "</row>";
    if (++noBloco === LINHAS_POR_BLOCO) {
      yield bloco;
      await aoFecharBloco(noBloco);
      bloco = "";
      noBloco = 0;
    }
  }
  yield `${bloco}</sheetData></worksheet>`;
  if (noBloco > 0) await aoFecharBloco(noBloco);
}

function xmlDaCelula(celula: CelulaSimples, onde: string, estilos: Estilos): string {
  const { v, s } = celula;
  const vazia = v === null || (typeof v === "number" && !Number.isFinite(v));
  // Vazia com estilo também é escrita: é a borda do rodapé onde não há número.
  if (vazia && s === undefined) return "";
  const estilo = estilos.numero(celula);
  const abre = `<c r="${onde}"${estilo === 0 ? "" : ` s="${estilo}"`}`;
  if (vazia) return `${abre}/>`;
  return typeof v === "number"
    ? `${abre}><v>${v}</v></c>`
    : `${abre} t="inlineStr"><is><t xml:space="preserve">${escapar(v!)}</t></is></c>`;
}

/** Os estilos que as células usaram: cada par de formato e aparência ganha um número, e o arquivo de estilos os lista. */
class Estilos {
  private readonly numeros = new Map<string, number>([["", 0]]);
  private readonly formatos = lista([]);
  private readonly fontes = lista([`<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>`]);
  private readonly bordas = lista([`<border><left/><right/><top/><bottom/><diagonal/></border>`]);
  private readonly combinacoes = [`<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>`];

  numero({ z, s }: CelulaSimples): number {
    const chave = s === undefined ? (z ?? "") : JSON.stringify([z, s]);
    let numero = this.numeros.get(chave);
    if (numero === undefined) {
      numero = this.combinacoes.push(this.combinacao(z, s)) - 1;
      this.numeros.set(chave, numero);
    }
    return numero;
  }

  xml(): string {
    // Os números de 0 a 163 são dos formatos do próprio Excel.
    const formatos = this.formatos.itens.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${escapar(f)}"/>`);
    return (
      `${XML}<styleSheet xmlns="${PRINCIPAL}">` +
      (formatos.length > 0 ? `<numFmts count="${formatos.length}">${formatos.join("")}</numFmts>` : "") +
      `<fonts count="${this.fontes.itens.length}">${this.fontes.itens.join("")}</fonts>` +
      `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
      `<borders count="${this.bordas.itens.length}">${this.bordas.itens.join("")}</borders>` +
      `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
      `<cellXfs count="${this.combinacoes.length}">${this.combinacoes.join("")}</cellXfs>` +
      `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
    );
  }

  private combinacao(z: string | undefined, s: EstiloSimples | undefined): string {
    const formato = z === undefined ? 0 : 164 + this.formatos.de(z);
    const fonte = s
      ? this.fontes.de(`<font>${s.negrito ? "<b/>" : ""}<sz val="${s.tamanho ?? 10}"/><name val="Calibri"/><family val="2"/></font>`)
      : 0;
    const lado = (nome: string, b: { peso: "fina" | "grossa"; cor: string } | undefined) =>
      b ? `<${nome} style="${b.peso === "grossa" ? "medium" : "thin"}"><color rgb="FF${b.cor.slice(1).toUpperCase()}"/></${nome}>` : `<${nome}/>`;
    const borda = s?.borda
      ? this.bordas.de(
          `<border>${lado("left", s.borda.esquerda)}${lado("right", s.borda.direita)}${lado("top", s.borda.cima)}${lado("bottom", s.borda.baixo)}<diagonal/></border>`,
        )
      : 0;
    const horizontal = s?.alinhar && { esquerda: "left", centro: "center", direita: "right" }[s.alinhar];
    const usa = `${formato ? ' applyNumberFormat="1"' : ""}${fonte ? ' applyFont="1"' : ""}${borda ? ' applyBorder="1"' : ""}`;
    const xf = `<xf numFmtId="${formato}" fontId="${fonte}" fillId="0" borderId="${borda}" xfId="0"${usa}`;
    return horizontal ? `${xf} applyAlignment="1"><alignment horizontal="${horizontal}" vertical="center"/></xf>` : `${xf}/>`;
  }
}

/** Uma lista sem repetição: `de` devolve a posição do item, e o põe no fim se for novo. */
function lista(itens: string[]) {
  return {
    itens,
    de(item: string): number {
      const i = itens.indexOf(item);
      return i >= 0 ? i : itens.push(item) - 1;
    },
  };
}

/** A coluna, a partir de 0, como o Excel a chama: A, B, …, Z, AA. */
function letras(indice: number): string {
  let nome = "";
  for (let i = indice + 1; i > 0; i = Math.floor((i - 1) / 26)) nome = String.fromCharCode(65 + ((i - 1) % 26)) + nome;
  return nome;
}

const ENTIDADES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

/** O texto como o XML o aceita. O caractere que ele proíbe sai: com um deles o Excel diz que o arquivo está corrompido. */
function escapar(texto: string): string {
  return texto.replace(/[&<>"]/g, (c) => ENTIDADES[c]!).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "");
}

/**
 * Deixa o navegador pintar e atender cliques entre dois blocos. Um canal, e não o `setTimeout`: numa aba em segundo plano o navegador
 * atende os temporizadores uma vez por segundo, e a planilha levaria minutos.
 */
function cederAVez(): Promise<void> {
  return new Promise((resolver) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolver();
    };
    port2.postMessage(null);
  });
}
