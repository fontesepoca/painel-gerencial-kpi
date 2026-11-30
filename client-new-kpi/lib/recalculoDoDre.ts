import type { LinhaDre, PapelDaLinha, Parcela, ValorMes } from "@/types/dre-gerencial";

/**
 * O DRE recalculado pela ordem da tela.
 *
 * ── O que mudou em 15/09/2026 ──
 *
 * Até esta data, arrastar uma linha era **só leitura**: os totalizadores somavam pelas flags
 * do cadastro (`ANTESRO`/`ANTESLL`), calculadas no servidor antes de a ordem do usuário
 * existir, e a tela avisava em letras grandes que nenhum valor mudava.
 *
 * Agora **a posição manda no cálculo**. Em troca, as linhas calculadas viraram âncoras fixas:
 * elas não se movem, e o que existe entre duas delas é um **encaixe**. Uma conta soma na
 * primeira âncora abaixo dela.
 *
 * ── Por DELTA, e não refazendo a conta ──
 *
 * A tentação é recalcular cada âncora pela sua fórmula. Não funciona, e a dc35 provou em duas
 * frentes no primeiro dia:
 *
 *   • `RECEITAS LIQUIDAS` não é `BRUTA − ABAT − DEVOL` no servidor: é um número próprio do
 *     faturamento, e a identidade erra **um centavo** por arredondamento das parcelas;
 *   • o total das despesas inclui os créditos promovidos pela divergência 9, que a tela
 *     mostra lá em cima, ao lado do LUCRO BRUTO. Refazer a soma pela posição tira os
 *     créditos de lá e muda um número já validado.
 *
 * Então o que se calcula aqui é **o quanto cada âncora se move**: quais contas entraram no
 * encaixe dela e quais saíram, comparado com a ordem que a API mandou. O valor exibido é
 * `valorDaApi + delta`.
 *
 * Isso torna a invariante verdadeira **por construção**, e não por atenção: com a ordem do
 * cadastro, todo delta é zero e esta função devolve o payload intacto — mesmo nas linhas
 * cuja fórmula ela nem conhece. É o que a dc35 cobra, com dado real, nas três dimensões.
 */

/** Meio centavo: a mesma tolerância do resto do projeto. */
const TOLERANCIA = 0.005;

/**
 * Duas casas. Usado nas **somas**, onde as parcelas já têm duas casas.
 *
 * Soma de valores de duas casas é um valor de duas casas: não existe ponto médio na terceira,
 * e `Math.round` só está desfazendo o ruído do ponto flutuante. Quem precisa de half-to-even
 * é a divisão — ver <see cref="media"/>.
 */
export function arredondar(valor: number): number {
  return Math.round(valor * 100) / 100;
}

/**
 * A média do período: soma dividida pelo número de colunas, **half-to-even**.
 *
 * <b>Em centavos inteiros, de propósito.</b> O servidor divide `decimal` por `int` e chama
 * `Math.Round(x, 2)`, que é aritmética decimal exata; o JavaScript só tem `double`, e no
 * ponto médio ele erra por representação — a dc35 pegou dez linhas com um centavo de
 * diferença na primeira rodada, todas em `,xx5`.
 *
 * Com numerador e divisor inteiros, o resto diz exatamente onde o valor cai: `2·|r| > n`
 * arredonda para longe do zero, `<` trunca, e `=` é o ponto médio, que vai para o par.
 */
export function media(soma: number, colunas: number): number {
  if (colunas === 0) return 0;

  const centavos = Math.round(soma * 100);
  const quociente = Math.trunc(centavos / colunas);
  const resto = centavos - quociente * colunas;
  if (resto === 0) return quociente / 100;

  const passo = centavos < 0 ? -1 : 1;
  const dobro = Math.abs(resto) * 2;

  if (dobro > colunas) return (quociente + passo) / 100;
  if (dobro < colunas) return quociente / 100;
  return (quociente % 2 === 0 ? quociente : quociente + passo) / 100;
}

