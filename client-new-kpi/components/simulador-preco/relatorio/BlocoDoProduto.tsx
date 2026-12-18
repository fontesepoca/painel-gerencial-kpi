import {
  coberturaEmMeses,
  sinalDaCobertura,
  sinalDaDiferenca,
  sinalDoPreco,
  type LinhaDoRelatorio,
  type ProdutoDoRelatorio,
  type TotalDoProduto,
} from "@/lib/relatorioPreCompra";
import { formatarPercentualLivre, formatarValor4 } from "@/lib/formato";
import { coberturaNoRitmo, textoDaCobertura, textoDoRitmo } from "@/lib/coberturaDoEstoque";
import { textoDiferenca } from "@/components/simulador-preco/CelulasReforma";
import { cn } from "@/lib/cn";
import { ETAPAS_DAS_COLUNAS, LARGURAS_MM, dataCurta, num, qtd } from "@/components/simulador-preco/relatorio/formatoDoPapel";

/**
 * As colunas da folha (larguras e etapas em `formatoDoPapel`). A cor da etapa e o fio mais grosso
 * entre etapas ficam no `<col>` (Gabriel, 15/12/2026): toda célula da coluna herda, sem marcar uma
 * por uma.
 */
export function ColunasDoRelatorio() {
  return (
    <colgroup>
      {LARGURAS_MM.map((mm, i) => (
        <col
          key={i}
          style={{ width: `${mm}mm` }}
          className={cn(`rpc-e-${ETAPAS_DAS_COLUNAS[i]}`, i > 0 && ETAPAS_DAS_COLUNAS[i] !== ETAPAS_DAS_COLUNAS[i - 1] && "rpc-inicio-etapa")}
        />
      ))}
    </colgroup>
  );
}

/**
 * O cabeçalho das colunas, uma vez por folha: os grupos da 9815 na ordem dela, o "Simulado" depois
 * de PV/MC (D7) e a faixa da Reforma no fim. Cada grupo tem duas linhas de rótulos, como cada filial
 * tem duas linhas de números.
 */
function CabecalhoDasColunas({ meses, cenario }: { meses: string[]; cenario: string }) {
  return (
    <thead>
      <tr className="rpc-grupos">
        <th>Fil</th>
        <th>ICMS</th>
        <th colSpan={2}>Últ. compra</th>
        <th colSpan={2}>Última entrada</th>
        <th colSpan={4}>Qt. fat. mês</th>
        <th colSpan={3}>Estoque</th>
        <th>PV · MC</th>
        <th className="rpc-e-simulado">Simulado</th>
        <th colSpan={2} className="rpc-e-tributacao">Tributação</th>
        <th colSpan={2} className="rpc-e-negociacao">Compra</th>
        <th colSpan={2} className="rpc-e-negociacao">Verba</th>
        <th colSpan={5} className="rpc-e-reforma">Reforma · {cenario}</th>
      </tr>
      <tr className="rpc-rotulos">
        <th />
        <th>ICMS</th>
        <th>Cla</th>
        <th>Ult.Pr</th>
        <th>Valor</th>
        <th>Qde</th>
        {meses.map((m) => (
          <th key={m}>{m}</th>
        ))}
        <th>Res</th>
        <th>Disp</th>
        <th>Cobe</th>
        <th>PV</th>
        <th>Fut</th>
        <th>%IPI</th>
        <th>%IVA</th>
        <th>Qde</th>
        <th>Preço</th>
        <th>%</th>
        <th>R$</th>
        <th className="rpc-reforma">CBS %</th>
        <th className="rpc-reforma">IBS %</th>
        <th className="rpc-reforma">NET</th>
        <th className="rpc-reforma">GROSS</th>
        <th className="rpc-reforma">Dif %</th>
      </tr>
      <tr className="rpc-rotulos rpc-rotulos-fim">
        <th />
        <th>%CKT</th>
        <th />
        <th />
        <th>Data</th>
        <th>C.Méd.F</th>
        <th>P.Pend</th>
        <th>Tr:</th>
        <th>G. Mês</th>
        <th />
        <th>Cobe.R</th>
        <th>Avar</th>
        <th>Venc</th>
        <th>MC</th>
        <th>Fin</th>
        <th>%ST</th>
        <th />
        <th>Bonif</th>
        <th />
        <th />
        <th />
        <th className="rpc-reforma">CBS R$</th>
        <th className="rpc-reforma">IBS R$</th>
        <th className="rpc-reforma">dep.</th>
        <th className="rpc-reforma">dep.</th>
        <th className="rpc-reforma">Dif R$</th>
      </tr>
    </thead>
  );
}

