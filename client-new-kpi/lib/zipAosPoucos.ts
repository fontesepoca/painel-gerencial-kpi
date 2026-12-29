import { crc32 } from "@/lib/zip";

/**
 * Um arquivo `.zip` escrito aos poucos, sem biblioteca: cada arquivo de dentro entra em pedaços de texto e sai comprimido pelo
 * `CompressionStream` do próprio navegador. Só o comprimido fica na memória. O `lib/zip.ts` é o outro caso: arquivos prontos, só
 * guardados.
 *
 * Serve ao `.xlsx`, que é um zip de arquivos XML. Sem zip64: nada passa de 4 GB. Uma aba cheia, com 1 milhão de linhas, tem perto de
 * 1,5 GB; só uma comparação desse tamanho com quase todas as métricas chega ao máximo, e aí a escrita para com um erro.
 */
const LOCAL = 0x04034b50;
const DEPOIS = 0x08074b50;
const INDICE = 0x02014b50;
const FIM = 0x06054b50;
/** Os tamanhos e a soma vêm depois do conteúdo (bit 3), e os nomes são UTF-8 (bit 11). */
const OPCOES = 0x0808;
const DEFLATE = 8;
const VERSAO = 20;
/** 01/01/1980, a primeira data que o formato sabe escrever. */
const DATA = 0x0021;

/** O maior tamanho que cabe nos 4 bytes do formato. */
const MAXIMO = 0xffffffff;

/** Um cabeçalho do formato: os campos, em ordem, cada um com 2 ou 4 bytes. */
function campos(...valores: [bytes: 2 | 4, valor: number][]): Uint8Array<ArrayBuffer> {
  const saida = new DataView(new ArrayBuffer(valores.reduce((s, [bytes]) => s + bytes, 0)));
  let em = 0;
  for (const [bytes, valor] of valores) {
    if (bytes === 2) saida.setUint16(em, valor, true);
    else saida.setUint32(em, valor, true);
    em += bytes;
  }
  return new Uint8Array(saida.buffer);
}

export class ZipAosPoucos {
  private readonly partes: Uint8Array<ArrayBuffer>[] = [];
  private posicao = 0;
  private readonly indice: { nome: Uint8Array<ArrayBuffer>; crc: number; comprimido: number; bruto: number; inicio: number }[] = [];
  private readonly texto = new TextEncoder();

  /** @param maximo só o teste muda. */
  constructor(private readonly maximo = MAXIMO) {}

  /** Escreve um arquivo de dentro. O próximo pedaço só é pedido depois de o anterior ser comprimido. */
  async arquivo(caminho: string, pedacos: Iterable<string> | AsyncIterable<string>): Promise<void> {
    const nome = this.texto.encode(caminho);
    const inicio = this.posicao;
    this.por(
      campos([4, LOCAL], [2, VERSAO], [2, OPCOES], [2, DEFLATE], [2, 0], [2, DATA], [4, 0], [4, 0], [4, 0], [2, nome.length], [2, 0]),
    );
    this.por(nome);

    const compressor = new CompressionStream("deflate-raw");
    const escritor = compressor.writable.getWriter();
    const comecoDoConteudo = this.posicao;
    const recolhido = this.recolher(compressor.readable);
    // Se a escrita falhar no meio, a leitura falha junto; quem conta o erro é a escrita.
    recolhido.catch(() => {});

    let crc = 0;
    let bruto = 0;
    try {
      for await (const pedaco of pedacos) {
        const bytes = this.texto.encode(pedaco);
        crc = crc32(bytes, crc);
        bruto += bytes.length;
        await escritor.write(bytes);
        this.recusarSePassou(bruto);
      }
      await escritor.close();
      await recolhido;
      this.recusarSePassou(bruto);
    } catch (erro) {
      escritor.abort(erro).catch(() => {});
      throw erro;
    }
    const comprimido = this.posicao - comecoDoConteudo;
    this.por(campos([4, DEPOIS], [4, crc], [4, comprimido], [4, bruto]));
    this.indice.push({ nome, crc, comprimido, bruto, inicio });
  }

  /** O arquivo pronto. */
  fechar(tipo: string): Blob {
    const inicioDoIndice = this.posicao;
    for (const { nome, crc, comprimido, bruto, inicio } of this.indice) {
      this.por(
        campos(
          [4, INDICE], [2, VERSAO], [2, VERSAO], [2, OPCOES], [2, DEFLATE], [2, 0], [2, DATA], [4, crc], [4, comprimido], [4, bruto],
          [2, nome.length], [2, 0], [2, 0], [2, 0], [2, 0], [4, 0], [4, inicio],
        ),
      );
      this.por(nome);
    }
    const quantos = this.indice.length;
    this.por(
      campos([4, FIM], [2, 0], [2, 0], [2, quantos], [2, quantos], [4, this.posicao - inicioDoIndice], [4, inicioDoIndice], [2, 0]),
    );
    return new Blob(this.partes, { type: tipo });
  }

  /** Passando, os tamanhos dariam a volta, e o arquivo sairia corrompido sem ninguém avisar. */
  private recusarSePassou(bruto: number): void {
    if (bruto > this.maximo || this.posicao > this.maximo) {
      throw new Error("o arquivo passou de 4 GB. Exporte menos colunas ou um período menor.");
    }
  }

  private por(bytes: Uint8Array<ArrayBuffer>): void {
    this.partes.push(bytes);
    this.posicao += bytes.length;
  }

  private async recolher(comprimido: ReadableStream<Uint8Array<ArrayBuffer>>): Promise<void> {
    const leitor = comprimido.getReader();
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) return;
      this.por(value);
    }
  }
}
