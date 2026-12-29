import { ApiError } from "@/services/apiClient";
import { exigirMesmaBase } from "@/lib/baseDaResposta";
import { lerNdjson, SILENCIO_MAXIMO_MS, SilencioDoServidor } from "@/lib/loteDeDetalhe";
import { LinhasChegando } from "@/lib/rentabilidade/linhas";
import type {
  ApuracaoRentabilidade,
  CabecalhoDaApuracao,
  CelulaRentabilidade,
  LinhasDaApuracao,
  PacoteDaApuracao,
  ResultadoRentabilidade,
} from "@/types/rentabilidade";

/**
 * A apuração da Rentabilidade no navegador: abre o fluxo NDJSON pelo BFF e o lê.
 *
 * **A API tem dois caminhos de erro** (ESPECIFICACAO §4.1 e §4.3), e os dois acabam aqui como
 * `ErroDaApuracao` com a razão para a tela:
 *
 * 1. **Antes do fluxo, em JSON:** pedido inválido (sem período, sem agrupamento…) é 400 com
 *    `ApiResponse`; filial fora da sessão é 403; sessão morta é 401. `apurar` lança.
 * 2. **Dentro do fluxo (200):** recusa por acesso e falha de consulta chegam como pacote
 *    `falha`. `resultadoDoFluxo` lança com a mensagem do pacote.
 */
export class ErroDaApuracao extends Error {
  constructor(
    message: string,
    /** O status HTTP; 200 quando a razão veio no pacote `falha`; 0 sem conexão. */
    readonly status: number,
  ) {
    super(message);
    this.name = "ErroDaApuracao";
  }
}

/** A razão de uma resposta de erro: o envelope da API, ou o 400 automático do MVC. */
async function razaoDaResposta(resposta: Response): Promise<string> {
  if (resposta.status === 401) return "A sessão expirou. Entre de novo e repita a apuração.";
  try {
    const corpo = (await resposta.json()) as {
      mensagem?: string | null;
      title?: string;
      errors?: Record<string, string[]> | string[];
    } | null;
    if (corpo?.mensagem) return corpo.mensagem;
    // ProblemDetails do MVC (corpo incompleto): a primeira mensagem de validação.
    const erros = corpo?.errors;
    const primeira = Array.isArray(erros) ? erros[0] : erros ? Object.values(erros)[0]?.[0] : undefined;
    if (primeira) return primeira;
    if (corpo?.title) return corpo.title;
  } catch {
    // Sem corpo JSON (erro de proxy): fica a mensagem com o status.
  }
  return `Erro ${resposta.status} ao apurar.`;
}

/**
 * Os pacotes da apuração, um a um. Recusa antes do fluxo vira `ErroDaApuracao`; cancelar
 * (`signal`) aborta o fetch — é o que faz o BFF e a API cancelarem o comando no Oracle — e o
 * erro de aborto sobe como veio, para `resultadoDoFluxo` tratar.
 *
 * **O vigia de silêncio começa no fetch, não só na leitura** (o padrão do `pedirLote` da DRE;
 * carry da revisão da tarefa 19): a API manda o cabeçalho antes de consultar, então esperar mais
 * que `silencioMaximoMs` por ele é conexão perdida, e a tela sai de "apurando" com a razão. O
 * limite vale só até o cabeçalho chegar; dali em diante quem vigia é o `lerNdjson` (a API manda
 * um `aguarde` a cada 15 s), e o fetch não pode mais ser abortado por ele, senão o corpo cairia
 * junto.
 */
export async function* apurar(
  pedido: ApuracaoRentabilidade,
  signal: AbortSignal,
  silencioMaximoMs = SILENCIO_MAXIMO_MS,
): AsyncGenerator<PacoteDaApuracao> {
  const limite = new AbortController();
  const relogio = setTimeout(() => limite.abort(new SilencioDoServidor()), silencioMaximoMs);

  let resposta: Response;
  try {
    resposta = await fetch("/api/rentabilidade/apuracao", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(pedido),
      // Dado financeiro nunca sai de cache.
      cache: "no-store",
      signal: AbortSignal.any([signal, limite.signal]),
    });
  } catch (e) {
    if (signal.aborted) throw e;
    if (limite.signal.aborted) throw new SilencioDoServidor();
    throw new ErroDaApuracao("Não foi possível conectar à API.", 0);
  } finally {
    clearTimeout(relogio);
  }

  if (!resposta.ok || !resposta.body) {
    if (resposta.status === 401 && typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
      const volta = `${window.location.pathname}${window.location.search}`;
      window.location.replace(`/login?destino=${encodeURIComponent(volta)}`);
    }
    throw new ErroDaApuracao(await razaoDaResposta(resposta), resposta.status);
  }

  // Daqui em diante, o vigia do `lerNdjson`: a API manda um `aguarde` a cada 15 s.
  yield* lerNdjson<PacoteDaApuracao>(resposta.body, silencioMaximoMs);
}