/**
 * A COR NO NÚMERO (Gabriel, 15/12/2026; impressora colorida): só o que pede ação do comprador.
 * Cobertura de estoque (falta / parado), o simulado contra o PV (desce / sobe), a diferença da
 * Reforma (barateia / encarece) e o que o comprador digitou (azul). O resto fica preto.
 */
const COR = {
  falta: "rpc-falta",
  parado: "rpc-parado",
  desce: "rpc-desce",
  sobe: "rpc-sobe",
  barateia: "rpc-barateia",
  encarece: "rpc-encarece",
} as const;
const cor = (sinal: keyof typeof COR | null) => (sinal === null ? undefined : COR[sinal]);
const DIGITADO = "rpc-digitado";

/**
 * As DUAS coberturas no papel (spec 2026-12-17-simulador-giro-e-cobertura; Gabriel, 17/12/2026): a
 * dos 3 meses fechados na Cobe (linha 1), a do ritmo do mês na linha 2 da coluna Res, no lugar do
 * Furo, que na 9815 dá sempre 0 ("6,5 m · 4,3 m" não cabia nos 9,8mm da Cobe). Cada uma com a sua
 * cor. O papel não tem hover: a explicação está no RELATORIO_PRE_COMPRA.md, seção 6.
 */
function CelulaDaCobertura({ meses }: { meses: number | null }) {
  return <td className={cn("rpc-num", cor(sinalDaCobertura(meses)))}>{textoDaCobertura(meses)}</td>;
}

/** A Cobe.R: a cobertura no ritmo do mês. Produto novo (sem calendário nem venda): em branco. */
function CelulaDoRitmo({ texto, meses }: { texto: string; meses: number | null }) {
  return <td className={cn("rpc-num", cor(sinalDaCobertura(meses)))}>{texto}</td>;
}

const pct = (v: number | null | undefined) => (v === null || v === undefined ? "" : `${formatarPercentualLivre(v)}%`);
const v4 = (v: number | null | undefined) => (v === null || v === undefined ? "" : formatarValor4(v));