/** As cinco deduções têm `%AV` sobre a RECEITA BRUTA; todo o resto, sobre a LÍQUIDA. */
const BASE_RECEITA_BRUTA: ReadonlySet<PapelDaLinha> = new Set([
  "abat-desc",
  "devolucao",
  "st",
  "pis",
  "cofins",
]);

/**
 * Como o movimento de um encaixe se propaga para as outras âncoras.
 *
 * É a fórmula do DRE escrita em termos de variação, e a ordem das entradas é a de cima para
 * baixo — cada uma só depende das anteriores.
 *
 * `ST`, `PIS` e `COFINS` estão de fora de propósito: elas não entram nas RECEITAS LIQUIDAS
 * (regra de negócio nº 1) e não propagam para lugar nenhum. Elas também não recebem encaixe —
 * ver <see cref="NAO_ACUMULAM"/> —, então uma conta solta ao lado delas continua caindo nas
 * RECEITAS LIQUIDAS, e estas três linhas seguem valendo o imposto apurado.
 */
const PROPAGACAO: readonly (readonly [PapelDaLinha, readonly PapelDaLinha[]])[] = [
  ["receita-bruta", []],
  ["abat-desc", []],
  ["devolucao", []],
  ["st", []],
  ["pis", []],
  ["cofins", []],
  ["receitas-liquidas", ["receita-bruta", "abat-desc", "devolucao"]],
  ["cmv", []],
  ["lucro-bruto", ["receitas-liquidas", "cmv"]],
  ["subtotal-positivo", ["lucro-bruto"]],
  ["sub-total", []],
  // Sem SUBTOTAL POSITIVO — as dimensões que não o têm — o resultado sai do LUCRO BRUTO.
  // `resolverPais` trata isso; ver a divergência 9.
  ["resultado-operacional", ["subtotal-positivo", "sub-total"]],
  // `total-despesas` NÃO É MAIS UMA LINHA DA TELA — ela saiu em 21/09/2026, a pedido do
  // Gabriel. Continua aqui como PASSO DE CÁLCULO, porque é dele que o LUCRO LIQUIDO sai, e
  // porque a API faz a mesma conta com o mesmo nome (`MontadorDre.MontarMes`).
  //
  // É TUDO que separa o LUCRO BRUTO do LUCRO LIQUIDO — inclusive os créditos que a
  // divergência 9 promoveu para cima do SUBTOTAL POSITIVO. Ler como "Sub-Total mais o bloco
  // pós-operacional" daria outro número: os créditos ficariam de fora.
  //
  // Sem a linha na tela, nenhuma conta arrastada cai no encaixe dela — `ancoraDoEncaixe`
  // procura a próxima CALCULADA abaixo, e agora essa é o LUCRO LIQUIDO. O total não muda:
  // o que antes chegava ao lucro líquido por dentro do total das despesas agora chega
  // direto. A dc35 é quem garante isso, comparando com a API linha a linha.
  ["total-despesas", ["subtotal-positivo", "sub-total", "resultado-operacional"]],
  ["lucro-liquido", ["lucro-bruto", "total-despesas"]],
];

/** As âncoras que `total-despesas` acumula são as mesmas de RO, mais o encaixe próprio. */
const ANCORAS_ENTRE_LUCRO_BRUTO_E_LIQUIDO: readonly PapelDaLinha[] = [
  "subtotal-positivo",
  "sub-total",
  "resultado-operacional",
  "total-despesas",
];

/**
 * As âncoras que **não acumulam encaixe**.
 *
 * Todas elas são números próprios do faturamento, não somas de um bloco: `(-) ST` é o imposto
 * apurado, `(=) CMV LIQ.` é o custo da mercadoria. Deixá-las receber uma conta arrastada fazia
 * a tela **mudar o valor do próprio imposto** — o Gabriel soltou VERBAS MARGEM entre RECEITA
 * BRUTA e RECEITAS LIQUIDAS em 15/09/2026 e o `(-) ST` de janeiro encolheu 922 mil, enquanto
 * nenhum total se mexia. Um ST que não é o ST é pior que qualquer total errado: ele não tem
 * como ser conferido contra a apuração.
 *
 * Por isso a conta **atravessa** estas linhas e vai para a primeira âncora que de fato soma um
 * bloco. Solta em qualquer ponto do cabeçalho, ela entra nas RECEITAS LIQUIDAS — que é o que o
 * rótulo do bloco já prometia a quem arrasta.
 */
