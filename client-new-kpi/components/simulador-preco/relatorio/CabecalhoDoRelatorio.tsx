import type { Folha } from "@/lib/relatorioPreCompra";

export interface CenarioNoPapel {
  rotulo: string;
  selo: string;
  /** Qual conta da Reforma (spec 2026-12-17): `TEXTO_ICMS_SOBRE_CBS`. */
  icms: string;
}

/** "15/12/26 08:39" — o formato da Emissão da 9815. */
function emissaoCurta(d: Date): string {
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)} ${dois(d.getHours())}:${dois(d.getMinutes())}`;
}

/**
 * O cabeçalho de cada folha: o da 9815 (fornecedor, contato, telefones, prazo, frete, emissão,
 * página) e a linha da Reforma (o cenário e o selo, como na tela). Frete CIF/FOB: caixas em branco,
 * para marcar à mão.
 */
export function CabecalhoDoRelatorio({
  folha,
  cenario,
  emissao,
  regiao,
}: {
  folha: Folha;
  cenario: CenarioNoPapel;
  emissao: Date;
  regiao: string;
}) {
  const f = folha.fornecedor;
  const telefones = [f.telRep, f.telFab].filter((t) => t && t.trim() !== "").join("  ");
  return (
    <header className="rpc-cabecalho">
      <div className="rpc-cab-linha">
        <span className="rpc-cab-titulo">Simulador de Preço · Relatório Pré-Compra</span>
        <span>Contato: <strong>{f.contato ?? ""}</strong></span>
        <span>Emissão: {emissaoCurta(emissao)}</span>
        <span>Página {folha.numero} de {folha.total}</span>
      </div>
      <div className="rpc-cab-linha">
        <span className="rpc-cab-fornecedor">
          Forn: {f.codFornec}
          {f.fornecedor ? ` - ${f.fornecedor}` : ""}
        </span>
        <span>{telefones}</span>
        <span>Pz Pgto: <strong>{f.prazoPagamento ?? ""}</strong></span>
        <span>
          Frete: <span className="rpc-caixa" /> CIF <span className="rpc-caixa" /> FOB
        </span>
      </div>
      <div className="rpc-cab-linha rpc-cab-cenario">
        <span>
          Cenário da reforma: <strong>{cenario.rotulo}</strong> — {cenario.selo} · {cenario.icms}
        </span>
        <span>Região: {regiao}</span>
      </div>
    </header>
  );
}
