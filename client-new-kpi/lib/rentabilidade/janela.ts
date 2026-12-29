/**
 * A grade virtual da Rentabilidade (ESPECIFICACAO §6.3): **desenha só as linhas visíveis**, sem
 * biblioteca. Com linhas de altura fixa, a posição de cada uma é aritmética — e é essa aritmética
 * que mora aqui, pura, para o `rt21` provar sem navegador.
 */

/**
 * As linhas a desenhar, `[inicio, fim)`: as que a rolagem deixa à vista e mais `folga` de cada
 * lado, para a rolagem rápida não mostrar um vão antes do desenho seguinte.
 *
 * `scrollTop` conta a partir do topo do corpo (o cabeçalho é fixo e não entra na conta);
 * `alturaVisivel` pode ser a da caixa inteira — passar do que se vê só aumenta a folga. Rolagem
 * elástica negativa conta como topo; rolagem além do fim (a lista encolheu antes de a caixa
 * acompanhar) devolve uma janela vazia, e nunca um índice fora da lista. Sem a altura da linha
 * medida ainda, só a folga.
 */
export function janela(
  scrollTop: number,
  alturaVisivel: number,
  alturaLinha: number,
  total: number,
  folga = 10,
): { inicio: number; fim: number } {
  if (total <= 0) return { inicio: 0, fim: 0 };
  if (!(alturaLinha > 0)) return { inicio: 0, fim: Math.min(total, folga) };

  const topo = Math.max(0, scrollTop);
  const primeira = Math.floor(topo / alturaLinha);
  const ultima = Math.ceil((topo + Math.max(0, alturaVisivel)) / alturaLinha);
  const fim = Math.min(total, ultima + folga);
  const inicio = Math.min(fim, Math.max(0, primeira - folga));
  return { inicio, fim };
}

/**
 * Até que altura o corpo da tabela cresce, em px. O Chrome não aceita elemento mais alto que 33,5
 * milhões de px **da tela**: com a escala do Windows em 200%, são 16,8 milhões de px de layout. As
 * linhas depois disso ficariam inalcançáveis.
 */
export const ALTURA_MAXIMA = 15_000_000;

/** As linhas desenhadas, `[inicio, fim)`, e a altura dos espaçadores que as põem no lugar. */
export interface Faixa {
  inicio: number;
  fim: number;
  acima: number;
  abaixo: number;
}

/** O que não cabe na tabela (`sobra`) e até onde ela rola. */
function limites(alturaVisivel: number, alturaFixa: number, alturaLinha: number, total: number) {
  const lista = total * alturaLinha;
  const corpo = Math.min(lista, ALTURA_MAXIMA);
  return { corpo, sobra: lista - corpo, rolagemMaxima: corpo - (alturaVisivel - alturaFixa) };
}

/**
 * O que a grade desenha com a rolagem em `scrollTop`. Até `ALTURA_MAXIMA` (umas 566 mil linhas, ou 380 mil na leitura
 * ampliada), é a `janela` com um espaçador do tamanho exato das linhas que faltam de cada lado.
 *
 * **Acima dela a rolagem é proporcional.** A tabela para de crescer, e o que não coube (`sobra`) é
 * pulado aos poucos, na mesma proporção em que a pessoa desce (`salto`): no topo está a primeira linha,
 * no fundo a última, e cada giro da roda anda um pouco mais. Um milhão de linhas anda 1,8 vez.
 *
 * `alturaFixa` é a do cabeçalho mais a do total, que ficam por cima do corpo. A rolagem máxima sai
 * dela, e não do `scrollHeight`: ele varia uma fração de pixel com as linhas desenhadas, e usá-lo
 * poria a janela na conta dela mesma, no ciclo que a histerese de `alturaDaLinha` evita.
 */
export function faixaDesenhada(
  scrollTop: number,
  alturaVisivel: number,
  alturaFixa: number,
  alturaLinha: number,
  total: number,
  folga = 10,
): Faixa {
  const { corpo, sobra, rolagemMaxima } = limites(alturaVisivel, alturaFixa, alturaLinha, total);
  const salto = sobra > 0 ? sobra * Math.min(1, Math.max(0, scrollTop) / rolagemMaxima) : 0;

  const vista = janela(scrollTop + salto, alturaVisivel, alturaLinha, total, folga);
  if (sobra <= 0) return { ...vista, acima: vista.inicio * alturaLinha, abaixo: (total - vista.fim) * alturaLinha };

  // A linha `i` fica em `i × altura − salto`: a folga que cairia fora da tabela não se desenha.
  const inicio = Math.max(vista.inicio, Math.floor(salto / alturaLinha));
  const fim = Math.min(vista.fim, Math.ceil((corpo + salto) / alturaLinha));
  const acima = Math.max(0, inicio * alturaLinha - salto);
  return { inicio, fim, acima, abaixo: Math.max(0, corpo - acima - (fim - inicio) * alturaLinha) };
}

/**
 * A rolagem que deixa no alto a linha que fica a `naLista` px do começo da lista. Até `ALTURA_MAXIMA` é o próprio número. É o que
 * mantém a linha no lugar quando a prévia, que rola px a px, dá lugar ao resultado inteiro.
 */