const NAO_ACUMULAM: ReadonlySet<PapelDaLinha> = new Set([
  "receita-bruta",
  "abat-desc",
  "devolucao",
  "st",
  "pis",
  "cofins",
  "cmv",
]);

/**
 * Qual âncora recebe a conta que estiver em `indice`: a primeira linha calculada abaixo
 * **que acumula um bloco** — ver <see cref="NAO_ACUMULAM"/>.
 *
 * `null` quando não há nenhuma. Depois de 15/09/2026 isso só acontece **abaixo do LUCRO
 * LIQUIDO**, que é onde o cadastro já põe as informativas: aí a conta aparece com valor e não
 * entra em total nenhum, e o modal avisa.
 *
 * Calculada sem papel também é atravessada, de propósito. Ela não está na tabela de
 * propagação, então receber o encaixe faria o valor sumir dos totais **em silêncio** — o
 * estrago que a tela não teria como mostrar.
 */
export function ancoraDoEncaixe(
  linhas: readonly { calculada: boolean; papel: PapelDaLinha | null }[],
  indice: number,
): number | null {
  for (let i = indice + 1; i < linhas.length; i++) {
    const l = linhas[i];
    if (l?.calculada && l.papel !== null && !NAO_ACUMULAM.has(l.papel)) return i;
  }
  return null;
}

/**
 * A linha é um ACUMULADOR — o totalizador que soma o encaixe acima dele?
 *
 * Todas as outras são **contas** para o recálculo, inclusive as calculadas do faturamento
 * (RECEITA BRUTA, ABAT./DESC., DEVOLUCAO, CMV, ST, PIS, COFINS): 10/11/2026, branch de teste,
 * pedido do Gabriel — "deixe que seja possível alterar e movimentar todas as linhas, alterando
 * nos totalizadores". No lugar do cadastro elas compõem o acumulador de baixo, como a fórmula
 * do servidor já faz; arrastadas para outro encaixe, saem dele e somam no destino. ST, PIS e
 * COFINS são `naoSoma` e seguem a regra das informativas — ver `informativasQueSomam`.
 *
 * Um acumulador também se move: passa a somar o que ficar entre ele e o acumulador de cima.
 * As fórmulas ENTRE acumuladores (`PROPAGACAO`) não mudam com a posição.
 */
export function ehAcumulador(l: { calculada: boolean; papel: PapelDaLinha | null }): boolean {
  return l.calculada && l.papel !== null && !NAO_ACUMULAM.has(l.papel);
}

/** O papel da âncora que recebe cada conta, por `chaveOrdem`. */
function encaixesPorConta(linhas: readonly LinhaDre[]): Map<string, PapelDaLinha | null> {
  const mapa = new Map<string, PapelDaLinha | null>();
  linhas.forEach((l, i) => {
    if (ehAcumulador(l)) return;
    const alvo = ancoraDoEncaixe(linhas, i);
    mapa.set(l.chaveOrdem, alvo === null ? null : (linhas[alvo]?.papel ?? null));
  });
  return mapa;
}

/**
 * As contas que estão somando num total **diferente do que o cadastro lhes deu**.
 *
 * Compara o encaixe de cada conta nas duas listas — não a posição. É a diferença que importa:
 * arrastar uma despesa três linhas para cima dentro do mesmo bloco muda a posição e não muda
 * total nenhum, e marcar isso gastaria o selo à toa.
 *
 * **Isto não é o antigo `FORA DO BLOCO`, embora tenha o mesmo nome na tela.** Aquele selo
 * marcava a linha que passara a *aparecer* longe do total que compunha, quando arrastar era
 * só leitura — ele sinalizava um descompasso entre a tela e a conta. Aqui não há descompasso:
 * a conta soma onde está. O que o selo diz agora é que **aquele lugar não é o do cadastro**,
 * e é por isso que ele existe — sem ele, uma tabela reordenada e uma da apuração são
 * indistinguíveis linha a linha, e só o aviso no alto separa as duas.
 */
