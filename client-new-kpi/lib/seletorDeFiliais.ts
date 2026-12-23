/**
 * As regras puras do seletor de filiais (`components/ui/SeletorDeFiliais.tsx`), compartilhado
 * pela DRE e pela Rentabilidade. Separadas do componente para os testes rodarem no Node, sem
 * bundler (o `rt20` as prova).
 */

/** O que o seletor precisa de cada filial. `detalhe` vai no `title` do item da lista. */
export interface FilialDoSeletor {
  codFilial: string;
  label: string;
  detalhe?: string;
}

/**
 * Quantas filiais cabem como NÚMERO no resumo antes de virar contador.
 *
 * <b>Três, medido em 02/10/2026.</b> O botão tem 128px e sobram 82 para o texto; `7, 12, 25`
 * pede 60 e cabe, e a quarta já encosta no limite.
 *
 * <b>O teto existe porque número truncado MENTE.</b> Com oito filiais o resumo pedia 169px
 * e saía `7, 27, 12, 22, 25, 34, 1…` — e aquele `1` final é o começo de `10` ou `13`.
 * Quem lê vê a filial 1, que não está no recorte. Texto cortado é informação incompleta e
 * se percebe; número cortado é informação ERRADA e não se percebe — por isso, passando do
 * teto, a contagem volta, e os códigos ficam no `title`, inteiros.
 */
export const MAX_NUMEROS_NO_RESUMO = 3;

/** As escolhidas, na ordem do cadastro (a da lista), e não na dos cliques. */
function naOrdemDoCadastro(filiais: readonly FilialDoSeletor[], selecionadas: readonly string[]): FilialDoSeletor[] {
  return filiais.filter((f) => selecionadas.includes(f.codFilial));
}

/**
 * O texto do botão.
 *
 * O resumo encurtou em 02/10/2026, quando o Fornecedor entrou na grade da DRE.
 *
 * <b>A palavra "filial" saiu daqui porque o rótulo do campo já a diz.</b> "Nenhuma filial"
 * pedia 119px e a coluna passou a dar 82 — o campo mostrava "Nenhum…", que é pior do que
 * dizer menos. Com a coluna no osso, o espaço foi todo para as datas do Período, que
 * cortavam o ano.
 *
 * <b>E passou a mostrar os NÚMEROS, não os nomes</b>, a pedido do Gabriel no mesmo dia —
 * como o campo de Fornecedor ao lado. O número é o que identifica a filial para quem
 * trabalha com elas, cabe inteiro onde o nome truncava, e duas filiais passam a caber
 * onde antes só se dizia "2 filiais": `7, 12` informa o recorte, `2 filiais` não.
 *
 * Os nomes continuam na lista aberta e no `title` do botão (`tituloDasFiliais`).
 */
export function resumoDasFiliais(
  filiais: readonly FilialDoSeletor[],
  selecionadas: readonly string[],
  carregando: boolean,
): string {
  if (carregando) return "Carregando…";
  if (selecionadas.length === 0) return "Nenhuma";
  if (selecionadas.length === filiais.length) return `Todas (${filiais.length})`;
  if (selecionadas.length <= MAX_NUMEROS_NO_RESUMO) {
    // A ORDEM É A DO CADASTRO, não a dos cliques. `selecionadas` acumula na ordem em que a
    // pessoa marcou, e o mesmo par de filiais apareceria como `12, 7` ou `7, 12` conforme o
    // caminho — duas telas iguais com resumos diferentes.
    return naOrdemDoCadastro(filiais, selecionadas)
      .map((f) => f.codFilial)
      .join(", ");
  }
  return `${selecionadas.length} filiais`;
}

/**
 * O `title` do botão. O BOTÃO MOSTRA NÚMEROS; O TITLE DIZ DE QUEM SÃO. Sem isto o resumo vira
 * um código sem tradução para quem não decorou o cadastro — e decorar cadastro não pode ser
 * requisito para ler o próprio filtro.
 */
export function tituloDasFiliais(filiais: readonly FilialDoSeletor[], selecionadas: readonly string[]): string {
  if (selecionadas.length === 0) return "Nenhuma filial selecionada";
  return naOrdemDoCadastro(filiais, selecionadas)
    .map((f) => `${f.codFilial} — ${f.label}`)
    .join("\n");
}
