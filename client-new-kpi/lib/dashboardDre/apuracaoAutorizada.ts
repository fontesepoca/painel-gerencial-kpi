/**
 * Que filtros o usuário MANDOU apurar nesta aba do navegador (08/12/2026).
 *
 * Os filtros moram na URL, e antes disto a URL bastava para apurar: abrir um link, recarregar a
 * página ou voltar no navegador disparava uma apuração de dezenas de segundos sem ninguém
 * pedir. Agora só o botão **Apurar** autoriza — e a autorização vale para os filtros daquele
 * clique, nas três telas do dashboard (trocar de aba leva a mesma URL, e não apura "de novo").
 *
 * Fica em memória de propósito: recarregar a página zera, e a tela volta a pedir o clique.
 */
let autorizada: string | null = null;
const ouvintes = new Set<() => void>();

export function autorizar(chave: string) {
  autorizada = chave;
  ouvintes.forEach((o) => o());
}

export function apuracaoAutorizada(): string | null {
  return autorizada;
}

export function assinar(ouvinte: () => void) {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}