export function contasDeslocadas(
  ordenadas: readonly LinhaDre[],
  canonicas: readonly LinhaDre[],
): Set<string> {
  const agora = encaixesPorConta(ordenadas);
  const antes = encaixesPorConta(canonicas);

  const fora = new Set<string>();
  for (const [chave, destino] of agora) {
    // Conta que não existe na lista canônica não tem com o que ser comparada. Marcá-la
    // seria acusar de movimento uma linha que ninguém moveu.
    if (antes.has(chave) && antes.get(chave) !== destino) fora.add(chave);
  }
  return fora;
}

/**
 * As informativas (`naoSoma`) que estão SOMANDO: as que foram arrastadas para um encaixe
 * diferente do cadastro (10/11/2026, branch de teste, pedido do Gabriel — "os valores
 * INFORMATIVOS, todos sem exceção, alterem o cálculo dos totalizadores quando forem movidos
 * manualmente").
 *
 * Na posição do cadastro a informativa continua fora de todo total: é o que mantém a tela sem
 * reordenação igual à 9815 (dc35). Movida de total, ela soma na âncora de destino como qualquer
 * conta. ST, PIS e COFINS também são informativos, e seguem esta mesma regra desde que todas as
 * linhas passaram a se mover (10/11/2026) — ver `ehAcumulador`.
 */
export function informativasQueSomam(
  ordenadas: readonly LinhaDre[],
  canonicas: readonly LinhaDre[],
  /**
   * As linhas que a pessoa ARRASTOU À MÃO (10/11/2026, branch de teste — "só some o
   * informativo arrastado a mão"). Mover um totalizador muda o encaixe das informativas
   * vizinhas sem ninguém tocá-las; elas ficam fora do lugar e NÃO somam. Ausente, toda
   * informativa fora do encaixe do cadastro conta como arrastada.
   */
  arrastadas?: ReadonlySet<string>,
): Set<string> {
  const deslocadas = contasDeslocadas(ordenadas, canonicas);
  return new Set(
    ordenadas
      .filter((l) => !ehAcumulador(l) && l.naoSoma && deslocadas.has(l.chaveOrdem))
      .filter((l) => !arrastadas || arrastadas.has(l.chaveOrdem))
      .filter((l) => ancoraDoEncaixe(ordenadas, ordenadas.indexOf(l)) !== null)
      .map((l) => l.chaveOrdem),
  );
}

/**
 * Recalcula o DRE para a ordem dada.
 *
 * `ordenadas` são as linhas já na ordem da tela; `canonicas`, as que a API mandou. As duas
 * têm o mesmo conjunto de linhas — é a comparação entre elas que produz os deltas.
 */