export function rolagemPara(
  naLista: number,
  alturaVisivel: number,
  alturaFixa: number,
  alturaLinha: number,
  total: number,
): number {
  const { sobra, rolagemMaxima } = limites(alturaVisivel, alturaFixa, alturaLinha, total);
  return sobra > 0 ? (naLista * rolagemMaxima) / (rolagemMaxima + sobra) : naLista;
}

/**
 * Quanto o passo medido tem de se afastar da altura em uso para valer como mudança. A mudança de
 * verdade é a da fonte: a leitura ampliada leva a linha de 26,5 a 39,5 px. A falsa é a fração de
 * pixel da escala da tela (125%, 110%): o mesmo passo mede 26,390625 ou 26,40625 conforme a
 * posição. Um pixel separa as duas com folga.
 */
export const TOLERANCIA_DA_ALTURA = 1;

/**
 * A altura da linha que a janela usa, dada a atual (`null` = ainda não medida) e o passo medido
 * agora nas linhas desenhadas.
 *
 * **Com histerese, e é isso que impede o ciclo** (defeito de 22/12/2026, "Maximum update depth
 * exceeded" ao rolar rápido em escala 125%). O passo é medido nas linhas desenhadas, e quais
 * linhas são desenhadas depende da altura (`janela`): uma dependência circular. Em escala
 * fracionária o passo varia 1/64 px conforme a posição; longe do topo, 1/64 px desloca a janela
 * uma ou duas linhas, que medem o outro passo, que devolve a primeira janela — e o efeito de
 * layout girava entre as duas até o React desistir. Com a histerese, a fração não muda a altura,
 * a janela passa a depender só do `scrollTop`, e a medida converge numa volta.
 *
 * O preço é a altura ficar até uma fração de pixel longe do passo real. Não desalinha nada: os
 * espaçadores e a janela usam a mesma altura, então a linha à vista é a que a conta diz.
 */
export function alturaDaLinha(atual: number | null, medida: number): number | null {
  if (!(medida > 0)) return atual;
  if (atual === null) return medida;
  return Math.abs(atual - medida) < TOLERANCIA_DA_ALTURA ? atual : medida;
}

/**
 * As colunas presas na rolagem lateral e a posição (`left`, em px) de cada uma.
 *
 * As candidatas são as primeiras `candidatas` colunas — o Rank e as de agrupamento (§6.3). Presas
 * enquanto couberem em `limite` (metade da largura da grade): no celular, cinco colunas de
 * agrupamento presas seriam a tela inteira, e o que rola passaria por baixo delas sem nunca
 * aparecer (PADROES_DE_TELA §5, "teto de 50vw"). Da primeira que não cabe em diante, nenhuma.
 *
 * O `left` de cada uma é a soma das larguras **medidas** das anteriores, com as frações de pixel:
 * duas colunas presas só se encostam se concordarem até o pixel, e a largura que o navegador
 * escolheu para a coluna é a única que concorda com ela mesma (a DRE aprendeu isso com uma fresta
 * de 4px por onde os valores passavam, `globals.css`, "Uma coluna fixa só").
 */
export function colunasPresas(larguras: readonly number[], candidatas: number, limite: number): number[] {
  const lefts: number[] = [];
  let acumulado = 0;
  for (let i = 0; i < Math.min(candidatas, larguras.length); i++) {
    const largura = larguras[i] ?? 0;
    if (acumulado + largura > limite) break;
    lefts.push(acumulado);
    acumulado += largura;
  }
  return lefts;
}

/**
 * O passo entre as linhas desenhadas, dados os `offsetTop` delas (px de layout, a unidade do
 * `scrollTop` e dos espaçadores) e a altura da primeira (para quando só há uma).
 *
 * O PASSO, e não a altura de uma linha: com `border-collapse`, cada linha leva meia borda de cima e
 * meia de baixo, e a primeira depois do espaçador não tem a de cima (26 px contra 26,5 a 1366).
 * Meio pixel por linha eram 3,6 mil px no fim do R58. Por isso a média vai da segunda à última,
 * que têm as duas meias bordas — e a média de 20 a 30 linhas leva o arredondamento do `offsetTop`
 * (inteiro) a ~0,05 px. Sem linha, 0: `alturaDaLinha` mantém a altura em uso.
 */
export function passoDasLinhas(topos: readonly number[], alturaDaPrimeira: number): number {
  const n = topos.length;
  if (n >= 3) return ((topos[n - 1] ?? 0) - (topos[1] ?? 0)) / (n - 2);
  if (n === 2) return (topos[1] ?? 0) - (topos[0] ?? 0);
  return n === 1 ? alturaDaPrimeira : 0;
}

/**
 * Quanto o retângulo (`getBoundingClientRect`) está multiplicado em relação aos px de layout: o
 * `zoom` CSS de algum ancestral. É o retângulo da caixa ÷ o `offsetWidth` dela — que é inteiro, e
 * sem zoom deixaria 0,99967 de arredondamento nas larguras das presas. Perto de 1 (menos de 1%),
 * é 1; caixa sem largura (escondida), também.
 */
export function escalaDaCaixa(larguraDoRetangulo: number, offsetWidth: number): number {
  if (!(offsetWidth > 0)) return 1;
  const escala = larguraDoRetangulo / offsetWidth;
  return Math.abs(escala - 1) < 0.01 ? 1 : escala;
}
