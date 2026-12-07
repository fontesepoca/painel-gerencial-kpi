/**
 * As partes do Termo de Negociação, como a API as devolve (`GET /api/simulador-preco/partes`,
 * `PartesDoTermoDto`). Campo nulo = sem cadastro: o termo imprime `[ ]` para preencher à mão.
 */
export interface ParteDoTermo {
  codigo: string;
  razaoSocial: string | null;
  cnpj: string | null;
  ie: string | null;
  endereco: string | null;
  numero: string | null;
  bairro: string | null;
  cep: string | null;
  cidade: string | null;
  uf: string | null;
  /** Só do fornecedor: os dias do cadastro (PRAZO1..PRAZO6), "30/60/90". Nulo = sem cadastro. */
  prazoPagamento: string | null;
}

export interface PartesDoTermo {
  filiais: ParteDoTermo[];
  fornecedores: ParteDoTermo[];
}