export function recalcular(
  ordenadas: readonly LinhaDre[],
  canonicas: readonly LinhaDre[],
  /** Quem foi arrastado à mão — ver `informativasQueSomam`. */
  arrastadas?: ReadonlySet<string>,
): LinhaDre[] {
  const colunas = ordenadas[0]?.valores.length ?? 0;
  if (colunas === 0) return [...ordenadas];

  const agora = encaixesPorConta(ordenadas);
  const antes = encaixesPorConta(canonicas);

  const papeis = new Set<PapelDaLinha>();
  for (const l of ordenadas) if (l.calculada && l.papel) papeis.add(l.papel);

  const somam = informativasQueSomam(ordenadas, canonicas, arrastadas);

  /** Onde um papel ausente cai. Só o SUBTOTAL POSITIVO tem substituto. */
  const resolverPais = (pais: readonly PapelDaLinha[]): PapelDaLinha[] =>
    pais.flatMap((p) => {
      if (papeis.has(p)) return [p];
      // O Total das Despesas é PASSO DE CÁLCULO, não linha da tela desde 21/09/2026 — ver
      // PROPAGACAO. Descartá-lo por não achar a linha fazia o LUCRO LIQUIDO parar de herdar o
      // que se move entre os blocos de despesa (16/10/2026: ADMINISTRATIVO arrastado para
      // baixo do RESULTADO OPERACIONAL era contado duas vezes).
      if (p === "total-despesas") return [p];
      if (p === "subtotal-positivo") return papeis.has("lucro-bruto") ? ["lucro-bruto" as const] : [];
      return [];
    });

  // ── os deltas, coluna a coluna ─────────────────────────────────────────────
  //
  // Uma função, e não um laço: o mesmo cálculo serve ao Valor e ao PROVISIONADO (14/10/2026,
  // opção 1 — os totalizadores que somam despesa têm P, pelas mesmas somas). Arrastar uma
  // conta move os dois juntos, pelos mesmos encaixes.
  const deltasPor = (lerDaConta: (l: LinhaDre, c: number) => number) => {
  const acumulado = new Map<PapelDaLinha, number[]>();
  for (const [papel] of PROPAGACAO) acumulado.set(papel, new Array<number>(colunas).fill(0));

  for (let c = 0; c < colunas; c++) {
    /** O que entrou menos o que saiu do encaixe de cada âncora. */
    const proprio = new Map<PapelDaLinha, number>();
    for (const [papel] of PROPAGACAO) proprio.set(papel, 0);

    for (const l of ordenadas) {
      if (ehAcumulador(l)) continue;
      const destino = agora.get(l.chaveOrdem) ?? null;
      const origem = antes.get(l.chaveOrdem) ?? null;
      if (destino === origem) continue;

      // A informativa que não foi arrastada à mão não soma em lugar nenhum, esteja onde estiver.
      if (l.naoSoma && !somam.has(l.chaveOrdem)) continue;

      const v = lerDaConta(l, c);
      if (destino !== null && proprio.has(destino)) proprio.set(destino, proprio.get(destino)! + v);
      // A INFORMATIVA MOVIDA soma no destino e não tira nada da origem (10/11/2026, branch de
      // teste, pedido do Gabriel): na posição do cadastro ela nunca somou — ver `informativasQueSomam`.
      if (l.naoSoma) continue;
      if (origem !== null && proprio.has(origem)) proprio.set(origem, proprio.get(origem)! - v);
    }

    for (const [papel, pais] of PROPAGACAO) {
      const herdado =
        papel === "total-despesas"
          ? // Soma os encaixes de todas as âncoras entre LUCRO BRUTO e LUCRO LIQUIDO, e não
            // o acumulado delas: o acumulado do SUBTOTAL POSITIVO já traz o LUCRO BRUTO
            // dentro, e ele seria contado duas vezes no LUCRO LIQUIDO.
            ANCORAS_ENTRE_LUCRO_BRUTO_E_LIQUIDO.reduce((s, p) => s + (proprio.get(p) ?? 0), 0)
          : resolverPais(pais).reduce((s, p) => s + (acumulado.get(p)?.[c] ?? 0), 0);

      const total = papel === "total-despesas" ? herdado : herdado + (proprio.get(papel) ?? 0);
      acumulado.get(papel)![c] = total;
    }
  }
  return acumulado;
  };

  const acumulado = deltasPor((l, c) => l.valores[c]?.valor ?? 0);
  const acumuladoP = deltasPor((l, c) => l.valores[c]?.provisionado ?? 0);
  // O CONFIRMADO (24/11/2026) anda junto, pelos mesmos encaixes: é uma parte do Valor, e o
  // Vl. Realizado de um totalizador (Valor − Confirmado) tem de fechar depois do arraste também.
  const acumuladoC = deltasPor((l, c) => l.valores[c]?.confirmado ?? 0);

  // ── aplicar ────────────────────────────────────────────────────────────────
  const valorDaAncora = (papel: PapelDaLinha, c: number): number | null => {
    const linha = ordenadas.find((l) => l.papel === papel);
    if (!linha) return null;
    return arredondar((linha.valores[c]?.valor ?? 0) + (acumulado.get(papel)?.[c] ?? 0));
  };

  /**
   * O P de uma coluna depois do arraste.
   *
   * **P nulo continua nulo — salvo quando o arraste LEVA aberto para a linha** (16/10/2026).
   * Receita, deduções, CMV e LUCRO BRUTO não têm Provisionado; mas uma despesa com título em
   * aberto arrastada para dentro das receitas levava esse aberto para lugar nenhum: ele
   * sumia de todo total, e a base do %AV R + P o ignorava. Agora a linha passa a carregar o
   * que entrou. Sem arraste o delta é zero, a linha segue nula, e a dc35 continua batendo.
   */
  const provisionadoDe = (l: LinhaDre, c: number): number | null | undefined => {
    const v = l.valores[c];
    if (v === undefined) return undefined;
    const d = l.calculada && l.papel ? (acumuladoP.get(l.papel)?.[c] ?? 0) : 0;
    if (v.provisionado === null || v.provisionado === undefined) {
      return d !== 0 ? arredondar(d) : v.provisionado;
    }
    return d !== 0 ? arredondar(v.provisionado + d) : v.provisionado;
  };

  /** O Confirmado de uma coluna depois do arraste — a mesma regra do `provisionadoDe`. */
  const confirmadoDe = (l: LinhaDre, c: number): number | null | undefined => {
    const v = l.valores[c];
    if (v === undefined) return undefined;
    const d = l.calculada && l.papel ? (acumuladoC.get(l.papel)?.[c] ?? 0) : 0;
    if (v.confirmado === null || v.confirmado === undefined) {
      return d !== 0 ? arredondar(d) : v.confirmado;
    }
    return d !== 0 ? arredondar(v.confirmado + d) : v.confirmado;
  };

  /** A âncora em R + P — a base do %AV R + P, com o aberto que um arraste tenha levado a ela. */
  const valorDaAncoraRp = (papel: PapelDaLinha, c: number): number | null => {
    const linha = ordenadas.find((l) => l.papel === papel);
    const r = valorDaAncora(papel, c);
    if (!linha || r === null) return r;
    return arredondar(r + (provisionadoDe(linha, c) ?? 0));
  };

  return ordenadas.map((l) => {
    const delta = l.calculada && l.papel ? acumulado.get(l.papel) : undefined;

    // O R e o P de uma coluna depois do arraste. O P segue `provisionadoDe`: nulo só ganha
    // valor quando o arraste leva aberto para a linha.
    const rDe = (c: number) => {
      const v = l.valores[c];
      return v === undefined ? 0 : delta ? arredondar(v.valor + (delta[c] ?? 0)) : v.valor;
    };
    const pDe = (c: number) => provisionadoDe(l, c);

    const novosValores: ValorMes[] = l.valores.map((v, c) => {
      const valor = delta ? arredondar(v.valor + (delta[c] ?? 0)) : v.valor;
      const provisionado = pDe(c);
      const confirmado = confirmadoDe(l, c);
      const rp = valor + (provisionado ?? 0);
      return {
        ...v,
        valor,
        provisionado,
        // Ausente fica ausente: uma API anterior a 24/11/2026 não manda o confirmado.
        ...(confirmado !== undefined ? { confirmado } : {}),
        // As versões R + P se refazem só onde a API as mandou — ausente fica ausente.
        ...(v.percentualAvComProvisionado !== undefined
          ? { percentualAvComProvisionado: calcularAv(l, rp, c, valorDaAncoraRp, v.percentualAvComProvisionado) }
          : {}),
        ...(v.percentualAhComProvisionado !== undefined
          ? {
              percentualAhComProvisionado:
                c === 0 || v.percentualAhComProvisionado === null
                  ? v.percentualAhComProvisionado
                  : calcularAh(rp, rDe(c - 1) + (pDe(c - 1) ?? 0)),
            }
          : {}),
        percentualAv: calcularAv(l, valor, c, valorDaAncora, v.percentualAv),
        // A coluna anterior do MESMO bloco. No comparativo a primeira coluna do segundo
        // intervalo não tem anterior, e a API já mandou `null` ali — este `=== null`
        // preserva isso sem o front precisar conhecer os blocos de período.
        percentualAh:
          c === 0 || v.percentualAh === null
            ? v.percentualAh
            : calcularAh(valor, arredondar((l.valores[c - 1]?.valor ?? 0) + (delta?.[c - 1] ?? 0))),
      };
    });

    // O total é a soma das colunas JÁ arredondadas, como o servidor faz. Somar em precisão
    // cheia e arredondar no fim erra o último centavo — divergência 8.
    const soma = novosValores.reduce((s, v) => s + v.valor, 0);
    const comP = novosValores.filter((v) => v.provisionado !== null && v.provisionado !== undefined);
    const somaP = comP.length === 0 ? l.total.provisionado : comP.reduce((s, v) => s + (v.provisionado ?? 0), 0);
    const comC = novosValores.filter((v) => v.confirmado !== null && v.confirmado !== undefined);
    const somaC = comC.length === 0 ? l.total.confirmado : comC.reduce((s, v) => s + (v.confirmado ?? 0), 0);

    return {
      ...l,
      valores: novosValores,
      // `...l.total` primeiro, para nada que a API mande e este arquivo não conheça sumir no
      // arraste — foi assim que a coluna do período sumia na primeira versão.
      total: {
        ...l.total,
        provisionado: somaP,
        ...(somaC !== undefined ? { confirmado: somaC } : {}),
        ...(l.total.percentualAvComProvisionado !== undefined
          ? {
              percentualAvComProvisionado: calcularAvTotal(
                l,
                soma + (somaP ?? 0),
                novosValores.length,
                valorDaAncoraRp,
                l.total.percentualAvComProvisionado,
              ),
            }
          : {}),
        valor: soma,
        media: media(soma, novosValores.length),
        percentualAv: calcularAvTotal(
          l,
          soma,
          novosValores.length,
          valorDaAncora,
          l.total.percentualAv,
        ),
      },
      composicao: recomporParcelas(l, ordenadas, somam),
    };
  });
}