/** As duas linhas de uma filial. */
/** As duas linhas da filial. A cor é por LINHA, não por filial (Gabriel, 18/12/2026): ver o CSS. */
function LinhasDaFilial({ l }: { l: LinhaDoRelatorio }) {
  const p = l.produto;
  const x = l.extra;
  const r = l.reforma;
  const cobertura = coberturaEmMeses(p.estoqueDisponivel, l.giroMes);
  const noRitmo = coberturaNoRitmo(p.estoqueDisponivel, l.ritmo);
  return (
    <>
      <tr className="rpc-l1">
        {/* A FIL EM DESTAQUE (Gabriel, 18/12/2026): uma célula para as duas linhas da filial, número maior
            e em negrito no meio; o "#2" (a mesma filial com outra tributação) embaixo, menor. */}
        <td rowSpan={2} className="rpc-fil">
          {(p.codFilial ?? "").trim()}
          {p.ocorrencia > 1 ? <small>#{l.produto.ocorrencia}</small> : null}
        </td>
        <td>{x?.icms ?? ""}</td>
        <td>{x?.classe ?? ""}</td>
        <td className="rpc-num">{num(p.vlUltPCompra, 2)}</td>
        <td className="rpc-num">{num(x?.valorUltEnt, 2)}</td>
        <td className="rpc-num">{qtd(x?.qtUltEnt)}</td>
        <td className="rpc-num">{qtd(p.qtVendMes)}</td>
        <td className="rpc-num">{qtd(p.qtVendMes1)}</td>
        <td className="rpc-num">{qtd(p.qtVendMes2)}</td>
        <td className="rpc-num">{qtd(p.qtVendMes3)}</td>
        <td className="rpc-num">{qtd(p.qtReserv)}</td>
        <td className="rpc-num">{qtd(p.estoqueDisponivel)}</td>
        <CelulaDaCobertura meses={cobertura} />
        <td className="rpc-num">{num(x?.prVenda, 2)}</td>
        <td className={cn("rpc-num", cor(sinalDoPreco(l.simulado.futuro, x?.prVenda)))}>{v4(l.simulado.futuro)}</td>
        <td className="rpc-num">{num(p.percIpi, 2)}</td>
        <td className="rpc-num">{num(p.percIva, 2)}</td>
        <td className={cn("rpc-num", DIGITADO)}>{qtd(l.compra.qde)}</td>
        <td className={cn("rpc-num", DIGITADO)}>{v4(l.compra.preco)}</td>
        <td className={cn("rpc-num", DIGITADO)}>{num(l.verba.pct, 2)}</td>
        <td className={cn("rpc-num", DIGITADO)}>{v4(l.verba.valor)}</td>
        {"motivo" in r ? (
          <td colSpan={5} rowSpan={2} className="rpc-reforma rpc-motivo">
            — {r.motivo}
          </td>
        ) : (
          <>
            <td className="rpc-num rpc-reforma">{pct(r.cbsPct)}</td>
            <td className="rpc-num rpc-reforma">{pct(r.ibsPct)}</td>
            <td className="rpc-num rpc-reforma">{v4(r.net)}</td>
            <td className="rpc-num rpc-reforma">{v4(r.gross)}</td>
            <td className={cn("rpc-num rpc-reforma", cor(sinalDaDiferenca(r.difPct)))}>
              {r.difPct === null ? "" : textoDiferenca(r.difPct, "%")}
            </td>
          </>
        )}
      </tr>
      <tr className="rpc-l2">
        <td className="rpc-num">{num(x?.percCkt, 2)}</td>
        <td />
        <td />
        <td>{dataCurta(x?.dtUltEnt)}</td>
        <td className="rpc-num">{num(x?.custoFin, 2)}</td>
        <td className="rpc-num">{qtd(x?.pendente)}</td>
        <td className="rpc-num">{qtd(x?.transito)}</td>
        <td className="rpc-num">{qtd(l.giroMes)}</td>
        <td />
        <CelulaDoRitmo texto={p.diasUteisMes === null ? "" : textoDoRitmo(l.ritmo, noRitmo, "papel")} meses={noRitmo} />
        <td className="rpc-num">{qtd(x?.qtAvaria)}</td>
        <td className="rpc-num">{qtd(x?.qtVencido)}</td>
        <td className="rpc-num">{num(x?.margem, 2)}</td>
        <td className={cn("rpc-num", cor(sinalDoPreco(l.simulado.final, x?.prVenda)))}>{v4(l.simulado.final)}</td>
        <td className="rpc-num">{num(p.percSt, 2)}</td>
        <td />
        <td className={cn("rpc-num", DIGITADO)}>{qtd(l.compra.bonif)}</td>
        <td />
        <td />
        <td />
        {"motivo" in r ? null : (
          <>
            <td className="rpc-num rpc-reforma">{v4(r.cbs)}</td>
            <td className="rpc-num rpc-reforma">{v4(r.ibs)}</td>
            <td className="rpc-reforma" />
            <td className="rpc-reforma" />
            <td className={cn("rpc-num rpc-reforma", cor(sinalDaDiferenca(r.difValor)))}>
              {r.difValor === null ? "" : textoDiferenca(r.difValor)}
            </td>
          </>
        )}
      </tr>
    </>
  );
}

/**
 * Um produto: o título (código e descrição em destaque e, logo depois, os dados do produto da 9815),
 * o cabeçalho das colunas (em cada produto, para ninguém se perder; Gabriel, 16/12/2026), uma linha
 * dupla por filial e o TOTAL. Uma tabela por produto, com as larguras da folha, para o produto nunca
 * se partir entre folhas (`break-inside: avoid` no bloco).
 */
export function BlocoDoProduto({
  produto,
  meses,
  cenario,
}: {
  produto: ProdutoDoRelatorio;
  meses: string[];
  cenario: string;
}) {
  const x = produto.linhas.find((l) => l.extra !== null)?.extra ?? null;
  const t = produto.total;
  return (
    <div className="rpc-produto">
      <div className="rpc-titulo">
        <strong>
          {produto.codProd} {produto.descricao}
        </strong>
        <span>
          PesoBr {num(x?.pesoBruto, 3)} · Repos {qtd(x?.repos)} · Cx {qtd(x?.qtUnitCx)} · Palet {qtd(x?.qtTotPal)} · Alt{" "}
          {qtd(x?.alturaPal)} · Las {qtd(x?.lastroPal)} · Pick {qtd(x?.capacidadePicking)} · Pis/Cof {x?.pisCofins ?? ""}
        </span>
      </div>
      <table className="rpc-colunas">
        <ColunasDoRelatorio />
        <CabecalhoDasColunas meses={meses} cenario={cenario} />
        <tbody>
          {produto.linhas.map((l, i) => (
            <LinhasDaFilial key={`${l.produto.codFilial}-${l.produto.ocorrencia}-${i}`} l={l} />
          ))}
          <LinhasDoTotal t={t} rotulo="TOTAL" />
        </tbody>
      </table>
    </div>
  );
}

/**
 * As duas linhas de total, no desenho das colunas do produto: o TOTAL de cada produto e, no fim do
 * fornecedor, o TOTAL FORNECEDOR (spec 2026-12-18), que soma os produtos impressos.
 */
export function LinhasDoTotal({ t, rotulo }: { t: TotalDoProduto; rotulo: string }) {
  return (
    <>
          <tr className="rpc-total rpc-l1">
            <td colSpan={6}>{rotulo}</td>
            <td className="rpc-num">{qtd(t.qtVendMes)}</td>
            <td className="rpc-num">{qtd(t.qtVendMes1)}</td>
            <td className="rpc-num">{qtd(t.qtVendMes2)}</td>
            <td className="rpc-num">{qtd(t.qtVendMes3)}</td>
            <td className="rpc-num">{qtd(t.qtReserv)}</td>
            <td className="rpc-num">{qtd(t.qtDisp)}</td>
            <CelulaDaCobertura meses={t.cobertura} />
            <td colSpan={4} />
            <td className={cn("rpc-num", DIGITADO)}>{qtd(t.compraQde || null)}</td>
            <td colSpan={8} />
          </tr>
          <tr className="rpc-total rpc-l2">
            <td colSpan={6} />
            <td className="rpc-num">{qtd(t.pendente)}</td>
            <td className="rpc-num">{qtd(t.transito)}</td>
            <td className="rpc-num">{qtd(t.giroMes)}</td>
            <td />
            <CelulaDoRitmo texto={t.coberturaRitmo === null ? "—" : textoDaCobertura(t.coberturaRitmo)} meses={t.coberturaRitmo} />
            <td className="rpc-num">{qtd(t.qtAvaria)}</td>
            <td className="rpc-num">{qtd(t.qtVencido)}</td>
            <td colSpan={4} />
            <td className={cn("rpc-num", DIGITADO)}>{qtd(t.compraBonif || null)}</td>
            <td colSpan={8} />
          </tr>
    </>
  );
}