/**
 * Os pacotes, conferidos contra a base da sessão: a segunda barreira da DRE (`exigirMesmaBase`).
 * No `inicio`, para parar logo — lançar aqui fecha o fluxo, e a API cancela a consulta — e de novo
 * no `cabecalho`, antes de qualquer linha. O erro sai do `resultadoDoFluxo` como
 * `ErroDaApuracao`, com a mensagem que a DRE usa.
 */
export async function* daMesmaBase(
  pacotes: AsyncGenerator<PacoteDaApuracao>,
  baseDaSessao: string | undefined,
): AsyncGenerator<PacoteDaApuracao> {
  for await (const pacote of pacotes) {
    if (pacote.tipo === "inicio" || pacote.tipo === "cabecalho") exigirMesmaBase(pacote.dados, baseDaSessao);
    yield pacote;
  }
}

/** Uma apuração que ainda está chegando: o cabeçalho e as linhas guardadas até agora. */
export class ApuracaoChegando {
  readonly #principal: LinhasChegando;
  readonly #comparado: LinhasChegando | null;

  constructor(readonly cabecalho: CabecalhoDaApuracao) {
    this.#principal = new LinhasChegando(cabecalho.colunas);
    // As linhas do outro período só têm as métricas.
    this.#comparado = cabecalho.comparacao && new LinhasChegando(cabecalho.colunas.filter((c) => c.tipo !== "texto"));
  }

  /** Quantas linhas já chegaram. */
  get quantas(): number {
    return this.#principal.total;
  }

  juntar({ linhas, comparado }: LinhasDaApuracao): void {
    this.#principal.juntar(linhas);
    this.#comparado?.juntar(comparado ?? []);
  }

  /** O resultado com as linhas que já chegaram e os totais dados. */
  resultado(rodape: CelulaRentabilidade[], rodapeDoComparado: CelulaRentabilidade[]): ResultadoRentabilidade {
    const { colunas, percentualDespesas, estoqueApuradoEm, filtroAplicado, base, comparacao } = this.cabecalho;
    return {
      colunas, percentualDespesas, estoqueApuradoEm, filtroAplicado, base, rodape,
      linhas: this.#principal.fechar(),
      comparacao: comparacao && this.#comparado && { ...comparacao, linhas: this.#comparado.fechar(), rodape: rodapeDoComparado },
    };
  }

  /** O que já dá para mostrar: as linhas que chegaram, com o total vazio, que só vem no fim. */
  previa(): ResultadoRentabilidade {
    const { colunas } = this.cabecalho;
    return this.resultado(colunas.map(() => null), colunas.flatMap((c) => (c.tipo === "texto" ? [] : [null])));
  }
}

/**
 * Consome o fluxo até o fim e junta as linhas. Devolve o resultado inteiro; **`null` se foi
 * cancelado** (sem erro: cancelar não é falha); lança `ErroDaApuracao` com a razão num pacote
 * `falha`, num erro antes do fluxo ou numa conexão cortada. **Resultado pela metade não sai
 * daqui:** sem o `fim`, ou com uma quantidade de linhas diferente da que ele diz, é falha.
 *
 * @param aoChegar chamado a cada bloco de linhas, com o que já chegou.
 * @param aoPacote chamado a cada pacote, antes de tratá-lo.
 */
export async function resultadoDoFluxo(
  pacotes: AsyncGenerator<PacoteDaApuracao>,
  signal: AbortSignal,
  aoChegar?: (chegando: ApuracaoChegando) => void,
  aoPacote?: (pacote: PacoteDaApuracao) => void,
): Promise<ResultadoRentabilidade | null> {
  let chegando: ApuracaoChegando | null = null;
  try {
    for await (const pacote of pacotes) {
      aoPacote?.(pacote);
      if (signal.aborted) return null;
      if (pacote.tipo === "cabecalho") {
        chegando = new ApuracaoChegando(pacote.dados);
      } else if (pacote.tipo === "linhas" && chegando) {
        chegando.juntar(pacote.dados);
        aoChegar?.(chegando);
      } else if (pacote.tipo === "fim" && chegando) {
        const { quantidade, rodape, rodapeDoComparado } = pacote.dados;
        if (chegando.quantas !== quantidade) {
          const [vieram, eram] = [chegando.quantas, quantidade].map((q) => q.toLocaleString("pt-BR"));
          throw new ErroDaApuracao(`A apuração chegou incompleta: vieram ${vieram} de ${eram} linhas. Tente de novo.`, 0);
        }
        return chegando.resultado(rodape, rodapeDoComparado ?? []);
      } else if (pacote.tipo === "falha") {
        throw new ErroDaApuracao(pacote.dados.mensagem, 200);
      }
    }
  } catch (e) {
    if (signal.aborted) return null;
    if (e instanceof ErroDaApuracao) throw e;
    if (e instanceof SilencioDoServidor) throw new ErroDaApuracao(e.message, 0);
    if (e instanceof ApiError) throw new ErroDaApuracao(e.message, e.status);
    throw new ErroDaApuracao("A conexão com a API foi interrompida antes do fim da apuração.", 0);
  }
  if (signal.aborted) return null;
  throw new ErroDaApuracao("A conexão foi encerrada antes do fim da apuração. Tente de novo.", 0);
}