/**
 * `%AV` de uma coluna. Espelha `MontadorDre.CalcularAv`, inclusive o comportamento com base
 * zero, que **não é simétrico**: as cinco deduções mostram `0,000` e as demais ficam vazias.
 * Conferido contra a 9815 num mês sem movimento — os dois grupos têm caminhos distintos no
 * Delphi, e um devolve zero onde o outro não escreve nada.
 */
function calcularAv(
  l: LinhaDre,
  valor: number,
  coluna: number,
  valorDaAncora: (papel: PapelDaLinha, c: number) => number | null,
  avDaApi: number | null,
): number | null {
  if (l.papel === "receita-bruta") return null;

  // A PARTICIPAÇÃO NÃO SE RECALCULA AQUI — ela vem pronta do servidor.
  //
  // Na célula do %AV das RECEITAS LIQUIDAS a 9815 não escreve 100,000: escreve `P.8,221%`,
  // a fatia que o fornecedor filtrado representa na receita da filial INTEIRA. O divisor
  // dessa conta é a receita sem filtro, que o front não tem e não tem como deduzir — só o
  // `MontadorDre` a conhece, por `FaturamentoDre.ReceitaLiquidaTotal`.
  //
  // Recalcular a linha pela base dela mesma devolvia 100, e foi o que apagou a participação
  // na tela depois que o recálculo por posição entrou. Sem filtro o servidor manda 100 e
  // preservar dá no mesmo; com filtro, é a diferença entre o número certo e um 100 inútil.
  if (l.papel === "receitas-liquidas") return avDaApi;

  const ehDeducao = l.papel !== null && BASE_RECEITA_BRUTA.has(l.papel);
  const base = ehDeducao
    ? valorDaAncora("receita-bruta", coluna)
    : valorDaAncora("receitas-liquidas", coluna);

  if (base === null) return ehDeducao ? 0 : null;
  if (base !== 0) return (valor / base) * 100;
  return ehDeducao ? 0 : null;
}

/** `%AV` do total. Espelha `CalcularAvTotal`: nem RECEITA BRUTA nem as deduções têm. */
function calcularAvTotal(
  l: LinhaDre,
  valor: number,
  colunas: number,
  valorDaAncora: (papel: PapelDaLinha, c: number) => number | null,
  avDaApi: number | null,
): number | null {
  if (l.papel === "receita-bruta" || (l.papel !== null && BASE_RECEITA_BRUTA.has(l.papel))) {
    return null;
  }

  // A participação do período inteiro, pelo mesmo motivo de `calcularAv`: soma dividida por
  // soma, e o denominador é a receita sem filtro, que só o servidor tem.
  if (l.papel === "receitas-liquidas") return avDaApi;

  let base = 0;
  for (let c = 0; c < colunas; c++) base += valorDaAncora("receitas-liquidas", c) ?? 0;
  return base === 0 ? null : (valor / base) * 100;
}

/** `%AH`. A mesma fórmula do montador: `valor / anterior − 1`, indefinida com base zero. */
function calcularAh(valor: number, anterior: number): number | null {
  return anterior === 0 ? null : (valor / anterior - 1) * 100;
}

/**
 * As parcelas de um totalizador, refeitas pela posição.
 *
 * A composição que a API manda descreve os blocos do cadastro. Depois de reordenar ela
 * mentiria — e essa tela existe justamente para alguém conferir um total somando as parcelas
 * à mão. Composição desatualizada é pior que composição nenhuma.
 */
function recomporParcelas(
  l: LinhaDre,
  ordenadas: readonly LinhaDre[],
  /** As informativas movidas, que somam — e por isso são parcela. Ver `informativasQueSomam`. */
  somam: ReadonlySet<string>,
): Parcela[] {
  if (!l.calculada || l.papel === null || l.composicao.length === 0) return l.composicao;

  const indice = ordenadas.indexOf(l);
  const parcela = (alvo: LinhaDre): Parcela => ({
    chaveOrdem: alvo.chaveOrdem,
    rotulo: alvo.descricao.trim(),
    sinal: 1,
  });

  // As contas do encaixe desta âncora, na ordem da tela.
  const doEncaixe: Parcela[] = [];
  for (let i = indice - 1; i >= 0; i--) {
    const anterior = ordenadas[i];
    if (!anterior || ehAcumulador(anterior)) break;
    if (!anterior.naoSoma || somam.has(anterior.chaveOrdem)) doEncaixe.unshift(parcela(anterior));
  }

  const ancora = (papel: PapelDaLinha): Parcela[] => {
    const alvo = ordenadas.find((x) => x.papel === papel);
    return alvo ? [parcela(alvo)] : [];
  };

  switch (l.papel) {
    // A bruta, as deduções e o CMV entram PELO ENCAIXE desde 10/11/2026 (branch de teste):
    // no lugar do cadastro dá a composição de sempre; movidos, saem daqui com o valor.
    case "receitas-liquidas":
      return doEncaixe;
    case "lucro-bruto":
      return [...ancora("receitas-liquidas"), ...doEncaixe];
    case "subtotal-positivo":
      return [...ancora("lucro-bruto"), ...doEncaixe];
    case "sub-total":
      return doEncaixe;
    case "resultado-operacional":
      return [
        ...(ordenadas.some((x) => x.papel === "subtotal-positivo")
          ? ancora("subtotal-positivo")
          : ancora("lucro-bruto")),
        ...ancora("sub-total"),
        ...doEncaixe,
      ];
    case "total-despesas":
      return [...ancora("sub-total"), ...doEncaixe];
    case "lucro-liquido":
      return [...ancora("lucro-bruto"), ...ancora("total-despesas"), ...doEncaixe];
    default:
      return l.composicao;
  }
}

/** Duas listas de linhas têm os mesmos valores? Usado pelo aviso da tela e pelos testes. */
export function mesmosValores(a: readonly LinhaDre[], b: readonly LinhaDre[]): boolean {
  if (a.length !== b.length) return false;

  const porChave = new Map(b.map((l) => [l.chaveOrdem, l]));
  return a.every((l) => {
    const o = porChave.get(l.chaveOrdem);
    return (
      o !== undefined
      && Math.abs(l.total.valor - o.total.valor) <= TOLERANCIA
      && l.valores.every((v, c) => Math.abs(v.valor - (o.valores[c]?.valor ?? 0)) <= TOLERANCIA)
    );
  });
}
